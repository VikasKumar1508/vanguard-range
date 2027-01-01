import * as THREE from 'three';
import type { ArenaConfig, AtmosphereId, GraphicsPresetDef } from '../Scripts/Core/types';
import type { TextureBundle } from '../Scripts/Rendering/TextureFactory';

export interface ArenaBuildResult {
  group: THREE.Group;
  hemiLight: THREE.HemisphereLight;
  sunLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  trainGroup: THREE.Group;
  suvGroup: THREE.Group;
  heliGroup: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  heliStrobe: THREE.Mesh;
  applyAtmosphere: (atmo: AtmosphereId, scene: THREE.Scene, fogFar: number) => void;
  dispose: () => void;
}

function buildDetailedCar(
  unitBox: THREE.BoxGeometry,
  bodyColor: number,
  w: number,
  h: number,
  l: number,
  isDrivable: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.36, metalness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.18, metalness: 0.65 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
  const headlightMat = new THREE.MeshBasicMaterial({ color: isDrivable ? 0xfef9c3 : 0xd6d3d1 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });

  const chassis = new THREE.Mesh(unitBox, bodyMat);
  chassis.scale.set(w, h * 0.46, l);
  chassis.position.y = h * 0.38;
  g.add(chassis);

  const cabin = new THREE.Mesh(unitBox, bodyMat);
  cabin.scale.set(w * 0.9, h * 0.42, l * 0.54);
  cabin.position.set(0, h * 0.78, l * 0.04);
  g.add(cabin);

  const windshield = new THREE.Mesh(unitBox, glassMat);
  windshield.scale.set(w * 0.84, h * 0.32, l * 0.56);
  windshield.position.set(0, h * 0.76, l * 0.04);
  g.add(windshield);

  // Wheels
  const wx = w * 0.48;
  const wz = l * 0.32;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(unitBox, tireMat);
      wheel.scale.set(0.28, 0.56, 0.56);
      wheel.position.set(sx * wx, 0.28, sz * wz);
      g.add(wheel);
    }
  }

  // Headlights (-Z front) & Taillights (+Z rear)
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(unitBox, headlightMat);
    hl.scale.set(0.36, 0.16, 0.08);
    hl.position.set(sx * (w * 0.34), h * 0.44, -l * 0.51);
    g.add(hl);

    const tl = new THREE.Mesh(unitBox, tailMat);
    tl.scale.set(0.36, 0.16, 0.08);
    tl.position.set(sx * (w * 0.34), h * 0.44, l * 0.51);
    g.add(tl);
  }

  if (isDrivable) {
    const rack = new THREE.Mesh(unitBox, glassMat);
    rack.scale.set(w * 0.78, 0.08, l * 0.44);
    rack.position.set(0, h * 1.03, l * 0.05);
    g.add(rack);
  }

  return g;
}

export function buildArenaScene(
  arena: ArenaConfig,
  textures: TextureBundle,
  preset: GraphicsPresetDef,
  _atmosphere: AtmosphereId,
): ArenaBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  disposables.push(unitBox);

  // Lights
  const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x7c7468, 0.9);
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
  sunLight.position.set(28, 42, 22);
  sunLight.castShadow = preset.enableShadows;
  if (preset.enableShadows && preset.shadowMapSize > 0) {
    sunLight.shadow.mapSize.width = preset.shadowMapSize;
    sunLight.shadow.mapSize.height = preset.shadowMapSize;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 120;
    const d = 40;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
  }
  group.add(sunLight);

  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.48);
  fillLight.position.set(-22, 18, -28);
  group.add(fillLight);

  // Ground asphalt district
  const floorGeo = new THREE.PlaneGeometry(arena.halfWidthX * 2, arena.halfDepthZ * 2);
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.floor, roughness: 0.9, metalness: 0.05 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = preset.enableShadows;
  group.add(floor);
  disposables.push(floorGeo, floorMat);

  // Outer desert/city apron
  const apronGeo = new THREE.PlaneGeometry(320, 320);
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.96 });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.08;
  group.add(apron);
  disposables.push(apronGeo, apronMat);

  // Subtle painted road lane markings
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: 0.65 });
  disposables.push(stripeMat);
  for (let z = -30; z <= 30; z += 6) {
    const dash = new THREE.Mesh(unitBox, stripeMat);
    dash.scale.set(0.24, 0.02, 2.8);
    dash.position.set(14.5, 0.015, z);
    group.add(dash);
  }

  // Materials
  const materials: Record<string, THREE.MeshStandardMaterial> = {
    concrete: new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.82, metalness: 0.06 }),
    concrete_hazard: new THREE.MeshStandardMaterial({ map: textures.concreteHazard, roughness: 0.78, metalness: 0.08 }),
    steel: new THREE.MeshStandardMaterial({ map: textures.steel, roughness: 0.45, metalness: 0.52 }),
    crate: new THREE.MeshStandardMaterial({ map: textures.crate, roughness: 0.76, metalness: 0.08 }),
    wall: new THREE.MeshStandardMaterial({ map: textures.wall, roughness: 0.86, metalness: 0.04 }),
    container_red: new THREE.MeshStandardMaterial({ map: textures.containerRed, roughness: 0.62, metalness: 0.35 }),
    container_blue: new THREE.MeshStandardMaterial({ map: textures.containerBlue, roughness: 0.62, metalness: 0.35 }),
  };
  for (const m of Object.values(materials)) disposables.push(m);

  // Perimeter walls
  const hw = arena.halfWidthX;
  const hd = arena.halfDepthZ;
  const wt = arena.wallThickness;
  const wh = arena.wallHeight;
  [
    { x: 0, z: -hd - wt * 0.5, w: hw * 2 + wt * 2, d: wt },
    { x: 0, z: hd + wt * 0.5, w: hw * 2 + wt * 2, d: wt },
    { x: -hw - wt * 0.5, z: 0, w: wt, d: hd * 2 },
    { x: hw + wt * 0.5, z: 0, w: wt, d: hd * 2 },
  ].forEach((spec) => {
    const mesh = new THREE.Mesh(unitBox, materials.wall);
    mesh.scale.set(spec.w, wh, spec.d);
    mesh.position.set(spec.x, wh * 0.5, spec.z);
    mesh.receiveShadow = preset.enableShadows;
    mesh.castShadow = preset.enableShadows;
    group.add(mesh);
  });

  // Interior covers + detailed parked vehicles
  for (const c of arena.covers) {
    if (c.material === 'car_slate' || c.material === 'car_white') {
      const car = buildDetailedCar(unitBox, c.material === 'car_slate' ? 0x334155 : 0xd6d3d1, c.w, c.h, c.d, false);
      car.position.set(c.x, 0, c.z);
      group.add(car);
      continue;
    }
    const mat = materials[c.material] ?? materials.concrete;
    const mesh = new THREE.Mesh(unitBox, mat);
    mesh.scale.set(c.w, c.h, c.d);
    mesh.position.set(c.x, c.h * 0.5, c.z);
    mesh.castShadow = preset.enableShadows;
    mesh.receiveShadow = preset.enableShadows;
    group.add(mesh);
  }

  // ===== RAILWAY TRACK, SLEEPERS, HANDRAILS & STATION =====
  const rail = arena.railLine;
  const ballastGeo = new THREE.PlaneGeometry(5.2, arena.halfDepthZ * 2);
  const ballastMat = new THREE.MeshStandardMaterial({ map: textures.ballast, roughness: 0.96 });
  const ballast = new THREE.Mesh(ballastGeo, ballastMat);
  ballast.rotation.x = -Math.PI / 2;
  ballast.position.set(rail.centerX, 0.02, 0);
  group.add(ballast);
  disposables.push(ballastGeo, ballastMat);

  const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.92 });
  const railSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.8 });
  const handrailMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.4 });
  disposables.push(sleeperMat, railSteelMat, handrailMat);

  for (let z = -hd + 1; z < hd; z += 1.55) {
    const sleeper = new THREE.Mesh(unitBox, sleeperMat);
    sleeper.scale.set(2.8, 0.1, 0.24);
    sleeper.position.set(rail.centerX, 0.05, z);
    group.add(sleeper);
  }
  for (const offset of [-0.95, 0.95]) {
    const steelRail = new THREE.Mesh(unitBox, railSteelMat);
    steelRail.scale.set(0.14, 0.16, arena.halfDepthZ * 2);
    steelRail.position.set(rail.centerX + offset, 0.14, 0);
    group.add(steelRail);
  }

  // Safety tubular handrails along both raised station platforms
  for (const pz of [-16, 16]) {
    const topRail = new THREE.Mesh(unitBox, handrailMat);
    topRail.scale.set(0.09, 0.09, 13.6);
    topRail.position.set(-19.3, 1.85, pz);
    const midRail = new THREE.Mesh(unitBox, handrailMat);
    midRail.scale.set(0.07, 0.07, 13.6);
    midRail.position.set(-19.3, 1.4, pz);
    group.add(topRail, midRail);
    for (let z = pz - 6.5; z <= pz + 6.5; z += 3.25) {
      const post = new THREE.Mesh(unitBox, handrailMat);
      post.scale.set(0.09, 1.0, 0.09);
      post.position.set(-19.3, 1.4, z);
      group.add(post);
    }
    // Overhead station canopy
    const canopy = new THREE.Mesh(unitBox, materials.steel);
    canopy.scale.set(6.0, 0.22, 13.8);
    canopy.position.set(-22.2, 4.15, pz);
    group.add(canopy);
    for (const cz of [pz - 5.8, pz + 5.8]) {
      const col = new THREE.Mesh(unitBox, materials.steel);
      col.scale.set(0.28, 3.25, 0.28);
      col.position.set(-20.2, 2.52, cz);
      group.add(col);
    }
  }

  // Street lamps & warm beacon glow
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  disposables.push(poleMat, lampMat);
  for (const lz of [-20, 0, 20]) {
    for (const lx of [-11.5, 29.0]) {
      const pole = new THREE.Mesh(unitBox, poleMat);
      pole.scale.set(0.22, 6.2, 0.22);
      pole.position.set(lx, 3.1, lz);
      const bulb = new THREE.Mesh(unitBox, lampMat);
      bulb.scale.set(0.7, 0.22, 0.45);
      bulb.position.set(lx + (lx < 0 ? 0.5 : -0.5), 6.2, lz);
      group.add(pole, bulb);
    }
  }

  // Distant city skyline silhouettes for open-world scale
  const skyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  disposables.push(skyMat);
  const skyline = [
    { x: -38, z: -56, w: 14, h: 28, d: 12 },
    { x: -16, z: -60, w: 18, h: 38, d: 14 },
    { x: 10, z: -58, w: 16, h: 24, d: 12 },
    { x: 34, z: -54, w: 14, h: 34, d: 12 },
    { x: 58, z: -18, w: 14, h: 26, d: 16 },
    { x: 58, z: 16, w: 14, h: 22, d: 16 },
    { x: -58, z: -10, w: 14, h: 30, d: 18 },
  ];
  for (const b of skyline) {
    const mesh = new THREE.Mesh(unitBox, skyMat);
    mesh.scale.set(b.w, b.h, b.d);
    mesh.position.set(b.x, b.h * 0.5, b.z);
    group.add(mesh);
  }

  // ===== MOVING COMMUTER TRAIN =====
  const trainGroup = new THREE.Group();
  const trainBodyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4, metalness: 0.35 });
  const trainStripeMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const trainWinMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const trainDarkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
  disposables.push(trainBodyMat, trainStripeMat, trainWinMat, trainDarkMat);

  const carBody = new THREE.Mesh(unitBox, trainBodyMat);
  carBody.scale.set(rail.trainWidth, rail.trainHeight - 0.5, rail.trainLength);
  carBody.position.y = rail.trainHeight * 0.5 + 0.25;
  carBody.castShadow = preset.enableShadows;
  trainGroup.add(carBody);

  const stripe = new THREE.Mesh(unitBox, trainStripeMat);
  stripe.scale.set(rail.trainWidth + 0.06, 0.26, rail.trainLength + 0.04);
  stripe.position.y = 1.45;
  trainGroup.add(stripe);

  const bogie = new THREE.Mesh(unitBox, trainDarkMat);
  bogie.scale.set(rail.trainWidth * 0.8, 0.52, rail.trainLength * 0.92);
  bogie.position.y = 0.38;
  trainGroup.add(bogie);

  for (let wz = -5.0; wz <= 5.0; wz += 2.5) {
    const win = new THREE.Mesh(unitBox, trainWinMat);
    win.scale.set(rail.trainWidth + 0.08, 0.78, 1.4);
    win.position.set(0, 2.35, wz);
    trainGroup.add(win);
  }
  for (const ez of [-1, 1]) {
    const lamp = new THREE.Mesh(unitBox, trainWinMat);
    lamp.scale.set(1.2, 0.34, 0.14);
    lamp.position.set(0, 1.15, ez * (rail.trainLength * 0.5 + 0.05));
    trainGroup.add(lamp);
  }
  trainGroup.position.set(rail.centerX, 0, -24);
  group.add(trainGroup);

  // ===== DRIVABLE TACTICAL SUV =====
  const suvGroup = buildDetailedCar(
    unitBox,
    0x0f766e,
    arena.vehicle.width,
    arena.vehicle.height,
    arena.vehicle.length,
    true,
  );
  suvGroup.position.set(arena.vehicle.spawnX, 0, arena.vehicle.spawnZ);
  group.add(suvGroup);

  // ===== OVERHEAD PATROL HELICOPTER =====
  const heliGroup = new THREE.Group();
  const heliBodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.45 });
  const heliGlassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  disposables.push(heliBodyMat, heliGlassMat, strobeMat);

  const fuselage = new THREE.Mesh(unitBox, heliBodyMat);
  fuselage.scale.set(2.2, 1.8, 5.2);
  heliGroup.add(fuselage);

  const cockpit = new THREE.Mesh(unitBox, heliGlassMat);
  cockpit.scale.set(1.85, 0.9, 1.6);
  cockpit.position.set(0, 0.1, -2.1);
  heliGroup.add(cockpit);

  const tailBoom = new THREE.Mesh(unitBox, heliBodyMat);
  tailBoom.scale.set(0.6, 0.65, 5.4);
  tailBoom.position.set(0, 0.3, 4.8);
  heliGroup.add(tailBoom);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.25, 0);
  const blade1 = new THREE.Mesh(unitBox, trainDarkMat);
  blade1.scale.set(11.5, 0.08, 0.36);
  const blade2 = new THREE.Mesh(unitBox, trainDarkMat);
  blade2.scale.set(0.36, 0.08, 11.5);
  mainRotor.add(blade1, blade2);
  heliGroup.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.45, 0.6, 7.3);
  const tBlade = new THREE.Mesh(unitBox, trainDarkMat);
  tBlade.scale.set(0.08, 2.2, 0.24);
  tailRotor.add(tBlade);
  heliGroup.add(tailRotor);

  const heliStrobe = new THREE.Mesh(unitBox, strobeMat);
  heliStrobe.scale.set(0.42, 0.42, 0.42);
  heliStrobe.position.set(0, 1.1, 7.3);
  heliGroup.add(heliStrobe);

  // Faint spotlight beam downward
  const beamGeo = new THREE.ConeGeometry(4.5, 22, 12, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef9c3,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(0, -11.5, -2.5);
  heliGroup.add(beam);
  disposables.push(beamGeo, beamMat);

  group.add(heliGroup);

  const applyAtmosphere = (atmo: AtmosphereId, scene: THREE.Scene, fogFar: number): void => {
    if (atmo === 'dusk') {
      scene.background = new THREE.Color(0x1e2538);
      scene.fog = new THREE.Fog(0x283044, 22, Math.min(fogFar, 88));
      hemiLight.color.setHex(0x8fa6d4);
      hemiLight.groundColor.setHex(0x2d2622);
      hemiLight.intensity = 0.72;
      sunLight.color.setHex(0xfb923c);
      sunLight.intensity = 1.05;
      fillLight.color.setHex(0x38bdf8);
      fillLight.intensity = 0.55;
    } else {
      scene.background = new THREE.Color(0xc2d8ee);
      scene.fog = new THREE.Fog(0xd0e0ec, 32, fogFar);
      hemiLight.color.setHex(0xeef6ff);
      hemiLight.groundColor.setHex(0x8c8274);
      hemiLight.intensity = 0.94;
      sunLight.color.setHex(0xfff4e0);
      sunLight.intensity = 1.35;
      fillLight.color.setHex(0xcbd5e1);
      fillLight.intensity = 0.45;
    }
  };

  return {
    group,
    hemiLight,
    sunLight,
    fillLight,
    trainGroup,
    suvGroup,
    heliGroup,
    mainRotor,
    tailRotor,
    heliStrobe,
    applyAtmosphere,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
