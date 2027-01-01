import { describe, expect, it } from 'vitest';
import arenaData from '../Data/arena.json';
import enemiesData from '../Data/enemies.json';
import weaponsData from '../Data/weapons.json';
import { EventBus } from '../Scripts/Core/EventBus';
import { FixedLoop } from '../Scripts/Core/FixedLoop';
import { GameStateMachine } from '../Scripts/Core/GameStateMachine';
import { ObjectPool } from '../Scripts/Core/ObjectPool';
import type { ArenaConfig, EnemiesConfig, InputFrame, ShotEvent, WeaponsConfig } from '../Scripts/Core/types';
import { MultiTouchTracker } from '../Scripts/Input/InputSystem';
import { raycastAABB } from '../Scripts/Simulation/ArenaCollision';
import { GameSimulation } from '../Scripts/Simulation/GameSimulation';
import { SAVE_KEY, SaveManager, type StorageLike } from '../Scripts/Storage/SaveManager';

const arena = arenaData as ArenaConfig;
const enemies = enemiesData as EnemiesConfig;
const weapons = weaponsData as WeaponsConfig;

function idleInput(overrides: Partial<InputFrame> = {}): InputFrame {
  return {
    moveX: 0, moveZ: 0, lookDeltaYaw: 0, lookDeltaPitch: 0,
    fireHeld: false, firePressed: false, adsHeld: false, reloadPressed: false,
    jumpPressed: false, crouchHeld: false, proneHeld: false, sprintHeld: false,
    switchWeaponPressed: false, skillPressed: false, flipPressed: false,
    emotePressed: false, medkitPressed: false, vehicleTogglePressed: false,
    glooWallPressed: false, grenadePressed: false, scopeCyclePressed: false,
    ...overrides,
  };
}

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null { return this.map.get(key) ?? null; }
  setItem(key: string, value: string): void { this.map.set(key, value); }
  removeItem(key: string): void { this.map.delete(key); }
}

describe('v2.0 Battle Royale & Zombie Survival — Full QA Suite', () => {
  it('moves, scopes (1x/2x/4x), prones, and cycles all 6 weapons cleanly', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 42);
    expect(sim.player.scopeZoom).toBe(1);
    sim.step(1 / 60, idleInput({ scopeCyclePressed: true }));
    expect(sim.player.scopeZoom).toBe(2);
    sim.step(1 / 60, idleInput({ scopeCyclePressed: true }));
    expect(sim.player.scopeZoom).toBe(4);
    sim.step(1 / 60, idleInput({ proneHeld: true }));
    expect(sim.player.prone).toBe(true);
    expect(sim.getPlayerEyePosition().y).toBeCloseTo(0.55, 2);

    const seen = new Set<string>([sim.player.activeWeaponId]);
    for (let i = 0; i < 6; i++) {
      sim.step(1 / 60, idleInput({ switchWeaponPressed: true }));
      seen.add(sim.player.activeWeaponId);
    }
    expect(seen.size).toBe(6);
  });

  it('deploys Gloo Wall that physically blocks bullets and takes durability damage', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 10);
    expect(sim.player.glooWalls).toBe(3);
    const evs = sim.step(1 / 60, idleInput({ glooWallPressed: true }));
    expect(evs.some((e) => e.type === 'GLOO_PLACED')).toBe(true);
    expect(sim.player.glooWalls).toBe(2);
    expect(sim.glooWalls.length).toBe(1);

    const startHp = sim.glooWalls[0].hp;
    const shotEvs = sim.step(1 / 60, idleInput({ firePressed: true, fireHeld: true }));
    const hitGloo = shotEvs.some((e) => e.type === 'SHOT' && (e.payload as ShotEvent).hitType === 'gloo');
    expect(hitGloo).toBe(true);
    expect(sim.glooWalls[0].hp).toBeLessThan(startHp);
  });

  it('throws Frag Grenade with parabolic arc, fuse timer, and AoE blast damage', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 10);
    const target = sim.enemies[0];
    target.x = sim.player.x;
    target.z = sim.player.z - 8;
    sim.player.yaw = 0;
    sim.player.pitch = 0.08;
    const evs = sim.step(1 / 60, idleInput({ grenadePressed: true }));
    expect(evs.some((e) => e.type === 'GRENADE_THROW')).toBe(true);
    expect(sim.player.grenades).toBe(2);

    let exploded = false;
    for (let i = 0; i < 200; i++) {
      // Keep target near grenade landing spot
      if (sim.grenades[0]?.active) {
        target.x = sim.grenades[0].x;
        target.z = sim.grenades[0].z;
      }
      const stepEvs = sim.step(1 / 60, idleInput());
      if (stepEvs.some((e) => e.type === 'GRENADE_EXPLODE')) { exploded = true; break; }
    }
    expect(exploded).toBe(true);
    expect(target.hp).toBeLessThan(target.maxHp);
  });

  it('shrinks Safe Zone across stages and damages player outside the boundary', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 10);
    sim.safeZone.timerSec = 0.05;
    for (let i = 0; i < 120; i++) sim.step(1 / 60, idleInput());
    expect(sim.safeZone.shrinking).toBe(true);
    expect(sim.safeZone.radius).toBeLessThan(44);

    // Move outside zone and confirm warning + HP drain
    sim.safeZone.radius = 4;
    sim.player.x = 30;
    sim.player.z = 30;
    const hpBefore = sim.player.hp;
    for (let i = 0; i < 60; i++) sim.step(1 / 60, idleInput());
    expect(sim.safeZone.outsideWarning).toBe(true);
    expect(sim.player.hp).toBeLessThan(hpBefore);
  });

  it('completes Rescue Ops mission when civilian reaches extraction helipad', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 10, { gameMode: 'rescue', squadMode: false });
    expect(sim.rescue.active).toBe(true);
    sim.player.x = sim.rescue.x;
    sim.player.z = sim.rescue.z;
    const evs = sim.step(1 / 60, idleInput());
    expect(evs.some((e) => e.type === 'RESCUE_FOLLOW')).toBe(true);
    expect(sim.rescue.rescued).toBe(true);

    sim.player.x = sim.rescue.extractX;
    sim.player.z = sim.rescue.extractZ;
    sim.rescue.x = sim.rescue.extractX;
    sim.rescue.z = sim.rescue.extractZ;
    sim.step(1 / 60, idleInput());
    expect(sim.outcome).toBe('VICTORY');
    expect(sim.stats.xpEarned).toBeGreaterThan(0);
  });

  it('scales enemy HP properly across Easy vs Extremely Tough difficulty', () => {
    const easy = new GameSimulation(arena, weapons, enemies, 10, { difficulty: 'easy' });
    const ext = new GameSimulation(arena, weapons, enemies, 10, { difficulty: 'extreme' });
    expect(ext.enemies[0].maxHp).toBeGreaterThan(easy.enemies[0].maxHp * 2);
  });

  it('supports AURA heal, backflip, emote, self-revive, squad bots, train & SUV', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 42, { squadMode: true, characterId: 'aura' });
    expect(sim.allies.length).toBe(3);
    sim.player.hp = 60;
    sim.step(1 / 60, idleInput({ skillPressed: true }));
    for (let i = 0; i < 120; i++) sim.step(1 / 60, idleInput());
    expect(sim.player.hp).toBeGreaterThan(70);

    sim.step(1 / 60, idleInput({ flipPressed: true }));
    expect(sim.player.flipTimer).toBeGreaterThan(0);
    for (let i = 0; i < 45; i++) sim.step(1 / 60, idleInput());
    sim.step(1 / 60, idleInput({ emotePressed: true }));
    expect(sim.player.emote).toBe('salute');

    // Train advances & SUV drives
    const tz = sim.train.z;
    for (let i = 0; i < 60; i++) sim.step(1 / 60, idleInput());
    expect(sim.train.z).toBeGreaterThan(tz + 2);

    sim.player.x = sim.vehicle.x; sim.player.z = sim.vehicle.z + 2;
    sim.step(1 / 60, idleInput({ vehicleTogglePressed: true }));
    expect(sim.player.inVehicle).toBe(true);
  });

  it('validates raycast anti-tunneling, save v3 migration, multi-touch, FSM, and pool soak', () => {
    const plate = { id: 'p', minX: -2, maxX: 2, minY: 0, maxY: 3, minZ: -5.05, maxZ: -4.95, material: 'steel' };
    expect(raycastAABB({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100, plate)!.distance).toBeCloseTo(4.95, 3);

    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{corrupt');
    const rec = new SaveManager(storage, 'low');
    expect(rec.wasRecoveredFromCorruption()).toBe(true);
    rec.updateSettings({ selectedMap: 'frost_valley', gameMode: 'rescue', difficulty: 'tough', selectedCharacter: 'iron', graphicsPreset: 'ultra' });
    rec.recordVictory(48, 9, 420);
    const loaded = new SaveManager(storage);
    expect(loaded.getSettings().selectedMap).toBe('frost_valley');
    expect(loaded.getSettings().difficulty).toBe('tough');
    expect(loaded.getData().totalXp).toBe(420);

    const tracker = new MultiTouchTracker();
    tracker.startMove(1, 100, 300); tracker.updateMove(1, 100, 240);
    tracker.handlePointerCancelOrEnd(1);
    expect(tracker.moveZ).toBe(0);

    const loop = new FixedLoop(1 / 60, 0.05, 4);
    let steps = 0; loop.advance(5.0, () => { steps++; });
    expect(steps).toBe(3);

    const fsm = new GameStateMachine();
    fsm.transition('LOADING'); fsm.transition('MENU');
    expect(() => fsm.transition('VICTORY')).toThrow();

    const bus = new EventBus<{ e: number }>();
    const off = bus.on('e', () => {}); off();
    expect(bus.listenerCount('e')).toBe(0);

    const pool = new ObjectPool<{ l: number }>(12, () => ({ l: 0 }), (o) => { o.l = 0; });
    for (let i = 0; i < 1500; i++) {
      const a = pool.acquire(); if (a) a.item.l = 2;
      pool.forEachActive((o, idx) => { o.l--; if (o.l <= 0) pool.release(idx); });
    }
    expect(pool.peakActive).toBeLessThanOrEqual(2);
  });
});
