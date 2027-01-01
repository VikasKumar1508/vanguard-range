import * as THREE from 'three';
import type { ArenaConfig, GraphicsPresetDef } from '../Scripts/Core/types';
import type { TextureBundle } from '../Scripts/Rendering/TextureFactory';

export interface ArenaBuildResult {
  group: THREE.Group;
  sunLight: THREE.DirectionalLight;
  dispose: () => void;
}

export function buildArenaScene(
  arena: ArenaConfig,
  textures: TextureBundle,
  preset: GraphicsPresetDef,
): ArenaBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Hemisphere lighting for crisp daylight readability (no crushed blacks)
  const hemi = new THREE.HemisphereLight(0xeef6ff, 0x9b8c74, 0.92);
  group.add(hemi);

  const sunLight = new THREE.DirectionalLight(0xfff4e0, 1.35);
  sunLight.position.set(22, 34, 18);
  sunLight.castShadow = preset.enableShadows;
  if (preset.enableShadows && preset.shadowMapSize > 0) {
    sunLight.shadow.mapSize.width = preset.shadowMapSize;
    sunLight.shadow.mapSize.height = preset.shadowMapSize;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 95;
    const d = 30;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
  }
  group.add(sunLight);

  // Subtle rim light from north to keep enemy silhouettes readable in shadow
  const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.42);
  fillLight.position.set(-18, 14, -22);
  group.add(fillLight);

  // Ground plane
  const floorGeo = new THREE.PlaneGeometry(arena.halfWidthX * 2, arena.halfDepthZ * 2);
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.floor,
    roughness: 0.88,
    metalness: 0.04,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = preset.enableShadows;
  group.add(floor);
  disposables.push(floorGeo, floorMat);

  // Outer desert apron for horizon continuity
  const apronGeo = new THREE.PlaneGeometry(240, 240);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0xc2b296,
    roughness: 0.96,
    metalness: 0.0,
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.06;
  group.add(apron);
  disposables.push(apronGeo, apronMat);

  // Materials map
  const materials: Record<string, THREE.MeshStandardMaterial> = {
    concrete: new THREE.MeshStandardMaterial({
      map: textures.concrete,
      roughness: 0.82,
      metalness: 0.06,
    }),
    concrete_hazard: new THREE.MeshStandardMaterial({
      map: textures.concreteHazard,
      roughness: 0.78,
      metalness: 0.08,
    }),
    steel: new THREE.MeshStandardMaterial({
      map: textures.steel,
      roughness: 0.48,
      metalness: 0.52,
    }),
    crate: new THREE.MeshStandardMaterial({
      map: textures.crate,
      roughness: 0.74,
      metalness: 0.1,
    }),
    wall: new THREE.MeshStandardMaterial({
      map: textures.wall,
      roughness: 0.84,
      metalness: 0.05,
    }),
  };
  for (const m of Object.values(materials)) disposables.push(m);

  // Perimeter walls
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  disposables.push(unitBox);

  const hw = arena.halfWidthX;
  const hd = arena.halfDepthZ;
  const wt = arena.wallThickness;
  const wh = arena.wallHeight;
  const wallSpecs = [
    { x: 0, z: -hd - wt * 0.5, w: hw * 2 + wt * 2, d: wt },
    { x: 0, z: hd + wt * 0.5, w: hw * 2 + wt * 2, d: wt },
    { x: -hw - wt * 0.5, z: 0, w: wt, d: hd * 2 },
    { x: hw + wt * 0.5, z: 0, w: wt, d: hd * 2 },
  ];
  for (const spec of wallSpecs) {
    const mesh = new THREE.Mesh(unitBox, materials.wall);
    mesh.scale.set(spec.w, wh, spec.d);
    mesh.position.set(spec.x, wh * 0.5, spec.z);
    mesh.receiveShadow = preset.enableShadows;
    mesh.castShadow = preset.enableShadows;
    group.add(mesh);
  }

  // Interior covers from data config
  for (const c of arena.covers) {
    const mat = materials[c.material] ?? materials.concrete;
    const mesh = new THREE.Mesh(unitBox, mat);
    mesh.scale.set(c.w, c.h, c.d);
    mesh.position.set(c.x, c.h * 0.5, c.z);
    mesh.castShadow = preset.enableShadows;
    mesh.receiveShadow = preset.enableShadows;
    group.add(mesh);
  }

  // Architectural orientation landmarks (North radar tower & distant hills for sightlines)
  const landmarkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  disposables.push(landmarkMat, beaconMat);

  const tower = new THREE.Mesh(unitBox, landmarkMat);
  tower.scale.set(3.6, 15, 3.6);
  tower.position.set(-18, 7.5, -hd - 7);
  group.add(tower);

  const beacon = new THREE.Mesh(unitBox, beaconMat);
  beacon.scale.set(1.2, 1.2, 1.2);
  beacon.position.set(-18, 15.8, -hd - 7);
  group.add(beacon);

  const gantry = new THREE.Mesh(unitBox, landmarkMat);
  gantry.scale.set(16, 1.4, 1.4);
  gantry.position.set(0, 8.6, -hd - 2.5);
  group.add(gantry);

  const gantryLegL = new THREE.Mesh(unitBox, landmarkMat);
  gantryLegL.scale.set(1.2, 8.6, 1.2);
  gantryLegL.position.set(-7.2, 4.3, -hd - 2.5);
  group.add(gantryLegL);

  const gantryLegR = new THREE.Mesh(unitBox, landmarkMat);
  gantryLegR.scale.set(1.2, 8.6, 1.2);
  gantryLegR.position.set(7.2, 4.3, -hd - 2.5);
  group.add(gantryLegR);

  // Subtle painted North lane stripe on ground pointing player forward
  const laneGeo = new THREE.PlaneGeometry(0.42, 22);
  const laneMat = new THREE.MeshBasicMaterial({ color: 0xd97706, transparent: true, opacity: 0.48 });
  const lane = new THREE.Mesh(laneGeo, laneMat);
  lane.rotation.x = -Math.PI / 2;
  lane.position.set(0, 0.015, 5);
  group.add(lane);
  disposables.push(laneGeo, laneMat);

  return {
    group,
    sunLight,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
