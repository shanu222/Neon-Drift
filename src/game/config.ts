/** Shared gameplay constants. Units are metres, seconds and radians. */

export const ROAD = {
  laneCount: 4,
  laneWidth: 3.6,
  shoulderWidth: 2.0,
} as const;

/** Distance from road centre to the outer edge of the outermost traffic lane. */
export const LANE_HALF = (ROAD.laneCount * ROAD.laneWidth) / 2;
/** Distance from road centre to the solid side wall. */
export const WALL_X = LANE_HALF + ROAD.shoulderWidth;

export function laneCenter(lane: number): number {
  return -LANE_HALF + ROAD.laneWidth * (lane + 0.5);
}

export const PLAYER_SIZE = { width: 1.9, length: 4.3 } as const;
export const TRAFFIC_SIZE = {
  car: { width: 1.9, length: 4.4 },
  truck: { width: 2.3, length: 9.0 },
} as const;

/** Hitboxes are slightly smaller than the drawn silhouettes so glancing visual overlaps are harmless. */
export const HITBOX_SCALE = { player: 0.86, traffic: 0.9 } as const;

export const PHYSICS = {
  fixedDt: 1 / 120,
  maxFrameDelta: 0.25,
  maxStepsPerFrame: 30,
  maxSpeed: 60,
  minSpeedOverFlow: 8,
  accel: 9,
  boostAccel: 14,
  brakeDecel: 22,
  coastDecel: 6,
  steerResponse: 9,
  yawMaxLow: 2.4,
  yawMaxHigh: 1.4,
  yawResponse: 10,
  autoCenter: 3.2,
  gripLateralCap: 9,
  minGripTravel: 0.16,
  maxGripTravel: 0.45,
  driftTravelScale: 1.5,
  driftYawScale: 1.2,
  driftMinSpeed: 16,
  driftSteerThreshold: 0.25,
  driftBaseAngle: 0.32,
  driftSteerAngle: 0.38,
  driftCreepDelay: 1.5,
  driftCreepRate: 0.14,
  driftDrag: 6,
  driftNeutralTimeout: 0.6,
  driftFlickTime: 0.22,
  spinAngle: 0.88,
  spinDuration: 0.9,
  wallBounce: 0.3,
  wallScrapeDecel: 7,
} as const;

/**
 * Conservative model of what a player can do laterally. The fairness tests check the
 * real physics can beat these numbers, and the generator only builds patterns that are
 * solvable under them.
 */
export const FAIRNESS = {
  lateralSpeed: 6,
  /** Seconds of steering lag the generator subtracts before counting a lane change as possible. */
  lateralRamp: 0.25,
} as const;

export const RUN = {
  shields: 3,
  invulnerableTime: 1.2,
  crashDuration: 1.4,
  timeAttackSeconds: 60,
  orbPickupRadius: 2.15,
  nearMissGap: 1.1,
  spawnAhead: 320,
  despawnBehind: 40,
  cleanBonusDistance: 1000,
  shieldRestoreDistance: 2000,
  /** Shoulder barrier plane. A car still inside the traffic lanes does not reach it. */
  zoneInnerX: LANE_HALF + 0.95,
  zoneSlideOutSpeed: 12,
  startSpeed: 20,
} as const;
