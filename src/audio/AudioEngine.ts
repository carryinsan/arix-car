import { AudioSettings, VehicleSpec, WeatherType } from '../types';
import { VehiclePhysics } from '../physics/VehiclePhysics';

/**
 * Multi-layered Web Audio API procedural automotive sound engine.
 * Gives each of the 5 production cars a distinct acoustic signature:
 * - BMW M5 G90: V8 twin-turbo rumble + subtle hybrid electric whine
 * - Bugatti Chiron: Deep W16 quad-turbo baritone + high-pitched turbo spool
 * - Porsche 911 GT3 RS: Screaming 9,000 rpm naturally aspirated flat-6 rasp
 * - Mercedes-AMG GT R: Aggressive guttural biturbo V8 bark
 * - Mercedes-AMG GT 63 S: Refined deep V8 biturbo burble
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;

  private oscFundamental: OscillatorNode | null = null;
  private oscHarmonic1: OscillatorNode | null = null;
  private oscHarmonic2: OscillatorNode | null = null;
  private oscTurbo: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private tyreOsc: OscillatorNode | null = null;
  private tyreGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;

  private started = false;
  private lastGear = 1;
  private settings: AudioSettings;
  private currentProfile: VehicleSpec['simParams']['engineAudioProfile'] = 'flat6_na';

  constructor(settings: AudioSettings) {
    this.settings = { ...settings };
  }

  public unlockAndStart(spec: VehicleSpec): void {
    this.currentProfile = spec.simParams.engineAudioProfile;
    if (this.started && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.configureProfile(spec);
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.engineGain = this.ctx.createGain();
      this.effectsGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();

      this.engineGain.connect(this.masterGain);
      this.effectsGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Engine harmonic filter chain
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 650;
      this.engineFilter.Q.value = 2.4;
      this.engineFilter.connect(this.engineGain);

      this.oscFundamental = this.ctx.createOscillator();
      this.oscHarmonic1 = this.ctx.createOscillator();
      this.oscHarmonic2 = this.ctx.createOscillator();
      this.oscTurbo = this.ctx.createOscillator();
      this.turboGain = this.ctx.createGain();

      const g0 = this.ctx.createGain();
      const g1 = this.ctx.createGain();
      const g2 = this.ctx.createGain();
      g0.gain.value = 0.45;
      g1.gain.value = 0.30;
      g2.gain.value = 0.16;
      this.turboGain.gain.value = 0.0;

      this.oscFundamental.connect(g0).connect(this.engineFilter);
      this.oscHarmonic1.connect(g1).connect(this.engineFilter);
      this.oscHarmonic2.connect(g2).connect(this.engineFilter);
      this.oscTurbo.type = 'sine';
      this.oscTurbo.connect(this.turboGain).connect(this.engineGain);

      // Tyre squeal oscillator
      this.tyreOsc = this.ctx.createOscillator();
      this.tyreOsc.type = 'triangle';
      this.tyreOsc.frequency.value = 860;
      const tyreFilter = this.ctx.createBiquadFilter();
      tyreFilter.type = 'bandpass';
      tyreFilter.frequency.value = 920;
      tyreFilter.Q.value = 4.0;
      this.tyreGain = this.ctx.createGain();
      this.tyreGain.gain.value = 0;
      this.tyreOsc.connect(tyreFilter).connect(this.tyreGain).connect(this.effectsGain);

      // Noise buffer for wind & rain ambience
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      const windSource = this.ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 420;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSource.connect(windFilter).connect(this.windGain).connect(this.ambienceGain);

      const rainSource = this.ctx.createBufferSource();
      rainSource.buffer = noiseBuffer;
      rainSource.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.value = 1400;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSource.connect(rainFilter).connect(this.rainGain).connect(this.ambienceGain);

      this.oscFundamental.start();
      this.oscHarmonic1.start();
      this.oscHarmonic2.start();
      this.oscTurbo.start();
      this.tyreOsc.start();
      windSource.start();
      rainSource.start();

      this.configureProfile(spec);
      this.applySettings(this.settings);
      this.started = true;
    } catch {
      // AudioContext unavailable
    }
  }

  public configureProfile(spec: VehicleSpec): void {
    this.currentProfile = spec.simParams.engineAudioProfile;
    if (!this.oscFundamental || !this.oscHarmonic1 || !this.oscHarmonic2) return;
    switch (this.currentProfile) {
      case 'flat6_na':
        this.oscFundamental.type = 'sawtooth';
        this.oscHarmonic1.type = 'sawtooth';
        this.oscHarmonic2.type = 'triangle';
        break;
      case 'w16_quad':
        this.oscFundamental.type = 'sawtooth';
        this.oscHarmonic1.type = 'triangle';
        this.oscHarmonic2.type = 'square';
        break;
      case 'v8_biturbo_sport':
        this.oscFundamental.type = 'sawtooth';
        this.oscHarmonic1.type = 'square';
        this.oscHarmonic2.type = 'sawtooth';
        break;
      default:
        this.oscFundamental.type = 'sawtooth';
        this.oscHarmonic1.type = 'triangle';
        this.oscHarmonic2.type = 'sawtooth';
        break;
    }
  }

  public applySettings(s: AudioSettings): void {
    this.settings = { ...s };
    if (!this.ctx || !this.masterGain || !this.engineGain || !this.effectsGain || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(s.muted ? 0 : s.masterVolume * 0.42, now, 0.04);
    this.engineGain.gain.setTargetAtTime(s.engineVolume * 0.65, now, 0.04);
    this.effectsGain.gain.setTargetAtTime(s.effectsVolume * 0.55, now, 0.04);
    this.ambienceGain.gain.setTargetAtTime(s.ambienceVolume * 0.40, now, 0.04);
  }

  public update(phys: VehiclePhysics, weather: WeatherType, isRacing: boolean): void {
    if (!this.started || !this.ctx || !this.oscFundamental || !this.oscHarmonic1 || !this.oscHarmonic2) return;
    const now = this.ctx.currentTime;

    if (!isRacing) {
      this.engineGain?.gain.setTargetAtTime(0.0, now, 0.08);
      this.tyreGain?.gain.setTargetAtTime(0.0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0.0, now, 0.08);
      this.rainGain?.gain.setTargetAtTime(0.0, now, 0.08);
      return;
    }

    const rpmNorm = Math.max(0.08, phys.rpm / phys.spec.verifiedSpecs.maxRpm);
    const baseHz = phys.spec.simParams.engineAudioBaseHz;
    const f0 = baseHz * (0.42 + rpmNorm * 2.55);

    const h1Mult = this.currentProfile === 'flat6_na' ? 1.5 : this.currentProfile === 'w16_quad' ? 2.0 : 1.33;
    const h2Mult = this.currentProfile === 'flat6_na' ? 3.0 : 2.5;

    this.oscFundamental.frequency.setTargetAtTime(f0, now, 0.025);
    this.oscHarmonic1.frequency.setTargetAtTime(f0 * h1Mult, now, 0.025);
    this.oscHarmonic2.frequency.setTargetAtTime(f0 * h2Mult, now, 0.025);

    // Filter opens with throttle load and RPM
    const filterFreq = 260 + rpmNorm * 1400 + phys.engineLoad * 1200;
    this.engineFilter?.frequency.setTargetAtTime(filterFreq, now, 0.03);

    // Dynamic engine volume
    const engLevel = this.settings.engineVolume * (0.28 + phys.engineLoad * 0.42 + rpmNorm * 0.25);
    this.engineGain?.gain.setTargetAtTime(engLevel, now, 0.04);

    // Turbo / hybrid electric whine
    const hasForcedOrHybrid = this.currentProfile !== 'flat6_na';
    if (this.oscTurbo && this.turboGain) {
      if (hasForcedOrHybrid) {
        const turboFreq = this.currentProfile === 'v8_hybrid' ? 420 + rpmNorm * 1650 : 1100 + rpmNorm * 2600;
        this.oscTurbo.frequency.setTargetAtTime(turboFreq, now, 0.05);
        this.turboGain.gain.setTargetAtTime(phys.engineLoad * rpmNorm * 0.09, now, 0.05);
      } else {
        this.turboGain.gain.setTargetAtTime(0, now, 0.05);
      }
    }

    // Gear shift exhaust pop
    if (phys.gear !== this.lastGear) {
      this.lastGear = phys.gear;
      this.triggerShiftPop();
    }

    // Tyre squeal proportional to lateral slip & lockup
    const avgSlip =
      (Math.abs(phys.wheels[0].slipAngleRad) +
        Math.abs(phys.wheels[1].slipAngleRad) +
        Math.abs(phys.wheels[2].slipAngleRad) +
        Math.abs(phys.wheels[3].slipAngleRad)) *
      0.25;
    const lockedOrSpin = phys.wheels.some((w) => w.isLocked || w.isSpinning) ? 0.35 : 0;
    const squealIntensity =
      phys.speedMs > 5 ? Math.min(1, Math.max(0, (avgSlip - 0.10) * 3.8 + lockedOrSpin)) : 0;
    this.tyreGain?.gain.setTargetAtTime(squealIntensity * 0.22, now, 0.04);
    this.tyreOsc?.frequency.setTargetAtTime(760 + squealIntensity * 340, now, 0.04);

    // Wind noise proportional to speed^2
    const windLevel = Math.min(0.45, ((phys.speedKmh / 300) ** 2) * 0.42);
    this.windGain?.gain.setTargetAtTime(windLevel, now, 0.08);

    // Rain ambience
    const rainLevel = weather === 'heavy_rain' ? 0.38 : weather === 'light_rain' ? 0.18 : 0.0;
    this.rainGain?.gain.setTargetAtTime(rainLevel, now, 0.12);

    // Collision impact sound
    if (phys.lastCollisionIntensity > 0.72) {
      this.triggerCollisionThud(phys.lastCollisionIntensity);
    }
  }

  private triggerShiftPop(): void {
    if (!this.ctx || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g).connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  private lastThudTime = 0;
  private triggerCollisionThud(intensity: number): void {
    if (!this.ctx || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastThudTime < 0.25) return;
    this.lastThudTime = now;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    g.gain.setValueAtTime(Math.min(0.65, intensity * 0.55), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }
}
