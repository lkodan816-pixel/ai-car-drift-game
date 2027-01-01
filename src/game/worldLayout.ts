import type { AabbCollider, BuildingDef, CircleCollider, SurfaceType } from './types';

export const WORLD_HALF_SIZE = 72;
export const DRIVE_BOUNDARY = 60;
export const RING_X = 44;
export const RING_Z = 38;
export const ROAD_HALF_WIDTH = 6.2; // 12.4m wide roads for wide M3 drifts
export const PLAZA_OUTER_RADIUS = 19.5;
export const FOUNTAIN_RADIUS = 4.0;

// Frozen pond center in SE quadrant (drivable low-grip ice surface)
export const POND_CENTER = { x: 26, z: 21 };
export const POND_RADII = { rx: 9.2, rz: 7.4 };

// Player spawn on south edge of town plaza facing east (+X) with wide open sightline
export const SPAWN_POSE = {
  x: -2,
  z: 12.5,
  yaw: 0,
};

export const TOWN_BUILDINGS: BuildingDef[] = [
  // Tall Alpine Clock Tower landmark framed on the north edge of the plaza
  {
    id: 'clock-tower',
    x: 0,
    z: -24.5,
    width: 6.4,
    depth: 6.4,
    height: 15.5,
    rotation: 0,
    style: 'tower',
    roofColor: 0x3b4958,
    wallColor: 0xe6dfd3,
  },
  // Cozy Chalets framing the NW quadrant
  {
    id: 'chalet-nw-1',
    x: -26,
    z: -23,
    width: 11.5,
    depth: 8.2,
    height: 5.8,
    rotation: 0,
    style: 'chalet',
    roofColor: 0x5c3a28,
    wallColor: 0xdccbb2,
    hasChimney: true,
  },
  {
    id: 'chalet-nw-2',
    x: -57,
    z: -24,
    width: 9.0,
    depth: 10.5,
    height: 6.4,
    rotation: Math.PI / 2,
    style: 'lodge',
    roofColor: 0x4b3226,
    wallColor: 0xb98d66,
    hasChimney: true,
  },
  {
    id: 'bakery-nw-3',
    x: -26,
    z: -51.5,
    width: 12.0,
    depth: 7.8,
    height: 5.4,
    rotation: 0,
    style: 'bakery',
    roofColor: 0x6b352c,
    wallColor: 0xe8dfd0,
    hasChimney: true,
  },
  // Cozy Chalets framing the NE quadrant
  {
    id: 'lodge-ne-1',
    x: 26,
    z: -23,
    width: 12.0,
    depth: 8.5,
    height: 6.6,
    rotation: 0,
    style: 'lodge',
    roofColor: 0x404d5c,
    wallColor: 0xc8a47e,
    hasChimney: true,
  },
  {
    id: 'shop-ne-2',
    x: 24,
    z: -51.5,
    width: 11.2,
    depth: 8.0,
    height: 5.2,
    rotation: 0,
    style: 'shop',
    roofColor: 0x3b4d42,
    wallColor: 0xe3d6c3,
    hasChimney: true,
  },
  {
    id: 'chalet-ne-3',
    x: 57,
    z: -20,
    width: 9.2,
    depth: 10.8,
    height: 6.2,
    rotation: Math.PI / 2,
    style: 'chalet',
    roofColor: 0x5c3a28,
    wallColor: 0xd9cab4,
    hasChimney: true,
  },
  // SW Quadrant village cluster
  {
    id: 'shop-sw-1',
    x: -25.5,
    z: 22.5,
    width: 11.8,
    depth: 8.0,
    height: 5.5,
    rotation: 0,
    style: 'shop',
    roofColor: 0x63382d,
    wallColor: 0xdfd3bf,
    hasChimney: true,
  },
  {
    id: 'barn-sw-2',
    x: -57.5,
    z: 20,
    width: 9.5,
    depth: 11.5,
    height: 6.4,
    rotation: Math.PI / 2,
    style: 'barn',
    roofColor: 0x593026,
    wallColor: 0x8f5b3c,
    hasChimney: false,
  },
  {
    id: 'chalet-sw-3',
    x: -24,
    z: 51.5,
    width: 11.4,
    depth: 8.2,
    height: 5.6,
    rotation: 0,
    style: 'chalet',
    roofColor: 0x45352b,
    wallColor: 0xcab08d,
    hasChimney: true,
  },
  // SE Quadrant (near frozen alpine pond)
  {
    id: 'lodge-se-1',
    x: 24,
    z: 51.5,
    width: 12.2,
    depth: 8.2,
    height: 6.0,
    rotation: 0,
    style: 'lodge',
    roofColor: 0x3b4859,
    wallColor: 0xd8c6ae,
    hasChimney: true,
  },
  {
    id: 'chalet-se-2',
    x: 57.5,
    z: 20,
    width: 9.2,
    depth: 11.0,
    height: 5.9,
    rotation: Math.PI / 2,
    style: 'chalet',
    roofColor: 0x583626,
    wallColor: 0xe3d8c6,
    hasChimney: true,
  },
  // Distant framing chalets on north slope for rich vista
  {
    id: 'north-chalet-left',
    x: -4,
    z: -54,
    width: 10.5,
    depth: 7.4,
    height: 5.2,
    rotation: 0,
    style: 'bakery',
    roofColor: 0x3c4d42,
    wallColor: 0xe6dac6,
    hasChimney: true,
  },
];

// Streetlamp positions lining the main ring and plaza
export const LAMP_POSITIONS: Array<{ x: number; z: number }> = [
  // Around central plaza
  { x: 11.5, z: 16.5 },
  { x: -11.5, z: 16.5 },
  { x: 11.5, z: -16.5 },
  { x: -11.5, z: -16.5 },
  { x: 16.5, z: 11.5 },
  { x: -16.5, z: 11.5 },
  { x: 16.5, z: -11.5 },
  { x: -16.5, z: -11.5 },
  // Along ring road outer corners
  { x: -37, z: 31 },
  { x: 37, z: 31 },
  { x: -37, z: -31 },
  { x: 37, z: -31 },
  { x: -37, z: 0 },
  { x: 37, z: 0 },
  { x: 0, z: 31 },
  { x: 0, z: -31 },
];

export function isOnPond(x: number, z: number): boolean {
  const dx = (x - POND_CENTER.x) / POND_RADII.rx;
  const dz = (z - POND_CENTER.z) / POND_RADII.rz;
  return dx * dx + dz * dz <= 1.0;
}

export function isOnPlaza(x: number, z: number): boolean {
  const r2 = x * x + z * z;
  return r2 <= PLAZA_OUTER_RADIUS * PLAZA_OUTER_RADIUS;
}

export function isOnRoad(x: number, z: number): boolean {
  const hw = ROAD_HALF_WIDTH;

  // Ring road segments with rounded corners feel
  const inNorthSouthBounds = Math.abs(z) <= RING_Z + hw;
  const inEastWestBounds = Math.abs(x) <= RING_X + hw;

  if (inEastWestBounds && Math.abs(Math.abs(z) - RING_Z) <= hw) {
    return true;
  }
  if (inNorthSouthBounds && Math.abs(Math.abs(x) - RING_X) <= hw) {
    return true;
  }

  // Cardinal spokes connecting plaza to ring road
  if (Math.abs(x) <= hw * 0.92 && Math.abs(z) <= RING_Z + hw) {
    return true;
  }
  if (Math.abs(z) <= hw * 0.92 && Math.abs(x) <= RING_X + hw) {
    return true;
  }

  // Small spur road from East & South straight into the frozen pond drift sheet
  if (x >= 18 && x <= 44 && Math.abs(z - 21) <= 4.0) {
    return true;
  }

  return isOnPlaza(x, z);
}

/**
 * Returns true if the world position (x, z) is a snow-plowable road/plaza cell.
 */
export function isPlowableAt(x: number, z: number): boolean {
  const r2 = x * x + z * z;
  if (r2 < (FOUNTAIN_RADIUS + 0.6) * (FOUNTAIN_RADIUS + 0.6)) return false;
  return isOnRoad(x, z);
}

export function getSurfaceTypeAt(x: number, z: number): SurfaceType {
  if (isOnPond(x, z)) return 'ice';
  if (isOnPlaza(x, z)) return 'plaza';
  if (isOnRoad(x, z)) return 'asphalt';
  return 'snow';
}

/**
 * Smooth rolling elevation for outer alpine hills & horizon mountain ring.
 * Keeps the entire playable town basin flat (y = 0) for crisp drift physics.
 */
export function getGroundHeightAt(x: number, z: number): number {
  const dBox = Math.max(Math.abs(x), Math.abs(z));
  if (dBox <= 62) return 0;

  const t = Math.min(1, (dBox - 62) / 55);
  const smooth = t * t * (3 - 2 * t);

  // Rolling hills + jagged alpine ridges further back
  const angle = Math.atan2(z, x);
  const ridgeA = Math.sin(angle * 7 + 0.4) * 0.5 + 0.5;
  const ridgeB = Math.cos(angle * 13 - 1.2) * 0.5 + 0.5;
  const hill =
    Math.sin(x * 0.055) * Math.cos(z * 0.055) * 4.5 +
    Math.sin(x * 0.025 + z * 0.03) * 6.0;

  const farT = Math.max(0, (dBox - 88) / 80);
  const peakHeight = farT * farT * (28 + ridgeA * 26 + ridgeB * 14);

  return Math.max(0, smooth * (7.5 + hill * 0.65) + peakHeight);
}

export function buildBuildingColliders(): AabbCollider[] {
  return TOWN_BUILDINGS.map((b) => {
    const isRotated = Math.abs(Math.sin(b.rotation)) > 0.5;
    return {
      x: b.x,
      z: b.z,
      halfW: (isRotated ? b.depth : b.width) * 0.5,
      halfD: (isRotated ? b.width : b.depth) * 0.5,
      rotation: 0,
    };
  });
}

export function buildStaticCircleColliders(): CircleCollider[] {
  const colliders: CircleCollider[] = [
    { x: 0, z: 0, radius: FOUNTAIN_RADIUS, kind: 'fountain' },
  ];
  for (const lamp of LAMP_POSITIONS) {
    colliders.push({ x: lamp.x, z: lamp.z, radius: 0.45, kind: 'lamp' });
  }
  return colliders;
}

// Deterministic pseudo-random helper for repeatable pine tree and rock placement
function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface TreeInstanceDef {
  x: number;
  z: number;
  y: number;
  scale: number;
  rotation: number;
  tint: number;
}

export function generateTreeLayout(): TreeInstanceDef[] {
  const rand = seededRandom(20270101);
  const trees: TreeInstanceDef[] = [];
  const buildings = buildBuildingColliders();

  const isBlocked = (x: number, z: number, minPad: number) => {
    if (isOnRoad(x, z)) return true;
    if (isOnPond(x, z)) return true;
    // Also keep shoulder clear beside roads
    for (let dx = -minPad; dx <= minPad; dx += minPad) {
      for (let dz = -minPad; dz <= minPad; dz += minPad) {
        if (isOnRoad(x + dx, z + dz)) return true;
        if (isOnPond(x + dx, z + dz)) return true;
      }
    }
    for (const b of buildings) {
      if (
        Math.abs(x - b.x) < b.halfW + 3.2 &&
        Math.abs(z - b.z) < b.halfD + 3.2
      ) {
        return true;
      }
    }
    return false;
  };

  // Town courtyard & pocket pine groves
  for (let i = 0; i < 65; i++) {
    const x = (rand() * 2 - 1) * 59;
    const z = (rand() * 2 - 1) * 56;
    if (isBlocked(x, z, 2.8)) continue;
    trees.push({
      x,
      z,
      y: getGroundHeightAt(x, z),
      scale: 0.8 + rand() * 0.45,
      rotation: rand() * Math.PI * 2,
      tint: rand(),
    });
  }

  // Dense alpine forest ring framing the natural perimeter (outside playable area)
  for (let i = 0; i < 190; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 64 + rand() * 44;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = getGroundHeightAt(x, z);
    if (y > 26) continue;
    trees.push({
      x,
      z,
      y,
      scale: 0.95 + rand() * 0.75,
      rotation: rand() * Math.PI * 2,
      tint: rand(),
    });
  }

  return trees;
}

export const BUILDING_COLLIDERS = buildBuildingColliders();
export const STATIC_CIRCLE_COLLIDERS = buildStaticCircleColliders();
