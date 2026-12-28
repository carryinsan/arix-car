import {
  AIDifficulty,
  DamageSeverity,
  GraphicsProfile,
  OpponentSelectionMode,
  RaceConfig,
  RaceMode,
  RaceStanding,
  SessionRecord,
  TimeOfDay,
  TrackId,
  VehicleId,
  WeatherType,
  WheelStyleId
} from '../types';
import { DEFAULT_VEHICLE_SETUP, VEHICLES, VEHICLE_LIST } from '../data/vehicles';
import { TRACKS, TRACK_LIST } from '../data/tracks';
import { GameEngine } from '../game/GameEngine';
import { CHALLENGES, StorageManager } from '../storage/StorageManager';
import { CAMERA_MODES } from '../graphics/CameraManager';
import { ANALYTICS_CHARTS, renderLapComparisonChart, renderTelemetryChart } from '../telemetry/TelemetryRecorder';

type ScreenId =
  | 'MENU'
  | 'GARAGE'
  | 'RACE_SETUP'
  | 'HUD'
  | 'PAUSE'
  | 'RESULTS'
  | 'ANALYTICS'
  | 'RECORDS'
  | 'SETTINGS';

function fmtTime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return m > 0 ? `${m}:${s.toFixed(2).padStart(5, '0')}` : `${s.toFixed(2)}s`;
}

export class UIManager {
  private root: HTMLElement;
  private game: GameEngine;
  private storage: StorageManager;
  private screen: ScreenId = 'MENU';
  private garageTab: 'specs' | 'customize' | 'setup' = 'specs';
  private lastSession: SessionRecord | null = null;
  private selectedAnalyticsIdx = 0;
  private compareAnalyticsIdx = -1;

  private raceConfig: RaceConfig;

  constructor(root: HTMLElement, game: GameEngine, storage: StorageManager) {
    this.root = root;
    this.game = game;
    this.storage = storage;

    this.raceConfig = {
      mode: 'circuit_race',
      playerVehicleId: game.profile.selectedVehicleId,
      trackId: 'apex_gp_circuit',
      opponentCount: 8,
      aiDifficulty: 'NORMAL',
      opponentSelectionMode: 'balanced',
      manualOpponentVehicles: ['bmw_m5_g90', 'porsche_911_gt3rs', 'amg_gt_r', 'amg_gt_63s', 'bugatti_chiron'],
      laps: 3,
      weather: 'clear',
      timeOfDay: 'afternoon',
      damageSeverity: 'light',
      assists: { ...game.profile.assists }
    };

    this.game.input.onPauseToggle = () => {
      if (this.screen === 'HUD') {
        this.game.togglePause();
        this.setScreen('PAUSE');
      } else if (this.screen === 'PAUSE') {
        this.game.togglePause();
        this.setScreen('HUD');
      }
    };

    this.game.onHudTick = (standings) => {
      if (this.screen === 'HUD') this.updateHudValues(standings);
    };

    this.game.onRaceFinished = (record) => {
      this.handleSessionFinished(record);
    };

    this.render();
  }

  private async handleSessionFinished(record: SessionRecord): Promise<void> {
    this.lastSession = record;
    const prof = this.game.profile;
    prof.totalDriveTimeSec += record.telemetry.length * 0.05;
    if (record.opponentCount >= 5) {
      prof.racesCompleted++;
      if (record.finishPosition === 1) prof.victories++;
      if (record.finishPosition <= 3) prof.podiums++;
    }
    if (record.bestLapSec !== null) {
      const prev = prof.trackRecords[record.trackId];
      if (!prev || record.bestLapSec < prev.bestLapSec) {
        prof.trackRecords[record.trackId] = {
          bestLapSec: record.bestLapSec,
          vehicleId: record.vehicleId,
          date: Date.now()
        };
      }
    }
    for (const ch of CHALLENGES) {
      if (!prof.completedChallenges.includes(ch.id) && ch.check(record)) {
        prof.completedChallenges.push(ch.id);
      }
    }
    prof.recentSessions.unshift(record);
    await this.storage.saveProfile(prof);
    this.setScreen('RESULTS');
  }

  public setScreen(screen: ScreenId): void {
    this.screen = screen;
    if (screen === 'MENU' || screen === 'GARAGE') {
      if (this.game.mode !== 'GARAGE') {
        this.game.enterGarage(this.game.profile.selectedVehicleId);
      }
    }
    this.render();
  }

  private launchRace(overrides?: Partial<RaceConfig>): void {
    if (overrides) {
      this.raceConfig = { ...this.raceConfig, ...overrides };
    }
    this.raceConfig.playerVehicleId = this.game.profile.selectedVehicleId;
    this.raceConfig.assists = { ...this.game.profile.assists };
    this.game.startSession(this.raceConfig);
    this.setScreen('HUD');
  }

  public render(): void {
    this.root.innerHTML = '';
    switch (this.screen) {
      case 'MENU':
        this.renderMainMenu();
        break;
      case 'GARAGE':
        this.renderGarage();
        break;
      case 'RACE_SETUP':
        this.renderRaceSetup();
        break;
      case 'HUD':
        this.renderHud();
        break;
      case 'PAUSE':
        this.renderPause();
        break;
      case 'RESULTS':
        this.renderResults();
        break;
      case 'ANALYTICS':
        this.renderAnalytics();
        break;
      case 'RECORDS':
        this.renderRecords();
        break;
      case 'SETTINGS':
        this.renderSettings();
        break;
    }
  }

  // =========================================================
  // 1. MAIN MENU
  // =========================================================
  private renderMainMenu(): void {
    const caps = this.game.caps;
    const car = VEHICLES[this.game.profile.selectedVehicleId];
    const div = document.createElement('div');
    div.className = 'menu-overlay pointer-auto';
    div.innerHTML = `
      <div class="brand-header">
        <h1>PROJECT APEX: ROAD RACING</h1>
        <div class="subtitle">Production-Car Physics Simulator · 5 Road Icons · 5 Environments</div>
      </div>

      <div class="menu-nav">
        <button class="btn btn-primary" id="m-play"><span>Quick Race</span><span>▶</span></button>
        <button class="btn" id="m-garage"><span>Garage & Setup</span><span>${car.manufacturer}</span></button>
        <button class="btn" id="m-setup"><span>Race Setup (5–20 AI)</span><span>⚙</span></button>
        <button class="btn" id="m-testing"><span>Vehicle Testing Facility</span><span>⏱</span></button>
        <button class="btn" id="m-tt"><span>Time Trial</span><span>🏁</span></button>
        <button class="btn" id="m-free"><span>Free Drive</span><span>🛣</span></button>
        <button class="btn" id="m-analytics"><span>Telemetry & Analytics</span><span>📊</span></button>
        <button class="btn" id="m-records"><span>Records & Challenges</span><span>🏆</span></button>
        <button class="btn" id="m-settings"><span>Settings</span><span>🔧</span></button>
      </div>

      <div class="device-badge">
        <span class="badge-chip">${caps.isMobile ? 'Android / Mobile Touch UI' : 'Desktop Keyboard + Gamepad UI'}</span>
        <span class="badge-chip">Renderer: ${this.game.isWebGPU ? 'WebGPU' : 'WebGL2'}</span>
        <span class="badge-chip">Graphics: ${this.game.profile.graphicsProfile}</span>
        <span class="badge-chip">Active Car: ${car.name}</span>
      </div>
    `;
    this.root.appendChild(div);

    div.querySelector('#m-play')!.addEventListener('click', () =>
      this.launchRace({ mode: 'quick_race', trackId: 'apex_gp_circuit', opponentCount: 8, laps: 2 })
    );
    div.querySelector('#m-garage')!.addEventListener('click', () => this.setScreen('GARAGE'));
    div.querySelector('#m-setup')!.addEventListener('click', () => this.setScreen('RACE_SETUP'));
    div.querySelector('#m-testing')!.addEventListener('click', () =>
      this.launchRace({ mode: 'vehicle_testing', trackId: 'apex_proving_grounds', opponentCount: 0, laps: 99 })
    );
    div.querySelector('#m-tt')!.addEventListener('click', () =>
      this.launchRace({ mode: 'time_trial', trackId: this.raceConfig.trackId === 'apex_drag_strip' ? 'apex_gp_circuit' : this.raceConfig.trackId, opponentCount: 0, laps: 99 })
    );
    div.querySelector('#m-free')!.addEventListener('click', () =>
      this.launchRace({ mode: 'free_drive', trackId: 'azure_coast_highway', opponentCount: 0, laps: 99 })
    );
    div.querySelector('#m-analytics')!.addEventListener('click', () => this.setScreen('ANALYTICS'));
    div.querySelector('#m-records')!.addEventListener('click', () => this.setScreen('RECORDS'));
    div.querySelector('#m-settings')!.addEventListener('click', () => this.setScreen('SETTINGS'));
  }

  // =========================================================
  // 2. INTERACTIVE 3D GARAGE & FUNCTIONAL VEHICLE SETUP
  // =========================================================
  private renderGarage(): void {
    const carId = this.game.profile.selectedVehicleId;
    const car = VEHICLES[carId];
    const setup = this.game.profile.vehicleSetups[carId] ?? DEFAULT_VEHICLE_SETUP;
    const v = car.verifiedSpecs;
    const activePaint = this.game.profile.vehiclePaints[carId] ?? car.defaultPaintId;
    const activeWheel = this.game.profile.vehicleWheels[carId] ?? 'sport_multi';

    const shell = document.createElement('div');
    shell.className = 'garage-shell';
    shell.innerHTML = `
      <div class="panel garage-side">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <button class="btn btn-sm" id="g-back">← Menu</button>
          <span style="font-size:11px;color:var(--text-muted);">Drag 3D view to rotate / scroll to zoom</span>
        </div>
        <h3 style="margin:6px 0 8px;color:var(--accent);font-size:13px;">SELECT PRODUCTION CAR</h3>
        <div style="display:flex;flex-direction:column;gap:6px;" id="g-car-list">
          ${VEHICLE_LIST.map(
            (item) => `
            <button class="btn ${item.id === carId ? 'btn-primary' : ''}" data-car="${item.id}" style="text-align:left;">
              <div style="font-weight:700;">${item.name}</div>
              <div style="font-size:11px;opacity:0.85;">${item.verifiedSpecs.powerHp} PS · ${item.verifiedSpecs.drivetrain} · ${item.verifiedSpecs.curbWeightKg} kg</div>
            </button>`
          ).join('')}
        </div>
        <div style="display:flex;gap:6px;margin-top:12px;">
          <button class="btn btn-sm" id="g-ext" style="flex:1;">Exterior View</button>
          <button class="btn btn-sm" id="g-int" style="flex:1;">Interior Cockpit</button>
        </div>
        <button class="btn btn-primary" id="g-race" style="width:100%;margin-top:10px;">Configure Race With This Car →</button>
      </div>

      <div class="panel garage-side">
        <div style="display:flex;gap:6px;margin-bottom:10px;">
          <button class="btn btn-sm ${this.garageTab === 'specs' ? 'btn-primary' : ''}" id="gt-specs" style="flex:1;">Specs</button>
          <button class="btn btn-sm ${this.garageTab === 'customize' ? 'btn-primary' : ''}" id="gt-cust" style="flex:1;">Paint & Wheels</button>
          <button class="btn btn-sm ${this.garageTab === 'setup' ? 'btn-primary' : ''}" id="gt-setup" style="flex:1;">Physics Setup</button>
        </div>

        <div id="g-tab-content">
          ${
            this.garageTab === 'specs'
              ? `
            <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">${car.description}</div>
            <div style="font-size:11px;font-weight:700;color:var(--accent);margin:8px 0 4px;">VERIFIED MANUFACTURER DATA</div>
            <div class="spec-row"><span>Engine</span><span>${v.engineType}</span></div>
            <div class="spec-row"><span>Power</span><span>${v.powerHp} PS (${v.powerKw} kW)</span></div>
            <div class="spec-row"><span>Torque</span><span>${v.torqueNm} Nm</span></div>
            <div class="spec-row"><span>Redline</span><span>${v.maxRpm} RPM</span></div>
            <div class="spec-row"><span>Gearbox</span><span>${v.transmission}</span></div>
            <div class="spec-row"><span>Drivetrain</span><span>${v.drivetrain}</span></div>
            <div class="spec-row"><span>Curb Weight</span><span>${v.curbWeightKg} kg</span></div>
            <div class="spec-row"><span>Wheelbase</span><span>${v.wheelbaseMm} mm</span></div>
            <div class="spec-row"><span>Tyres (F/R)</span><span>${v.frontTyre} / ${v.rearTyre}</span></div>
            <div class="spec-row"><span>0–100 km/h (Claimed)</span><span>${v.claimed0to100s} s</span></div>
            <div class="spec-row"><span>Top Speed (Claimed)</span><span>${v.claimedTopSpeedKmh} km/h</span></div>
            <div style="font-size:10px;color:var(--text-muted);margin-top:6px;">Source: ${v.sourceNote}</div>
            <div style="font-size:11px;font-weight:700;color:var(--accent-warn);margin:10px 0 4px;">ESTIMATED SIM PARAMETERS</div>
            <div class="spec-row"><span>Weight Dist (F/R)</span><span>${Math.round(car.simParams.weightDistributionFront * 100)}% / ${Math.round((1 - car.simParams.weightDistributionFront) * 100)}%</span></div>
            <div class="spec-row"><span>Aero Drag Cd</span><span>${car.simParams.dragCoefficient}</span></div>
            <div class="spec-row"><span>Peak Dry Tyre μ</span><span>${car.simParams.tyrePeakMuDry.toFixed(2)}</span></div>
          `
              : this.garageTab === 'customize'
              ? `
            <div class="form-row">
              <label><span>Factory Paint Finish</span></label>
              <div class="swatch-row">
                ${car.paints
                  .map(
                    (pt) => `<div class="swatch ${pt.id === activePaint ? 'active' : ''}" data-paint="${pt.id}" title="${pt.name}" style="background:${pt.hex};"></div>`
                  )
                  .join('')}
              </div>
            </div>
            <div class="form-row" style="margin-top:12px;">
              <label><span>Wheel Style</span></label>
              <select id="g-wheel-sel">
                <option value="sport_multi" ${activeWheel === 'sport_multi' ? 'selected' : ''}>Sport Multi-Spoke Silver</option>
                <option value="forged_mesh" ${activeWheel === 'forged_mesh' ? 'selected' : ''}>Forged Motorsport Gold-Bronze</option>
                <option value="aero_blade" ${activeWheel === 'aero_blade' ? 'selected' : ''}>Aero Carbon-Satin Black</option>
              </select>
            </div>
            <div class="card" style="margin-top:12px;">
              <h3>Vehicle Condition</h3>
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">All mechanical systems reset to 100% factory condition before each session.</div>
              <button class="btn btn-sm" id="g-repair">Reset Setup & Repair Car</button>
            </div>
          `
              : `
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:8px;">Every slider directly modifies the 120 Hz vehicle physics simulation.</div>
            ${this.sliderHtml('s-pf', 'Front Tyre Pressure (bar)', 1.8, 2.8, 0.05, setup.tyrePressureFrontBar)}
            ${this.sliderHtml('s-pr', 'Rear Tyre Pressure (bar)', 1.8, 2.8, 0.05, setup.tyrePressureRearBar)}
            ${this.sliderHtml('s-cf', 'Front Camber (deg)', -3.5, 0, 0.1, setup.camberFrontDeg)}
            ${this.sliderHtml('s-cr', 'Rear Camber (deg)', -3.0, 0, 0.1, setup.camberRearDeg)}
            ${this.sliderHtml('s-spr', 'Spring Stiffness Scale', 0.7, 1.4, 0.05, setup.springStiffnessScale)}
            ${this.sliderHtml('s-dmp', 'Damper Rate Scale', 0.7, 1.4, 0.05, setup.damperScale)}
            ${this.sliderHtml('s-rh', 'Ride Height Offset (mm)', -15, 15, 1, setup.rideHeightOffsetMm)}
            ${this.sliderHtml('s-arb', 'Anti-Roll Bar Scale', 0.7, 1.4, 0.05, setup.antiRollScale)}
            ${this.sliderHtml('s-bb', 'Front Brake Bias', 0.50, 0.72, 0.01, setup.brakeBiasFront)}
            ${this.sliderHtml('s-fd', 'Final Drive Ratio Scale', 0.85, 1.15, 0.01, setup.finalDriveScale)}
            ${this.sliderHtml('s-aero', 'Aero Downforce Scale', 0.6, 1.3, 0.05, setup.aeroDownforceScale)}
          `
          }
        </div>
      </div>
    `;
    this.root.appendChild(shell);

    shell.querySelector('#g-back')!.addEventListener('click', () => this.setScreen('MENU'));
    shell.querySelector('#g-race')!.addEventListener('click', () => this.setScreen('RACE_SETUP'));
    shell.querySelector('#g-ext')!.addEventListener('click', () => this.game.setGarageCameraView('exterior'));
    shell.querySelector('#g-int')!.addEventListener('click', () => this.game.setGarageCameraView('interior'));
    shell.querySelector('#gt-specs')!.addEventListener('click', () => { this.garageTab = 'specs'; this.render(); });
    shell.querySelector('#gt-cust')!.addEventListener('click', () => { this.garageTab = 'customize'; this.render(); });
    shell.querySelector('#gt-setup')!.addEventListener('click', () => { this.garageTab = 'setup'; this.render(); });

    shell.querySelectorAll('[data-car]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = (el as HTMLElement).dataset.car as VehicleId;
        this.game.profile.selectedVehicleId = id;
        this.storage.saveProfile(this.game.profile);
        this.game.enterGarage(id);
        this.render();
      });
    });

    shell.querySelectorAll('[data-paint]').forEach((el) => {
      el.addEventListener('click', () => {
        const pid = (el as HTMLElement).dataset.paint!;
        this.game.profile.vehiclePaints[carId] = pid;
        this.storage.saveProfile(this.game.profile);
        this.game.enterGarage(carId);
        this.render();
      });
    });

    const wheelSel = shell.querySelector('#g-wheel-sel') as HTMLSelectElement | null;
    wheelSel?.addEventListener('change', () => {
      this.game.profile.vehicleWheels[carId] = wheelSel.value as WheelStyleId;
      this.storage.saveProfile(this.game.profile);
      this.game.enterGarage(carId);
    });

    shell.querySelector('#g-repair')?.addEventListener('click', () => {
      this.game.profile.vehicleSetups[carId] = { ...DEFAULT_VEHICLE_SETUP };
      this.storage.saveProfile(this.game.profile);
      this.render();
    });

    const bindSetup = (id: string, key: keyof typeof setup) => {
      const inp = shell.querySelector(`#${id}`) as HTMLInputElement | null;
      inp?.addEventListener('input', () => {
        (this.game.profile.vehicleSetups[carId] as unknown as Record<string, number>)[key] = parseFloat(inp.value);
        const lbl = shell.querySelector(`#${id}-val`);
        if (lbl) lbl.textContent = inp.value;
        this.storage.saveProfile(this.game.profile);
      });
    };
    bindSetup('s-pf', 'tyrePressureFrontBar');
    bindSetup('s-pr', 'tyrePressureRearBar');
    bindSetup('s-cf', 'camberFrontDeg');
    bindSetup('s-cr', 'camberRearDeg');
    bindSetup('s-spr', 'springStiffnessScale');
    bindSetup('s-dmp', 'damperScale');
    bindSetup('s-rh', 'rideHeightOffsetMm');
    bindSetup('s-arb', 'antiRollScale');
    bindSetup('s-bb', 'brakeBiasFront');
    bindSetup('s-fd', 'finalDriveScale');
    bindSetup('s-aero', 'aeroDownforceScale');
  }

  private sliderHtml(id: string, label: string, min: number, max: number, step: number, val: number): string {
    return `
      <div class="form-row">
        <label><span>${label}</span><span id="${id}-val">${val}</span></label>
        <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}" />
      </div>
    `;
  }

  // =========================================================
  // 3. RACE CUSTOMISATION SCREEN
  // =========================================================
  private renderRaceSetup(): void {
    const cfg = this.raceConfig;
    const assists = this.game.profile.assists;
    const shell = document.createElement('div');
    shell.className = 'screen-shell panel pointer-auto';
    shell.innerHTML = `
      <div class="screen-topbar">
        <h2>RACE CONFIGURATION</h2>
        <div style="display:flex;gap:8px;">
          <button class="btn" id="rs-back">← Back</button>
          <button class="btn btn-primary" id="rs-start">START RACE ▶</button>
        </div>
      </div>
      <div class="screen-body">
        <div class="grid-3">
          <div class="card">
            <h3>Event & Track</h3>
            <div class="form-row">
              <label>Race Mode</label>
              <select id="rs-mode">
                <option value="circuit_race" ${cfg.mode === 'circuit_race' ? 'selected' : ''}>Circuit Race</option>
                <option value="quick_race" ${cfg.mode === 'quick_race' ? 'selected' : ''}>Quick Race</option>
                <option value="sprint_race" ${cfg.mode === 'sprint_race' ? 'selected' : ''}>Sprint Race (1 Lap)</option>
                <option value="drag_race" ${cfg.mode === 'drag_race' ? 'selected' : ''}>Drag Race (1/4 Mile)</option>
                <option value="time_trial" ${cfg.mode === 'time_trial' ? 'selected' : ''}>Time Trial (Solo)</option>
                <option value="free_drive" ${cfg.mode === 'free_drive' ? 'selected' : ''}>Free Drive</option>
                <option value="vehicle_testing" ${cfg.mode === 'vehicle_testing' ? 'selected' : ''}>Vehicle Testing Facility</option>
              </select>
            </div>
            <div class="form-row">
              <label>Player Vehicle</label>
              <select id="rs-car">
                ${VEHICLE_LIST.map((c) => `<option value="${c.id}" ${this.game.profile.selectedVehicleId === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
              </select>
            </div>
            <div class="form-row">
              <label>Racing Environment</label>
              <select id="rs-track">
                ${TRACK_LIST.map((t) => `<option value="${t.id}" ${cfg.trackId === t.id ? 'selected' : ''}>${t.name} (${(t.lengthMeters / 1000).toFixed(1)} km)</option>`).join('')}
              </select>
            </div>
            <div class="form-row">
              <label><span>Lap Count</span><span id="rs-laps-val">${cfg.laps}</span></label>
              <input type="range" id="rs-laps" min="1" max="10" step="1" value="${cfg.laps}" />
            </div>
          </div>

          <div class="card">
            <h3>AI Opponents (5 to 20)</h3>
            <div class="form-row">
              <label><span>AI Grid Size</span><span id="rs-ai-val">${cfg.opponentCount} Opponents</span></label>
              <input type="range" id="rs-ai-cnt" min="5" max="20" step="1" value="${cfg.opponentCount}" />
            </div>
            <div class="form-row">
              <label>AI Difficulty (Real Physics Behavior)</label>
              <select id="rs-diff">
                <option value="BASIC" ${cfg.aiDifficulty === 'BASIC' ? 'selected' : ''}>BASIC — Conservative, Forgiving</option>
                <option value="NORMAL" ${cfg.aiDifficulty === 'NORMAL' ? 'selected' : ''}>NORMAL — Competent, Competitive</option>
                <option value="ADVANCED" ${cfg.aiDifficulty === 'ADVANCED' ? 'selected' : ''}>ADVANCED — Precise Lines & Wet Skill</option>
              </select>
            </div>
            <div class="form-row">
              <label>Opponent Car Selection</label>
              <select id="rs-opp-mode">
                <option value="balanced" ${cfg.opponentSelectionMode === 'balanced' ? 'selected' : ''}>Balanced Class Selection</option>
                <option value="random" ${cfg.opponentSelectionMode === 'random' ? 'selected' : ''}>Random Production Cars</option>
                <option value="manual" ${cfg.opponentSelectionMode === 'manual' ? 'selected' : ''}>Manual Roster Selection</option>
              </select>
            </div>
            ${
              cfg.opponentSelectionMode === 'manual'
                ? `<div class="form-row">
                    <label>Manual AI Car Pool (Ctrl/Tap to multi-select)</label>
                    <select id="rs-manual-cars" multiple size="5">
                      ${VEHICLE_LIST.map((c) => `<option value="${c.id}" ${cfg.manualOpponentVehicles.includes(c.id) ? 'selected' : ''}>${c.name}</option>`).join('')}
                    </select>
                  </div>`
                : ''
            }
          </div>

          <div class="card">
            <h3>Weather, Time & Assists</h3>
            <div class="form-row">
              <label>Weather (Affects Tyre Grip & Visibility)</label>
              <select id="rs-weather">
                <option value="clear" ${cfg.weather === 'clear' ? 'selected' : ''}>Clear Dry</option>
                <option value="cloudy" ${cfg.weather === 'cloudy' ? 'selected' : ''}>Cloudy</option>
                <option value="light_rain" ${cfg.weather === 'light_rain' ? 'selected' : ''}>Light Rain (Wet Surface)</option>
                <option value="heavy_rain" ${cfg.weather === 'heavy_rain' ? 'selected' : ''}>Heavy Rain (Low Grip + Spray)</option>
                <option value="fog" ${cfg.weather === 'fog' ? 'selected' : ''}>Dense Fog</option>
              </select>
            </div>
            <div class="form-row">
              <label>Time of Day</label>
              <select id="rs-time">
                <option value="early_morning" ${cfg.timeOfDay === 'early_morning' ? 'selected' : ''}>Early Morning</option>
                <option value="morning" ${cfg.timeOfDay === 'morning' ? 'selected' : ''}>Morning</option>
                <option value="afternoon" ${cfg.timeOfDay === 'afternoon' ? 'selected' : ''}>Afternoon</option>
                <option value="sunset" ${cfg.timeOfDay === 'sunset' ? 'selected' : ''}>Sunset</option>
                <option value="night" ${cfg.timeOfDay === 'night' ? 'selected' : ''}>Night (Headlights Active)</option>
              </select>
            </div>
            <div class="form-row">
              <label>Mechanical Damage</label>
              <select id="rs-dmg">
                <option value="off" ${cfg.damageSeverity === 'off' ? 'selected' : ''}>Off</option>
                <option value="light" ${cfg.damageSeverity === 'light' ? 'selected' : ''}>Light</option>
                <option value="realistic" ${cfg.damageSeverity === 'realistic' ? 'selected' : ''}>Realistic (Affects Handling & Steering)</option>
              </select>
            </div>
            <div class="form-row">
              <label>Transmission Mode</label>
              <select id="rs-trans">
                <option value="auto" ${assists.automaticTransmission ? 'selected' : ''}>Automatic Gearbox</option>
                <option value="manual" ${!assists.automaticTransmission ? 'selected' : ''}>Manual Gearbox (E / Q or Paddles)</option>
              </select>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px;margin-top:6px;">
              <label><input type="checkbox" id="a-abs" ${assists.abs ? 'checked' : ''} /> ABS</label>
              <label><input type="checkbox" id="a-tc" ${assists.tractionControl > 0 ? 'checked' : ''} /> Traction Ctrl</label>
              <label><input type="checkbox" id="a-esc" ${assists.stabilityControl ? 'checked' : ''} /> Stability Ctrl</label>
              <label><input type="checkbox" id="a-rl" ${assists.racingLine ? 'checked' : ''} /> Racing Line</label>
              <label><input type="checkbox" id="a-ba" ${assists.brakingAssist ? 'checked' : ''} /> Brake Assist</label>
              <label><input type="checkbox" id="a-sa" ${assists.steeringAssist > 0 ? 'checked' : ''} /> Steer Assist</label>
            </div>
          </div>
        </div>
      </div>
    `;
    this.root.appendChild(shell);

    shell.querySelector('#rs-back')!.addEventListener('click', () => this.setScreen('MENU'));
    shell.querySelector('#rs-start')!.addEventListener('click', () => this.launchRace());

    (shell.querySelector('#rs-mode') as HTMLSelectElement).addEventListener('change', (e) => {
      cfg.mode = (e.target as HTMLSelectElement).value as RaceMode;
      if (cfg.mode === 'drag_race') cfg.trackId = 'apex_drag_strip';
      if (cfg.mode === 'vehicle_testing') cfg.trackId = 'apex_proving_grounds';
      this.render();
    });
    (shell.querySelector('#rs-car') as HTMLSelectElement).addEventListener('change', (e) => {
      this.game.profile.selectedVehicleId = (e.target as HTMLSelectElement).value as VehicleId;
      this.storage.saveProfile(this.game.profile);
    });
    (shell.querySelector('#rs-track') as HTMLSelectElement).addEventListener('change', (e) => {
      cfg.trackId = (e.target as HTMLSelectElement).value as TrackId;
    });
    (shell.querySelector('#rs-laps') as HTMLInputElement).addEventListener('input', (e) => {
      cfg.laps = parseInt((e.target as HTMLInputElement).value, 10);
      shell.querySelector('#rs-laps-val')!.textContent = String(cfg.laps);
    });
    (shell.querySelector('#rs-ai-cnt') as HTMLInputElement).addEventListener('input', (e) => {
      cfg.opponentCount = parseInt((e.target as HTMLInputElement).value, 10);
      shell.querySelector('#rs-ai-val')!.textContent = `${cfg.opponentCount} Opponents`;
    });
    (shell.querySelector('#rs-diff') as HTMLSelectElement).addEventListener('change', (e) => {
      cfg.aiDifficulty = (e.target as HTMLSelectElement).value as AIDifficulty;
    });
    (shell.querySelector('#rs-opp-mode') as HTMLSelectElement).addEventListener('change', (e) => {
      cfg.opponentSelectionMode = (e.target as HTMLSelectElement).value as OpponentSelectionMode;
      this.render();
    });
    const manualSel = shell.querySelector('#rs-manual-cars') as HTMLSelectElement | null;
    manualSel?.addEventListener('change', () => {
      const selected = Array.from(manualSel.selectedOptions).map((o) => o.value as VehicleId);
      if (selected.length > 0) cfg.manualOpponentVehicles = selected;
    });
    (shell.querySelector('#rs-weather') as HTMLSelectElement).addEventListener('change', (e) => {
      cfg.weather = (e.target as HTMLSelectElement).value as WeatherType;
    });
    (shell.querySelector('#rs-time') as HTMLSelectElement).addEventListener('change', (e) => {
      cfg.timeOfDay = (e.target as HTMLSelectElement).value as TimeOfDay;
    });
    (shell.querySelector('#rs-dmg') as HTMLSelectElement).addEventListener('change', (e) => {
      cfg.damageSeverity = (e.target as HTMLSelectElement).value as DamageSeverity;
    });
    (shell.querySelector('#rs-trans') as HTMLSelectElement).addEventListener('change', (e) => {
      assists.automaticTransmission = (e.target as HTMLSelectElement).value === 'auto';
      this.storage.saveProfile(this.game.profile);
    });
    (shell.querySelector('#a-abs') as HTMLInputElement).addEventListener('change', (e) => {
      assists.abs = (e.target as HTMLInputElement).checked;
      this.storage.saveProfile(this.game.profile);
    });
    (shell.querySelector('#a-tc') as HTMLInputElement).addEventListener('change', (e) => {
      assists.tractionControl = (e.target as HTMLInputElement).checked ? 1 : 0;
      this.storage.saveProfile(this.game.profile);
    });
    (shell.querySelector('#a-esc') as HTMLInputElement).addEventListener('change', (e) => {
      assists.stabilityControl = (e.target as HTMLInputElement).checked;
      this.storage.saveProfile(this.game.profile);
    });
    (shell.querySelector('#a-rl') as HTMLInputElement).addEventListener('change', (e) => {
      assists.racingLine = (e.target as HTMLInputElement).checked;
      this.storage.saveProfile(this.game.profile);
    });
    (shell.querySelector('#a-ba') as HTMLInputElement).addEventListener('change', (e) => {
      assists.brakingAssist = (e.target as HTMLInputElement).checked;
      this.storage.saveProfile(this.game.profile);
    });
    (shell.querySelector('#a-sa') as HTMLInputElement).addEventListener('change', (e) => {
      assists.steeringAssist = (e.target as HTMLInputElement).checked ? 0.15 : 0;
      this.storage.saveProfile(this.game.profile);
    });
  }

  // =========================================================
  // 4. LIVE RACING HUD (+ DEDICATED ANDROID MOBILE CONTROLS)
  // =========================================================
  private renderHud(): void {
    const isMobile = this.game.caps.isMobile;
    const cfg = this.game.activeRaceConfig!;
    const cs = this.game.profile.controlSettings;

    const hud = document.createElement('div');
    hud.className = 'hud-layer';
    hud.innerHTML = `
      <div class="hud-top">
        <div class="hud-box">
          <div style="font-weight:800;font-size:15px;" id="h-pos">POS 1 / ${this.game.racers.length}</div>
          <div id="h-lap" style="color:var(--text-muted);">LAP 1 / ${cfg.laps}</div>
          <div id="h-time" style="font-family:monospace;">00:00.00</div>
          <div id="h-gap" style="font-size:11px;color:var(--accent);"></div>
        </div>

        <div class="hud-box" id="h-test-box" style="${cfg.mode === 'vehicle_testing' || cfg.mode === 'drag_race' ? '' : 'display:none;'}">
          <div style="font-weight:700;color:var(--accent);font-size:11px;">LIVE PERFORMANCE TELEMETRY</div>
          <div id="h-perf-lines" style="font-family:monospace;font-size:11px;"></div>
        </div>

        <div class="hud-box pointer-auto" style="display:flex;gap:6px;align-items:center;">
          <span id="h-fps" style="font-family:monospace;color:var(--text-muted);font-size:11px;">60 FPS</span>
          <button class="btn btn-sm" id="h-cam">Cam (V)</button>
          <button class="btn btn-sm" id="h-finish">Finish & Data</button>
          <button class="btn btn-sm" id="h-pause">❚❚</button>
        </div>
      </div>

      <div class="countdown-banner" id="h-countdown"></div>

      <div class="hud-bottom">
        <div class="hud-box" style="min-width:195px;${isMobile ? 'margin-bottom:118px;' : ''}">
          <div style="font-size:11px;color:var(--accent);font-weight:700;" id="h-cam-name">6. Close Chase</div>
          <div id="h-gforce" style="font-family:monospace;font-size:11px;">Lat: 0.00G · Long: 0.00G</div>
          <div id="h-temps" style="font-family:monospace;font-size:11px;color:var(--text-muted);">Tyre: 55°C · Brake: 110°C</div>
          <div id="h-wear" style="font-family:monospace;font-size:11px;color:var(--text-muted);">Wear: 0% · Eng: 86°C</div>
          <div id="h-assists" style="font-size:10px;color:var(--accent-warn);margin-top:2px;"></div>
        </div>

        <div class="hud-box speedo-cluster" style="${isMobile ? 'margin-bottom:118px;' : ''}">
          <div>
            <span class="speed-big" id="h-speed">0</span>
            <span style="font-size:12px;color:var(--text-muted);">km/h</span>
            <span class="gear-pill" id="h-gear">1</span>
          </div>
          <div style="font-size:11px;color:var(--text-muted);" id="h-mph-rpm">0 mph · 950 RPM</div>
          <div class="rpm-bar-wrap"><div class="rpm-bar-fill" id="h-rpm-bar"></div></div>
          <div class="pedal-bars">
            <div class="pedal-track"><div id="h-thr-bar" style="height:100%;width:0%;background:#22c55e;"></div></div>
            <div class="pedal-track"><div id="h-brk-bar" style="height:100%;width:0%;background:#ef4444;"></div></div>
          </div>
        </div>
      </div>
    `;
    this.root.appendChild(hud);

    hud.querySelector('#h-cam')!.addEventListener('click', () => {
      this.game.input.onCameraToggle?.();
    });
    hud.querySelector('#h-pause')!.addEventListener('click', () => {
      this.game.togglePause();
      this.setScreen('PAUSE');
    });
    hud.querySelector('#h-finish')!.addEventListener('click', () => {
      this.game.finishCurrentSessionEarly();
    });

    // Dedicated Android Mobile Controls (NEVER rendered on Desktop!)
    if (isMobile) {
      const scale = cs.mobileButtonScale;
      const bw = Math.round(74 * scale);
      const bh = Math.round(68 * scale);
      const mc = document.createElement('div');
      mc.className = 'mobile-controls';
      mc.style.opacity = String(cs.mobileButtonOpacity);

      const steerHtml =
        cs.mobileControlMode === 'wheel'
          ? `<div class="touch-btn" id="mb-wheel" style="left:16px;bottom:16px;width:136px;height:136px;border-radius:50%;font-size:12px;">STEER WHEEL</div>`
          : cs.mobileControlMode === 'tilt'
          ? `<div class="touch-btn" style="left:16px;bottom:20px;width:130px;height:44px;font-size:11px;pointer-events:none;">TILT STEER ON</div>`
          : `<div class="touch-btn" id="mb-left" style="left:16px;bottom:18px;width:${bw}px;height:${bh}px;">◀</div>
             <div class="touch-btn" id="mb-right" style="left:${24 + bw}px;bottom:18px;width:${bw}px;height:${bh}px;">▶</div>`;

      mc.innerHTML = `
        ${steerHtml}
        <div class="touch-btn" id="mb-gas" style="right:16px;bottom:18px;width:${bw}px;height:${Math.round(bh * 1.25)}px;border-color:#22c55e;">GAS</div>
        <div class="touch-btn" id="mb-brake" style="right:${26 + bw}px;bottom:18px;width:${bw}px;height:${bh}px;border-color:#ef4444;">BRK</div>
        <div class="touch-btn" id="mb-hb" style="right:${26 + bw}px;bottom:${26 + bh}px;width:${bw}px;height:38px;font-size:12px;">H-BRK</div>
        ${
          !this.game.profile.assists.automaticTransmission
            ? `<div class="touch-btn" id="mb-gup" style="right:16px;bottom:${30 + Math.round(bh * 1.25)}px;width:54px;height:40px;font-size:13px;">G+</div>
               <div class="touch-btn" id="mb-gdn" style="right:76px;bottom:${30 + Math.round(bh * 1.25)}px;width:54px;height:40px;font-size:13px;">G-</div>`
            : ''
        }
      `;
      this.root.appendChild(mc);

      const bindTouch = (id: string, key: 'left' | 'right' | 'throttle' | 'brake' | 'handbrake') => {
        const el = mc.querySelector(`#${id}`);
        if (!el) return;
        const onDown = (e: Event) => { e.preventDefault(); this.game.input.setTouchButton(key, true); };
        const onUp = (e: Event) => { e.preventDefault(); this.game.input.setTouchButton(key, false); };
        el.addEventListener('pointerdown', onDown);
        el.addEventListener('pointerup', onUp);
        el.addEventListener('pointercancel', onUp);
        el.addEventListener('pointerleave', onUp);
      };
      bindTouch('mb-left', 'left');
      bindTouch('mb-right', 'right');
      bindTouch('mb-gas', 'throttle');
      bindTouch('mb-brake', 'brake');
      bindTouch('mb-hb', 'handbrake');

      const wheelEl = mc.querySelector('#mb-wheel') as HTMLElement | null;
      if (wheelEl) {
        let dragging = false;
        wheelEl.addEventListener('pointerdown', (e) => { dragging = true; e.preventDefault(); });
        window.addEventListener('pointermove', (e) => {
          if (!dragging) return;
          const rect = wheelEl.getBoundingClientRect();
          const cx = rect.left + rect.width * 0.5;
          const val = Math.max(-1, Math.min(1, (e.clientX - cx) / (rect.width * 0.5)));
          this.game.input.setVirtualWheelSteer(val);
          wheelEl.style.transform = `rotate(${val * 70}deg)`;
        });
        window.addEventListener('pointerup', () => {
          if (!dragging) return;
          dragging = false;
          this.game.input.setVirtualWheelSteer(0);
          wheelEl.style.transform = 'rotate(0deg)';
        });
      }

      mc.querySelector('#mb-gup')?.addEventListener('pointerdown', () => this.game.input.triggerShiftUp());
      mc.querySelector('#mb-gdn')?.addEventListener('pointerdown', () => this.game.input.triggerShiftDown());
      this.game.input.enableTiltSteering(cs.mobileControlMode === 'tilt');
    }
  }

  private updateHudValues(standings: RaceStanding[]): void {
    const pEnt = this.game.playerEntity;
    if (!pEnt) return;
    const p = pEnt.physics;
    const cfg = this.game.activeRaceConfig!;
    const pStand = standings.find((s) => s.isPlayer);

    const setTxt = (id: string, txt: string) => {
      const el = this.root.querySelector(`#${id}`);
      if (el) el.textContent = txt;
    };

    setTxt('h-pos', `POS ${pStand?.position ?? 1} / ${standings.length}`);
    setTxt('h-lap', cfg.mode === 'drag_race' ? 'QUARTER MILE (402m)' : `LAP ${pEnt.lap} / ${cfg.laps > 50 ? '∞' : cfg.laps}`);
    setTxt('h-time', fmtTime(this.game.simTimeSec));
    setTxt('h-gap', pStand && pStand.position > 1 ? `Gap to P1: +${pStand.gapToLeaderSec.toFixed(2)}s` : 'LEADER');
    setTxt('h-fps', `${this.game.fps} FPS`);
    setTxt('h-speed', String(Math.round(p.speedKmh)));
    setTxt('h-gear', p.gear === 0 ? 'R' : String(p.gear));
    setTxt('h-mph-rpm', `${Math.round(p.speedMph)} mph · ${Math.round(p.rpm)} RPM`);

    const camObj = CAMERA_MODES.find((c) => c.id === this.game.profile.cameraSettings.activeMode);
    setTxt('h-cam-name', camObj?.label ?? 'Chase');

    setTxt('h-gforce', `Lat: ${p.latG.toFixed(2)}G · Long: ${p.longG.toFixed(2)}G`);
    const avgTyreT = (p.wheels[0].temperatureC + p.wheels[1].temperatureC + p.wheels[2].temperatureC + p.wheels[3].temperatureC) * 0.25;
    const avgBrkT = (p.wheels[0].brakeTempC + p.wheels[1].brakeTempC + p.wheels[2].brakeTempC + p.wheels[3].brakeTempC) * 0.25;
    const avgWear = (p.wheels[0].wear + p.wheels[1].wear + p.wheels[2].wear + p.wheels[3].wear) * 25;
    setTxt('h-temps', `Tyre: ${Math.round(avgTyreT)}°C · Brake: ${Math.round(avgBrkT)}°C`);
    setTxt('h-wear', `Wear: ${avgWear.toFixed(1)}% · Eng: ${Math.round(p.engineTempC)}°C · Dmg: ${Math.round((1 - p.damage.aeroBodyHealth) * 100)}%`);

    const flags: string[] = [];
    if (p.absActive) flags.push('ABS');
    if (p.tcActive) flags.push('TC');
    if (p.escActive) flags.push('ESC');
    if (!p.onRoad) flags.push('OFF-TRACK');
    setTxt('h-assists', flags.join(' · '));

    const rpmBar = this.root.querySelector('#h-rpm-bar') as HTMLElement | null;
    if (rpmBar) rpmBar.style.width = `${Math.min(100, (p.rpm / p.spec.verifiedSpecs.maxRpm) * 100)}%`;
    const thrBar = this.root.querySelector('#h-thr-bar') as HTMLElement | null;
    if (thrBar) thrBar.style.width = `${Math.round(p.throttle * 100)}%`;
    const brkBar = this.root.querySelector('#h-brk-bar') as HTMLElement | null;
    if (brkBar) brkBar.style.width = `${Math.round(p.brake * 100)}%`;

    const cdEl = this.root.querySelector('#h-countdown');
    if (cdEl) {
      cdEl.textContent = this.game.countdownSec > 0 ? String(Math.ceil(this.game.countdownSec)) : '';
    }

    const perfEl = this.root.querySelector('#h-perf-lines');
    if (perfEl && (cfg.mode === 'vehicle_testing' || cfg.mode === 'drag_race')) {
      const m = p.perf;
      perfEl.textContent = `0-60: ${fmtTime(m.time0to60)} | 0-100: ${fmtTime(m.time0to100)} | 0-200: ${fmtTime(m.time0to200)} | 1/4mi: ${fmtTime(m.quarterMileTime)} | 100-0: ${m.braking100to0M ? m.braking100to0M.toFixed(1) + 'm' : '—'} | Top: ${Math.round(m.topSpeedKmh)} km/h`;
    }
  }

  // =========================================================
  // 5. PAUSE OVERLAY
  // =========================================================
  private renderPause(): void {
    const div = document.createElement('div');
    div.className = 'screen-shell panel pointer-auto';
    div.style.maxWidth = '420px';
    div.style.margin = 'auto';
    div.style.height = 'auto';
    div.style.padding = '22px';
    div.innerHTML = `
      <h2 style="margin:0 0 14px;text-align:center;">PAUSED</h2>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button class="btn btn-primary" id="p-resume">Resume Driving</button>
        <button class="btn" id="p-restart">Restart Session</button>
        <button class="btn" id="p-replay">Watch Instant Replay</button>
        <button class="btn" id="p-finish">Finish & Open Telemetry</button>
        <button class="btn btn-danger" id="p-quit">Return to Main Menu</button>
      </div>
    `;
    this.root.appendChild(div);

    div.querySelector('#p-resume')!.addEventListener('click', () => {
      this.game.togglePause();
      this.setScreen('HUD');
    });
    div.querySelector('#p-restart')!.addEventListener('click', () => this.launchRace());
    div.querySelector('#p-replay')!.addEventListener('click', () => {
      this.game.startReplay();
      this.setScreen('HUD');
    });
    div.querySelector('#p-finish')!.addEventListener('click', () => {
      this.game.finishCurrentSessionEarly();
    });
    div.querySelector('#p-quit')!.addEventListener('click', () => this.setScreen('MENU'));
  }

  // =========================================================
  // 6. POST-RACE RESULTS & PERFORMANCE REPORT
  // =========================================================
  private renderResults(): void {
    const rec = this.lastSession;
    if (!rec) {
      this.setScreen('MENU');
      return;
    }
    const car = VEHICLES[rec.vehicleId];
    const m = rec.testMetrics;

    const shell = document.createElement('div');
    shell.className = 'screen-shell panel pointer-auto';
    shell.innerHTML = `
      <div class="screen-topbar">
        <h2>SESSION RESULTS — ${rec.trackName.toUpperCase()}</h2>
        <div style="display:flex;gap:8px;">
          <button class="btn" id="r-replay">Replay</button>
          <button class="btn btn-primary" id="r-analytics">Full Telemetry Charts →</button>
          <button class="btn" id="r-garage">Garage</button>
          <button class="btn" id="r-menu">Main Menu</button>
        </div>
      </div>
      <div class="screen-body">
        <div class="grid-3">
          <div class="card">
            <h3>Classification</h3>
            <div class="spec-row"><span>Position</span><span>P${rec.finishPosition} / ${rec.standings.length}</span></div>
            <div class="spec-row"><span>Vehicle</span><span>${rec.vehicleName}</span></div>
            <div class="spec-row"><span>Best Lap</span><span>${fmtTime(rec.bestLapSec)}</span></div>
            <div class="spec-row"><span>Average Lap</span><span>${fmtTime(rec.avgLapSec)}</span></div>
            <div class="spec-row"><span>Slowest Lap</span><span>${fmtTime(rec.slowestLapSec)}</span></div>
            <div class="spec-row"><span>Best Sectors (S1/S2/S3)</span><span>${fmtTime(rec.sectorBestSec[0])} / ${fmtTime(rec.sectorBestSec[1])} / ${fmtTime(rec.sectorBestSec[2])}</span></div>
            <div class="spec-row"><span>Clean Race</span><span>${rec.cleanRace ? 'Yes (0 contacts)' : 'Contact Recorded'}</span></div>
          </div>

          <div class="card">
            <h3>Simulated vs Manufacturer Figures</h3>
            <div class="spec-row"><span>Sim 0–60 km/h</span><span>${fmtTime(m.time0to60)}</span></div>
            <div class="spec-row"><span>Sim 0–100 km/h</span><span>${fmtTime(m.time0to100)} (Mfr: ${car.verifiedSpecs.claimed0to100s}s)</span></div>
            <div class="spec-row"><span>Sim 0–200 km/h</span><span>${fmtTime(m.time0to200)}</span></div>
            <div class="spec-row"><span>Sim 100–200 km/h</span><span>${fmtTime(m.time100to200)}</span></div>
            <div class="spec-row"><span>Sim 1/4 Mile</span><span>${fmtTime(m.quarterMileTime)} ${m.quarterMileTrapKmh ? `@ ${Math.round(m.quarterMileTrapKmh)} km/h` : ''}</span></div>
            <div class="spec-row"><span>Sim 100–0 Braking</span><span>${m.braking100to0M ? m.braking100to0M.toFixed(1) + ' m' : '—'}</span></div>
            <div class="spec-row"><span>Top / Avg Speed</span><span>${Math.round(rec.maxSpeedKmh)} / ${Math.round(rec.avgSpeedKmh)} km/h</span></div>
          </div>

          <div class="card">
            <h3>Driver Intelligence Coaching</h3>
            <ul style="margin:0;padding-left:16px;font-size:12px;line-height:1.5;color:var(--text-muted);">
              ${rec.coachingTips.map((t) => `<li style="margin-bottom:6px;">${t}</li>`).join('')}
            </ul>
          </div>
        </div>

        <div class="card" style="margin-top:12px;">
          <h3>Race Standings (${rec.standings.length} Cars)</h3>
          <div style="max-height:220px;overflow-y:auto;">
            ${rec.standings
              .map(
                (s) => `
              <div class="spec-row" style="${s.isPlayer ? 'color:#38bdf8;font-weight:700;' : ''}">
                <span>P${s.position} · ${s.name} (${s.vehicleName})</span>
                <span>Lap ${s.lap} · Best: ${fmtTime(s.bestLapSec)} · ${s.position === 1 ? 'LEADER' : '+' + s.gapToLeaderSec.toFixed(2) + 's'}</span>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
    this.root.appendChild(shell);

    shell.querySelector('#r-replay')!.addEventListener('click', () => {
      this.game.startReplay();
      this.setScreen('HUD');
    });
    shell.querySelector('#r-analytics')!.addEventListener('click', () => {
      this.selectedAnalyticsIdx = 0;
      this.setScreen('ANALYTICS');
    });
    shell.querySelector('#r-garage')!.addEventListener('click', () => this.setScreen('GARAGE'));
    shell.querySelector('#r-menu')!.addEventListener('click', () => this.setScreen('MENU'));
  }

  // =========================================================
  // 7. REAL TELEMETRY ANALYTICS DASHBOARD (ALL CHARTS)
  // =========================================================
  private renderAnalytics(): void {
    const sessions = this.game.profile.recentSessions;
    const activeSess = sessions[this.selectedAnalyticsIdx] ?? null;
    const compareSess = this.compareAnalyticsIdx >= 0 ? sessions[this.compareAnalyticsIdx] : undefined;

    const shell = document.createElement('div');
    shell.className = 'screen-shell panel pointer-auto';
    shell.innerHTML = `
      <div class="screen-topbar">
        <h2>MOTORSPORT TELEMETRY ANALYTICS</h2>
        <button class="btn" id="an-back">← Main Menu</button>
      </div>
      <div class="screen-body">
        ${
          !activeSess
            ? `<div class="card">No recorded sessions yet. Complete any race, time trial, or testing run to record authentic 20 Hz simulation telemetry.</div>`
            : `
          <div class="grid-2" style="margin-bottom:12px;">
            <div class="form-row">
              <label>Primary Session</label>
              <select id="an-sel-primary">
                ${sessions
                  .map(
                    (s, i) => `<option value="${i}" ${i === this.selectedAnalyticsIdx ? 'selected' : ''}>${s.vehicleName} @ ${s.trackName} (${s.telemetry.length} samples)</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="form-row">
              <label>Compare Against Previous Session (Grey Overlay)</label>
              <select id="an-sel-compare">
                <option value="-1">None</option>
                ${sessions
                  .map(
                    (s, i) => `<option value="${i}" ${i === this.compareAnalyticsIdx ? 'selected' : ''}>${s.vehicleName} @ ${s.trackName}</option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>

          <div class="chart-grid" id="an-charts">
            ${ANALYTICS_CHARTS.map((_, i) => `<canvas class="chart-canvas" id="chart-${i}" width="520" height="175"></canvas>`).join('')}
            <canvas class="chart-canvas" id="chart-laps" width="520" height="175"></canvas>
          </div>
        `
        }
      </div>
    `;
    this.root.appendChild(shell);

    shell.querySelector('#an-back')!.addEventListener('click', () => this.setScreen('MENU'));

    if (activeSess) {
      (shell.querySelector('#an-sel-primary') as HTMLSelectElement).addEventListener('change', (e) => {
        this.selectedAnalyticsIdx = parseInt((e.target as HTMLSelectElement).value, 10);
        this.render();
      });
      (shell.querySelector('#an-sel-compare') as HTMLSelectElement).addEventListener('change', (e) => {
        this.compareAnalyticsIdx = parseInt((e.target as HTMLSelectElement).value, 10);
        this.render();
      });

      ANALYTICS_CHARTS.forEach((spec, idx) => {
        const canvas = shell.querySelector(`#chart-${idx}`) as HTMLCanvasElement;
        renderTelemetryChart(canvas, activeSess.telemetry, spec, compareSess?.telemetry);
      });
      const lapCanvas = shell.querySelector('#chart-laps') as HTMLCanvasElement;
      renderLapComparisonChart(lapCanvas, activeSess);
    }
  }

  // =========================================================
  // 8. PERSONAL RECORDS & CHALLENGES
  // =========================================================
  private renderRecords(): void {
    const p = this.game.profile;
    const shell = document.createElement('div');
    shell.className = 'screen-shell panel pointer-auto';
    shell.innerHTML = `
      <div class="screen-topbar">
        <h2>CAREER RECORDS & CHALLENGES</h2>
        <button class="btn" id="rec-back">← Main Menu</button>
      </div>
      <div class="screen-body">
        <div class="grid-2">
          <div class="card">
            <h3>Career Statistics</h3>
            <div class="spec-row"><span>Total Driving Time</span><span>${Math.round(p.totalDriveTimeSec / 60)} min</span></div>
            <div class="spec-row"><span>Races Completed</span><span>${p.racesCompleted}</span></div>
            <div class="spec-row"><span>Victories</span><span>${p.victories}</span></div>
            <div class="spec-row"><span>Podium Finishes</span><span>${p.podiums}</span></div>
            <h3 style="margin-top:14px;">Track Lap Records</h3>
            ${TRACK_LIST.map((t) => {
              const r = p.trackRecords[t.id];
              return `<div class="spec-row"><span>${t.name}</span><span>${r ? `${fmtTime(r.bestLapSec)} (${VEHICLES[r.vehicleId].manufacturer})` : 'No Record Yet'}</span></div>`;
            }).join('')}
          </div>

          <div class="card">
            <h3>Driving Challenges (${p.completedChallenges.length} / ${CHALLENGES.length})</h3>
            ${CHALLENGES.map((c) => {
              const done = p.completedChallenges.includes(c.id);
              return `
                <div class="spec-row">
                  <div>
                    <div style="font-weight:700;color:${done ? '#22c55e' : '#f1f5f9'};">${done ? '✓ ' : '○ '}${c.title}</div>
                    <div style="font-size:11px;color:var(--text-muted);">${c.description}</div>
                  </div>
                  <span>${done ? 'DONE' : 'OPEN'}</span>
                </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    `;
    this.root.appendChild(shell);
    shell.querySelector('#rec-back')!.addEventListener('click', () => this.setScreen('MENU'));
  }

  // =========================================================
  // 9. SETTINGS (GRAPHICS, AUDIO, CONTROLS, CAMERA, DATA RESET)
  // =========================================================
  private renderSettings(): void {
    const p = this.game.profile;
    const shell = document.createElement('div');
    shell.className = 'screen-shell panel pointer-auto';
    shell.innerHTML = `
      <div class="screen-topbar">
        <h2>SETTINGS & DEVICE CALIBRATION</h2>
        <button class="btn" id="set-back">← Main Menu</button>
      </div>
      <div class="screen-body">
        <div class="grid-3">
          <div class="card">
            <h3>Graphics & Performance</h3>
            <div class="form-row">
              <label>Graphics Profile</label>
              <select id="set-gfx">
                <option value="LOW" ${p.graphicsProfile === 'LOW' ? 'selected' : ''}>LOW (Max FPS / Weakest Phones & Laptops)</option>
                <option value="BALANCED" ${p.graphicsProfile === 'BALANCED' ? 'selected' : ''}>BALANCED (Standard PBR + Shadows)</option>
                <option value="HIGH" ${p.graphicsProfile === 'HIGH' ? 'selected' : ''}>HIGH (Full PBR, Normal Maps, Soft Shadows)</option>
              </select>
            </div>
            ${this.sliderHtml('set-res', 'Resolution Scale', 0.55, 1.25, 0.05, p.resolutionScale)}
            <div style="font-size:11px;color:var(--text-muted);margin-top:6px;">
              Detected: ${this.game.caps.isMobile ? 'Mobile' : 'Desktop'} · ${this.game.caps.hardwareConcurrency} cores · ${this.game.isWebGPU ? 'WebGPU' : 'WebGL2'}
            </div>
          </div>

          <div class="card">
            <h3>Audio Mixer</h3>
            ${this.sliderHtml('set-am', 'Master Volume', 0, 1, 0.05, p.audioSettings.masterVolume)}
            ${this.sliderHtml('set-ae', 'Engine Volume', 0, 1, 0.05, p.audioSettings.engineVolume)}
            ${this.sliderHtml('set-afx', 'Tyre & Collision SFX', 0, 1, 0.05, p.audioSettings.effectsVolume)}
            ${this.sliderHtml('set-amb', 'Wind & Rain Ambience', 0, 1, 0.05, p.audioSettings.ambienceVolume)}
          </div>

          <div class="card">
            <h3>Controls, Mobile & Camera</h3>
            ${this.sliderHtml('set-sens', 'Steering Sensitivity', 0.5, 2.0, 0.1, p.controlSettings.steeringSensitivity)}
            <div class="form-row">
              <label>Mobile Steering Layout</label>
              <select id="set-mctrl">
                <option value="buttons" ${p.controlSettings.mobileControlMode === 'buttons' ? 'selected' : ''}>Left / Right Touch Buttons</option>
                <option value="wheel" ${p.controlSettings.mobileControlMode === 'wheel' ? 'selected' : ''}>Virtual Steering Wheel</option>
                <option value="tilt" ${p.controlSettings.mobileControlMode === 'tilt' ? 'selected' : ''}>Gyroscope Tilt Steering</option>
              </select>
            </div>
            ${this.sliderHtml('set-msize', 'Mobile Button Size', 0.7, 1.3, 0.05, p.controlSettings.mobileButtonScale)}
            ${this.sliderHtml('set-mopa', 'Mobile Button Opacity', 0.35, 1.0, 0.05, p.controlSettings.mobileButtonOpacity)}
            ${this.sliderHtml('set-fov', 'Camera FOV (deg)', 50, 85, 1, p.cameraSettings.fovDeg)}
            ${this.sliderHtml('set-shake', 'Camera Shake', 0, 1, 0.05, p.cameraSettings.shakeIntensity)}
            <div style="font-size:11px;color:var(--text-muted);margin-top:6px;">Desktop Keys: W/S Gas/Brake · A/D Steer · Space Handbrake · E/Q Gears · V Camera · R Reset · Esc Pause</div>
          </div>
        </div>

        <div class="card" style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <h3>Local Save Data (IndexedDB)</h3>
            <div style="font-size:12px;color:var(--text-muted);">Reset all saved setups, records, telemetry sessions, and preferences to factory defaults.</div>
          </div>
          <button class="btn btn-danger" id="set-reset">Reset All Save Data</button>
        </div>
      </div>
    `;
    this.root.appendChild(shell);

    shell.querySelector('#set-back')!.addEventListener('click', () => this.setScreen('MENU'));

    (shell.querySelector('#set-gfx') as HTMLSelectElement).addEventListener('change', (e) => {
      p.graphicsProfile = (e.target as HTMLSelectElement).value as GraphicsProfile;
      p.autoGraphicsOverride = true;
      p.resolutionScale = p.graphicsProfile === 'HIGH' ? 1.0 : p.graphicsProfile === 'BALANCED' ? 0.85 : 0.72;
      this.game.applyGraphicsSettings();
      this.storage.saveProfile(p);
      this.render();
    });

    const bindRange = (id: string, cb: (v: number) => void) => {
      const inp = shell.querySelector(`#${id}`) as HTMLInputElement | null;
      inp?.addEventListener('input', () => {
        const val = parseFloat(inp.value);
        const lbl = shell.querySelector(`#${id}-val`);
        if (lbl) lbl.textContent = String(val);
        cb(val);
        this.storage.saveProfile(p);
      });
    };

    bindRange('set-res', (v) => { p.resolutionScale = v; this.game.applyGraphicsSettings(); });
    bindRange('set-am', (v) => { p.audioSettings.masterVolume = v; this.game.audio.applySettings(p.audioSettings); });
    bindRange('set-ae', (v) => { p.audioSettings.engineVolume = v; this.game.audio.applySettings(p.audioSettings); });
    bindRange('set-afx', (v) => { p.audioSettings.effectsVolume = v; this.game.audio.applySettings(p.audioSettings); });
    bindRange('set-amb', (v) => { p.audioSettings.ambienceVolume = v; this.game.audio.applySettings(p.audioSettings); });
    bindRange('set-sens', (v) => { p.controlSettings.steeringSensitivity = v; this.game.input.settings.steeringSensitivity = v; });
    bindRange('set-msize', (v) => { p.controlSettings.mobileButtonScale = v; });
    bindRange('set-mopa', (v) => { p.controlSettings.mobileButtonOpacity = v; });
    bindRange('set-fov', (v) => { p.cameraSettings.fovDeg = v; });
    bindRange('set-shake', (v) => { p.cameraSettings.shakeIntensity = v; });

    (shell.querySelector('#set-mctrl') as HTMLSelectElement).addEventListener('change', (e) => {
      p.controlSettings.mobileControlMode = (e.target as HTMLSelectElement).value as 'buttons' | 'wheel' | 'tilt';
      this.game.input.settings.mobileControlMode = p.controlSettings.mobileControlMode;
      this.storage.saveProfile(p);
    });

    shell.querySelector('#set-reset')!.addEventListener('click', async () => {
      const fresh = await this.storage.resetAllData(this.game.caps.recommendedProfile, this.game.caps.isMobile);
      this.game.profile = fresh;
      this.game.applyGraphicsSettings();
      this.game.audio.applySettings(fresh.audioSettings);
      this.setScreen('MENU');
    });
  }
}
