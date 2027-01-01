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
}

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function yawToward(fromX: number, fromZ: number, toX: number, toZ: number): number {
  // Forward is (-sin(yaw), -cos(yaw))
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}

function pickBestCoverNode(
  enemy: EnemyEntity,
  player: PlayerState,
  arena: ArenaConfig,
  colliders: readonly AABB[],
): { x: number; z: number } | null {
  let bestNode: { x: number; z: number } | null = null;
  let bestScore = -Infinity;
  const playerEye: Vec3 = { x: player.x, y: player.y + 1.5, z: player.z };

  for (const node of arena.coverNodes) {
    const distToEnemy = Math.hypot(node.x - enemy.x, node.z - enemy.z);
    const distToPlayer = Math.hypot(node.x - player.x, node.z - player.z);
    if (distToPlayer < 6) continue;
    const nodeEye: Vec3 = { x: node.x, y: 1.4, z: node.z };
    const occluded = !hasLineOfSight(nodeEye, playerEye, colliders);
    const score = (occluded ? 20 : 0) + distToPlayer * 0.4 - distToEnemy * 0.65;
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
  arena: ArenaConfig,
  enemiesConfig: EnemiesConfig,
  colliders: readonly AABB[],
  rng: () => number,
  onShotRequest: (req: EnemyShotRequest) => void,
  recentPlayerShotHeard: boolean,
): void {
  if (!enemy.alive) {
    enemy.deathTimer = Math.min(enemy.deathTimer + dt, 2.0);
    return;
  }

  const arch = enemiesConfig.archetypes[enemy.archetypeId];
  if (!arch) return;

  enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
  enemy.muzzleFlashTimer = Math.max(0, enemy.muzzleFlashTimer - dt);
  enemy.stateTimer += dt;
  enemy.cooldownTimer = Math.max(0, enemy.cooldownTimer - dt);
  enemy.shotTimer = Math.max(0, enemy.shotTimer - dt);

  const dxP = player.x - enemy.x;
  const dzP = player.z - enemy.z;
  const distToPlayer = Math.hypot(dxP, dzP);

  // Distance-based perception tick LOD
  const lod = enemiesConfig.aiLod;
  const perceptionInterval =
    distToPlayer <= lod.nearDistanceM
      ? lod.nearTickSec
      : distToPlayer <= lod.midDistanceM
        ? lod.midTickSec
        : lod.farTickSec;

  enemy.aiTickAccum += dt;
  if (enemy.aiTickAccum >= perceptionInterval) {
    enemy.aiTickAccum = 0;

    const enemyEye: Vec3 = { x: enemy.x, y: enemy.y + arch.eyeHeight, z: enemy.z };
    const playerEye: Vec3 = {
      x: player.x,
      y: player.y + (player.crouching ? arena.player.crouchEyeHeight : arena.player.standEyeHeight),
      z: player.z,
    };

    const angleToPlayer = yawToward(enemy.x, enemy.z, player.x, player.z);
    const angleDiff = Math.abs(normalizeAngleRad(angleToPlayer - enemy.yaw));
    const halfFov = ((arch.fovDeg * 0.5) * Math.PI) / 180;
    const inVisionCone =
      distToPlayer <= arch.detectionRangeM &&
      (angleDiff <= halfFov || distToPlayer < 8.5 || enemy.aiState === 'ENGAGE');

    const sees = inVisionCone && hasLineOfSight(enemyEye, playerEye, colliders);
    enemy.seesPlayer = sees;

    if (sees) {
      enemy.lastKnownPlayerX = player.x;
      enemy.lastKnownPlayerZ = player.z;
    } else if (recentPlayerShotHeard && distToPlayer <= arch.hearingRangeM) {
      enemy.lastKnownPlayerX = player.x;
      enemy.lastKnownPlayerZ = player.z;
      if (enemy.aiState === 'PATROL') {
        enemy.aiState = 'INVESTIGATE';
        enemy.stateTimer = 0;
        enemy.targetX = player.x;
        enemy.targetZ = player.z;
      }
    }

    // Stuck recovery check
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

  // Handle reloading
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
  let facePlayer = false;

  switch (enemy.aiState) {
    case 'PATROL': {
      if (enemy.seesPlayer) {
        enemy.aiState = 'ENGAGE';
        enemy.stateTimer = 0;
        enemy.reactionTimer = arch.reactionLatencySec;
        break;
      }
      const wp = arena.patrolWaypoints[enemy.waypointIndex];
      desiredX = wp.x;
      desiredZ = wp.z;
      moveSpeed = arch.patrolSpeed;
      if (Math.hypot(desiredX - enemy.x, desiredZ - enemy.z) < 1.35) {
        enemy.waypointIndex = (enemy.waypointIndex + 1) % arena.patrolWaypoints.length;
      }
      break;
    }

    case 'INVESTIGATE': {
      if (enemy.seesPlayer) {
        enemy.aiState = 'ENGAGE';
        enemy.stateTimer = 0;
        enemy.reactionTimer = arch.reactionLatencySec * 0.7;
        break;
      }
      if (enemy.lastKnownPlayerX !== null && enemy.lastKnownPlayerZ !== null) {
        desiredX = enemy.lastKnownPlayerX;
        desiredZ = enemy.lastKnownPlayerZ;
      }
      moveSpeed = arch.moveSpeed * 0.85;
      if (Math.hypot(desiredX - enemy.x, desiredZ - enemy.z) < 1.8 || enemy.stateTimer > 6.5) {
        enemy.aiState = 'PATROL';
        enemy.stateTimer = 0;
      }
      break;
    }

    case 'TAKE_COVER': {
      moveSpeed = arch.moveSpeed;
      if (Math.hypot(enemy.targetX - enemy.x, enemy.targetZ - enemy.z) < 1.1 || enemy.stateTimer > 3.2) {
        if (enemy.ammoInMag <= 0) {
          enemy.aiState = 'RELOAD';
          enemy.reloadTimer = arch.reloadSeconds;
        } else {
          enemy.aiState = 'ENGAGE';
          enemy.reactionTimer = arch.reactionLatencySec * 0.65;
        }
        enemy.stateTimer = 0;
      }
      break;
    }

    case 'ENGAGE': {
      facePlayer = true;
      if (!enemy.seesPlayer) {
        if (enemy.stateTimer > 1.8) {
          enemy.aiState = 'INVESTIGATE';
          enemy.stateTimer = 0;
        }
        break;
      }

      // Retreat to cover on low HP or empty mag
      if (enemy.ammoInMag <= 0) {
        const cover = pickBestCoverNode(enemy, player, arena, colliders);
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

      if (enemy.hp / enemy.maxHp <= arch.retreatHpRatio && enemy.stateTimer > 1.6 && rng() < 0.35 * dt) {
        const cover = pickBestCoverNode(enemy, player, arena, colliders);
        if (cover) {
          enemy.targetX = cover.x;
          enemy.targetZ = cover.z;
          enemy.aiState = 'TAKE_COVER';
          enemy.stateTimer = 0;
          break;
        }
      }

      // Strafe / maintain preferred engagement range
      if (distToPlayer > arch.preferredRangeMaxM) {
        desiredX = player.x;
        desiredZ = player.z;
        moveSpeed = arch.moveSpeed * 0.72;
      } else if (distToPlayer < arch.preferredRangeMinM) {
        desiredX = enemy.x - (dxP / (distToPlayer || 1)) * 4;
        desiredZ = enemy.z - (dzP / (distToPlayer || 1)) * 4;
        moveSpeed = arch.moveSpeed * 0.58;
      } else {
        // Light tactical strafe perpendicular to player direction
        const side = enemy.id % 2 === 0 ? 1 : -1;
        const flip = Math.floor(enemy.stateTimer / 2.2) % 2 === 0 ? 1 : -1;
        const nx = dxP / (distToPlayer || 1);
        const nz = dzP / (distToPlayer || 1);
        desiredX = enemy.x + -nz * side * flip * 3;
        desiredZ = enemy.z + nx * side * flip * 3;
        moveSpeed = arch.moveSpeed * 0.42;
      }

      // Fair reaction latency before firing first shot
      if (enemy.reactionTimer > 0) {
        enemy.reactionTimer = Math.max(0, enemy.reactionTimer - dt);
        break;
      }

      // Burst firing cadence
      if (enemy.burstRemaining <= 0 && enemy.cooldownTimer <= 0) {
        enemy.burstRemaining = Math.min(arch.burstSize, enemy.ammoInMag);
      }

      if (enemy.burstRemaining > 0 && enemy.shotTimer <= 0 && enemy.ammoInMag > 0) {
        const origin: Vec3 = { x: enemy.x, y: enemy.y + arch.eyeHeight * 0.9, z: enemy.z };
        const targetY =
          player.y + (player.crouching ? arena.player.crouchEyeHeight * 0.78 : arena.player.standEyeHeight * 0.78);
        const toX = player.x - origin.x;
        const toY = targetY - origin.y;
        const toZ = player.z - origin.z;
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
        });
      }
      break;
    }

    case 'DEAD':
      return;
  }

  // Apply facing turn smoothing
  const desiredYaw = facePlayer
    ? yawToward(enemy.x, enemy.z, player.x, player.z)
    : Math.hypot(desiredX - enemy.x, desiredZ - enemy.z) > 0.1
      ? yawToward(enemy.x, enemy.z, desiredX, desiredZ)
      : enemy.yaw;
  const yawDiff = normalizeAngleRad(desiredYaw - enemy.yaw);
  const maxTurn = 6.5 * dt;
  enemy.yaw += Math.max(-maxTurn, Math.min(maxTurn, yawDiff));

  // Move with obstacle avoidance slide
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
        // Simple tangential slide nudge to escape cover corners cleanly
        const tangentX = -mdz / mDist;
        const tangentZ = mdx / mDist;
        const alt = resolveCircleXZ(
          resolved.x + tangentX * moveSpeed * dt * 0.65,
          enemy.y,
          resolved.z + tangentZ * moveSpeed * dt * 0.65,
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
    }
  }
}
