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
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x4d5d46, roughness: 0.62, metalness: 0.12 });
  const sightGlassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24 });
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.94 });

  // 1. VX-14 Carbine (AR)
  const carbineGroup = new THREE.Group();
  const cRec = new THREE.Mesh(geo, slateMat); cRec.scale.set(0.082, 0.105, 0.46);
  const cRail = new THREE.Mesh(geo, gunmetalMat); cRail.scale.set(0.048, 0.018, 0.48); cRail.position.set(0, 0.06, -0.04);
  const cShroud = new THREE.Mesh(geo, tanMat); cShroud.scale.set(0.074, 0.086, 0.27); cShroud.position.set(0, 0.005, -0.27);
  const cBar = new THREE.Mesh(geo, gunmetalMat); cBar.scale.set(0.028, 0.028, 0.34); cBar.position.set(0, 0.02, -0.49);
  const cComp = new THREE.Mesh(geo, gunmetalMat); cComp.scale.set(0.04, 0.04, 0.055); cComp.position.set(0, 0.02, -0.66);
  const cGrip = new THREE.Mesh(geo, gunmetalMat); cGrip.scale.set(0.036, 0.095, 0.042); cGrip.position.set(0, -0.065, -0.28); cGrip.rotation.x = 0.22;
  const carbineMag = new THREE.Mesh(geo, gunmetalMat); carbineMag.scale.set(0.046, 0.19, 0.085); carbineMag.position.set(0, -0.12, -0.09); carbineMag.rotation.x = 0.22;
  const cOpt = new THREE.Mesh(geo, sightGlassMat); cOpt.scale.set(0.058, 0.048, 0.012); cOpt.position.set(0, 0.105, -0.02);
  const cDot = new THREE.Mesh(geo, dotMat); cDot.scale.set(0.01, 0.01, 0.012); cDot.position.set(0, 0.105, -0.026);
  carbineGroup.add(cRec, cRail, cShroud, cBar, cComp, cGrip, carbineMag, cOpt, cDot);

  // 2. MP-7 Viper (SMG)
  const smgGroup = new THREE.Group();
  const mRec = new THREE.Mesh(geo, gunmetalMat); mRec.scale.set(0.068, 0.098, 0.34);
  const mShr = new THREE.Mesh(geo, slateMat); mShr.scale.set(0.06, 0.072, 0.18); mShr.position.set(0, 0.01, -0.2);
  const mBar = new THREE.Mesh(geo, gunmetalMat); mBar.scale.set(0.026, 0.026, 0.18); mBar.position.set(0, 0.02, -0.34);
  const smgMag = new THREE.Mesh(geo, tanMat); smgMag.scale.set(0.036, 0.2, 0.052); smgMag.position.set(0, -0.11, -0.04); smgMag.rotation.x = 0.1;
  const mDot = new THREE.Mesh(geo, dotMat); mDot.scale.set(0.011, 0.011, 0.012); mDot.position.set(0, 0.072, -0.05);
  smgGroup.add(mRec, mShr, mBar, smgMag, mDot);

  // 3. K-88 Breach (Shotgun)
  const shotgunGroup = new THREE.Group();
  const sRec = new THREE.Mesh(geo, gunmetalMat); sRec.scale.set(0.095, 0.115, 0.4);
  const sBar = new THREE.Mesh(geo, slateMat); sBar.scale.set(0.046, 0.046, 0.56); sBar.position.set(0, 0.03, -0.34);
  const sTube = new THREE.Mesh(geo, slateMat); sTube.scale.set(0.038, 0.038, 0.48); sTube.position.set(0, -0.02, -0.3);
  const sPump = new THREE.Mesh(geo, woodMat); sPump.scale.set(0.076, 0.068, 0.2); sPump.position.set(0, -0.028, -0.24);
  const sBead = new THREE.Mesh(geo, dotMat); sBead.scale.set(0.014, 0.018, 0.014); sBead.position.set(0, 0.062, -0.6);
  shotgunGroup.add(sRec, sBar, sTube, sPump, sBead);

  // 4. M24 Sentinel (Sniper Rifle w/ long suppressor + 8x scope)
  const sniperGroup = new THREE.Group();
  const nBody = new THREE.Mesh(geo, oliveMat); nBody.scale.set(0.078, 0.095, 0.56);
  const nBar = new THREE.Mesh(geo, gunmetalMat); nBar.scale.set(0.026, 0.026, 0.56); nBar.position.set(0, 0.026, -0.5);
  const nSup = new THREE.Mesh(geo, slateMat); nSup.scale.set(0.042, 0.042, 0.2); nSup.position.set(0, 0.026, -0.86);
  const nScope = new THREE.Mesh(geo, gunmetalMat); nScope.scale.set(0.056, 0.056, 0.34); nScope.position.set(0, 0.095, -0.05);
  const nLens = new THREE.Mesh(geo, sightGlassMat); nLens.scale.set(0.046, 0.046, 0.014); nLens.position.set(0, 0.095, 0.125);
  sniperGroup.add(nBody, nBar, nSup, nScope, nLens);

  // 5. L-90 Bastion (LMG w/ big box drum)
  const lmgGroup = new THREE.Group();
  const lRec = new THREE.Mesh(geo, oliveMat); lRec.scale.set(0.11, 0.125, 0.52);
  const lBar = new THREE.Mesh(geo, gunmetalMat); lBar.scale.set(0.036, 0.036, 0.44); lBar.position.set(0, 0.02, -0.46);
  const lDrum = new THREE.Mesh(geo, tanMat); lDrum.scale.set(0.13, 0.16, 0.14); lDrum.position.set(0, -0.11, -0.08);
  const lSight = new THREE.Mesh(geo, sightGlassMat); lSight.scale.set(0.06, 0.05, 0.014); lSight.position.set(0, 0.1, -0.03);
  lmgGroup.add(lRec, lBar, lDrum, lSight);

  // 6. P9 Tactical (Sidearm)
  const sidearmGroup = new THREE.Group();
  const pSlide = new THREE.Mesh(geo, slateMat); pSlide.scale.set(0.056, 0.068, 0.28); pSlide.position.set(0, 0.026, -0.08);
  const pFrame = new THREE.Mesh(geo, gunmetalMat); pFrame.scale.set(0.052, 0.042, 0.22); pFrame.position.set(0, -0.015, -0.06);
  const pGrip = new THREE.Mesh(geo, tanMat); pGrip.scale.set(0.048, 0.145, 0.068); pGrip.position.set(0, -0.07, 0.01); pGrip.rotation.x = -0.22;
  const pSight = new THREE.Mesh(geo, sightGlassMat); pSight.scale.set(0.014, 0.014, 0.012); pSight.position.set(0, 0.064, -0.21);
  sidearmGroup.add(pSlide, pFrame, pGrip, pSight);

  root.add(carbineGroup, smgGroup, shotgunGroup, sniperGroup, lmgGroup, sidearmGroup);

  const muzzleFlash = new THREE.Mesh(geo, flashMat);
  muzzleFlash.scale.set(0.18, 0.18, 0.22);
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
    carbineGroup.visible = weaponId === 'carbine_mk1';
    smgGroup.visible = weaponId === 'smg_mp7';
    shotgunGroup.visible = weaponId === 'shotgun_k88';
    sniperGroup.visible = weaponId === 'sniper_m24';
    lmgGroup.visible = weaponId === 'lmg_l90';
    sidearmGroup.visible = weaponId === 'sidearm_p9';

    adsBlend += ((ads ? 1 : 0) - adsBlend) * Math.min(1, dt * 14);
    kickBack = Math.max(0, kickBack - dt * 0.42);
    flashTimer = Math.max(0, flashTimer - dt);
    muzzleFlash.visible = flashTimer > 0;
    muzzleFlash.position.z =
      weaponId === 'sniper_m24' ? -0.98 :
      weaponId === 'lmg_l90' ? -0.72 :
      weaponId === 'carbine_mk1' ? -0.7 :
      weaponId === 'shotgun_k88' ? -0.68 :
      weaponId === 'smg_mp7' ? -0.46 : -0.3;

    // Physical reload & mechanical recoil animations
    if (carbineGroup.visible) carbineMag.position.y = -0.12 - (reloading ? Math.sin(reloadProgress * Math.PI) * 0.22 : 0);
    if (smgGroup.visible) smgMag.position.y = -0.11 - (reloading ? Math.sin(reloadProgress * Math.PI) * 0.2 : 0);
    if (lmgGroup.visible) lDrum.position.y = -0.11 - (reloading ? Math.sin(reloadProgress * Math.PI) * 0.2 : 0);
    if (shotgunGroup.visible) sPump.position.z = -0.24 + Math.min(0.1, kickBack * 1.4);
    if (sidearmGroup.visible) pSlide.position.z = -0.08 + Math.min(0.055, kickBack * 0.8);

    const bobScale = (1 - adsBlend * 0.72) * Math.min(1, moveMag);
    const bobX = Math.cos(walkPhase) * 0.013 * bobScale;
    const bobY = Math.abs(Math.sin(walkPhase)) * 0.012 * bobScale;

    const hipX = weaponId === 'sidearm_p9' ? 0.21 : 0.25;
    const hipY = weaponId === 'lmg_l90' ? -0.23 : -0.21;
    const hipZ = weaponId === 'sniper_m24' ? -0.36 : -0.32;
    const reloadTilt = reloading ? Math.sin(reloadProgress * Math.PI) * 0.65 : 0;
    const reloadDrop = reloading ? Math.sin(reloadProgress * Math.PI) * 0.14 : 0;

    root.position.set(
      hipX * (1 - adsBlend) + bobX,
      hipY + (-0.1 - hipY) * adsBlend - bobY - reloadDrop,
      hipZ + (-0.24 - hipZ) * adsBlend + kickBack,
    );
    root.rotation.set(recoilPitch * 0.78 - reloadTilt * 0.5, 0, reloadTilt * 0.82);
  };

  const dispose = (): void => {
    geo.dispose();
    slateMat.dispose();
    gunmetalMat.dispose();
    tanMat.dispose();
    woodMat.dispose();
    oliveMat.dispose();
    sightGlassMat.dispose();
    dotMat.dispose();
    flashMat.dispose();
  };

  return { root, muzzleFlash, triggerFlash, update, dispose };
}
