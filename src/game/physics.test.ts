import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialCarState,
  pacejkaLateralForce,
  stepCarPhysics,
} from './physics';
import { createInitialDriftState, updateDriftScoring } from './driftScoring';
import { SnowGrid } from './snowGrid';
import { DEFAULT_UPGRADES, getPlowWidth } from './types';
import { getSurfaceTypeAt, isOnRoad, SPAWN_POSE } from './worldLayout';

test('spawn pose is on open plowable plaza with clear sightline', () => {
  assert.equal(isOnRoad(SPAWN_POSE.x, SPAWN_POSE.z), true);
  assert.equal(getSurfaceTypeAt(SPAWN_POSE.x, SPAWN_POSE.z), 'plaza');
});

test('pacejka lateral force grows smoothly and preserves sign', () => {
  assert.equal(pacejkaLateralForce(0, 10), 0);
  const fPos = pacejkaLateralForce(0.2, 10);
  const fNeg = pacejkaLateralForce(-0.2, 10);
  assert.ok(fPos > 0);
  assert.ok(Math.abs(fPos + fNeg) < 1e-9);
});

test('BMW M3 accelerates forward under throttle and shifts up through gears', () => {
  const car = createInitialCarState(SPAWN_POSE.x, SPAWN_POSE.z, 0);
  const input = { throttle: 1, brake: 0, steer: 0, handbrake: false, boost: false };
  for (let i = 0; i < 160; i++) {
    stepCarPhysics(car, input, 0.016, DEFAULT_UPGRADES, 0.5, i * 0.016);
  }
  assert.ok(car.speed > 10, `expected speed > 10 m/s, got ${car.speed}`);
  assert.ok(car.gear >= 2, `expected upshift >= gear 2, got ${car.gear}`);
  assert.ok(car.rpm > 1200 && car.rpm <= 7200);
});

test('handbrake + steer initiates a genuine slip-angle drift and right turn increases yaw', () => {
  const car = createInitialCarState(-2, 12.5, 0);
  // Build up entry speed
  for (let i = 0; i < 80; i++) {
    stepCarPhysics(
      car,
      { throttle: 1, brake: 0, steer: 0, handbrake: false, boost: false },
      0.016,
      DEFAULT_UPGRADES,
      0.4,
      i * 0.016
    );
  }
  const startYaw = car.yaw;
  // Initiate drift right with handbrake
  let sawDrift = false;
  for (let i = 0; i < 40; i++) {
    stepCarPhysics(
      car,
      { throttle: 1, brake: 0, steer: 1, handbrake: true, boost: false },
      0.016,
      DEFAULT_UPGRADES,
      0.4,
      1.3 + i * 0.016
    );
    if (car.isDrifting) sawDrift = true;
  }
  assert.ok(car.yaw > startYaw + 0.15, `expected yaw to increase turning right, got ${car.yaw}`);
  assert.equal(sawDrift, true, 'expected drift state to engage during handbrake slide');
});

test('snow grid clears plow swath and increases cleared percentage', () => {
  const grid = new SnowGrid();
  assert.equal(grid.getClearedPercentage(), 0);
  const res = grid.plowAt(0, 12.5, 0, getPlowWidth(0), 1, false);
  assert.ok(res.clearedAmount > 1, `expected snow cleared, got ${res.clearedAmount}`);
  assert.ok(res.cashEarned > 0);
  assert.ok(grid.getClearedPercentage() > 0);
  // Upgraded wider plow clears more in one sweep
  const gridWide = new SnowGrid();
  const resWide = gridWide.plowAt(0, 12.5, 0, getPlowWidth(4), 1, false);
  assert.ok(resWide.clearedAmount > res.clearedAmount);
});

test('drift scoring accumulates multiplier and banks cash after grace window', () => {
  const drift = createInitialDriftState();
  const car = createInitialCarState(0, 12, 0);
  car.speed = 16;
  car.speedMag = 17;
  car.slipAngle = 0.55; // ~31.5 deg drift

  for (let i = 0; i < 30; i++) {
    updateDriftScoring(drift, car, 0.05, DEFAULT_UPGRADES, 0.5);
  }
  assert.equal(drift.active, true);
  assert.ok(drift.currentPoints > 200);
  assert.ok(drift.multiplier >= 2);

  // Straighten out past grace period to bank combo
  car.slipAngle = 0.02;
  let bankedCash = 0;
  for (let i = 0; i < 40; i++) {
    const r = updateDriftScoring(drift, car, 0.05, DEFAULT_UPGRADES, 0);
    if (r.justBanked) bankedCash = r.bankedCash;
  }
  assert.ok(bankedCash > 0, `expected banked cash > 0, got ${bankedCash}`);
  assert.equal(drift.active, false);
});
