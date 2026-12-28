import { GraphicsProfile, SessionRecord, UserProfileData, VehicleId } from '../types';
import { DEFAULT_VEHICLE_SETUP, VEHICLES } from '../data/vehicles';

const DB_NAME = 'project_apex_db';
const DB_VERSION = 1;
const STORE_NAME = 'profile_store';
const PROFILE_KEY = 'user_profile_v1';
const LS_FALLBACK_KEY = 'project_apex_profile_v1';

export interface ChallengeDefinition {
  id: string;
  title: string;
  description: string;
  check: (session: SessionRecord) => boolean;
}

export const CHALLENGES: ChallengeDefinition[] = [
  {
    id: 'first_lap',
    title: 'First Timed Lap',
    description: 'Complete at least one valid timed lap on any closed racing circuit.',
    check: (s) => s.bestLapSec !== null
  },
  {
    id: 'clean_racer',
    title: 'Clean Racecraft',
    description: 'Finish a race with zero barrier collisions.',
    check: (s) => s.cleanRace && (s.mode === 'circuit_race' || s.mode === 'quick_race' || s.mode === 'sprint_race')
  },
  {
    id: 'rain_master',
    title: 'Rain Master',
    description: 'Complete a session in Light Rain or Heavy Rain conditions.',
    check: (s) => (s.weather === 'light_rain' || s.weather === 'heavy_rain') && s.telemetry.length > 40
  },
  {
    id: 'club_300',
    title: '300 km/h Club',
    description: 'Reach a verified simulated speed of 300 km/h or higher.',
    check: (s) => s.maxSpeedKmh >= 300
  },
  {
    id: 'quarter_mile_run',
    title: 'Quarter-Mile Specialist',
    description: 'Complete a measured 402.3 m quarter-mile acceleration test.',
    check: (s) => s.testMetrics.quarterMileTime !== null
  },
  {
    id: 'beat_normal_ai',
    title: 'Podium vs Normal AI',
    description: 'Finish on the podium (Top 3) against Normal or Advanced AI opponents.',
    check: (s) => s.opponentCount >= 5 && (s.aiDifficulty === 'NORMAL' || s.aiDifficulty === 'ADVANCED') && s.finishPosition <= 3
  },
  {
    id: 'beat_advanced_ai',
    title: 'Apex Champion',
    description: 'Win a race (1st place) against Advanced AI opponents.',
    check: (s) => s.opponentCount >= 5 && s.aiDifficulty === 'ADVANCED' && s.finishPosition === 1
  }
];

export function createDefaultProfile(recommendedProfile: GraphicsProfile, isMobile: boolean): UserProfileData {
  const paints: Record<VehicleId, string> = {
    bmw_m5_g90: VEHICLES.bmw_m5_g90.defaultPaintId,
    bugatti_chiron: VEHICLES.bugatti_chiron.defaultPaintId,
    porsche_911_gt3rs: VEHICLES.porsche_911_gt3rs.defaultPaintId,
    amg_gt_r: VEHICLES.amg_gt_r.defaultPaintId,
    amg_gt_63s: VEHICLES.amg_gt_63s.defaultPaintId
  };
  const wheels: Record<VehicleId, 'sport_multi' | 'forged_mesh' | 'aero_blade'> = {
    bmw_m5_g90: 'sport_multi',
    bugatti_chiron: 'aero_blade',
    porsche_911_gt3rs: 'forged_mesh',
    amg_gt_r: 'forged_mesh',
    amg_gt_63s: 'sport_multi'
  };
  const setups: Record<VehicleId, typeof DEFAULT_VEHICLE_SETUP> = {
    bmw_m5_g90: { ...DEFAULT_VEHICLE_SETUP, brakeBiasFront: 0.63 },
    bugatti_chiron: { ...DEFAULT_VEHICLE_SETUP, brakeBiasFront: 0.58 },
    porsche_911_gt3rs: { ...DEFAULT_VEHICLE_SETUP, brakeBiasFront: 0.56, camberFrontDeg: -2.2, camberRearDeg: -1.8 },
    amg_gt_r: { ...DEFAULT_VEHICLE_SETUP, brakeBiasFront: 0.59, camberFrontDeg: -1.9 },
    amg_gt_63s: { ...DEFAULT_VEHICLE_SETUP, brakeBiasFront: 0.61 }
  };

  return {
    selectedVehicleId: 'porsche_911_gt3rs',
    vehiclePaints: paints,
    vehicleWheels: wheels,
    vehicleSetups: setups,
    graphicsProfile: recommendedProfile,
    autoGraphicsOverride: false,
    resolutionScale: recommendedProfile === 'HIGH' ? 1.0 : recommendedProfile === 'BALANCED' ? 0.85 : 0.72,
    controlSettings: {
      keyAccelerate: 'KeyW',
      keyBrake: 'KeyS',
      keySteerLeft: 'KeyA',
      keySteerRight: 'KeyD',
      keyHandbrake: 'Space',
      keyGearUp: 'KeyE',
      keyGearDown: 'KeyQ',
      keyCamera: 'KeyV',
      keyPause: 'Escape',
      steeringSensitivity: 1.0,
      mobileControlMode: isMobile ? 'buttons' : 'buttons',
      mobileButtonScale: 1.0,
      mobileButtonOpacity: 0.78,
      mobileVibration: true,
      tiltCalibrationOffset: 0
    },
    audioSettings: {
      masterVolume: 0.75,
      engineVolume: 0.82,
      effectsVolume: 0.70,
      ambienceVolume: 0.55,
      muted: false
    },
    cameraSettings: {
      activeMode: 'chase_close',
      fovDeg: 64,
      shakeIntensity: 0.45,
      smoothing: 0.82
    },
    assists: {
      abs: true,
      tractionControl: 1,
      stabilityControl: true,
      automaticTransmission: true,
      steeringAssist: 0.15,
      racingLine: true,
      brakingAssist: false
    },
    totalDriveTimeSec: 0,
    racesCompleted: 0,
    victories: 0,
    podiums: 0,
    trackRecords: {},
    completedChallenges: [],
    recentSessions: []
  };
}

export class StorageManager {
  private db: IDBDatabase | null = null;

  public async init(): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    await new Promise<void>((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => {
          this.db = req.result;
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  public async loadProfile(recommendedProfile: GraphicsProfile, isMobile: boolean): Promise<UserProfileData> {
    const defaults = createDefaultProfile(recommendedProfile, isMobile);
    let stored: Partial<UserProfileData> | null = null;

    if (this.db) {
      stored = await new Promise<Partial<UserProfileData> | null>((resolve) => {
        try {
          const tx = this.db!.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).get(PROFILE_KEY);
          req.onsuccess = () => resolve(req.result ?? null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }

    if (!stored) {
      try {
        const raw = localStorage.getItem(LS_FALLBACK_KEY);
        if (raw) stored = JSON.parse(raw);
      } catch {
        stored = null;
      }
    }

    if (!stored) return defaults;

    return {
      ...defaults,
      ...stored,
      vehiclePaints: { ...defaults.vehiclePaints, ...(stored.vehiclePaints ?? {}) },
      vehicleWheels: { ...defaults.vehicleWheels, ...(stored.vehicleWheels ?? {}) },
      vehicleSetups: { ...defaults.vehicleSetups, ...(stored.vehicleSetups ?? {}) },
      controlSettings: { ...defaults.controlSettings, ...(stored.controlSettings ?? {}) },
      audioSettings: { ...defaults.audioSettings, ...(stored.audioSettings ?? {}) },
      cameraSettings: { ...defaults.cameraSettings, ...(stored.cameraSettings ?? {}) },
      assists: { ...defaults.assists, ...(stored.assists ?? {}) },
      trackRecords: { ...(stored.trackRecords ?? {}) },
      completedChallenges: Array.isArray(stored.completedChallenges) ? stored.completedChallenges : [],
      recentSessions: Array.isArray(stored.recentSessions) ? stored.recentSessions : []
    };
  }

  public async saveProfile(profile: UserProfileData): Promise<void> {
    // Keep at most 12 recent sessions with downsampled telemetry to stay lean in storage
    const trimmed: UserProfileData = {
      ...profile,
      recentSessions: profile.recentSessions.slice(0, 12).map((s) => ({
        ...s,
        telemetry: s.telemetry.length > 450 ? s.telemetry.filter((_, i) => i % Math.ceil(s.telemetry.length / 450) === 0) : s.telemetry
      }))
    };

    if (this.db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = this.db!.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(trimmed, PROFILE_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    try {
      // Save lightweight snapshot to localStorage as backup
      const light = { ...trimmed, recentSessions: trimmed.recentSessions.slice(0, 4) };
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(light));
    } catch {
      // Ignore quota errors on fallback
    }
  }

  public async resetAllData(recommendedProfile: GraphicsProfile, isMobile: boolean): Promise<UserProfileData> {
    if (this.db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = this.db!.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(PROFILE_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
    try {
      localStorage.removeItem(LS_FALLBACK_KEY);
    } catch {
      // Ignore
    }
    const fresh = createDefaultProfile(recommendedProfile, isMobile);
    await this.saveProfile(fresh);
    return fresh;
  }
}
