import type { PlayerState, WeaponDef, WeaponsConfig } from '../Core/types';

export function getWeaponDef(config: WeaponsConfig, id: string): WeaponDef {
  const def = config.weapons[id];
  if (!def) {
    throw new Error(`Unknown weapon id: ${id}`);
  }
  return def;
}

export function computeWeaponSpreadRad(
  weapon: WeaponDef,
  ads: boolean,
  moveMagnitude: number,
  recoilFactor: number,
): number {
  const baseDeg = ads ? weapon.adsSpreadDeg : weapon.hipSpreadDeg;
  const moveDeg = weapon.moveSpreadPenaltyDeg * Math.min(1, moveMagnitude) * (ads ? 0.35 : 1.0);
  const recoilDeg = recoilFactor * (ads ? 0.45 : 0.9);
  return ((baseDeg + moveDeg + recoilDeg) * Math.PI) / 180;
}

export function computeFalloffDamage(
  weapon: WeaponDef,
  distanceM: number,
  isHeadshot: boolean,
): number {
  let ratio = 1.0;
  if (distanceM > weapon.damageFalloffStartM) {
    const span = Math.max(weapon.damageFalloffEndM - weapon.damageFalloffStartM, 0.001);
    const t = Math.min(1, (distanceM - weapon.damageFalloffStartM) / span);
    ratio = 1 - t * (1 - weapon.minDamageRatio);
  }
  const headMult = isHeadshot ? weapon.headshotMultiplier : 1.0;
  return Math.max(1, Math.round(weapon.damage * ratio * headMult));
}

export function initPlayerAmmo(config: WeaponsConfig): {
  ammoInMag: Record<string, number>;
  reserveAmmo: Record<string, number>;
} {
  const ammoInMag: Record<string, number> = {};
  const reserveAmmo: Record<string, number> = {};
  for (const [id, def] of Object.entries(config.weapons)) {
    ammoInMag[id] = def.magazineSize;
    reserveAmmo[id] = def.reserveAmmo;
  }
  return { ammoInMag, reserveAmmo };
}

export function startReload(player: PlayerState, weapon: WeaponDef): boolean {
  if (player.reloadRemainingSec > 0) return false;
  const inMag = player.ammoInMag[weapon.id] ?? 0;
  const reserve = player.reserveAmmo[weapon.id] ?? 0;
  if (inMag >= weapon.magazineSize || reserve <= 0) return false;

  player.reloadRemainingSec = weapon.reloadSeconds;
  player.reloadDurationSec = weapon.reloadSeconds;
  player.ads = false;
  return true;
}

export function completeReload(player: PlayerState, weapon: WeaponDef): void {
  const inMag = player.ammoInMag[weapon.id] ?? 0;
  const reserve = player.reserveAmmo[weapon.id] ?? 0;
  const needed = Math.max(0, weapon.magazineSize - inMag);
  const transferred = Math.min(needed, reserve);
  player.ammoInMag[weapon.id] = inMag + transferred;
  player.reserveAmmo[weapon.id] = reserve - transferred;
  player.reloadRemainingSec = 0;
  player.reloadDurationSec = 0;
}

export function getNextWeaponId(config: WeaponsConfig, currentId: string): string {
  const ids = Object.keys(config.weapons);
  if (ids.length <= 1) return currentId;
  const idx = ids.indexOf(currentId);
  return ids[(idx + 1) % ids.length];
}
