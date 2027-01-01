import * as THREE from 'three';
import type { EmoteId } from '../Scripts/Core/types';

export interface CharacterRigSpec {
  id: string;
  isZombie: boolean;
  isBoss: boolean;
  isAlly: boolean;
  height: number;
  radius: number;
  armorHex: string;
  accentHex: string;
  skinHex: string;
  eyeHex: string;
  hasWeapon: boolean;
}

export interface CharacterRigVisual {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  armLPivot: THREE.Group;
  armRPivot: THREE.Group;
  legLPivot: THREE.Group;
  legRPivot: THREE.Group;
  armorMat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  flashColor: THREE.Color;
  muzzleFlash: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  contactShadow: THREE.Mesh;
  faceBloodOverlay: THREE.Mesh;
  setExpression: (expr: 'neutral' | 'angry' | 'hurt' | 'dead', bloodLevel: number) => void;
  animate: (
    walkPhase: number,
    speedFactor: number,
    isZombie: boolean,
    attackSwing: number,
    emote: EmoteId,
    timeSec: number,
  ) => void;
  dispose: () => void;
}

const SHARED_BOX = new THREE.BoxGeometry(1, 1, 1);
const SHARED_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const SHARED_PLANE = new THREE.PlaneGeometry(1, 1);

const faceTexCache = new Map<string, THREE.CanvasTexture>();

function getFaceTexture(skinHex: string, eyeHex: string, isZombie: boolean, isBoss: boolean): THREE.CanvasTexture {
  const key = `${skinHex}|${eyeHex}|${isZombie}|${isBoss}`;
  const existing = faceTexCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Base skin tone
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  // Forehead / cheek shading
  const shade = ctx.createRadialGradient(128, 120, 30, 128, 128, 145);
  shade.addColorStop(0, 'rgba(255,255,255,0.08)');
  shade.addColorStop(1, isZombie ? 'rgba(18,22,16,0.52)' : 'rgba(30,18,12,0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 256);

  // Zombie veins & bruising
  if (isZombie) {
    ctx.strokeStyle = 'rgba(42, 16, 48, 0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      const sx = i % 2 === 0 ? 35 + i * 8 : 220 - i * 8;
      ctx.moveTo(sx, 70 + i * 16);
      ctx.lineTo(sx + (i % 2 === 0 ? 22 : -22), 95 + i * 12);
      ctx.lineTo(sx + (i % 2 === 0 ? 34 : -34), 125 + i * 10);
      ctx.stroke();
    }
    // Deep sunken eye sockets
    ctx.fillStyle = 'rgba(15, 10, 18, 0.85)';
    ctx.beginPath();
    ctx.ellipse(86, 106, 30, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(170, 106, 30, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Human sclera
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(86, 106, 22, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(170, 106, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Irises (glowing on zombies/boss)
  ctx.fillStyle = eyeHex;
  ctx.beginPath();
  ctx.arc(86, 106, isZombie ? 10 : 9, 0, Math.PI * 2);
  ctx.arc(170, 106, isZombie ? 10 : 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isZombie ? '#0f172a' : '#09090b';
  ctx.beginPath();
  ctx.arc(86, 106, isZombie ? 4 : 4.5, 0, Math.PI * 2);
  ctx.arc(170, 106, isZombie ? 4 : 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Expressive eyebrows
  ctx.strokeStyle = isZombie ? '#1e241b' : '#1f1612';
  ctx.lineWidth = isBoss ? 12 : 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(58, 76);
  ctx.lineTo(108, isZombie || isBoss ? 88 : 82);
  ctx.moveTo(198, 76);
  ctx.lineTo(148, isZombie || isBoss ? 88 : 82);
  ctx.stroke();

  // Nose bridge
  ctx.fillStyle = isZombie ? 'rgba(20, 26, 18, 0.45)' : 'rgba(60, 32, 18, 0.28)';
  ctx.beginPath();
  ctx.moveTo(128, 106);
  ctx.lineTo(116, 148);
  ctx.lineTo(140, 148);
  ctx.closePath();
  ctx.fill();

  // Mouth / Fangs
  if (isZombie) {
    ctx.fillStyle = '#240509';
    ctx.beginPath();
    ctx.ellipse(128, 188, 38, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    // Jagged teeth / fangs
    ctx.fillStyle = '#e5dcc2';
    for (let x = 98; x <= 156; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x - 5, 173);
      ctx.lineTo(x + 5, 173);
      ctx.lineTo(x, 186);
      ctx.closePath();
      ctx.fill();
    }
    // Blood around mouth & chin
    ctx.fillStyle = 'rgba(153, 27, 27, 0.85)';
    ctx.beginPath();
    ctx.ellipse(128, 205, 34, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(104, 202, 10, 42);
    ctx.fillRect(138, 204, 8, 34);
  } else {
    ctx.strokeStyle = '#5c2c26';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(98, 184);
    ctx.quadraticCurveTo(128, isBoss ? 176 : 192, 158, 184);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceTexCache.set(key, tex);
  return tex;
}

let cachedBloodFaceTex: THREE.CanvasTexture | null = null;
function getBloodFaceOverlayTex(): THREE.CanvasTexture {
  if (cachedBloodFaceTex) return cachedBloodFaceTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(185, 28, 28, 0.88)';
  ctx.beginPath();
  ctx.arc(38, 44, 11, 0, Math.PI * 2);
  ctx.arc(92, 74, 9, 0, Math.PI * 2);
  ctx.arc(64, 96, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(35, 44, 5, 28);
  ctx.fillRect(89, 74, 4, 24);
  cachedBloodFaceTex = new THREE.CanvasTexture(c);
  cachedBloodFaceTex.colorSpace = THREE.SRGBColorSpace;
  return cachedBloodFaceTex;
}

export function createCharacterRig(
  spec: CharacterRigSpec,
  contactShadowTex: THREE.Texture,
  enableShadows: boolean,
  showContactShadow: boolean,
): CharacterRigVisual {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const h = spec.height;
  const r = spec.radius;
  const baseColor = new THREE.Color(spec.armorHex);
  const flashColor = new THREE.Color('#fef08a');

  const armorMat = new THREE.MeshStandardMaterial({
    color: baseColor.clone(),
    roughness: spec.isZombie ? 0.86 : 0.56,
    metalness: spec.isZombie ? 0.04 : 0.22,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: spec.isZombie ? 0x2f332c : 0x1e293b,
    roughness: 0.82,
    metalness: 0.08,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.skinHex),
    roughness: 0.72,
    metalness: 0.02,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.accentHex),
    roughness: 0.45,
    metalness: 0.3,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
    metalness: 0.4,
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
  contactShadow.scale.set(r * 3.1, r * 3.1, 1);
  contactShadow.visible = showContactShadow;
  root.add(contactShadow);

  // Legs with hip pivots
  const legLPivot = new THREE.Group();
  legLPivot.position.set(-r * 0.34, h * 0.45, 0);
  const legL = new THREE.Mesh(SHARED_CYL, pantsMat);
  legL.scale.set(r * 0.48, h * 0.42, r * 0.48);
  legL.position.y = -h * 0.21;
  legL.castShadow = enableShadows;
  const bootL = new THREE.Mesh(SHARED_BOX, darkMat);
  bootL.scale.set(r * 0.44, h * 0.08, r * 0.7);
  bootL.position.set(0, -h * 0.41, -r * 0.14);
  legLPivot.add(legL, bootL);
  bodyPivot.add(legLPivot);

  const legRPivot = new THREE.Group();
  legRPivot.position.set(r * 0.34, h * 0.45, 0);
  const legR = new THREE.Mesh(SHARED_CYL, pantsMat);
  legR.scale.set(r * 0.48, h * 0.42, r * 0.48);
  legR.position.y = -h * 0.21;
  legR.castShadow = enableShadows;
  const bootR = new THREE.Mesh(SHARED_BOX, darkMat);
  bootR.scale.set(r * 0.44, h * 0.08, r * 0.7);
  bootR.position.set(0, -h * 0.41, -r * 0.14);
  legRPivot.add(legR, bootR);
  bodyPivot.add(legRPivot);

  // Sculpted Torso / Pelvis / Chest Rig
  const pelvis = new THREE.Mesh(SHARED_BOX, pantsMat);
  pelvis.scale.set(r * 1.18, h * 0.1, r * 0.7);
  pelvis.position.set(0, h * 0.46, 0);
  bodyPivot.add(pelvis);

  const torso = new THREE.Mesh(SHARED_BOX, armorMat);
  torso.scale.set(r * 1.38, h * 0.29, r * 0.78);
  torso.position.set(0, h * 0.63, 0);
  torso.castShadow = enableShadows;
  bodyPivot.add(torso);

  const chestAccent = new THREE.Mesh(SHARED_BOX, accentMat);
  chestAccent.scale.set(r * 1.44, h * 0.08, r * 0.84);
  chestAccent.position.set(0, h * 0.68, 0);
  bodyPivot.add(chestAccent);

  // Bloodied wound stripe for zombies
  if (spec.isZombie) {
    const goreMat = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });
    const gore = new THREE.Mesh(SHARED_BOX, goreMat);
    gore.scale.set(r * 0.75, h * 0.16, 0.03);
    gore.position.set(r * 0.12, h * 0.62, -r * 0.41);
    bodyPivot.add(gore);
  }

  // Head + Procedural Expressive Face Plane
  const headGroup = new THREE.Group();
  headGroup.position.set(0, h * 0.82, 0);
  const neck = new THREE.Mesh(SHARED_CYL, skinMat);
  neck.scale.set(r * 0.34, h * 0.06, r * 0.34);
  neck.position.y = -0.01;
  headGroup.add(neck);

  const skull = new THREE.Mesh(SHARED_BOX, skinMat);
  skull.scale.set(r * 0.78, h * 0.17, r * 0.78);
  skull.position.y = h * 0.085;
  skull.castShadow = enableShadows;
  headGroup.add(skull);

  const faceTex = getFaceTexture(spec.skinHex, spec.eyeHex, spec.isZombie, spec.isBoss);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex });
  const facePlane = new THREE.Mesh(SHARED_PLANE, faceMat);
  facePlane.scale.set(r * 0.74, h * 0.155, 1);
  facePlane.position.set(0, h * 0.085, -r * 0.398);
  facePlane.rotation.y = Math.PI; // Face toward -Z forward!
  headGroup.add(facePlane);

  const bloodOverlayMat = new THREE.MeshBasicMaterial({
    map: getBloodFaceOverlayTex(),
    transparent: true,
    opacity: spec.isZombie ? 0.85 : 0.0,
    depthWrite: false,
  });
  const faceBloodOverlay = new THREE.Mesh(SHARED_PLANE, bloodOverlayMat);
  faceBloodOverlay.scale.set(r * 0.75, h * 0.158, 1);
  faceBloodOverlay.position.set(0, h * 0.085, -r * 0.405);
  faceBloodOverlay.rotation.y = Math.PI;
  headGroup.add(faceBloodOverlay);

  // Helmet / Hair cap
  const helmet = new THREE.Mesh(SHARED_BOX, spec.isZombie ? darkMat : spec.isAlly ? accentMat : armorMat);
  helmet.scale.set(r * 0.86, h * 0.075, r * 0.86);
  helmet.position.set(0, h * 0.165, 0.01);
  headGroup.add(helmet);

  bodyPivot.add(headGroup);

  // Arms with shoulder pivots
  const armLPivot = new THREE.Group();
  armLPivot.position.set(-r * 0.88, h * 0.73, 0);
  const upperL = new THREE.Mesh(SHARED_CYL, armorMat);
  upperL.scale.set(r * 0.34, h * 0.24, r * 0.34);
  upperL.position.y = -h * 0.12;
  const handL = new THREE.Mesh(SHARED_BOX, skinMat);
  handL.scale.set(r * 0.26, h * 0.11, r * 0.26);
  handL.position.y = -h * 0.29;
  armLPivot.add(upperL, handL);
  bodyPivot.add(armLPivot);

  const armRPivot = new THREE.Group();
  armRPivot.position.set(r * 0.88, h * 0.73, 0);
  const upperR = new THREE.Mesh(SHARED_CYL, armorMat);
  upperR.scale.set(r * 0.34, h * 0.24, r * 0.34);
  upperR.position.y = -h * 0.12;
  const handR = new THREE.Mesh(SHARED_BOX, skinMat);
  handR.scale.set(r * 0.26, h * 0.11, r * 0.26);
  handR.position.y = -h * 0.29;
  armRPivot.add(upperR, handR);
  bodyPivot.add(armRPivot);

  // Weapon mesh for humans / allies / boss
  const muzzleMat = new THREE.MeshBasicMaterial({ color: 0xffedd5, transparent: true, opacity: 0.95 });
  const muzzleFlash = new THREE.Mesh(SHARED_BOX, muzzleMat);
  if (spec.hasWeapon) {
    const gun = new THREE.Mesh(SHARED_BOX, darkMat);
    // Align rifle barrel along arm axis (-Y hanging) so armRPivot.rotation.x = ~1.45 aims straight forward (-Z)
    gun.scale.set(0.1, spec.isBoss ? 0.96 : 0.76, 0.14);
    gun.position.set(0, -h * 0.28 - 0.16, -0.06);
    armRPivot.add(gun);

    muzzleFlash.scale.set(0.2, 0.24, 0.2);
    muzzleFlash.position.set(0, -h * 0.28 - 0.56, -0.06);
    muzzleFlash.visible = false;
    armRPivot.add(muzzleFlash);
  } else {
    muzzleFlash.visible = false;
  }

  // Diegetic HP bar
  const barBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.76 });
  const barFillMat = new THREE.MeshBasicMaterial({ color: spec.isAlly ? 0x38bdf8 : 0xef4444 });
  const hpBarBg = new THREE.Mesh(SHARED_PLANE, barBgMat);
  hpBarBg.scale.set(0.92, 0.11, 1);
  hpBarBg.position.set(0, h + 0.32, 0);
  hpBarBg.visible = false;
  root.add(hpBarBg);

  const hpBarFill = new THREE.Mesh(SHARED_PLANE, barFillMat);
  hpBarFill.scale.set(0.86, 0.068, 1);
  hpBarFill.position.set(0, h + 0.32, 0.01);
  hpBarFill.visible = false;
  root.add(hpBarFill);

  const setExpression = (expr: 'neutral' | 'angry' | 'hurt' | 'dead', bloodLevel: number): void => {
    bloodOverlayMat.opacity = spec.isZombie ? Math.min(1, 0.65 + bloodLevel * 0.35) : Math.min(0.92, bloodLevel);
    if (expr === 'hurt') {
      headGroup.rotation.x = 0.22;
    } else if (expr === 'angry') {
      headGroup.rotation.x = -0.08;
    } else if (expr === 'dead') {
      headGroup.rotation.x = 0.35;
    } else {
      headGroup.rotation.x = 0;
    }
  };

  const animate = (
    walkPhase: number,
    speedFactor: number,
    isZombie: boolean,
    attackSwing: number,
    emote: EmoteId,
    timeSec: number,
  ): void => {
    const stride = Math.sin(walkPhase) * 0.55 * Math.min(1, speedFactor);
    legLPivot.rotation.x = stride;
    legRPivot.rotation.x = -stride;

    if (emote === 'salute') {
      armRPivot.rotation.set(-2.35, 0, -0.35);
      armLPivot.rotation.set(0, 0, 0.12);
      bodyPivot.rotation.x = 0;
      return;
    }
    if (emote === 'victory') {
      const wave = Math.sin(timeSec * 8) * 0.22;
      armRPivot.rotation.set(-2.85 + wave, 0, -0.2);
      armLPivot.rotation.set(-2.85 - wave, 0, 0.2);
      bodyPivot.position.y = Math.abs(Math.sin(timeSec * 6)) * 0.08;
      return;
    }
    if (emote === 'wave') {
      armRPivot.rotation.set(-2.5, 0, -0.55 + Math.sin(timeSec * 10) * 0.45);
      armLPivot.rotation.set(0.15, 0, 0.15);
      bodyPivot.rotation.x = 0;
      return;
    }

    bodyPivot.position.y = 0;
    if (isZombie) {
      // Hunched outstretched zombie arms + claw lunge!
      bodyPivot.rotation.x = -0.18 + Math.sin(walkPhase) * 0.05;
      const swing = attackSwing > 0 ? Math.sin(attackSwing * Math.PI) * 1.15 : 0;
      armLPivot.rotation.set(1.42 - swing + Math.sin(walkPhase * 1.1) * 0.14, 0, 0.12);
      armRPivot.rotation.set(1.42 - swing - Math.sin(walkPhase * 1.1) * 0.14, 0, -0.12);
    } else {
      bodyPivot.rotation.x = 0;
      armLPivot.rotation.set(-stride * 0.65, 0, 0.1);
      armRPivot.rotation.set(spec.hasWeapon ? 1.54 : stride * 0.65, 0, -0.06);
    }
  };

  const dispose = (): void => {
    armorMat.dispose();
    pantsMat.dispose();
    skinMat.dispose();
    accentMat.dispose();
    darkMat.dispose();
    faceMat.dispose();
    bloodOverlayMat.dispose();
    muzzleMat.dispose();
    contactMat.dispose();
    barBgMat.dispose();
    barFillMat.dispose();
  };

  return {
    root,
    bodyPivot,
    headGroup,
    armLPivot,
    armRPivot,
    legLPivot,
    legRPivot,
    armorMat,
    baseColor,
    flashColor,
    muzzleFlash,
    hpBarBg,
    hpBarFill,
    contactShadow,
    faceBloodOverlay,
    setExpression,
    animate,
    dispose,
  };
}
