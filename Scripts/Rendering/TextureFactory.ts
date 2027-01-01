import * as THREE from 'three';

export interface TextureBundle {
  floor: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  concreteHazard: THREE.CanvasTexture;
  steel: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  wall: THREE.CanvasTexture;
  containerRed: THREE.CanvasTexture;
  containerBlue: THREE.CanvasTexture;
  ballast: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to acquire 2D canvas context');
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

function addSurfaceNoise(ctx: CanvasRenderingContext2D, size: number, alpha: number, seedOffset: number): void {
  const step = Math.max(2, Math.floor(size / 64));
  let s = 1337 + seedOffset * 97;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = (s & 0xff) > 128 ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${(alpha * ((s >>> 8) & 0x0f)) / 15})`;
      ctx.fillRect(x, y, step, step);
    }
  }
}

function makeContainerTex(size: number, baseHex: string, darkHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  const ribW = Math.max(8, size / 18);
  for (let x = 0; x < size; x += ribW) {
    ctx.fillStyle = (Math.floor(x / ribW) % 2 === 0) ? darkHex : 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, 0, ribW * 0.45, size);
  }
  addSurfaceNoise(ctx, size, 0.08, 12);
  ctx.strokeStyle = 'rgba(15,23,42,0.45)';
  ctx.lineWidth = Math.max(4, size * 0.025);
  ctx.strokeRect(0, 0, size, size);
  return configureTexture(c, 1, 1);
}

export function createProceduralTextures(size = 512): TextureBundle {
  // Asphalt/concrete urban district floor
  const [floorCanvas, fCtx] = makeCanvas(size);
  fCtx.fillStyle = '#5c6066';
  fCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(fCtx, size, 0.14, 1);
  fCtx.strokeStyle = 'rgba(30, 34, 40, 0.35)';
  fCtx.lineWidth = Math.max(2, size * 0.008);
  fCtx.strokeRect(0, 0, size, size);
  const floor = configureTexture(floorCanvas, 16, 16);

  // Concrete block
  const [concCanvas, cCtx] = makeCanvas(size);
  cCtx.fillStyle = '#9aa0a6';
  cCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(cCtx, size, 0.1, 2);
  cCtx.strokeStyle = 'rgba(40, 46, 52, 0.35)';
  cCtx.lineWidth = Math.max(3, size * 0.014);
  cCtx.strokeRect(size * 0.04, size * 0.04, size * 0.92, size * 0.92);
  const concrete = configureTexture(concCanvas, 1, 1);

  // Hazard jersey / station edge concrete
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
  hCtx.fillStyle = '#f59e0b';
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

  // Brushed steel
  const [steelCanvas, sCtx] = makeCanvas(size);
  sCtx.fillStyle = '#475569';
  sCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(sCtx, size, 0.06, 4);
  sCtx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
  for (let y = size * 0.08; y < size; y += size * 0.12) {
    sCtx.beginPath();
    sCtx.moveTo(0, y);
    sCtx.lineTo(size, y);
    sCtx.stroke();
  }
  const steel = configureTexture(steelCanvas, 1, 1);

  // Supply crate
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
  const crate = configureTexture(crateCanvas, 1, 1);

  // Perimeter wall
  const [wallCanvas, wCtx] = makeCanvas(size);
  wCtx.fillStyle = '#94989d';
  wCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(wCtx, size, 0.08, 6);
  wCtx.fillStyle = '#475569';
  wCtx.fillRect(0, size * 0.72, size, size * 0.28);
  wCtx.fillStyle = '#d97706';
  wCtx.fillRect(0, size * 0.69, size, size * 0.03);
  const wall = configureTexture(wallCanvas, 8, 1);

  // Shipping containers
  const containerRed = makeContainerTex(size, '#991b1b', 'rgba(0,0,0,0.22)');
  const containerBlue = makeContainerTex(size, '#1e40af', 'rgba(0,0,0,0.22)');

  // Railway gravel ballast
  const [bCanvas, bCtx] = makeCanvas(size);
  bCtx.fillStyle = '#524b42';
  bCtx.fillRect(0, 0, size, size);
  addSurfaceNoise(bCtx, size, 0.28, 15);
  const ballast = configureTexture(bCanvas, 2, 18);

  // Contact shadow blob
  const [shCanvas, shCtx] = makeCanvas(128);
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.58)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.25)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    floor,
    concrete,
    concreteHazard,
    steel,
    crate,
    wall,
    containerRed,
    containerBlue,
    ballast,
    contactShadow,
  };
}

export function disposeTextureBundle(bundle: TextureBundle): void {
  bundle.floor.dispose();
  bundle.concrete.dispose();
  bundle.concreteHazard.dispose();
  bundle.steel.dispose();
  bundle.crate.dispose();
  bundle.wall.dispose();
  bundle.containerRed.dispose();
  bundle.containerBlue.dispose();
  bundle.ballast.dispose();
  bundle.contactShadow.dispose();
}
