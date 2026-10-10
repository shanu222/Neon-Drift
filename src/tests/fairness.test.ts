import { describe, expect, it } from 'vitest';
import { PHYSICS } from '../game/config';
import { difficultyAt, type GameMode } from '../game/Difficulty';
import { GameSession } from '../game/GameEngine';
import { NEUTRAL_INPUT } from '../game/Physics';
import { Random } from '../game/Random';
import { TrafficGenerator, verifyRows, type TrafficRow } from '../game/Traffic';

/**
 * These checks validate the lane graph and the conservative shift model used by the generator.
 * They do not drive an optimal-control solver, so they do not prove every seed is solvable
 * for every human reaction time. A separate test checks the car can meet the lateral speed
 * that model assumes.
 */
function generate(seed: number, mode: GameMode): TrafficRow[] {
  const gen = new TrafficGenerator(seed, mode);
  const rows: TrafficRow[] = [];
  let frame = 0;
  for (let distance = 0; distance <= 8000; distance += 400) {
    frame += 350;
    rows.push(...gen.generateUntil(frame, difficultyAt(distance, mode)));
  }
  return rows;
}

function laneRouteSurvives(rows: readonly TrafficRow[]): boolean {
  let lane = 1;
  for (const row of rows) {
    if (row.index < 0) continue;
    if (!row.blocked[lane]) continue;
    let next = -1;
    for (let delta = 0; delta <= row.maxShift; delta++) {
      if (lane + delta < 4 && !row.blocked[lane + delta]) {
        next = lane + delta;
        break;
      }
      if (lane - delta >= 0 && !row.blocked[lane - delta]) {
        next = lane - delta;
        break;
      }
    }
    if (next < 0) return false;
    lane = next;
  }
  return true;
}

describe('fairness', () => {
  it('reproduces a track from the same seed and keeps every row solvable', () => {
    for (const seed of [1, 7, 42, 9001]) {
      for (const mode of ['endless', 'timeAttack'] as const) {
        const first = generate(seed, mode);
        const second = generate(seed, mode);
        expect(second.map((row) => row.blocked.join(''))).toEqual(first.map((row) => row.blocked.join('')));
        const report = verifyRows(first);
        expect(report.ok, report.errors.slice(0, 8).join('\n')).toBe(true);
        expect(laneRouteSurvives(first)).toBe(true);
        expect(first.length).toBeGreaterThan(5);
      }
    }
  });

  it('changes the sequence when the seed changes', () => {
    const a = generate(1, 'endless').map((row) => row.blocked.join('')).join('|');
    const b = generate(2, 'endless').map((row) => row.blocked.join('')).join('|');
    expect(a).not.toBe(b);
  });

  it('gives the same random stream to the same seed', () => {
    const first = new Random(99);
    const second = new Random(99);
    const values = Array.from({ length: 5 }, () => first.next());
    expect(values).toEqual(Array.from({ length: 5 }, () => second.next()));
    expect(new Random(Number.NaN).next()).toBe(new Random(Number.NaN).next());
  });

  it('survives the traffic-free introduction under ordinary steering', () => {
    const session = new GameSession({ mode: 'endless', seed: 12345 });
    const steps = 120 * 8;
    for (let i = 0; i < steps; i++) {
      const steer = Math.sin(i / 50) * 0.7;
      const drift = steer > 0.4 && i % 180 > 120;
      session.update(PHYSICS.fixedDt, { steer, boost: false, brake: false, drift });
    }
    expect(session.hits).toBe(0);
    expect(session.finished).toBe(false);
    expect(Number.isFinite(session.score.score)).toBe(true);
    expect(session.distance).toBeGreaterThan(80);
    session.update(PHYSICS.fixedDt, NEUTRAL_INPUT);
  });
});
