import type { CarState, DriftState, UpgradeLevels } from './types';

export const DRIFT_GRACE_DURATION = 1.65;
export const MIN_DRIFT_SPEED = 5.5; // m/s (~20 km/h)
export const MIN_DRIFT_ANGLE_RAD = 0.22; // ~12.6 deg

export function createInitialDriftState(): DriftState {
  return {
    active: false,
    currentPoints: 0,
    multiplier: 1,
    duration: 0,
    peakAngleDeg: 0,
    comboTimer: 0,
    bankedToast: null,
    totalDriftPoints: 0,
    bestCombo: 0,
    maxAngleDeg: 0,
  };
}

export function getDriftLabel(points: number, angleDeg: number): string {
  if (points >= 1800) return 'ALPINE LEGEND';
  if (points >= 1000) return 'M3 DRIFT KING';
  if (points >= 550) return 'WIDE ANGLE';
  if (angleDeg >= 48) return 'DEEP SLIDE';
  if (points >= 250) return 'CLEAN DRIFT';
  return 'NICE SLIDE';
}

export interface DriftStepResult {
  bankedCash: number;
  bankedPoints: number;
  justBanked: boolean;
  justStarted: boolean;
}

let toastIdCounter = 1;

export function updateDriftScoring(
  drift: DriftState,
  car: CarState,
  dt: number,
  upgrades: UpgradeLevels,
  snowClearedVolume: number
): DriftStepResult {
  const absSlip = Math.abs(car.slipAngle);
  const angleDeg = (absSlip * 180) / Math.PI;
  const driftingNow =
    car.speedMag >= MIN_DRIFT_SPEED &&
    absSlip >= MIN_DRIFT_ANGLE_RAD &&
    car.speed > 1.5;

  let bankedCash = 0;
  let bankedPoints = 0;
  let justBanked = false;
  let justStarted = false;

  // Heavy impact breaks current drift combo softly (banks 35% consolation)
  if (car.collisionIntensity > 0.45 && drift.active && drift.currentPoints >= 20) {
    bankedPoints = Math.round(drift.currentPoints * 0.35);
    const diffBonus = 1 + upgrades.diff * 0.25;
    bankedCash = Math.max(5, Math.round((bankedPoints / 22) * diffBonus));
    drift.totalDriftPoints += bankedPoints;
    drift.bestCombo = Math.max(drift.bestCombo, bankedPoints);
    drift.bankedToast = {
      points: bankedPoints,
      cash: bankedCash,
      label: 'SCRAPED WALL',
      id: toastIdCounter++,
    };
    drift.active = false;
    drift.currentPoints = 0;
    drift.multiplier = 1;
    drift.duration = 0;
    drift.peakAngleDeg = 0;
    drift.comboTimer = 0;
    return { bankedCash, bankedPoints, justBanked: true, justStarted: false };
  }

  if (driftingNow) {
    if (!drift.active) {
      drift.active = true;
      justStarted = true;
      drift.duration = 0;
      drift.currentPoints = 0;
      drift.multiplier = 1;
      drift.peakAngleDeg = angleDeg;
    }

    drift.duration += dt;
    drift.comboTimer = DRIFT_GRACE_DURATION;
    if (angleDeg > drift.peakAngleDeg) drift.peakAngleDeg = angleDeg;
    if (angleDeg > drift.maxAngleDeg) drift.maxAngleDeg = Math.min(82, angleDeg);

    // Multiplier scales cleanly with sustained drift duration + snow plowing synergy
    const snowSynergy = snowClearedVolume > 0.05 ? 1.45 : 1.0;
    const speedFactor = Math.min(2.2, car.speedMag / 14);
    const angleFactor = Math.min(2.1, angleDeg / 28);
    const rawGain = 115 * speedFactor * angleFactor * snowSynergy * dt;
    drift.currentPoints += rawGain;

    drift.multiplier = Math.min(
      6,
      1 + Math.floor(drift.duration / 1.15) + (snowClearedVolume > 0.1 ? 1 : 0)
    );
  } else if (drift.active) {
    drift.comboTimer -= dt;
    if (drift.comboTimer <= 0) {
      const totalComboPts = Math.round(drift.currentPoints * drift.multiplier);
      if (totalComboPts >= 45) {
        const diffBonus = 1 + upgrades.diff * 0.25;
        bankedPoints = totalComboPts;
        bankedCash = Math.max(8, Math.round((totalComboPts / 12) * diffBonus));
        drift.totalDriftPoints += bankedPoints;
        drift.bestCombo = Math.max(drift.bestCombo, bankedPoints);
        drift.bankedToast = {
          points: bankedPoints,
          cash: bankedCash,
          label: getDriftLabel(bankedPoints, drift.peakAngleDeg),
          id: toastIdCounter++,
        };
        justBanked = true;
      }
      drift.active = false;
      drift.currentPoints = 0;
      drift.multiplier = 1;
      drift.duration = 0;
      drift.peakAngleDeg = 0;
      drift.comboTimer = 0;
    }
  }

  return { bankedCash, bankedPoints, justBanked, justStarted };
}

export function calculateUpgradeCost(
  costs: number[],
  currentLevel: number
): number | null {
  if (currentLevel < 0 || currentLevel >= costs.length) return null;
  return costs[currentLevel];
}
