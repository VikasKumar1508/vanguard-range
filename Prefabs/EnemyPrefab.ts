import * as THREE from 'three';
import type { EnemyArchetypeDef } from '../Scripts/Core/types';

export interface EnemyVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  armorMat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  flashColor: THREE.Color;
  muzzleFlash: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  contactShadow: THREE.Mesh;
  dispose: () => void;
}

const SHARED_BOX = new THREE.BoxGeometry(1, 1, 1);
const SHARED_PLANE = new THREE.PlaneGeometry(1, 1);

export function createEnemyVisual(
  arch: EnemyArchetypeDef,
  contactShadowTex: THREE.Texture,
  enableShadows: boolean,
  showContactShadow: boolean,
): EnemyVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const baseColor = new THREE.Color(arch.colorHex);
  const flashColor = new THREE.Color('#fef08a');

  const armorMat = new THREE.MeshStandardMaterial({
    color: baseColor.clone(),
    roughness: 0.58,
    metalness: 0.2,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.3,
  });
  const visorMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(arch.visorHex),
  });
  const muzzleMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b0,
    transparent: true,
    opacity: 0.95,
  });

  // Grounded contact shadow blob
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(SHARED_PLANE, contactMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  contactShadow.scale.set(arch.radius * 3.1, arch.radius * 3.1, 1);
  contactShadow.visible = showContactShadow;
  root.add(contactShadow);

  const h = arch.height;
  const r = arch.radius;

  // Legs
  const leftLeg = new THREE.Mesh(SHARED_BOX, darkMat);
  leftLeg.scale.set(r * 0.56, h * 0.42, r * 0.58);
  leftLeg.position.set(-r * 0.32, h * 0.21, 0);
  leftLeg.castShadow = enableShadows;
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(SHARED_BOX, darkMat);
  rightLeg.scale.set(r * 0.56, h * 0.42, r * 0.58);
  rightLeg.position.set(r * 0.32, h * 0.21, 0);
  rightLeg.castShadow = enableShadows;
  bodyGroup.add(rightLeg);

  // Torso armor (high-contrast team color)
  const torso = new THREE.Mesh(SHARED_BOX, armorMat);
  torso.scale.set(r * 1.48, h * 0.34, r * 0.92);
  torso.position.set(0, h * 0.58, 0);
  torso.castShadow = enableShadows;
  bodyGroup.add(torso);

  // Chest rig band
  const rig = new THREE.Mesh(SHARED_BOX, darkMat);
  rig.scale.set(r * 1.54, h * 0.09, r * 0.98);
  rig.position.set(0, h * 0.55, 0);
  bodyGroup.add(rig);

  // Shoulders
  const shoulders = new THREE.Mesh(SHARED_BOX, armorMat);
  shoulders.scale.set(r * 2.05, h * 0.13, r * 0.8);
  shoulders.position.set(0, h * 0.72, 0);
  shoulders.castShadow = enableShadows;
  bodyGroup.add(shoulders);

  // Helmet / Head (aligns with headshot sphere hitbox)
  const head = new THREE.Mesh(SHARED_BOX, darkMat);
  head.scale.set(r * 0.95, h * 0.19, r * 0.95);
  head.position.set(0, h * 0.88, 0);
  head.castShadow = enableShadows;
  bodyGroup.add(head);

  // Glowing visor strip facing -Z (matches yaw convention!)
  const visor = new THREE.Mesh(SHARED_BOX, visorMat);
  visor.scale.set(r * 0.86, h * 0.055, r * 0.12);
  visor.position.set(0, h * 0.89, -r * 0.48);
  bodyGroup.add(visor);

  // Compact tactical rifle facing -Z
  const gun = new THREE.Mesh(SHARED_BOX, darkMat);
  gun.scale.set(0.11, 0.13, 0.78);
  gun.position.set(r * 0.68, h * 0.62, -r * 0.78);
  gun.castShadow = enableShadows;
  bodyGroup.add(gun);

  // Muzzle flash
  const muzzleFlash = new THREE.Mesh(SHARED_BOX, muzzleMat);
  muzzleFlash.scale.set(0.18, 0.18, 0.24);
  muzzleFlash.position.set(r * 0.68, h * 0.62, -r * 1.24);
  muzzleFlash.visible = false;
  bodyGroup.add(muzzleFlash);

  // Diegetic world health bar
  const barBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.75 });
  const barFillMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const hpBarBg = new THREE.Mesh(SHARED_PLANE, barBgMat);
  hpBarBg.scale.set(0.86, 0.1, 1);
  hpBarBg.position.set(0, h + 0.34, 0);
  hpBarBg.visible = false;
  root.add(hpBarBg);

  const hpBarFill = new THREE.Mesh(SHARED_PLANE, barFillMat);
  hpBarFill.scale.set(0.8, 0.06, 1);
  hpBarFill.position.set(0, h + 0.34, 0.01);
  hpBarFill.visible = false;
  root.add(hpBarFill);

  const dispose = (): void => {
    armorMat.dispose();
    darkMat.dispose();
    visorMat.dispose();
    muzzleMat.dispose();
    contactMat.dispose();
    barBgMat.dispose();
    barFillMat.dispose();
  };

  return {
    root,
    bodyGroup,
    armorMat,
    baseColor,
    flashColor,
    muzzleFlash,
    hpBarBg,
    hpBarFill,
    contactShadow,
    dispose,
  };
}
