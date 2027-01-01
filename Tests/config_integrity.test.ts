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

describe('Phase 1 data-driven config integrity', () => {
  it('places player, vehicle, enemy spawns, waypoints, and cover nodes outside colliders', () => {
    expect(pointInsideAnyCover(arena.player.spawn.x, arena.player.spawn.z, arena.player.radius)).toBeNull();
    expect(pointInsideAnyCover(arena.vehicle.spawnX, arena.vehicle.spawnZ, arena.vehicle.width * 0.5)).toBeNull();
    for (const s of arena.enemySpawns) {
      expect(pointInsideAnyCover(s.x, s.z, 0.5)).toBeNull();
    }
    for (const wp of arena.patrolWaypoints) {
      expect(pointInsideAnyCover(wp.x, wp.z, 0.45)).toBeNull();
    }
    for (const cn of arena.coverNodes) {
      expect(pointInsideAnyCover(cn.x, cn.z, 0.45)).toBeNull();
    }
  });

  it('defines valid operators AURA and BLITZ', () => {
    expect(characters.characters.aura).toBeDefined();
    expect(characters.characters.blitz).toBeDefined();
    expect(characters.characters.aura.healPerSec).toBeGreaterThan(0);
    expect(characters.characters.blitz.speedBoost).toBeGreaterThan(characters.characters.aura.speedBoost);
  });

  it('defines 3 weapons including multi-pellet shotgun', () => {
    expect(weapons.weapons[weapons.defaultWeaponId]).toBeDefined();
    expect(weapons.weapons.shotgun_k88.pellets).toBe(7);
    expect(weapons.weapons.sidearm_p9).toBeDefined();
  });

  it('defines 4 waves with zombies, humans, and juggernaut boss', () => {
    expect(enemies.waves.length).toBe(4);
    expect(enemies.archetypes.zombie_shambler.isMelee).toBe(true);
    expect(enemies.archetypes.zombie_runner.kind).toBe('zombie');
    expect(enemies.archetypes.juggernaut.kind).toBe('boss');
    for (const w of enemies.waves) {
      for (const id of w.enemies) {
        expect(enemies.archetypes[id]).toBeDefined();
      }
    }
  });

  it('defines valid graphics presets and audio bus control ranges', () => {
    expect(presets.presets.low.enableShadows).toBe(false);
    expect(controlsData.ranges.musicVolume.max).toBe(1.0);
    expect(controlsData.ranges.ambienceVolume.max).toBe(1.0);
  });
});
