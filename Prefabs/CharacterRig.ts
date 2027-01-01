import * as THREE from 'three';
import type { EmoteId } from '../Scripts/Core/types';

/**
 * Fresnel rim-lit PBR material helper (adapted from organic lighting math).
 * Gives skin, hair, and tactical fabric natural edge catchlight instead of flat plastic shading.
 */
function makeRimMaterial(
  colorHex: string | number,
  roughness: number,
  metalness: number,
  rimIntensity: number,
  rimHex: string,
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness,
    metalness,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: rimIntensity };
    shader.uniforms.uRimC = { value: new THREE.Color(rimHex) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform vec3 uRimC;')
      .replace(
        '#include <opaque_fragment>',
        'float rf = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.8);\n' +
          'outgoingLight += uRimC * rf * uRim * (0.28 + diffuseColor.rgb) * (0.55 + 0.45 * normal.y);\n' +
          '#include <opaque_fragment>',
      );
  };
  m.customProgramCacheKey = () => `rim-${rimIntensity.toFixed(2)}-${rimHex}`;
  return m;
}

export interface CharacterRigSpec {
  id: string;
  gender?: 'm' | 'f';
  build?: number;
  isZombie: boolean;
  isBoss: boolean;
  isAlly: boolean;
  isCivilian?: boolean;
  height: number;
  radius: number;
  armorHex: string;
  accentHex: string;
  skinHex: string;
  hairHex?: string;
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

// Smooth organic shared geometries (zero boxy cube heads!)
const SHARED_HEAD = new THREE.SphereGeometry(0.5, 16, 14);
const SHARED_EYE = new THREE.SphereGeometry(0.5, 12, 10);
const SHARED_LID = new THREE.SphereGeometry(0.53, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
const SHARED_LIMB = new THREE.CapsuleGeometry(0.5, 0.72, 6, 10);
const SHARED_TORSO = new THREE.CylinderGeometry(0.52, 0.4, 1, 12);
const SHARED_SPHERE = new THREE.SphereGeometry(0.5, 12, 10);
const SHARED_BOX = new THREE.BoxGeometry(1, 1, 1);
const SHARED_PLANE = new THREE.PlaneGeometry(1, 1);
const SHARED_NOSE = new THREE.ConeGeometry(0.28, 1, 8);
const SHARED_FANG = new THREE.ConeGeometry(0.2, 1, 6);

const irisCache = new Map<string, THREE.CanvasTexture>();
function getIrisTexture(eyeHex: string, isZombie: boolean): THREE.CanvasTexture {
  const key = `${eyeHex}|${isZombie}`;
  const cached = irisCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = isZombie ? '#100c14' : '#f4f6f9';
  ctx.fillRect(0, 0, 128, 128);
  const cx = 64, cy = 64;
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
  grad.addColorStop(0, '#070709');
  grad.addColorStop(0.32, eyeHex);
  grad.addColorStop(0.86, isZombie ? '#ef4444' : '#1f1612');
  grad.addColorStop(1, isZombie ? '#140c14' : '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, isZombie ? 26 : 32, 0, Math.PI * 2);
  ctx.fill();
  // Specular corneal glint
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 9, cy - 10, 5.5, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  irisCache.set(key, tex);
  return tex;
}

const skinOverlayCache = new Map<string, THREE.CanvasTexture>();
function getBloodMaskTexture(isZombie: boolean): THREE.CanvasTexture {
  const key = isZombie ? 'z' : 'h';
  const cached = skinOverlayCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  if (isZombie) {
    ctx.strokeStyle = 'rgba(48, 14, 54, 0.7)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(16 + i * 18, 22);
      ctx.lineTo(24 + i * 16, 48);
      ctx.lineTo(18 + i * 18, 72);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(153, 27, 27, 0.85)';
  ctx.beginPath();
  ctx.arc(42, 68, 9, 0, Math.PI * 2);
  ctx.arc(84, 78, 11, 0, Math.PI * 2);
  ctx.arc(64, 96, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(60, 96, 5, 24);
  ctx.fillRect(82, 78, 4, 28);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  skinOverlayCache.set(key, tex);
  return tex;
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
  const b = spec.build ?? 1.0;
  const r = spec.radius * b;
  const baseColor = new THREE.Color(spec.armorHex);
  const flashColor = new THREE.Color('#fef08a');
  const rimCol = spec.isZombie ? '#84cc16' : spec.isAlly ? '#7dd3fc' : '#ffd2a8';

  const armorMat = makeRimMaterial(spec.armorHex, spec.isZombie ? 0.84 : 0.55, spec.isZombie ? 0.05 : 0.18, 0.42, rimCol);
  const pantsMat = makeRimMaterial(spec.isZombie ? 0x2c3228 : 0x1e293b, 0.82, 0.08, 0.25, rimCol);
  const skinMat = makeRimMaterial(spec.skinHex, spec.isZombie ? 0.72 : 0.58, 0.02, 0.46, spec.isZombie ? '#a3e635' : '#ffc8a2');
  const lidMat = makeRimMaterial(new THREE.Color(spec.skinHex).multiplyScalar(spec.isZombie ? 0.52 : 0.9).getHex(), 0.65, 0.02, 0.2, rimCol);
  const accentMat = makeRimMaterial(spec.accentHex, 0.45, 0.28, 0.4, spec.accentHex);
  const hairMat = makeRimMaterial(spec.hairHex ?? (spec.isZombie ? '#1c1917' : '#1b1411'), 0.85, 0.04, 0.22, '#94a3b8');
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.62, metalness: 0.35 });
  const lipMat = new THREE.MeshStandardMaterial({ color: spec.isZombie ? 0x45121e : 0xa1554b, roughness: 0.48 });
  const teethMat = new THREE.MeshBasicMaterial({ color: spec.isZombie ? 0xd9d0a8 : 0xf1ece1 });

  // Grounded contact shadow blob
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(SHARED_PLANE, contactMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  contactShadow.scale.set(r * 3.0, r * 3.0, 1);
  contactShadow.visible = showContactShadow;
  root.add(contactShadow);

  // ===== SCULPTED LEGS (Hip + Thigh + Knee + Boot) =====
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * r * 0.34, h * 0.47, 0);
    const thigh = new THREE.Mesh(SHARED_LIMB, pantsMat);
    thigh.scale.set(r * 0.4, h * 0.22, r * 0.4);
    thigh.position.y = -h * 0.14;
    thigh.castShadow = enableShadows;
    const knee = new THREE.Mesh(SHARED_SPHERE, darkMat);
    knee.scale.set(r * 0.36, r * 0.3, r * 0.36);
    knee.position.set(0, -h * 0.25, -r * 0.06);
    const calf = new THREE.Mesh(SHARED_LIMB, pantsMat);
    calf.scale.set(r * 0.34, h * 0.19, r * 0.34);
    calf.position.y = -h * 0.34;
    const boot = new THREE.Mesh(SHARED_BOX, darkMat);
    boot.scale.set(r * 0.38, h * 0.075, r * 0.68);
    boot.position.set(0, -h * 0.43, -r * 0.14);
    legPivot.add(thigh, knee, calf, boot);
    return legPivot;
  };
  const legLPivot = makeLeg(-1);
  const legRPivot = makeLeg(1);
  bodyPivot.add(legLPivot, legRPivot);

  // ===== ANATOMICAL TORSO, VEST, BELT & BACKPACK =====
  const pelvis = new THREE.Mesh(SHARED_SPHERE, pantsMat);
  pelvis.scale.set(r * 1.12, h * 0.15, r * 0.68);
  pelvis.position.set(0, h * 0.48, 0);
  bodyPivot.add(pelvis);

  const torso = new THREE.Mesh(SHARED_TORSO, armorMat);
  torso.scale.set(spec.gender === 'f' ? r * 1.24 : r * 1.44, h * 0.3, r * 0.86);
  torso.position.set(0, h * 0.63, 0);
  torso.castShadow = enableShadows;
  bodyPivot.add(torso);

  // Tactical plate carrier vest & belt
  if (!spec.isCivilian) {
    const vest = new THREE.Mesh(SHARED_BOX, accentMat);
    vest.scale.set(r * 1.22, h * 0.16, r * 0.88);
    vest.position.set(0, h * 0.66, 0);
    const belt = new THREE.Mesh(SHARED_BOX, darkMat);
    belt.scale.set(r * 1.12, h * 0.05, r * 0.72);
    belt.position.set(0, h * 0.51, 0);
    bodyPivot.add(vest, belt);

    if (!spec.isZombie) {
      const pack = new THREE.Mesh(SHARED_BOX, darkMat);
      pack.scale.set(r * 0.78, h * 0.2, r * 0.34);
      pack.position.set(0, h * 0.65, r * 0.44);
      bodyPivot.add(pack);
    }
  }

  // Shoulders
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Mesh(SHARED_SPHERE, armorMat);
    shoulder.scale.set(r * 0.48, r * 0.44, r * 0.46);
    shoulder.position.set(s * r * 0.78, h * 0.74, 0);
    bodyPivot.add(shoulder);
  }

  // ===== SCULPTED SMOOTH HEAD, 3D EYES, BLINKING LIDS, BROWS, NOSE, EARS & MOUTH =====
  const headGroup = new THREE.Group();
  headGroup.position.set(0, h * 0.81, 0);
  const neck = new THREE.Mesh(SHARED_LIMB, skinMat);
  neck.scale.set(r * 0.28, h * 0.06, r * 0.28);
  neck.position.y = 0.01;
  headGroup.add(neck);

  const headR = r * 0.62;
  const cranium = new THREE.Mesh(SHARED_HEAD, skinMat);
  cranium.scale.set(headR * 1.05, headR * 1.24, headR * 1.12);
  cranium.position.y = h * 0.095;
  cranium.castShadow = enableShadows;
  headGroup.add(cranium);

  // Subtle jaw/chin taper
  const jaw = new THREE.Mesh(SHARED_SPHERE, skinMat);
  jaw.scale.set(headR * 0.82, headR * 0.62, headR * 0.85);
  jaw.position.set(0, h * 0.045, -headR * 0.14);
  headGroup.add(jaw);

  // Ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(SHARED_SPHERE, skinMat);
    ear.scale.set(headR * 0.16, headR * 0.34, headR * 0.2);
    ear.position.set(s * headR * 0.56, h * 0.092, 0.01);
    headGroup.add(ear);
  }

  // Sculpted Nose
  const nose = new THREE.Mesh(SHARED_NOSE, skinMat);
  nose.scale.set(headR * 0.28, headR * 0.34, headR * 0.3);
  nose.position.set(0, h * 0.088, -headR * 0.56);
  nose.rotation.x = -Math.PI * 0.42;
  headGroup.add(nose);

  // 3D Eyeballs + Irises + Blinking Upper Eyelids + Brows
  const irisMat = new THREE.MeshBasicMaterial({ map: getIrisTexture(spec.eyeHex, spec.isZombie) });
  const upperLids: THREE.Mesh[] = [];
  const brows: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(s * headR * 0.22, h * 0.106, -headR * 0.44);
    const eyeball = new THREE.Mesh(SHARED_EYE, irisMat);
    eyeball.scale.setScalar(headR * 0.24);
    eyeball.rotation.y = Math.PI * 0.5;
    eyeGrp.add(eyeball);

    const lid = new THREE.Mesh(SHARED_LID, lidMat);
    lid.scale.setScalar(headR * 0.25);
    lid.rotation.x = spec.isZombie ? -0.35 : -0.6;
    eyeGrp.add(lid);
    upperLids.push(lid);
    headGroup.add(eyeGrp);

    const brow = new THREE.Mesh(SHARED_BOX, hairMat);
    brow.scale.set(headR * 0.28, headR * 0.055, headR * 0.06);
    brow.position.set(s * headR * 0.22, h * 0.132, -headR * 0.5);
    brow.rotation.z = s * (spec.isZombie || spec.isBoss ? -0.26 : -0.06);
    brows.push(brow);
    headGroup.add(brow);
  }

  // Animated Lips / Mouth / Zombie Fangs
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, h * 0.052, -headR * 0.5);
  const mouthBar = new THREE.Mesh(SHARED_BOX, lipMat);
  mouthBar.scale.set(headR * 0.34, headR * 0.085, headR * 0.07);
  mouthGroup.add(mouthBar);

  if (spec.isZombie) {
    for (const s of [-1, 1]) {
      const fang = new THREE.Mesh(SHARED_FANG, teethMat);
      fang.scale.set(headR * 0.12, headR * 0.18, headR * 0.12);
      fang.position.set(s * headR * 0.1, -headR * 0.06, -headR * 0.03);
      fang.rotation.x = Math.PI;
      mouthGroup.add(fang);
    }
  }
  headGroup.add(mouthGroup);

  // Blood / veins decal overlay on forehead & cheeks
  const bloodMat = new THREE.MeshBasicMaterial({
    map: getBloodMaskTexture(spec.isZombie),
    transparent: true,
    opacity: spec.isZombie ? 0.86 : 0,
    depthWrite: false,
  });
  const bloodPlane = new THREE.Mesh(SHARED_PLANE, bloodMat);
  bloodPlane.scale.set(headR * 0.88, headR * 0.96, 1);
  bloodPlane.position.set(0, h * 0.088, -headR * 0.575);
  bloodPlane.rotation.y = Math.PI;
  headGroup.add(bloodPlane);

  // Hair cap / Tactical helmet
  const isOperator = spec.id === 'aura' || spec.id === 'blitz' || spec.id === 'iron' || spec.id === 'shade';
  const hairCap = new THREE.Mesh(SHARED_HEAD, (spec.isZombie || isOperator || spec.isCivilian) ? hairMat : spec.isAlly ? accentMat : armorMat);
  hairCap.scale.set(headR * 1.14, headR * 0.68, headR * 1.18);
  hairCap.position.set(0, h * 0.145, 0.015);
  headGroup.add(hairCap);
  if (spec.gender === 'f' && !spec.isZombie) {
    const ponytail = new THREE.Mesh(SHARED_LIMB, hairMat);
    ponytail.scale.set(headR * 0.24, headR * 0.42, headR * 0.24);
    ponytail.position.set(0, h * 0.07, headR * 0.62);
    ponytail.rotation.x = 0.42;
    headGroup.add(ponytail);
  }

  bodyPivot.add(headGroup);

  // ===== ARTICULATED ARMS (Shoulder + Upper Arm + Elbow + Forearm + Hand/Fingers) =====
  const makeArm = (side: -1 | 1): THREE.Group => {
    const p = new THREE.Group();
    p.position.set(side * r * 0.85, h * 0.73, 0);
    const upper = new THREE.Mesh(SHARED_LIMB, armorMat);
    upper.scale.set(r * 0.3, h * 0.16, r * 0.3);
    upper.position.y = -h * 0.1;
    const forearm = new THREE.Mesh(SHARED_LIMB, spec.isZombie ? skinMat : armorMat);
    forearm.scale.set(r * 0.25, h * 0.15, r * 0.25);
    forearm.position.y = -h * 0.24;
    // Sculpted palm + thumb block
    const hand = new THREE.Mesh(SHARED_SPHERE, skinMat);
    hand.scale.set(r * 0.26, r * 0.32, r * 0.18);
    hand.position.set(0, -h * 0.35, -0.02);
    p.add(upper, forearm, hand);
    return p;
  };
  const armLPivot = makeArm(-1);
  const armRPivot = makeArm(1);
  bodyPivot.add(armLPivot, armRPivot);

  // Weapon mesh aligned along forearm axis so arm pitch 1.54 aims horizontally forward (-Z)!
  const muzzleMat = new THREE.MeshBasicMaterial({ color: 0xffedd5, transparent: true, opacity: 0.95 });
  const muzzleFlash = new THREE.Mesh(SHARED_BOX, muzzleMat);
  if (spec.hasWeapon) {
    const gun = new THREE.Mesh(SHARED_BOX, darkMat);
    gun.scale.set(0.095, spec.isBoss ? 0.94 : 0.76, 0.14);
    gun.position.set(0, -h * 0.31 - 0.15, -0.05);
    armRPivot.add(gun);

    muzzleFlash.scale.set(0.2, 0.24, 0.2);
    muzzleFlash.position.set(0, -h * 0.31 - 0.56, -0.05);
    muzzleFlash.visible = false;
    armRPivot.add(muzzleFlash);
  } else {
    muzzleFlash.visible = false;
  }

  // Diegetic HP Bar
  const barBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.78 });
  const barFillMat = new THREE.MeshBasicMaterial({ color: spec.isCivilian ? 0x4ade80 : spec.isAlly ? 0x38bdf8 : 0xef4444 });
  const hpBarBg = new THREE.Mesh(SHARED_PLANE, barBgMat);
  hpBarBg.scale.set(0.94, 0.11, 1);
  hpBarBg.position.set(0, h + 0.34, 0);
  hpBarBg.visible = false;
  root.add(hpBarBg);

  const hpBarFill = new THREE.Mesh(SHARED_PLANE, barFillMat);
  hpBarFill.scale.set(0.88, 0.068, 1);
  hpBarFill.position.set(0, h + 0.34, 0.01);
  hpBarFill.visible = false;
  root.add(hpBarFill);

  const blinkSeed = spec.id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0) * 0.37;

  const setExpression = (expr: 'neutral' | 'angry' | 'hurt' | 'dead', bloodLevel: number): void => {
    bloodMat.opacity = spec.isZombie ? Math.min(1, 0.65 + bloodLevel * 0.35) : Math.min(0.9, bloodLevel);
    if (expr === 'hurt') {
      headGroup.rotation.x = 0.22;
      mouthBar.scale.y = headR * 0.22;
      brows[0].rotation.z = 0.2;
      brows[1].rotation.z = -0.2;
    } else if (expr === 'angry') {
      headGroup.rotation.x = -0.06;
      mouthBar.scale.y = spec.isZombie ? headR * 0.2 : headR * 0.11;
      brows[0].rotation.z = 0.28;
      brows[1].rotation.z = -0.28;
    } else if (expr === 'dead') {
      headGroup.rotation.x = 0.35;
      mouthBar.scale.y = headR * 0.18;
      upperLids.forEach((l) => { l.rotation.x = 0.45; });
    } else {
      headGroup.rotation.x = 0;
      mouthBar.scale.y = headR * 0.08;
      brows[0].rotation.z = spec.isZombie ? 0.25 : 0.06;
      brows[1].rotation.z = spec.isZombie ? -0.25 : -0.06;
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
    // Natural eye blinking cycle + idle breathing
    const blinkCycle = (timeSec + blinkSeed) % 3.6;
    const blinking = blinkCycle > 3.44;
    for (const lid of upperLids) {
      lid.rotation.x = blinking ? 0.42 : isZombie ? -0.32 : -0.58;
    }

    const breath = Math.sin(timeSec * 2.2 + blinkSeed) * 0.015;
    const stride = Math.sin(walkPhase) * 0.56 * Math.min(1, speedFactor);
    legLPivot.rotation.x = stride;
    legRPivot.rotation.x = -stride;

    if (emote === 'salute') {
      armRPivot.rotation.set(2.35, 0, -0.35);
      armLPivot.rotation.set(0, 0, 0.14);
      bodyPivot.rotation.x = 0;
      bodyPivot.position.y = breath;
      return;
    }
    if (emote === 'victory') {
      const wave = Math.sin(timeSec * 8) * 0.22;
      armRPivot.rotation.set(2.85 + wave, 0, -0.24);
      armLPivot.rotation.set(2.85 - wave, 0, 0.24);
      bodyPivot.position.y = Math.abs(Math.sin(timeSec * 6)) * 0.09;
      return;
    }
    if (emote === 'wave') {
      armRPivot.rotation.set(2.5, 0, -0.55 + Math.sin(timeSec * 10) * 0.45);
      armLPivot.rotation.set(0.15, 0, 0.15);
      bodyPivot.rotation.x = 0;
      bodyPivot.position.y = breath;
      return;
    }

    bodyPivot.position.y = breath;
    if (isZombie) {
      bodyPivot.rotation.x = -0.18 + Math.sin(walkPhase) * 0.05;
      const swing = attackSwing > 0 ? Math.sin(attackSwing * Math.PI) * 1.15 : 0;
      armLPivot.rotation.set(1.42 - swing + Math.sin(walkPhase * 1.1) * 0.14, 0, 0.12);
      armRPivot.rotation.set(1.42 - swing - Math.sin(walkPhase * 1.1) * 0.14, 0, -0.12);
    } else {
      bodyPivot.rotation.x = 0;
      armLPivot.rotation.set(-stride * 0.65, 0, 0.12);
      armRPivot.rotation.set(spec.hasWeapon ? 1.54 : stride * 0.65, 0, -0.06);
    }
  };

  const dispose = (): void => {
    armorMat.dispose();
    pantsMat.dispose();
    skinMat.dispose();
    lidMat.dispose();
    accentMat.dispose();
    hairMat.dispose();
    darkMat.dispose();
    lipMat.dispose();
    teethMat.dispose();
    irisMat.dispose();
    bloodMat.dispose();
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
    setExpression,
    animate,
    dispose,
  };
}
