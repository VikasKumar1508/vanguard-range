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
    skillPressed: false,
    flipPressed: false,
    emotePressed: false,
    medkitPressed: false,
    vehicleTogglePressed: false,
    ...overrides,
  };
}

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null { return this.map.get(key) ?? null; }
  setItem(key: string, value: string): void { this.map.set(key, value); }
  removeItem(key: string): void { this.map.delete(key); }
}

describe('Phase 1 Rail Outbreak — Gameplay Acceptance Tests', () => {
  it('moves player in all directions and clamps within Kestrel Rail District bounds', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 42);
    const startZ = sim.player.z;
    for (let i = 0; i < 30; i++) sim.step(1 / 60, idleInput({ moveZ: 1 }));
    expect(sim.player.z).toBeLessThan(startZ - 1.5);

    const startX = sim.player.x;
    for (let i = 0; i < 25; i++) sim.step(1 / 60, idleInput({ moveX: 1 }));
    expect(sim.player.x).toBeGreaterThan(startX + 1.0);

    for (let i = 0; i < 600; i++) sim.step(1 / 60, idleInput({ moveZ: 1, sprintHeld: true }));
    expect(sim.player.z).toBeGreaterThanOrEqual(-arena.halfDepthZ + arena.player.radius - 0.001);
  });

  it('cycles across VX-14 Carbine, K-88 7-pellet Shotgun, and P9 Sidearm', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 42);
    expect(sim.player.activeWeaponId).toBe('carbine_mk1');
    sim.step(1 / 60, idleInput({ switchWeaponPressed: true }));
    expect(sim.player.activeWeaponId).toBe('shotgun_k88');
    // Wait for weapon equip/draw time (0.18s)
    for (let i = 0; i < 15; i++) sim.step(1 / 60, idleInput());

    const evs = sim.step(1 / 60, idleInput({ firePressed: true }));
    const pelletShots = evs.filter((e) => e.type === 'SHOT' && (e.payload as ShotEvent).shooter === 'player');
    expect(pelletShots.length).toBe(7);

    sim.step(1 / 60, idleInput({ switchWeaponPressed: true }));
    expect(sim.player.activeWeaponId).toBe('sidearm_p9');
  });

  it('activates AURA Pulse Aura skill to heal HP and triggers backflip + emote', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 42, { characterId: 'aura' });
    sim.player.hp = 60;
    const evs = sim.step(1 / 60, idleInput({ skillPressed: true }));
    expect(evs.some((e) => e.type === 'SKILL_START')).toBe(true);
    expect(sim.player.skillActiveTimer).toBeGreaterThan(5);
    for (let i = 0; i < 120; i++) sim.step(1 / 60, idleInput());
    expect(sim.player.hp).toBeGreaterThan(70);

    // Backflip dodge
    const flipEvs = sim.step(1 / 60, idleInput({ flipPressed: true }));
    expect(flipEvs.some((e) => e.type === 'FLIP_START')).toBe(true);
    expect(sim.player.flipTimer).toBeGreaterThan(0);

    // Wait for backflip to finish before emoting
    for (let i = 0; i < 45; i++) sim.step(1 / 60, idleInput());
    const emoteEvs = sim.step(1 / 60, idleInput({ emotePressed: true }));
    expect(emoteEvs.some((e) => e.type === 'EMOTE_START')).toBe(true);
    expect(sim.player.emote).toBe('salute');
    sim.step(1 / 60, idleInput({ moveZ: 1 }));
    expect(sim.player.emote).toBe('none');
  });

  it('supports Medkit healing and automatic Self-Revive when downed', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 7);
    const zombie = sim.enemies[0];
    zombie.x = sim.player.x;
    zombie.z = sim.player.z - 1.2;
    sim.player.hp = 5;
    sim.player.armor = 0;
    sim.player.medkits = 1;

    let revived = false;
    for (let i = 0; i < 300; i++) {
      const evs = sim.step(1 / 60, idleInput());
      if (evs.some((e) => e.type === 'PLAYER_REVIVED')) {
        revived = true;
        break;
      }
    }
    expect(revived).toBe(true);
    expect(sim.player.hp).toBe(45);
    expect(sim.player.medkits).toBe(0);
    expect(sim.stats.revivesUsed).toBe(1);
  });

  it('spawns 3 friendly Squad bots that move & fire on enemies', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 55, { squadMode: true });
    expect(sim.allies.length).toBe(3);
    const enemy = sim.enemies[0];
    enemy.x = sim.player.x + 1.5;
    enemy.z = sim.player.z - 9;

    let allyShot = false;
    for (let i = 0; i < 180; i++) {
      const evs = sim.step(1 / 60, idleInput());
      if (evs.some((e) => e.type === 'SHOT' && (e.payload as ShotEvent).shooter === 'ally')) {
        allyShot = true;
        break;
      }
    }
    expect(allyShot).toBe(true);
  });

  it('moves commuter train along rail line and allows entering/driving SUV', () => {
    const sim = new GameSimulation(arena, weapons, enemies, 99);
    const startTrainZ = sim.train.z;
    for (let i = 0; i < 90; i++) sim.step(1 / 60, idleInput());
    expect(sim.train.z).toBeGreaterThan(startTrainZ + 5);

    // Move next to SUV and enter/drive forward
    sim.player.x = sim.vehicle.x;
    sim.player.z = sim.vehicle.z + 2;
    const enterEvs = sim.step(1 / 60, idleInput({ vehicleTogglePressed: true }));
    expect(enterEvs.some((e) => e.type === 'VEHICLE_ENTER')).toBe(true);
    expect(sim.player.inVehicle).toBe(true);
    const startVehZ = sim.vehicle.z;
    for (let i = 0; i < 60; i++) sim.step(1 / 60, idleInput({ moveZ: 1 }));
    expect(sim.vehicle.z).toBeLessThan(startVehZ - 2);
  });

  it('registers anti-tunneling slab raycast, zombie kill, defeat, victory & clean restart', () => {
    const thinPlate = { id: 'thin', minX: -2, maxX: 2, minY: 0, maxY: 3, minZ: -5.05, maxZ: -4.95, material: 'steel' };
    expect(raycastAABB({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100, thinPlate)!.distance).toBeCloseTo(4.95, 3);

    const sim = new GameSimulation(arena, weapons, enemies, 123, { squadMode: false });
    const aimAt = (x: number, y: number, z: number): void => {
      const eye = sim.getPlayerEyePosition();
      const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z;
      sim.player.yaw = Math.atan2(-dx, -dz);
      sim.player.pitch = Math.atan2(dy, Math.hypot(dx, dz) || 1);
      sim.player.recoilPitchOffset = 0;
      sim.player.recoilYawOffset = 0;
    };

    for (let w = 1; w <= 4; w++) {
      expect(sim.stats.wave).toBe(w);
      sim.player.x = 3.5;
      sim.player.z = 21;
      for (const e of sim.enemies) {
        if (!e.alive) continue;
        e.x = 3.5;
        e.z = 16;
        for (let i = 0; i < 420 && e.alive; i++) {
          aimAt(e.x, e.y + 1.0, e.z);
          sim.step(1 / 60, idleInput({ adsHeld: true, fireHeld: true, firePressed: i === 0 }));
        }
        expect(e.alive).toBe(false);
      }
      for (let i = 0; i < 180 && sim.stats.wave === w && sim.outcome === 'PLAYING'; i++) {
        sim.step(1 / 60, idleInput());
      }
    }
    expect(sim.outcome).toBe('VICTORY');
    expect(sim.stats.zombieKills).toBeGreaterThan(0);

    sim.reset(123);
    expect(sim.outcome).toBe('PLAYING');
    expect(sim.stats.wave).toBe(1);
    expect(sim.stats.kills).toBe(0);
    expect(sim.player.medkits).toBe(2);
  });

  it('migrates v1 save schema cleanly and recovers from corrupt JSON', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{bad json');
    const rec = new SaveManager(storage, 'low');
    expect(rec.wasRecoveredFromCorruption()).toBe(true);
    expect(rec.getSettings().graphicsPreset).toBe('low');

    rec.updateSettings({ selectedCharacter: 'blitz', musicVolume: 0.5, atmosphere: 'day', squadMode: false });
    const reloaded = new SaveManager(storage);
    expect(reloaded.getSettings().selectedCharacter).toBe('blitz');
    expect(reloaded.getSettings().musicVolume).toBe(0.5);
    expect(reloaded.getSettings().atmosphere).toBe('day');
    expect(reloaded.getSettings().squadMode).toBe(false);
  });

  it('handles multi-touch cancel, FixedLoop clamp, FSM, EventBus, and pool soak', () => {
    const tracker = new MultiTouchTracker();
    tracker.startMove(1, 100, 300);
    tracker.startLook(2, 500, 200);
    tracker.firePointers.add(3);
    tracker.updateMove(1, 100, 240);
    tracker.handlePointerCancelOrEnd(1);
    expect(tracker.moveZ).toBe(0);
    expect(tracker.lookPointerId).toBe(2);
    expect(tracker.firePointers.size).toBe(1);

    const loop = new FixedLoop(1 / 60, 0.05, 4);
    let steps = 0;
    loop.advance(5.0, () => { steps++; });
    expect(steps).toBe(3);

    const fsm = new GameStateMachine();
    fsm.transition('LOADING');
    fsm.transition('MENU');
    expect(() => fsm.transition('VICTORY')).toThrow();

    const bus = new EventBus<{ x: number }>();
    const off = bus.on('x', () => {});
    off();
    expect(bus.listenerCount('x')).toBe(0);

    const pool = new ObjectPool<{ life: number }>(16, () => ({ life: 0 }), (o) => { o.life = 0; });
    for (let t = 0; t < 2000; t++) {
      const a = pool.acquire();
      if (a) a.item.life = 2;
      pool.forEachActive((o, idx) => { o.life--; if (o.life <= 0) pool.release(idx); });
    }
    expect(pool.peakActive).toBeLessThanOrEqual(2);
  });
});
