import * as THREE from 'three';

export type FaceExpressionId =
  | 'neutral'
  | 'angry'
  | 'scared'
  | 'shocked'
  | 'smile'
  | 'evil'
  | 'hurt'
  | 'dead';

interface ExprSpec {
  browY: number;
  browTilt: number;
  lidTop: number;
  lidBot: number;
  mouthOpen: number;
  mouthSmile: number;
  mouthWidth: number;
}

const EXPR_TABLE: Record<FaceExpressionId, ExprSpec> = {
  neutral: { browY: 0, browTilt: 0.04, lidTop: 0.06, lidBot: 0.02, mouthOpen: 0.02, mouthSmile: 0.06, mouthWidth: 1.0 },
  angry:   { browY: -0.06, browTilt: 0.34, lidTop: 0.22, lidBot: 0.14, mouthOpen: 0.26, mouthSmile: -0.45, mouthWidth: 1.1 },
  scared:  { browY: 0.11, browTilt: -0.28, lidTop: -0.18, lidBot: -0.06, mouthOpen: 0.56, mouthSmile: -0.35, mouthWidth: 0.92 },
  shocked: { browY: 0.14, browTilt: -0.06, lidTop: -0.22, lidBot: -0.08, mouthOpen: 0.72, mouthSmile: -0.05, mouthWidth: 0.72 },
  smile:   { browY: 0.04, browTilt: -0.04, lidTop: 0.1, lidBot: 0.16, mouthOpen: 0.18, mouthSmile: 0.85, mouthWidth: 1.15 },
  evil:    { browY: -0.04, browTilt: 0.38, lidTop: 0.2, lidBot: 0.12, mouthOpen: 0.24, mouthSmile: 0.72, mouthWidth: 1.24 },
  hurt:    { browY: -0.05, browTilt: -0.34, lidTop: 0.58, lidBot: 0.34, mouthOpen: 0.44, mouthSmile: -0.58, mouthWidth: 1.05 },
  dead:    { browY: -0.02, browTilt: 0.0, lidTop: 0.78, lidBot: 0.62, mouthOpen: 0.42, mouthSmile: -0.18, mouthWidth: 0.94 },
};

export interface SculptedFaceSpec {
  id: string;
  gender: 'm' | 'f';
  skinHex: string;
  eyeHex: string;
  hairHex: string;
  isZombie: boolean;
  isBoss: boolean;
  hasHelmet?: boolean;
  helmetHex?: string;
}

export interface SculptedFaceHandle {
  group: THREE.Group;
  setExpression: (expr: FaceExpressionId, bloodLevel: number) => void;
  update: (timeSec: number, gazeX?: number, gazeY?: number) => void;
  dispose: () => void;
}

const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const gauss = (x: number, s: number): number => Math.exp(-(x * x) / (s * s));

function makeSkinPoreTexture(isZombie: boolean): THREE.CanvasTexture {
  const key = isZombie ? 'z_v2' : 'h_v2';
  const existing = skinTexCache.get(key);
  if (existing) return existing;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  let s = isZombie ? 9973 : 4243;
  // Soft mottled subsurface variation (no polka dots)
  for (let i = 0; i < (isZombie ? 90 : 50); i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const x = s % 256;
    const y = (s >>> 8) % 256;
    const rad = isZombie ? 12 + (s % 24) : 14 + (s % 20);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    if (isZombie) {
      g.addColorStop(0, i % 3 === 0 ? 'rgba(58, 38, 62, 0.12)' : 'rgba(38, 52, 34, 0.10)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    } else {
      g.addColorStop(0, i % 2 === 0 ? 'rgba(186, 126, 98, 0.045)' : 'rgba(255, 238, 226, 0.045)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Fine subtle micro-pores
  for (let i = 0; i < 650; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const x = s % 256;
    const y = (s >>> 8) % 256;
    ctx.fillStyle = isZombie ? 'rgba(30, 42, 26, 0.05)' : 'rgba(145, 95, 76, 0.03)';
    ctx.fillRect(x, y, 1, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  skinTexCache.set(key, tex);
  return tex;
}

const skinTexCache = new Map<string, THREE.CanvasTexture>();
const irisTexCache = new Map<string, THREE.CanvasTexture>();

function makeFibrousIrisTexture(irisHex: string, isZombie: boolean): THREE.CanvasTexture {
  const key = `${irisHex}|${isZombie}`;
  const existing = irisTexCache.get(key);
  if (existing) return existing;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const base = new THREE.Color(irisHex);
  const bright = base.clone().multiplyScalar(1.35);
  const dark = base.clone().multiplyScalar(0.5);
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  if (isZombie) {
    grad.addColorStop(0, '#070408');
    grad.addColorStop(0.24, '#0c080a');
    grad.addColorStop(0.32, `#${bright.getHexString()}`);
    grad.addColorStop(0.75, `#${base.getHexString()}`);
    grad.addColorStop(1, '#12080a');
  } else {
    grad.addColorStop(0, '#090708');
    grad.addColorStop(0.28, '#0b0809');
    grad.addColorStop(0.33, `#${base.getHexString()}`);
    grad.addColorStop(0.62, `#${bright.getHexString()}`);
    grad.addColorStop(0.84, `#${dark.getHexString()}`);
    grad.addColorStop(1, '#0d0908');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // 70 fibrous iris striations (inspired by char.js iris generator)
  ctx.globalAlpha = 0.36;
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? (isZombie ? '#fde047' : '#ffcf90') : '#1a0800';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 34, 128 + Math.sin(a) * 34);
    ctx.lineTo(128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  irisTexCache.set(key, tex);
  return tex;
}

function makeBloodOverlayTexture(isZombie: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  if (isZombie) {
    // Dark purple infection veins
    ctx.strokeStyle = 'rgba(42, 16, 48, 0.72)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const s = i % 2 === 0 ? 1 : -1;
      const bx = 128 + s * (38 + (i % 4) * 14);
      ctx.beginPath();
      ctx.moveTo(bx, 36 + i * 18);
      ctx.lineTo(bx + s * 16, 62 + i * 16);
      ctx.lineTo(bx - s * 8, 92 + i * 15);
      ctx.stroke();
    }
  }
  // Crimson splatter + chin drip
  ctx.fillStyle = 'rgba(153, 27, 27, 0.85)';
  ctx.beginPath();
  ctx.arc(82, 134, 14, 0, Math.PI * 2);
  ctx.arc(174, 148, 12, 0, Math.PI * 2);
  ctx.arc(128, 198, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(114, 196, 8, 48);
  ctx.fillRect(136, 198, 6, 40);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRimSkinMat(color: THREE.Color, map: THREE.CanvasTexture | null, roughness: number, rim: number, rimHex: string, vertexColors = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, map, roughness, metalness: 0.02, vertexColors });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: rim };
    shader.uniforms.uRimC = { value: new THREE.Color(rimHex) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform vec3 uRimC;')
      .replace(
        '#include <opaque_fragment>',
        'float rf = pow(max(0.0001, 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0)), 3.0);\n' +
          'outgoingLight += uRimC * rf * uRim * (0.28 + diffuseColor.rgb) * (0.5 + 0.5 * normal.y);\n' +
          '#include <opaque_fragment>',
      );
  };
  m.customProgramCacheKey = () => `face-rim-${rim.toFixed(2)}-${rimHex}-${vertexColors}`;
  return m;
}

/**
 * High-craft analytic sculpted 3D human/zombie head built from parametric cheek/jaw/nose/socket/chin curves.
 * Faces +Z in local coordinates (rotate parent by Math.PI to face -Z game forward).
 */
export function createSculptedFace(spec: SculptedFaceSpec): SculptedFaceHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const isZombie = spec.isZombie;
  const skinC = new THREE.Color(spec.skinHex);
  const rimHex = isZombie ? '#84cc16' : '#ffc299';
  const skinTex = makeSkinPoreTexture(isZombie);

  // Face proportions (adapted directly from analytic surface math)
  const fW = spec.gender === 'f' ? 0.78 : spec.isBoss ? 0.88 : 0.83;
  const fH = spec.isBoss ? 1.04 : 1.0;
  const jawT = spec.gender === 'f' ? 0.1 : 0.04;
  const cheek = spec.gender === 'f' ? 0.07 : 0.045;
  const chin = 0.055;
  const eY = 0.1;
  const ex = 0.315;
  const nT = eY + 0.04;
  const nB = eY - 0.31;
  const mY = -0.51 * fH;
  const noLen = spec.gender === 'f' ? 0.21 : 0.26;
  const noW = spec.gender === 'f' ? 0.94 : 1.08;

  const prof = (t: number): number => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.35)), 0.5);
  const rx = (y: number): number => {
    const t = clamp(y / fH, -1, 1);
    return fW * prof(t) * (1 + jawT * 2 * t) + cheek * gauss(t + 0.3, 0.28);
  };
  const rz = (y: number): number => {
    const t = clamp(y / fH, -1, 1);
    return 0.84 * prof(t) * (1 + 0.02 * t);
  };
  const bumps = (x: number, y: number): number => {
    let z = 0;
    const ax = Math.abs(x);
    const u = clamp((nT - y) / (nT - nB));
    const below = y < nB ? gauss(y - nB, 0.075) : 1;
    const above = y > nT ? gauss(y - nT, 0.12) : 1;
    z += (noLen * Math.pow(u, 1.25) + 0.048) * gauss(x, lerp(0.075, 0.115 * noW, u)) * below * above;
    z += 0.055 * gauss(x, 0.1 * noW) * gauss(y - nB - 0.02, 0.09);
    z += 0.075 * gauss(ax - 0.105 * noW, 0.062) * gauss(y - nB - 0.005, 0.07);
    z -= 0.105 * gauss(ax - ex, 0.19) * gauss(y - eY, 0.15);
    z += 0.04 * gauss(ax - ex, 0.24) * gauss(y - eY - 0.27, 0.1);
    z += 0.055 * gauss(ax - 0.4, 0.17) * gauss(y + 0.24, 0.17);
    z += 0.062 * gauss(x, 0.27) * gauss(y - mY, 0.17) + chin * 1.3 * gauss(x, 0.17) * gauss(y + 0.83 * fH, 0.13);
    return z;
  };
  const surf = (x: number, y: number): number => {
    const r = rx(y);
    const q = clamp(x / Math.max(r, 0.01), -0.999, 0.999);
    return rz(y) * Math.sqrt(1 - q * q) + bumps(x, y);
  };

  // Smooth mobile-optimized head mesh (42x34 = ~1,428 verts — super smooth!)
  const NU = 42, NV = 34;
  const N = (NU + 1) * (NV + 1);
  const pos = new Float32Array(N * 3);
  const uvs = new Float32Array(N * 2);
  const cols = new Float32Array(N * 3);
  const idx: number[] = [];

  for (let j = 0; j <= NV; j++) {
    const v = j / NV;
    for (let i = 0; i <= NU; i++) {
      const u = i / NU;
      const s = u * 2 - 1;
      const phi = Math.PI * Math.sign(s) * Math.pow(Math.abs(s), 1.48);
      const y = -Math.cos(v * Math.PI) * fH * 0.999;
      const x = Math.sin(phi) * rx(y);
      const cz = Math.cos(phi);
      const z = cz * rz(y) + (cz > 0 ? bumps(x, y) * smooth(0, 0.35, cz) : 0);
      const k = j * (NU + 1) + i;
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      uvs[k * 2] = u; uvs[k * 2 + 1] = v;

      // Vertex-colored blush, nose warmth, and dark sunken zombie sockets
      const ax = Math.abs(x);
      const front = smooth(0, 0.3, cz);
      let r = 1, g = 1, b = 1;
      const blush = (spec.gender === 'f' ? 0.55 : 0.25) * front * gauss(ax - 0.44, 0.18) * gauss(y + 0.22, 0.16);
      if (!isZombie) {
        r *= lerp(1, 1.12, blush); g *= lerp(1, 0.54, blush); b *= lerp(1, 0.5, blush);
        const nr = 0.14 * front * gauss(x, 0.12) * gauss(y - nB, 0.09);
        g *= 1 - nr; b *= 1 - nr;
      }
      const sock = (isZombie ? 0.36 : 0.07) * front * gauss(ax - ex, isZombie ? 0.2 : 0.18) * gauss(y - eY - 0.01, isZombie ? 0.17 : 0.15);
      r *= 1 - sock; g *= 1 - sock * (isZombie ? 0.92 : 1.04); b *= 1 - sock * 0.85;
      cols[k * 3] = r; cols[k * 3 + 1] = g; cols[k * 3 + 2] = b;
    }
  }
  for (let j = 0; j < NV; j++) {
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i;
      const b = a + 1;
      const c = a + NU + 1;
      const d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }

  const headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  headGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  headGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  headGeo.setIndex(idx);
  headGeo.computeVertexNormals();

  const headMat = makeRimSkinMat(skinC, skinTex, isZombie ? 0.68 : 0.5, isZombie ? 0.5 : 0.46, rimHex, true);
  const headMesh = new THREE.Mesh(headGeo, headMat);
  group.add(headMesh);
  disposables.push(headGeo, headMat);

  // Dual-layer Ears (plain MeshStandardMaterial for lids/inner ear eliminates GLSL rim NaN black patches)
  const earGeo = new THREE.SphereGeometry(0.16, 12, 10);
  const lidMat = new THREE.MeshStandardMaterial({
    color: skinC.clone().multiplyScalar(isZombie ? 0.65 : 0.94),
    roughness: 0.62,
    metalness: 0.02,
  });
  const innerEarMat = new THREE.MeshStandardMaterial({
    color: skinC.clone().multiplyScalar(isZombie ? 0.5 : 0.78),
    roughness: 0.72,
    metalness: 0.0,
  });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x160506 });
  for (const s of [-1, 1]) {
    const outer = new THREE.Mesh(earGeo, headMat);
    outer.scale.set(0.42, 1.0, 0.72);
    outer.position.set(s * (rx(eY - 0.1) + 0.02), eY - 0.12, -0.02);
    outer.rotation.set(0, s * 0.35, -s * 0.08);
    const inner = new THREE.Mesh(earGeo, innerEarMat);
    inner.scale.set(0.24, 0.64, 0.45);
    inner.position.set(s * (rx(eY - 0.1) + 0.052), eY - 0.11, 0.02);
    group.add(outer, inner);
  }
  disposables.push(earGeo, lidMat, innerEarMat, darkMat);

  // Nostrils
  const nosGeo = new THREE.SphereGeometry(0.028, 8, 6);
  for (const s of [-1, 1]) {
    const n = new THREE.Mesh(nosGeo, darkMat);
    n.scale.set(1.25, 0.62, 0.6);
    n.position.set(s * 0.062 * noW, nB - 0.058, surf(s * 0.062 * noW, nB - 0.05) - 0.005);
    group.add(n);
  }
  disposables.push(nosGeo);

  // Detailed 3D Eyes + Fibrous Radial Iris + Specular Glint + Blinking Eyelids + Lashes
  const er = 0.21;
  const scleraGeo = new THREE.SphereGeometry(er, 18, 14);
  const irisCapGeo = new THREE.SphereGeometry(er * 1.015, 18, 8, 0, Math.PI * 2, 0, isZombie ? 0.32 : 0.48);
  irisCapGeo.rotateX(Math.PI / 2);
  const lidHalfGeo = new THREE.SphereGeometry(er * 1.075, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const glintGeo = new THREE.SphereGeometry(er * 0.11, 8, 6);
  const scleraMat = new THREE.MeshStandardMaterial({
    color: isZombie ? 0x09070a : 0xf4f6f9,
    roughness: 0.22,
    emissive: isZombie ? 0x000000 : 0x22201d,
    emissiveIntensity: 0.2,
  });
  const irisTex = makeFibrousIrisTexture(spec.eyeHex, isZombie);
  const irisMat = isZombie
    ? new THREE.MeshBasicMaterial({ map: irisTex, toneMapped: false })
    : new THREE.MeshStandardMaterial({ map: irisTex, roughness: 0.18, metalness: 0.08 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const lashMat = new THREE.MeshBasicMaterial({ color: isZombie ? 0x160a14 : 0x1a0d08 });
  disposables.push(scleraGeo, irisCapGeo, lidHalfGeo, glintGeo, scleraMat, irisMat, glintMat, lashMat);

  const eyeRigs: Array<{ gz: THREE.Group; up: THREE.Group; lo: THREE.Group; s: number }> = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(s * ex, eY, surf(s * ex, eY) - er * 0.34);
    eg.scale.set(1.24, 1.0, 0.8);
    eg.rotation.y = s * 0.18;

    eg.add(new THREE.Mesh(scleraGeo, scleraMat));
    const gz = new THREE.Group();
    gz.add(new THREE.Mesh(irisCapGeo, irisMat));
    if (!isZombie) {
      const hl = new THREE.Mesh(glintGeo, glintMat);
      hl.position.set(-0.06, 0.068, er * 0.99).setLength(er * 1.03);
      gz.add(hl);
    }
    eg.add(gz);

    const up = new THREE.Group();
    up.add(new THREE.Mesh(lidHalfGeo, lidMat));
    const lo = new THREE.Group();
    const loMesh = new THREE.Mesh(lidHalfGeo, lidMat);
    loMesh.rotation.x = Math.PI;
    lo.add(loMesh);

    // Lash strip arc
    const lashGeo = new THREE.TorusGeometry(er * 1.078, spec.gender === 'f' ? 0.019 : 0.012, 6, 16, Math.PI);
    const lash = new THREE.Mesh(lashGeo, lashMat);
    up.add(lash);
    disposables.push(lashGeo);

    eg.add(up, lo);
    group.add(eg);
    eyeRigs.push({ gz, up, lo, s });
  }

  // Sculpted Arched Eyebrows
  const browGeo = new THREE.BoxGeometry(0.32, spec.gender === 'f' ? 0.042 : 0.062, 0.058);
  const browMat = new THREE.MeshStandardMaterial({ color: spec.hairHex, roughness: 0.88 });
  const brows: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const bm = new THREE.Mesh(browGeo, browMat);
    bm.position.set(s * ex, eY + 0.25, surf(s * ex, eY + 0.25) + 0.02);
    bm.rotation.y = s * 0.16;
    group.add(bm);
    brows.push(bm);
  }
  disposables.push(browGeo, browMat);

  // Sculpted Curved Lips + Inner Mouth + Teeth + Zombie Fangs
  const lipColor = isZombie ? 0x5c3438 : spec.gender === 'f' ? 0xb86662 : 0xa66e62;
  const lipMat = new THREE.MeshStandardMaterial({ color: lipColor, roughness: 0.62, metalness: 0.02 });
  const teethMat = new THREE.MeshStandardMaterial({ color: isZombie ? 0xd9cfa4 : 0xf4ecdc, roughness: 0.34 });
  const mouthGrp = new THREE.Group();
  mouthGrp.position.set(0, mY, surf(0, mY) - 0.006);

  const lipGeo = new THREE.TorusGeometry(0.145, 0.03, 8, 18, Math.PI);
  const upLip = new THREE.Mesh(lipGeo, lipMat);
  upLip.scale.set(1.36, 0.42, 0.48);
  upLip.rotation.z = 0;
  upLip.position.y = 0.008;
  const loLip = new THREE.Mesh(lipGeo, lipMat);
  loLip.scale.set(1.34, 0.48, 0.52);
  loLip.rotation.z = Math.PI;
  loLip.position.y = -0.008;

  const innGeo = new THREE.BoxGeometry(0.28, 0.1, 0.045);
  const innMesh = new THREE.Mesh(innGeo, darkMat);
  innMesh.position.z = -0.012;

  const teethGeo = new THREE.BoxGeometry(0.24, 0.038, 0.025);
  const teethMesh = new THREE.Mesh(teethGeo, teethMat);
  teethMesh.position.set(0, 0.014, 0.0);
  mouthGrp.add(innMesh, teethMesh, upLip, loLip);

  if (isZombie) {
    const fangGeo = new THREE.ConeGeometry(0.026, 0.1, 8);
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(fangGeo, teethMat);
      f.rotation.x = Math.PI;
      f.position.set(s * 0.09, -0.018, 0.018);
      mouthGrp.add(f);
    }
    disposables.push(fangGeo);
  }
  group.add(mouthGrp);
  disposables.push(lipMat, teethMat, lipGeo, innGeo, teethGeo);

  // Blood & infection veins overlay (curved front plane)
  const bloodGeo = new THREE.SphereGeometry(0.845, 16, 12, -0.95, 1.9, 0.85, 1.55);
  bloodGeo.rotateY(Math.PI * 0.5);
  const bloodTex = makeBloodOverlayTexture(isZombie);
  const bloodMat = new THREE.MeshBasicMaterial({ map: bloodTex, transparent: true, opacity: isZombie ? 0.88 : 0, depthWrite: false });
  const bloodMesh = new THREE.Mesh(bloodGeo, bloodMat);
  bloodMesh.scale.set(fW * 1.02, fH * 0.82, 0.92);
  bloodMesh.position.set(0, 0.02, 0.06);
  group.add(bloodMesh);
  disposables.push(bloodGeo, bloodTex, bloodMat);

  // Smooth Full Sculpted Hair Dome / Tactical Helmet (stays cleanly above brow line!)
  const hairMat = new THREE.MeshStandardMaterial({ color: spec.hairHex, roughness: 0.78, metalness: 0.04 });
  const capMat = spec.hasHelmet && spec.helmetHex
    ? new THREE.MeshStandardMaterial({ color: spec.helmetHex, roughness: 0.42, metalness: 0.35 })
    : hairMat;
  if (capMat !== hairMat) disposables.push(capMat);

  const capGeo = new THREE.SphereGeometry(1.0, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.45);
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.scale.set(fW * 1.08, fH * 0.96, 1.02);
  cap.position.set(0, 0.16, -0.1);
  cap.rotation.x = isZombie ? -0.34 : -0.26;
  group.add(cap);
  // Back cranium cover so hair wraps smoothly down to the nape
  const backGeo = new THREE.SphereGeometry(0.92, 18, 12, Math.PI * 0.5, Math.PI, 0.25, Math.PI * 0.65);
  backGeo.rotateY(Math.PI * 0.5);
  const backCap = new THREE.Mesh(backGeo, capMat);
  backCap.scale.set(fW * 0.98, fH * 0.94, 0.96);
  backCap.position.set(0, 0.08, -0.06);
  group.add(backCap);
  disposables.push(hairMat, capGeo, backGeo);

  if (!spec.hasHelmet && !isZombie) {
    // High swept front hair volume seated cleanly above eyebrows
    const bangGeo = new THREE.SphereGeometry(0.42, 14, 10);
    const bangL = new THREE.Mesh(bangGeo, hairMat);
    bangL.scale.set(1.15, 0.42, 0.72);
    bangL.position.set(-0.24 * fW, 0.86 * fH, 0.38);
    bangL.rotation.set(0.22, -0.28, 0.18);
    const bangR = new THREE.Mesh(bangGeo, hairMat);
    bangR.scale.set(1.15, 0.42, 0.72);
    bangR.position.set(0.24 * fW, 0.86 * fH, 0.38);
    bangR.rotation.set(0.22, 0.28, -0.18);
    group.add(bangL, bangR);

    // Side temple hair framing cheeks
    const lockGeo = new THREE.CapsuleGeometry(0.14, spec.gender === 'f' ? 0.62 : 0.34, 5, 8);
    for (const s of [-1, 1]) {
      const lock = new THREE.Mesh(lockGeo, hairMat);
      lock.position.set(s * (fW * 0.93), spec.gender === 'f' ? 0.18 : 0.34, 0.05);
      lock.rotation.set(0.08, 0, -s * 0.1);
      group.add(lock);
    }
    disposables.push(bangGeo, lockGeo);

    if (spec.gender === 'f') {
      const tailGeo = new THREE.CapsuleGeometry(0.22, 0.72, 6, 10);
      const tail = new THREE.Mesh(tailGeo, hairMat);
      tail.position.set(0, 0.14, -0.96);
      tail.rotation.x = -0.32;
      group.add(tail);
      disposables.push(tailGeo);
    }
  } else if (isZombie) {
    // Sparse messy undead hair tufts at top of crown
    const tuftGeo = new THREE.CapsuleGeometry(0.09, 0.28, 4, 7);
    for (const s of [-1, 0, 1]) {
      const tuft = new THREE.Mesh(tuftGeo, hairMat);
      tuft.position.set(s * 0.3, 0.94 * fH, 0.14 - Math.abs(s) * 0.08);
      tuft.rotation.set(0.38, 0, s * 0.32);
      group.add(tuft);
    }
    disposables.push(tuftGeo);
  }

  let currentExpr: ExprSpec = EXPR_TABLE.neutral;
  const blinkSeed = spec.id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0) * 0.41;

  const setExpression = (expr: FaceExpressionId, bloodLevel: number): void => {
    currentExpr = EXPR_TABLE[expr] ?? EXPR_TABLE.neutral;
    bloodMat.opacity = isZombie ? Math.min(1, 0.65 + bloodLevel * 0.35) : Math.min(0.88, bloodLevel);
    brows[0].position.y = eY + 0.26 + currentExpr.browY;
    brows[1].position.y = eY + 0.26 + currentExpr.browY;
    brows[0].rotation.z = -currentExpr.browTilt;
    brows[1].rotation.z = currentExpr.browTilt;

    const open = currentExpr.mouthOpen;
    const smile = currentExpr.mouthSmile;
    upLip.position.y = 0.008 + open * 0.055;
    loLip.position.y = -0.008 - open * 0.075 + Math.max(0, smile) * 0.015;
    upLip.rotation.z = 0;
    loLip.rotation.z = Math.PI;
    upLip.scale.y = smile > 0.2 ? 0.28 : 0.4;
    loLip.scale.y = smile > 0.2 ? 0.56 : 0.42;
    mouthGrp.scale.set(currentExpr.mouthWidth, 1 + open * 0.42, 1);
    innMesh.visible = open > 0.08;
    innMesh.scale.y = Math.max(0.2, open * 1.25);
    teethMesh.visible = open > 0.05;
  };

  const update = (timeSec: number, gazeX = 0, gazeY = 0): void => {
    const cycle = (timeSec + blinkSeed) % 3.4;
    const blink = cycle > 3.24 ? Math.sin(((cycle - 3.24) / 0.16) * Math.PI) : 0;
    for (const e of eyeRigs) {
      e.gz.rotation.set(clamp(gazeY, -0.3, 0.3), clamp(gazeX, -0.35, 0.35), 0);
      e.up.rotation.x = lerp(-0.55 + currentExpr.lidTop * 1.15, 0.48, blink);
      e.lo.rotation.x = lerp(0.55 - currentExpr.lidBot * 0.85, -0.35, blink);
    }
  };

  setExpression(isZombie ? 'angry' : 'neutral', isZombie ? 0.85 : 0);

  return {
    group,
    setExpression,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
