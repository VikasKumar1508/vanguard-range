import * as THREE from 'three';
import { buildMapFloraAndProps } from '../Prefabs/EnvironmentProps';
import type { ArenaConfig, AtmosphereId, GraphicsPresetDef, MapId } from '../Scripts/Core/types';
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
  snowPoints: THREE.Points | null;
  floraSwayTargets: THREE.Object3D[];
  applyAtmosphere: (atmo: AtmosphereId, mapId: MapId, scene: THREE.Scene, fogFar: number) => void;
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
  const hlMat = new THREE.MeshBasicMaterial({ color: isDrivable ? 0xfef9c3 : 0xd6d3d1 });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });

  const chassis = new THREE.Mesh(unitBox, bodyMat); chassis.scale.set(w, h * 0.46, l); chassis.position.y = h * 0.38;
  const cabin = new THREE.Mesh(unitBox, bodyMat); cabin.scale.set(w * 0.9, h * 0.42, l * 0.54); cabin.position.set(0, h * 0.78, l * 0.04);
  const ws = new THREE.Mesh(unitBox, glassMat); ws.scale.set(w * 0.84, h * 0.32, l * 0.56); ws.position.set(0, h * 0.76, l * 0.04);
  g.add(chassis, cabin, ws);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(unitBox, tireMat);
      wheel.scale.set(0.28, 0.56, 0.56);
      wheel.position.set(sx * w * 0.48, 0.28, sz * l * 0.32);
      g.add(wheel);
    }
    const hl = new THREE.Mesh(unitBox, hlMat); hl.scale.set(0.36, 0.16, 0.08); hl.position.set(sx * w * 0.34, h * 0.44, -l * 0.51);
    const tl = new THREE.Mesh(unitBox, tlMat); tl.scale.set(0.36, 0.16, 0.08); tl.position.set(sx * w * 0.34, h * 0.44, l * 0.51);
    g.add(hl, tl);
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
  mapId: MapId = 'mumbai_rail',
): ArenaBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  disposables.push(unitBox);

  const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x7c7468, 0.9);
  const sunLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
  sunLight.position.set(28, 42, 22);
  sunLight.castShadow = preset.enableShadows;
  if (preset.enableShadows && preset.shadowMapSize > 0) {
    sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 120;
    const d = 40;
    sunLight.shadow.camera.left = -d; sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d; sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
  }
  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.48);
  fillLight.position.set(-22, 18, -28);
  group.add(hemiLight, sunLight, fillLight);

  // Ground biome tint
  const floorGeo = new THREE.PlaneGeometry(arena.halfWidthX * 2, arena.halfDepthZ * 2);
  const floorColor = mapId === 'frost_valley' ? 0xdde7f0 : mapId === 'agra_monument' ? 0xd8b88a : 0xffffff;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.floor, color: floorColor, roughness: 0.9, metalness: 0.05 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = preset.enableShadows;
  group.add(floor);
  disposables.push(floorGeo, floorMat);

  const apronGeo = new THREE.PlaneGeometry(340, 340);
  const apronMat = new THREE.MeshStandardMaterial({
    color: mapId === 'frost_valley' ? 0x94a3b8 : mapId === 'agra_monument' ? 0xb48a5b : 0x3b3f45,
    roughness: 0.96,
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.08;
  group.add(apron);
  disposables.push(apronGeo, apronMat);

  // Painted road lane dashes batched with InstancedMesh!
  const dashMat = new THREE.MeshBasicMaterial({ color: mapId === 'frost_valley' ? 0x7dd3fc : 0xeab308, transparent: true, opacity: 0.65 });
  const dashPositions: number[] = [];
  for (let z = -30; z <= 30; z += 6) dashPositions.push(z);
  const dashInst = new THREE.InstancedMesh(unitBox, dashMat, dashPositions.length);
  const dummy = new THREE.Object3D();
  dashPositions.forEach((z, idx) => {
    dummy.position.set(14.5, 0.015, z);
    dummy.scale.set(0.24, 0.02, 2.8);
    dummy.updateMatrix();
    dashInst.setMatrixAt(idx, dummy.matrix);
  });
  group.add(dashInst);
  disposables.push(dashMat);

  // Materials
  const wallTint = mapId === 'agra_monument' ? 0xe7cbb0 : mapId === 'frost_valley' ? 0xcbd5e1 : 0xffffff;
  const materials: Record<string, THREE.MeshStandardMaterial> = {
    concrete: new THREE.MeshStandardMaterial({ map: textures.concrete, color: wallTint, roughness: 0.82, metalness: 0.06 }),
    concrete_hazard: new THREE.MeshStandardMaterial({ map: textures.concreteHazard, roughness: 0.78, metalness: 0.08 }),
    steel: new THREE.MeshStandardMaterial({ map: textures.steel, roughness: 0.45, metalness: 0.52 }),
    crate: new THREE.MeshStandardMaterial({ map: textures.crate, roughness: 0.76, metalness: 0.08 }),
    wall: new THREE.MeshStandardMaterial({ map: textures.wall, color: wallTint, roughness: 0.86, metalness: 0.04 }),
    container_red: new THREE.MeshStandardMaterial({ map: textures.containerRed, roughness: 0.62, metalness: 0.35 }),
    container_blue: new THREE.MeshStandardMaterial({ map: textures.containerBlue, roughness: 0.62, metalness: 0.35 }),
  };
  for (const m of Object.values(materials)) disposables.push(m);

  // Perimeter walls
  const hw = arena.halfWidthX, hd = arena.halfDepthZ, wt = arena.wallThickness, wh = arena.wallHeight;
  [
    { x: 0, z: -hd - wt * 0.5, w: hw * 2 + wt * 2, d: wt },
    { x: 0, z: hd + wt * 0.5, w: hw * 2 + wt * 2, d: wt },
    { x: -hw - wt * 0.5, z: 0, w: wt, d: hd * 2 },
    { x: hw + wt * 0.5, z: 0, w: wt, d: hd * 2 },
  ].forEach((s) => {
    const m = new THREE.Mesh(unitBox, materials.wall);
    m.scale.set(s.w, wh, s.d);
    m.position.set(s.x, wh * 0.5, s.z);
    m.receiveShadow = preset.enableShadows;
    m.castShadow = preset.enableShadows;
    group.add(m);
  });

  // Interior covers & detailed parked cars
  for (const c of arena.covers) {
    if (c.material === 'car_slate' || c.material === 'car_white') {
      const carColor = mapId === 'mumbai_rail' && c.material === 'car_white' ? 0xfacc15 : c.material === 'car_slate' ? 0x334155 : 0xd6d3d1;
      const car = buildDetailedCar(unitBox, carColor, c.w, c.h, c.d, false);
      car.position.set(c.x, 0, c.z);
      group.add(car);
      continue;
    }
    const mesh = new THREE.Mesh(unitBox, materials[c.material] ?? materials.concrete);
    mesh.scale.set(c.w, c.h, c.d);
    mesh.position.set(c.x, c.h * 0.5, c.z);
    mesh.castShadow = preset.enableShadows;
    mesh.receiveShadow = preset.enableShadows;
    group.add(mesh);
  }

  // ===== RAILWAY TRACK (Batched Sleepers via InstancedMesh = 1 Draw Call!) =====
  const rail = arena.railLine;
  const ballastGeo = new THREE.PlaneGeometry(5.2, arena.halfDepthZ * 2);
  const ballastMat = new THREE.MeshStandardMaterial({ map: textures.ballast, roughness: 0.96 });
  const ballast = new THREE.Mesh(ballastGeo, ballastMat);
  ballast.rotation.x = -Math.PI / 2;
  ballast.position.set(rail.centerX, 0.02, 0);
  group.add(ballast);
  disposables.push(ballastGeo, ballastMat);

  const sleeperMat = new THREE.MeshStandardMaterial({ color: mapId === 'frost_valley' ? 0x475569 : 0x3f2e21, roughness: 0.92 });
  const sleeperZs: number[] = [];
  for (let z = -hd + 1; z < hd; z += 1.55) sleeperZs.push(z);
  const sleeperInst = new THREE.InstancedMesh(unitBox, sleeperMat, sleeperZs.length);
  sleeperZs.forEach((z, idx) => {
    dummy.position.set(rail.centerX, 0.05, z);
    dummy.scale.set(2.8, 0.1, 0.24);
    dummy.updateMatrix();
    sleeperInst.setMatrixAt(idx, dummy.matrix);
  });
  group.add(sleeperInst);
  disposables.push(sleeperMat);

  const railSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.8 });
  const handrailMat = new THREE.MeshStandardMaterial({ color: mapId === 'agra_monument' ? 0xfbbf24 : mapId === 'frost_valley' ? 0x38bdf8 : 0xf59e0b, roughness: 0.42, metalness: 0.4 });
  disposables.push(railSteelMat, handrailMat);
  for (const offset of [-0.95, 0.95]) {
    const steelRail = new THREE.Mesh(unitBox, railSteelMat);
    steelRail.scale.set(0.14, 0.16, arena.halfDepthZ * 2);
    steelRail.position.set(rail.centerX + offset, 0.14, 0);
    group.add(steelRail);
  }

  for (const pz of [-16, 16]) {
    const topRail = new THREE.Mesh(unitBox, handrailMat); topRail.scale.set(0.09, 0.09, 13.6); topRail.position.set(-19.3, 1.85, pz);
    const midRail = new THREE.Mesh(unitBox, handrailMat); midRail.scale.set(0.07, 0.07, 13.6); midRail.position.set(-19.3, 1.4, pz);
    const canopy = new THREE.Mesh(unitBox, materials.steel); canopy.scale.set(6.0, 0.22, 13.8); canopy.position.set(-22.2, 4.15, pz);
    group.add(topRail, midRail, canopy);
    for (let z = pz - 6.5; z <= pz + 6.5; z += 3.25) {
      const post = new THREE.Mesh(unitBox, handrailMat);
      post.scale.set(0.09, 1.0, 0.09);
      post.position.set(-19.3, 1.4, z);
      group.add(post);
    }
  }

  // ===== UNIQUE CITY LANDMARKS (Distinct silhouettes per map!) =====
  let snowPoints: THREE.Points | null = null;
  if (mapId === 'agra_monument') {
    // Inspired monumental sandstone dome + reflecting pool + twin minarets
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.42, metalness: 0.08 });
    const poolMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.55 });
    const domeGeo = new THREE.SphereGeometry(10, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const dome = new THREE.Mesh(domeGeo, marbleMat);
    dome.position.set(0, 14, -56);
    const plinth = new THREE.Mesh(unitBox, marbleMat);
    plinth.scale.set(28, 14, 14);
    plinth.position.set(0, 7, -56);
    const minGeo = new THREE.CylinderGeometry(1.1, 1.6, 26, 12);
    const mL = new THREE.Mesh(minGeo, marbleMat); mL.position.set(-22, 13, -52);
    const mR = new THREE.Mesh(minGeo, marbleMat); mR.position.set(22, 13, -52);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 22), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(3.5, 0.03, 5);
    group.add(dome, plinth, mL, mR, pool);
    disposables.push(marbleMat, poolMat, domeGeo, minGeo);
  } else if (mapId === 'frost_valley') {
    // Alpine snow peaks + pine silhouettes + falling snow particles
    const peakMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.85 });
    const peakGeo = new THREE.ConeGeometry(16, 36, 6);
    [[-34, -56], [-10, -62], [18, -58], [44, -50], [-56, -24]].forEach(([px, pz], i) => {
      const pk = new THREE.Mesh(peakGeo, peakMat);
      pk.position.set(px, 16 + (i % 2) * 5, pz);
      group.add(pk);
    });
    const snowGeo = new THREE.BufferGeometry();
    const count = 260;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 70;
      pos[i * 3 + 1] = Math.random() * 24;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const snowMat = new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.32, transparent: true, opacity: 0.8 });
    snowPoints = new THREE.Points(snowGeo, snowMat);
    group.add(snowPoints);
    disposables.push(peakMat, peakGeo, snowGeo, snowMat);
  } else {
    // Mumbai coastal skyline silhouettes + iconic sea-link tower feel
    const skyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
    [
      { x: -38, z: -56, w: 14, h: 28, d: 12 },
      { x: -16, z: -60, w: 18, h: 42, d: 14 },
      { x: 10, z: -58, w: 16, h: 26, d: 12 },
      { x: 34, z: -54, w: 14, h: 36, d: 12 },
      { x: 58, z: -18, w: 14, h: 26, d: 16 },
      { x: -58, z: -10, w: 14, h: 30, d: 18 },
    ].forEach((b) => {
      const m = new THREE.Mesh(unitBox, skyMat);
      m.scale.set(b.w, b.h, b.d);
      m.position.set(b.x, b.h * 0.5, b.z);
      group.add(m);
    });
    disposables.push(skyMat);
  }

  // ===== MOVING COMMUTER TRAIN =====
  const trainGroup = new THREE.Group();
  const trainBodyMat = new THREE.MeshStandardMaterial({ color: mapId === 'mumbai_rail' ? 0x6d28d9 : 0x1e3a8a, roughness: 0.4, metalness: 0.35 });
  const trainStripeMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const trainWinMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const trainDarkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
  disposables.push(trainBodyMat, trainStripeMat, trainWinMat, trainDarkMat);
  const carBody = new THREE.Mesh(unitBox, trainBodyMat);
  carBody.scale.set(rail.trainWidth, rail.trainHeight - 0.5, rail.trainLength);
  carBody.position.y = rail.trainHeight * 0.5 + 0.25;
  const tStripe = new THREE.Mesh(unitBox, trainStripeMat);
  tStripe.scale.set(rail.trainWidth + 0.06, 0.26, rail.trainLength + 0.04);
  tStripe.position.y = 1.45;
  trainGroup.add(carBody, tStripe);
  for (let wz = -5.0; wz <= 5.0; wz += 2.5) {
    const win = new THREE.Mesh(unitBox, trainWinMat);
    win.scale.set(rail.trainWidth + 0.08, 0.78, 1.4);
    win.position.set(0, 2.35, wz);
    trainGroup.add(win);
  }
  trainGroup.position.set(rail.centerX, 0, -24);
  group.add(trainGroup);

  // ===== DRIVABLE TACTICAL SUV =====
  const suvGroup = buildDetailedCar(unitBox, 0x0f766e, arena.vehicle.width, arena.vehicle.height, arena.vehicle.length, true);
  suvGroup.position.set(arena.vehicle.spawnX, 0, arena.vehicle.spawnZ);
  group.add(suvGroup);

  // ===== OVERHEAD PATROL HELICOPTER =====
  const heliGroup = new THREE.Group();
  const heliBodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.45 });
  const heliGlassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const fuselage = new THREE.Mesh(unitBox, heliBodyMat); fuselage.scale.set(2.2, 1.8, 5.2);
  const cockpit = new THREE.Mesh(unitBox, heliGlassMat); cockpit.scale.set(1.85, 0.9, 1.6); cockpit.position.set(0, 0.1, -2.1);
  const tailBoom = new THREE.Mesh(unitBox, heliBodyMat); tailBoom.scale.set(0.6, 0.65, 5.4); tailBoom.position.set(0, 0.3, 4.8);
  const mainRotor = new THREE.Group(); mainRotor.position.set(0, 1.25, 0);
  const b1 = new THREE.Mesh(unitBox, trainDarkMat); b1.scale.set(11.5, 0.08, 0.36);
  const b2 = new THREE.Mesh(unitBox, trainDarkMat); b2.scale.set(0.36, 0.08, 11.5);
  mainRotor.add(b1, b2);
  const tailRotor = new THREE.Group(); tailRotor.position.set(0.45, 0.6, 7.3);
  const tb = new THREE.Mesh(unitBox, trainDarkMat); tb.scale.set(0.08, 2.2, 0.24); tailRotor.add(tb);
  const heliStrobe = new THREE.Mesh(unitBox, strobeMat); heliStrobe.scale.set(0.42, 0.42, 0.42); heliStrobe.position.set(0, 1.1, 7.3);
  const beamGeo = new THREE.ConeGeometry(4.5, 22, 12, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false });
  const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(0, -11.5, -2.5);
  heliGroup.add(fuselage, cockpit, tailBoom, mainRotor, tailRotor, heliStrobe, beam);
  group.add(heliGroup);
  disposables.push(heliBodyMat, heliGlassMat, strobeMat, beamGeo, beamMat);

  const applyAtmosphere = (atmo: AtmosphereId, mId: MapId, scene: THREE.Scene, fogFar: number): void => {
    if (mId === 'frost_valley') {
      scene.background = new THREE.Color(atmo === 'dusk' ? 0x1e2e45 : 0xcde2f5);
      scene.fog = new THREE.Fog(atmo === 'dusk' ? 0x263850 : 0xdbeafe, 20, Math.min(fogFar, 92));
      hemiLight.color.setHex(0xe0f2fe); hemiLight.intensity = atmo === 'dusk' ? 0.8 : 1.05;
      sunLight.color.setHex(0xf0f9ff); sunLight.intensity = 1.25;
      return;
    }
    if (mId === 'agra_monument') {
      scene.background = new THREE.Color(atmo === 'dusk' ? 0x452c28 : 0xf4dec1);
      scene.fog = new THREE.Fog(atmo === 'dusk' ? 0x563932 : 0xf5e2c6, 26, fogFar);
      hemiLight.color.setHex(0xffedd5); hemiLight.intensity = atmo === 'dusk' ? 0.78 : 0.96;
      sunLight.color.setHex(0xfbbf24); sunLight.intensity = 1.38;
      return;
    }
    if (atmo === 'dusk') {
      scene.background = new THREE.Color(0x1e2538);
      scene.fog = new THREE.Fog(0x283044, 22, Math.min(fogFar, 92));
      hemiLight.color.setHex(0x8fa6d4); hemiLight.groundColor.setHex(0x2d2622); hemiLight.intensity = 0.75;
      sunLight.color.setHex(0xfb923c); sunLight.intensity = 1.05;
      fillLight.color.setHex(0x38bdf8); fillLight.intensity = 0.55;
    } else {
      scene.background = new THREE.Color(0xc2d8ee);
      scene.fog = new THREE.Fog(0xd0e0ec, 32, fogFar);
      hemiLight.color.setHex(0xeef6ff); hemiLight.groundColor.setHex(0x8c8274); hemiLight.intensity = 0.94;
      sunLight.color.setHex(0xfff4e0); sunLight.intensity = 1.35;
      fillLight.color.setHex(0xcbd5e1); fillLight.intensity = 0.45;
    }
  };

  const flora = buildMapFloraAndProps(mapId);
  group.add(flora.group);
  disposables.push({ dispose: flora.dispose });

  return {
    group, hemiLight, sunLight, fillLight, trainGroup, suvGroup, heliGroup, mainRotor, tailRotor, heliStrobe, snowPoints,
    floraSwayTargets: flora.swayTargets,
    applyAtmosphere,
    dispose: () => { for (const d of disposables) d.dispose(); },
  };
}
