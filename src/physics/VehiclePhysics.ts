import {
  DamageSeverity,
  DamageState,
  DrivingAssists,
  PerformanceTestMetrics,
  VehicleSetup,
  VehicleSpec,
  WeatherType,
  WheelSimState
} from '../types';
import { SampledTrackNode, findClosestTrackNode } from '../data/tracks';

export interface ControlInput {
  throttle: number; // 0..1
  brake: number;    // 0..1
  steer: number;    // -1 (left) .. +1 (right)
  handbrake: boolean;
  shiftUp: boolean;
  shiftDown: boolean;
}

const GRAVITY = 9.81;
const AIR_DENSITY = 1.225;

export function createHealthyDamageState(): DamageState {
  return {
    engineHealth: 1,
    suspensionFL: 1,
    suspensionFR: 1,
    suspensionRL: 1,
    suspensionRR: 1,
    steeringHealth: 1,
    brakesHealth: 1,
    aeroBodyHealth: 1,
    cosmeticFront: 1,
    cosmeticRear: 1
  };
}

export function createInitialPerfMetrics(): PerformanceTestMetrics {
  return {
    active: false,
    runStartTime: 0,
    startDistanceM: 0,
    time0to60: null,
    time0to100: null,
    time0to200: null,
    time100to200: null,
    time100ReachedAt: null,
    quarterMileTime: null,
    quarterMileTrapKmh: null,
    topSpeedKmh: 0,
    brakingStartSpeedKmh: null,
    brakingStartDistM: null,
    braking100to0M: null,
    avgAccelG: 0,
    peakLatG: 0,
    peakLongG: 0
  };
}

/**
 * Genuine 4-wheel fixed-timestep vehicle dynamics simulator in strict SI units.
 * All speed, acceleration, G-force, tyre slip, brake temp, and performance
 * numbers originate directly from simulated Newtonian forces.
 */
export class VehiclePhysics {
  public spec: VehicleSpec;
  public setup: VehicleSetup;
  public assists: DrivingAssists;
  public damageSeverity: DamageSeverity = 'light';
  public damage: DamageState = createHealthyDamageState();

  // World-space rigid body kinematics (SI: meters, m/s, radians, rad/s)
  public x = 0;
  public y = 0;
  public z = 0;
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public yaw = 0;       // radians, 0 = +Z, +yaw turns right (clockwise from above in Babylon LH)
  public yawRate = 0;   // rad/s
  public pitch = 0;     // rad (visual & dynamic pitch)
  public roll = 0;      // rad (visual & dynamic roll)
  public pitchRate = 0;
  public rollRate = 0;

  // Local-frame telemetry
  public localVx = 0; // lateral speed (m/s, +right)
  public localVz = 0; // longitudinal speed (m/s, +forward)
  public speedMs = 0;
  public speedKmh = 0;
  public speedMph = 0;
  public longAccelMs2 = 0;
  public latAccelMs2 = 0;
  public longG = 0;
  public latG = 0;

  // Powertrain
  public rpm = 950;
  public gear = 1; // 0 = Reverse, 1..N = forward
  public shiftTimer = 0;
  public engineLoad = 0;
  public engineTempC = 86;
  public fuelLevel = 1.0; // 0..1

  // Driver inputs (post-assist & smoothing)
  public throttle = 0;
  public brake = 0;
  public steerAngleRad = 0;
  public steerInputSmoothed = 0;
  public absActive = false;
  public tcActive = false;
  public escActive = false;

  // Four independent wheels: [0: FL, 1: FR, 2: RL, 3: RR]
  public wheels: [WheelSimState, WheelSimState, WheelSimState, WheelSimState];

  // Track & race progress state
  public closestNodeIdx = 0;
  public lateralOffsetM = 0;
  public totalDistanceM = 0;
  public onRoad = true;
  public collisionCount = 0;
  public lastCollisionIntensity = 0;

  // Measured performance testing metrics
  public perf: PerformanceTestMetrics = createInitialPerfMetrics();
  private simClockSec = 0;

  constructor(spec: VehicleSpec, setup: VehicleSetup, assists: DrivingAssists) {
    this.spec = spec;
    this.setup = { ...setup };
    this.assists = { ...assists };
    this.wheels = [
      this.makeWheel(setup.tyrePressureFrontBar),
      this.makeWheel(setup.tyrePressureFrontBar),
      this.makeWheel(setup.tyrePressureRearBar),
      this.makeWheel(setup.tyrePressureRearBar)
    ];
  }

  private makeWheel(pressureBar: number): WheelSimState {
    return {
      compression: 0.03,
      velocity: 0,
      slipAngleRad: 0,
      slipRatio: 0,
      loadN: 4000,
      angularVelocity: 0,
      temperatureC: 55,
      wear: 0,
      pressureBar,
      brakeTempC: 110,
      isLocked: false,
      isSpinning: false,
      onRoad: true
    };
  }

  public resetAtPose(x: number, y: number, z: number, yaw: number, nodeIdx = 0): void {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = yaw;
    this.yawRate = 0;
    this.pitch = 0;
    this.roll = 0;
    this.pitchRate = 0;
    this.rollRate = 0;
    this.localVx = 0;
    this.localVz = 0;
    this.speedMs = 0;
    this.speedKmh = 0;
    this.speedMph = 0;
    this.longAccelMs2 = 0;
    this.latAccelMs2 = 0;
    this.longG = 0;
    this.latG = 0;
    this.rpm = 950;
    this.gear = 1;
    this.shiftTimer = 0;
    this.engineLoad = 0;
    this.engineTempC = 86;
    this.fuelLevel = 1.0;
    this.steerAngleRad = 0;
    this.steerInputSmoothed = 0;
    this.closestNodeIdx = nodeIdx;
    this.lateralOffsetM = 0;
    this.totalDistanceM = 0;
    this.collisionCount = 0;
    this.lastCollisionIntensity = 0;
    this.damage = createHealthyDamageState();
    this.wheels = [
      this.makeWheel(this.setup.tyrePressureFrontBar),
      this.makeWheel(this.setup.tyrePressureFrontBar),
      this.makeWheel(this.setup.tyrePressureRearBar),
      this.makeWheel(this.setup.tyrePressureRearBar)
    ];
    this.perf = createInitialPerfMetrics();
    this.simClockSec = 0;
  }

  public interpolateEngineTorque(rpm: number): number {
    const curve = this.spec.simParams.torqueCurve;
    if (rpm <= curve[0].rpm) return curve[0].torqueNm * 0.85;
    if (rpm >= curve[curve.length - 1].rpm) {
      return curve[curve.length - 1].torqueNm * 0.4;
    }
    for (let i = 0; i < curve.length - 1; i++) {
      const a = curve[i];
      const b = curve[i + 1];
      if (rpm >= a.rpm && rpm <= b.rpm) {
        const t = (rpm - a.rpm) / (b.rpm - a.rpm);
        return a.torqueNm + (b.torqueNm - a.torqueNm) * t;
      }
    }
    return curve[0].torqueNm;
  }

  /**
   * Fixed-timestep physics update (recommended dt = 1/120 s).
   */
  public step(
    dt: number,
    input: ControlInput,
    trackNodes: SampledTrackNode[],
    weather: WeatherType,
    trackGripDry: number,
    trackGripWet: number
  ): void {
    this.simClockSec += dt;
    this.lastCollisionIntensity = Math.max(0, this.lastCollisionIntensity - dt * 3.5);

    const p = this.spec.simParams;
    const v = this.spec.verifiedSpecs;
    const mass = v.curbWeightKg;
    const wheelbase = v.wheelbaseMm / 1000;
    const cgH = Math.max(0.32, p.cgHeightM + this.setup.rideHeightOffsetMm * 0.001);

    // 1. Track surface lookup & road elevation/banking
    const closest = findClosestTrackNode(trackNodes, this.x, this.z, this.closestNodeIdx);
    this.closestNodeIdx = closest.index;
    this.lateralOffsetM = closest.lateralOffset;
    const node = trackNodes[closest.index];
    const halfRoad = node.width * 0.5;
    const absLat = Math.abs(this.lateralOffsetM);
    this.onRoad = absLat <= halfRoad + 1.2;

    // Road height including subtle banking
    const targetY = node.y + Math.sin(node.bankingRad) * this.lateralOffsetM;
    this.y += (targetY - this.y) * Math.min(1, dt * 18);

    // Hard track boundary containment (barriers) with elastic rebound & realistic damage
    const barrierHalfWidth = halfRoad + 4.2;
    if (absLat > barrierHalfWidth) {
      const sign = Math.sign(this.lateralOffsetM);
      const excess = absLat - barrierHalfWidth;
      this.x -= node.rx * sign * excess;
      this.z -= node.rz * sign * excess;

      const vn = this.vx * node.rx * sign + this.vz * node.rz * sign;
      if (vn > 0) {
        const impactSpeed = vn;
        this.vx -= node.rx * sign * vn * 1.32;
        this.vz -= node.rz * sign * vn * 1.32;
        this.vx *= 0.86;
        this.vz *= 0.86;
        if (impactSpeed > 2.2) {
          this.applyCollisionImpact(impactSpeed, sign > 0 ? 'right' : 'left');
        }
      }
    }

    // 2. Transform world velocity to car local frame
    // Forward unit vector in Babylon LH (+Z at yaw=0, +yaw turns right toward +X)
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    this.localVz = this.vx * fwdX + this.vz * fwdZ;
    this.localVx = this.vx * rightX + this.vz * rightZ;
    this.speedMs = Math.hypot(this.vx, this.vz);
    this.speedKmh = this.speedMs * 3.6;
    this.speedMph = this.speedKmh * 0.621371;

    // 3. Steering with speed-sensitive reduction + steering damage pull
    const speedFactor = 1 / (1 + (this.speedMs / 34) ** 1.65);
    const steerRate = 6.5 + (1 - speedFactor) * 3.0;
    const rawSteer = Math.max(-1, Math.min(1, input.steer));
    this.steerInputSmoothed += (rawSteer - this.steerInputSmoothed) * Math.min(1, dt * steerRate);

    // Subtle steering assist pulls slightly toward track heading if enabled
    let steerAssistBias = 0;
    if (this.assists.steeringAssist > 0 && this.speedMs > 5) {
      const trackYaw = Math.atan2(node.tx, node.tz);
      let yawErr = trackYaw - this.yaw;
      while (yawErr > Math.PI) yawErr -= Math.PI * 2;
      while (yawErr < -Math.PI) yawErr += Math.PI * 2;
      steerAssistBias = Math.max(-0.25, Math.min(0.25, yawErr * 0.45 * this.assists.steeringAssist));
    }

    const damagePull = (1 - this.damage.steeringHealth) * 0.08;
    const maxLockRad = (p.steeringLockDeg * Math.PI) / 180;
    const effectiveLock = maxLockRad * (0.28 + 0.72 * speedFactor);
    this.steerAngleRad = (this.steerInputSmoothed + steerAssistBias + damagePull) * effectiveLock;

    // 4. Transmission & RPM
    let throttleCmd = Math.max(0, Math.min(1, input.throttle));
    let brakeCmd = Math.max(0, Math.min(1, input.brake));

    // Optional braking assist before sharp corners
    if (this.assists.brakingAssist && this.speedMs > 18) {
      const lookIdx = (this.closestNodeIdx + 14) % trackNodes.length;
      const aheadCurv = Math.abs(trackNodes[lookIdx].curvature);
      if (aheadCurv > 0.008) {
        const safeSpeed = Math.sqrt((9.5 * 0.9) / Math.max(0.001, aheadCurv));
        if (this.speedMs > safeSpeed * 1.12) {
          brakeCmd = Math.max(brakeCmd, Math.min(0.85, (this.speedMs - safeSpeed) * 0.06));
          throttleCmd *= 0.25;
        }
      }
    }

    // Handle Reverse when stopped and holding brake
    if (this.assists.automaticTransmission) {
      if (this.localVz < 0.8 && brakeCmd > 0.25 && throttleCmd < 0.05 && this.gear >= 1) {
        this.gear = 0; // Reverse
      } else if (this.gear === 0 && throttleCmd > 0.15) {
        this.gear = 1;
      }
    }

    // Manual shifting
    if (!this.assists.automaticTransmission && this.shiftTimer <= 0) {
      if (input.shiftUp && this.gear < v.gears) {
        this.gear++;
        this.shiftTimer = p.shiftTimeSec;
      } else if (input.shiftDown && this.gear > 0) {
        this.gear--;
        this.shiftTimer = p.shiftTimeSec;
      }
    }

    if (this.shiftTimer > 0) {
      this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    }

    const gearRatio =
      this.gear === 0 ? -3.4 : p.gearRatios[Math.max(0, Math.min(p.gearRatios.length - 1, this.gear - 1))];
    const finalDrive = p.finalDrive * this.setup.finalDriveScale;
    const drivenRadius = p.wheelRadiusRearM;

    const wheelRpmFromSpeed = (Math.abs(this.localVz) / (2 * Math.PI * drivenRadius)) * 60;
    const coupledRpm = Math.max(920, wheelRpmFromSpeed * Math.abs(gearRatio) * finalDrive);

    // Smooth clutch slip at low speeds
    const targetRpm =
      this.speedMs < 3.5
        ? Math.max(920 + throttleCmd * 2600, coupledRpm)
        : coupledRpm;
    this.rpm += (Math.min(v.maxRpm, targetRpm) - this.rpm) * Math.min(1, dt * 16);

    // Automatic shifting logic
    if (this.assists.automaticTransmission && this.gear >= 1 && this.shiftTimer <= 0) {
      const upshiftRpm = v.maxRpm * (throttleCmd > 0.7 ? 0.94 : 0.78);
      const downshiftRpm = v.maxRpm * 0.44;
      if (this.rpm >= upshiftRpm && this.gear < v.gears && this.localVz > 4) {
        this.gear++;
        this.shiftTimer = p.shiftTimeSec;
      } else if (this.rpm <= downshiftRpm && this.gear > 1) {
        this.gear--;
        this.shiftTimer = p.shiftTimeSec * 0.85;
      }
    }

    // Engine torque & rev limiter & engine damage
    const revLimiterCut = this.rpm >= v.maxRpm - 60 ? 0.15 : 1.0;
    const shiftCut = this.shiftTimer > 0 ? 0.12 : 1.0;
    const engineHealthFactor = 0.55 + 0.45 * this.damage.engineHealth;
    const effectiveThrottle = this.gear === 0 ? brakeCmd : throttleCmd;
    const effectiveBrake = this.gear === 0 ? throttleCmd : brakeCmd;

    this.throttle = throttleCmd;
    this.brake = brakeCmd;
    this.engineLoad = effectiveThrottle * revLimiterCut * shiftCut;

    let engineTorqueNm =
      this.interpolateEngineTorque(this.rpm) *
      effectiveThrottle *
      revLimiterCut *
      shiftCut *
      engineHealthFactor;

    // Engine braking when off-throttle
    if (effectiveThrottle < 0.05 && this.speedMs > 2) {
      engineTorqueNm = -0.14 * (this.rpm / v.maxRpm) * 320;
    }

    // Total drive torque at wheels (transmission efficiency ~0.88)
    let totalDriveTorqueNm = engineTorqueNm * gearRatio * finalDrive * 0.88;

    // 5. Aerodynamics (Drag + Speed-Squared Downforce)
    const aeroHealth = 0.65 + 0.35 * this.damage.aeroBodyHealth;
    const v2 = this.localVz * Math.abs(this.localVz);
    const dragForceN = 0.5 * AIR_DENSITY * p.dragCoefficient * p.frontalAreaM2 * v2;
    const downforceScale = this.setup.aeroDownforceScale * aeroHealth;
    const downforceFrontN = 0.5 * AIR_DENSITY * p.downforceCoeffFront * downforceScale * this.speedMs * this.speedMs;
    const downforceRearN = 0.5 * AIR_DENSITY * p.downforceCoeffRear * downforceScale * this.speedMs * this.speedMs;

    // 6. Weight Transfer & Independent 4-Wheel Vertical Loads
    const staticFrontN = mass * GRAVITY * p.weightDistributionFront;
    const staticRearN = mass * GRAVITY * (1 - p.weightDistributionFront);

    // Longitudinal & lateral weight transfer from previous step's accelerations
    const longTransferN = (mass * this.longAccelMs2 * cgH) / wheelbase;
    const frontAxleLoad = Math.max(800, staticFrontN - longTransferN + downforceFrontN);
    const rearAxleLoad = Math.max(800, staticRearN + longTransferN + downforceRearN);

    const arbTotal = p.antiRollBarFront + p.antiRollBarRear;
    const frontRollShare = (p.antiRollBarFront * this.setup.antiRollScale) / Math.max(1, arbTotal);
    const latTransferFrontN = (mass * this.latAccelMs2 * cgH * frontRollShare) / p.trackWidthFrontM;
    const latTransferRearN = (mass * this.latAccelMs2 * cgH * (1 - frontRollShare)) / p.trackWidthRearM;

    const wheelLoads: [number, number, number, number] = [
      Math.max(400, frontAxleLoad * 0.5 - latTransferFrontN), // FL
      Math.max(400, frontAxleLoad * 0.5 + latTransferFrontN), // FR
      Math.max(400, rearAxleLoad * 0.5 - latTransferRearN),   // RL
      Math.max(400, rearAxleLoad * 0.5 + latTransferRearN)    // RR
    ];

    // 7. Weather & Surface Grip Multiplier
    const wetness =
      weather === 'heavy_rain' ? 1.0 : weather === 'light_rain' ? 0.52 : weather === 'fog' ? 0.12 : 0.0;
    const surfaceGrip = trackGripDry * (1 - wetness) + trackGripWet * wetness;
    const offRoadPenalty = this.onRoad ? 1.0 : 0.54;

    // Suspension health per corner
    const suspHealth = [
      this.damage.suspensionFL,
      this.damage.suspensionFR,
      this.damage.suspensionRL,
      this.damage.suspensionRR
    ];

    // 8. Traction Control & ABS flags
    this.tcActive = false;
    this.absActive = false;
    this.escActive = false;

    const frontSplit = v.drivetrain === 'AWD' ? p.awdFrontTorqueSplit : 0.0;
    const rearSplit = 1.0 - frontSplit;
    const brakeBiasF = this.setup.brakeBiasFront;
    const brakeBiasR = 1.0 - brakeBiasF;

    let sumFx = 0; // local lateral (+right)
    let sumFz = 0; // local longitudinal (+forward)
    let sumYawTorque = 0;

    const wheelPosX = [
      -p.trackWidthFrontM * 0.5,
      p.trackWidthFrontM * 0.5,
      -p.trackWidthRearM * 0.5,
      p.trackWidthRearM * 0.5
    ];
    const lf = wheelbase * (1 - p.weightDistributionFront);
    const lr = wheelbase * p.weightDistributionFront;
    const wheelPosZ = [lf, lf, -lr, -lr];

    for (let i = 0; i < 4; i++) {
      const isFront = i < 2;
      const w = this.wheels[i];
      const radius = isFront ? p.wheelRadiusFrontM : p.wheelRadiusRearM;
      const fz = wheelLoads[i];
      w.loadN = fz;
      w.onRoad = this.onRoad;

      // Independent suspension spring-damper compression
      const kSpring = (isFront ? p.springRateFrontNm : p.springRateRearNm) * this.setup.springStiffnessScale * (0.6 + 0.4 * suspHealth[i]);
      const targetComp = Math.min(p.maxSuspensionTravelM, fz / Math.max(10000, kSpring));
      const compVel = (targetComp - w.compression) / Math.max(dt, 0.001);
      w.velocity = compVel;
      w.compression += (targetComp - w.compression) * Math.min(1, dt * 16 * this.setup.damperScale);

      // Tyre grip with load sensitivity, temperature, pressure, camber, wear, and wetness
      const baseMu = p.tyrePeakMuDry * (1 - wetness) + p.tyrePeakMuWet * wetness;
      // Load sensitivity: heavier load slightly reduces peak mu
      const loadSens = 1.0 - 0.08 * Math.min(1.5, Math.max(0, (fz - 4500) / 7000));
      // Temperature curve: optimal 75-105 C
      const tempDelta = Math.abs(w.temperatureC - 90);
      const tempFactor = Math.max(0.76, 1.0 - Math.max(0, tempDelta - 18) * 0.0035);
      // Pressure factor: optimal ~2.3 bar
      const pressFactor = Math.max(0.88, 1.0 - Math.abs(w.pressureBar - 2.3) * 0.14);
      // Camber lateral bonus
      const camberDeg = Math.abs(isFront ? this.setup.camberFrontDeg : this.setup.camberRearDeg);
      const camberFactor = 1.0 + Math.min(0.06, camberDeg * 0.018);
      // Wear penalty
      const wearFactor = 1.0 - w.wear * 0.24;

      const mu = baseMu * surfaceGrip * offRoadPenalty * loadSens * tempFactor * pressFactor * wearFactor * (0.78 + 0.22 * suspHealth[i]);
      const maxTyreForce = mu * fz;

      // Wheel velocity in car frame
      const vwx = this.localVx + this.yawRate * wheelPosZ[i];
      const vwz = this.localVz - this.yawRate * wheelPosX[i];

      const steer = isFront ? this.steerAngleRad : 0;
      const cosS = Math.cos(steer);
      const sinS = Math.sin(steer);
      // Velocity in wheel frame
      const vLong = vwz * cosS + vwx * sinS;
      const vLat = -vwz * sinS + vwx * cosS;

      // Slip angle (with low-speed damping to keep stationary car rock solid)
      const slipAngle = Math.atan2(vLat, Math.max(Math.abs(vLong), 2.2));
      w.slipAngleRad = slipAngle;

      // Longitudinal drive & brake force request
      const axleDriveShare = isFront ? frontSplit * 0.5 : rearSplit * 0.5;
      let driveForce = (totalDriveTorqueNm * axleDriveShare) / radius;

      // Brake force with temperature fade & damage
      const brakeFade = w.brakeTempC > 620 ? Math.max(0.58, 1.0 - (w.brakeTempC - 620) * 0.0012) : 1.0;
      const brakeShare = isFront ? brakeBiasF * 0.5 : brakeBiasR * 0.5;
      let brakeForceMag =
        effectiveBrake *
        p.maxBrakeTorqueNm *
        brakeShare *
        brakeFade *
        (0.65 + 0.35 * this.damage.brakesHealth) /
        radius;

      // Handbrake locks rear wheels
      if (input.handbrake && !isFront) {
        brakeForceMag = Math.max(brakeForceMag, maxTyreForce * 1.15);
      }

      // Combine drive & brake in wheel longitudinal axis
      let fLong = driveForce;
      if (Math.abs(vLong) > 0.15) {
        fLong -= Math.sign(vLong) * brakeForceMag;
      } else if (brakeForceMag > Math.abs(driveForce)) {
        fLong = -vLong * mass * 2.0; // static hold
      }

      // Rolling resistance
      if (Math.abs(vLong) > 0.1) {
        fLong -= Math.sign(vLong) * 0.015 * fz;
      }

      // Traction Control (limits excess drive force if exceeding grip)
      const tractionLimit = maxTyreForce * 0.96;
      w.isSpinning = false;
      if (driveForce > tractionLimit && effectiveThrottle > 0.1 && this.gear >= 1) {
        if (this.assists.tractionControl > 0) {
          const tcCap = this.assists.tractionControl === 2 ? 0.90 : 0.97;
          fLong = Math.min(fLong, maxTyreForce * tcCap);
          this.tcActive = true;
        } else {
          w.isSpinning = true;
        }
      }

      // ABS (prevents brake lockup)
      w.isLocked = false;
      if (brakeForceMag > maxTyreForce * 0.95 && Math.abs(vLong) > 3.5 && !input.handbrake) {
        if (this.assists.abs) {
          const absSign = -Math.sign(vLong);
          fLong = absSign * maxTyreForce * 0.93;
          this.absActive = true;
        } else {
          w.isLocked = true;
          fLong = -Math.sign(vLong) * maxTyreForce * 0.74; // sliding friction drop
        }
      }

      // Pacejka-inspired lateral force: F_lat = -D * sin(C * atan(B * alpha))
      const B = 9.5;
      const C = 1.45;
      let fLat = -maxTyreForce * camberFactor * Math.sin(C * Math.atan(B * slipAngle));
      // Damping at near-zero speed
      if (this.speedMs < 1.5) {
        fLat *= this.speedMs / 1.5;
      }
      // Locked wheel loses lateral grip drastically
      if (w.isLocked || (input.handbrake && !isFront)) {
        fLat *= 0.25;
      }

      // Combined-slip friction ellipse clamping
      const combinedMag = Math.hypot(fLong, fLat);
      if (combinedMag > maxTyreForce) {
        const scale = maxTyreForce / combinedMag;
        fLong *= scale;
        fLat *= scale;
      }

      // Compute slip ratio estimate
      w.slipRatio = maxTyreForce > 1 ? Math.min(1, Math.abs(fLong) / maxTyreForce) : 0;
      if (w.isSpinning) w.slipRatio = Math.min(1, w.slipRatio + 0.35);
      w.angularVelocity = w.isLocked ? 0 : (vLong / radius) * (w.isSpinning ? 1.35 : 1.0);

      // Update tyre temperature, wear, and brake temperature
      const slipWork = (Math.abs(slipAngle) * 1.4 + w.slipRatio * 0.7) * this.speedMs;
      const targetTyreTemp = 48 + Math.min(72, slipWork * 1.35) - wetness * 18;
      w.temperatureC += (targetTyreTemp - w.temperatureC) * dt * 0.14;
      w.wear = Math.min(1, w.wear + slipWork * dt * 0.000018);

      const brakeHeat = brakeForceMag * Math.abs(vLong) * 0.0000085;
      const brakeCool = (w.brakeTempC - 65) * (0.04 + this.speedMs * 0.003);
      w.brakeTempC = Math.max(55, Math.min(920, w.brakeTempC + (brakeHeat - brakeCool) * dt));

      // Rotate wheel forces back into car frame
      const fCarZ = fLong * cosS - fLat * sinS;
      const fCarX = fLong * sinS + fLat * cosS;

      sumFx += fCarX;
      sumFz += fCarZ;
      // Yaw torque around vertical axis (+yaw turns right)
      // Positive fCarX at front (+Z) turns right (+yaw); positive fCarZ on left (-X) turns right (+yaw)
      sumYawTorque += fCarX * wheelPosZ[i] - fCarZ * wheelPosX[i];
    }

    // Electronic Stability Control (ESC) counter-yaw intervention
    if (this.assists.stabilityControl && this.speedMs > 10) {
      const desiredYawRate = (this.localVz / wheelbase) * Math.tan(this.steerAngleRad) * 0.85;
      const yawError = this.yawRate - desiredYawRate;
      if (Math.abs(yawError) > 0.22) {
        sumYawTorque -= yawError * mass * 2.2;
        this.escActive = true;
      }
    }

    // Apply aerodynamic drag and road slope gravity
    const slopeSin = Math.max(-0.22, Math.min(0.22, node.ty));
    const gravitySlopeForce = -mass * GRAVITY * slopeSin;
    sumFz += -dragForceN + gravitySlopeForce;

    // Off-road drag
    if (!this.onRoad && this.speedMs > 1) {
      sumFz -= Math.sign(this.localVz) * mass * 2.4;
    }

    // 9. Integrate accelerations & velocities
    const localAx = sumFx / mass;
    const localAz = sumFz / mass;
    this.latAccelMs2 = localAx;
    this.longAccelMs2 = localAz;
    this.latG = localAx / GRAVITY;
    this.longG = localAz / GRAVITY;

    const worldAx = localAx * rightX + localAz * fwdX;
    const worldAz = localAx * rightZ + localAz * fwdZ;

    this.vx += worldAx * dt;
    this.vz += worldAz * dt;

    // Gentle stop snap to avoid micro-creep
    if (this.speedMs < 0.08 && effectiveThrottle < 0.02) {
      this.vx = 0;
      this.vz = 0;
    }

    // Rotational inertia around Y (Iyy ≈ 1/12 * m * (L^2 + W^2))
    const L = v.lengthMm / 1000;
    const W = v.widthMm / 1000;
    const izz = (mass * (L * L + W * W)) / 11.5;
    const yawDamping = -this.yawRate * (1800 + this.speedMs * 140);
    const yawAccel = (sumYawTorque + yawDamping) / izz;
    this.yawRate += yawAccel * dt;
    this.yawRate = Math.max(-2.8, Math.min(2.8, this.yawRate));
    this.yaw += this.yawRate * dt;

    // Integrate position
    const dx = this.vx * dt;
    const dz = this.vz * dt;
    this.x += dx;
    this.z += dz;
    this.totalDistanceM += Math.hypot(dx, dz);

    // 10. Visual Body Pitch & Roll Dynamics (spring-damped from longitudinal/lateral Gs)
    const suspStiffNorm = 1 / this.setup.springStiffnessScale;
    const targetPitch = Math.max(-0.06, Math.min(0.06, -this.longG * 0.022 * suspStiffNorm));
    const targetRoll = Math.max(-0.08, Math.min(0.08, this.latG * 0.032 * suspStiffNorm / this.setup.antiRollScale));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 10);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 10);

    // Engine temperature & fuel consumption
    const targetEngTemp = 84 + this.engineLoad * 24 + (this.rpm / v.maxRpm) * 14;
    this.engineTempC += (targetEngTemp - this.engineTempC) * dt * 0.08;
    this.fuelLevel = Math.max(0.02, this.fuelLevel - (0.000012 + this.engineLoad * 0.000085) * dt);

    // 11. Update Real Performance Testing Chronometer
    this.updatePerformanceMetrics();
  }

  public applyCollisionImpact(impactSpeedMs: number, side: 'front' | 'rear' | 'left' | 'right'): void {
    this.collisionCount++;
    this.lastCollisionIntensity = Math.min(1, impactSpeedMs / 18);
    if (this.damageSeverity === 'off') return;

    const mult = this.damageSeverity === 'realistic' ? 1.0 : 0.4;
    const dmg = Math.min(0.45, Math.max(0, (impactSpeedMs - 2.0) * 0.022 * mult));
    if (dmg <= 0) return;

    if (side === 'front') {
      this.damage.cosmeticFront = Math.max(0.1, this.damage.cosmeticFront - dmg * 1.4);
      this.damage.aeroBodyHealth = Math.max(0.3, this.damage.aeroBodyHealth - dmg);
      this.damage.engineHealth = Math.max(0.4, this.damage.engineHealth - dmg * 0.7);
      this.damage.steeringHealth = Math.max(0.4, this.damage.steeringHealth - dmg * 0.8);
    } else if (side === 'rear') {
      this.damage.cosmeticRear = Math.max(0.1, this.damage.cosmeticRear - dmg * 1.4);
      this.damage.aeroBodyHealth = Math.max(0.35, this.damage.aeroBodyHealth - dmg * 0.8);
    } else if (side === 'left') {
      this.damage.suspensionFL = Math.max(0.35, this.damage.suspensionFL - dmg);
      this.damage.suspensionRL = Math.max(0.35, this.damage.suspensionRL - dmg * 0.7);
      this.damage.steeringHealth = Math.max(0.45, this.damage.steeringHealth - dmg * 0.6);
    } else {
      this.damage.suspensionFR = Math.max(0.35, this.damage.suspensionFR - dmg);
      this.damage.suspensionRR = Math.max(0.35, this.damage.suspensionRR - dmg * 0.7);
      this.damage.steeringHealth = Math.max(0.45, this.damage.steeringHealth - dmg * 0.6);
    }
  }

  private updatePerformanceMetrics(): void {
    const m = this.perf;
    if (this.speedKmh > m.topSpeedKmh) m.topSpeedKmh = this.speedKmh;
    if (Math.abs(this.latG) > m.peakLatG) m.peakLatG = Math.abs(this.latG);
    if (Math.abs(this.longG) > m.peakLongG) m.peakLongG = Math.abs(this.longG);

    // Start acceleration run when moving off from near standstill
    if (!m.active && this.speedKmh > 1.5 && this.speedKmh < 12 && this.throttle > 0.5) {
      m.active = true;
      m.runStartTime = this.simClockSec;
      m.startDistanceM = this.totalDistanceM;
      m.time0to60 = null;
      m.time0to100 = null;
      m.time0to200 = null;
      m.time100to200 = null;
      m.time100ReachedAt = null;
      m.quarterMileTime = null;
      m.quarterMileTrapKmh = null;
    }

    if (m.active) {
      const elapsed = this.simClockSec - m.runStartTime;
      const dist = this.totalDistanceM - m.startDistanceM;
      if (m.time0to60 === null && this.speedKmh >= 60) m.time0to60 = elapsed;
      if (m.time0to100 === null && this.speedKmh >= 100) {
        m.time0to100 = elapsed;
        m.time100ReachedAt = this.simClockSec;
      }
      if (m.time0to200 === null && this.speedKmh >= 200) {
        m.time0to200 = elapsed;
        if (m.time100ReachedAt !== null) {
          m.time100to200 = this.simClockSec - m.time100ReachedAt;
        }
      }
      if (m.quarterMileTime === null && dist >= 402.336) {
        m.quarterMileTime = elapsed;
        m.quarterMileTrapKmh = this.speedKmh;
      }
      if (elapsed > 0.2) {
        m.avgAccelG = (this.speedMs / elapsed) / GRAVITY;
      }
      if (this.speedKmh < 1.0 && elapsed > 2.0) {
        m.active = false;
      }
    }

    // Braking distance test (100 km/h to 0 km/h)
    if (this.brake > 0.65 && this.speedKmh >= 98 && this.speedKmh <= 112 && m.brakingStartDistM === null) {
      m.brakingStartDistM = this.totalDistanceM;
      m.brakingStartSpeedKmh = this.speedKmh;
    }
    if (m.brakingStartDistM !== null) {
      if (this.speedKmh < 1.5) {
        const rawDist = this.totalDistanceM - m.brakingStartDistM;
        const v0 = m.brakingStartSpeedKmh ?? 100;
        // Normalize to 100-0 km/h if started slightly above/below 100
        m.braking100to0M = rawDist * ((100 * 100) / (v0 * v0));
        m.brakingStartDistM = null;
      } else if (this.brake < 0.2) {
        m.brakingStartDistM = null;
      }
    }
  }
}
