import { SessionRecord, TelemetryFrame } from '../types';
import { VehiclePhysics } from '../physics/VehiclePhysics';

/**
 * Records authentic physics simulation frames at 20 Hz, computes lap/sector metrics,
 * generates data-driven driving coaching tips, and renders real HTML5 Canvas telemetry charts.
 */
export class TelemetryRecorder {
  public frames: TelemetryFrame[] = [];
  public lapTimesSec: number[] = [];
  public sectorTimes: Array<[number | null, number | null, number | null]> = [];
  public bestSectors: [number | null, number | null, number | null] = [null, null, null];

  private sampleAccum = 0;
  private readonly sampleInterval = 0.05; // 20 Hz
  private maxFrames = 6000; // ~5 minutes at 20 Hz

  public reset(): void {
    this.frames = [];
    this.lapTimesSec = [];
    this.sectorTimes = [];
    this.bestSectors = [null, null, null];
    this.sampleAccum = 0;
  }

  public recordStep(dt: number, simTimeSec: number, lap: number, phys: VehiclePhysics): void {
    this.sampleAccum += dt;
    if (this.sampleAccum < this.sampleInterval) return;
    this.sampleAccum -= this.sampleInterval;

    if (this.frames.length >= this.maxFrames) {
      // Thin older frames to preserve memory on mobile devices
      this.frames = this.frames.filter((_, i) => i % 2 === 0);
    }

    const brakeTempAvgC =
      (phys.wheels[0].brakeTempC +
        phys.wheels[1].brakeTempC +
        phys.wheels[2].brakeTempC +
        phys.wheels[3].brakeTempC) *
      0.25;
    const tyreTempAvgC =
      (phys.wheels[0].temperatureC +
        phys.wheels[1].temperatureC +
        phys.wheels[2].temperatureC +
        phys.wheels[3].temperatureC) *
      0.25;
    const tyreWearAvg =
      (phys.wheels[0].wear + phys.wheels[1].wear + phys.wheels[2].wear + phys.wheels[3].wear) * 0.25;
    const wheelSlipAvg =
      (phys.wheels[0].slipRatio +
        phys.wheels[1].slipRatio +
        phys.wheels[2].slipRatio +
        phys.wheels[3].slipRatio) *
      0.25;

    this.frames.push({
      timeSec: simTimeSec,
      distanceM: phys.totalDistanceM,
      lap,
      speedKmh: phys.speedKmh,
      rpm: phys.rpm,
      gear: phys.gear,
      throttle: phys.throttle,
      brake: phys.brake,
      steering: phys.steerInputSmoothed,
      latG: phys.latG,
      longG: phys.longG,
      engineTempC: phys.engineTempC,
      brakeTempAvgC,
      tyreTempAvgC,
      tyreWearAvg,
      wheelSlipAvg
    });
  }

  public recordSector(lapIdx: number, sectorIdx: 0 | 1 | 2, secTime: number): void {
    while (this.sectorTimes.length <= lapIdx) {
      this.sectorTimes.push([null, null, null]);
    }
    this.sectorTimes[lapIdx][sectorIdx] = secTime;
    const prevBest = this.bestSectors[sectorIdx];
    if (prevBest === null || secTime < prevBest) {
      this.bestSectors[sectorIdx] = secTime;
    }
  }

  public recordLap(lapSec: number): void {
    this.lapTimesSec.push(lapSec);
  }

  /**
   * Analyzes real recorded telemetry frames to provide actionable driving intelligence feedback.
   */
  public generateCoachingTips(phys: VehiclePhysics): string[] {
    const tips: string[] = [];
    if (this.frames.length < 20) {
      return ['Complete at least one timed stint or lap to generate full driving telemetry coaching.'];
    }

    let highSlipCount = 0;
    let heavyBrakeCount = 0;
    let highSteerSpeedCount = 0;
    let overlapPedalCount = 0;
    let maxBrakeTemp = 0;

    for (const f of this.frames) {
      if (f.wheelSlipAvg > 0.78 && f.throttle > 0.7) highSlipCount++;
      if (f.brake > 0.85) heavyBrakeCount++;
      if (Math.abs(f.steering) > 0.82 && f.speedKmh > 110) highSteerSpeedCount++;
      if (f.throttle > 0.35 && f.brake > 0.35) overlapPedalCount++;
      if (f.brakeTempAvgC > maxBrakeTemp) maxBrakeTemp = f.brakeTempAvgC;
    }

    const n = this.frames.length;
    if (highSlipCount / n > 0.14) {
      tips.push(
        `Excessive wheelspin detected (${Math.round((highSlipCount / n) * 100)}% of telemetry samples): squeeze throttle progressively on corner exit or enable Sport Traction Control.`
      );
    }
    if (highSteerSpeedCount / n > 0.08) {
      tips.push(
        'Excessive high-speed steering angle detected: scrubbing front tyres induces understeer—brake earlier before turn-in and use smoother steering inputs.'
      );
    }
    if (overlapPedalCount / n > 0.04) {
      tips.push(
        'Simultaneous throttle and brake overlap recorded: release throttle cleanly before threshold braking to stabilize front weight transfer.'
      );
    }
    if (maxBrakeTemp > 640) {
      tips.push(
        `Peak brake temperature reached ${Math.round(maxBrakeTemp)} °C (fade zone): practice shorter, firmer threshold braking with longer cooling phases on straights.`
      );
    }
    if (this.lapTimesSec.length >= 2) {
      const minLap = Math.min(...this.lapTimesSec);
      const maxLap = Math.max(...this.lapTimesSec);
      if (maxLap - minLap > 3.5) {
        tips.push(
          `Lap-time variance of ${(maxLap - minLap).toFixed(2)} s detected: focus on repeatable braking markers and consistent apex speeds.`
        );
      } else {
        tips.push(
          `Strong lap consistency within ${(maxLap - minLap).toFixed(2)} s spread—try pushing braking points 5–10 m later in Time Trial mode.`
        );
      }
    }
    if (phys.collisionCount > 0) {
      tips.push(
        `${phys.collisionCount} barrier/contact event(s) recorded: leave extra track margin on exit kerbs to preserve suspension alignment and clean-race bonuses.`
      );
    }
    if (tips.length === 0) {
      tips.push('Clean, balanced telemetry trace with controlled slip ratios and well-managed brake/tyre temperatures.');
    }
    return tips;
  }

  public getSummaryStats(): {
    bestLapSec: number | null;
    avgLapSec: number | null;
    slowestLapSec: number | null;
    maxSpeedKmh: number;
    avgSpeedKmh: number;
  } {
    let maxSpeedKmh = 0;
    let sumSpeed = 0;
    for (const f of this.frames) {
      if (f.speedKmh > maxSpeedKmh) maxSpeedKmh = f.speedKmh;
      sumSpeed += f.speedKmh;
    }
    const avgSpeedKmh = this.frames.length > 0 ? sumSpeed / this.frames.length : 0;
    const bestLapSec = this.lapTimesSec.length > 0 ? Math.min(...this.lapTimesSec) : null;
    const slowestLapSec = this.lapTimesSec.length > 0 ? Math.max(...this.lapTimesSec) : null;
    const avgLapSec =
      this.lapTimesSec.length > 0
        ? this.lapTimesSec.reduce((a, b) => a + b, 0) / this.lapTimesSec.length
        : null;
    return { bestLapSec, avgLapSec, slowestLapSec, maxSpeedKmh, avgSpeedKmh };
  }
}

export interface ChartSeriesSpec {
  title: string;
  unit: string;
  color: string;
  getValue: (f: TelemetryFrame) => number;
  minY?: number;
  maxY?: number;
}

export const ANALYTICS_CHARTS: ChartSeriesSpec[] = [
  { title: 'Speed vs Distance', unit: 'km/h', color: '#38bdf8', getValue: (f) => f.speedKmh, minY: 0 },
  { title: 'Engine RPM vs Distance', unit: 'rpm', color: '#f97316', getValue: (f) => f.rpm, minY: 0 },
  { title: 'Throttle Application', unit: '%', color: '#22c55e', getValue: (f) => f.throttle * 100, minY: 0, maxY: 100 },
  { title: 'Brake Application', unit: '%', color: '#ef4444', getValue: (f) => f.brake * 100, minY: 0, maxY: 100 },
  { title: 'Steering Angle Input', unit: '%', color: '#a855f7', getValue: (f) => f.steering * 100, minY: -100, maxY: 100 },
  { title: 'Lateral Acceleration', unit: 'G', color: '#eab308', getValue: (f) => f.latG, minY: -2.2, maxY: 2.2 },
  { title: 'Longitudinal Acceleration', unit: 'G', color: '#14b8a6', getValue: (f) => f.longG, minY: -2.2, maxY: 2.2 },
  { title: 'Tyre Temperature History', unit: '°C', color: '#fb7185', getValue: (f) => f.tyreTempAvgC, minY: 30, maxY: 140 },
  { title: 'Tyre Wear History', unit: '%', color: '#f59e0b', getValue: (f) => f.tyreWearAvg * 100, minY: 0, maxY: 100 },
  { title: 'Brake Temperature History', unit: '°C', color: '#f43f5e', getValue: (f) => f.brakeTempAvgC, minY: 50, maxY: 900 }
];

/**
 * Renders a crisp, motorsport-style telemetry line chart from real recorded session frames.
 */
export function renderTelemetryChart(
  canvas: HTMLCanvasElement,
  frames: TelemetryFrame[],
  spec: ChartSeriesSpec,
  compareFrames?: TelemetryFrame[]
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Background
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, w, h);

  const padL = 46;
  const padR = 14;
  const padT = 24;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  // Title
  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`${spec.title} (${spec.unit})`, padL, 15);

  if (frames.length < 2) {
    ctx.fillStyle = '#6b7280';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('No recorded simulation frames yet — drive a session to populate live telemetry.', padL, h / 2);
    return;
  }

  let minV = spec.minY ?? Infinity;
  let maxV = spec.maxY ?? -Infinity;
  const maxDist = Math.max(
    frames[frames.length - 1].distanceM,
    compareFrames && compareFrames.length > 0 ? compareFrames[compareFrames.length - 1].distanceM : 1,
    1
  );

  for (const f of frames) {
    const v = spec.getValue(f);
    if (spec.minY === undefined && v < minV) minV = v;
    if (spec.maxY === undefined && v > maxV) maxV = v;
  }
  if (maxV <= minV) maxV = minV + 10;

  // Grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#9ca3af';
  ctx.font = '10px monospace';
  for (let g = 0; g <= 4; g++) {
    const frac = g / 4;
    const py = padT + plotH * (1 - frac);
    ctx.beginPath();
    ctx.moveTo(padL, py);
    ctx.lineTo(padL + plotW, py);
    ctx.stroke();
    const val = minV + (maxV - minV) * frac;
    ctx.fillText(val.toFixed(spec.unit === 'G' ? 1 : 0), 4, py + 3);
  }

  // Distance axis labels
  for (let g = 0; g <= 4; g++) {
    const d = (maxDist * g) / 4;
    const px = padL + plotW * (g / 4);
    ctx.fillText(`${Math.round(d)}m`, px - 12, h - 6);
  }

  const drawSeries = (series: TelemetryFrame[], strokeStyle: string, width: number) => {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < series.length; i++) {
      const f = series[i];
      const px = padL + (f.distanceM / maxDist) * plotW;
      const v = spec.getValue(f);
      const normY = (v - minV) / (maxV - minV);
      const py = padT + plotH * (1 - Math.max(0, Math.min(1, normY)));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  };

  if (compareFrames && compareFrames.length > 1) {
    drawSeries(compareFrames, 'rgba(156, 163, 175, 0.55)', 1.5);
  }
  drawSeries(frames, spec.color, 2.0);
}

/**
 * Renders Lap-Time & Sector Comparison Bar Chart from real recorded laps.
 */
export function renderLapComparisonChart(canvas: HTMLCanvasElement, session: SessionRecord): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('Lap Time Comparison (seconds)', 14, 18);

  const laps = session.lapTimesSec;
  if (laps.length === 0) {
    ctx.fillStyle = '#6b7280';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('Complete a full lap to view lap-by-lap timing comparison.', 14, h / 2);
    return;
  }

  const maxLap = Math.max(...laps);
  const minLap = Math.min(...laps);
  const barW = Math.min(54, (w - 40) / Math.max(1, laps.length) - 10);

  laps.forEach((t, idx) => {
    const x = 24 + idx * (barW + 12);
    const barH = Math.max(14, ((t / maxLap) * (h - 60)));
    const y = h - 24 - barH;
    ctx.fillStyle = t === minLap ? '#22c55e' : '#38bdf8';
    ctx.fillRect(x, y, barW, barH);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '10px monospace';
    ctx.fillText(`L${idx + 1}`, x + 6, h - 8);
    ctx.fillText(`${t.toFixed(2)}s`, x, y - 4);
  });
}
