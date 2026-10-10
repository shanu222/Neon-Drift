import { PHYSICS } from './config';

export type GameMode = 'endless' | 'timeAttack';

export interface DifficultyParams {
  /** 0 (intro) .. 1 (maximum). */
  level: number;
  flowSpeed: number;
  cruiseSpeed: number;
  minSpeed: number;
  reactionTime: number;
  minGap: number;
  gapVariance: number;
  maxBlocked: number;
  truckChance: number;
  stagger: number;
  orbChance: number;
  trailChance: number;
  zoneChance: number;
}

export interface ModeProfile {
  /** Traffic-free distance at the start of a run. */
  introDistance: number;
  startLevel: number;
  rampDistance: number;
}

export const MODE_PROFILES: Record<GameMode, ModeProfile> = {
  endless: { introDistance: 380, startLevel: 0, rampDistance: 7000 },
  timeAttack: { introDistance: 200, startLevel: 0.25, rampDistance: 4500 },
};

export const DIFFICULTY_BOUNDS = {
  flowSpeed: [12, 20],
  cruiseSpeed: [30, 44],
  reactionTime: [0.85, 0.55],
  minGap: [96, 28],
  gapVariance: [70, 36],
  truckChance: [0.05, 0.3],
  stagger: [1, 6],
} as const;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Difficulty is a pure function of distance travelled in the current run and the mode. */
export function difficultyLevel(distance: number, mode: GameMode): number {
  const p = MODE_PROFILES[mode];
  const d = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  const t = Math.min(1, Math.max(0, (d - p.introDistance) / p.rampDistance));
  return Math.min(1, p.startLevel + (1 - p.startLevel) * t);
}

export function difficultyAt(distance: number, mode: GameMode): DifficultyParams {
  const level = difficultyLevel(distance, mode);
  const B = DIFFICULTY_BOUNDS;
  const flowSpeed = lerp(B.flowSpeed[0], B.flowSpeed[1], level);
  return {
    level,
    flowSpeed,
    cruiseSpeed: lerp(B.cruiseSpeed[0], B.cruiseSpeed[1], level),
    minSpeed: flowSpeed + PHYSICS.minSpeedOverFlow,
    reactionTime: lerp(B.reactionTime[0], B.reactionTime[1], level),
    minGap: lerp(B.minGap[0], B.minGap[1], level),
    gapVariance: lerp(B.gapVariance[0], B.gapVariance[1], level),
    maxBlocked: level < 0.15 ? 1 : level < 0.5 ? 2 : 3,
    truckChance: lerp(B.truckChance[0], B.truckChance[1], level),
    stagger: lerp(B.stagger[0], B.stagger[1], level),
    orbChance: 0.45,
    trailChance: 0.35,
    zoneChance: level < 0.1 ? 0 : lerp(0.35, 0.7, level),
  };
}
