import * as THREE from 'three';
import type { EmoteId } from '../Scripts/Core/types';
import { createSculptedFace, type FaceExpressionId, type SculptedFaceHandle } from './SculptedFaceFactory';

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
        'float rf = pow(max(0.0001, 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0)), 2.8);\n' +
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
  weaponMesh: THREE.Mesh | null;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  contactShadow: THREE.Mesh;
  setExpression: (expr: FaceExpressionId, bloodLevel: number) => void;
  animate: (
    walkPhase: number,
    speedFactor: number,
    isZombie: boolean,
    attackSwing: number,
    emote: EmoteId,
    timeSec: number,
    portraitMode?: boolean,
  ) => void;
  dispose: () => void;
}

const SHARED_LIMB = new THREE.CapsuleGeometry(0.5, 0.72, 6, 10);
const SHARED_TORSO = new THREE.CylinderGeometry(0.52, 0.4, 1, 14);
const SHARED_SPHERE = new THREE.SphereGeometry(0.5, 12, 10);
const SHARED_BOX = new THREE.BoxGeometry(1, 1, 1);
const SHARED_PLANE = new THREE.PlaneGeometry(1, 1);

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

  const armorMat = makeRimMaterial(spec.armorHex, spec.isZombie ? 0.84 : 0.52, spec.isZombie ? 0.05 : 0.24, 0.45, rimCol);
  const pantsMat = makeRimMaterial(spec.isZombie ? 0x2c3228 : 0x1e293b, 0.82, 0.08, 0.25, rimCol);
  const skinMat = makeRimMaterial(spec.skinHex, spec.isZombie ? 0.72 : 0.56, 0.02, 0.44, spec.isZombie ? '#a3e635' : '#ffc8a2');
  const accentMat = makeRimMaterial(spec.accentHex, 0.42, 0.34, 0.42, spec.accentHex);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.55, metalness: 0.45 });

  // Grounded contact shadow blob
  const contactMat = new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false });
  const contactShadow = new THREE.Mesh(SHARED_PLANE, contactMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  contactShadow.scale.set(r * 3.0, r * 3.0, 1);
  contactShadow.visible = showContactShadow;
  root.add(contactShadow);

  // Legs (Hip + Thigh + Knee + Calf + Boot)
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

  // Torso, Vest, Belt & Backpack
  const pelvis = new THREE.Mesh(SHARED_SPHERE, pantsMat);
  pelvis.scale.set(r * 1.12, h * 0.15, r * 0.68);
  pelvis.position.set(0, h * 0.48, 0);
  bodyPivot.add(pelvis);

  const torso = new THREE.Mesh(SHARED_TORSO, armorMat);
  torso.scale.set(spec.gender === 'f' ? r * 1.24 : r * 1.44, h * 0.3, r * 0.86);
  torso.position.set(0, h * 0.63, 0);
  torso.castShadow = enableShadows;
  bodyPivot.add(torso);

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

  for (const s of [-1, 1]) {
    const shoulder = new THREE.Mesh(SHARED_SPHERE, armorMat);
    shoulder.scale.set(r * 0.48, r * 0.44, r * 0.46);
    shoulder.position.set(s * r * 0.78, h * 0.74, 0);
    bodyPivot.add(shoulder);
  }

  // Tactical collar ring to blend neck into shoulders smoothly
  const collar = new THREE.Mesh(SHARED_TORSO, darkMat);
  collar.scale.set(r * 0.62, h * 0.055, r * 0.56);
  collar.position.set(0, h * 0.785, 0);
  collar.rotation.x = Math.PI;
  bodyPivot.add(collar);

  // ===== TRUE ANALYTIC SCULPTED HEAD (from Skill ZIP face math!) =====
  const headGroup = new THREE.Group();
  headGroup.position.set(0, h * 0.805, 0);
  const neck = new THREE.Mesh(SHARED_LIMB, skinMat);
  neck.scale.set(r * 0.34, h * 0.058, r * 0.32);
  neck.position.y = 0.02;
  headGroup.add(neck);

  const isOperator = spec.id === 'aura' || spec.id === 'blitz' || spec.id === 'iron' || spec.id === 'shade';
  const sculptedFace: SculptedFaceHandle = createSculptedFace({
    id: spec.id,
    gender: spec.gender ?? (spec.id === 'aura' || spec.id === 'shade' ? 'f' : 'm'),
    skinHex: spec.skinHex,
    eyeHex: spec.isZombie ? spec.eyeHex : isOperator ? '#5b341c' : spec.eyeHex,
    hairHex: spec.hairHex ?? (spec.isZombie ? '#1c1917' : '#1b1411'),
    isZombie: spec.isZombie,
    isBoss: spec.isBoss,
    hasHelmet: !spec.isZombie && !isOperator && !spec.isCivilian,
    helmetHex: spec.isAlly ? spec.accentHex : spec.armorHex,
  });
  const faceScale = r * 0.4;
  sculptedFace.group.scale.setScalar(faceScale);
  sculptedFace.group.position.y = h * 0.118;
  // Analytic face faces +Z locally; rotate PI to aim straight along game forward -Z!
  sculptedFace.group.rotation.y = Math.PI;
  headGroup.add(sculptedFace.group);
  bodyPivot.add(headGroup);

  // Arms (Shoulder + Upper Arm + Forearm + Hand)
  const makeArm = (side: -1 | 1): THREE.Group => {
    const p = new THREE.Group();
    p.position.set(side * r * 0.85, h * 0.73, 0);
    const upper = new THREE.Mesh(SHARED_LIMB, armorMat);
    upper.scale.set(r * 0.3, h * 0.16, r * 0.3);
    upper.position.y = -h * 0.1;
    const forearm = new THREE.Mesh(SHARED_LIMB, spec.isZombie ? skinMat : armorMat);
    forearm.scale.set(r * 0.25, h * 0.15, r * 0.25);
    forearm.position.y = -h * 0.24;
    const hand = new THREE.Mesh(SHARED_SPHERE, skinMat);
    hand.scale.set(r * 0.26, r * 0.32, r * 0.18);
    hand.position.set(0, -h * 0.35, -0.02);
    p.add(upper, forearm, hand);
    return p;
  };
  const armLPivot = makeArm(-1);
  const armRPivot = makeArm(1);
  bodyPivot.add(armLPivot, armRPivot);

  const muzzleMat = new THREE.MeshBasicMaterial({ color: 0xffedd5, transparent: true, opacity: 0.95 });
  const muzzleFlash = new THREE.Mesh(SHARED_BOX, muzzleMat);
  let weaponMesh: THREE.Mesh | null = null;
  if (spec.hasWeapon) {
    weaponMesh = new THREE.Mesh(SHARED_BOX, darkMat);
    weaponMesh.scale.set(0.095, spec.isBoss ? 0.94 : 0.76, 0.14);
    weaponMesh.position.set(0, -h * 0.31 - 0.15, -0.05);
    armRPivot.add(weaponMesh);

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

  const setExpression = (expr: FaceExpressionId, bloodLevel: number): void => {
    sculptedFace.setExpression(expr, bloodLevel);
    if (expr === 'hurt') headGroup.rotation.x = 0.18;
    else if (expr === 'angry') headGroup.rotation.x = -0.06;
    else if (expr === 'dead') headGroup.rotation.x = 0.32;
    else headGroup.rotation.x = 0;
  };

  const animate = (
    walkPhase: number,
    speedFactor: number,
    isZombie: boolean,
    attackSwing: number,
    emote: EmoteId,
    timeSec: number,
    portraitMode = false,
  ): void => {
    sculptedFace.update(timeSec, Math.sin(timeSec * 0.7) * 0.12, Math.cos(timeSec * 0.5) * 0.05);
    const breath = Math.sin(timeSec * 2.2) * 0.012;
    const stride = Math.sin(walkPhase) * 0.56 * Math.min(1, speedFactor);
    legLPivot.rotation.x = stride;
    legRPivot.rotation.x = -stride;
    if (weaponMesh) weaponMesh.visible = !portraitMode;

    if (portraitMode) {
      bodyPivot.rotation.x = 0;
      bodyPivot.position.y = breath;
      armLPivot.rotation.set(0.08, 0, 0.16);
      armRPivot.rotation.set(0.08, 0, -0.16);
      return;
    }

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
    sculptedFace.dispose();
    armorMat.dispose(); pantsMat.dispose(); skinMat.dispose();
    accentMat.dispose(); darkMat.dispose(); muzzleMat.dispose();
    contactMat.dispose(); barBgMat.dispose(); barFillMat.dispose();
  };

  return {
    root, bodyPivot, headGroup, armLPivot, armRPivot, legLPivot, legRPivot,
    armorMat, baseColor, flashColor, muzzleFlash, weaponMesh, hpBarBg, hpBarFill, contactShadow,
    setExpression, animate, dispose,
  };
}
