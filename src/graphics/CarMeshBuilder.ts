import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  SpotLight,
  Texture,
  TransformNode,
  Vector3
} from '@babylonjs/core';
import { PaintOption, VehicleSpec, WheelStyleId } from '../types';
import { VehiclePhysics } from '../physics/VehiclePhysics';

export interface CarVisualRig {
  root: TransformNode;
  bodyNode: TransformNode;
  wheelPivots: [TransformNode, TransformNode, TransformNode, TransformNode];
  wheelMeshes: [TransformNode, TransformNode, TransformNode, TransformNode];
  steeringWheelMesh: Mesh | null;
  brakeLightMat: PBRMaterial;
  paintMat: PBRMaterial;
  headlightLeft: SpotLight | null;
  headlightRight: SpotLight | null;
  dashTex: DynamicTexture | null;
  activeWingMesh: Mesh | null;
  dispose: () => void;
}

/**
 * Builds a detailed PBR 3D production car (exterior + cockpit interior) tailored to
 * each vehicle's exact proportions and styling cues.
 */
export function buildCarVisualRig(
  scene: Scene,
  spec: VehicleSpec,
  paint: PaintOption,
  wheelStyle: WheelStyleId,
  isPlayer: boolean,
  enableHeadlights: boolean,
  lowDetailAI = false
): CarVisualRig {
  const root = new TransformNode(`car_root_${spec.id}_${Math.random().toString(36).slice(2, 6)}`, scene);
  const bodyNode = new TransformNode('body_node', scene);
  bodyNode.parent = root;

  const L = spec.verifiedSpecs.lengthMm / 1000;
  const W = spec.verifiedSpecs.widthMm / 1000;
  const H = spec.verifiedSpecs.heightMm / 1000;
  const WB = spec.verifiedSpecs.wheelbaseMm / 1000;

  // Materials
  const paintMat = new PBRMaterial('paintMat', scene);
  paintMat.albedoColor = Color3.FromHexString(paint.hex);
  paintMat.metallic = paint.metallic;
  paintMat.roughness = paint.roughness;
  paintMat.clearCoat.isEnabled = true;
  paintMat.clearCoat.intensity = paint.clearCoat;
  paintMat.clearCoat.roughness = 0.08;

  const carbonMat = new PBRMaterial('carbonMat', scene);
  carbonMat.albedoColor = new Color3(0.14, 0.15, 0.17);
  carbonMat.metallic = 0.35;
  carbonMat.roughness = 0.32;
  carbonMat.clearCoat.isEnabled = true;
  carbonMat.clearCoat.intensity = 0.7;
  if (!lowDetailAI) {
    const cfTex = new Texture('./assets/textures/carbon_albedo.jpg', scene);
    cfTex.uScale = 4;
    cfTex.vScale = 4;
    carbonMat.albedoTexture = cfTex;
  }

  const glassMat = new PBRMaterial('glassMat', scene);
  glassMat.albedoColor = new Color3(0.05, 0.08, 0.12);
  glassMat.metallic = 0.1;
  glassMat.roughness = 0.06;
  glassMat.alpha = isPlayer ? 0.36 : 0.72;

  const darkTrimMat = new PBRMaterial('darkTrim', scene);
  darkTrimMat.albedoColor = new Color3(0.06, 0.06, 0.07);
  darkTrimMat.metallic = 0.25;
  darkTrimMat.roughness = 0.55;

  const chromeMat = new PBRMaterial('chromeMat', scene);
  chromeMat.albedoColor = new Color3(0.88, 0.90, 0.93);
  chromeMat.metallic = 0.96;
  chromeMat.roughness = 0.14;

  const headlightMat = new PBRMaterial('headlightMat', scene);
  headlightMat.albedoColor = new Color3(0.95, 0.98, 1.0);
  headlightMat.emissiveColor = new Color3(0.9, 0.95, 1.0);
  headlightMat.roughness = 0.1;

  const brakeLightMat = new PBRMaterial('brakeLightMat', scene);
  brakeLightMat.albedoColor = new Color3(0.65, 0.04, 0.04);
  brakeLightMat.emissiveColor = new Color3(0.55, 0.02, 0.02);
  brakeLightMat.roughness = 0.15;

  const tyreMat = new PBRMaterial('tyreMat', scene);
  tyreMat.albedoColor = new Color3(0.08, 0.08, 0.09);
  tyreMat.metallic = 0.02;
  tyreMat.roughness = 0.85;

  const caliperMat = new PBRMaterial('caliperMat', scene);
  caliperMat.albedoColor = Color3.FromHexString(spec.caliperColorHex);
  caliperMat.metallic = 0.65;
  caliperMat.roughness = 0.28;

  const discMat = new PBRMaterial('discMat', scene);
  discMat.albedoColor = new Color3(0.65, 0.67, 0.70);
  discMat.metallic = 0.88;
  discMat.roughness = 0.32;
  if (!lowDetailAI) {
    discMat.albedoTexture = new Texture('./assets/textures/brake_disc.jpg', scene);
  }

  // --- Sculpted Vehicle Body Silhouette (tailored per bodyStyle) ---
  const chassisBottomY = 0.24;
  const lowerH = H * (spec.bodyStyle === 'sedan' ? 0.38 : 0.36);

  // Main lower fuselage
  const lowerBody = MeshBuilder.CreateBox('lowerBody', { width: W * 0.96, height: lowerH, depth: L * 0.96 }, scene);
  lowerBody.position.set(0, chassisBottomY + lowerH * 0.5, 0);
  lowerBody.material = paintMat;
  lowerBody.parent = bodyNode;

  // Sculpted front nose / bonnet taper
  const noseLen = spec.bodyStyle === 'gt_coupe_front' ? L * 0.34 : spec.bodyStyle === 'sedan' ? L * 0.28 : L * 0.25;
  const nose = MeshBuilder.CreateBox('nose', { width: W * 0.91, height: lowerH * 0.72, depth: noseLen }, scene);
  nose.position.set(0, chassisBottomY + lowerH * 0.42, L * 0.5 - noseLen * 0.46);
  nose.rotation.x = 0.12;
  nose.material = paintMat;
  nose.parent = bodyNode;

  // Front carbon splitter & side skirts
  const splitter = MeshBuilder.CreateBox('splitter', { width: W * 0.98, height: 0.06, depth: 0.48 }, scene);
  splitter.position.set(0, chassisBottomY - 0.02, L * 0.47);
  splitter.material = carbonMat;
  splitter.parent = bodyNode;

  const skirtL = MeshBuilder.CreateBox('skirtL', { width: 0.12, height: 0.09, depth: WB * 0.88 }, scene);
  skirtL.position.set(-W * 0.48, chassisBottomY + 0.02, 0);
  skirtL.material = carbonMat;
  skirtL.parent = bodyNode;
  const skirtR = skirtL.clone('skirtR');
  skirtR.position.x = W * 0.48;

  // Rear diffuser & quad/dual exhausts
  const diffuser = MeshBuilder.CreateBox('diffuser', { width: W * 0.86, height: 0.18, depth: 0.36 }, scene);
  diffuser.position.set(0, chassisBottomY + 0.06, -L * 0.46);
  diffuser.material = carbonMat;
  diffuser.parent = bodyNode;

  if (!lowDetailAI) {
    const exhaustXs =
      spec.id === 'porsche_911_gt3rs' ? [-0.14, 0.14] : [-W * 0.30, -W * 0.22, W * 0.22, W * 0.30];
    exhaustXs.forEach((ex, idx) => {
      const pipe = MeshBuilder.CreateCylinder(`exhaust_${idx}`, { diameter: 0.09, height: 0.24, tessellation: 12 }, scene);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, chassisBottomY + 0.08, -L * 0.49);
      pipe.material = chromeMat;
      pipe.parent = bodyNode;
    });
  }

  // Greenhouse / Cabin roof
  const cabinZ =
    spec.bodyStyle === 'gt_coupe_front'
      ? -L * 0.10
      : spec.bodyStyle === 'hypercar'
      ? 0.05
      : spec.bodyStyle === 'sedan'
      ? -L * 0.03
      : -L * 0.04;
  const cabinLen = spec.bodyStyle === 'sedan' ? L * 0.50 : L * 0.42;
  const cabinH = H - (chassisBottomY + lowerH);
  const cabinW = W * (spec.bodyStyle === 'sedan' ? 0.82 : 0.78);

  // Roof cap
  const roof = MeshBuilder.CreateBox('roof', { width: cabinW * 0.92, height: 0.07, depth: cabinLen * 0.68 }, scene);
  roof.position.set(0, H - 0.04, cabinZ);
  roof.material = spec.id === 'porsche_911_gt3rs' || spec.id === 'amg_gt_r' ? carbonMat : paintMat;
  roof.parent = bodyNode;

  // Windshield (sloped)
  const wind = MeshBuilder.CreateBox('windshield', { width: cabinW * 0.94, height: cabinH * 1.15, depth: 0.05 }, scene);
  wind.position.set(0, chassisBottomY + lowerH + cabinH * 0.46, cabinZ + cabinLen * 0.44);
  wind.rotation.x = -0.92;
  wind.material = glassMat;
  wind.parent = bodyNode;

  // Rear glass
  const rearGlass = MeshBuilder.CreateBox('rearGlass', { width: cabinW * 0.90, height: cabinH * 1.12, depth: 0.05 }, scene);
  rearGlass.position.set(0, chassisBottomY + lowerH + cabinH * 0.44, cabinZ - cabinLen * 0.46);
  rearGlass.rotation.x = 1.02;
  rearGlass.material = glassMat;
  rearGlass.parent = bodyNode;

  // Side windows & A/C pillars
  const sideWinL = MeshBuilder.CreateBox('sideWinL', { width: 0.04, height: cabinH * 0.86, depth: cabinLen * 0.72 }, scene);
  sideWinL.position.set(-cabinW * 0.48, chassisBottomY + lowerH + cabinH * 0.45, cabinZ);
  sideWinL.rotation.z = -0.22;
  sideWinL.material = glassMat;
  sideWinL.parent = bodyNode;
  const sideWinR = sideWinL.clone('sideWinR');
  sideWinR.position.x = cabinW * 0.48;
  sideWinR.rotation.z = 0.22;

  // Distinct car-specific aerodynamic & styling signatures
  let activeWingMesh: Mesh | null = null;
  if (spec.id === 'porsche_911_gt3rs') {
    // Iconic 992 GT3 RS swan-neck high rear wing
    const wingBlade = MeshBuilder.CreateBox('gt3Wing', { width: W * 0.94, height: 0.06, depth: 0.34 }, scene);
    wingBlade.position.set(0, H + 0.06, -L * 0.44);
    wingBlade.rotation.x = 0.08;
    wingBlade.material = carbonMat;
    wingBlade.parent = bodyNode;
    activeWingMesh = wingBlade;

    [-0.36, 0.36].forEach((px, idx) => {
      const pylon = MeshBuilder.CreateBox(`pylon_${idx}`, { width: 0.05, height: 0.44, depth: 0.16 }, scene);
      pylon.position.set(px, H - 0.16, -L * 0.40);
      pylon.material = carbonMat;
      pylon.parent = bodyNode;
    });
    [-W * 0.47, W * 0.47].forEach((ex, idx) => {
      const endplate = MeshBuilder.CreateBox(`endplate_${idx}`, { width: 0.03, height: 0.24, depth: 0.42 }, scene);
      endplate.position.set(ex, H + 0.04, -L * 0.44);
      endplate.material = paintMat;
      endplate.parent = bodyNode;
    });
  } else if (spec.id === 'bugatti_chiron') {
    // Signature Bugatti C-line silver trim & active rear airbrake wing
    const wingBlade = MeshBuilder.CreateBox('chironWing', { width: W * 0.78, height: 0.05, depth: 0.30 }, scene);
    wingBlade.position.set(0, chassisBottomY + lowerH + 0.14, -L * 0.44);
    wingBlade.material = carbonMat;
    wingBlade.parent = bodyNode;
    activeWingMesh = wingBlade;

    const horseshoe = MeshBuilder.CreateTorus('horseshoe', { diameter: 0.50, thickness: 0.06, tessellation: 16 }, scene);
    horseshoe.position.set(0, chassisBottomY + 0.22, L * 0.49);
    horseshoe.material = chromeMat;
    horseshoe.parent = bodyNode;
  } else if (spec.id === 'amg_gt_r') {
    // Fixed GT R rear wing + Panamericana vertical grille bars
    const wingBlade = MeshBuilder.CreateBox('gtrWing', { width: W * 0.86, height: 0.05, depth: 0.26 }, scene);
    wingBlade.position.set(0, chassisBottomY + lowerH + 0.32, -L * 0.45);
    wingBlade.material = carbonMat;
    wingBlade.parent = bodyNode;
    activeWingMesh = wingBlade;
  }

  // Front grille, headlights, taillights, side mirrors
  const grille = MeshBuilder.CreateBox('grille', { width: W * 0.56, height: 0.24, depth: 0.08 }, scene);
  grille.position.set(0, chassisBottomY + 0.22, L * 0.485);
  grille.material = darkTrimMat;
  grille.parent = bodyNode;

  [-W * 0.35, W * 0.35].forEach((hx, idx) => {
    const hl = MeshBuilder.CreateBox(`hl_${idx}`, { width: 0.34, height: 0.11, depth: 0.10 }, scene);
    hl.position.set(hx, chassisBottomY + lowerH * 0.68, L * 0.48);
    hl.material = headlightMat;
    hl.parent = bodyNode;

    const tl = MeshBuilder.CreateBox(`tl_${idx}`, { width: 0.44, height: 0.09, depth: 0.08 }, scene);
    tl.position.set(hx * 0.92, chassisBottomY + lowerH * 0.72, -L * 0.485);
    tl.material = brakeLightMat;
    tl.parent = bodyNode;

    if (!lowDetailAI) {
      const mirror = MeshBuilder.CreateBox(`mirror_${idx}`, { width: 0.18, height: 0.10, depth: 0.16 }, scene);
      mirror.position.set(Math.sign(hx) * (W * 0.52), chassisBottomY + lowerH + 0.08, cabinZ + cabinLen * 0.28);
      mirror.material = paintMat;
      mirror.parent = bodyNode;
    }
  });

  // Full-width LED rear lightbar for 992 GT3 RS & Chiron
  if (spec.id === 'porsche_911_gt3rs' || spec.id === 'bugatti_chiron') {
    const bar = MeshBuilder.CreateBox('lightbar', { width: W * 0.86, height: 0.05, depth: 0.06 }, scene);
    bar.position.set(0, chassisBottomY + lowerH * 0.74, -L * 0.488);
    bar.material = brakeLightMat;
    bar.parent = bodyNode;
  }

  // --- Detailed Cockpit Interior (Player & Garage Inspection) ---
  let steeringWheelMesh: Mesh | null = null;
  let dashTex: DynamicTexture | null = null;
  if (isPlayer) {
    const dashMat = new PBRMaterial('dashMat', scene);
    dashMat.albedoColor = new Color3(0.08, 0.08, 0.09);
    dashMat.roughness = 0.72;
    dashMat.metallic = 0.08;

    const dash = MeshBuilder.CreateBox('dashboard', { width: cabinW * 0.90, height: 0.26, depth: 0.52 }, scene);
    dash.position.set(0, chassisBottomY + lowerH - 0.02, cabinZ + cabinLen * 0.25);
    dash.material = dashMat;
    dash.parent = bodyNode;

    const consoleBox = MeshBuilder.CreateBox('centerConsole', { width: 0.26, height: 0.28, depth: 1.1 }, scene);
    consoleBox.position.set(0, chassisBottomY + 0.22, cabinZ - 0.08);
    consoleBox.material = carbonMat;
    consoleBox.parent = bodyNode;

    // Sport bucket seats
    [-0.36, 0.36].forEach((sx, idx) => {
      const seatBack = MeshBuilder.CreateBox(`seat_${idx}`, { width: 0.44, height: 0.68, depth: 0.14 }, scene);
      seatBack.position.set(sx, chassisBottomY + 0.46, cabinZ - 0.34);
      seatBack.rotation.x = -0.18;
      seatBack.material = dashMat;
      seatBack.parent = bodyNode;
    });

    // Live Digital Instrument Cluster Screen
    dashTex = new DynamicTexture('dashClusterTex', { width: 512, height: 192 }, scene, false);
    const clusterMat = new PBRMaterial('clusterMat', scene);
    clusterMat.albedoTexture = dashTex;
    clusterMat.emissiveTexture = dashTex;
    clusterMat.emissiveColor = new Color3(1, 1, 1);
    clusterMat.roughness = 0.2;
    const cluster = MeshBuilder.CreatePlane('instrumentCluster', { width: 0.42, height: 0.15 }, scene);
    cluster.position.set(-0.36, chassisBottomY + lowerH + 0.08, cabinZ + cabinLen * 0.12);
    cluster.rotation.y = Math.PI;
    cluster.material = clusterMat;
    cluster.parent = bodyNode;

    // Steering wheel with top-center motorsport stripe
    const sw = MeshBuilder.CreateTorus('steeringWheel', { diameter: 0.34, thickness: 0.038, tessellation: 20 }, scene);
    sw.position.set(-0.36, chassisBottomY + lowerH + 0.04, cabinZ + cabinLen * 0.03);
    sw.rotation.x = -0.22;
    sw.material = darkTrimMat;
    sw.parent = bodyNode;

    const topMarker = MeshBuilder.CreateBox('swMarker', { width: 0.03, height: 0.05, depth: 0.045 }, scene);
    topMarker.position.set(0, 0.17, 0);
    const markerMat = new PBRMaterial('markerMat', scene);
    markerMat.albedoColor = Color3.FromHexString(spec.accentColorHex);
    markerMat.emissiveColor = Color3.FromHexString(spec.accentColorHex).scale(0.4);
    topMarker.material = markerMat;
    topMarker.parent = sw;

    const spoke = MeshBuilder.CreateBox('swSpoke', { width: 0.30, height: 0.04, depth: 0.025 }, scene);
    spoke.material = carbonMat;
    spoke.parent = sw;
    steeringWheelMesh = sw;
  }

  // --- Four Independent Wheels, Tyres, Brake Discs & Calipers ---
  const lf = WB * (1 - spec.simParams.weightDistributionFront);
  const lr = WB * spec.simParams.weightDistributionFront;
  const twF = spec.simParams.trackWidthFrontM * 0.5;
  const twR = spec.simParams.trackWidthRearM * 0.5;
  const rF = spec.simParams.wheelRadiusFrontM;
  const rR = spec.simParams.wheelRadiusRearM;

  const wheelCoords: Array<[number, number, number, number]> = [
    [-twF, rF, lf, rF],
    [twF, rF, lf, rF],
    [-twR, rR, -lr, rR],
    [twR, rR, -lr, rR]
  ];

  const rimColor =
    wheelStyle === 'aero_blade'
      ? new Color3(0.14, 0.15, 0.18)
      : wheelStyle === 'forged_mesh'
      ? new Color3(0.76, 0.72, 0.62)
      : new Color3(0.82, 0.85, 0.88);
  const rimMat = new PBRMaterial('rimMat', scene);
  rimMat.albedoColor = rimColor;
  rimMat.metallic = 0.90;
  rimMat.roughness = 0.22;

  const wheelPivots: TransformNode[] = [];
  const wheelMeshes: TransformNode[] = [];

  wheelCoords.forEach(([wx, wy, wz, rad], i) => {
    const pivot = new TransformNode(`wheel_pivot_${i}`, scene);
    pivot.position.set(wx, wy, wz);
    pivot.parent = root;

    const spinNode = new TransformNode(`wheel_spin_${i}`, scene);
    spinNode.parent = pivot;

    const tyreW = i < 2 ? 0.28 : 0.33;
    const tyre = MeshBuilder.CreateCylinder(
      `tyre_${i}`,
      { diameter: rad * 2, height: tyreW, tessellation: lowDetailAI ? 12 : 20 },
      scene
    );
    tyre.rotation.z = Math.PI / 2;
    tyre.material = tyreMat;
    tyre.parent = spinNode;

    const rim = MeshBuilder.CreateCylinder(
      `rim_${i}`,
      { diameter: rad * 1.46, height: tyreW + 0.015, tessellation: lowDetailAI ? 10 : 18 },
      scene
    );
    rim.rotation.z = Math.PI / 2;
    rim.material = rimMat;
    rim.parent = spinNode;

    if (!lowDetailAI) {
      // Brake disc & caliper (attached to pivot so caliper stays upright while disc spins)
      const disc = MeshBuilder.CreateCylinder(
        `disc_${i}`,
        { diameter: rad * 1.15, height: 0.04, tessellation: 16 },
        scene
      );
      disc.rotation.z = Math.PI / 2;
      disc.position.x = wx < 0 ? 0.06 : -0.06;
      disc.material = discMat;
      disc.parent = spinNode;

      const caliper = MeshBuilder.CreateBox(`caliper_${i}`, { width: 0.08, height: 0.18, depth: 0.14 }, scene);
      caliper.position.set(wx < 0 ? 0.05 : -0.05, 0.04, i < 2 ? -0.15 : 0.15);
      caliper.material = caliperMat;
      caliper.parent = pivot;
    }

    wheelPivots.push(pivot);
    wheelMeshes.push(spinNode);
  });

  // Real Headlight SpotLights (enabled for night / fog / tunnel illumination on player car)
  let headlightLeft: SpotLight | null = null;
  let headlightRight: SpotLight | null = null;
  if (isPlayer && enableHeadlights) {
    headlightLeft = new SpotLight(
      'hlSpotL',
      new Vector3(-W * 0.35, 0.72, L * 0.48),
      new Vector3(0, -0.10, 1),
      Math.PI / 3.2,
      8,
      scene
    );
    headlightLeft.diffuse = new Color3(0.95, 0.98, 1.0);
    headlightLeft.intensity = 18;
    headlightLeft.range = 130;
    headlightLeft.parent = bodyNode;

    headlightRight = new SpotLight(
      'hlSpotR',
      new Vector3(W * 0.35, 0.72, L * 0.48),
      new Vector3(0, -0.10, 1),
      Math.PI / 3.2,
      8,
      scene
    );
    headlightRight.diffuse = new Color3(0.95, 0.98, 1.0);
    headlightRight.intensity = 18;
    headlightRight.range = 130;
    headlightRight.parent = bodyNode;
  }

  return {
    root,
    bodyNode,
    wheelPivots: wheelPivots as [TransformNode, TransformNode, TransformNode, TransformNode],
    wheelMeshes: wheelMeshes as [TransformNode, TransformNode, TransformNode, TransformNode],
    steeringWheelMesh,
    brakeLightMat,
    paintMat,
    headlightLeft,
    headlightRight,
    dashTex,
    activeWingMesh,
    dispose: () => {
      root.dispose(false, true);
    }
  };
}

/**
 * Syncs a CarVisualRig's transforms, wheel rotation, suspension pitch/roll,
 * brake lights, active aero wing, steering wheel, and cockpit instrument cluster to live VehiclePhysics.
 */
export function syncCarVisualToPhysics(rig: CarVisualRig, phys: VehiclePhysics, dt: number, isPlayer: boolean): void {
  rig.root.position.set(phys.x, phys.y, phys.z);
  rig.root.rotation.set(0, phys.yaw, 0);

  // Body pitch & roll from suspension weight transfer
  rig.bodyNode.rotation.set(phys.pitch, 0, -phys.roll);

  // Wheel steering & rolling rotation
  for (let i = 0; i < 4; i++) {
    if (i < 2) {
      rig.wheelPivots[i].rotation.y = phys.steerAngleRad;
    }
    rig.wheelMeshes[i].rotation.x += phys.wheels[i].angularVelocity * dt;
  }

  // Dynamic brake lights
  const brakeEmissive = phys.brake > 0.08 ? 2.4 : 0.45;
  rig.brakeLightMat.emissiveColor.set(brakeEmissive, 0.02, 0.02);

  // Active aero wing / airbrake tilt under heavy braking
  if (rig.activeWingMesh && phys.spec.id === 'bugatti_chiron') {
    const targetTilt = phys.brake > 0.5 && phys.speedKmh > 110 ? 0.55 : phys.speedKmh > 180 ? 0.14 : 0.02;
    rig.activeWingMesh.rotation.x += (targetTilt - rig.activeWingMesh.rotation.x) * Math.min(1, dt * 8);
  }

  // Player cockpit steering wheel + live digital instrument cluster
  if (isPlayer) {
    if (rig.steeringWheelMesh) {
      rig.steeringWheelMesh.rotation.z = -phys.steerInputSmoothed * 1.45;
    }
    if (rig.dashTex) {
      const ctx = rig.dashTex.getContext();
      ctx.fillStyle = '#070a0f';
      ctx.fillRect(0, 0, 512, 192);
      // RPM bar
      const rpmFrac = Math.min(1, phys.rpm / phys.spec.verifiedSpecs.maxRpm);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(24, 20, 464, 26);
      ctx.fillStyle = rpmFrac > 0.88 ? '#ef4444' : rpmFrac > 0.72 ? '#f59e0b' : '#38bdf8';
      ctx.fillRect(24, 20, 464 * rpmFrac, 26);
      // Speed & Gear
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 72px monospace';
      ctx.fillText(Math.round(phys.speedKmh).toString().padStart(3, '0'), 32, 132);
      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = '#9ca3af';
      ctx.fillText('KM/H', 180, 132);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 76px monospace';
      ctx.fillText(phys.gear === 0 ? 'R' : String(phys.gear), 395, 136);
      ctx.font = '18px monospace';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`${Math.round(phys.rpm)} RPM`, 32, 174);
      rig.dashTex.update();
    }
  }
}
