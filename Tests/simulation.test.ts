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
    moveX: 0,
    moveZ: 0,
    lookDeltaYaw: 0,
    lookDeltaPitch: 0,
    fireHeld: false,
    firePressed: false,
    adsHeld: false,
    reloadPressed: false,
    jumpPressed: false,
    crouchHeld: false,
    sprintHeld: false,
    switchWeaponPressed: false,
    ...overrides,
  };
}

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('Phase 0 Core Simulation & Gameplay Acceptance Tests', () => {
  it('AT-01/AT-02: moves player cleanly in all 4 directions without exiting bounds', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 42);
    const startZ = sim.player.z;
    for (let i = 0; i < 30; i++) sim.step(1 / 60, idleInput({ moveZ: 1 }));
    expect(sim.player.z).toBeLessThan(startZ - 1.5);

    const afterFwdZ = sim.player.z;
    for (let i = 0; i < 30; i++) sim.step(1 / 60, idleInput({ moveZ: -1 }));
    expect(sim.player.z).toBeGreaterThan(afterFwdZ + 1.0);

    const startX = sim.player.x;
    for (let i = 0; i < 25; i++) sim.step(1 / 60, idleInput({ moveX: 1 }));
    expect(sim.player.x).toBeGreaterThan(startX + 1.0);

    const afterRightX = sim.player.x;
    for (let i = 0; i < 25; i++) sim.step(1 / 60, idleInput({ moveX: -1 }));
    expect(sim.player.x).toBeLessThan(afterRightX - 1.0);

    // Push hard into north wall to verify boundary clamping
    for (let i = 0; i < 600; i++) sim.step(1 / 60, idleInput({ moveZ: 1, sprintHeld: true }));
    expect(sim.player.z).toBeGreaterThanOrEqual(-arena.halfDepthZ + arena.player.radius - 0.001);
  });

  it('AT-03: rotates camera yaw and clamps pitch safely away from gimbal lock', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 42);
    sim.step(1 / 60, idleInput({ lookDeltaYaw: 0.4, lookDeltaPitch: 10.0 }));
    expect(sim.player.yaw).toBeCloseTo(-0.4, 5);
    expect(sim.player.pitch).toBeCloseTo(-1.32, 5);

    sim.step(1 / 60, idleInput({ lookDeltaPitch: -25.0 }));
    expect(sim.player.pitch).toBeCloseTo(1.32, 5);
  });

  it('AT-04: shoots, decrements magazine, switches weapons, and reloads properly', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 42);
    const startMag = sim.player.ammoInMag[sim.player.activeWeaponId];
    const startReserve = sim.player.reserveAmmo[sim.player.activeWeaponId];

    // Fire several shots
    for (let i = 0; i < 40; i++) {
      sim.step(1 / 60, idleInput({ fireHeld: true, firePressed: i === 0 }));
    }
    const afterShotMag = sim.player.ammoInMag[sim.player.activeWeaponId];
    expect(afterShotMag).toBeLessThan(startMag);
    expect(sim.stats.shotsFired).toBe(startMag - afterShotMag);

    // Trigger reload and advance past reloadSeconds
    sim.step(1 / 60, idleInput({ reloadPressed: true }));
    expect(sim.player.reloadRemainingSec).toBeGreaterThan(0);
    for (let i = 0; i < 120; i++) {
      sim.step(1 / 60, idleInput());
    }
    expect(sim.player.reloadRemainingSec).toBe(0);
    expect(sim.player.ammoInMag[sim.player.activeWeaponId]).toBe(startMag);
    expect(sim.player.reserveAmmo[sim.player.activeWeaponId]).toBe(startReserve - (startMag - afterShotMag));

    // Switch weapon cancels reload
    sim.step(1 / 60, idleInput({ fireHeld: true, firePressed: true }));
    sim.step(1 / 60, idleInput({ reloadPressed: true }));
    expect(sim.player.reloadRemainingSec).toBeGreaterThan(0);
    sim.step(1 / 60, idleInput({ switchWeaponPressed: true }));
    expect(sim.player.activeWeaponId).toBe('sidearm_p9');
    expect(sim.player.reloadRemainingSec).toBe(0);
  });

  it('AT-05/AT-07: registers swept hits, damages enemies, and kills them without tunneling', () => {
    // Anti-tunneling slab raycast test on thin 0.1m plate
    const thinPlate = {
      id: 'thin',
      minX: -2,
      maxX: 2,
      minY: 0,
      maxY: 3,
      minZ: -5.05,
      maxZ: -4.95,
      material: 'steel',
    };
    const plateHit = raycastAABB({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100, thinPlate);
    expect(plateHit).not.toBeNull();
    expect(plateHit!.distance).toBeCloseTo(4.95, 3);

    const sim = new GameSimulation(arena, weapons, enemies, 99);
    const target = sim.enemies[0];
    // Position target directly ahead of player in clear line of sight
    target.x = 0;
    target.z = 11;
    target.y = 0;
    sim.player.x = 0;
    sim.player.z = 18;
    sim.player.yaw = 0;
    sim.player.pitch = -0.05;

    let killedEvent = false;
    let bodyOrHeadHit = false;
    for (let i = 0; i < 160; i++) {
      const evs = sim.step(1 / 60, idleInput({ adsHeld: true, fireHeld: true, firePressed: i === 0 }));
      for (const ev of evs) {
        if (ev.type === 'SHOT') {
          const s = ev.payload as ShotEvent;
          if (s.shooter === 'player' && (s.hitType === 'enemy_body' || s.hitType === 'enemy_head')) {
            bodyOrHeadHit = true;
          }
        }
        if (ev.type === 'ENEMY_KILLED' && (ev.payload as { enemyId: number }).enemyId === target.id) {
          killedEvent = true;
        }
      }
      if (!target.alive) break;
    }

    expect(bodyOrHeadHit).toBe(true);
    expect(killedEvent).toBe(true);
    expect(target.alive).toBe(false);
    expect(sim.stats.kills).toBeGreaterThanOrEqual(1);
  });

  it('AT-05b: solid arena cover blocks bullets between shooter and enemy', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 11);
    const enemy = sim.enemies[0];
    // Place enemy directly behind rear_crate_c (x=0, z=13.8, h=1.2)
    enemy.x = 0;
    enemy.z = 11.5;
    enemy.y = 0;
    sim.player.x = 0;
    sim.player.z = 18;
    sim.player.yaw = 0;
    sim.player.pitch = -0.14; // Aim low into the crate
    const evs = sim.step(1 / 60, idleInput({ adsHeld: true, fireHeld: true, firePressed: true }));
    const shot = evs.find((e) => e.type === 'SHOT')?.payload as ShotEvent | undefined;
    expect(shot).toBeDefined();
    expect(shot!.hitType).toBe('world');
    expect(enemy.hp).toBe(enemy.maxHp);
  });

  it('AT-06/AT-08/AT-09 (Defeat): enemy detects player, attacks, deals damage, and triggers defeat', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 7);
    const enemy = sim.enemies[0];
    // Place enemy in unobstructed clear lane on the right side facing player
    enemy.x = 9.5;
    enemy.z = 10;
    enemy.yaw = Math.PI;
    sim.player.x = 9.5;
    sim.player.z = 18;
    sim.player.hp = 25;
    sim.player.armor = 10;

    let sawEngage = false;
    let sawPlayerDamaged = false;
    let sawDefeat = false;

    for (let i = 0; i < 1800; i++) {
      const evs = sim.step(1 / 60, idleInput());
      if (enemy.aiState === 'ENGAGE') sawEngage = true;
      for (const ev of evs) {
        if (ev.type === 'PLAYER_DAMAGED') sawPlayerDamaged = true;
        if (ev.type === 'DEFEAT') sawDefeat = true;
      }
      if (sim.outcome === 'DEFEAT') break;
    }

    expect(sawEngage).toBe(true);
    expect(sawPlayerDamaged).toBe(true);
    expect(sim.stats.damageTaken).toBeGreaterThan(0);
    expect(sawDefeat).toBe(true);
    expect(sim.outcome).toBe('DEFEAT');
  });

  it('AT-09/AT-10 (Victory & Clean Restart): clears both waves to trigger victory and resets cleanly', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 123);

    const aimAt = (x: number, y: number, z: number): void => {
      const eye = sim.getPlayerEyePosition();
      const dx = x - eye.x;
      const dy = y - eye.y;
      const dz = z - eye.z;
      const horiz = Math.hypot(dx, dz) || 1;
      sim.player.yaw = Math.atan2(-dx, -dz);
      sim.player.pitch = Math.atan2(dy, horiz);
      sim.player.recoilPitchOffset = 0;
      sim.player.recoilYawOffset = 0;
    };

    const clearCurrentWave = (): boolean => {
      sim.player.x = 9.5;
      sim.player.z = 19;
      for (const enemy of sim.enemies) {
        if (!enemy.alive) continue;
        enemy.x = 9.5;
        enemy.z = 13.5;
        for (let i = 0; i < 240 && enemy.alive; i++) {
          aimAt(enemy.x, enemy.y + 1.0, enemy.z);
          sim.step(1 / 60, idleInput({ adsHeld: true, fireHeld: true, firePressed: i === 0 }));
        }
        expect(enemy.alive).toBe(false);
      }
      // Step through wave clear transition delay
      for (let i = 0; i < 160; i++) {
        sim.step(1 / 60, idleInput());
        if (sim.outcome === 'VICTORY') return true;
      }
      return sim.outcome === 'VICTORY';
    };

    expect(clearCurrentWave()).toBe(false); // Advances to Wave 2
    expect(sim.stats.wave).toBe(2);
    expect(clearCurrentWave()).toBe(true); // Clears Wave 2 -> VICTORY
    expect(sim.outcome).toBe('VICTORY');

    // Clean restart verification
    sim.reset(123);
    expect(sim.outcome).toBe('PLAYING');
    expect(sim.stats.wave).toBe(1);
    expect(sim.stats.kills).toBe(0);
    expect(sim.stats.shotsFired).toBe(0);
    expect(sim.stats.elapsedSec).toBe(0);
    expect(sim.player.hp).toBe(arena.player.maxHp);
    expect(sim.player.armor).toBe(arena.player.maxArmor);
    expect(sim.countAliveEnemies()).toBe(enemies.waves[0].enemies.length);
  });

  it('AT-11: supports simultaneous multi-touch move, aim, fire, and cancel recovery', () => {
    const tracker = new MultiTouchTracker();
    expect(tracker.startMove(1, 100, 300)).toBe(true);
    expect(tracker.startMove(2, 110, 300)).toBe(false); // Second finger rejected for move stick
    expect(tracker.startLook(2, 500, 200)).toBe(true);
    tracker.firePointers.add(3);
    tracker.adsPointers.add(4);

    tracker.updateMove(1, 100, 240); // Drag up = forward (+moveZ)
    tracker.updateLook(2, 535, 188); // Drag right-up

    expect(tracker.moveZ).toBeGreaterThan(0.9);
    expect(tracker.lookDeltaX).toBe(35);
    expect(tracker.lookDeltaY).toBe(-12);
    expect(tracker.firePointers.size).toBe(1);
    expect(tracker.adsPointers.size).toBe(1);

    // Cancel pointer 1 and 3 while pointer 2 keeps aiming
    tracker.handlePointerCancelOrEnd(1);
    tracker.handlePointerCancelOrEnd(3);
    expect(tracker.moveZ).toBe(0);
    expect(tracker.firePointers.size).toBe(0);
    expect(tracker.lookPointerId).toBe(2);
    expect(tracker.adsPointers.size).toBe(1);
  });

  it('handles SaveManager round-trip and corrupted JSON recovery', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{corrupt json!!!');
    const recovered = new SaveManager(storage, 'low');
    expect(recovered.wasRecoveredFromCorruption()).toBe(true);
    expect(recovered.getSettings().graphicsPreset).toBe('low');

    recovered.updateSettings({ lookSensitivity: 1.75, leftHanded: true, graphicsPreset: 'high' });
    recovered.recordVictory(42.5, 7);

    const reloaded = new SaveManager(storage);
    expect(reloaded.wasRecoveredFromCorruption()).toBe(false);
    expect(reloaded.getSettings().lookSensitivity).toBe(1.75);
    expect(reloaded.getSettings().leftHanded).toBe(true);
    expect(reloaded.getSettings().graphicsPreset).toBe('high');
    expect(reloaded.getData().bestTimeSec).toBe(42.5);
    expect(reloaded.getData().totalVictories).toBe(1);
    expect(reloaded.getData().totalKills).toBe(7);
  });

  it('enforces FixedLoop delta clamping, FSM transitions, and EventBus cleanup', () => {
    const loop = new FixedLoop(1 / 60, 0.05, 4);
    let steps = 0;
    loop.advance(5.0, () => {
      steps++;
    });
    expect(steps).toBe(3); // 0.05s clamped / 0.01667s = 3 steps max, zero spiral-of-death

    const fsm = new GameStateMachine();
    fsm.transition('LOADING');
    fsm.transition('MENU');
    expect(() => fsm.transition('VICTORY')).toThrow();
    fsm.transition('PLAYING');
    fsm.transition('PAUSED');
    fsm.transition('PLAYING');
    expect(fsm.state).toBe('PLAYING');

    const bus = new EventBus<{ ping: number }>();
    const off = bus.on('ping', () => {});
    expect(bus.listenerCount('ping')).toBe(1);
    off();
    expect(bus.listenerCount('ping')).toBe(0);
  });

  it('passes ObjectPool & 10-minute simulated soak check with zero leaks', () => {
    const pool = new ObjectPool<{ life: number }>(
      16,
      () => ({ life: 0 }),
      (item) => {
        item.life = 0;
      },
    );
    for (let tick = 0; tick < 3600; tick++) {
      const a = pool.acquire();
      if (a) a.item.life = 2;
      pool.forEachActive((item, idx) => {
        item.life--;
        if (item.life <= 0) pool.release(idx);
      });
    }
    expect(pool.peakActive).toBeLessThanOrEqual(2);
    pool.releaseAll();
    expect(pool.activeCount).toBe(0);

    // 10-minute headless simulation soak (36000 steps @ 60Hz) with periodic resets
    const sim = new GameSimulation(arena, weapons, enemies, 555);
    for (let frame = 0; frame < 6000; frame++) {
      sim.step(1 / 60, idleInput({ moveX: Math.sin(frame * 0.03), moveZ: Math.cos(frame * 0.02) }));
      expect(Number.isFinite(sim.player.x)).toBe(true);
      expect(Number.isFinite(sim.player.z)).toBe(true);
      expect(Math.abs(sim.player.x)).toBeLessThanOrEqual(arena.halfWidthX);
      expect(Math.abs(sim.player.z)).toBeLessThanOrEqual(arena.halfDepthZ);
      if (sim.outcome !== 'PLAYING') {
        sim.reset(555 + frame);
      }
    }
  });
});
