import type {
  AABB,
  ArenaConfig,
  EnemiesConfig,
  EnemyArchetypeDef,
  EnemyEntity,
  PlayerState,
  Vec3,
} from '../Core/types';
import { hasLineOfSight, resolveCircleXZ } from './ArenaCollision';

export interface EnemyShotRequest {
  enemy: EnemyEntity;
  archetype: EnemyArchetypeDef;
  origin: Vec3;
  aimDir: Vec3;
  isMelee: boolean;
}

export interface CombatTarget {
  isPlayer: boolean;
  id: number;
  x: number;
  y: number;
  z: number;
  eyeHeight: number;
}

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function yawToward(fromX: number, fromZ: number, toX: number, toZ: number): number {
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}

function pickBestCoverNode(
  enemy: EnemyEntity,
  target: CombatTarget,
  arena: ArenaConfig,
  colliders: readonly AABB[],
): { x: number; z: number } | null {
  let bestNode: { x: number; z: number } | null = null;
  let bestScore = -Infinity;
  const targetEye: Vec3 = { x: target.x, y: target.y + target.eyeHeight, z: target.z };

  for (const node of arena.coverNodes) {
    const distToEnemy = Math.hypot(node.x - enemy.x, node.z - enemy.z);
    const distToTarget = Math.hypot(node.x - target.x, node.z - target.z);
    if (distToTarget < 7) continue;
    const nodeEye: Vec3 = { x: node.x, y: 1.4, z: node.z };
    const occluded = !hasLineOfSight(nodeEye, targetEye, colliders);
    const score = (occluded ? 20 : 0) + distToTarget * 0.35 - distToEnemy * 0.65;
    if (score > bestScore) {
      bestScore = score;
      bestNode = node;
    }
  }
  return bestNode;
}

export function stepEnemyAI(
  enemy: EnemyEntity,
  dt: number,
  player: PlayerState,
  target: CombatTarget,
  arena: ArenaConfig,
  enemiesConfig: EnemiesConfig,
  colliders: readonly AABB[],
  rng: () => number,
  onShotRequest: (req: EnemyShotRequest) => void,
  onSnarl: (enemy: EnemyEntity) => void,
  recentPlayerShotHeard: boolean,
): void {
  if (!enemy.alive) {
    enemy.deathTimer = Math.min(enemy.deathTimer + dt, 2.5);
    return;
  }

  const arch = enemiesConfig.archetypes[enemy.archetypeId];
  if (!arch) return;

  enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
  enemy.muzzleFlashTimer = Math.max(0, enemy.muzzleFlashTimer - dt);
  enemy.attackSwingTimer = Math.max(0, enemy.attackSwingTimer - dt);
  enemy.stateTimer += dt;
  enemy.cooldownTimer = Math.max(0, enemy.cooldownTimer - dt);
  enemy.shotTimer = Math.max(0, enemy.shotTimer - dt);

  const dxT = target.x - enemy.x;
  const dzT = target.z - enemy.z;
  const distToTarget = Math.hypot(dxT, dzT);

  // Distance-based perception tick LOD
  const lod = enemiesConfig.aiLod;
  const perceptionInterval =
    distToTarget <= lod.nearDistanceM
      ? lod.nearTickSec
      : distToTarget <= lod.midDistanceM
        ? lod.midTickSec
        : lod.farTickSec;

  enemy.aiTickAccum += dt;
  if (enemy.aiTickAccum >= perceptionInterval) {
    enemy.aiTickAccum = 0;

    const enemyEye: Vec3 = { x: enemy.x, y: enemy.y + arch.eyeHeight, z: enemy.z };
    const targetEye: Vec3 = { x: target.x, y: target.y + target.eyeHeight, z: target.z };

    const angleToTarget = yawToward(enemy.x, enemy.z, target.x, target.z);
    const angleDiff = Math.abs(normalizeAngleRad(angleToTarget - enemy.yaw));
    const halfFov = ((arch.fovDeg * 0.5) * Math.PI) / 180;
    const inVisionCone =
      distToTarget <= arch.detectionRangeM &&
      (angleDiff <= halfFov || distToTarget < 11 || enemy.aiState === 'ENGAGE');

    const sees = inVisionCone && (arch.isMelee ? distToTarget < 34 : hasLineOfSight(enemyEye, targetEye, colliders));
    enemy.seesPlayer = sees && target.isPlayer ? true : sees;

    if (sees) {
      enemy.lastKnownPlayerX = target.x;
      enemy.lastKnownPlayerZ = target.z;
    } else if (recentPlayerShotHeard && distToTarget <= arch.hearingRangeM) {
      enemy.lastKnownPlayerX = player.x;
      enemy.lastKnownPlayerZ = player.z;
      if (enemy.aiState === 'PATROL') {
        enemy.aiState = arch.isMelee ? 'ENGAGE' : 'INVESTIGATE';
        enemy.stateTimer = 0;
        enemy.targetX = player.x;
        enemy.targetZ = player.z;
        if (arch.kind === 'zombie') onSnarl(enemy);
      }
    }

    // Stuck recovery
    const movedSinceCheck = Math.hypot(enemy.x - enemy.lastCheckX, enemy.z - enemy.lastCheckZ);
    if (enemy.aiState !== 'ENGAGE' && enemy.aiState !== 'RELOAD') {
      if (movedSinceCheck < lod.stuckDistanceThresholdM) {
        enemy.stuckTimer += perceptionInterval;
        if (enemy.stuckTimer >= lod.stuckTimeoutSec) {
          enemy.stuckTimer = 0;
          enemy.waypointIndex = (enemy.waypointIndex + 1) % arena.patrolWaypoints.length;
          const wp = arena.patrolWaypoints[enemy.waypointIndex];
          enemy.targetX = wp.x;
          enemy.targetZ = wp.z;
          enemy.aiState = 'PATROL';
        }
      } else {
        enemy.stuckTimer = 0;
        enemy.lastCheckX = enemy.x;
        enemy.lastCheckZ = enemy.z;
      }
    } else {
      enemy.stuckTimer = 0;
      enemy.lastCheckX = enemy.x;
      enemy.lastCheckZ = enemy.z;
    }
  }

  // Handle reload (humans/boss only)
  if (enemy.aiState === 'RELOAD') {
    enemy.reloadTimer -= dt;
    if (enemy.reloadTimer <= 0) {
      enemy.ammoInMag = arch.magazineSize;
      enemy.burstRemaining = 0;
      enemy.aiState = enemy.seesPlayer ? 'ENGAGE' : 'INVESTIGATE';
      enemy.stateTimer = 0;
    }
    return;
  }

  let moveSpeed = 0;
  let desiredX = enemy.targetX;
  let desiredZ = enemy.targetZ;
  let faceTarget = false;

  switch (enemy.aiState) {
    case 'PATROL': {
      if (enemy.seesPlayer) {
        enemy.aiState = 'ENGAGE';
        enemy.stateTimer = 0;
        enemy.reactionTimer = arch.reactionLatencySec;
        if (arch.kind === 'zombie') onSnarl(enemy);
        break;
      }
      const wp = arena.patrolWaypoints[enemy.waypointIndex];
      desiredX = wp.x;
      desiredZ = wp.z;
      moveSpeed = arch.patrolSpeed;
      if (Math.hypot(desiredX - enemy.x, desiredZ - enemy.z) < 1.5) {
        enemy.waypointIndex = (enemy.waypointIndex + 1) % arena.patrolWaypoints.length;
      }
      break;
    }

    case 'INVESTIGATE': {
      if (enemy.seesPlayer) {
        enemy.aiState = 'ENGAGE';
        enemy.stateTimer = 0;
        enemy.reactionTimer = arch.reactionLatencySec * 0.65;
        if (arch.kind === 'zombie') onSnarl(enemy);
        break;
      }
      if (enemy.lastKnownPlayerX !== null && enemy.lastKnownPlayerZ !== null) {
        desiredX = enemy.lastKnownPlayerX;
        desiredZ = enemy.lastKnownPlayerZ;
      }
      moveSpeed = arch.moveSpeed * 0.85;
      if (Math.hypot(desiredX - enemy.x, desiredZ - enemy.z) < 2.0 || enemy.stateTimer > 6.5) {
        enemy.aiState = 'PATROL';
        enemy.stateTimer = 0;
      }
      break;
    }

    case 'TAKE_COVER': {
      moveSpeed = arch.moveSpeed;
      if (Math.hypot(enemy.targetX - enemy.x, enemy.targetZ - enemy.z) < 1.2 || enemy.stateTimer > 3.2) {
        if (enemy.ammoInMag <= 0) {
          enemy.aiState = 'RELOAD';
          enemy.reloadTimer = arch.reloadSeconds;
        } else {
          enemy.aiState = 'ENGAGE';
          enemy.reactionTimer = arch.reactionLatencySec * 0.6;
        }
        enemy.stateTimer = 0;
      }
      break;
    }

    case 'ENGAGE': {
      faceTarget = true;

      // MELEE ZOMBIE BEHAVIOR: relentlessly rush & lunge swipe
      if (arch.isMelee) {
        desiredX = target.x;
        desiredZ = target.z;
        moveSpeed = distToTarget > arch.meleeRangeM * 0.8 ? arch.moveSpeed : arch.moveSpeed * 0.25;
        if (enemy.reactionTimer > 0) {
          enemy.reactionTimer = Math.max(0, enemy.reactionTimer - dt);
        } else if (distToTarget <= arch.meleeRangeM && enemy.cooldownTimer <= 0) {
          enemy.cooldownTimer = arch.burstCooldownSec;
          enemy.attackSwingTimer = 0.42;
          onSnarl(enemy);
          const origin: Vec3 = { x: enemy.x, y: enemy.y + 1.2, z: enemy.z };
          const dirX = dxT / (distToTarget || 1);
          const dirZ = dzT / (distToTarget || 1);
          onShotRequest({
            enemy,
            archetype: arch,
            origin,
            aimDir: { x: dirX, y: 0, z: dirZ },
            isMelee: true,
          });
        }
        break;
      }

      // RANGED HUMAN / BOSS BEHAVIOR
      if (!enemy.seesPlayer) {
        if (enemy.stateTimer > 1.8) {
          enemy.aiState = 'INVESTIGATE';
          enemy.stateTimer = 0;
        }
        break;
      }

      if (enemy.ammoInMag <= 0) {
        const cover = arch.retreatHpRatio > 0 ? pickBestCoverNode(enemy, target, arena, colliders) : null;
        if (cover) {
          enemy.targetX = cover.x;
          enemy.targetZ = cover.z;
          enemy.aiState = 'TAKE_COVER';
        } else {
          enemy.aiState = 'RELOAD';
          enemy.reloadTimer = arch.reloadSeconds;
        }
        enemy.stateTimer = 0;
        break;
      }

      if (arch.retreatHpRatio > 0 && enemy.hp / enemy.maxHp <= arch.retreatHpRatio && enemy.stateTimer > 1.6 && rng() < 0.35 * dt) {
        const cover = pickBestCoverNode(enemy, target, arena, colliders);
        if (cover) {
          enemy.targetX = cover.x;
          enemy.targetZ = cover.z;
          enemy.aiState = 'TAKE_COVER';
          enemy.stateTimer = 0;
          break;
        }
      }

      if (distToTarget > arch.preferredRangeMaxM) {
        desiredX = target.x;
        desiredZ = target.z;
        moveSpeed = arch.moveSpeed * 0.72;
      } else if (distToTarget < arch.preferredRangeMinM) {
        desiredX = enemy.x - (dxT / (distToTarget || 1)) * 4;
        desiredZ = enemy.z - (dzT / (distToTarget || 1)) * 4;
        moveSpeed = arch.moveSpeed * 0.58;
      } else {
        const side = enemy.id % 2 === 0 ? 1 : -1;
        const flip = Math.floor(enemy.stateTimer / 2.2) % 2 === 0 ? 1 : -1;
        const nx = dxT / (distToTarget || 1);
        const nz = dzT / (distToTarget || 1);
        desiredX = enemy.x + -nz * side * flip * 3;
        desiredZ = enemy.z + nx * side * flip * 3;
        moveSpeed = arch.moveSpeed * 0.42;
      }

      if (enemy.reactionTimer > 0) {
        enemy.reactionTimer = Math.max(0, enemy.reactionTimer - dt);
        break;
      }

      if (enemy.burstRemaining <= 0 && enemy.cooldownTimer <= 0) {
        enemy.burstRemaining = Math.min(arch.burstSize, enemy.ammoInMag);
      }

      if (enemy.burstRemaining > 0 && enemy.shotTimer <= 0 && enemy.ammoInMag > 0) {
        const origin: Vec3 = { x: enemy.x, y: enemy.y + arch.eyeHeight * 0.9, z: enemy.z };
        const targetY = target.y + target.eyeHeight * 0.78;
        const toX = target.x - origin.x;
        const toY = targetY - origin.y;
        const toZ = target.z - origin.z;
        const len = Math.hypot(toX, toY, toZ) || 1;
        const spreadRad = (arch.spreadDeg * Math.PI) / 180;
        const sx = (rng() - 0.5) * 2 * spreadRad;
        const sy = (rng() - 0.5) * 2 * spreadRad;
        const sz = (rng() - 0.5) * 2 * spreadRad;
        const dx = toX / len + sx;
        const dy = toY / len + sy;
        const dz = toZ / len + sz;
        const nLen = Math.hypot(dx, dy, dz) || 1;

        enemy.ammoInMag--;
        enemy.burstRemaining--;
        enemy.shotTimer = arch.shotIntervalSec;
        enemy.muzzleFlashTimer = 0.08;
        if (enemy.burstRemaining <= 0) {
          enemy.cooldownTimer = arch.burstCooldownSec * (0.85 + rng() * 0.3);
        }

        onShotRequest({
          enemy,
          archetype: arch,
          origin,
          aimDir: { x: dx / nLen, y: dy / nLen, z: dz / nLen },
          isMelee: false,
        });
      }
      break;
    }

    case 'DEAD':
      return;
  }

  // Turn smoothing
  const desiredYaw = faceTarget
    ? yawToward(enemy.x, enemy.z, target.x, target.z)
    : Math.hypot(desiredX - enemy.x, desiredZ - enemy.z) > 0.1
      ? yawToward(enemy.x, enemy.z, desiredX, desiredZ)
      : enemy.yaw;
  const yawDiff = normalizeAngleRad(desiredYaw - enemy.yaw);
  const maxTurn = (arch.kind === 'zombie' ? 8.5 : 6.5) * dt;
  enemy.yaw += Math.max(-maxTurn, Math.min(maxTurn, yawDiff));

  if (moveSpeed > 0.01) {
    const mdx = desiredX - enemy.x;
    const mdz = desiredZ - enemy.z;
    const mDist = Math.hypot(mdx, mdz);
    if (mDist > 0.1) {
      const stepX = (mdx / mDist) * moveSpeed * dt;
      const stepZ = (mdz / mDist) * moveSpeed * dt;
      const resolved = resolveCircleXZ(
        enemy.x + stepX,
        enemy.y,
        enemy.z + stepZ,
        arch.radius,
        arch.height,
        colliders,
        arena.halfWidthX,
        arena.halfDepthZ,
      );
      if (resolved.collided) {
        const tangentX = -mdz / mDist;
        const tangentZ = mdx / mDist;
        const alt = resolveCircleXZ(
          resolved.x + tangentX * moveSpeed * dt * 0.72,
          enemy.y,
          resolved.z + tangentZ * moveSpeed * dt * 0.72,
          arch.radius,
          arch.height,
          colliders,
          arena.halfWidthX,
          arena.halfDepthZ,
        );
        enemy.x = alt.x;
        enemy.z = alt.z;
      } else {
        enemy.x = resolved.x;
        enemy.z = resolved.z;
      }
      enemy.walkPhase += dt * moveSpeed * (arch.kind === 'zombie' ? 2.4 : 2.1);
    }
  }
}
