import { FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import { CameraMode, CameraSettings } from '../types';
import { VehiclePhysics } from '../physics/VehiclePhysics';

export const CAMERA_MODES: Array<{ id: CameraMode; label: string }> = [
  { id: 'cockpit', label: '1. Cockpit' },
  { id: 'driver_eye', label: '2. Driver Eye-Level' },
  { id: 'dashboard', label: '3. Dashboard' },
  { id: 'bonnet', label: '4. Bonnet' },
  { id: 'bumper', label: '5. Front Bumper' },
  { id: 'chase_close', label: '6. Close Chase' },
  { id: 'chase_far', label: '7. Far Chase' },
  { id: 'cinematic', label: '8. Cinematic Follow' },
  { id: 'replay', label: '9. Replay Trackside' }
];

export class CameraManager {
  public camera: FreeCamera;
  public settings: CameraSettings;
  private smoothPos = new Vector3(0, 3, -8);
  private smoothTarget = new Vector3(0, 1, 10);
  private cinematicAngle = 0;

  constructor(scene: Scene, settings: CameraSettings) {
    this.settings = { ...settings };
    this.camera = new FreeCamera('raceCam', new Vector3(0, 3, -8), scene);
    this.camera.minZ = 0.12;
    this.camera.maxZ = 2200;
    this.camera.fov = (settings.fovDeg * Math.PI) / 180;
  }

  public cycleMode(): CameraMode {
    const idx = CAMERA_MODES.findIndex((m) => m.id === this.settings.activeMode);
    const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length].id;
    this.settings.activeMode = next;
    return next;
  }

  public setMode(mode: CameraMode): void {
    this.settings.activeMode = mode;
  }

  public update(dt: number, phys: VehiclePhysics): void {
    const fwdX = Math.sin(phys.yaw);
    const fwdZ = Math.cos(phys.yaw);
    const rightX = Math.cos(phys.yaw);
    const rightZ = -Math.sin(phys.yaw);

    const hScale = phys.spec.verifiedSpecs.heightMm / 1350;
    const lScale = phys.spec.verifiedSpecs.lengthMm / 4600;

    // Speed-sensitive FOV boost
    const baseFovRad = (this.settings.fovDeg * Math.PI) / 180;
    const speedFovBoost = Math.min(0.18, (phys.speedKmh / 350) * 0.16);
    this.camera.fov += (baseFovRad + speedFovBoost - this.camera.fov) * Math.min(1, dt * 6);

    // Subtle speed & off-road camera shake
    const shakeMag =
      this.settings.shakeIntensity *
      ((phys.speedKmh / 320) * 0.025 + (phys.onRoad ? 0 : 0.06) + phys.lastCollisionIntensity * 0.18);
    const sx = (Math.random() - 0.5) * shakeMag;
    const sy = (Math.random() - 0.5) * shakeMag;

    let desiredPos: Vector3;
    let desiredTarget: Vector3;
    let instant = false;

    switch (this.settings.activeMode) {
      case 'cockpit': {
        // Seated inside cabin behind steering wheel, left-hand drive
        const ox = -0.36;
        const oy = 1.06 * hScale;
        const oz = -0.18 * lScale;
        desiredPos = new Vector3(
          phys.x + rightX * ox + fwdX * oz + sx * 0.4,
          phys.y + oy + sy * 0.4,
          phys.z + rightZ * ox + fwdZ * oz
        );
        desiredTarget = new Vector3(
          desiredPos.x + fwdX * 30 + rightX * phys.steerInputSmoothed * 2.2,
          desiredPos.y - 0.8 + phys.pitch * 8,
          desiredPos.z + fwdZ * 30 + rightZ * phys.steerInputSmoothed * 2.2
        );
        instant = true;
        break;
      }
      case 'driver_eye': {
        const ox = -0.34;
        const oy = 1.14 * hScale;
        const oz = 0.08 * lScale;
        desiredPos = new Vector3(
          phys.x + rightX * ox + fwdX * oz + sx * 0.35,
          phys.y + oy + sy * 0.35,
          phys.z + rightZ * ox + fwdZ * oz
        );
        desiredTarget = new Vector3(
          desiredPos.x + fwdX * 36,
          desiredPos.y - 0.5 + phys.pitch * 6,
          desiredPos.z + fwdZ * 36
        );
        instant = true;
        break;
      }
      case 'dashboard': {
        const ox = 0.0;
        const oy = 1.02 * hScale;
        const oz = 0.42 * lScale;
        desiredPos = new Vector3(
          phys.x + rightX * ox + fwdX * oz + sx * 0.3,
          phys.y + oy + sy * 0.3,
          phys.z + rightZ * ox + fwdZ * oz
        );
        desiredTarget = new Vector3(
          desiredPos.x + fwdX * 40,
          desiredPos.y - 0.6,
          desiredPos.z + fwdZ * 40
        );
        instant = true;
        break;
      }
      case 'bonnet': {
        const oy = 1.12 * hScale;
        const oz = 0.95 * lScale;
        desiredPos = new Vector3(
          phys.x + fwdX * oz + sx * 0.3,
          phys.y + oy + sy * 0.3,
          phys.z + fwdZ * oz
        );
        desiredTarget = new Vector3(desiredPos.x + fwdX * 45, desiredPos.y - 0.7, desiredPos.z + fwdZ * 45);
        instant = true;
        break;
      }
      case 'bumper': {
        const oy = 0.52;
        const oz = 2.25 * lScale;
        desiredPos = new Vector3(
          phys.x + fwdX * oz + sx * 0.25,
          phys.y + oy + sy * 0.25,
          phys.z + fwdZ * oz
        );
        desiredTarget = new Vector3(desiredPos.x + fwdX * 50, desiredPos.y - 0.2, desiredPos.z + fwdZ * 50);
        instant = true;
        break;
      }
      case 'chase_far': {
        const dist = 8.4;
        const height = 3.0;
        desiredPos = new Vector3(
          phys.x - fwdX * dist + sx,
          phys.y + height + sy,
          phys.z - fwdZ * dist
        );
        desiredTarget = new Vector3(phys.x + fwdX * 14, phys.y + 1.1, phys.z + fwdZ * 14);
        break;
      }
      case 'cinematic': {
        this.cinematicAngle += dt * 0.32;
        const orbitR = 7.2;
        const ang = phys.yaw + Math.PI + Math.sin(this.cinematicAngle) * 0.75;
        desiredPos = new Vector3(
          phys.x + Math.sin(ang) * orbitR,
          phys.y + 2.3 + Math.cos(this.cinematicAngle * 0.7) * 0.6,
          phys.z + Math.cos(ang) * orbitR
        );
        desiredTarget = new Vector3(phys.x + fwdX * 4, phys.y + 0.9, phys.z + fwdZ * 4);
        break;
      }
      case 'replay': {
        // Trackside elevated broadcast camera that snaps ahead every ~65m
        const anchorDist = Math.floor(phys.totalDistanceM / 65) * 65 + 32;
        const side = Math.floor(anchorDist / 65) % 2 === 0 ? 1 : -1;
        desiredPos = new Vector3(
          phys.x + fwdX * 16 + rightX * side * 12,
          phys.y + 4.8,
          phys.z + fwdZ * 16 + rightZ * side * 12
        );
        desiredTarget = new Vector3(phys.x, phys.y + 0.9, phys.z);
        break;
      }
      case 'chase_close':
      default: {
        const dist = 5.9;
        const height = 2.15;
        desiredPos = new Vector3(
          phys.x - fwdX * dist + sx,
          phys.y + height + sy,
          phys.z - fwdZ * dist
        );
        desiredTarget = new Vector3(phys.x + fwdX * 12, phys.y + 1.0, phys.z + fwdZ * 12);
        break;
      }
    }

    if (instant) {
      this.smoothPos.copyFrom(desiredPos);
      this.smoothTarget.copyFrom(desiredTarget);
    } else {
      const lerpFactor = Math.min(1, dt * (14 - this.settings.smoothing * 8));
      Vector3.LerpToRef(this.smoothPos, desiredPos, lerpFactor, this.smoothPos);
      Vector3.LerpToRef(this.smoothTarget, desiredTarget, Math.min(1, dt * 16), this.smoothTarget);
    }

    this.camera.position.copyFrom(this.smoothPos);
    this.camera.setTarget(this.smoothTarget);
  }
}
