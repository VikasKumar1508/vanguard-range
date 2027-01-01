import { describe, expect, it } from 'vitest';
import arenaData from '../Data/arena.json';
import controlsData from '../Data/controls.json';
import enemiesData from '../Data/enemies.json';
import presetsData from '../Data/graphics_presets.json';
import weaponsData from '../Data/weapons.json';
import type { ArenaConfig, EnemiesConfig, GraphicsPresetsConfig, WeaponsConfig } from '../Scripts/Core/types';
import { buildArenaColliders } from '../Scripts/Simulation/ArenaCollision';

const arena = arenaData as ArenaConfig;
const enemies = enemiesData as EnemiesConfig;
const weapons = weaponsData as WeaponsConfig;
const presets = presetsData as GraphicsPresetsConfig;

function pointInsideAnyCover(x: number, z: number, radius: number): string | null {
  const colliders = buildArenaColliders(arena);
  for (const box of colliders) {
    if (
      x + radius > box.minX &&
      x - radius < box.maxX &&
      z + radius > box.minZ &&
      z - radius < box.maxZ
    ) {
      return box.id;
    }
  }
  return null;
}

describe('Data-driven config integrity', () => {
  it('defines valid player spawn outside all colliders', () => {
    const hit = pointInsideAnyCover(arena.player.spawn.x, arena.player.spawn.z, arena.player.radius);
    expect(hit).toBeNull();
    expect(Math.abs(arena.player.spawn.x)).toBeLessThan(arena.halfWidthX - 1);
    expect(Math.abs(arena.player.spawn.z)).toBeLessThan(arena.halfDepthZ - 1);
  });

  it('defines all enemy spawns, waypoints, and cover nodes outside colliders', () => {
    for (const s of arena.enemySpawns) {
      expect(pointInsideAnyCover(s.x, s.z, 0.45)).toBeNull();
    }
    for (const wp of arena.patrolWaypoints) {
      expect(pointInsideAnyCover(wp.x, wp.z, 0.45)).toBeNull();
    }
    for (const cn of arena.coverNodes) {
      expect(pointInsideAnyCover(cn.x, cn.z, 0.45)).toBeNull();
    }
  });

  it('defines valid weapons referenced by defaultWeaponId', () => {
    expect(weapons.weapons[weapons.defaultWeaponId]).toBeDefined();
    for (const [id, def] of Object.entries(weapons.weapons)) {
      expect(def.id).toBe(id);
      expect(def.damage).toBeGreaterThan(0);
      expect(def.fireRateRpm).toBeGreaterThan(0);
      expect(def.magazineSize).toBeGreaterThan(0);
      expect(def.reloadSeconds).toBeGreaterThan(0);
      expect(def.rangeMeters).toBeGreaterThan(10);
      expect(def.minDamageRatio).toBeGreaterThan(0);
      expect(def.minDamageRatio).toBeLessThanOrEqual(1);
    }
  });

  it('defines valid enemy waves referencing existing archetypes', () => {
    expect(enemies.waves.length).toBeGreaterThanOrEqual(2);
    for (const wave of enemies.waves) {
      expect(wave.enemies.length).toBeGreaterThan(0);
      for (const archId of wave.enemies) {
        const arch = enemies.archetypes[archId];
        expect(arch).toBeDefined();
        expect(arch.maxHp).toBeGreaterThan(0);
        expect(arch.reactionLatencySec).toBeGreaterThan(0.1);
      }
    }
  });

  it('defines Low, Medium, and High graphics presets and valid control ranges', () => {
    expect(presets.presets.low.enableShadows).toBe(false);
    expect(presets.presets.low.targetFps).toBe(30);
    expect(presets.presets.medium.maxPixelRatio).toBeGreaterThanOrEqual(1.0);
    expect(presets.presets.high.maxPixelRatio).toBeGreaterThanOrEqual(presets.presets.medium.maxPixelRatio);
    expect(controlsData.defaults.lookSensitivity).toBeGreaterThanOrEqual(controlsData.ranges.lookSensitivity.min);
    expect(controlsData.defaults.lookSensitivity).toBeLessThanOrEqual(controlsData.ranges.lookSensitivity.max);
  });
});
