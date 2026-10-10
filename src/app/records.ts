import { earnedAchievements, newlyUnlocked, type RunSummary, type VehicleId } from '../game/Progression';
import { LIMITS, type SaveData } from '../storage/SaveSchema';

export interface RecordResult {
  newBestScore: boolean;
  newBestDistance: boolean;
  newBestTimeAttack: boolean;
  newBestDrift: boolean;
  unlocks: VehicleId[];
  achievements: string[];
}

const NONE: RecordResult = {
  newBestScore: false,
  newBestDistance: false,
  newBestTimeAttack: false,
  newBestDrift: false,
  unlocks: [],
  achievements: [],
};

function cap(value: number, max: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(max, Math.floor(value));
}

/** Fold one finished attempt into the save. Mutates `data` and returns what changed. */
export function applyRun(data: SaveData, run: RunSummary): RecordResult {
  if (run.reason === 'quit' && run.duration < 1 && run.distance < 15) return { ...NONE };
  const stats = data.stats;
  const result: RecordResult = {
    newBestScore: run.score > stats.bestScore,
    newBestDistance: run.distance > stats.bestDistance,
    newBestTimeAttack: run.mode === 'timeAttack' && run.score > stats.bestTimeAttack,
    newBestDrift: run.bestDrift > stats.bestDrift,
    unlocks: [],
    achievements: [],
  };
  stats.totalRuns = cap(stats.totalRuns + 1, LIMITS.runs);
  stats.totalDistance = cap(stats.totalDistance + run.distance, LIMITS.distance);
  stats.totalEnergy = cap(stats.totalEnergy + run.orbs, LIMITS.energy);
  stats.bestScore = cap(Math.max(stats.bestScore, run.score), LIMITS.score);
  stats.bestDistance = cap(Math.max(stats.bestDistance, run.distance), LIMITS.distance);
  stats.bestDrift = cap(Math.max(stats.bestDrift, run.bestDrift), LIMITS.score);
  if (run.mode === 'timeAttack') stats.bestTimeAttack = cap(Math.max(stats.bestTimeAttack, run.score), LIMITS.score);
  result.unlocks = newlyUnlocked(stats, data.unlocked);
  for (const id of result.unlocks) data.unlocked.push(id);
  result.achievements = earnedAchievements(run, data.achievements);
  for (const id of result.achievements) data.achievements.push(id);
  return result;
}
