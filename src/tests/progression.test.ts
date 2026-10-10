import { describe, expect, it } from 'vitest';
import { applyRun } from '../app/records';
import { StateManager } from '../app/StateManager';
import { DIFFICULTY_BOUNDS, MODE_PROFILES, difficultyAt, difficultyLevel } from '../game/Difficulty';
import {
  describeUnlock,
  isUnlockedBy,
  newlyUnlocked,
  vehicleById,
  type RunSummary,
} from '../game/Progression';
import { defaultSave } from '../storage/SaveSchema';

function run(partial: Partial<RunSummary> = {}): RunSummary {
  return {
    mode: 'endless',
    score: 100,
    distance: 200,
    orbs: 1,
    nearMisses: 0,
    bestDrift: 50,
    perfectDrifts: 0,
    maxMultiplier: 1,
    hits: 0,
    duration: 10,
    reason: 'crash',
    ...partial,
  };
}

describe('progression', () => {
  it('ramps difficulty smoothly and restarts at the mode start level', () => {
    let previous = -1;
    for (let distance = 0; distance <= 12000; distance += 200) {
      const level = difficultyLevel(distance, 'endless');
      expect(level).toBeGreaterThanOrEqual(previous);
      expect(level).toBeLessThanOrEqual(1);
      previous = level;
      const params = difficultyAt(distance, 'endless');
      expect(params.flowSpeed).toBeGreaterThanOrEqual(DIFFICULTY_BOUNDS.flowSpeed[0] - 1e-6);
      expect(params.flowSpeed).toBeLessThanOrEqual(DIFFICULTY_BOUNDS.flowSpeed[1] + 1e-6);
      expect(params.cruiseSpeed).toBeLessThanOrEqual(DIFFICULTY_BOUNDS.cruiseSpeed[1] + 1e-6);
      expect(params.minGap).toBeGreaterThanOrEqual(DIFFICULTY_BOUNDS.minGap[1] - 1e-6);
      expect(params.maxBlocked).toBeGreaterThanOrEqual(1);
      expect(params.maxBlocked).toBeLessThan(4);
    }
    expect(difficultyLevel(0, 'endless')).toBe(MODE_PROFILES.endless.startLevel);
    expect(difficultyLevel(0, 'timeAttack')).toBe(MODE_PROFILES.timeAttack.startLevel);
    expect(difficultyAt(5000, 'endless').level).toBe(difficultyAt(5000, 'endless').level);
  });

  it('unlocks cosmetic cars from lifetime distance and orbs without changing handling', () => {
    const save = defaultSave();
    expect(isUnlockedBy(vehicleById('phantom').unlock, save.stats)).toBe(true);
    expect(describeUnlock(vehicleById('viper').unlock)).toMatch(/5 km/);
    const first = applyRun(save, run({ distance: 5000, orbs: 10 }));
    expect(first.unlocks).toContain('viper');
    expect(save.unlocked).toContain('viper');
    const second = applyRun(save, run({ orbs: 70, distance: 100 }));
    expect(second.unlocks).toContain('specter');
    expect(newlyUnlocked(save.stats, save.unlocked)).toEqual([]);
  });

  it('tracks bests and ignores a run that was quit immediately', () => {
    const save = defaultSave();
    const recorded = applyRun(save, run({ score: 400, distance: 800, mode: 'timeAttack', bestDrift: 90 }));
    expect(recorded.newBestScore).toBe(true);
    expect(recorded.newBestTimeAttack).toBe(true);
    expect(save.stats.bestScore).toBe(400);
    expect(save.stats.totalRuns).toBe(1);
    applyRun(save, run({ reason: 'quit', duration: 0.2, distance: 3, score: 9999 }));
    expect(save.stats.totalRuns).toBe(1);
    expect(save.stats.bestScore).toBe(400);
  });

  it('only allows the documented screen transitions', () => {
    const state = new StateManager();
    expect(state.go('playing')).toBe(false);
    expect(state.go('menu')).toBe(true);
    expect(state.go('countdown')).toBe(true);
    expect(state.go('playing')).toBe(true);
    expect(state.go('paused')).toBe(true);
    expect(state.go('playing')).toBe(true);
    expect(state.go('results')).toBe(true);
    expect(state.go('countdown')).toBe(true);
    expect(state.go('menu')).toBe(true);
    expect(state.state).toBe('menu');
  });
});
