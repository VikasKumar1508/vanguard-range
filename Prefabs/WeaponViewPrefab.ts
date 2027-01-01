import * as THREE from 'three';

export interface WeaponViewVisual {
  root: THREE.Group;
  muzzleFlash: THREE.Mesh;
  triggerFlash: () => void;
  update: (
    dt: number,
    weaponId: string,
    ads: boolean,
    reloading: boolean,
    reloadProgress: number,
    walkPhase: number,
    moveMag: number,
    recoilPitch: number,
  ) => void;
  dispose: () => void;
}

export function createWeaponViewVisual(): WeaponViewVisual {
  const root = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1);

  const slateMat = new THREE.MeshStandardMaterial({ color: 0x3f4c5c, roughness: 0.48, metalness: 0.28 });
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x262f3b, roughness: 0.42, metalness: 0.42 });
  const tanMat = new THREE.MeshStandardMaterial({ color: 0xc26d1f, roughness: 0.56, metalness: 0.1 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a27, roughness: 0.72, metalness: 0.04 });
  const sightGlassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24 });
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.94 });

  // 1. VX-14 Carbine (detailed receiver, Picatinny rail, holo optic, mag eject/insert)
  const carbineGroup = new THREE.Group();
  const receiver = new THREE.Mesh(geo, slateMat);
  receiver.scale.set(0.082, 0.105, 0.46);
  carbineGroup.add(receiver);

  const rail = new THREE.Mesh(geo, gunmetalMat);
  rail.scale.set(0.048, 0.018, 0.48);
  rail.position.set(0, 0.06, -0.04);
  carbineGroup.add(rail);

  const shroud = new THREE.Mesh(geo, tanMat);
  shroud.scale.set(0.074, 0.086, 0.27);
  shroud.position.set(0, 0.005, -0.27);
  carbineGroup.add(shroud);

  const barrel = new THREE.Mesh(geo, gunmetalMat);
  barrel.scale.set(0.028, 0.028, 0.34);
  barrel.position.set(0, 0.02, -0.49);
  carbineGroup.add(barrel);

  const compensator = new THREE.Mesh(geo, gunmetalMat);
  compensator.scale.set(0.04, 0.04, 0.055);
  compensator.position.set(0, 0.02, -0.66);
  carbineGroup.add(compensator);

  const foregrip = new THREE.Mesh(geo, gunmetalMat);
  foregrip.scale.set(0.036, 0.095, 0.042);
  foregrip.position.set(0, -0.065, -0.28);
  foregrip.rotation.x = 0.22;
  carbineGroup.add(foregrip);

  const carbineMag = new THREE.Mesh(geo, gunmetalMat);
  carbineMag.scale.set(0.046, 0.19, 0.085);
  carbineMag.position.set(0, -0.12, -0.09);
  carbineMag.rotation.x = 0.22;
  carbineGroup.add(carbineMag);

  const opticBase = new THREE.Mesh(geo, gunmetalMat);
  opticBase.scale.set(0.068, 0.018, 0.09);
  opticBase.position.set(0, 0.076, -0.02);
  const opticGlass = new THREE.Mesh(geo, sightGlassMat);
  opticGlass.scale.set(0.058, 0.048, 0.012);
  opticGlass.position.set(0, 0.105, -0.02);
  const opticDot = new THREE.Mesh(geo, dotMat);
  opticDot.scale.set(0.01, 0.01, 0.012);
  opticDot.position.set(0, 0.105, -0.026);
  carbineGroup.add(opticBase, opticGlass, opticDot);
  root.add(carbineGroup);

  // 2. K-88 Breach Shotgun (heavy receiver, dual barrel/tube, wooden pump)
  const shotgunGroup = new THREE.Group();
  const sRec = new THREE.Mesh(geo, gunmetalMat);
  sRec.scale.set(0.095, 0.115, 0.4);
  const sBar = new THREE.Mesh(geo, slateMat);
  sBar.scale.set(0.046, 0.046, 0.56);
  sBar.position.set(0, 0.03, -0.34);
  const sTube = new THREE.Mesh(geo, slateMat);
  sTube.scale.set(0.038, 0.038, 0.48);
  sTube.position.set(0, -0.02, -0.3);
  const sPump = new THREE.Mesh(geo, woodMat);
  sPump.scale.set(0.076, 0.068, 0.2);
  sPump.position.set(0, -0.028, -0.24);
  const sBead = new THREE.Mesh(geo, dotMat);
  sBead.scale.set(0.014, 0.018, 0.014);
  sBead.position.set(0, 0.062, -0.6);
  shotgunGroup.add(sRec, sBar, sTube, sPump, sBead);
  shotgunGroup.visible = false;
  root.add(shotgunGroup);

  // 3. P9 Tactical Sidearm (blowback slide)
  const sidearmGroup = new THREE.Group();
  const pSlide = new THREE.Mesh(geo, slateMat);
  pSlide.scale.set(0.056, 0.068, 0.28);
  pSlide.position.set(0, 0.026, -0.08);
  const pFrame = new THREE.Mesh(geo, gunmetalMat);
  pFrame.scale.set(0.052, 0.042, 0.22);
  pFrame.position.set(0, -0.015, -0.06);
  const pGrip = new THREE.Mesh(geo, tanMat);
  pGrip.scale.set(0.048, 0.145, 0.068);
  pGrip.position.set(0, -0.07, 0.01);
  pGrip.rotation.x = -0.22;
  const pSight = new THREE.Mesh(geo, sightGlassMat);
  pSight.scale.set(0.014, 0.014, 0.012);
  pSight.position.set(0, 0.064, -0.21);
  sidearmGroup.add(pSlide, pFrame, pGrip, pSight);
  sidearmGroup.visible = false;
  root.add(sidearmGroup);

  // Muzzle flash star
  const muzzleFlash = new THREE.Mesh(geo, flashMat);
  muzzleFlash.scale.set(0.18, 0.18, 0.22);
  muzzleFlash.position.set(0, 0.02, -0.68);
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  let flashTimer = 0;
  let adsBlend = 0;
  let kickBack = 0;

  const triggerFlash = (): void => {
    flashTimer = 0.06;
    kickBack = 0.085;
    muzzleFlash.rotation.z = Math.random() * Math.PI;
  };

  const update = (
    dt: number,
    weaponId: string,
    ads: boolean,
    reloading: boolean,
    reloadProgress: number,
    walkPhase: number,
    moveMag: number,
    recoilPitch: number,
  ): void => {
    const isCarbine = weaponId === 'carbine_mk1';
    const isShotgun = weaponId === 'shotgun_k88';
    carbineGroup.visible = isCarbine;
    shotgunGroup.visible = isShotgun;
    sidearmGroup.visible = !isCarbine && !isShotgun;

    adsBlend += ((ads ? 1 : 0) - adsBlend) * Math.min(1, dt * 14);
    kickBack = Math.max(0, kickBack - dt * 0.42);
    flashTimer = Math.max(0, flashTimer - dt);
    muzzleFlash.visible = flashTimer > 0;
    muzzleFlash.position.z = isCarbine ? -0.7 : isShotgun ? -0.68 : -0.3;

    // Animated reload eject & insert magazine / shotgun pump / pistol slide blowback
    if (isCarbine) {
      const magOffset = reloading ? Math.sin(reloadProgress * Math.PI) * 0.22 : 0;
      carbineMag.position.y = -0.12 - magOffset;
    } else if (isShotgun) {
      sPump.position.z = -0.24 + Math.min(0.1, kickBack * 1.4);
    } else {
      pSlide.position.z = -0.08 + Math.min(0.055, kickBack * 0.8);
    }

    const bobScale = (1 - adsBlend * 0.72) * Math.min(1, moveMag);
    const bobX = Math.cos(walkPhase) * 0.013 * bobScale;
    const bobY = Math.abs(Math.sin(walkPhase)) * 0.012 * bobScale;

    const hipX = isCarbine ? 0.24 : isShotgun ? 0.26 : 0.21;
    const hipY = isCarbine ? -0.21 : isShotgun ? -0.22 : -0.2;
    const hipZ = isCarbine ? -0.34 : isShotgun ? -0.32 : -0.3;

    const adsX = 0;
    const adsY = isCarbine ? -0.105 : isShotgun ? -0.095 : -0.088;
    const adsZ = -0.24;

    const reloadTilt = reloading ? Math.sin(reloadProgress * Math.PI) * 0.65 : 0;
    const reloadDrop = reloading ? Math.sin(reloadProgress * Math.PI) * 0.14 : 0;

    root.position.set(
      hipX + (adsX - hipX) * adsBlend + bobX,
      hipY + (adsY - hipY) * adsBlend - bobY - reloadDrop,
      hipZ + (adsZ - hipZ) * adsBlend + kickBack,
    );
    root.rotation.set(recoilPitch * 0.78 - reloadTilt * 0.5, 0, reloadTilt * 0.82);
  };

  const dispose = (): void => {
    geo.dispose();
    slateMat.dispose();
    gunmetalMat.dispose();
    tanMat.dispose();
    woodMat.dispose();
    sightGlassMat.dispose();
    dotMat.dispose();
    flashMat.dispose();
  };

  return { root, muzzleFlash, triggerFlash, update, dispose };
}
