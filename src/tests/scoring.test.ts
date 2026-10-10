import { describe, expect, it } from 'vitest';
import { PHYSICS } from '../game/config';
import { GameSession } from '../game/GameEngine';
import { NEUTRAL_INPUT } from '../game/Physics';
import {
  SCORE,
  ScoreKeeper,
  driftPointsPerSecond,
  driftSustainFactor,
  multiplierForCombo,
} from '../game/Scoring';

describe('scoring', () => {
  it('pays distance once per metre and ignores bad numbers', () => {
    const score = new ScoreKeeper();
    score.setDistance(10.9);
    expect(score.score).toBe(10);
    score.setDistance(4);
    expect(score.score).toBe(10);
    score.setDistance(Number.NaN);
    expect(score.score).toBe(10);
    expect(Number.isFinite(score.score)).toBe(true);
  });

  it('scores a drift only inside the slip band and fades a drift that is held forever', () => {
    expect(driftPointsPerSecond(0.02, 40)).toBe(0);
    expect(driftPointsPerSecond(0.4, 40)).toBeGreaterThan(driftPointsPerSecond(0.2, 40));
    expect(driftSustainFactor(1)).toBe(1);
    expect(driftSustainFactor(SCORE.driftSustain + SCORE.driftTail)).toBeCloseTo(0, 8);

    const score = new ScoreKeeper();
    for (let i = 0; i < 1200; i++) score.updateDrift(1 / 120, true, i / 120, 0.45, 50);
    const grown = score.pendingDrift;
    for (let i = 0; i < 1200; i++) score.updateDrift(1 / 120, true, 10 + i / 120, 0.45, 50);
    expect(score.pendingDrift).toBeCloseTo(grown, 5);
  });

  it('banks a drift, grows the combo, and caps the multiplier', () => {
    const score = new ScoreKeeper();
    score.updateDrift(1, true, 1, 0.5, 50);
    score.updateDrift(SCORE.chainGrace, false, 0, 0, 40);
    expect(score.driftsBanked).toBe(1);
    expect(score.comboLevel).toBeGreaterThan(0);
    expect(multiplierForCombo(100)).toBe(SCORE.maxMultiplier);
    expect(score.score).toBeLessThanOrEqual(SCORE.maxScore);
    expect(Number.isFinite(score.score)).toBe(true);
  });

  it('drops the combo when the chain is broken', () => {
    const score = new ScoreKeeper();
    score.nearMiss();
    expect(score.comboLevel).toBe(1);
    score.breakChain('hit');
    expect(score.comboLevel).toBe(0);
    expect(score.events.some((event) => event.type === 'comboLost')).toBe(true);
  });

  it('awards orbs and near misses through the multiplier', () => {
    const score = new ScoreKeeper();
    score.nearMiss();
    score.orb();
    expect(score.orbs).toBe(1);
    expect(score.nearMisses).toBe(1);
    expect(score.score).toBeGreaterThanOrEqual(SCORE.nearMiss + SCORE.orb);
  });

  it('ends Time Attack when the clock runs out and keeps the score finite', () => {
    const session = new GameSession({ mode: 'timeAttack', seed: 8 });
    session.timeLeft = 0.2;
    const steps = Math.ceil(0.25 / PHYSICS.fixedDt);
    for (let i = 0; i < steps; i++) session.update(PHYSICS.fixedDt, NEUTRAL_INPUT);
    expect(session.finished).toBe(true);
    expect(session.endReason).toBe('timeUp');
    expect(session.timeLeft).toBe(0);
    expect(Number.isFinite(session.score.score)).toBe(true);
    expect(session.distance).toBeGreaterThan(0);
  });
});
