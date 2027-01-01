import * as THREE from 'three';
import type { MapId } from '../Scripts/Core/types';

export interface FloraBuildResult {
  group: THREE.Group;
  swayTargets: THREE.Object3D[];
  dispose: () => void;
}

/**
 * Original procedural botanical flora (trees, coastal palms, royal cypress, snow pines, shrubs, benches)
 * for Mumbai Rail District, Agra Monument Grounds, and Frost Valley Outpost.
 */
export function buildMapFloraAndProps(mapId: MapId): FloraBuildResult {
  const group = new THREE.Group();
  const swayTargets: THREE.Object3D[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.82 });
  const leafLight = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.78 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.88 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x7c4a27, roughness: 0.78 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.7 });
  disposables.push(barkMat, leafDark, leafLight, snowMat, benchMat, ironMat, flowerMat);

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 1, 7);
  const canopyGeo = new THREE.DodecahedronGeometry(1, 0);
  const coneGeo = new THREE.ConeGeometry(1, 1, 7);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  disposables.push(trunkGeo, canopyGeo, coneGeo, boxGeo);

  const addBroadTree = (x: number, z: number, scale: number): void => {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.scale.set(scale, 3.6 * scale, scale);
    trunk.position.y = 1.8 * scale;
    const crown = new THREE.Group();
    crown.position.y = 3.8 * scale;
    const c1 = new THREE.Mesh(canopyGeo, leafDark);
    c1.scale.set(1.9 * scale, 1.35 * scale, 1.8 * scale);
    const c2 = new THREE.Mesh(canopyGeo, leafLight);
    c2.scale.set(1.35 * scale, 1.05 * scale, 1.3 * scale);
    c2.position.set(0.75 * scale, 0.65 * scale, 0.35 * scale);
    const c3 = new THREE.Mesh(canopyGeo, leafDark);
    c3.scale.set(1.2 * scale, 0.9 * scale, 1.2 * scale);
    c3.position.set(-0.8 * scale, 0.4 * scale, -0.45 * scale);
    crown.add(c1, c2, c3);
    t.add(trunk, crown);
    swayTargets.push(crown);
    group.add(t);
  };

  const addPalmTree = (x: number, z: number, h: number): void => {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.scale.set(0.72, h, 0.72);
    trunk.position.y = h * 0.5;
    trunk.rotation.z = 0.06;
    const crown = new THREE.Group();
    crown.position.set(-h * 0.03, h - 0.1, 0);
    // Small coconut cluster
    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2;
      const nut = new THREE.Mesh(canopyGeo, barkMat);
      nut.scale.setScalar(0.24);
      nut.position.set(Math.cos(ca) * 0.25, -0.22, Math.sin(ca) * 0.25);
      crown.add(nut);
    }
    // 8 curved 2-segment drooping fronds
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const fg = new THREE.Group();
      fg.rotation.y = a;
      const mat = i % 2 === 0 ? leafDark : leafLight;
      const seg1 = new THREE.Mesh(boxGeo, mat);
      seg1.scale.set(0.58, 0.09, 1.55);
      seg1.position.set(0, 0.14, 0.75);
      seg1.rotation.x = -0.18;
      const seg2 = new THREE.Mesh(boxGeo, mat);
      seg2.scale.set(0.42, 0.06, 1.45);
      seg2.position.set(0, -0.16, 2.02);
      seg2.rotation.x = 0.36;
      fg.add(seg1, seg2);
      crown.add(fg);
    }
    t.add(trunk, crown);
    swayTargets.push(crown);
    group.add(t);
  };

  const addCypressTree = (x: number, z: number, h: number): void => {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.scale.set(0.65, 1.2, 0.65);
    trunk.position.y = 0.6;
    const foliage = new THREE.Mesh(coneGeo, leafDark);
    foliage.scale.set(0.95, h, 0.95);
    foliage.position.y = 1.0 + h * 0.5;
    t.add(trunk, foliage);
    swayTargets.push(foliage);
    group.add(t);
  };

  const addSnowPine = (x: number, z: number, scale: number): void => {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.scale.set(0.8 * scale, 2.0 * scale, 0.8 * scale);
    trunk.position.y = scale;
    const tier1 = new THREE.Mesh(coneGeo, leafDark);
    tier1.scale.set(2.1 * scale, 3.0 * scale, 2.1 * scale);
    tier1.position.y = 2.8 * scale;
    const tier2 = new THREE.Mesh(coneGeo, leafDark);
    tier2.scale.set(1.55 * scale, 2.4 * scale, 1.55 * scale);
    tier2.position.y = 4.4 * scale;
    const cap = new THREE.Mesh(coneGeo, snowMat);
    cap.scale.set(1.15 * scale, 1.3 * scale, 1.15 * scale);
    cap.position.y = 5.4 * scale;
    t.add(trunk, tier1, tier2, cap);
    swayTargets.push(t);
    group.add(t);
  };

  const addBush = (x: number, z: number, flowering: boolean): void => {
    const b = new THREE.Group();
    b.position.set(x, 0.45, z);
    const m1 = new THREE.Mesh(canopyGeo, leafLight);
    m1.scale.set(0.9, 0.58, 0.82);
    b.add(m1);
    if (flowering) {
      for (let i = 0; i < 3; i++) {
        const fl = new THREE.Mesh(canopyGeo, flowerMat);
        fl.scale.setScalar(0.18);
        fl.position.set((i - 1) * 0.42, 0.35, (i % 2) * 0.3);
        b.add(fl);
      }
    }
    group.add(b);
  };

  const addBench = (x: number, z: number, rotY: number): void => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    b.rotation.y = rotY;
    const seat = new THREE.Mesh(boxGeo, benchMat); seat.scale.set(1.8, 0.1, 0.52); seat.position.y = 0.48;
    const back = new THREE.Mesh(boxGeo, benchMat); back.scale.set(1.8, 0.42, 0.08); back.position.set(0, 0.78, -0.24);
    const legL = new THREE.Mesh(boxGeo, ironMat); legL.scale.set(0.08, 0.48, 0.48); legL.position.set(-0.72, 0.24, 0);
    const legR = new THREE.Mesh(boxGeo, ironMat); legR.scale.set(0.08, 0.48, 0.48); legR.position.set(0.72, 0.24, 0);
    b.add(seat, back, legL, legR);
    group.add(b);
  };

  if (mapId === 'frost_valley') {
    [[-31, -24, 1.1], [31, -24, 1.2], [32, 8, 1.0], [31, 26, 1.15], [-32, 24, 1.05], [-10, -32, 1.25], [12, -32, 1.1]].forEach(([x, z, s]) => addSnowPine(x, z, s));
    addBench(-24.2, -10.5, Math.PI * 0.5);
  } else if (mapId === 'agra_monument') {
    [[-2, -8, 5.2], [9, -8, 5.2], [-2, 18, 4.8], [9, 18, 4.8], [-28, -26, 5.8], [30, -26, 5.8]].forEach(([x, z, h]) => addCypressTree(x, z, h));
    [[29, -16], [29, 4], [29, 22], [-10, 26], [10, 28]].forEach(([x, z]) => addBush(x, z, true));
    addBench(-23, -10, Math.PI * 0.5);
    addBench(28, 16, -Math.PI * 0.5);
  } else {
    // Mumbai Rail District: coastal palms + leafy street trees + flowering bushes + platform benches
    [[30, -26, 7.6], [31, 0, 8.2], [30, 26, 7.2], [-31, -26, 7.8], [-31, 24, 7.4], [18, -22, 6.8], [-10, -20, 7.0]].forEach(([x, z, h]) => addPalmTree(x, z, h));
    [[-9, -31, 1.15], [12, -31, 1.1], [28, -14, 1.0], [28, 14, 1.0], [16, 4, 0.95]].forEach(([x, z, s]) => addBroadTree(x, z, s));
    [[-10, 26], [10, 28], [26, 20], [26, -22], [11.5, 6], [-2, 13.5]].forEach(([x, z]) => addBush(x, z, true));
    addBench(-22.8, -12, Math.PI * 0.5);
    addBench(-22.8, 12, Math.PI * 0.5);
  }

  return {
    group,
    swayTargets,
    dispose: () => { for (const d of disposables) d.dispose(); },
  };
}
