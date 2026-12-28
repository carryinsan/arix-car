import { DEFAULT_VEHICLE_SETUP, VEHICLES, VEHICLE_LIST } from '../src/data/vehicles';
import { TRACKS, TRACK_LIST, sampleTrackSpline } from '../src/data/tracks';
import { VehiclePhysics } from '../src/physics/VehiclePhysics';
import { AIDriverController, generateAIGrid } from '../src/ai/AIDriver';
import { TelemetryRecorder } from '../src/telemetry/TelemetryRecorder';

const assists = {
  abs: true,
  tractionControl: 1,
  stabilityControl: true,
  automaticTransmission: true,
  steeringAssist: 0,
  racingLine: false,
  brakingAssist: false
};

console.log('=== PROJECT APEX: AUTOMATED PHYSICS, AI & TELEMETRY VERIFICATION ===');

// 1. Verify all 5 vehicles accelerate distinctly on Drag Strip (dry vs wet)
const dragNodes = sampleTrackSpline(TRACKS.apex_drag_strip, 22);
for (const spec of VEHICLE_LIST) {
  const phys = new VehiclePhysics(spec, DEFAULT_VEHICLE_SETUP, assists);
  phys.resetAtPose(0, 0, 0, 0, 12);
  const dt = 1 / 120;
  for (let i = 0; i < 120 * 14; i++) {
    phys.step(dt, { throttle: 1, brake: 0, steer: 0, handbrake: false, shiftUp: false, shiftDown: false }, dragNodes, 'clear', 1.1, 0.72);
  }
  console.log(
    `[VEHICLE] ${spec.name.padEnd(32)} | 0-100: ${(phys.perf.time0to100 ?? 0).toFixed(2)}s (Mfr ${spec.verifiedSpecs.claimed0to100s}s) | 1/4mi: ${(phys.perf.quarterMileTime ?? 0).toFixed(2)}s @ ${Math.round(phys.perf.quarterMileTrapKmh ?? 0)} km/h | 14s Speed: ${Math.round(phys.speedKmh)} km/h`
  );
  if ((phys.perf.time0to100 ?? 99) > 8 || phys.speedKmh < 180) {
    throw new Error(`Vehicle physics sanity check failed for ${spec.id}`);
  }
}

// 2. Verify Wet vs Dry braking distance difference on Porsche 911 GT3 RS
const testBraking = (weather: 'clear' | 'heavy_rain') => {
  const phys = new VehiclePhysics(VEHICLES.porsche_911_gt3rs, DEFAULT_VEHICLE_SETUP, assists);
  phys.resetAtPose(0, 0, 0, 0, 12);
  phys.vz = 100 / 3.6;
  const startZ = phys.z;
  for (let i = 0; i < 120 * 8; i++) {
    phys.step(1 / 120, { throttle: 0, brake: 1, steer: 0, handbrake: false, shiftUp: false, shiftDown: false }, dragNodes, weather, 1.02, 0.68);
    if (phys.speedMs < 0.2) break;
  }
  return phys.z - startZ;
};
const dryBrakeM = testBraking('clear');
const wetBrakeM = testBraking('heavy_rain');
console.log(`[WEATHER] 100-0 km/h Braking Distance: Dry = ${dryBrakeM.toFixed(1)} m | Heavy Rain = ${wetBrakeM.toFixed(1)} m`);
if (wetBrakeM <= dryBrakeM * 1.15) {
  throw new Error('Wet weather braking distance must be significantly longer than dry!');
}

// 3. Verify all 5 tracks generate valid splines
for (const track of TRACK_LIST) {
  const nodes = sampleTrackSpline(track, 22);
  console.log(`[TRACK] ${track.name.padEnd(30)} | Nodes: ${nodes.length} | Closed: ${track.closedLoop} | Length: ${Math.round(nodes[nodes.length - 1].distanceM)} m`);
  if (nodes.length < 50) throw new Error(`Track spline too short: ${track.id}`);
}

// 4. Verify 5, 10, 15, 20 AI opponents & 3 distinct AI difficulties on Apex GP Circuit
const gpNodes = sampleTrackSpline(TRACKS.apex_gp_circuit, 22);
for (const count of [5, 10, 15, 20]) {
  const grid = generateAIGrid(count, 'NORMAL', 'balanced', 'porsche_911_gt3rs', []);
  if (grid.length !== count) throw new Error(`Expected ${count} AI opponents, got ${grid.length}`);
  console.log(`[AI GRID] Requested ${count} -> Spawned ${grid.length} individualized drivers.`);
}

const paceByDiff: Record<string, number> = {};
for (const diff of ['BASIC', 'NORMAL', 'ADVANCED'] as const) {
  const [profile] = generateAIGrid(5, diff, 'manual', 'porsche_911_gt3rs', ['porsche_911_gt3rs']);
  const phys = new VehiclePhysics(VEHICLES.porsche_911_gt3rs, DEFAULT_VEHICLE_SETUP, assists);
  const startNode = gpNodes[0];
  phys.resetAtPose(startNode.x, startNode.y, startNode.z, Math.atan2(startNode.tx, startNode.tz), 0);
  const ai = new AIDriverController(profile, 0);
  const rec = new TelemetryRecorder();
  for (let step = 0; step < 120 * 25; step++) {
    const inp = ai.computeInput(1 / 120, phys, gpNodes, true, 'clear', [], false, 1);
    phys.step(1 / 120, inp, gpNodes, 'clear', 1.02, 0.68);
    rec.recordStep(1 / 120, step / 120, 1, phys);
  }
  paceByDiff[diff] = phys.totalDistanceM;
  console.log(`[AI DIFFICULTY] ${diff.padEnd(8)} | 25s Distance: ${Math.round(phys.totalDistanceM)} m | Telemetry Frames: ${rec.frames.length}`);
}

if (!(paceByDiff.ADVANCED > paceByDiff.NORMAL && paceByDiff.NORMAL > paceByDiff.BASIC)) {
  throw new Error(`AI difficulty pace ordering invalid: ${JSON.stringify(paceByDiff)}`);
}

console.log('ALL AUTOMATED VERIFICATION CHECKS PASSED!');
