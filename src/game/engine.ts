import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraMode,
  DEFAULT_UPGRADES,
  GamePhase,
  getPlowWidth,
  HudSnapshot,
  PAINT_FINISHES,
  SHOP_UPGRADES,
  UpgradeId,
  UpgradeLevels,
} from './types';
import { createProceduralTextures } from './textures';
import { createBmwM3Model } from './bmwModel';
import { createTownScene } from './townScene';
import {
  createInitialCarState,
  getPlowWorldCenter,
  getRearWheelPositions,
  stepCarPhysics,
} from './physics';
import { SnowGrid } from './snowGrid';
import {
  calculateUpgradeCost,
  createInitialDriftState,
  DRIFT_GRACE_DURATION,
  updateDriftScoring,
} from './driftScoring';
import { SoundEngine } from './audio';
import { SPAWN_POSE } from './worldLayout';

const SHIFT_TARGET_PCT = 85;
const STORAGE_KEY = 'alpine_m3_save_v1';

interface SavedProgress {
  cash: number;
  totalCashEarned: number;
  stormLevel: number;
  upgrades: UpgradeLevels;
  selectedPaint: string;
  ownedPaints: string[];
  bestCombo: number;
  maxAngleDeg: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function loadProgress(): Partial<SavedProgress> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<SavedProgress>;
  } catch {
    return {};
  }
}

function saveProgress(p: SavedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

// Pre-allocated scratch vectors (zero-GC loop)
const _camGoalPos = new THREE.Vector3();
const _camGoalLook = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3();

export class AlpineGameEngine {
  private readonly mountEl: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly textures: ReturnType<typeof createProceduralTextures>;
  private readonly bmw: ReturnType<typeof createBmwM3Model>;
  private readonly snowGrid: SnowGrid;
  private readonly town: ReturnType<typeof createTownScene>;
  private readonly sound: SoundEngine;

  private phase: GamePhase = 'title';
  private shopOpen = false;
  private cameraMode: CameraMode = 'iso';
  private car = createInitialCarState(SPAWN_POSE.x, SPAWN_POSE.z, SPAWN_POSE.yaw);
  private drift = createInitialDriftState();

  private cash = 0;
  private totalCashEarned = 0;
  private stormLevel = 1;
  private shiftTime = 0;
  private upgrades: UpgradeLevels = { ...DEFAULT_UPGRADES };
  private selectedPaint = PAINT_FINISHES[0].id;
  private ownedPaints: string[] = [PAINT_FINISHES[0].id];

  private readonly keysHeld = new Set<string>();
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private simTime = 0;
  private hudEmitTimer = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private resizeObs: ResizeObserver;
  private tourAngle = 0.65;
  private pendingSnowCash = 0;
  private toastClearTimer = 0;

  constructor(
    mountEl: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    autostart: boolean
  ) {
    this.mountEl = mountEl;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    // Load persisted garage upgrades & cash
    const saved = loadProgress();
    if (typeof saved.cash === 'number') this.cash = saved.cash;
    if (typeof saved.totalCashEarned === 'number') this.totalCashEarned = saved.totalCashEarned;
    if (typeof saved.stormLevel === 'number') this.stormLevel = Math.max(1, saved.stormLevel);
    if (saved.upgrades) this.upgrades = { ...DEFAULT_UPGRADES, ...saved.upgrades };
    if (typeof saved.selectedPaint === 'string') this.selectedPaint = saved.selectedPaint;
    if (Array.isArray(saved.ownedPaints)) this.ownedPaints = saved.ownedPaints;
    if (typeof saved.bestCombo === 'number') this.drift.bestCombo = saved.bestCombo;
    if (typeof saved.maxAngleDeg === 'number') this.drift.maxAngleDeg = saved.maxAngleDeg;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.tabIndex = 0;
    this.mountEl.appendChild(this.renderer.domElement);

    // Scene + Horizon-Matched Crisp Alpine Twilight Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x88a9cc);
    this.scene.fog = new THREE.FogExp2(0x88a9cc, 0.0056);

    // Studio Environment Reflection (mandatory for realistic BMW metallic paint & chrome)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.62;
    pmrem.dispose();

    // Perspective camera (tight FOV isometric-like telephoto feel!)
    const w = Math.max(1, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(1, this.mountEl.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.5, 420);
    this.renderer.setSize(w, h, false);

    // Balanced Warm Golden-Hour Sun Key + Cool Alpine Blue Sky Fill
    const hemi = new THREE.HemisphereLight(0x6995c9, 0x3b4d63, 0.62);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xffcb90, 1.85);
    this.sunLight.position.set(38, 42, 28);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 135;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x7caee6, 0.55);
    rimLight.position.set(-42, 24, -36);
    this.scene.add(rimLight);

    // Build Procedural Assets, Town, Snow Grid & Hero BMW M3 Competition
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.snowGrid = new SnowGrid();
    this.town = createTownScene(this.textures, this.snowGrid, this.isSoftwareGl);
    this.scene.add(this.town.group);

    this.bmw = createBmwM3Model(this.textures);
    const initPaint =
      PAINT_FINISHES.find((p) => p.id === this.selectedPaint) ?? PAINT_FINISHES[0];
    this.bmw.setPaintFinish(initPaint);
    this.bmw.setPlowLevel(this.upgrades.plow);
    this.bmw.syncFromCar(this.car);
    this.scene.add(this.bmw.root);

    this.sound = new SoundEngine();

    // Initial camera pose framing hero BMW M3 + plaza fountain + full Clock Tower + alpine peaks
    this.camera.position.set(-20, 14.5, 32);
    _camCurrentLook.set(2, 3.2, -5);
    this.camera.lookAt(_camCurrentLook);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleWindowBlur);

    this.resizeObs = new ResizeObserver(() => this.handleResize());
    this.resizeObs.observe(this.mountEl);

    if (autostart) {
      this.phase = 'playing';
      document.body.dataset.state = 'playing';
      this.snapCameraToGameplay();
    } else {
      this.phase = 'title';
      document.body.dataset.state = 'title';
    }

    this.emitHud();
    this.lastTimestamp = performance.now();
    this.tick();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(1, this.mountEl.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private handleWindowBlur = (): void => {
    this.keysHeld.clear();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    const isRepeat = e.repeat;
    this.keysHeld.add(code);

    if (isRepeat) return;

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.shopOpen) {
        this.setShopOpen(false);
      } else if (this.phase === 'playing') {
        this.setPaused(true);
      } else if (this.phase === 'paused') {
        this.setPaused(false);
      }
      return;
    }

    if (code === 'KeyB' && (this.phase === 'playing' || this.shopOpen)) {
      this.setShopOpen(!this.shopOpen);
      return;
    }

    if (code === 'KeyC' && this.phase === 'playing') {
      this.toggleCameraMode();
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyR' && this.phase === 'playing') {
      this.resetCarPose();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  startGame(): void {
    this.sound.unlock();
    this.keysHeld.clear();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.shopOpen = false;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.snapCameraToGameplay();
    this.emitHud();
  }

  setPaused(paused: boolean): void {
    if (this.phase === 'title' || this.phase === 'victory') return;
    this.keysHeld.clear();
    if (!paused) this.shopOpen = false;
    this.phase = paused ? 'paused' : 'playing';
    document.body.dataset.state = paused ? 'paused' : 'playing';
    if (paused) this.sound.silenceLoops();
    this.emitHud();
  }

  setShopOpen(open: boolean): void {
    if (this.phase === 'title') return;
    this.sound.unlock();
    this.keysHeld.clear();
    this.shopOpen = open;
    if (open) {
      this.phase = 'paused';
      document.body.dataset.state = 'paused';
      this.sound.silenceLoops();
    } else {
      this.phase = 'playing';
      document.body.dataset.state = 'playing';
    }
    this.emitHud();
  }

  toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'iso' ? 'chase' : 'iso';
    this.emitHud();
  }

  toggleMute(): void {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.isMuted());
    this.emitHud();
  }

  resetCarPose(): void {
    this.car = createInitialCarState(SPAWN_POSE.x, SPAWN_POSE.z, SPAWN_POSE.yaw);
    this.drift.active = false;
    this.drift.currentPoints = 0;
    this.drift.multiplier = 1;
    this.bmw.syncFromCar(this.car);
    this.emitHud();
  }

  restartShift(advanceStorm = false): void {
    this.sound.unlock();
    this.keysHeld.clear();
    if (advanceStorm) {
      this.stormLevel += 1;
    }
    this.snowGrid.resetStorm(1.0);
    this.town.syncSnowCells(this.snowGrid, null);
    this.car = createInitialCarState(SPAWN_POSE.x, SPAWN_POSE.z, SPAWN_POSE.yaw);
    this.drift.active = false;
    this.drift.currentPoints = 0;
    this.drift.multiplier = 1;
    this.drift.bankedToast = null;
    this.shiftTime = 0;
    this.shopOpen = false;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.snapCameraToGameplay();
    this.persist();
    this.emitHud();
  }

  returnToTitle(): void {
    this.keysHeld.clear();
    this.shopOpen = false;
    this.phase = 'title';
    document.body.dataset.state = 'title';
    this.sound.silenceLoops();
    this.emitHud();
  }

  continueFreeRoam(): void {
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  buyUpgrade(id: UpgradeId): boolean {
    const def = SHOP_UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const current = this.upgrades[id];
    const cost = calculateUpgradeCost(def.costs, current);
    if (cost === null || this.cash < cost) return false;

    this.sound.unlock();
    this.cash -= cost;
    this.upgrades = { ...this.upgrades, [id]: current + 1 };
    if (id === 'plow') {
      this.bmw.setPlowLevel(this.upgrades.plow);
    }
    this.sound.playUpgradeBuy();
    this.persist();
    this.emitHud();
    return true;
  }

  selectOrBuyPaint(paintId: string): boolean {
    const finish = PAINT_FINISHES.find((p) => p.id === paintId);
    if (!finish) return false;
    this.sound.unlock();
    if (!this.ownedPaints.includes(paintId)) {
      if (this.cash < finish.cost) return false;
      this.cash -= finish.cost;
      this.ownedPaints = [...this.ownedPaints, paintId];
      this.sound.playUpgradeBuy();
    }
    this.selectedPaint = paintId;
    this.bmw.setPaintFinish(finish);
    this.persist();
    this.emitHud();
    return true;
  }

  private persist(): void {
    saveProgress({
      cash: Math.round(this.cash),
      totalCashEarned: Math.round(this.totalCashEarned),
      stormLevel: this.stormLevel,
      upgrades: this.upgrades,
      selectedPaint: this.selectedPaint,
      ownedPaints: this.ownedPaints,
      bestCombo: this.drift.bestCombo,
      maxAngleDeg: this.drift.maxAngleDeg,
    });
  }

  private readInputs() {
    const throttle =
      this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0;
    const brake =
      this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') ? 1 : 0;
    const left =
      this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') ? 1 : 0;
    const right =
      this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') ? 1 : 0;
    const handbrake = this.keysHeld.has('Space');
    const boost =
      this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight');

    return {
      throttle,
      brake,
      steer: right - left,
      handbrake,
      boost,
    };
  }

  private snapCameraToGameplay(): void {
    if (this.cameraMode === 'iso') {
      _camGoalPos.set(this.car.x - 16, 19.5, this.car.z + 24);
    } else {
      const fx = Math.cos(this.car.yaw);
      const fz = Math.sin(this.car.yaw);
      _camGoalPos.set(this.car.x - fx * 12, 6.2, this.car.z - fz * 12);
    }
    this.camera.position.copy(_camGoalPos);
    _camCurrentLook.set(this.car.x + 2, 0.8, this.car.z - 2);
    this.camera.lookAt(_camCurrentLook);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.step(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private step(dt: number): void {
    this.simTime += dt;

    // Gentle snow & chimney smoke always stay alive
    this.town.updateParticles(dt, this.simTime);

    if (this.phase === 'title') {
      // Atmospheric Live World Camera Pan orbiting the town plaza, BMW M3 & Clock Tower vista
      this.tourAngle += dt * 0.14;
      const rx = 29;
      const rz = 26;
      _camGoalPos.set(
        -Math.sin(this.tourAngle) * rx,
        13.5 + Math.sin(this.tourAngle * 1.4) * 1.2,
        Math.cos(this.tourAngle) * rz + 6
      );
      _camGoalLook.set(0, 3.5, -5);
      const damp = 1 - Math.exp(-2.8 * dt);
      this.camera.position.lerp(_camGoalPos, damp);
      _camCurrentLook.lerp(_camGoalLook, damp);
      this.camera.lookAt(_camCurrentLook);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'victory') {
      return;
    }

    // Active Playing Loop with hitstop micro-freeze on heavy impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.1);
      this.updateCamera(dt);
      return;
    }

    this.shiftTime += dt;
    const input = this.readInputs();
    const plowPos = getPlowWorldCenter(this.car);
    const snowUnderPlow = this.snowGrid.sampleSnowAt(plowPos.x, plowPos.z);

    // Run 2 substeps for ultra-crisp, stable drift tire slip physics even on slow frames
    const subSteps = 2;
    const subDt = dt / subSteps;
    const prevCol = this.car.collisionIntensity;
    for (let s = 0; s < subSteps; s++) {
      stepCarPhysics(
        this.car,
        input,
        subDt,
        this.upgrades,
        snowUnderPlow,
        this.simTime
      );
    }

    if (this.car.collisionIntensity > prevCol + 0.18) {
      this.sound.playImpact(this.car.collisionIntensity);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + this.car.collisionIntensity * 0.55);
      if (this.car.collisionIntensity > 0.5) {
        this.hitstopTimer = 0.04;
      }
    }

    // Plow Snow & Stamp Tire Tracks
    const plowCenter = getPlowWorldCenter(this.car);
    const bladeWidth = getPlowWidth(this.upgrades.plow);
    const clearRes = this.snowGrid.plowAt(
      plowCenter.x,
      plowCenter.z,
      this.car.yaw,
      bladeWidth,
      this.stormLevel,
      this.car.isDrifting
    );

    const dirtySet = clearRes.changedIndices;
    if (this.car.isDrifting || this.car.isHandbraking || this.car.isBoosting) {
      const [rl, rr] = getRearWheelPositions(this.car);
      const trackIntensity = this.car.isDrifting ? 0.92 : 0.65;
      const i1 = this.snowGrid.stampTireTrack(rl.x, rl.z, trackIntensity);
      const i2 = this.snowGrid.stampTireTrack(rr.x, rr.z, trackIntensity);
      if (i1 >= 0) dirtySet.push(i1);
      if (i2 >= 0) dirtySet.push(i2);
    }

    if (dirtySet.length > 0) {
      this.town.syncSnowCells(this.snowGrid, dirtySet);
    }

    if (clearRes.cashEarned > 0) {
      this.pendingSnowCash += clearRes.cashEarned;
      if (this.pendingSnowCash >= 1) {
        const grant = Math.floor(this.pendingSnowCash);
        this.pendingSnowCash -= grant;
        this.cash += grant;
        this.totalCashEarned += grant;
      }
    }

    // Spawn billowing snow plow spray off blade edges!
    if (clearRes.clearedAmount > 0.08 && this.car.speedMag > 1.8) {
      const sideX = -Math.sin(this.car.yaw);
      const sideZ = Math.cos(this.car.yaw);
      const burstCount = Math.min(4, Math.ceil(clearRes.clearedAmount * 0.6));
      for (let i = 0; i < burstCount; i++) {
        const side = Math.random() > 0.5 ? 1 : -1;
        const spread = (Math.random() * 0.9 + 0.35) * bladeWidth * 0.45 * side;
        this.town.spawnSnowBurst(
          plowCenter.x + sideX * spread,
          0.35,
          plowCenter.z + sideZ * spread,
          this.car.vx * 0.45 + sideX * side * (3.2 + Math.random() * 3.5),
          2.6 + Math.random() * 2.8,
          this.car.vz * 0.45 + sideZ * side * (3.2 + Math.random() * 3.5),
          0.55 + Math.random() * 0.55,
          0.55 + Math.random() * 0.35
        );
      }
    }

    // Rear tire drift snow roost plumes!
    if (this.car.isDrifting && Math.random() < 0.85) {
      const [rl, rr] = getRearWheelPositions(this.car);
      for (const wp of [rl, rr]) {
        this.town.spawnSnowBurst(
          wp.x,
          0.22,
          wp.z,
          -this.car.vx * 0.25 + (Math.random() - 0.5) * 2.2,
          1.4 + Math.random() * 1.9,
          -this.car.vz * 0.25 + (Math.random() - 0.5) * 2.2,
          0.62 + Math.random() * 0.45,
          0.65 + Math.random() * 0.35
        );
      }
    }

    // Update Drift Combo Scoring
    const driftRes = updateDriftScoring(
      this.drift,
      this.car,
      dt,
      this.upgrades,
      clearRes.clearedAmount
    );
    if (driftRes.justBanked && driftRes.bankedCash > 0) {
      this.cash += driftRes.bankedCash;
      this.totalCashEarned += driftRes.bankedCash;
      this.toastClearTimer = 2.6;
      this.sound.playComboBank(this.drift.multiplier);
      this.persist();
    }
    if (this.toastClearTimer > 0) {
      this.toastClearTimer -= dt;
      if (this.toastClearTimer <= 0) {
        this.drift.bankedToast = null;
      }
    }

    // Sync hero BMW M3 3D mesh, audio, shadow frustum follow, & camera
    this.bmw.syncFromCar(this.car);
    this.sound.updateContinuous(this.car, clearRes.clearedAmount, true);

    // Keep shadow frustum centered on player for razor-sharp shadows everywhere in town
    this.sunLight.position.set(this.car.x + 36, 48, this.car.z + 32);
    this.sunLight.target.position.set(this.car.x, 0, this.car.z);

    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);
    this.updateCamera(dt);

    // Check Shift Complete Victory threshold (once per storm)
    const clearedPct = this.snowGrid.getClearedPercentage();
    if (clearedPct >= SHIFT_TARGET_PCT && this.phase === 'playing') {
      this.phase = 'victory';
      document.body.dataset.state = 'gameover';
      this.sound.silenceLoops();
      this.sound.playVictoryFanfare();
      this.persist();
      this.emitHud();
      return;
    }

    // Throttle React HUD updates to ~14 Hz
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.07) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateCamera(dt: number): void {
    const lookAheadX = this.car.vx * 0.24;
    const lookAheadZ = this.car.vz * 0.24;

    if (this.cameraMode === 'iso') {
      const speedPull = Math.min(4.5, this.car.speedMag * 0.14);
      _camGoalPos.set(
        this.car.x - 14.5 - speedPull * 0.55 + lookAheadX * 0.35,
        18.2 + speedPull * 0.65,
        this.car.z + 23.0 + speedPull * 0.85 + lookAheadZ * 0.35
      );
      _camGoalLook.set(
        this.car.x + lookAheadX * 0.65,
        0.9,
        this.car.z + lookAheadZ * 0.65
      );
    } else {
      // Dynamic low chase camera showing off BMW M3 Competition wide rear haunches & quad exhaust!
      const velYaw =
        this.car.speedMag > 4.5
          ? Math.atan2(this.car.vz, this.car.vx)
          : this.car.yaw;
      const blendYaw = this.car.yaw + Math.atan2(
        Math.sin(velYaw - this.car.yaw),
        Math.cos(velYaw - this.car.yaw)
      ) * 0.35;
      const fx = Math.cos(blendYaw);
      const fz = Math.sin(blendYaw);
      _camGoalPos.set(
        this.car.x - fx * 10.6,
        4.1 + Math.min(1.0, this.car.speedMag * 0.025),
        this.car.z - fz * 10.6
      );
      _camGoalLook.set(
        this.car.x + fx * 4.5,
        1.1,
        this.car.z + fz * 4.5
      );
    }

    const posDamp = 1 - Math.exp(-5.4 * dt);
    const lookDamp = 1 - Math.exp(-7.5 * dt);
    this.camera.position.lerp(_camGoalPos, posDamp);
    _camCurrentLook.lerp(_camGoalLook, lookDamp);

    // Subtle trauma * trauma shake on heavy impacts
    if (this.shakeTrauma > 0.01) {
      const s = this.shakeTrauma * this.shakeTrauma * 0.55;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s * 0.7;
    }

    // Subtle dynamic FOV kick during twin-turbo boost
    const targetFov = this.car.isBoosting ? 46.5 : 42;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(_camCurrentLook);
  }

  private emitHud(): void {
    const absSlipDeg = Math.round((Math.abs(this.car.slipAngle) * 180) / Math.PI);
    this.onHudUpdate({
      phase: this.phase,
      shopOpen: this.shopOpen,
      cameraMode: this.cameraMode,
      muted: this.sound.isMuted(),
      cash: Math.round(this.cash),
      totalCashEarned: Math.round(this.totalCashEarned),
      stormLevel: this.stormLevel,
      clearedPct: Math.round(this.snowGrid.getClearedPercentage()),
      targetPct: SHIFT_TARGET_PCT,
      shiftTime: Math.round(this.shiftTime),
      speedKmh: Math.round(this.car.speedMag * 3.6),
      gear: this.car.gear,
      rpm: Math.round(this.car.rpm),
      boostFuel: Math.round(this.car.boostFuel),
      slipAngleDeg: absSlipDeg,
      surface: this.car.surface,
      driftActive: this.drift.active,
      driftPoints: Math.round(this.drift.currentPoints),
      driftMultiplier: this.drift.multiplier,
      driftAngleDeg: Math.round(this.drift.peakAngleDeg),
      driftComboPct: this.drift.active
        ? Math.max(0, Math.min(1, this.drift.comboTimer / DRIFT_GRACE_DURATION))
        : 0,
      driftBankedToast: this.drift.bankedToast,
      bestCombo: Math.round(this.drift.bestCombo),
      maxAngleDeg: Math.round(this.drift.maxAngleDeg),
      totalDriftPoints: Math.round(this.drift.totalDriftPoints),
      upgrades: this.upgrades,
      selectedPaint: this.selectedPaint,
      ownedPaints: this.ownedPaints,
      plowWidthMeters: getPlowWidth(this.upgrades.plow),
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleWindowBlur);
    this.resizeObs.disconnect();
    this.sound.dispose();
    this.bmw.dispose();
    this.town.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.mountEl) {
      this.mountEl.removeChild(this.renderer.domElement);
    }
  }
}
