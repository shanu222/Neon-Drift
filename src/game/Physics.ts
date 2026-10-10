import { PHYSICS, PLAYER_SIZE, WALL_X } from './config';

export interface VehicleInput {
  /** -1 (full left) .. 1 (full right). */
  steer: number;
  boost: boolean;
  brake: boolean;
  drift: boolean;
}

export const NEUTRAL_INPUT: Readonly<VehicleInput> = Object.freeze({
  steer: 0,
  boost: false,
  brake: false,
  drift: false,
});

/**
 * Arcade vehicle state in road-relative coordinates.
 * `travel` is the direction of motion relative to the road tangent; `driftAngle` is how far
 * the body is rotated away from that direction. The body heading is `travel + driftAngle`,
 * and the slip angle shown to the player is `driftAngle`.
 */
export interface VehicleState {
  x: number;
  y: number;
  speed: number;
  travel: number;
  yawRate: number;
  driftAngle: number;
  steer: number;
  drifting: boolean;
  driftDir: number;
  driftTime: number;
  neutralTime: number;
  flickTime: number;
  fullLockTime: number;
  aggressiveTime: number;
  spinOut: number;
}

export interface PhysicsEnv {
  cruiseSpeed: number;
  minSpeed: number;
  /** Road curvature at the car (1/m, positive = bends right). */
  curvature: number;
}

export interface PhysicsEvents {
  driftStarted: boolean;
  driftEnded: boolean;
  driftFlipped: boolean;
  spunOut: boolean;
  wallContact: boolean;
  wallImpact: number;
}

export function createVehicle(speed = 0, x = 0, y = 0): VehicleState {
  return {
    x,
    y,
    speed,
    travel: 0,
    yawRate: 0,
    driftAngle: 0,
    steer: 0,
    drifting: false,
    driftDir: 0,
    driftTime: 0,
    neutralTime: 0,
    flickTime: 0,
    fullLockTime: 0,
    aggressiveTime: 0,
    spinOut: 0,
  };
}

export function heading(v: VehicleState): number {
  return v.travel + v.driftAngle;
}

export function lateralVelocity(v: VehicleState): number {
  return v.speed * Math.sin(v.travel);
}

export function forwardVelocity(v: VehicleState): number {
  return v.speed * Math.cos(v.travel);
}

/** Maximum travel angle in grip mode: speed-sensitive so lateral speed stays controllable. */
export function gripTravelLimit(speed: number): number {
  return clamp(PHYSICS.gripLateralCap / Math.max(speed, 1), PHYSICS.minGripTravel, PHYSICS.maxGripTravel);
}

/** Lateral half-extent of the rotated car body. */
export function bodyHalfWidth(v: VehicleState, scale = 1): number {
  const h = heading(v);
  return (
    (Math.abs(Math.cos(h)) * PLAYER_SIZE.width * 0.5 + Math.abs(Math.sin(h)) * PLAYER_SIZE.length * 0.5) * scale
  );
}

export function wallLimit(): number {
  return WALL_X - PLAYER_SIZE.width * 0.5;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function approach(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

/** Advance the vehicle by one fixed timestep. Mutates `v` and returns events for this step. */
export function stepVehicle(v: VehicleState, input: VehicleInput, env: PhysicsEnv, dt: number): PhysicsEvents {
  const P = PHYSICS;
  const ev: PhysicsEvents = {
    driftStarted: false,
    driftEnded: false,
    driftFlipped: false,
    spunOut: false,
    wallContact: false,
    wallImpact: 0,
  };
  const steerIn = Number.isFinite(input.steer) ? clamp(input.steer, -1, 1) : 0;
  v.steer = approach(v.steer, steerIn, P.steerResponse, dt);
  if (Math.abs(v.steer) < 1e-4 && steerIn === 0) v.steer = 0;

  // Longitudinal speed control: the car always cruises forward; boost and brake shift the target.
  let target = env.cruiseSpeed;
  let accel: number = P.accel;
  if (input.boost) {
    target = P.maxSpeed;
    accel = P.boostAccel;
  }
  if (input.brake) target = env.minSpeed;
  if (v.spinOut > 0) target = Math.min(target, env.minSpeed);
  target = clamp(target, 0, P.maxSpeed);
  if (v.speed < target) v.speed = Math.min(target, v.speed + accel * dt);
  else v.speed = Math.max(target, v.speed - (input.brake ? P.brakeDecel : P.coastDecel) * dt);

  // Drift state machine.
  if (
    !v.drifting &&
    input.drift &&
    v.spinOut <= 0 &&
    v.speed >= P.driftMinSpeed &&
    Math.abs(v.steer) >= P.driftSteerThreshold
  ) {
    v.drifting = true;
    v.driftDir = Math.sign(v.steer);
    v.driftTime = 0;
    v.neutralTime = 0;
    v.flickTime = 0;
    v.fullLockTime = 0;
    v.yawRate += v.driftDir * 0.6;
    ev.driftStarted = true;
  } else if (v.drifting) {
    const into = v.steer * v.driftDir;
    v.neutralTime = Math.abs(v.steer) < 0.1 ? v.neutralTime + dt : 0;
    v.flickTime = into < -0.85 ? v.flickTime + dt : 0;
    if (v.flickTime >= P.driftFlickTime) {
      v.driftDir = -v.driftDir;
      v.flickTime = 0;
      v.fullLockTime = 0;
      ev.driftFlipped = true;
    }
    if (!input.drift || v.speed < P.driftMinSpeed * 0.8 || v.neutralTime >= P.driftNeutralTimeout) {
      endDrift(v);
      ev.driftEnded = true;
    } else {
      v.driftTime += dt;
    }
  }

  // Body angle relative to travel direction.
  let alphaTarget = 0;
  let alphaRate = 3.5;
  const aggressive = !v.drifting && Math.abs(v.steer) > 0.9 && v.speed > P.maxSpeed * 0.8;
  v.aggressiveTime = aggressive ? v.aggressiveTime + dt : Math.max(0, v.aggressiveTime - dt * 2);
  const gripLoss = v.aggressiveTime > 0.35;
  if (v.drifting) {
    const into = v.steer * v.driftDir;
    v.fullLockTime = into > 0.85 ? v.fullLockTime + dt : Math.max(0, v.fullLockTime - dt * 2);
    const creep = Math.max(0, v.fullLockTime - P.driftCreepDelay) * P.driftCreepRate;
    const magnitude =
      into >= 0 ? P.driftBaseAngle + P.driftSteerAngle * into + creep : P.driftBaseAngle * (1 + into);
    alphaTarget = v.driftDir * magnitude;
    alphaRate = 5;
  } else {
    v.fullLockTime = 0;
    if (gripLoss) alphaTarget = Math.sign(v.steer) * 0.14;
    const counterSteering = v.driftAngle !== 0 && Math.sign(v.steer) === -Math.sign(v.driftAngle) && Math.abs(v.steer) > 0.2;
    alphaRate = counterSteering ? 7 : 3.5;
  }
  if (v.spinOut > 0) {
    v.spinOut = Math.max(0, v.spinOut - dt);
    alphaTarget = 0;
    alphaRate = 2.5;
  }
  v.driftAngle = approach(v.driftAngle, alphaTarget, alphaRate, dt);
  if (Math.abs(v.driftAngle) < 1e-4 && alphaTarget === 0) v.driftAngle = 0;

  if (v.drifting && Math.abs(v.driftAngle) > P.spinAngle) {
    endDrift(v);
    v.spinOut = P.spinDuration;
    v.speed *= 0.65;
    ev.spunOut = true;
    ev.driftEnded = true;
  }

  // Travel direction (yaw) with speed-sensitive steering and gentle auto-centring.
  const speedNorm = clamp((v.speed - 15) / (P.maxSpeed - 15), 0, 1);
  const yawMax = P.yawMaxLow + (P.yawMaxHigh - P.yawMaxLow) * speedNorm;
  const steering = Math.abs(v.steer) > 0.05;
  let yawTarget: number;
  if (v.spinOut > 0) {
    yawTarget = -v.travel * P.autoCenter;
  } else if (v.drifting) {
    yawTarget = v.steer * yawMax * P.driftYawScale - v.travel * P.autoCenter * 0.25;
  } else {
    const traction = 1 - Math.min(0.6, Math.abs(v.driftAngle));
    yawTarget = v.steer * yawMax * traction - v.travel * P.autoCenter * (steering ? 0.3 : 1);
    if (gripLoss) yawTarget *= 0.7;
  }
  v.yawRate = approach(v.yawRate, yawTarget, P.yawResponse, dt);
  v.travel += v.yawRate * dt;
  // The road turning under the car.
  v.travel -= env.curvature * v.speed * Math.cos(v.travel) * dt;

  const gripMax = gripTravelLimit(v.speed);
  const hardMax = gripMax * P.driftTravelScale;
  if (Math.abs(v.travel) > hardMax) {
    v.travel = Math.sign(v.travel) * hardMax;
    if (Math.sign(v.yawRate) === Math.sign(v.travel)) v.yawRate = 0;
  } else if (!v.drifting && Math.abs(v.travel) > gripMax) {
    const excess = Math.abs(v.travel) - gripMax;
    v.travel -= Math.sign(v.travel) * excess * (1 - Math.exp(-4 * dt));
  }

  if (v.drifting) v.speed -= P.driftDrag * Math.abs(Math.sin(v.driftAngle)) * dt;
  v.speed = clamp(v.speed, 5, P.maxSpeed);

  // Integrate position.
  const vx = v.speed * Math.sin(v.travel);
  const vy = Math.max(2, v.speed * Math.cos(v.travel));
  v.x += vx * dt;
  v.y += vy * dt;

  // Side walls: clamp inside the playable area and bounce gently.
  const limit = wallLimit();
  if (Math.abs(v.x) > limit) {
    const side = Math.sign(v.x);
    v.x = side * limit;
    ev.wallContact = true;
    if (Math.sign(vx) === side) {
      ev.wallImpact = Math.abs(vx);
      v.travel = -v.travel * P.wallBounce;
      v.yawRate = 0;
    }
    v.speed = Math.max(env.minSpeed * 0.8, v.speed - P.wallScrapeDecel * dt);
  }

  if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.speed) || !Number.isFinite(v.travel)) {
    sanitize(v, env);
  }
  return ev;
}

function endDrift(v: VehicleState): void {
  v.drifting = false;
  v.driftDir = 0;
  v.driftTime = 0;
  v.neutralTime = 0;
  v.flickTime = 0;
  v.fullLockTime = 0;
}

/** Last-resort guard: never let the simulation carry NaN/Infinity forward. */
function sanitize(v: VehicleState, env: PhysicsEnv): void {
  v.x = Number.isFinite(v.x) ? clamp(v.x, -wallLimit(), wallLimit()) : 0;
  v.y = Number.isFinite(v.y) ? v.y : 0;
  v.speed = Number.isFinite(v.speed) ? v.speed : env.cruiseSpeed;
  v.travel = 0;
  v.yawRate = 0;
  v.driftAngle = 0;
  v.steer = 0;
  endDrift(v);
}
