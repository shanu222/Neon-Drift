import { SAVE_KEY, defaultSave, validateSave, type SaveData } from './SaveSchema';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Returns a working localStorage, or null if it is blocked, missing or read-only. */
export function detectStorage(win: { localStorage?: StorageLike } | undefined = typeof window === 'undefined' ? undefined : window): StorageLike | null {
  try {
    const s = win?.localStorage;
    if (!s) return null;
    const probe = '__neon_drift_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

/**
 * Loads and saves validated game data. If storage is unavailable or fails mid-session,
 * it silently continues in memory and reports `persistent === false`.
 */
export class SaveManager {
  data: SaveData;
  private storage: StorageLike | null;
  /** True when the save on disk was unreadable and had to be replaced by defaults. */
  recoveredFromCorruption = false;

  constructor(storage: StorageLike | null) {
    this.storage = storage;
    this.data = this.load();
  }

  get persistent(): boolean {
    return this.storage !== null;
  }

  private load(): SaveData {
    if (!this.storage) return defaultSave();
    let text: string | null = null;
    try {
      text = this.storage.getItem(SAVE_KEY);
    } catch {
      this.storage = null;
      return defaultSave();
    }
    if (text === null) return defaultSave();
    try {
      const parsed: unknown = JSON.parse(text);
      const data = validateSave(parsed);
      if (JSON.stringify(data) !== JSON.stringify(parsed)) this.recoveredFromCorruption = true;
      return data;
    } catch {
      this.recoveredFromCorruption = true;
      return defaultSave();
    }
  }

  save(): boolean {
    if (!this.storage) return false;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      // Quota exceeded or storage revoked: keep playing with in-memory data.
      this.storage = null;
      return false;
    }
  }

  update(mutator: (data: SaveData) => void): void {
    mutator(this.data);
    this.data = validateSave(this.data);
    this.save();
  }

  resetRecords(): void {
    const settings = this.data.settings;
    this.data = defaultSave();
    this.data.settings = settings;
    this.save();
  }
}
