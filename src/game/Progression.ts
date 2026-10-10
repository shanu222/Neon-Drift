export type VehicleId = 'phantom' | 'viper' | 'specter';

export interface PlayerStats {
  bestScore: number;
  bestDistance: number;
  bestTimeAttack: number;
  bestDrift: number;
  totalRuns: number;
  totalEnergy: number;
  totalDistance: number;
}

export type UnlockRule =
  | { type: 'default' }
  | { type: 'totalDistance'; value: number }
  | { type: 'totalEnergy'; value: number };

export interface VehicleStyle {
  id: VehicleId;
  name: string;
  tagline: string;
  primary: string;
  secondary: string;
  glow: string;
  trail: string;
  wheel: string;
  unlock: UnlockRule;
}

/** All vehicles share identical handling; they differ only cosmetically. */
export const VEHICLES: readonly VehicleStyle[] = [
  {
    id: 'phantom',
    name: 'CYAN PHANTOM',
    tagline: 'Twin-stripe wedge with ice-blue trails.',
    primary: '#0fd8ff',
    secondary: '#e8fdff',
    glow: '#00e5ff',
    trail: '#38f3ff',
    wheel: '#9ef6ff',
    unlock: { type: 'default' },
  },
  {
    id: 'viper',
    name: 'MAGENTA VIPER',
    tagline: 'Wide-hipped bruiser with a hot-pink spine.',
    primary: '#ff2bd6',
    secondary: '#ffd1f4',
    glow: '#ff2bd6',
    trail: '#ff5ce1',
    wheel: '#ffb347',
    unlock: { type: 'totalDistance', value: 5000 },
  },
  {
    id: 'specter',
    name: 'VIOLET SPECTER',
    tagline: 'Needle-nosed phantom with split violet blades.',
    primary: '#9b5cff',
    secondary: '#e5d6ff',
    glow: '#a970ff',
    trail: '#c9a6ff',
    wheel: '#f2f2ff',
    unlock: { type: 'totalEnergy', value: 75 },
  },
];

export const VEHICLE_IDS: readonly VehicleId[] = VEHICLES.map((v) => v.id);

export function vehicleById(id: string): VehicleStyle {
  return VEHICLES.find((v) => v.id === id) ?? (VEHICLES[0] as VehicleStyle);
}

export function isUnlockedBy(rule: UnlockRule, stats: PlayerStats): boolean {
  switch (rule.type) {
    case 'default':
      return true;
    case 'totalDistance':
      return stats.totalDistance >= rule.value;
    case 'totalEnergy':
      return stats.totalEnergy >= rule.value;
  }
}

export function unlockProgress(rule: UnlockRule, stats: PlayerStats): { current: number; target: number } {
  switch (rule.type) {
    case 'default':
      return { current: 1, target: 1 };
    case 'totalDistance':
      return { current: Math.min(stats.totalDistance, rule.value), target: rule.value };
    case 'totalEnergy':
      return { current: Math.min(stats.totalEnergy, rule.value), target: rule.value };
  }
}

export function describeUnlock(rule: UnlockRule): string {
  switch (rule.type) {
    case 'default':
      return 'Available from the start';
    case 'totalDistance':
      return `Drive ${(rule.value / 1000).toFixed(0)} km in total`;
    case 'totalEnergy':
      return `Collect ${rule.value} energy orbs in total`;
  }
}

/** Returns vehicles that the given stats unlock but are not yet in `unlocked`. */
export function newlyUnlocked(stats: PlayerStats, unlocked: readonly VehicleId[]): VehicleId[] {
  return VEHICLES.filter((v) => !unlocked.includes(v.id) && isUnlockedBy(v.unlock, stats)).map((v) => v.id);
}

export interface RunSummary {
  mode: 'endless' | 'timeAttack';
  score: number;
  distance: number;
  orbs: number;
  nearMisses: number;
  bestDrift: number;
  perfectDrifts: number;
  maxMultiplier: number;
  hits: number;
  duration: number;
  reason: 'crash' | 'timeUp' | 'quit';
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  check: (run: RunSummary) => boolean;
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'first-perfect', name: 'Perfect Line', description: 'Land a PERFECT DRIFT', check: (r) => r.perfectDrifts > 0 },
  { id: 'near-miss-10', name: 'Threading Needles', description: '10 near misses in one run', check: (r) => r.nearMisses >= 10 },
  { id: 'distance-5k', name: 'Night Runner', description: 'Travel 5 km in one run', check: (r) => r.distance >= 5000 },
  { id: 'max-combo', name: 'Overdrive', description: 'Reach the x5 combo multiplier', check: (r) => r.maxMultiplier >= 5 },
  { id: 'energy-25', name: 'Power Surge', description: 'Collect 25 energy orbs in one run', check: (r) => r.orbs >= 25 },
  {
    id: 'clean-ta',
    name: 'Untouchable',
    description: 'Finish Time Attack without a collision',
    check: (r) => r.mode === 'timeAttack' && r.reason === 'timeUp' && r.hits === 0,
  },
];

export const ACHIEVEMENT_IDS: readonly string[] = ACHIEVEMENTS.map((a) => a.id);

export function earnedAchievements(run: RunSummary, already: readonly string[]): string[] {
  return ACHIEVEMENTS.filter((a) => !already.includes(a.id) && a.check(run)).map((a) => a.id);
}
