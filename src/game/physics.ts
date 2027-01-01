import {
  BUILDING_COLLIDERS,
  DRIVE_BOUNDARY,
  getSurfaceTypeAt,
  STATIC_CIRCLE_COLLIDERS,
} from './worldLayout';
import type { CarState, ControlInputs, UpgradeLevels } from './types';

// BMW M3 Competition (G80) authentic chassis dimensions (meters)
export const CAR_HALF_LENGTH = 2.38;
export const CAR_HALF_WIDTH = 0.96;
export const WHEELBASE = 2.86;
export const FRONT_AXLE = 1.44;
export const REAR_AXLE = 1.42;
export const PLOW_OFFSET = 2.95; // distance from car center to front plow blade

// 8-speed M Steptronic gear thresholds (m/s)
const GEAR_MAX_SPEEDS = [10.5, 16.5, 22.5, 29.0, 36.0, 44.0, 52.0, 62.0];

export function createInitialCarState(x = -2, z = 12.5, yaw = 0): CarState {
  return {
    x,
    z,
    yaw,
    vx: 0,
    vz: 0,
    omega: 0,
    steerAngle: 0,
    speed: 0,
    speedMag: 0,
    slipAngle: 0,
    lateralSpeed: 0,
    rpm: 950,
    gear: 1,
    boostFuel: 100,
    isBoosting: false,
    isDrifting: false,
    isHandbraking: false,
    isBraking: false,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
    surface: 'plaza',
    snowUnderPlow: 0,
    lastShiftTime: 0,
    justShiftedUp: false,
    hitFlashTimer: 0,
    collisionIntensity: 0,
  };
}

/**
 * Simplified Pacejka "Magic Formula" lateral grip curve.
 * Provides authentic progressive breakaway into wide, controllable drifts
 * instead of snappy arcade spinning.
 */
export function pacejkaLateralForce(
  slipAngleRad: number,
  peakGrip: number,
  stiffnessB = 6.2,
  shapeC = 1.32
): number {
  const bx = stiffnessB * slipAngleRad;
  return peakGrip * Math.sin(shapeC * Math.atan(bx));
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Advances the realistic BMW M3 Competition drift physics by fixed/clamped dt.
 */
export function stepCarPhysics(
  car: CarState,
  input: ControlInputs,
  dt: number,
  upgrades: UpgradeLevels,
  snowDepthAtPlow: number,
  simTime: number
): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  if (safeDt <= 0) return;

  car.justShiftedUp = false;
  car.collisionIntensity = Math.max(0, car.collisionIntensity - safeDt * 3.8);
  car.hitFlashTimer = Math.max(0, car.hitFlashTimer - safeDt);

  const surface = getSurfaceTypeAt(car.x, car.z);
  car.surface = surface;
  car.snowUnderPlow = clamp(snowDepthAtPlow, 0, 1);

  // Transform world velocity into car local frame (x = forward, z = right)
  const cosY = Math.cos(car.yaw);
  const sinY = Math.sin(car.yaw);
  let vFwd = car.vx * cosY + car.vz * sinY;
  let vLat = -car.vx * sinY + car.vz * cosY;

  const prevGear = car.gear;
  const speedMag = Math.hypot(vFwd, vLat);

  // Surface grip & rolling drag profile
  // Bare/plowed asphalt feels crisp; deep snow feels playful & slidey; frozen pond is silky low-grip ice!
  const snowMix = surface === 'ice' ? 0 : surface === 'snow' ? 1 : car.snowUnderPlow;
  const baseMu =
    surface === 'ice'
      ? 0.44
      : surface === 'asphalt'
      ? 1.18 - snowMix * 0.34
      : surface === 'plaza'
      ? 1.08 - snowMix * 0.30
      : 0.72;

  const diffGripBonus = 1 + upgrades.diff * 0.055;
  const mu = baseMu * diffGripBonus;

  // Engine & Boost specs (S58 3.0L Twin-Turbo Inline-6)
  const enginePower = 1 + upgrades.engine * 0.14;
  const topSpeed = (29.5 + upgrades.engine * 3.2) * (input.boost && car.boostFuel > 4 ? 1.24 : 1.0);
  const boostRefillRate = 11 + upgrades.suspension * 4.5;

  const wantBoost =
    input.boost && input.throttle > 0.1 && car.boostFuel > 2 && vFwd > 2.5;
  car.isBoosting = wantBoost;
  if (wantBoost) {
    car.boostFuel = Math.max(0, car.boostFuel - 28 * safeDt);
  } else {
    car.boostFuel = Math.min(100, car.boostFuel + (car.isDrifting ? boostRefillRate * 1.6 : boostRefillRate * 0.75) * safeDt);
  }

  // Smooth steering angle with speed-sensitive reduction + subtle counter-steer feel
  const maxSteer = 0.56 - Math.min(0.18, speedMag * 0.0045);
  const targetSteer = -input.steer * maxSteer;
  const steerSpeed = 8.2 + upgrades.suspension * 1.4;
  car.steerAngle += (targetSteer - car.steerAngle) * Math.min(1, safeDt * steerSpeed);

  // Wait — coordinate sign check!
  // With Three.js right-handed axes (+X forward, +Z right):
  // Turning RIGHT (steer > 0) means yaw increases (rotating +X toward +Z).
  // Wait: if yaw increases positively, cos(yaw), sin(yaw) moves +X toward +Z (right from top-down looking down -Y!).
  // Therefore steer > 0 => positive yaw rate => positive steerAngle toward right!
  const effectiveSteer = -car.steerAngle;

  // Longitudinal engine / brake force
  let aLong = 0;
  const reverseIntent = input.brake > 0.05 && vFwd < 1.2;
  car.isBraking = input.brake > 0.05 && vFwd > 0.5;
  car.isHandbraking = input.handbrake;

  if (input.throttle > 0.01) {
    const torqueCurve = 0.72 + 0.28 * Math.sin(clamp(car.rpm / 7200, 0, 1) * Math.PI);
    const speedFade = clamp(1 - Math.max(0, vFwd) / (topSpeed * 1.12), 0, 1);
    const boostMult = wantBoost ? 1.42 : 1.0;
    aLong += 19.5 * enginePower * torqueCurve * boostMult * input.throttle * (0.25 + 0.75 * speedFade);
  }

  if (reverseIntent) {
    const revFade = clamp(1 - Math.max(0, -vFwd) / 11.5, 0, 1);
    aLong -= 12.0 * enginePower * input.brake * revFade;
  } else if (input.brake > 0.01) {
    aLong -= 24.5 * input.brake;
  }

  if (input.handbrake) {
    // Handbrake gently scrubs forward speed while aggressively freeing rear lateral grip
    const hbSign = vFwd >= 0 ? -1 : 1;
    if (speedMag > 0.4) {
      aLong += hbSign * 6.8;
    }
  }

  // Rolling resistance, aerodynamic drag, and snow plow pushing resistance
  const plowDragReduction = Math.max(0.45, 1 - upgrades.plow * 0.14);
  const snowPushDrag =
    car.snowUnderPlow * (surface === 'asphalt' || surface === 'plaza' ? 1.8 : 2.6) * plowDragReduction;
  const dragCoeff = 0.015;
  const rollingDrag = 1.6 + snowPushDrag;
  aLong -= vFwd * (Math.abs(vFwd) * dragCoeff) + Math.sign(vFwd) * rollingDrag * Math.min(1, Math.abs(vFwd) * 0.5);

  // Longitudinal weight transfer: squat on throttle (more rear traction, lighter front turn-in),
  // dive on brake (sharper nose bite, tail loosens for Scandinavian flicks!)
  const normLong = clamp(aLong / 22, -1, 1);
  const frontLoad = clamp(0.50 - normLong * 0.11, 0.34, 0.66);
  const rearLoad = 1.0 - frontLoad;

  // Slip angles at front and rear axles (bicycle model with safe low-speed regularization)
  const vRef = Math.max(2.2, Math.abs(vFwd));
  const slipFrontRaw = Math.atan2(vLat + FRONT_AXLE * car.omega, vRef) - effectiveSteer * (vFwd >= -0.5 ? 1 : -1);
  const slipRearRaw = Math.atan2(vLat - REAR_AXLE * car.omega, vRef);

  // Dynamic rear grip reduction on handbrake or high-torque throttle oversteer (iconic BMW M3 RWD bias!)
  const throttleOversteer =
    input.throttle > 0.45 && Math.abs(effectiveSteer) > 0.08 && speedMag > 5.0
      ? 0.20 + upgrades.diff * 0.03
      : 0;
  const handbrakeCut = input.handbrake ? 0.56 : 0;
  const rearGripFactor = clamp(1.0 - handbrakeCut - throttleOversteer, 0.26, 1.0);

  const g = 9.81;
  const fyFrontMax = mu * g * frontLoad * 2.15;
  const fyRearMax = mu * g * rearLoad * 2.05 * rearGripFactor;

  const fyFront = -pacejkaLateralForce(slipFrontRaw, fyFrontMax, 5.8, 1.28);
  const fyRear = -pacejkaLateralForce(slipRearRaw, fyRearMax, 5.0, 1.32);

  // Yaw torque + natural self-aligning angular damping so drifts hold smoothly without spinning out
  const yawInertia = 1.32; // tuned for responsive G80 M3 wheelbase
  const yawTorque = (fyFront * FRONT_AXLE * Math.cos(effectiveSteer) - fyRear * REAR_AXLE) / yawInertia;

  // Subtle active M differential stabilization when countersteering / exiting drifts
  const yawDamp = input.handbrake ? 2.1 : 3.2 + upgrades.suspension * 0.25;
  const speedScale = clamp(speedMag / 3.0, 0, 1);

  // Extra crisp turn-in torque under handbrake + steer so player can initiate drifts effortlessly
  const hbInitiate =
    input.handbrake && Math.abs(input.steer) > 0.05 && vFwd > 3.5
      ? input.steer * 2.65 * (0.65 + upgrades.diff * 0.1)
      : 0;

  car.omega += (yawTorque + hbInitiate) * safeDt * speedScale;
  car.omega *= Math.exp(-yawDamp * safeDt);

  // Soft cap omega for gratifying, controllable wide-angle slides
  const maxOmega = input.handbrake ? 3.2 : 2.55;
  car.omega = clamp(car.omega, -maxOmega, maxOmega);

  // Update local forward & lateral velocities
  const aLat = (fyFront * Math.cos(effectiveSteer) + fyRear) * 0.92;
  // Centrifugal coupling term for true sliding kinematics
  vFwd += (aLong + vLat * car.omega * 0.68) * safeDt;
  vLat += (aLat - vFwd * car.omega * 0.92) * safeDt;

  // Prevent micro-jitter when parked
  if (Math.abs(input.throttle) < 0.01 && Math.abs(input.brake) < 0.01 && Math.hypot(vFwd, vLat) < 0.28) {
    vFwd *= Math.exp(-9 * safeDt);
    vLat *= Math.exp(-9 * safeDt);
    car.omega *= Math.exp(-10 * safeDt);
  }

  // Clamp absolute speed bounds
  vFwd = clamp(vFwd, -12.5, topSpeed);
  vLat = clamp(vLat, -22, 22);

  // Integrate heading & world velocity
  car.yaw += car.omega * safeDt;
  const nCos = Math.cos(car.yaw);
  const nSin = Math.sin(car.yaw);
  car.vx = vFwd * nCos - vLat * nSin;
  car.vz = vFwd * nSin + vLat * nCos;
  car.x += car.vx * safeDt;
  car.z += car.vz * safeDt;

  // Resolve collisions against cozy town buildings, fountain, streetlamps, and mountain basin perimeter
  resolveCollisions(car);

  // Refresh derived telemetry after collision resolution
  const fCos = Math.cos(car.yaw);
  const fSin = Math.sin(car.yaw);
  const finalFwd = car.vx * fCos + car.vz * fSin;
  const finalLat = -car.vx * fSin + car.vz * fCos;

  car.speed = finalFwd;
  car.lateralSpeed = finalLat;
  car.speedMag = Math.hypot(finalFwd, finalLat);

  // Slip angle: angle between car heading and velocity vector
  if (car.speedMag > 1.8) {
    car.slipAngle = Math.atan2(finalLat, Math.max(0.5, Math.abs(finalFwd)));
  } else {
    car.slipAngle = 0;
  }

  car.isDrifting =
    car.speedMag > 5.2 && Math.abs(car.slipAngle) > 0.22 && finalFwd > 1.2;

  // 8-speed M Steptronic auto-shifting & RPM simulation
  if (finalFwd < -0.5) {
    car.gear = -1;
    const revRpm = 1100 + (Math.abs(finalFwd) / 12.5) * 4800;
    car.rpm += (clamp(revRpm, 950, 6800) - car.rpm) * Math.min(1, safeDt * 12);
  } else {
    const absF = Math.max(0, finalFwd);
    let targetGear = 1;
    for (let gIdx = 0; gIdx < GEAR_MAX_SPEEDS.length; gIdx++) {
      if (absF > GEAR_MAX_SPEEDS[gIdx] * 0.92 && gIdx < GEAR_MAX_SPEEDS.length - 1) {
        targetGear = gIdx + 2;
      }
    }
    if (targetGear > prevGear && prevGear >= 1 && absF > 4) {
      car.justShiftedUp = true;
      car.lastShiftTime = simTime;
    }
    car.gear = targetGear;
    const loSpeed = targetGear === 1 ? 0 : GEAR_MAX_SPEEDS[targetGear - 2] * 0.62;
    const hiSpeed = GEAR_MAX_SPEEDS[targetGear - 1];
    const ratio = clamp((absF - loSpeed) / Math.max(1, hiSpeed - loSpeed), 0, 1);
    const driftRevBoost = car.isDrifting ? 950 * Math.min(1, Math.abs(car.slipAngle)) : 0;
    const targetRpm = 950 + ratio * 5750 + (input.throttle > 0.2 ? 420 : 0) + driftRevBoost;
    car.rpm += (clamp(targetRpm, 920, 7200) - car.rpm) * Math.min(1, safeDt * 10);
  }

  // Visual suspension pitch (squat/dive) & lateral body roll
  const targetPitch = clamp(normLong * 0.032, -0.036, 0.032);
  const targetRoll = clamp((-aLat / 24) * 0.055 - car.omega * 0.012, -0.075, 0.075);
  car.pitch += (targetPitch - car.pitch) * Math.min(1, safeDt * 9);
  car.roll += (targetRoll - car.roll) * Math.min(1, safeDt * 9);

  // Spin wheels based on forward speed + rear wheelspin bonus while drifting/boosting
  const wheelRadius = 0.34;
  car.wheelSpin += (finalFwd / wheelRadius) * safeDt;
}

function resolveCollisions(car: CarState): void {
  const carRadius = 1.62;
  let maxImpact = 0;

  // Outer natural mountain basin perimeter
  if (car.x > DRIVE_BOUNDARY) {
    car.x = DRIVE_BOUNDARY;
    if (car.vx > 0) {
      maxImpact = Math.max(maxImpact, Math.abs(car.vx) / 18);
      car.vx *= -0.35;
      car.vz *= 0.82;
    }
  } else if (car.x < -DRIVE_BOUNDARY) {
    car.x = -DRIVE_BOUNDARY;
    if (car.vx < 0) {
      maxImpact = Math.max(maxImpact, Math.abs(car.vx) / 18);
      car.vx *= -0.35;
      car.vz *= 0.82;
    }
  }
  if (car.z > DRIVE_BOUNDARY - 2) {
    car.z = DRIVE_BOUNDARY - 2;
    if (car.vz > 0) {
      maxImpact = Math.max(maxImpact, Math.abs(car.vz) / 18);
      car.vz *= -0.35;
      car.vx *= 0.82;
    }
  } else if (car.z < -DRIVE_BOUNDARY + 2) {
    car.z = -DRIVE_BOUNDARY + 2;
    if (car.vz < 0) {
      maxImpact = Math.max(maxImpact, Math.abs(car.vz) / 18);
      car.vz *= -0.35;
      car.vx *= 0.82;
    }
  }

  // Static circle colliders (fountain, lamp posts)
  for (const c of STATIC_CIRCLE_COLLIDERS) {
    const dx = car.x - c.x;
    const dz = car.z - c.z;
    const minDist = carRadius + c.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist && distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = minDist - dist;
      car.x += nx * overlap;
      car.z += nz * overlap;
      const vn = car.vx * nx + car.vz * nz;
      if (vn < 0) {
        maxImpact = Math.max(maxImpact, Math.abs(vn) / 16);
        car.vx -= 1.38 * vn * nx;
        car.vz -= 1.38 * vn * nz;
        car.vx *= 0.84;
        car.vz *= 0.84;
        car.omega *= 0.72;
      }
    }
  }

  // Town buildings (axis-aligned boxes with smooth sliding bounce)
  for (const b of BUILDING_COLLIDERS) {
    const closestX = clamp(car.x, b.x - b.halfW, b.x + b.halfW);
    const closestZ = clamp(car.z, b.z - b.halfD, b.z + b.halfD);
    const dx = car.x - closestX;
    const dz = car.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < carRadius * carRadius) {
      let nx = 0;
      let nz = 0;
      let overlap = 0;
      if (distSq > 1e-5) {
        const dist = Math.sqrt(distSq);
        nx = dx / dist;
        nz = dz / dist;
        overlap = carRadius - dist;
      } else {
        // Fallback push out toward nearest face
        const px = b.halfW - Math.abs(car.x - b.x);
        const pz = b.halfD - Math.abs(car.z - b.z);
        if (px < pz) {
          nx = car.x >= b.x ? 1 : -1;
          overlap = px + carRadius;
        } else {
          nz = car.z >= b.z ? 1 : -1;
          overlap = pz + carRadius;
        }
      }
      car.x += nx * overlap;
      car.z += nz * overlap;
      const vn = car.vx * nx + car.vz * nz;
      if (vn < 0) {
        maxImpact = Math.max(maxImpact, Math.abs(vn) / 15);
        car.vx -= 1.35 * vn * nx;
        car.vz -= 1.35 * vn * nz;
        car.vx *= 0.82;
        car.vz *= 0.82;
        car.omega *= 0.65;
      }
    }
  }

  if (maxImpact > 0.14) {
    car.collisionIntensity = Math.min(1, Math.max(car.collisionIntensity, maxImpact));
    car.hitFlashTimer = Math.max(car.hitFlashTimer, 0.06);
  }
}

export function getPlowWorldCenter(car: CarState): { x: number; z: number } {
  return {
    x: car.x + Math.cos(car.yaw) * PLOW_OFFSET,
    z: car.z + Math.sin(car.yaw) * PLOW_OFFSET,
  };
}

export function getRearWheelPositions(car: CarState): [
  { x: number; z: number },
  { x: number; z: number }
] {
  const cos = Math.cos(car.yaw);
  const sin = Math.sin(car.yaw);
  const rx = -REAR_AXLE * cos;
  const rz = -REAR_AXLE * sin;
  const sideX = -sin * 0.84;
  const sideZ = cos * 0.84;
  return [
    { x: car.x + rx + sideX, z: car.z + rz + sideZ },
    { x: car.x + rx - sideX, z: car.z + rz - sideZ },
  ];
}
