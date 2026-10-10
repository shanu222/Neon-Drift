import { ACHIEVEMENT_IDS, VEHICLE_IDS, type PlayerStats, type VehicleId } from '../game/Progression';

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'neon-drift.save.v1';

export type MotionPreference = 'system' | 'reduced' | 'full';
export type EffectsLevel = 'full' | 'reduced';
export type GraphicsQuality = 'auto' | 'high' | 'low';
export type TouchControlsMode = 'auto' | 'show' | 'hide';

export interface Settings {
  muted: boolean;
  masterVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  motion: MotionPreference;
  effects: EffectsLevel;
  rain: boolean;
  quality: GraphicsQuality;
  touchControls: TouchControlsMode;
  swipeSteering: boolean;
  haptics: boolean;
  pauseOnBlur: boolean;
}

export interface SaveData {
  version: number;
  stats: PlayerStats;
  unlocked: VehicleId[];
  selected: VehicleId;
  achievements: string[];
  settings: Settings;
}

export const LIMITS = {
  score: 999_999_999,
  distance: 1_000_000_000,
  runs: 10_000_000,
  energy: 100_000_000,
} as const;

export function defaultSettings(): Settings {
  return {
    muted: false,
    masterVolume: 0.8,
    musicEnabled: true,
    musicVolume: 0.6,
    sfxVolume: 0.8,
    motion: 'system',
    effects: 'full',
    rain: true,
    quality: 'auto',
    touchControls: 'auto',
    swipeSteering: false,
    haptics: true,
    pauseOnBlur: true,
  };
}

export function defaultStats(): PlayerStats {
  return {
    bestScore: 0,
    bestDistance: 0,
    bestTimeAttack: 0,
    bestDrift: 0,
    totalRuns: 0,
    totalEnergy: 0,
    totalDistance: 0,
  };
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    stats: defaultStats(),
    unlocked: ['phantom'],
    selected: 'phantom',
    achievements: [],
    settings: defaultSettings(),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function num(v: unknown, fallback: number, max: number, integer = true): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) return fallback;
  return integer ? Math.floor(v) : v;
}

function unit(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function oneOf<T extends string>(v: unknown, options: readonly T[], fallback: T): T {
  return typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : fallback;
}

export function validateSettings(raw: unknown): Settings {
  const d = defaultSettings();
  if (!isObj(raw)) return d;
  return {
    muted: bool(raw.muted, d.muted),
    masterVolume: unit(raw.masterVolume, d.masterVolume),
    musicEnabled: bool(raw.musicEnabled, d.musicEnabled),
    musicVolume: unit(raw.musicVolume, d.musicVolume),
    sfxVolume: unit(raw.sfxVolume, d.sfxVolume),
    motion: oneOf(raw.motion, ['system', 'reduced', 'full'] as const, d.motion),
    effects: oneOf(raw.effects, ['full', 'reduced'] as const, d.effects),
    rain: bool(raw.rain, d.rain),
    quality: oneOf(raw.quality, ['auto', 'high', 'low'] as const, d.quality),
    touchControls: oneOf(raw.touchControls, ['auto', 'show', 'hide'] as const, d.touchControls),
    swipeSteering: bool(raw.swipeSteering, d.swipeSteering),
    haptics: bool(raw.haptics, d.haptics),
    pauseOnBlur: bool(raw.pauseOnBlur, d.pauseOnBlur),
  };
}

export function validateStats(raw: unknown): PlayerStats {
  const d = defaultStats();
  if (!isObj(raw)) return d;
  return {
    bestScore: num(raw.bestScore, d.bestScore, LIMITS.score),
    bestDistance: num(raw.bestDistance, d.bestDistance, LIMITS.distance),
    bestTimeAttack: num(raw.bestTimeAttack, d.bestTimeAttack, LIMITS.score),
    bestDrift: num(raw.bestDrift, d.bestDrift, LIMITS.score),
    totalRuns: num(raw.totalRuns, d.totalRuns, LIMITS.runs),
    totalEnergy: num(raw.totalEnergy, d.totalEnergy, LIMITS.energy),
    totalDistance: num(raw.totalDistance, d.totalDistance, LIMITS.distance),
  };
}

/**
 * Validates untrusted save data. Never throws: invalid fields fall back to defaults,
 * unknown fields are dropped, and saves from a newer/unknown version are discarded.
 */
export function validateSave(raw: unknown): SaveData {
  const d = defaultSave();
  if (!isObj(raw) || raw.version !== SAVE_VERSION) return d;
  const unlocked: VehicleId[] = ['phantom'];
  if (Array.isArray(raw.unlocked)) {
    for (const id of raw.unlocked) {
      if (typeof id === 'string' && (VEHICLE_IDS as readonly string[]).includes(id) && !unlocked.includes(id as VehicleId)) {
        unlocked.push(id as VehicleId);
      }
    }
  }
  const selectedRaw = oneOf(raw.selected, VEHICLE_IDS as readonly VehicleId[], 'phantom');
  const achievements: string[] = [];
  if (Array.isArray(raw.achievements)) {
    for (const a of raw.achievements) {
      if (typeof a === 'string' && ACHIEVEMENT_IDS.includes(a) && !achievements.includes(a)) achievements.push(a);
    }
  }
  return {
    version: SAVE_VERSION,
    stats: validateStats(raw.stats),
    unlocked,
    selected: unlocked.includes(selectedRaw) ? selectedRaw : 'phantom',
    achievements,
    settings: validateSettings(raw.settings),
  };
}
