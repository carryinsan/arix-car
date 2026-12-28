import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  PBRMaterial,
  Scene,
  Texture,
  TransformNode,
  Vector3,
  WebGPUEngine
} from '@babylonjs/core';
import {
  CameraMode,
  DeviceCapabilities,
  RaceConfig,
  RaceStanding,
  SessionRecord,
  UserProfileData,
  VehicleId,
  WheelStyleId
} from '../types';
import { DEFAULT_VEHICLE_SETUP, VEHICLES } from '../data/vehicles';
import { SampledTrackNode, TRACKS, getTrackTotalLength, sampleTrackSpline } from '../data/tracks';
import { VehiclePhysics } from '../physics/VehiclePhysics';
import { AIDriverController, NearbyCarInfo, generateAIGrid } from '../ai/AIDriver';
import { CarVisualRig, buildCarVisualRig, syncCarVisualToPhysics } from '../graphics/CarMeshBuilder';
import { BuiltTrackEnvironment, buildTrackEnvironment } from '../graphics/TrackBuilder';
import { CameraManager } from '../graphics/CameraManager';
import { InputManager } from '../controls/InputManager';
import { AudioEngine } from '../audio/AudioEngine';
import { TelemetryRecorder } from '../telemetry/TelemetryRecorder';

interface RacerEntity {
  id: string;
  name: string;
  isPlayer: boolean;
  physics: VehiclePhysics;
  rig: CarVisualRig;
  ai: AIDriverController | null;
  lap: number;
  maxNodeReached: number;
  lastNodeIdx: number;
  lapStartSec: number;
  sectorStartSec: number;
  currentSector: number;
  bestLapSec: number | null;
  lastLapSec: number | null;
  finished: boolean;
  finishTimeSec: number;
  totalProgressM: number;
}

interface ReplaySample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  steer: number;
}

export class GameEngine {
  public engine!: Engine | WebGPUEngine;
  public scene!: Scene;
  public isWebGPU = false;
  public caps: DeviceCapabilities;
  public profile: UserProfileData;
  public input: InputManager;
  public audio: AudioEngine;
  public telemetry = new TelemetryRecorder();

  public mode: 'GARAGE' | 'RACING' | 'PAUSED' | 'REPLAY' = 'GARAGE';
  public activeRaceConfig: RaceConfig | null = null;
  public racers: RacerEntity[] = [];
  public playerEntity: RacerEntity | null = null;
  public trackNodes: SampledTrackNode[] = [];
  public trackLengthM = 1000;
  public simTimeSec = 0;
  public countdownSec = 0;
  public fps = 60;

  private canvas: HTMLCanvasElement;
  private garageCamera: ArcRotateCamera | null = null;
  private garageRoot: TransformNode | null = null;
  private garageCarRig: CarVisualRig | null = null;
  private garageLights: Array<HemisphericLight | DirectionalLight> = [];
  private raceCameraMgr: CameraManager | null = null;
  private builtTrack: BuiltTrackEnvironment | null = null;
  private physicsAccumulator = 0;
  private readonly fixedDt = 1 / 120;

  // Replay buffer (last 20 seconds of player car poses at 20 Hz)
  private replayBuffer: ReplaySample[] = [];
  private replayAccum = 0;
  private replayIndex = 0;

  public onHudTick: ((standings: RaceStanding[]) => void) | null = null;
  public onRaceFinished: ((record: SessionRecord) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, caps: DeviceCapabilities, profile: UserProfileData) {
    this.canvas = canvas;
    this.caps = caps;
    this.profile = profile;
    this.input = new InputManager(profile.controlSettings, caps.isMobile);
    this.audio = new AudioEngine(profile.audioSettings);
  }

  public async init(): Promise<void> {
    // Prefer WebGPU where supported and on HIGH desktop profile; fall back cleanly to WebGL2
    let created = false;
    if (this.caps.supportsWebGPU && !this.caps.isMobile) {
      try {
        const wgpu = new WebGPUEngine(this.canvas, { antialias: true, powerPreference: 'high-performance' });
        await wgpu.initAsync();
        this.engine = wgpu;
        this.isWebGPU = true;
        created = true;
      } catch {
        created = false;
      }
    }
    if (!created) {
      this.engine = new Engine(this.canvas, this.profile.graphicsProfile !== 'LOW', {
        preserveDrawingBuffer: false,
        stencil: false,
        powerPreference: this.caps.isMobile ? 'default' : 'high-performance'
      });
      this.isWebGPU = false;
    }

    this.applyGraphicsSettings();
    this.scene = new Scene(this.engine);

    window.addEventListener('resize', () => {
      this.engine.resize();
    });

    this.input.onCameraToggle = () => {
      if (this.mode === 'RACING' && this.raceCameraMgr) {
        const next = this.raceCameraMgr.cycleMode();
        this.profile.cameraSettings.activeMode = next;
      }
    };

    this.input.onResetCar = () => {
      if (this.mode === 'RACING' && this.playerEntity && this.trackNodes.length > 0) {
        const node = this.trackNodes[this.playerEntity.physics.closestNodeIdx];
        const yaw = Math.atan2(node.tx, node.tz);
        this.playerEntity.physics.x = node.x;
        this.playerEntity.physics.y = node.y;
        this.playerEntity.physics.z = node.z;
        this.playerEntity.physics.vx = 0;
        this.playerEntity.physics.vz = 0;
        this.playerEntity.physics.yaw = yaw;
        this.playerEntity.physics.yawRate = 0;
      }
    };

    this.enterGarage(this.profile.selectedVehicleId);
    this.startRenderLoop();
  }

  public applyGraphicsSettings(): void {
    const scale = this.profile.resolutionScale;
    const hwScale = 1 / Math.max(0.5, Math.min(1.5, scale * (this.caps.isMobile ? 1.0 : Math.min(1.5, this.caps.devicePixelRatio))));
    this.engine.setHardwareScalingLevel(hwScale);
  }

  // =========================================================
  // 3D INTERACTIVE GARAGE
  // =========================================================
  public enterGarage(vehicleId: VehicleId, interiorView = false): void {
    this.clearRaceScene();
    this.clearGarageScene();
    this.mode = 'GARAGE';
    this.audio.update(
      this.playerEntity?.physics ?? new VehiclePhysics(VEHICLES[vehicleId], DEFAULT_VEHICLE_SETUP, this.profile.assists),
      'clear',
      false
    );

    this.scene.clearColor = new Color4(0.05, 0.06, 0.09, 1);
    this.scene.fogMode = Scene.FOGMODE_NONE;

    this.garageRoot = new TransformNode('garageRoot', this.scene);

    const hemi = new HemisphericLight('gHemi', new Vector3(0, 1, 0), this.scene);
    hemi.intensity = 1.15;
    const key = new DirectionalLight('gKey', new Vector3(-0.6, -0.8, 0.5).normalize(), this.scene);
    key.intensity = 2.4;
    const rim = new DirectionalLight('gRim', new Vector3(0.7, -0.4, -0.6).normalize(), this.scene);
    rim.intensity = 1.3;
    rim.diffuse = new Color3(0.65, 0.82, 1.0);
    this.garageLights = [hemi, key, rim];

    // Studio turntable floor
    const floor = MeshBuilder.CreateDisc('garageFloor', { radius: 22, tessellation: 48 }, this.scene);
    floor.rotation.x = Math.PI / 2;
    const floorMat = new PBRMaterial('gFloorMat', this.scene);
    const fTex = new Texture('./assets/textures/garage_floor.jpg', this.scene);
    fTex.uScale = 8;
    fTex.vScale = 8;
    floorMat.albedoTexture = fTex;
    floorMat.metallic = 0.25;
    floorMat.roughness = 0.32;
    floor.material = floorMat;
    floor.parent = this.garageRoot;

    // Turntable glowing ring
    const ring = MeshBuilder.CreateTorus('turntableRing', { diameter: 6.8, thickness: 0.06, tessellation: 48 }, this.scene);
    ring.position.y = 0.03;
    const ringMat = new PBRMaterial('ringMat', this.scene);
    ringMat.albedoColor = new Color3(0.1, 0.65, 1.0);
    ringMat.emissiveColor = new Color3(0.15, 0.72, 1.0);
    ring.material = ringMat;
    ring.parent = this.garageRoot;

    // Build selected car
    const spec = VEHICLES[vehicleId];
    const paintId = this.profile.vehiclePaints[vehicleId] ?? spec.defaultPaintId;
    const paint = spec.paints.find((p) => p.id === paintId) ?? spec.paints[0];
    const wheelStyle: WheelStyleId = this.profile.vehicleWheels[vehicleId] ?? 'sport_multi';

    this.garageCarRig = buildCarVisualRig(this.scene, spec, paint, wheelStyle, true, false, false);
    this.garageCarRig.root.parent = this.garageRoot;

    // Orbit camera for rotating & zooming exterior or inspecting interior
    this.garageCamera = new ArcRotateCamera(
      'garageCam',
      interiorView ? Math.PI * 0.5 : -Math.PI * 0.72,
      interiorView ? Math.PI * 0.48 : Math.PI * 0.41,
      interiorView ? 0.65 : 6.4,
      interiorView ? new Vector3(-0.34, 1.04, 0.25) : new Vector3(0, 0.78, 0),
      this.scene
    );
    this.garageCamera.attachControl(this.canvas, true);
    this.garageCamera.lowerRadiusLimit = interiorView ? 0.35 : 3.4;
    this.garageCamera.upperRadiusLimit = interiorView ? 1.8 : 11.5;
    this.garageCamera.upperBetaLimit = Math.PI * 0.49;
    this.garageCamera.wheelDeltaPercentage = 0.02;
    this.scene.activeCamera = this.garageCamera;
  }

  public setGarageCameraView(view: 'exterior' | 'interior'): void {
    if (!this.garageCamera) return;
    if (view === 'interior') {
      this.garageCamera.target.set(-0.34, 1.04, 0.25);
      this.garageCamera.alpha = Math.PI * 0.5;
      this.garageCamera.beta = Math.PI * 0.48;
      this.garageCamera.lowerRadiusLimit = 0.35;
      this.garageCamera.radius = 0.65;
    } else {
      this.garageCamera.target.set(0, 0.78, 0);
      this.garageCamera.alpha = -Math.PI * 0.72;
      this.garageCamera.beta = Math.PI * 0.41;
      this.garageCamera.lowerRadiusLimit = 3.4;
      this.garageCamera.radius = 6.4;
    }
  }

  private clearGarageScene(): void {
    this.garageCarRig?.dispose();
    this.garageCarRig = null;
    this.garageRoot?.dispose(false, true);
    this.garageRoot = null;
    this.garageLights.forEach((l) => l.dispose());
    this.garageLights = [];
    this.garageCamera?.dispose();
    this.garageCamera = null;
  }

  // =========================================================
  // RACE / TESTING / TIME TRIAL / FREE DRIVE SESSION
  // =========================================================
  public startSession(config: RaceConfig): void {
    this.clearGarageScene();
    this.clearRaceScene();
    this.activeRaceConfig = { ...config, assists: { ...config.assists } };

    const track = TRACKS[config.trackId];
    this.trackNodes = sampleTrackSpline(track, 22);
    this.trackLengthM = getTrackTotalLength(this.trackNodes, track.closedLoop);
    this.telemetry.reset();
    this.replayBuffer = [];
    this.simTimeSec = 0;
    this.physicsAccumulator = 0;

    // 3-second race start countdown for competitive modes
    const isCompetitive =
      config.mode === 'quick_race' ||
      config.mode === 'circuit_race' ||
      config.mode === 'sprint_race' ||
      config.mode === 'drag_race';
    this.countdownSec = isCompetitive ? 3.0 : 0;

    // Build 3D environment
    this.builtTrack = buildTrackEnvironment(
      this.scene,
      track,
      this.trackNodes,
      config.weather,
      config.timeOfDay,
      this.profile.graphicsProfile,
      config.assists.racingLine
    );

    // Spawn Player Car
    const pSpec = VEHICLES[config.playerVehicleId];
    const pPaintId = this.profile.vehiclePaints[config.playerVehicleId] ?? pSpec.defaultPaintId;
    const pPaint = pSpec.paints.find((p) => p.id === pPaintId) ?? pSpec.paints[0];
    const pWheels = this.profile.vehicleWheels[config.playerVehicleId] ?? 'sport_multi';
    const pSetup = this.profile.vehicleSetups[config.playerVehicleId] ?? DEFAULT_VEHICLE_SETUP;

    const enableHeadlights = config.timeOfDay === 'night' || config.timeOfDay === 'sunset' || config.weather === 'fog';
    const playerPhys = new VehiclePhysics(pSpec, pSetup, config.assists);
    playerPhys.damageSeverity = config.damageSeverity;

    const startNodeIdx = config.trackId === 'apex_drag_strip' ? 12 : 0;
    const startNode = this.trackNodes[startNodeIdx];
    const startYaw = Math.atan2(startNode.tx, startNode.tz);

    const hasOpponents = isCompetitive;
    const aiCount = hasOpponents ? Math.max(5, Math.min(20, config.opponentCount)) : 0;

    // Grid positioning (player starts mid-pack or pole in solo modes; side-by-side in drag)
    const placeOnGrid = (slotIdx: number, totalSlots: number) => {
      if (config.mode === 'drag_race') {
        const laneSpread = Math.min(3.0, 14 / Math.max(2, totalSlots));
        const lat = (slotIdx - (totalSlots - 1) * 0.5) * laneSpread;
        return {
          x: startNode.x + startNode.rx * lat,
          y: startNode.y,
          z: startNode.z + startNode.rz * lat,
          yaw: startYaw,
          nodeIdx: startNodeIdx,
          lat
        };
      }
      const row = Math.floor(slotIdx / 2);
      const col = slotIdx % 2 === 0 ? -1 : 1;
      const backNodes = Math.max(0, row * 2);
      const nIdx = track.closedLoop
        ? (startNodeIdx - backNodes + this.trackNodes.length) % this.trackNodes.length
        : Math.max(0, startNodeIdx - backNodes);
      const n = this.trackNodes[nIdx];
      const lat = col * 2.4;
      return {
        x: n.x + n.rx * lat,
        y: n.y,
        z: n.z + n.rz * lat,
        yaw: Math.atan2(n.tx, n.tz),
        nodeIdx: nIdx,
        lat
      };
    };

    const playerGridSlot = hasOpponents ? Math.min(aiCount, 4) : 0;
    const pPose = placeOnGrid(playerGridSlot, aiCount + 1);
    playerPhys.resetAtPose(pPose.x, pPose.y, pPose.z, pPose.yaw, pPose.nodeIdx);

    const playerRig = buildCarVisualRig(this.scene, pSpec, pPaint, pWheels, true, enableHeadlights, false);
    playerRig.root.getChildMeshes().forEach((m) => this.builtTrack?.shadowGenerator?.addShadowCaster(m, false));

    const playerEnt: RacerEntity = {
      id: 'player',
      name: 'YOU',
      isPlayer: true,
      physics: playerPhys,
      rig: playerRig,
      ai: null,
      lap: 1,
      maxNodeReached: pPose.nodeIdx,
      lastNodeIdx: pPose.nodeIdx,
      lapStartSec: 0,
      sectorStartSec: 0,
      currentSector: 0,
      bestLapSec: null,
      lastLapSec: null,
      finished: false,
      finishTimeSec: 0,
      totalProgressM: 0
    };
    this.racers = [playerEnt];
    this.playerEntity = playerEnt;

    // Spawn 5 to 20 AI Opponents
    if (hasOpponents) {
      const aiProfiles = generateAIGrid(
        aiCount,
        config.aiDifficulty,
        config.opponentSelectionMode,
        config.playerVehicleId,
        config.manualOpponentVehicles
      );

      const useLowDetailAI = this.profile.graphicsProfile === 'LOW' || aiCount >= 12;
      let gridSlot = 0;
      for (const prof of aiProfiles) {
        if (gridSlot === playerGridSlot) gridSlot++;
        const spec = VEHICLES[prof.vehicleId];
        const paint = spec.paints.find((p) => p.hex === prof.paintHex) ?? spec.paints[0];
        const aiPhys = new VehiclePhysics(spec, DEFAULT_VEHICLE_SETUP, {
          abs: true,
          tractionControl: prof.difficulty === 'ADVANCED' ? 1 : 2,
          stabilityControl: true,
          automaticTransmission: true,
          steeringAssist: 0,
          racingLine: false,
          brakingAssist: false
        });
        aiPhys.damageSeverity = config.damageSeverity;

        const pose = placeOnGrid(gridSlot, aiCount + 1);
        aiPhys.resetAtPose(pose.x, pose.y, pose.z, pose.yaw, pose.nodeIdx);

        const aiRig = buildCarVisualRig(this.scene, spec, paint, 'sport_multi', false, false, useLowDetailAI);
        const aiCtrl = new AIDriverController(prof, pose.lat * 0.7);

        this.racers.push({
          id: prof.id,
          name: prof.name,
          isPlayer: false,
          physics: aiPhys,
          rig: aiRig,
          ai: aiCtrl,
          lap: 1,
          maxNodeReached: pose.nodeIdx,
          lastNodeIdx: pose.nodeIdx,
          lapStartSec: 0,
          sectorStartSec: 0,
          currentSector: 0,
          bestLapSec: null,
          lastLapSec: null,
          finished: false,
          finishTimeSec: 0,
          totalProgressM: 0
        });
        gridSlot++;
      }
    }

    // Camera setup
    this.raceCameraMgr = new CameraManager(this.scene, this.profile.cameraSettings);
    this.scene.activeCamera = this.raceCameraMgr.camera;

    // Audio unlock & configure for selected vehicle
    this.audio.unlockAndStart(pSpec);

    this.mode = 'RACING';
  }

  public setCameraMode(mode: CameraMode): void {
    this.profile.cameraSettings.activeMode = mode;
    this.raceCameraMgr?.setMode(mode);
  }

  public togglePause(): void {
    if (this.mode === 'RACING') {
      this.mode = 'PAUSED';
      this.input.clearAllInputs();
    } else if (this.mode === 'PAUSED') {
      this.mode = 'RACING';
    }
  }

  public startReplay(): void {
    if (this.replayBuffer.length < 10 || !this.playerEntity) return;
    this.mode = 'REPLAY';
    this.replayIndex = 0;
    this.raceCameraMgr?.setMode('replay');
  }

  public finishCurrentSessionEarly(): SessionRecord | null {
    if (!this.activeRaceConfig || !this.playerEntity) return null;
    const record = this.buildSessionRecord();
    this.mode = 'PAUSED';
    this.onRaceFinished?.(record);
    return record;
  }

  private clearRaceScene(): void {
    this.racers.forEach((r) => r.rig.dispose());
    this.racers = [];
    this.playerEntity = null;
    this.builtTrack?.dispose();
    this.builtTrack = null;
    this.raceCameraMgr?.camera.dispose();
    this.raceCameraMgr = null;
  }

  // =========================================================
  // FIXED-TIMESTEP SIMULATION + RENDER LOOP
  // =========================================================
  private startRenderLoop(): void {
    let lastTime = performance.now();
    let hudTimer = 0;

    this.engine.runRenderLoop(() => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      this.fps = Math.round(this.engine.getFps());

      if (this.mode === 'GARAGE') {
        if (this.garageCarRig) {
          this.garageCarRig.root.rotation.y += dt * 0.22;
        }
      } else if (this.mode === 'REPLAY' && this.playerEntity && this.raceCameraMgr) {
        const s = this.replayBuffer[this.replayIndex % this.replayBuffer.length];
        if (s) {
          this.playerEntity.physics.x = s.x;
          this.playerEntity.physics.y = s.y;
          this.playerEntity.physics.z = s.z;
          this.playerEntity.physics.yaw = s.yaw;
          this.playerEntity.physics.pitch = s.pitch;
          this.playerEntity.physics.roll = s.roll;
          this.playerEntity.physics.steerInputSmoothed = s.steer;
          syncCarVisualToPhysics(this.playerEntity.rig, this.playerEntity.physics, dt, true);
          this.raceCameraMgr.update(dt, this.playerEntity.physics);
          this.replayAccum += dt;
          if (this.replayAccum >= 0.05) {
            this.replayAccum = 0;
            this.replayIndex = (this.replayIndex + 1) % this.replayBuffer.length;
          }
        }
      } else if (this.mode === 'RACING' && this.activeRaceConfig && this.playerEntity) {
        const cfg = this.activeRaceConfig;
        const track = TRACKS[cfg.trackId];

        if (this.countdownSec > 0) {
          this.countdownSec = Math.max(0, this.countdownSec - dt);
        }

        const playerInput =
          this.countdownSec > 0
            ? { throttle: this.input.poll().throttle, brake: 1, steer: 0, handbrake: true, shiftUp: false, shiftDown: false }
            : this.input.poll();

        // Build lightweight nearby-car spatial snapshot for AI
        const carSnapshots: NearbyCarInfo[] = this.racers.map((r) => ({
          x: r.physics.x,
          z: r.physics.z,
          vx: r.physics.vx,
          vz: r.physics.vz,
          nodeIdx: r.physics.closestNodeIdx,
          lateralOffset: r.physics.lateralOffsetM
        }));

        // Adaptive AI frame budget for 15-20 opponents on low-end mobile devices
        const aiSkip = this.caps.isMobile && this.racers.length > 12 ? 3 : this.racers.length > 15 ? 2 : 1;

        this.physicsAccumulator += dt;
        const maxSteps = 4;
        let steps = 0;
        while (this.physicsAccumulator >= this.fixedDt && steps < maxSteps) {
          this.physicsAccumulator -= this.fixedDt;
          steps++;

          if (this.countdownSec <= 0) {
            this.simTimeSec += this.fixedDt;
          }

          for (const r of this.racers) {
            const ctrl = r.isPlayer
              ? playerInput
              : this.countdownSec > 0
              ? { throttle: 0.4, brake: 1, steer: 0, handbrake: true, shiftUp: false, shiftDown: false }
              : r.ai!.computeInput(
                  this.fixedDt,
                  r.physics,
                  this.trackNodes,
                  track.closedLoop,
                  cfg.weather,
                  carSnapshots,
                  cfg.mode === 'drag_race',
                  aiSkip
                );

            r.physics.step(
              this.fixedDt,
              ctrl,
              this.trackNodes,
              cfg.weather,
              track.surfaceGripDry,
              track.surfaceGripWet
            );

            this.updateLapAndSectorProgress(r, track.closedLoop, cfg);
          }

          // Car-to-car collision resolution
          this.resolveVehicleCollisions();

          if (this.countdownSec <= 0) {
            this.telemetry.recordStep(this.fixedDt, this.simTimeSec, this.playerEntity.lap, this.playerEntity.physics);
          }
        }

        // Sync visual meshes & rain emitter
        for (const r of this.racers) {
          syncCarVisualToPhysics(r.rig, r.physics, dt, r.isPlayer);
        }
        if (this.builtTrack?.rainSystem) {
          this.builtTrack.rainSystem.emitter = new Vector3(
            this.playerEntity.physics.x,
            this.playerEntity.physics.y + 18,
            this.playerEntity.physics.z
          );
        }

        // Record replay sample at 20 Hz
        this.replayAccum += dt;
        if (this.replayAccum >= 0.05) {
          this.replayAccum = 0;
          const p = this.playerEntity.physics;
          this.replayBuffer.push({
            x: p.x,
            y: p.y,
            z: p.z,
            yaw: p.yaw,
            pitch: p.pitch,
            roll: p.roll,
            steer: p.steerInputSmoothed
          });
          if (this.replayBuffer.length > 400) this.replayBuffer.shift();
        }

        // Update Camera & Audio
        this.raceCameraMgr?.update(dt, this.playerEntity.physics);
        this.audio.update(this.playerEntity.physics, cfg.weather, true);

        // HUD callback at ~20 Hz
        hudTimer += dt;
        if (hudTimer >= 0.05) {
          hudTimer = 0;
          this.onHudTick?.(this.computeStandings());
        }

        // Check race completion
        if (this.playerEntity.finished) {
          const record = this.buildSessionRecord();
          this.mode = 'PAUSED';
          this.audio.update(this.playerEntity.physics, cfg.weather, false);
          this.onRaceFinished?.(record);
        }
      }

      this.scene.render();
    });
  }

  private resolveVehicleCollisions(): void {
    const minDist = 2.35;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i].physics;
        const b = this.racers[j].physics;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.001 && d2 < minDistSq) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const nz = dz / d;
          const overlap = (minDist - d) * 0.52;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const relNormal = rvx * nx + rvz * nz;
          if (relNormal < 0) {
            const impulse = -relNormal * 0.65;
            a.vx -= nx * impulse;
            a.vz -= nz * impulse;
            b.vx += nx * impulse;
            b.vz += nz * impulse;
            if (Math.abs(relNormal) > 2.5) {
              a.applyCollisionImpact(Math.abs(relNormal), 'front');
              b.applyCollisionImpact(Math.abs(relNormal), 'rear');
            }
          }
        }
      }
    }
  }

  private updateLapAndSectorProgress(r: RacerEntity, closedLoop: boolean, cfg: RaceConfig): void {
    if (r.finished) return;
    const n = this.trackNodes.length;
    const idx = r.physics.closestNodeIdx;
    const nodeDist = this.trackNodes[idx].distanceM;

    if (cfg.mode === 'drag_race') {
      r.totalProgressM = r.physics.z;
      if (r.physics.z >= 402.34) {
        r.finished = true;
        r.finishTimeSec = this.simTimeSec;
        r.bestLapSec = this.simTimeSec;
      }
      return;
    }

    if (!closedLoop) {
      r.totalProgressM = nodeDist;
      if (idx >= n - 4) {
        r.finished = true;
        r.finishTimeSec = this.simTimeSec;
      }
      return;
    }

    // Track sector crossings (1/3 and 2/3 of circuit)
    const frac = idx / n;
    const sector = frac < 0.333 ? 0 : frac < 0.666 ? 1 : 2;
    if (r.isPlayer && sector === r.currentSector + 1) {
      const secDur = this.simTimeSec - r.sectorStartSec;
      if (secDur > 2) {
        this.telemetry.recordSector(r.lap - 1, r.currentSector as 0 | 1 | 2, secDur);
      }
      r.currentSector = sector;
      r.sectorStartSec = this.simTimeSec;
    }

    // Detect start/finish line crossing (wrapped from >75% to <20%)
    if (r.lastNodeIdx > n * 0.75 && idx < n * 0.20) {
      const lapTime = this.simTimeSec - r.lapStartSec;
      if (lapTime > 8) {
        if (r.isPlayer) {
          this.telemetry.recordSector(r.lap - 1, 2, this.simTimeSec - r.sectorStartSec);
          this.telemetry.recordLap(lapTime);
        }
        r.lastLapSec = lapTime;
        if (r.bestLapSec === null || lapTime < r.bestLapSec) {
          r.bestLapSec = lapTime;
        }
        r.lap++;
        r.lapStartSec = this.simTimeSec;
        r.sectorStartSec = this.simTimeSec;
        r.currentSector = 0;

        const targetLaps = cfg.mode === 'sprint_race' ? 1 : cfg.laps;
        if (
          (cfg.mode === 'quick_race' || cfg.mode === 'circuit_race' || cfg.mode === 'sprint_race') &&
          r.lap > targetLaps
        ) {
          r.finished = true;
          r.finishTimeSec = this.simTimeSec;
        }
      }
    }

    r.lastNodeIdx = idx;
    r.totalProgressM = (r.lap - 1) * this.trackLengthM + nodeDist;
  }

  public computeStandings(): RaceStanding[] {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTimeSec - b.finishTimeSec;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgressM - a.totalProgressM;
    });

    const leaderProg = sorted[0]?.totalProgressM ?? 0;
    return sorted.map((r, i) => ({
      id: r.id,
      name: r.name,
      isPlayer: r.isPlayer,
      vehicleId: r.physics.spec.id,
      vehicleName: r.physics.spec.name,
      position: i + 1,
      lap: r.lap,
      progress: r.totalProgressM,
      bestLapSec: r.bestLapSec,
      lastLapSec: r.lastLapSec,
      totalTimeSec: r.finished ? r.finishTimeSec : this.simTimeSec,
      finished: r.finished,
      gapToLeaderSec: i === 0 ? 0 : Math.max(0, (leaderProg - r.totalProgressM) / Math.max(15, r.physics.speedMs + 20))
    }));
  }

  private buildSessionRecord(): SessionRecord {
    const cfg = this.activeRaceConfig!;
    const p = this.playerEntity!;
    const standings = this.computeStandings();
    const pStand = standings.find((s) => s.isPlayer);
    const stats = this.telemetry.getSummaryStats();

    return {
      id: `sess_${Date.now()}`,
      timestamp: Date.now(),
      mode: cfg.mode,
      trackId: cfg.trackId,
      trackName: TRACKS[cfg.trackId].name,
      vehicleId: cfg.playerVehicleId,
      vehicleName: VEHICLES[cfg.playerVehicleId].name,
      weather: cfg.weather,
      aiDifficulty: cfg.aiDifficulty,
      opponentCount: Math.max(0, this.racers.length - 1),
      finishPosition: pStand?.position ?? 1,
      bestLapSec: stats.bestLapSec ?? p.bestLapSec,
      avgLapSec: stats.avgLapSec,
      slowestLapSec: stats.slowestLapSec,
      sectorBestSec: [...this.telemetry.bestSectors] as [number | null, number | null, number | null],
      maxSpeedKmh: Math.max(stats.maxSpeedKmh, p.physics.perf.topSpeedKmh),
      avgSpeedKmh: stats.avgSpeedKmh,
      testMetrics: { ...p.physics.perf },
      lapTimesSec: [...this.telemetry.lapTimesSec],
      telemetry: [...this.telemetry.frames],
      standings,
      cleanRace: p.physics.collisionCount === 0,
      coachingTips: this.telemetry.generateCoachingTips(p.physics)
    };
  }
}
