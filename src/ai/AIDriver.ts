import { AIDifficulty, AIDriverProfile, OpponentSelectionMode, VehicleId, WeatherType } from '../types';
import { VEHICLES, VEHICLE_LIST } from '../data/vehicles';
import { SampledTrackNode } from '../data/tracks';
import { ControlInput, VehiclePhysics } from '../physics/VehiclePhysics';

const DRIVER_NAMES = [
  'L. Moretti', 'K. Lindqvist', 'T. Takahashi', 'M. Weber', 'A. Moreau',
  'S. Al-Mansoor', 'R. Verma', 'J. Gallagher', 'D. Kowalski', 'F. Rossi',
  'E. Lindholm', 'H. Sato', 'C. Vance', 'N. Petrov', 'O. Bennett',
  'G. Costa', 'P. Schneider', 'B. Laurent', 'V. Morales', 'Y. Nakamura'
];

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates 5 to 20 individualized AI driver profiles respecting difficulty & car selection rules.
 */
export function generateAIGrid(
  count: number,
  difficulty: AIDifficulty,
  selectionMode: OpponentSelectionMode,
  playerVehicleId: VehicleId,
  manualVehicles: VehicleId[]
): AIDriverProfile[] {
  const clamped = Math.max(5, Math.min(20, count));
  const rand = seededRand(clamped * 97 + difficulty.length * 31);
  const profiles: AIDriverProfile[] = [];

  for (let i = 0; i < clamped; i++) {
    let vehicleId: VehicleId;
    if (selectionMode === 'manual' && manualVehicles.length > 0) {
      vehicleId = manualVehicles[i % manualVehicles.length];
    } else if (selectionMode === 'balanced') {
      // Match performance class around player's vehicle
      if (playerVehicleId === 'bugatti_chiron') {
        const pool: VehicleId[] = ['bugatti_chiron', 'porsche_911_gt3rs', 'amg_gt_63s', 'bmw_m5_g90'];
        vehicleId = pool[i % pool.length];
      } else {
        const pool: VehicleId[] = ['bmw_m5_g90', 'porsche_911_gt3rs', 'amg_gt_r', 'amg_gt_63s'];
        vehicleId = pool[i % pool.length];
      }
    } else {
      vehicleId = VEHICLE_LIST[Math.floor(rand() * VEHICLE_LIST.length)].id;
    }

    const spec = VEHICLES[vehicleId];
    const paint = spec.paints[i % spec.paints.length];

    const diffBase = difficulty === 'ADVANCED' ? 0.82 : difficulty === 'NORMAL' ? 0.62 : 0.40;
    const mistakeBase = difficulty === 'ADVANCED' ? 0.04 : difficulty === 'NORMAL' ? 0.14 : 0.30;

    profiles.push({
      id: `ai_${i + 1}`,
      name: DRIVER_NAMES[i % DRIVER_NAMES.length],
      vehicleId,
      paintHex: paint.hex,
      aggressiveness: Math.min(1, Math.max(0.15, diffBase - 0.12 + rand() * 0.28)),
      defensiveTendency: Math.min(1, Math.max(0.15, diffBase - 0.15 + rand() * 0.30)),
      overtakingAbility: Math.min(1, Math.max(0.20, diffBase - 0.10 + rand() * 0.25)),
      brakingStyle: Math.min(1, Math.max(0.20, diffBase - 0.08 + rand() * 0.22)),
      riskTolerance: Math.min(1, Math.max(0.15, diffBase - 0.15 + rand() * 0.32)),
      wetWeatherAbility: Math.min(1, Math.max(0.25, diffBase - 0.10 + rand() * 0.25)),
      consistency: Math.min(1, Math.max(0.35, diffBase + rand() * 0.16)),
      mistakeProbability: Math.min(0.45, Math.max(0.02, mistakeBase + (rand() - 0.5) * 0.08)),
      difficulty
    });
  }
  return profiles;
}

export interface NearbyCarInfo {
  x: number;
  z: number;
  vx: number;
  vz: number;
  nodeIdx: number;
  lateralOffset: number;
}

/**
 * Physics-respecting AI Driver Controller.
 * Outputs standard throttle/brake/steer commands fed into the exact same VehiclePhysics engine.
 * Zero hidden speed boosts or rubber-banding.
 */
export class AIDriverController {
  public profile: AIDriverProfile;
  private preferredLaneOffset = 0;
  private overtakeLaneOffset = 0;
  private mistakeTimer = 0;
  private mistakeSteerBias = 0;
  private mistakeBrakeEarly = 0;
  private stuckTimer = 0;
  private recoveryTimer = 0;
  private updateCounter = 0;
  private cachedInput: ControlInput = {
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
    shiftUp: false,
    shiftDown: false
  };

  constructor(profile: AIDriverProfile, initialLaneOffset: number) {
    this.profile = profile;
    this.preferredLaneOffset = initialLaneOffset;
  }

  public computeInput(
    dt: number,
    phys: VehiclePhysics,
    nodes: SampledTrackNode[],
    closedLoop: boolean,
    weather: WeatherType,
    nearbyCars: NearbyCarInfo[],
    isDragRace: boolean,
    frameBudgetSkip = 1
  ): ControlInput {
    this.updateCounter++;
    if (frameBudgetSkip > 1 && this.updateCounter % frameBudgetSkip !== 0) {
      return this.cachedInput;
    }

    // Drag race: straight-line launch with realistic wheelspin modulation
    if (isDragRace) {
      const targetLane = this.preferredLaneOffset;
      const latErr = targetLane - phys.lateralOffsetM;
      const node = nodes[phys.closestNodeIdx];
      const trackYaw = Math.atan2(node.tx, node.tz);
      let yawErr = trackYaw - phys.yaw;
      while (yawErr > Math.PI) yawErr -= Math.PI * 2;
      while (yawErr < -Math.PI) yawErr += Math.PI * 2;
      const steer = Math.max(-0.5, Math.min(0.5, yawErr * 1.4 + latErr * 0.08));
      const reactionCap = this.profile.difficulty === 'ADVANCED' ? 1.0 : this.profile.difficulty === 'NORMAL' ? 0.94 : 0.85;
      const throttle = phys.speedKmh < 12 ? reactionCap : 1.0;
      this.cachedInput = { throttle, brake: 0, steer, handbrake: false, shiftUp: false, shiftDown: false };
      return this.cachedInput;
    }

    // Stuck / off-track recovery
    if (phys.speedMs < 1.2) {
      this.stuckTimer += dt * frameBudgetSkip;
      if (this.stuckTimer > 2.2) {
        this.recoveryTimer = 1.1;
        this.stuckTimer = 0;
      }
    } else {
      this.stuckTimer = Math.max(0, this.stuckTimer - dt);
    }

    if (this.recoveryTimer > 0) {
      this.recoveryTimer -= dt * frameBudgetSkip;
      const steerAway = phys.lateralOffsetM > 0 ? -0.7 : 0.7;
      this.cachedInput = { throttle: 0, brake: 0.75, steer: steerAway, handbrake: false, shiftUp: false, shiftDown: false };
      return this.cachedInput;
    }

    // Controlled human-like mistake injection (more frequent on BASIC, rare on ADVANCED)
    if (this.mistakeTimer > 0) {
      this.mistakeTimer -= dt * frameBudgetSkip;
    } else if (Math.random() < this.profile.mistakeProbability * dt * 0.25) {
      this.mistakeTimer = 0.7 + Math.random() * 0.9;
      this.mistakeSteerBias = (Math.random() - 0.5) * (this.profile.difficulty === 'BASIC' ? 0.22 : 0.08);
      this.mistakeBrakeEarly = this.profile.difficulty === 'BASIC' ? 0.18 : 0.06;
    } else {
      this.mistakeSteerBias = 0;
      this.mistakeBrakeEarly = 0;
    }

    const n = nodes.length;
    const idx = phys.closestNodeIdx;
    const node = nodes[idx];
    const halfWidth = node.width * 0.42;

    // Dynamic obstacle avoidance & overtaking / defensive positioning
    let targetOffset = this.preferredLaneOffset;
    const wetness = weather === 'heavy_rain' ? 1.0 : weather === 'light_rain' ? 0.55 : 0.0;

    // Racing line apex clipping on NORMAL / ADVANCED
    const apexLookIdx = closedLoop ? (idx + 8) % n : Math.min(n - 1, idx + 8);
    const upcomingCurv = nodes[apexLookIdx].curvature;
    if (this.profile.difficulty !== 'BASIC' && Math.abs(upcomingCurv) > 0.004) {
      // Shift toward inside apex of upcoming corner
      const apexSign = Math.sign(upcomingCurv);
      const apexDepth = this.profile.difficulty === 'ADVANCED' ? 0.72 : 0.45;
      targetOffset = apexSign * halfWidth * apexDepth;
    }

    // Check nearby cars ahead and behind
    let carAheadTooClose = false;
    let carAheadRelSpeed = 0;
    for (let i = 0; i < nearbyCars.length; i++) {
      const other = nearbyCars[i];
      const dx = other.x - phys.x;
      const dz = other.z - phys.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < 1 || distSq > 900) continue; // > 30m away

      const fwdX = Math.sin(phys.yaw);
      const fwdZ = Math.cos(phys.yaw);
      const rightX = Math.cos(phys.yaw);
      const rightZ = -Math.sin(phys.yaw);

      const relFwd = dx * fwdX + dz * fwdZ;
      const relRight = dx * rightX + dz * rightZ;

      if (relFwd > 2.5 && relFwd < 24 && Math.abs(relRight) < 3.4) {
        // Car directly ahead -> plan overtake
        const passDir = other.lateralOffset > 0 ? -1 : 1;
        this.overtakeLaneOffset = passDir * Math.min(halfWidth * 0.85, 3.6);
        if (relFwd < 11 && Math.abs(relRight) < 2.4) {
          carAheadTooClose = true;
          const otherSpeed = Math.hypot(other.vx, other.vz);
          carAheadRelSpeed = phys.speedMs - otherSpeed;
        }
      } else if (relFwd < -2.5 && relFwd > -14 && Math.abs(relRight) < 3.5) {
        // Car behind attempting overtake -> defensive move on NORMAL/ADVANCED
        if (this.profile.defensiveTendency > 0.65 && Math.abs(upcomingCurv) < 0.005) {
          targetOffset = Math.max(-halfWidth * 0.65, Math.min(halfWidth * 0.65, other.lateralOffset * 0.5));
        }
      }
    }

    // Smooth overtake lane decay
    if (Math.abs(this.overtakeLaneOffset) > 0.05) {
      targetOffset = Math.max(-halfWidth * 0.85, Math.min(halfWidth * 0.85, this.overtakeLaneOffset));
      this.overtakeLaneOffset *= 0.96;
    }

    // Lookahead steering point (speed-dependent)
    const lookSteps = Math.max(4, Math.min(18, Math.round(5 + phys.speedMs * 0.18)));
    const targetIdx = closedLoop ? (idx + lookSteps) % n : Math.min(n - 1, idx + lookSteps);
    const tNode = nodes[targetIdx];
    const tx = tNode.x + tNode.rx * targetOffset;
    const tz = tNode.z + tNode.rz * targetOffset;

    const desiredYaw = Math.atan2(tx - phys.x, tz - phys.z);
    let yawErr = desiredYaw - phys.yaw;
    while (yawErr > Math.PI) yawErr -= Math.PI * 2;
    while (yawErr < -Math.PI) yawErr += Math.PI * 2;

    const steerGain = this.profile.difficulty === 'ADVANCED' ? 2.1 : this.profile.difficulty === 'NORMAL' ? 1.85 : 1.55;
    const steer = Math.max(-1, Math.min(1, yawErr * steerGain + this.mistakeSteerBias));

    // Corner-speed & braking lookahead based on genuine tyre grip physics
    const diffPace =
      this.profile.difficulty === 'ADVANCED' ? 0.96 : this.profile.difficulty === 'NORMAL' ? 0.84 : 0.70;
    const wetPenalty = 1.0 - wetness * (0.34 - this.profile.wetWeatherAbility * 0.12);
    const estMu = phys.spec.simParams.tyrePeakMuDry * diffPace * wetPenalty;

    let minTargetSpeed = 115; // m/s cap
    const maxHorizon = 24;
    for (let s = 3; s <= maxHorizon; s += 2) {
      const kIdx = closedLoop ? (idx + s) % n : Math.min(n - 1, idx + s);
      const curv = Math.abs(nodes[kIdx].curvature);
      if (curv > 0.0025) {
        const cornerSpeed = Math.sqrt((estMu * 9.81) / curv);
        // Kinematic braking distance allowance: v^2 = v_c^2 + 2*a*d
        const distAhead = s * 9.5;
        const decel = (7.2 + this.profile.brakingStyle * 3.8) * wetPenalty * (1 - this.mistakeBrakeEarly);
        const allowedNow = Math.sqrt(cornerSpeed * cornerSpeed + 2 * decel * distAhead);
        if (allowedNow < minTargetSpeed) minTargetSpeed = allowedNow;
      }
    }

    // Throttle / brake modulation
    let throttle = 0;
    let brake = 0;
    if (carAheadTooClose && carAheadRelSpeed > 1.5) {
      brake = Math.min(0.85, 0.25 + carAheadRelSpeed * 0.08);
      throttle = 0;
    } else if (phys.speedMs > minTargetSpeed * 1.04) {
      brake = Math.min(1.0, (phys.speedMs - minTargetSpeed) * 0.12);
      throttle = 0;
    } else if (phys.speedMs < minTargetSpeed * 0.96) {
      // Smooth throttle application in wet weather or high yaw error
      const steerLimit = Math.max(0.35, 1.0 - Math.abs(steer) * (0.45 + wetness * 0.3));
      const basicCap = this.profile.difficulty === 'BASIC' ? 0.84 : this.profile.difficulty === 'NORMAL' ? 0.93 : 1.0;
      throttle = Math.min(basicCap, steerLimit);
    } else {
      throttle = 0.45;
    }

    this.cachedInput = {
      throttle,
      brake,
      steer,
      handbrake: false,
      shiftUp: false,
      shiftDown: false
    };
    return this.cachedInput;
  }
}
