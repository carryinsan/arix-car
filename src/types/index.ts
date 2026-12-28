export type VehicleId =
  | 'bmw_m5_g90'
  | 'bugatti_chiron'
  | 'porsche_911_gt3rs'
  | 'amg_gt_r'
  | 'amg_gt_63s';

export type TrackId =
  | 'apex_gp_circuit'
  | 'alpine_crest_pass'
  | 'azure_coast_highway'
  | 'apex_proving_grounds'
  | 'apex_drag_strip';

export type WeatherType = 'clear' | 'cloudy' | 'light_rain' | 'heavy_rain' | 'fog';

export type TimeOfDay = 'early_morning' | 'morning' | 'afternoon' | 'sunset' | 'night';

export type RaceMode =
  | 'quick_race'
  | 'circuit_race'
  | 'sprint_race'
  | 'drag_race'
  | 'time_trial'
  | 'free_drive'
  | 'vehicle_testing';

export type AIDifficulty = 'BASIC' | 'NORMAL' | 'ADVANCED';

export type OpponentSelectionMode = 'random' | 'balanced' | 'manual';

export type GraphicsProfile = 'LOW' | 'BALANCED' | 'HIGH';

export type CameraMode =
  | 'cockpit'
  | 'driver_eye'
  | 'dashboard'
  | 'bonnet'
  | 'bumper'
  | 'chase_close'
  | 'chase_far'
  | 'cinematic'
  | 'replay';

export type DamageSeverity = 'off' | 'light' | 'realistic';

export type DrivetrainType = 'RWD' | 'AWD';

export type WheelStyleId = 'sport_multi' | 'forged_mesh' | 'aero_blade';

export interface TorquePoint {
  rpm: number;
  torqueNm: number;
}

export interface PaintOption {
  id: string;
  name: string;
  hex: string;
  metallic: number;
  roughness: number;
  clearCoat: number;
}

export interface VerifiedManufacturerSpecs {
  engineType: string;
  displacementCc: number;
  powerKw: number;
  powerHp: number;
  powerRpm: string;
  torqueNm: number;
  torqueRpm: string;
  maxRpm: number;
  transmission: string;
  gears: number;
  drivetrain: DrivetrainType;
  curbWeightKg: number;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  wheelbaseMm: number;
  frontTyre: string;
  rearTyre: string;
  claimed0to100s: number;
  claimedTopSpeedKmh: number;
  claimedDownforceNote?: string;
  sourceNote: string;
}

export interface EstimatedSimParameters {
  weightDistributionFront: number; // 0..1
  cgHeightM: number;
  trackWidthFrontM: number;
  trackWidthRearM: number;
  wheelRadiusFrontM: number;
  wheelRadiusRearM: number;
  dragCoefficient: number;
  frontalAreaM2: number;
  downforceCoeffFront: number; // Cl_f * A
  downforceCoeffRear: number;  // Cl_r * A
  springRateFrontNm: number;
  springRateRearNm: number;
  damperBumpFront: number;
  damperReboundFront: number;
  damperBumpRear: number;
  damperReboundRear: number;
  antiRollBarFront: number;
  antiRollBarRear: number;
  suspensionRestLengthM: number;
  maxSuspensionTravelM: number;
  tyrePeakMuDry: number;
  tyrePeakMuWet: number;
  tyreCorneringStiffness: number;
  maxBrakeTorqueNm: number;
  defaultBrakeBiasFront: number;
  awdFrontTorqueSplit: number; // 0 for RWD
  diffLockAccel: number;
  diffLockCoast: number;
  gearRatios: number[];
  finalDrive: number;
  shiftTimeSec: number;
  torqueCurve: TorquePoint[];
  steeringLockDeg: number;
  steeringRatio: number;
  engineAudioBaseHz: number;
  engineAudioProfile: 'v8_hybrid' | 'w16_quad' | 'flat6_na' | 'v8_biturbo_sport' | 'v8_biturbo_sedan';
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  manufacturer: string;
  category: string;
  bodyStyle: 'sedan' | 'hypercar' | 'gt_coupe_rear' | 'gt_coupe_front';
  description: string;
  verifiedSpecs: VerifiedManufacturerSpecs;
  simParams: EstimatedSimParameters;
  paints: PaintOption[];
  defaultPaintId: string;
  accentColorHex: string;
  caliperColorHex: string;
}

export interface VehicleSetup {
  tyrePressureFrontBar: number; // 1.8 - 2.8
  tyrePressureRearBar: number;  // 1.8 - 2.8
  camberFrontDeg: number;       // -3.5 to 0.0
  camberRearDeg: number;        // -3.0 to 0.0
  springStiffnessScale: number; // 0.7 - 1.4
  damperScale: number;          // 0.7 - 1.4
  rideHeightOffsetMm: number;   // -15 to +15
  antiRollScale: number;        // 0.7 - 1.4
  brakeBiasFront: number;       // 0.50 - 0.72
  diffLockScale: number;        // 0.3 - 1.0
  finalDriveScale: number;      // 0.85 - 1.15
  aeroDownforceScale: number;   // 0.6 - 1.3
}

export interface DrivingAssists {
  abs: boolean;
  tractionControl: number; // 0 (off) | 1 (sport) | 2 (full)
  stabilityControl: boolean;
  automaticTransmission: boolean;
  steeringAssist: number;  // 0..1
  racingLine: boolean;
  brakingAssist: boolean;
}

export interface DamageState {
  engineHealth: number;     // 0..1
  suspensionFL: number;     // 0..1
  suspensionFR: number;     // 0..1
  suspensionRL: number;     // 0..1
  suspensionRR: number;     // 0..1
  steeringHealth: number;   // 0..1
  brakesHealth: number;     // 0..1
  aeroBodyHealth: number;   // 0..1
  cosmeticFront: number;    // 0..1
  cosmeticRear: number;     // 0..1
}

export interface WheelSimState {
  compression: number;
  velocity: number;
  slipAngleRad: number;
  slipRatio: number;
  loadN: number;
  angularVelocity: number;
  temperatureC: number;
  wear: number; // 0 (new) .. 1 (worn)
  pressureBar: number;
  brakeTempC: number;
  isLocked: boolean;
  isSpinning: boolean;
  onRoad: boolean;
}

export interface PerformanceTestMetrics {
  active: boolean;
  runStartTime: number;
  startDistanceM: number;
  time0to60: number | null;
  time0to100: number | null;
  time0to200: number | null;
  time100to200: number | null;
  time100ReachedAt: number | null;
  quarterMileTime: number | null;
  quarterMileTrapKmh: number | null;
  topSpeedKmh: number;
  brakingStartSpeedKmh: number | null;
  brakingStartDistM: number | null;
  braking100to0M: number | null;
  avgAccelG: number;
  peakLatG: number;
  peakLongG: number;
}

export interface TelemetryFrame {
  timeSec: number;
  distanceM: number;
  lap: number;
  speedKmh: number;
  rpm: number;
  gear: number;
  throttle: number;
  brake: number;
  steering: number;
  latG: number;
  longG: number;
  engineTempC: number;
  brakeTempAvgC: number;
  tyreTempAvgC: number;
  tyreWearAvg: number;
  wheelSlipAvg: number;
}

export interface TrackPoint {
  x: number;
  y: number;
  z: number;
  width: number;
  bankingDeg?: number;
  feature?: 'normal' | 'tunnel' | 'bridge' | 'pit' | 'kerb_left' | 'kerb_right' | 'kerb_both';
}

export interface TrackDefinition {
  id: TrackId;
  name: string;
  subtitle: string;
  environmentType: 'circuit' | 'mountain' | 'coastal' | 'testing' | 'drag';
  closedLoop: boolean;
  lengthMeters: number;
  defaultLaps: number;
  surfaceGripDry: number;
  surfaceGripWet: number;
  description: string;
  controlPoints: TrackPoint[];
  themeColors: {
    ground: string;
    rock: string;
    water?: string;
    barrierPrimary: string;
    barrierSecondary: string;
  };
}

export interface AIDriverProfile {
  id: string;
  name: string;
  vehicleId: VehicleId;
  paintHex: string;
  aggressiveness: number;     // 0..1
  defensiveTendency: number;  // 0..1
  overtakingAbility: number;  // 0..1
  brakingStyle: number;       // 0..1 (higher = later braking)
  riskTolerance: number;      // 0..1
  wetWeatherAbility: number;  // 0..1
  consistency: number;        // 0..1
  mistakeProbability: number; // 0..1
  difficulty: AIDifficulty;
}

export interface RaceConfig {
  mode: RaceMode;
  playerVehicleId: VehicleId;
  trackId: TrackId;
  opponentCount: number; // 5..20 (0 in time trial/free drive/testing)
  aiDifficulty: AIDifficulty;
  opponentSelectionMode: OpponentSelectionMode;
  manualOpponentVehicles: VehicleId[];
  laps: number;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  damageSeverity: DamageSeverity;
  assists: DrivingAssists;
}

export interface RaceStanding {
  id: string;
  name: string;
  isPlayer: boolean;
  vehicleId: VehicleId;
  vehicleName: string;
  position: number;
  lap: number;
  progress: number; // total spline distance
  bestLapSec: number | null;
  lastLapSec: number | null;
  totalTimeSec: number;
  finished: boolean;
  gapToLeaderSec: number;
}

export interface SessionRecord {
  id: string;
  timestamp: number;
  mode: RaceMode;
  trackId: TrackId;
  trackName: string;
  vehicleId: VehicleId;
  vehicleName: string;
  weather: WeatherType;
  aiDifficulty: AIDifficulty;
  opponentCount: number;
  finishPosition: number;
  bestLapSec: number | null;
  avgLapSec: number | null;
  slowestLapSec: number | null;
  sectorBestSec: [number | null, number | null, number | null];
  maxSpeedKmh: number;
  avgSpeedKmh: number;
  testMetrics: PerformanceTestMetrics;
  lapTimesSec: number[];
  telemetry: TelemetryFrame[];
  standings: RaceStanding[];
  cleanRace: boolean;
  coachingTips: string[];
}

export interface DeviceCapabilities {
  isMobile: boolean;
  isAndroid: boolean;
  hasTouch: boolean;
  hasKeyboard: boolean;
  hasGamepad: boolean;
  supportsWebGPU: boolean;
  supportsWebGL2: boolean;
  hardwareConcurrency: number;
  devicePixelRatio: number;
  screenWidth: number;
  screenHeight: number;
  recommendedProfile: GraphicsProfile;
}

export interface ControlSettings {
  keyAccelerate: string;
  keyBrake: string;
  keySteerLeft: string;
  keySteerRight: string;
  keyHandbrake: string;
  keyGearUp: string;
  keyGearDown: string;
  keyCamera: string;
  keyPause: string;
  steeringSensitivity: number; // 0.5 - 2.0
  mobileControlMode: 'buttons' | 'wheel' | 'tilt';
  mobileButtonScale: number;   // 0.7 - 1.3
  mobileButtonOpacity: number; // 0.35 - 1.0
  mobileVibration: boolean;
  tiltCalibrationOffset: number;
}

export interface AudioSettings {
  masterVolume: number;
  engineVolume: number;
  effectsVolume: number;
  ambienceVolume: number;
  muted: boolean;
}

export interface CameraSettings {
  activeMode: CameraMode;
  fovDeg: number;
  shakeIntensity: number;
  smoothing: number;
}

export interface UserProfileData {
  selectedVehicleId: VehicleId;
  vehiclePaints: Record<VehicleId, string>;
  vehicleWheels: Record<VehicleId, WheelStyleId>;
  vehicleSetups: Record<VehicleId, VehicleSetup>;
  graphicsProfile: GraphicsProfile;
  autoGraphicsOverride: boolean;
  resolutionScale: number;
  controlSettings: ControlSettings;
  audioSettings: AudioSettings;
  cameraSettings: CameraSettings;
  assists: DrivingAssists;
  totalDriveTimeSec: number;
  racesCompleted: number;
  victories: number;
  podiums: number;
  trackRecords: Record<string, { bestLapSec: number; vehicleId: VehicleId; date: number }>;
  completedChallenges: string[];
  recentSessions: SessionRecord[];
}
