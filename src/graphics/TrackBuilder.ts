import {
  Color3,
  Color4,
  DirectionalLight,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  ParticleSystem,
  PBRMaterial,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3
} from '@babylonjs/core';
import { GraphicsProfile, TimeOfDay, TrackDefinition, WeatherType } from '../types';
import { SampledTrackNode } from '../data/tracks';

export interface BuiltTrackEnvironment {
  root: TransformNode;
  sunLight: DirectionalLight;
  hemiLight: HemisphericLight;
  shadowGenerator: ShadowGenerator | null;
  rainSystem: ParticleSystem | null;
  racingLineMesh: Mesh | null;
  dispose: () => void;
}

/**
 * Builds complete 3D drivable track geometry (asphalt ribbon, kerbs, barriers,
 * tunnels, bridges, grandstands, start gantry, terrain, scenery, skybox, lighting, and weather).
 */
export function buildTrackEnvironment(
  scene: Scene,
  track: TrackDefinition,
  nodes: SampledTrackNode[],
  weather: WeatherType,
  timeOfDay: TimeOfDay,
  graphicsProfile: GraphicsProfile,
  showRacingLine: boolean
): BuiltTrackEnvironment {
  const root = new TransformNode(`track_${track.id}`, scene);
  const isWet = weather === 'light_rain' || weather === 'heavy_rain';
  const isNight = timeOfDay === 'night';

  // 1. Lighting & Atmosphere for Time of Day + Weather
  const lightConfigs: Record<
    TimeOfDay,
    { sunDir: Vector3; sunCol: Color3; sunInt: number; hemiInt: number; clear: Color4; skyFile: string }
  > = {
    early_morning: {
      sunDir: new Vector3(-0.7, -0.35, 0.5),
      sunCol: new Color3(1.0, 0.72, 0.52),
      sunInt: 1.8,
      hemiInt: 0.75,
      clear: new Color4(0.55, 0.42, 0.44, 1),
      skyFile: 'sky_early_morning.jpg'
    },
    morning: {
      sunDir: new Vector3(-0.45, -0.78, 0.4),
      sunCol: new Color3(1.0, 0.96, 0.88),
      sunInt: 2.6,
      hemiInt: 0.95,
      clear: new Color4(0.52, 0.74, 0.94, 1),
      skyFile: 'sky_morning.jpg'
    },
    afternoon: {
      sunDir: new Vector3(0.35, -0.88, -0.3),
      sunCol: new Color3(1.0, 0.98, 0.94),
      sunInt: 2.9,
      hemiInt: 1.0,
      clear: new Color4(0.42, 0.68, 0.92, 1),
      skyFile: 'sky_afternoon.jpg'
    },
    sunset: {
      sunDir: new Vector3(0.82, -0.24, -0.45),
      sunCol: new Color3(1.0, 0.54, 0.28),
      sunInt: 2.2,
      hemiInt: 0.68,
      clear: new Color4(0.68, 0.36, 0.28, 1),
      skyFile: 'sky_sunset.jpg'
    },
    night: {
      sunDir: new Vector3(0.2, -0.8, 0.3),
      sunCol: new Color3(0.28, 0.38, 0.62),
      sunInt: 0.42,
      hemiInt: 0.26,
      clear: new Color4(0.03, 0.05, 0.09, 1),
      skyFile: 'sky_night.jpg'
    }
  };

  const lc = lightConfigs[timeOfDay];
  const weatherDim =
    weather === 'heavy_rain' ? 0.52 : weather === 'light_rain' ? 0.72 : weather === 'cloudy' ? 0.78 : weather === 'fog' ? 0.70 : 1.0;

  scene.clearColor = lc.clear;
  const hemiLight = new HemisphericLight('hemiLight', new Vector3(0, 1, 0), scene);
  hemiLight.intensity = lc.hemiInt * weatherDim;
  hemiLight.groundColor = new Color3(0.18, 0.20, 0.22);

  const sunLight = new DirectionalLight('sunLight', lc.sunDir.normalize(), scene);
  sunLight.position = new Vector3(0, 160, 0);
  sunLight.diffuse = lc.sunCol;
  sunLight.intensity = lc.sunInt * weatherDim;

  // Fog based on weather
  if (weather === 'fog') {
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.0095;
    scene.fogColor = isNight ? new Color3(0.06, 0.08, 0.12) : new Color3(0.72, 0.76, 0.80);
  } else if (weather === 'heavy_rain') {
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.0042;
    scene.fogColor = isNight ? new Color3(0.04, 0.06, 0.10) : new Color3(0.42, 0.46, 0.52);
  } else if (weather === 'light_rain' || weather === 'cloudy') {
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.0014;
    scene.fogColor = isNight ? new Color3(0.04, 0.06, 0.10) : new Color3(0.56, 0.62, 0.70);
  } else {
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.00045;
    scene.fogColor = new Color3(lc.clear.r, lc.clear.g, lc.clear.b);
  }

  // Sky dome using our generated equirectangular sky textures
  const skyDome = MeshBuilder.CreateSphere('skyDome', { diameter: 1800, segments: 16 }, scene);
  const skyMat = new StandardMaterial('skyMat', scene);
  skyMat.backFaceCulling = false;
  skyMat.disableLighting = true;
  skyMat.emissiveTexture = new Texture(`./assets/textures/${lc.skyFile}`, scene);
  skyDome.material = skyMat;
  skyDome.parent = root;

  // Shadows (disabled on LOW for smooth mobile FPS)
  let shadowGenerator: ShadowGenerator | null = null;
  if (graphicsProfile !== 'LOW') {
    shadowGenerator = new ShadowGenerator(graphicsProfile === 'HIGH' ? 1024 : 512, sunLight);
    shadowGenerator.useBlurExponentialShadowMap = graphicsProfile === 'HIGH';
  }

  // 2. Ground Plane & Coastal Ocean
  const ground = MeshBuilder.CreateGround('groundPlane', { width: 2200, height: 2200, subdivisions: 2 }, scene);
  ground.position.set(220, -1.2, 220);
  const groundMat = new PBRMaterial('groundMat', scene);
  groundMat.albedoColor = Color3.FromHexString(track.themeColors.ground);
  const grassTex = new Texture('./assets/textures/grass_albedo.jpg', scene);
  grassTex.uScale = 65;
  grassTex.vScale = 65;
  groundMat.albedoTexture = grassTex;
  groundMat.roughness = 0.92;
  groundMat.metallic = 0.0;
  ground.material = groundMat;
  ground.parent = root;

  if (track.themeColors.water) {
    const ocean = MeshBuilder.CreateGround('coastalOcean', { width: 2400, height: 2400 }, scene);
    ocean.position.set(950, -0.4, 240);
    const waterMat = new PBRMaterial('waterMat', scene);
    waterMat.albedoColor = Color3.FromHexString(track.themeColors.water);
    waterMat.metallic = 0.35;
    waterMat.roughness = 0.14;
    ocean.material = waterMat;
    ocean.parent = root;
  }

  // 3. Drivable Asphalt Road Ribbon Mesh
  const asphaltMat = new PBRMaterial('asphaltMat', scene);
  const aspAlbedo = new Texture('./assets/textures/asphalt_albedo.jpg', scene);
  aspAlbedo.uScale = 1;
  aspAlbedo.vScale = Math.max(40, Math.round(track.lengthMeters / 14));
  asphaltMat.albedoTexture = aspAlbedo;

  if (graphicsProfile !== 'LOW') {
    const aspNorm = new Texture('./assets/textures/asphalt_normal.jpg', scene);
    aspNorm.uScale = 1;
    aspNorm.vScale = aspAlbedo.vScale;
    asphaltMat.bumpTexture = aspNorm;
  }

  if (isWet) {
    asphaltMat.albedoColor = new Color3(0.55, 0.58, 0.64);
    asphaltMat.metallic = 0.42;
    asphaltMat.roughness = weather === 'heavy_rain' ? 0.12 : 0.24;
    asphaltMat.clearCoat.isEnabled = true;
    asphaltMat.clearCoat.intensity = weather === 'heavy_rain' ? 0.95 : 0.6;
    asphaltMat.clearCoat.roughness = 0.06;
  } else {
    asphaltMat.metallic = 0.04;
    asphaltMat.roughness = 0.82;
  }

  const leftEdge: Vector3[] = [];
  const rightEdge: Vector3[] = [];
  const kerbLeftIn: Vector3[] = [];
  const kerbLeftOut: Vector3[] = [];
  const kerbRightIn: Vector3[] = [];
  const kerbRightOut: Vector3[] = [];
  const wallLeftB: Vector3[] = [];
  const wallLeftT: Vector3[] = [];
  const wallRightB: Vector3[] = [];
  const wallRightT: Vector3[] = [];

  const sampleList = track.closedLoop ? [...nodes, nodes[0]] : nodes;
  for (const n of sampleList) {
    const hw = n.width * 0.5;
    const bankY = Math.sin(n.bankingRad) * hw;

    leftEdge.push(new Vector3(n.x - n.rx * hw, n.y - bankY + 0.04, n.z - n.rz * hw));
    rightEdge.push(new Vector3(n.x + n.rx * hw, n.y + bankY + 0.04, n.z + n.rz * hw));

    const kw = 1.25;
    kerbLeftIn.push(new Vector3(n.x - n.rx * hw, n.y - bankY + 0.06, n.z - n.rz * hw));
    kerbLeftOut.push(new Vector3(n.x - n.rx * (hw + kw), n.y - bankY + 0.05, n.z - n.rz * (hw + kw)));
    kerbRightIn.push(new Vector3(n.x + n.rx * hw, n.y + bankY + 0.06, n.z + n.rz * hw));
    kerbRightOut.push(new Vector3(n.x + n.rx * (hw + kw), n.y + bankY + 0.05, n.z + n.rz * (hw + kw)));

    const bw = hw + 4.2;
    wallLeftB.push(new Vector3(n.x - n.rx * bw, n.y - bankY - 0.1, n.z - n.rz * bw));
    wallLeftT.push(new Vector3(n.x - n.rx * bw, n.y - bankY + 1.15, n.z - n.rz * bw));
    wallRightB.push(new Vector3(n.x + n.rx * bw, n.y + bankY - 0.1, n.z + n.rz * bw));
    wallRightT.push(new Vector3(n.x + n.rx * bw, n.y + bankY + 1.15, n.z + n.rz * bw));
  }

  const roadMesh = MeshBuilder.CreateRibbon('roadRibbon', { pathArray: [leftEdge, rightEdge], sideOrientation: Mesh.DOUBLESIDE }, scene);
  roadMesh.material = asphaltMat;
  roadMesh.receiveShadows = graphicsProfile !== 'LOW';
  roadMesh.parent = root;

  // Kerbs
  const kerbMat = new PBRMaterial('kerbMat', scene);
  const kerbTex = new Texture('./assets/textures/kerb_albedo.jpg', scene);
  kerbTex.uScale = 1;
  kerbTex.vScale = Math.max(60, Math.round(track.lengthMeters / 6));
  kerbMat.albedoTexture = kerbTex;
  kerbMat.roughness = 0.72;
  kerbMat.metallic = 0.05;

  const kerbL = MeshBuilder.CreateRibbon('kerbL', { pathArray: [kerbLeftOut, kerbLeftIn], sideOrientation: Mesh.DOUBLESIDE }, scene);
  kerbL.material = kerbMat;
  kerbL.parent = root;
  const kerbR = MeshBuilder.CreateRibbon('kerbR', { pathArray: [kerbRightIn, kerbRightOut], sideOrientation: Mesh.DOUBLESIDE }, scene);
  kerbR.material = kerbMat;
  kerbR.parent = root;

  // Safety Barriers
  const barrierMat = new PBRMaterial('barrierMat', scene);
  barrierMat.albedoColor = Color3.FromHexString(track.themeColors.barrierPrimary);
  barrierMat.metallic = 0.3;
  barrierMat.roughness = 0.55;
  const bL = MeshBuilder.CreateRibbon('barrierL', { pathArray: [wallLeftB, wallLeftT], sideOrientation: Mesh.DOUBLESIDE }, scene);
  bL.material = barrierMat;
  bL.parent = root;
  const bR = MeshBuilder.CreateRibbon('barrierR', { pathArray: [wallRightB, wallRightT], sideOrientation: Mesh.DOUBLESIDE }, scene);
  bR.material = barrierMat;
  bR.parent = root;

  // 4. Optional Dynamic Racing Line Guide
  let racingLineMesh: Mesh | null = null;
  if (showRacingLine) {
    const rlA: Vector3[] = [];
    const rlB: Vector3[] = [];
    for (const n of sampleList) {
      rlA.push(new Vector3(n.x - n.rx * 0.25, n.y + 0.09, n.z - n.rz * 0.25));
      rlB.push(new Vector3(n.x + n.rx * 0.25, n.y + 0.09, n.z + n.rz * 0.25));
    }
    racingLineMesh = MeshBuilder.CreateRibbon('racingLine', { pathArray: [rlA, rlB], sideOrientation: Mesh.DOUBLESIDE }, scene);
    const rlMat = new StandardMaterial('rlMat', scene);
    rlMat.emissiveColor = new Color3(0.12, 0.85, 0.42);
    rlMat.disableLighting = true;
    rlMat.alpha = 0.55;
    racingLineMesh.material = rlMat;
    racingLineMesh.parent = root;
  }

  // 5. Start/Finish Gantry, Grandstands, Tunnels, Bridges & Environment Scenery
  const startNode = nodes[track.id === 'apex_drag_strip' ? 12 : 0];
  const gantry = new TransformNode('startGantry', scene);
  gantry.position.set(startNode.x, startNode.y, startNode.z);
  gantry.rotation.y = Math.atan2(startNode.tx, startNode.tz);
  gantry.parent = root;

  const gantryMat = new PBRMaterial('gantryMat', scene);
  gantryMat.albedoColor = new Color3(0.12, 0.14, 0.18);
  gantryMat.metallic = 0.7;
  gantryMat.roughness = 0.35;

  const spanW = startNode.width + 6;
  [-spanW * 0.5, spanW * 0.5].forEach((gx, idx) => {
    const pillar = MeshBuilder.CreateBox(`gPillar_${idx}`, { width: 1.0, height: 8.5, depth: 1.2 }, scene);
    pillar.position.set(gx, 4.25, 0);
    pillar.material = gantryMat;
    pillar.parent = gantry;
  });
  const crossBeam = MeshBuilder.CreateBox('gBeam', { width: spanW + 1.2, height: 1.5, depth: 1.6 }, scene);
  crossBeam.position.set(0, 7.8, 0);
  crossBeam.material = gantryMat;
  crossBeam.parent = gantry;

  // Illuminated APEX start lights
  const redLightMat = new StandardMaterial('startRedLight', scene);
  redLightMat.emissiveColor = new Color3(0.95, 0.14, 0.14);
  for (let l = -2; l <= 2; l++) {
    const lamp = MeshBuilder.CreateBox(`lamp_${l}`, { width: 0.75, height: 0.45, depth: 0.2 }, scene);
    lamp.position.set(l * 1.6, 7.2, -0.82);
    lamp.material = redLightMat;
    lamp.parent = gantry;
  }

  // Grandstands on Circuit & Proving Grounds & Drag Strip
  if (track.environmentType === 'circuit' || track.environmentType === 'testing' || track.environmentType === 'drag') {
    const standMat = new PBRMaterial('standMat', scene);
    standMat.albedoColor = new Color3(0.22, 0.25, 0.30);
    standMat.roughness = 0.65;
    for (let s = 0; s < 3; s++) {
      const idx = Math.min(nodes.length - 1, 6 + s * 14);
      const sn = nodes[idx];
      const stand = MeshBuilder.CreateBox(`grandstand_${s}`, { width: 12, height: 9, depth: 42 }, scene);
      stand.position.set(sn.x - sn.rx * (sn.width * 0.5 + 15), sn.y + 4.2, sn.z - sn.rz * (sn.width * 0.5 + 15));
      stand.rotation.y = Math.atan2(sn.tx, sn.tz);
      stand.material = standMat;
      stand.parent = root;
    }
  }

  // Tunnels, Bridges & Roadside Scenery (Trees / Rock Formations)
  const rockMat = new PBRMaterial('rockMat', scene);
  rockMat.albedoColor = Color3.FromHexString(track.themeColors.rock);
  rockMat.albedoTexture = new Texture('./assets/textures/rock_albedo.jpg', scene);
  rockMat.roughness = 0.88;

  const treeLeafMat = new PBRMaterial('treeLeafMat', scene);
  treeLeafMat.albedoColor = new Color3(0.12, 0.29, 0.14);
  treeLeafMat.roughness = 0.90;

  const tunnelMat = new PBRMaterial('tunnelMat', scene);
  tunnelMat.albedoColor = new Color3(0.16, 0.17, 0.19);
  tunnelMat.roughness = 0.85;

  const sceneryStep = graphicsProfile === 'LOW' ? 14 : graphicsProfile === 'BALANCED' ? 9 : 6;
  for (let i = 0; i < nodes.length; i += sceneryStep) {
    const n = nodes[i];
    const yaw = Math.atan2(n.tx, n.tz);

    if (n.feature === 'tunnel') {
      const arch = MeshBuilder.CreateBox(`tunnel_${i}`, { width: n.width + 6, height: 1.2, depth: 18 }, scene);
      arch.position.set(n.x, n.y + 6.8, n.z);
      arch.rotation.y = yaw;
      arch.material = tunnelMat;
      arch.parent = root;
    } else if (n.feature === 'bridge') {
      const pylon = MeshBuilder.CreateBox(`bridgePylon_${i}`, { width: 1.2, height: 18, depth: 1.2 }, scene);
      pylon.position.set(n.x + n.rx * (n.width * 0.5 + 2.5), n.y + 7, n.z + n.rz * (n.width * 0.5 + 2.5));
      pylon.material = gantryMat;
      pylon.parent = root;
    } else {
      // Roadside trees or mountain/coastal rocks
      const side = i % 2 === 0 ? 1 : -1;
      const distOut = n.width * 0.5 + 11 + (i % 5) * 4;
      if (track.environmentType === 'mountain' || (track.environmentType === 'coastal' && side < 0)) {
        const rock = MeshBuilder.CreateCylinder(
          `rock_${i}`,
          { diameterTop: 3, diameterBottom: 16 + (i % 8) * 2, height: 18 + (i % 6) * 5, tessellation: 6 },
          scene
        );
        rock.position.set(n.x + n.rx * side * (distOut + 8), n.y + 6, n.z + n.rz * side * (distOut + 8));
        rock.material = rockMat;
        rock.parent = root;
      } else {
        const tree = MeshBuilder.CreateCylinder(
          `tree_${i}`,
          { diameterTop: 0.4, diameterBottom: 5.5, height: 11 + (i % 4) * 2, tessellation: 6 },
          scene
        );
        tree.position.set(n.x + n.rx * side * distOut, n.y + 5.2, n.z + n.rz * side * distOut);
        tree.material = treeLeafMat;
        tree.parent = root;
      }
    }
  }

  // Quarter-mile 402.3m finish banner on Drag Strip
  if (track.id === 'apex_drag_strip') {
    const qmBanner = MeshBuilder.CreateBox('qmBanner', { width: 22, height: 1.4, depth: 0.8 }, scene);
    qmBanner.position.set(0, 6.2, 402.34);
    qmBanner.material = barrierMat;
    qmBanner.parent = root;
  }

  // 6. Rain Particle System (Light / Heavy Rain)
  let rainSystem: ParticleSystem | null = null;
  if (isWet) {
    const count = graphicsProfile === 'LOW' ? 280 : weather === 'heavy_rain' ? 1200 : 600;
    rainSystem = new ParticleSystem('rainParticles', count, scene);
    rainSystem.particleTexture = new Texture('./assets/textures/asphalt_wet_roughness.jpg', scene);
    rainSystem.emitter = new Vector3(0, 18, 0);
    rainSystem.minEmitBox = new Vector3(-28, 0, -28);
    rainSystem.maxEmitBox = new Vector3(28, 4, 28);
    rainSystem.color1 = new Color4(0.75, 0.84, 0.95, 0.42);
    rainSystem.color2 = new Color4(0.65, 0.75, 0.88, 0.28);
    rainSystem.minSize = 0.08;
    rainSystem.maxSize = 0.16;
    rainSystem.minLifeTime = 0.45;
    rainSystem.maxLifeTime = 0.85;
    rainSystem.emitRate = count;
    rainSystem.direction1 = new Vector3(-1, -24, -1);
    rainSystem.direction2 = new Vector3(1, -28, 1);
    rainSystem.start();
  }

  return {
    root,
    sunLight,
    hemiLight,
    shadowGenerator,
    rainSystem,
    racingLineMesh,
    dispose: () => {
      rainSystem?.dispose();
      shadowGenerator?.dispose();
      sunLight.dispose();
      hemiLight.dispose();
      root.dispose(false, true);
    }
  };
}
