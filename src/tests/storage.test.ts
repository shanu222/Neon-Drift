import { describe, expect, it } from 'vitest';
import { resolveReducedMotion } from '../ui/Accessibility';
import { SaveManager, type StorageLike } from '../storage/SaveManager';
import { SAVE_VERSION, defaultSave, validateSave } from '../storage/SaveSchema';

class MemoryStorage implements StorageLike {
  readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('storage', () => {
  it('rejects malformed, negative, huge, and future-version saves', () => {
    expect(validateSave(null).stats.bestScore).toBe(0);
    expect(validateSave('nope').unlocked).toEqual(['phantom']);
    expect(validateSave({ version: 99, stats: { bestScore: 10 } }).stats.bestScore).toBe(0);
    const dirty = validateSave({
      version: SAVE_VERSION,
      stats: { bestScore: -5, bestDistance: Number.POSITIVE_INFINITY, totalRuns: 3.9, totalEnergy: 2, totalDistance: 4, bestTimeAttack: 8, bestDrift: 1 },
      unlocked: ['viper', 'nope', 'phantom'],
      selected: 'specter',
      achievements: ['not-real', 'night-runner'],
      settings: { muted: true, masterVolume: 4, motion: 'sideways' },
      extra: true,
    });
    expect(dirty.stats.bestScore).toBe(0);
    expect(dirty.stats.bestDistance).toBe(0);
    expect(dirty.stats.totalRuns).toBe(3);
    expect(dirty.unlocked).toEqual(['phantom', 'viper']);
    expect(dirty.selected).toBe('phantom');
    expect(dirty.achievements).toEqual([]);
    expect(dirty.settings.muted).toBe(true);
    expect(dirty.settings.masterVolume).toBe(defaultSave().settings.masterVolume);
    expect(dirty.settings.motion).toBe('system');
  });

  it('round-trips a valid save and keeps playing when storage throws', () => {
    const memory = new MemoryStorage();
    const saved = new SaveManager(memory);
    saved.update((data) => {
      data.stats.bestScore = 42;
      data.settings.muted = true;
    });
    const loaded = new SaveManager(memory);
    expect(loaded.data.stats.bestScore).toBe(42);
    expect(loaded.data.settings.muted).toBe(true);
    expect(loaded.recoveredFromCorruption).toBe(false);

    memory.setItem('neon-drift.save.v1', '{');
    const corrupt = new SaveManager(memory);
    expect(corrupt.recoveredFromCorruption).toBe(true);
    expect(corrupt.data.stats.bestScore).toBe(0);

    const dying = new MemoryStorage();
    dying.setItem = () => {
      throw new Error('quota');
    };
    const manager = new SaveManager(dying);
    manager.update((data) => {
      data.stats.bestScore = 7;
    });
    expect(manager.persistent).toBe(false);
    expect(manager.data.stats.bestScore).toBe(7);
  });

  it('stays usable when storage is missing', () => {
    const manager = new SaveManager(null);
    expect(manager.persistent).toBe(false);
    expect(manager.save()).toBe(false);
    manager.update((data) => {
      data.stats.totalRuns = 2;
    });
    expect(manager.data.stats.totalRuns).toBe(2);
  });

  it('resolves reduced motion from the setting or the device', () => {
    expect(resolveReducedMotion('reduced', false)).toBe(true);
    expect(resolveReducedMotion('full', true)).toBe(false);
    expect(resolveReducedMotion('system', true)).toBe(true);
    expect(resolveReducedMotion('system', false)).toBe(false);
  });
});
