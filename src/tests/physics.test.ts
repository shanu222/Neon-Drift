import { describe, expect, it } from 'vitest';
import { FAIRNESS, PHYSICS } from '../game/config';
import { FixedStepper } from '../game/GameLoop';
import {
  createVehicle,
  gripTravelLimit,
  lateralVelocity,
  stepVehicle,
  wallLimit,
  type PhysicsEnv,
  type VehicleInput,
  type VehicleState,
} from '../game/Physics';

const env: PhysicsEnv = { cruiseSpeed: 36, minSpeed: 20, curvature: 0 };
const dt = PHYSICS.fixedDt;

function hold(v: VehicleState, input: VehicleInput, seconds: number, around: PhysicsEnv = env): void {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) stepVehicle(v, input, around, dt);
}

describe('vehicle physics', () => {
  it('steers right and left', () => {
    const right = createVehicle(30);
    hold(right, { steer: 1, boost: false, brake: false, drift: false }, 1);
    expect(right.x).toBeGreaterThan(1);

    const left = createVehicle(30);
    hold(left, { steer: -1, boost: false, brake: false, drift: false }, 1);
    expect(left.x).toBeLessThan(-1);
  });

  it('releases steering back toward center', () => {
    const v = createVehicle(30);
    hold(v, { steer: 1, boost: false, brake: false, drift: false }, 0.4);
    expect(v.steer).toBeGreaterThan(0.5);
    hold(v, { steer: 0, boost: false, brake: false, drift: false }, 0.6);
    expect(Math.abs(v.steer)).toBeLessThan(0.05);
  });

  it('starts a drift only with speed and steering', () => {
    const slow = createVehicle(10);
    hold(slow, { steer: 1, boost: false, brake: false, drift: true }, 0.8, { cruiseSpeed: 12, minSpeed: 8, curvature: 0 });
    expect(slow.speed).toBeLessThan(PHYSICS.driftMinSpeed);
    expect(slow.drifting).toBe(false);

    const straight = createVehicle(30);
    hold(straight, { steer: 0, boost: false, brake: false, drift: true }, 0.8);
    expect(straight.drifting).toBe(false);

    const sliding = createVehicle(28);
    hold(sliding, { steer: 1, boost: false, brake: false, drift: true }, 0.8);
    expect(sliding.drifting).toBe(true);
    expect(Math.abs(sliding.driftAngle)).toBeGreaterThan(0.2);
  });

  it('recovers from a drift when the button is released and the wheel is countered', () => {
    const v = createVehicle(32);
    hold(v, { steer: 1, boost: false, brake: false, drift: true }, 0.7);
    expect(v.drifting).toBe(true);
    const slipped = Math.abs(v.driftAngle);
    hold(v, { steer: -1, boost: false, brake: false, drift: false }, 1.2);
    expect(v.drifting).toBe(false);
    expect(Math.abs(v.driftAngle)).toBeLessThan(slipped * 0.5);
  });

  it('keeps speed inside the configured limits', () => {
    const v = createVehicle(8);
    hold(v, { steer: 0, boost: true, brake: false, drift: false }, 10);
    expect(v.speed).toBeGreaterThan(55);
    expect(v.speed).toBeLessThanOrEqual(PHYSICS.maxSpeed);
    hold(v, { steer: 0, boost: false, brake: true, drift: false }, 3);
    expect(v.speed).toBeGreaterThanOrEqual(5);
    expect(v.speed).toBeLessThanOrEqual(env.minSpeed + 1);
  });

  it('can move laterally at least as fast as the fairness model assumes', () => {
    const v = createVehicle(45);
    let peak = 0;
    for (let i = 0; i < 120 * 2; i++) {
      stepVehicle(v, { steer: 1, boost: true, brake: false, drift: false }, { ...env, cruiseSpeed: 44 }, dt);
      peak = Math.max(peak, Math.abs(lateralVelocity(v)));
    }
    expect(peak).toBeGreaterThanOrEqual(FAIRNESS.lateralSpeed);
    expect(gripTravelLimit(45)).toBeGreaterThan(0);
  });

  it('stays inside the walls and finite after a long full-lock run', () => {
    const v = createVehicle(40);
    hold(v, { steer: 1, boost: true, brake: false, drift: true }, 6, { cruiseSpeed: 44, minSpeed: 20, curvature: 0.002 });
    expect(Math.abs(v.x)).toBeLessThanOrEqual(wallLimit() + 1e-6);
    expect(Number.isFinite(v.y)).toBe(true);
    expect(Number.isFinite(v.speed)).toBe(true);
    expect(Number.isFinite(v.travel)).toBe(true);
  });

  it('ignores a non-finite steer value', () => {
    const v = createVehicle(25, 0, 10);
    stepVehicle(v, { steer: Number.NaN, boost: false, brake: false, drift: false }, env, dt);
    expect(v.steer).toBe(0);
    expect(Number.isFinite(v.x)).toBe(true);
  });

  it('matches step counts when the same time is split into different frame sizes', () => {
    const fine = new FixedStepper();
    const coarse = new FixedStepper();
    let fineSteps = 0;
    let coarseSteps = 0;
    for (let i = 0; i < 120; i++) fineSteps += fine.advance(dt, () => undefined);
    for (let i = 0; i < 30; i++) coarseSteps += coarse.advance(dt * 4, () => undefined);
    expect(fineSteps).toBe(120);
    expect(coarseSteps).toBe(120);
  });

  it('clamps a stalled frame instead of simulating the whole gap', () => {
    const stepper = new FixedStepper();
    let steps = 0;
    stepper.advance(10, () => {
      steps++;
    });
    expect(steps * dt).toBeLessThanOrEqual(PHYSICS.maxFrameDelta + 1e-6);
    expect(steps).toBeLessThanOrEqual(PHYSICS.maxStepsPerFrame);
  });
});
