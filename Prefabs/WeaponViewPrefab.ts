import * as THREE from 'three';

export interface WeaponViewVisual {
  root: THREE.Group;
  carbineGroup: THREE.Group;
  sidearmGroup: THREE.Group;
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

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.56,
    metalness: 0.18,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.52,
    metalness: 0.12,
  });
  const sightMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
  });
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffedd5,
    transparent: true,
    opacity: 0.92,
  });

  // Carbine viewmodel
  const carbineGroup = new THREE.Group();
  const cGeo = new THREE.BoxGeometry(1, 1, 1);
  const receiver = new THREE.Mesh(cGeo, bodyMat);
  receiver.scale.set(0.085, 0.11, 0.44);
  carbineGroup.add(receiver);

  const shroud = new THREE.Mesh(cGeo, accentMat);
  shroud.scale.set(0.072, 0.082, 0.25);
  shroud.position.set(0, 0.005, -0.26);
  carbineGroup.add(shroud);

  const barrel = new THREE.Mesh(cGeo, bodyMat);
  barrel.scale.set(0.032, 0.032, 0.3);
  barrel.position.set(0, 0.018, -0.45);
  carbineGroup.add(barrel);

  const mag = new THREE.Mesh(cGeo, bodyMat);
  mag.scale.set(0.048, 0.18, 0.085);
  mag.position.set(0, -0.11, -0.09);
  mag.rotation.x = 0.2;
  carbineGroup.add(mag);

  const opticFrame = new THREE.Mesh(cGeo, bodyMat);
  opticFrame.scale.set(0.068, 0.052, 0.09);
  opticFrame.position.set(0, 0.082, -0.03);
  carbineGroup.add(opticFrame);

  const opticDot = new THREE.Mesh(cGeo, sightMat);
  opticDot.scale.set(0.014, 0.014, 0.012);
  opticDot.position.set(0, 0.082, -0.076);
  carbineGroup.add(opticDot);

  root.add(carbineGroup);

  // Sidearm viewmodel
  const sidearmGroup = new THREE.Group();
  const slide = new THREE.Mesh(cGeo, bodyMat);
  slide.scale.set(0.058, 0.068, 0.26);
  slide.position.set(0, 0.02, -0.08);
  sidearmGroup.add(slide);

  const grip = new THREE.Mesh(cGeo, accentMat);
  grip.scale.set(0.05, 0.14, 0.068);
  grip.position.set(0, -0.06, 0.01);
  grip.rotation.x = -0.22;
  sidearmGroup.add(grip);

  const pSight = new THREE.Mesh(cGeo, sightMat);
  pSight.scale.set(0.012, 0.012, 0.012);
  pSight.position.set(0, 0.06, -0.19);
  sidearmGroup.add(pSight);

  sidearmGroup.visible = false;
  root.add(sidearmGroup);

  // Muzzle flash
  const muzzleFlash = new THREE.Mesh(cGeo, flashMat);
  muzzleFlash.scale.set(0.14, 0.14, 0.18);
  muzzleFlash.position.set(0, 0.02, -0.62);
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  let flashTimer = 0;
  let adsBlend = 0;
  let kickBack = 0;

  const triggerFlash = (): void => {
    flashTimer = 0.055;
    kickBack = 0.065;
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
    carbineGroup.visible = isCarbine;
    sidearmGroup.visible = !isCarbine;

    adsBlend += ((ads ? 1 : 0) - adsBlend) * Math.min(1, dt * 14);
    kickBack = Math.max(0, kickBack - dt * 0.45);
    flashTimer = Math.max(0, flashTimer - dt);
    muzzleFlash.visible = flashTimer > 0;
    muzzleFlash.position.z = isCarbine ? -0.62 : -0.28;

    const bobScale = (1 - adsBlend * 0.7) * Math.min(1, moveMag);
    const bobX = Math.cos(walkPhase) * 0.012 * bobScale;
    const bobY = Math.abs(Math.sin(walkPhase)) * 0.011 * bobScale;

    const hipX = isCarbine ? 0.24 : 0.21;
    const hipY = isCarbine ? -0.21 : -0.2;
    const hipZ = isCarbine ? -0.34 : -0.3;

    const adsX = 0;
    const adsY = isCarbine ? -0.115 : -0.095;
    const adsZ = isCarbine ? -0.24 : -0.24;

    const reloadTilt = reloading ? Math.sin(reloadProgress * Math.PI) * 0.65 : 0;
    const reloadDrop = reloading ? Math.sin(reloadProgress * Math.PI) * 0.14 : 0;

    root.position.set(
      hipX + (adsX - hipX) * adsBlend + bobX,
      hipY + (adsY - hipY) * adsBlend - bobY - reloadDrop,
      hipZ + (adsZ - hipZ) * adsBlend + kickBack,
    );
    root.rotation.set(
      recoilPitch * 0.75 - reloadTilt * 0.55,
      0,
      reloadTilt * 0.85,
    );
  };

  const dispose = (): void => {
    cGeo.dispose();
    bodyMat.dispose();
    accentMat.dispose();
    sightMat.dispose();
    flashMat.dispose();
  };

  return {
    root,
    carbineGroup,
    sidearmGroup,
    muzzleFlash,
    triggerFlash,
    update,
    dispose,
  };
}
