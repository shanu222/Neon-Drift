/** Small, fast, deterministic PRNG (mulberry32). Same seed => same sequence. */
export class Random {
  private state: number;

  constructor(seed: number) {
    this.state = Random.normalizeSeed(seed);
  }

  static normalizeSeed(seed: number): number {
    if (!Number.isFinite(seed)) return 0x9e3779b9;
    return (Math.floor(Math.abs(seed)) >>> 0) || 0x9e3779b9;
  }

  /** Uniform float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Random.pick called with an empty list');
    return items[Math.floor(this.next() * items.length)] as T;
  }

  /** Derive an independent stream so separate systems do not disturb each other's sequence. */
  fork(salt: number): Random {
    return new Random((this.next() * 4294967296) ^ Math.imul(salt, 0x85ebca6b));
  }
}

export function randomSeed(): number {
  return (Math.random() * 4294967296) >>> 0;
}
