/** Documented scoring constants (see README "Scoring formula"). */
export const SCORE = {
  pointsPerMeter: 1,
  driftRate: 120,
  driftGrace: 0.25,
  /** Full drift points last this long; after that they fade so holding drift forever stops paying. */
  driftSustain: 2.4,
  driftTail: 1.2,
  slipMin: 0.12,
  slipPeak: 0.55,
  slipDanger: 0.8,
  dangerQuality: 0.4,
  chainGrace: 0.5,
  minComboDrift: 100,
  niceDrift: 200,
  perfectDrift: 450,
  nearMiss: 150,
  orb: 250,
  cleanRun: 500,
  comboStep: 0.5,
  maxMultiplier: 5,
  comboWindow: 6,
  maxScore: 999_999_999,
} as const;

export type DriftGrade = 'drift' | 'nice' | 'perfect';

export type ScoreEvent =
  | { type: 'driftBank'; raw: number; points: number; grade: DriftGrade }
  | { type: 'comboUp'; multiplier: number }
  | { type: 'comboLost'; reason: 'hit' | 'spin' | 'wall' }
  | { type: 'comboExpired' }
  | { type: 'nearMiss'; points: number }
  | { type: 'orb'; points: number }
  | { type: 'cleanRun'; points: number };

const safe = (n: number): number => (Number.isFinite(n) ? n : 0);

/** Points/second awarded for a drift at body slip angle `slip` (rad) and speed (m/s). */
export function driftPointsPerSecond(slip: number, speed: number): number {
  const a = Math.abs(safe(slip));
  if (a < SCORE.slipMin) return 0;
  let quality: number;
  if (a > SCORE.slipDanger) quality = SCORE.dangerQuality;
  else quality = 0.5 + 0.5 * Math.min(1, (a - SCORE.slipMin) / (SCORE.slipPeak - SCORE.slipMin));
  const speedFactor = Math.min(1.5, Math.max(0.5, safe(speed) / 40));
  return SCORE.driftRate * quality * speedFactor;
}

/** 1 during the sustain window, then a linear fall to 0. Holding drift forever stops scoring. */
export function driftSustainFactor(driftTime: number): number {
  const t = safe(driftTime);
  if (t <= SCORE.driftSustain) return 1;
  return Math.max(0, 1 - (t - SCORE.driftSustain) / SCORE.driftTail);
}

export function multiplierForCombo(level: number): number {
  return Math.min(SCORE.maxMultiplier, 1 + SCORE.comboStep * Math.max(0, Math.floor(safe(level))));
}

export function gradeDrift(raw: number): DriftGrade {
  if (raw >= SCORE.perfectDrift) return 'perfect';
  if (raw >= SCORE.niceDrift) return 'nice';
  return 'drift';
}

export class ScoreKeeper {
  /** Banked points, excluding distance. */
  private bonus = 0;
  private distancePoints = 0;
  comboLevel = 0;
  comboTimer = 0;
  /** Raw (un-multiplied) points of the drift chain in progress. */
  pendingDrift = 0;
  private chainIdle = 0;
  private chainActive = false;
  bestDrift = 0;
  maxMultiplier = 1;
  nearMisses = 0;
  orbs = 0;
  driftsBanked = 0;
  perfectDrifts = 0;
  readonly events: ScoreEvent[] = [];

  get multiplier(): number {
    return multiplierForCombo(this.comboLevel);
  }

  get score(): number {
    return Math.min(SCORE.maxScore, Math.floor(this.bonus + this.distancePoints));
  }

  setDistance(meters: number): void {
    this.distancePoints = Math.max(this.distancePoints, Math.floor(Math.max(0, safe(meters)) * SCORE.pointsPerMeter));
  }

  private add(points: number): number {
    const p = Math.max(0, Math.floor(safe(points)));
    this.bonus = Math.min(SCORE.maxScore, this.bonus + p);
    return p;
  }

  private bumpCombo(): void {
    this.comboLevel = Math.min(this.comboLevel + 1, 64);
    this.comboTimer = SCORE.comboWindow;
    const m = this.multiplier;
    if (m > this.maxMultiplier) this.maxMultiplier = m;
    this.events.push({ type: 'comboUp', multiplier: m });
  }

  /** Call every fixed step with the current drift state. */
  updateDrift(dt: number, drifting: boolean, driftTime: number, slip: number, speed: number): void {
    if (drifting) {
      this.chainActive = true;
      this.chainIdle = 0;
      if (driftTime >= SCORE.driftGrace) {
        this.pendingDrift += driftPointsPerSecond(slip, speed) * driftSustainFactor(driftTime) * dt;
      }
    } else if (this.chainActive) {
      this.chainIdle += dt;
      if (this.chainIdle >= SCORE.chainGrace) this.bankDrift();
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        if (this.comboLevel > 0) {
          this.comboLevel = 0;
          this.events.push({ type: 'comboExpired' });
        }
      }
    }
  }

  private bankDrift(): void {
    this.chainActive = false;
    this.chainIdle = 0;
    const raw = Math.floor(this.pendingDrift);
    this.pendingDrift = 0;
    if (raw <= 0) return;
    const grade = gradeDrift(raw);
    const points = this.add(raw * this.multiplier);
    this.driftsBanked++;
    if (grade === 'perfect') this.perfectDrifts++;
    if (raw > this.bestDrift) this.bestDrift = raw;
    this.events.push({ type: 'driftBank', raw, points, grade });
    if (raw >= SCORE.minComboDrift) this.bumpCombo();
  }

  /** The drift chain is lost without banking. Collisions and spins also reset the combo. */
  breakChain(reason: 'hit' | 'spin' | 'wall'): void {
    const hadSomething = this.pendingDrift > 0 || (reason !== 'wall' && this.comboLevel > 0);
    this.pendingDrift = 0;
    this.chainActive = false;
    this.chainIdle = 0;
    if (reason !== 'wall') {
      this.comboLevel = 0;
      this.comboTimer = 0;
    }
    if (hadSomething) this.events.push({ type: 'comboLost', reason });
  }

  nearMiss(): void {
    this.nearMisses++;
    const points = this.add(SCORE.nearMiss * this.multiplier);
    this.events.push({ type: 'nearMiss', points });
    this.bumpCombo();
  }

  orb(): void {
    this.orbs++;
    const points = this.add(SCORE.orb * this.multiplier);
    this.events.push({ type: 'orb', points });
  }

  cleanRun(): void {
    const points = this.add(SCORE.cleanRun * this.multiplier);
    this.events.push({ type: 'cleanRun', points });
  }

  /** Bank any drift in progress (used when a run ends cleanly, e.g. Time Attack timer). */
  finalize(): void {
    if (this.chainActive || this.pendingDrift > 0) this.bankDrift();
  }
}
