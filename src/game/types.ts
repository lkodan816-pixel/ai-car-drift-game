export type GamePhase = 'title' | 'playing' | 'paused' | 'victory';
export type CameraMode = 'iso' | 'chase';
export type SurfaceType = 'asphalt' | 'snow' | 'ice' | 'plaza';

export type UpgradeId = 'engine' | 'diff' | 'plow' | 'suspension';

export interface UpgradeLevels {
  engine: number;
  diff: number;
  plow: number;
  suspension: number;
}

export interface PaintFinish {
  id: string;
  name: string;
  hex: number;
  css: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  cost: number;
  caliperHex: number;
}

export interface ShopUpgradeDef {
  id: UpgradeId;
  name: string;
  subtitle: string;
  maxLevel: number;
  costs: number[];
  statLabel: (level: number) => string;
}

export interface ControlInputs {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. +1 (right)
  handbrake: boolean;
  boost: boolean;
}

export interface CarState {
  x: number;
  z: number;
  yaw: number; // radians, 0 = +X, PI/2 = +Z
  vx: number; // world m/s
  vz: number; // world m/s
  omega: number; // yaw angular velocity rad/s
  steerAngle: number; // current front wheel angle (radians)
  speed: number; // signed forward speed (m/s)
  speedMag: number; // magnitude (m/s)
  slipAngle: number; // radians (body vs velocity)
  lateralSpeed: number; // local lateral speed (m/s)
  rpm: number; // 900..7200
  gear: number; // -1 = R, 1..8
  boostFuel: number; // 0..100
  isBoosting: boolean;
  isDrifting: boolean;
  isHandbraking: boolean;
  isBraking: boolean;
  pitch: number; // visual squat/dive radians
  roll: number; // visual corner roll radians
  wheelSpin: number; // cumulative radians
  surface: SurfaceType;
  snowUnderPlow: number; // 0..1
  lastShiftTime: number; // triggers BOV audio
  justShiftedUp: boolean;
  hitFlashTimer: number;
  collisionIntensity: number; // 0..1 pulse for audio/shake
}

export interface DriftState {
  active: boolean;
  currentPoints: number;
  multiplier: number;
  duration: number;
  peakAngleDeg: number;
  comboTimer: number; // grace timer before banking
  bankedToast: {
    points: number;
    cash: number;
    label: string;
    id: number;
  } | null;
  totalDriftPoints: number;
  bestCombo: number;
  maxAngleDeg: number;
}

export interface BuildingDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotation: number;
  style: 'chalet' | 'lodge' | 'bakery' | 'shop' | 'barn' | 'tower';
  roofColor: number;
  wallColor: number;
  hasChimney?: boolean;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  kind: 'fountain' | 'tree' | 'lamp' | 'rock' | 'post';
}

export interface AabbCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  rotation: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  shopOpen: boolean;
  cameraMode: CameraMode;
  muted: boolean;
  cash: number;
  totalCashEarned: number;
  stormLevel: number;
  clearedPct: number;
  targetPct: number;
  shiftTime: number;
  speedKmh: number;
  gear: number;
  rpm: number;
  boostFuel: number;
  slipAngleDeg: number;
  surface: SurfaceType;
  driftActive: boolean;
  driftPoints: number;
  driftMultiplier: number;
  driftAngleDeg: number;
  driftComboPct: number; // 0..1 remaining grace timer
  driftBankedToast: DriftState['bankedToast'];
  bestCombo: number;
  maxAngleDeg: number;
  totalDriftPoints: number;
  upgrades: UpgradeLevels;
  selectedPaint: string;
  ownedPaints: string[];
  plowWidthMeters: number;
}

export const PAINT_FINISHES: PaintFinish[] = [
  {
    id: 'isle-of-man',
    name: 'Isle of Man Green',
    hex: 0x0b5241,
    css: '#0b5241',
    metalness: 0.72,
    roughness: 0.24,
    clearcoat: 1.0,
    cost: 0,
    caliperHex: 0xd9a62e,
  },
  {
    id: 'alpine-white',
    name: 'Alpine White',
    hex: 0xe8edf2,
    css: '#e8edf2',
    metalness: 0.18,
    roughness: 0.26,
    clearcoat: 1.0,
    cost: 250,
    caliperHex: 0xd12626,
  },
  {
    id: 'portimao-blue',
    name: 'Frozen Portimao Blue',
    hex: 0x1c4b94,
    css: '#1c4b94',
    metalness: 0.65,
    roughness: 0.34,
    clearcoat: 0.75,
    cost: 400,
    caliperHex: 0xe0aa26,
  },
  {
    id: 'toronto-red',
    name: 'Toronto Red Metallic',
    hex: 0xa61d24,
    css: '#a61d24',
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 1.0,
    cost: 550,
    caliperHex: 0xd9a62e,
  },
  {
    id: 'sao-paulo',
    name: 'Sao Paulo Yellow',
    hex: 0xd8c92e,
    css: '#d8c92e',
    metalness: 0.35,
    roughness: 0.24,
    clearcoat: 1.0,
    cost: 750,
    caliperHex: 0x1a1e24,
  },
  {
    id: 'frozen-black',
    name: 'Frozen Black Satin',
    hex: 0x1e2229,
    css: '#1e2229',
    metalness: 0.58,
    roughness: 0.42,
    clearcoat: 0.45,
    cost: 900,
    caliperHex: 0xd12626,
  },
];

export const SHOP_UPGRADES: ShopUpgradeDef[] = [
  {
    id: 'engine',
    name: 'S58 Twin-Turbo Tune',
    subtitle: 'Higher boost, torque & top speed',
    maxLevel: 4,
    costs: [180, 360, 620, 980],
    statLabel: (lvl) => `${503 + lvl * 75} HP`,
  },
  {
    id: 'plow',
    name: 'Wide Carbon Plow',
    subtitle: 'Wider clearing swath & less drag',
    maxLevel: 4,
    costs: [150, 300, 520, 820],
    statLabel: (lvl) => `${(2.9 + lvl * 0.55).toFixed(1)} m`,
  },
  {
    id: 'diff',
    name: 'M Drift Diff & Tires',
    subtitle: 'Smoother slip angle & drift cash',
    maxLevel: 4,
    costs: [160, 320, 560, 880],
    statLabel: (lvl) => `+${lvl * 25}% drift`,
  },
  {
    id: 'suspension',
    name: 'Coilovers & Nitro',
    subtitle: 'Faster boost refill & crisp control',
    maxLevel: 4,
    costs: [140, 290, 500, 790],
    statLabel: (lvl) => `Stage ${lvl + 1}`,
  },
];

export const DEFAULT_UPGRADES: UpgradeLevels = {
  engine: 0,
  diff: 0,
  plow: 0,
  suspension: 0,
};

export function getPlowWidth(plowLevel: number): number {
  return 2.9 + plowLevel * 0.55;
}
