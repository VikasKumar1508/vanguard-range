import * as THREE from 'three';

export interface TextureBundle {
  floor: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  concreteHazard: THREE.CanvasTexture;
  steel: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  wall: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for procedural texture generation');
  }
  return [canvas, ctx];
}

function configureTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function addSurfaceNoise(
  ctx: CanvasRenderingContext2D,
  size: number,
  alpha: number,
  seedOffset: number,
): void {
  const step = Math.max(2, Math.floor(size / 64));
  let s = 1337 + seedOffset * 97;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = (s & 0xff) > 128 ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${alpha * ((s >>> 8) & 0x0f) / 15})`;
      ctx.fillRect(x, y, step, step);
    }
  }
}

export function createProceduralTextures(size = 512): TextureBundle {
  // 1. Tactical concrete proving-ground floor (sunlit warm grey-sand for crisp figure-ground contrast)
  const [floorCanvas, fCtx] = makeCanvas(size);
  fCtx.fillStyle = '#c8c0b0';
  fCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(fCtx, size, 0.08, 1);
  // Expansion joint grid
  fCtx.strokeStyle = 'rgba(72, 68, 60, 0.28)';
  fCtx.lineWidth = Math.max(2, size * 0.008);
  fCtx.strokeRect(0, 0, size, size);
  fCtx.beginPath();
  fCtx.moveTo(size * 0.5, 0);
  fCtx.lineTo(size * 0.5, size);
  fCtx.moveTo(0, size * 0.5);
  fCtx.lineTo(size, size * 0.5);
  fCtx.stroke();
  // Subtle range corner ticks
  fCtx.fillStyle = 'rgba(180, 120, 48, 0.22)';
  const m = size * 0.04;
  fCtx.fillRect(m, m, size * 0.08, size * 0.015);
  fCtx.fillRect(m, m, size * 0.015, size * 0.08);
  const floor = configureTexture(floorCanvas, 13, 13);

  // 2. Concrete cover block
  const [concCanvas, cCtx] = makeCanvas(size);
  cCtx.fillStyle = '#9aa0a6';
  cCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(cCtx, size, 0.1, 2);
  cCtx.strokeStyle = 'rgba(40, 46, 52, 0.35)';
  cCtx.lineWidth = Math.max(3, size * 0.014);
  cCtx.strokeRect(size * 0.04, size * 0.04, size * 0.92, size * 0.92);
  cCtx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  cCtx.fillRect(0, 0, size, size * 0.1);
  const concrete = configureTexture(concCanvas, 1, 1);

  // 3. Concrete hazard jersey barrier
  const [hazCanvas, hCtx] = makeCanvas(size);
  hCtx.fillStyle = '#8b9094';
  hCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(hCtx, size, 0.09, 3);
  const stripeTop = size * 0.68;
  const stripeH = size * 0.2;
  hCtx.save();
  hCtx.beginPath();
  hCtx.rect(0, stripeTop, size, stripeH);
  hCtx.clip();
  hCtx.fillStyle = '#d97706';
  hCtx.fillRect(0, stripeTop, size, stripeH);
  hCtx.fillStyle = '#1f2937';
  const sw = size * 0.14;
  for (let x = -size; x < size * 2; x += sw * 2) {
    hCtx.beginPath();
    hCtx.moveTo(x, stripeTop + stripeH);
    hCtx.lineTo(x + sw, stripeTop + stripeH);
    hCtx.lineTo(x + sw * 1.65, stripeTop);
    hCtx.lineTo(x + sw * 0.65, stripeTop);
    hCtx.closePath();
    hCtx.fill();
  }
  hCtx.restore();
  const concreteHazard = configureTexture(hazCanvas, 1, 1);

  // 4. Brushed steel bunker
  const [steelCanvas, sCtx] = makeCanvas(size);
  sCtx.fillStyle = '#475569';
  sCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(sCtx, size, 0.06, 4);
  sCtx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
  sCtx.lineWidth = Math.max(1, size * 0.004);
  for (let y = size * 0.08; y < size; y += size * 0.12) {
    sCtx.beginPath();
    sCtx.moveTo(0, y);
    sCtx.lineTo(size, y);
    sCtx.stroke();
  }
  sCtx.fillStyle = '#1e293b';
  sCtx.fillRect(0, size * 0.45, size, size * 0.06);
  const rivetR = Math.max(2, size * 0.015);
  sCtx.fillStyle = '#94a3b8';
  for (let rx = size * 0.12; rx < size; rx += size * 0.25) {
    sCtx.beginPath();
    sCtx.arc(rx, size * 0.15, rivetR, 0, Math.PI * 2);
    sCtx.arc(rx, size * 0.85, rivetR, 0, Math.PI * 2);
    sCtx.fill();
  }
  const steel = configureTexture(steelCanvas, 1, 1);

  // 5. Supply crate (warm olive-tan)
  const [crateCanvas, crCtx] = makeCanvas(size);
  crCtx.fillStyle = '#6f7354';
  crCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(crCtx, size, 0.08, 5);
  crCtx.strokeStyle = '#3f4230';
  crCtx.lineWidth = Math.max(8, size * 0.055);
  crCtx.strokeRect(0, 0, size, size);
  crCtx.beginPath();
  crCtx.moveTo(0, 0);
  crCtx.lineTo(size, size);
  crCtx.moveTo(size, 0);
  crCtx.lineTo(0, size);
  crCtx.stroke();
  crCtx.fillStyle = 'rgba(234, 179, 8, 0.72)';
  crCtx.fillRect(size * 0.14, size * 0.14, size * 0.22, size * 0.08);
  const crate = configureTexture(crateCanvas, 1, 1);

  // 6. Perimeter wall
  const [wallCanvas, wCtx] = makeCanvas(size);
  wCtx.fillStyle = '#b6afa2';
  wCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(wCtx, size, 0.07, 6);
  wCtx.fillStyle = '#64748b';
  wCtx.fillRect(0, size * 0.72, size, size * 0.28);
  wCtx.fillStyle = '#d97706';
  wCtx.fillRect(0, size * 0.69, size, size * 0.03);
  wCtx.strokeStyle = 'rgba(51, 65, 85, 0.22)';
  wCtx.lineWidth = Math.max(2, size * 0.01);
  wCtx.beginPath();
  wCtx.moveTo(size * 0.5, 0);
  wCtx.lineTo(size * 0.5, size);
  wCtx.stroke();
  const wall = configureTexture(wallCanvas, 6, 1);

  // 7. Grounded contact shadow blob (soft radial gradient for Low tier)
  const [shCanvas, shCtx] = makeCanvas(128);
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.52)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.24)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return { floor, concrete, concreteHazard, steel, crate, wall, contactShadow };
}

export function disposeTextureBundle(bundle: TextureBundle): void {
  bundle.floor.dispose();
  bundle.concrete.dispose();
  bundle.concreteHazard.dispose();
  bundle.steel.dispose();
  bundle.crate.dispose();
  bundle.wall.dispose();
  bundle.contactShadow.dispose();
}
