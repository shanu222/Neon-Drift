import { describe, expect, it } from 'vitest';
import { isHit, overlapDepth, type Box } from '../game/Collision';
import { GameSession } from '../game/GameEngine';
import { NEUTRAL_INPUT } from '../game/Physics';
import { PHYSICS } from '../game/config';

const dt = PHYSICS.fixedDt;

function box(x: number, y: number, halfWidth: number, halfLength: number, angle = 0): Box {
  return { x, y, halfWidth, halfLength, angle };
}

describe('collision', () => {
  it('reports no overlap for separated boxes and a depth for a real overlap', () => {
    expect(overlapDepth(box(0, 0, 1, 2), box(5, 0, 1, 2))).toBe(0);
    expect(isHit(box(0, 0, 1, 2), box(5, 0, 1, 2))).toBe(false);
    expect(overlapDepth(box(0, 0, 1, 2), box(0.5, 0, 1, 2))).toBeGreaterThan(0.5);
  });

  it('detects a rotated box that still occupies the same space', () => {
    const player = box(0, 0, 0.8, 1.8, 0.4);
    const traffic = box(0.2, 0.2, 0.9, 2.1, 0);
    expect(isHit(player, traffic)).toBe(true);
  });

  it('does not crash on a visual graze that misses the smaller hitboxes', () => {
    const session = new GameSession({ mode: 'endless', seed: 3 });
    session.invulnerable = 0;
    session.spawnTrafficAhead(0.2, session.vehicle.x + 1.78);
    session.update(dt, NEUTRAL_INPUT);
    expect(session.hits).toBe(0);
    expect(session.shields).toBe(3);
    expect(Math.abs(session.vehicle.x)).toBeLessThanOrEqual(20);
  });

  it('spends a shield on a genuine overlap and crashes only after the last shield', () => {
    const session = new GameSession({ mode: 'endless', seed: 4 });
    session.invulnerable = 0;
    session.spawnTrafficAhead(0.1, session.vehicle.x);
    session.update(dt, NEUTRAL_INPUT);
    expect(session.hits).toBe(1);
    expect(session.shields).toBe(2);
    expect(session.crashed).toBe(false);

    session.forceWreck();
    expect(session.crashed).toBe(true);
    expect(session.shields).toBe(0);
    for (let i = 0; i < 200; i++) session.update(dt, NEUTRAL_INPUT);
    expect(session.finished).toBe(true);
    expect(session.endReason).toBe('crash');
    expect(Math.abs(session.vehicle.x)).toBeLessThanOrEqual(20);
  });

  it('collects an orb that is on the racing line', () => {
    const session = new GameSession({ mode: 'endless', seed: 5 });
    session.spawnOrbAhead(0.4, session.vehicle.x);
    session.update(dt, NEUTRAL_INPUT);
    expect(session.score.orbs).toBe(1);
    expect(session.score.score).toBeGreaterThanOrEqual(250);
  });
});
