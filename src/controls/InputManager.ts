import { ControlSettings } from '../types';
import { ControlInput } from '../physics/VehiclePhysics';

export class InputManager {
  public settings: ControlSettings;
  public isMobile: boolean;

  private keys = new Set<string>();
  private touchState = {
    left: false,
    right: false,
    throttle: false,
    brake: false,
    handbrake: false,
    wheelSteer: 0 // -1..+1 from virtual wheel
  };

  private tiltSteer = 0;
  private tiltEnabled = false;
  private pendingShiftUp = false;
  private pendingShiftDown = false;
  private prevGamepadShiftUp = false;
  private prevGamepadShiftDown = false;

  public onCameraToggle: (() => void) | null = null;
  public onPauseToggle: (() => void) | null = null;
  public onResetCar: (() => void) | null = null;

  constructor(settings: ControlSettings, isMobile: boolean) {
    this.settings = { ...settings };
    this.isMobile = isMobile;
    this.attachListeners();
  }

  private attachListeners(): void {
    window.addEventListener('keydown', (e) => {
      if (this.keys.has(e.code)) return;
      this.keys.add(e.code);

      if (e.code === this.settings.keyGearUp) this.pendingShiftUp = true;
      if (e.code === this.settings.keyGearDown) this.pendingShiftDown = true;
      if (e.code === this.settings.keyCamera) this.onCameraToggle?.();
      if (e.code === this.settings.keyPause || e.code === 'KeyP') this.onPauseToggle?.();
      if (e.code === 'KeyR') this.onResetCar?.();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    // Prevent stuck keys or touches on tab switch / OS interruption
    window.addEventListener('blur', () => this.clearAllInputs());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clearAllInputs();
    });
    window.addEventListener('touchcancel', () => this.clearTouchInputs());

    // Optional gyroscope tilt steering
    window.addEventListener('deviceorientation', (e) => {
      if (!this.tiltEnabled) return;
      // In landscape mode, beta is tilt left/right
      const angle = window.innerWidth >= window.innerHeight ? (e.beta ?? 0) : (e.gamma ?? 0);
      const calibrated = angle - this.settings.tiltCalibrationOffset;
      const norm = Math.max(-1, Math.min(1, (calibrated / 28) * this.settings.steeringSensitivity));
      this.tiltSteer = Math.abs(norm) < 0.06 ? 0 : norm;
    });
  }

  public enableTiltSteering(enable: boolean): void {
    this.tiltEnabled = enable;
    if (!enable) this.tiltSteer = 0;
  }

  public clearTouchInputs(): void {
    this.touchState.left = false;
    this.touchState.right = false;
    this.touchState.throttle = false;
    this.touchState.brake = false;
    this.touchState.handbrake = false;
    this.touchState.wheelSteer = 0;
  }

  public clearAllInputs(): void {
    this.keys.clear();
    this.clearTouchInputs();
    this.pendingShiftUp = false;
    this.pendingShiftDown = false;
  }

  public setTouchButton(btn: 'left' | 'right' | 'throttle' | 'brake' | 'handbrake', pressed: boolean): void {
    this.touchState[btn] = pressed;
    if (pressed && this.settings.mobileVibration && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(12);
      } catch {
        // Ignore
      }
    }
  }

  public setVirtualWheelSteer(val: number): void {
    this.touchState.wheelSteer = Math.max(-1, Math.min(1, val * this.settings.steeringSensitivity));
  }

  public triggerShiftUp(): void {
    this.pendingShiftUp = true;
  }

  public triggerShiftDown(): void {
    this.pendingShiftDown = true;
  }

  public poll(): ControlInput {
    let throttle = 0;
    let brake = 0;
    let steer = 0;
    let handbrake = false;
    let shiftUp = this.pendingShiftUp;
    let shiftDown = this.pendingShiftDown;
    this.pendingShiftUp = false;
    this.pendingShiftDown = false;

    // 1. Keyboard
    if (this.keys.has(this.settings.keyAccelerate) || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has(this.settings.keyBrake) || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has(this.settings.keySteerLeft) || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has(this.settings.keySteerRight) || this.keys.has('ArrowRight')) steer += 1;
    if (this.keys.has(this.settings.keyHandbrake)) handbrake = true;

    // 2. Mobile touch & virtual wheel & tilt
    if (this.touchState.throttle) throttle = 1;
    if (this.touchState.brake) brake = 1;
    if (this.touchState.handbrake) handbrake = true;

    if (this.settings.mobileControlMode === 'wheel' && Math.abs(this.touchState.wheelSteer) > 0.01) {
      steer = this.touchState.wheelSteer;
    } else if (this.settings.mobileControlMode === 'tilt' && this.tiltEnabled) {
      steer = this.tiltSteer;
    } else {
      if (this.touchState.left) steer -= 1;
      if (this.touchState.right) steer += 1;
    }

    // 3. Gamepad / Steering Wheel API
    if (typeof navigator.getGamepads === 'function') {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        if (!pad) continue;
        const axisSteer = pad.axes[0] ?? 0;
        if (Math.abs(axisSteer) > 0.08) {
          steer = Math.max(-1, Math.min(1, axisSteer * this.settings.steeringSensitivity));
        }
        const rt = pad.buttons[7]?.value ?? 0;
        const lt = pad.buttons[6]?.value ?? 0;
        if (rt > 0.05) throttle = Math.max(throttle, rt);
        if (lt > 0.05) brake = Math.max(brake, lt);
        if (pad.buttons[0]?.pressed || pad.buttons[1]?.pressed) handbrake = true;

        const rb = pad.buttons[5]?.pressed ?? false;
        const lb = pad.buttons[4]?.pressed ?? false;
        if (rb && !this.prevGamepadShiftUp) shiftUp = true;
        if (lb && !this.prevGamepadShiftDown) shiftDown = true;
        this.prevGamepadShiftUp = rb;
        this.prevGamepadShiftDown = lb;
        break;
      }
    }

    steer = Math.max(-1, Math.min(1, steer * this.settings.steeringSensitivity));

    return { throttle, brake, steer, handbrake, shiftUp, shiftDown };
  }
}
