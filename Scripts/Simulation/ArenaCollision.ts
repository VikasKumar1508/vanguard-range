import type { AABB, ArenaConfig, EnemyEntity, RayHitResult, Vec3 } from '../Core/types';

export function buildArenaColliders(config: ArenaConfig): AABB[] {
  const boxes: AABB[] = [];
  const hw = config.halfWidthX;
  const hd = config.halfDepthZ;
  const wt = config.wallThickness;
  const wh = config.wallHeight;

  // Perimeter walls
  boxes.push({
    id: 'wall_north',
    minX: -hw - wt,
    maxX: hw + wt,
    minY: 0,
    maxY: wh,
    minZ: -hd - wt,
    maxZ: -hd,
    material: 'wall',
  });
  boxes.push({
    id: 'wall_south',
    minX: -hw - wt,
    maxX: hw + wt,
    minY: 0,
    maxY: wh,
    minZ: hd,
    maxZ: hd + wt,
    material: 'wall',
  });
  boxes.push({
    id: 'wall_west',
    minX: -hw - wt,
    maxX: -hw,
    minY: 0,
    maxY: wh,
    minZ: -hd,
    maxZ: hd,
    material: 'wall',
  });
  boxes.push({
    id: 'wall_east',
    minX: hw,
    maxX: hw + wt,
    minY: 0,
    maxY: wh,
    minZ: -hd,
    maxZ: hd,
    material: 'wall',
  });

  // Interior cover blocks
  for (const c of config.covers) {
    boxes.push({
      id: c.id,
      minX: c.x - c.w * 0.5,
      maxX: c.x + c.w * 0.5,
      minY: 0,
      maxY: c.h,
      minZ: c.z - c.d * 0.5,
      maxZ: c.z + c.d * 0.5,
      material: c.material,
    });
  }

  return boxes;
}

export function resolveCircleXZ(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  colliders: readonly AABB[],
  halfWidthX: number,
  halfDepthZ: number,
): { x: number; z: number; collided: boolean } {
  let rx = x;
  let rz = z;
  let collided = false;

  // Hard world boundary clamp (prevents tunneling out of bounds)
  const limitX = halfWidthX - radius;
  const limitZ = halfDepthZ - radius;
  if (rx < -limitX) {
    rx = -limitX;
    collided = true;
  } else if (rx > limitX) {
    rx = limitX;
    collided = true;
  }
  if (rz < -limitZ) {
    rz = -limitZ;
    collided = true;
  } else if (rz > limitZ) {
    rz = limitZ;
    collided = true;
  }

  // Two-pass circle-AABB pushout for corner stability
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      if (y >= box.maxY - 0.05 || y + height <= box.minY) continue;

      const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        collided = true;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          rx += (dx / dist) * overlap;
          rz += (dz / dist) * overlap;
        } else {
          // Center is inside the box; push out along minimum penetration axis
          const penLeft = Math.abs(rx - box.minX);
          const penRight = Math.abs(box.maxX - rx);
          const penFront = Math.abs(rz - box.minZ);
          const penBack = Math.abs(box.maxZ - rz);
          const minPen = Math.min(penLeft, penRight, penFront, penBack);
          if (minPen === penLeft) rx = box.minX - radius;
          else if (minPen === penRight) rx = box.maxX + radius;
          else if (minPen === penFront) rz = box.minZ - radius;
          else rz = box.maxZ + radius;
        }
      }
    }
  }

  return { x: rx, z: rz, collided };
}

export function getGroundHeightAt(
  x: number,
  z: number,
  radius: number,
  currentY: number,
  colliders: readonly AABB[],
): number {
  let maxGround = 0;
  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    if (box.material === 'wall') continue;
    if (
      x + radius * 0.6 > box.minX &&
      x - radius * 0.6 < box.maxX &&
      z + radius * 0.6 > box.minZ &&
      z - radius * 0.6 < box.maxZ
    ) {
      if (currentY >= box.maxY - 0.35 && box.maxY > maxGround) {
        maxGround = box.maxY;
      }
    }
  }
  return maxGround;
}

export function raycastAABB(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  box: AABB,
): { distance: number; normal: Vec3 } | null {
  let tMin = 0;
  let tMax = maxDist;
  let hitNormal: Vec3 = { x: 0, y: 1, z: 0 };

  const axes: Array<['x' | 'y' | 'z', number, number]> = [
    ['x', box.minX, box.maxX],
    ['y', box.minY, box.maxY],
    ['z', box.minZ, box.maxZ],
  ];

  for (const [axis, bMin, bMax] of axes) {
    const o = origin[axis];
    const d = dir[axis];
    if (Math.abs(d) < 1e-8) {
      if (o < bMin || o > bMax) return null;
    } else {
      let t1 = (bMin - o) / d;
      let t2 = (bMax - o) / d;
      let nSign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        nSign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        hitNormal = {
          x: axis === 'x' ? nSign : 0,
          y: axis === 'y' ? nSign : 0,
          z: axis === 'z' ? nSign : 0,
        };
      }
      if (t2 < tMax) {
        tMax = t2;
      }
      if (tMin > tMax) return null;
    }
  }

  if (tMin < 0 || tMin > maxDist) return null;
  return { distance: tMin, normal: hitNormal };
}

export function raycastSphere(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
): number | null {
  const ox = origin.x - cx;
  const oy = origin.y - cy;
  const oz = origin.z - cz;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const t = -b - sqrtD;
  if (t >= 0 && t <= maxDist) return t;
  const t2 = -b + sqrtD;
  if (t2 >= 0 && t2 <= maxDist && c <= 0) return 0;
  return null;
}

export function raycastWorld(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  colliders: readonly AABB[],
): RayHitResult {
  let closestDist = maxDist;
  let hit = false;
  let hitNormal: Vec3 = { x: 0, y: 1, z: 0 };

  // Check floor plane y = 0
  if (dir.y < -1e-6 && origin.y > 0) {
    const tFloor = -origin.y / dir.y;
    if (tFloor >= 0 && tFloor < closestDist) {
      closestDist = tFloor;
      hit = true;
      hitNormal = { x: 0, y: 1, z: 0 };
    }
  }

  for (let i = 0; i < colliders.length; i++) {
    const res = raycastAABB(origin, dir, closestDist, colliders[i]);
    if (res && res.distance < closestDist) {
      closestDist = res.distance;
      hit = true;
      hitNormal = res.normal;
    }
  }

  return {
    hit,
    distance: closestDist,
    point: {
      x: origin.x + dir.x * closestDist,
      y: origin.y + dir.y * closestDist,
      z: origin.z + dir.z * closestDist,
    },
    normal: hitNormal,
    kind: 'world',
    enemyId: null,
  };
}

export function raycastEnemyHit(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  enemy: EnemyEntity,
  radius: number,
  height: number,
): { distance: number; isHead: boolean; normal: Vec3 } | null {
  if (!enemy.alive) return null;

  // Head sphere hitbox
  const headRadius = radius * 0.56;
  const headY = enemy.y + height - headRadius * 0.92;
  const headT = raycastSphere(origin, dir, maxDist, enemy.x, headY, enemy.z, headRadius);

  // Body AABB hitbox matching silhouette closely
  const bodyBox: AABB = {
    id: `enemy_${enemy.id}`,
    minX: enemy.x - radius,
    maxX: enemy.x + radius,
    minY: enemy.y,
    maxY: enemy.y + height - headRadius * 1.45,
    minZ: enemy.z - radius,
    maxZ: enemy.z + radius,
    material: 'enemy',
  };
  const bodyHit = raycastAABB(origin, dir, maxDist, bodyBox);

  if (headT !== null && (bodyHit === null || headT <= bodyHit.distance)) {
    const hx = origin.x + dir.x * headT - enemy.x;
    const hy = origin.y + dir.y * headT - headY;
    const hz = origin.z + dir.z * headT - enemy.z;
    const len = Math.hypot(hx, hy, hz) || 1;
    return {
      distance: headT,
      isHead: true,
      normal: { x: hx / len, y: hy / len, z: hz / len },
    };
  }

  if (bodyHit !== null) {
    return {
      distance: bodyHit.distance,
      isHead: false,
      normal: bodyHit.normal,
    };
  }

  return null;
}

export function hasLineOfSight(
  a: Vec3,
  b: Vec3,
  colliders: readonly AABB[],
): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return true;
  const dir: Vec3 = { x: dx / dist, y: dy / dist, z: dz / dist };
  const worldHit = raycastWorld(a, dir, dist - 0.15, colliders);
  return !worldHit.hit;
}
