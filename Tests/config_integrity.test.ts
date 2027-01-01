import { describe, expect, it } from 'vitest';
import arenaData from '../Data/arena.json';
import charactersData from '../Data/characters.json';
import controlsData from '../Data/controls.json';
import enemiesData from '../Data/enemies.json';
import presetsData from '../Data/graphics_presets.json';
import weaponsData from '../Data/weapons.json';
import type { ArenaConfig, CharactersConfig, EnemiesConfig, GraphicsPresetsConfig, WeaponsConfig } from '../Scripts/Core/types';
import { buildArenaColliders } from '../Scripts/Simulation/ArenaCollision';

const arena = arenaData as ArenaConfig;
const characters = charactersData as CharactersConfig;
const enemies = enemiesData as EnemiesConfig;
const weapons = weaponsData as WeaponsConfig;
const presets = presetsData as GraphicsPresetsConfig;

function pointInsideAnyCover(x: number, z: number, radius: number): string | null {
  const colliders = buildArenaColliders(arena);
  for (const box of colliders) {
    if (x + radius > box.minX && x - radius < box.maxX && z + radius > box.minZ && z - radius < box.maxZ) return box.id;
  }
  return null;
}

describe('v2.0 Data-driven config integrity', () => {
  it('places player, vehicle, enemy spawns, waypoints, and cover nodes outside colliders', () => {
    expect(pointInsideAnyCover(arena.player.spawn.x, arena.player.spawn.z, arena.player.radius)).toBeNull();
    expect(pointInsideAnyCover(arena.vehicle.spawnX, arena.vehicle.spawnZ, arena.vehicle.width * 0.5)).toBeNull();
    for (const s of arena.enemySpawns) expect(pointInsideAnyCover(s.x, s.z, 0.5)).toBeNull();
    for (const wp of arena.patrolWaypoints) expect(pointInsideAnyCover(wp.x, wp.z, 0.45)).toBeNull();
    for (const cn of arena.coverNodes) expect(pointInsideAnyCover(cn.x, cn.z, 0.45)).toBeNull();
  });

  it('defines 4 diverse operators (AURA, BLITZ, IRON, SHADE)', () => {
    expect(Object.keys(characters.characters).sort()).toEqual(['aura', 'blitz', 'iron', 'shade']);
    expect(characters.characters.iron.build).toBeGreaterThan(characters.characters.shade.build);
  });

  it('defines 6 weapon categories (AR, SMG, Shotgun, Sniper, LMG, Pistol)', () => {
    expect(Object.keys(weapons.weapons).length).toBe(6);
    expect(weapons.weapons.shotgun_k88.pellets).toBe(7);
    expect(weapons.weapons.sniper_m24.adsFovDeg).toBeLessThan(30);
    expect(weapons.weapons.lmg_l90.magazineSize).toBe(60);
  });

  it('defines 4 waves, zombies, boss, 4 graphics tiers, and HUD opacity', () => {
    expect(enemies.waves.length).toBe(4);
    expect(presets.presets.ultra).toBeDefined();
    expect(presets.presets.low.enableShadows).toBe(false);
    expect(controlsData.ranges.hudOpacity.max).toBe(1.0);
  });
});
