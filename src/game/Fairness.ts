import { FAIRNESS, ROAD } from './config';

/**
 * How many lanes a player is guaranteed to be able to shift across a gap of `gap` metres
 * (measured in the traffic frame) when closing at `relSpeed`, after `reactionTime`.
 * Uses the conservative lateral model from FAIRNESS, which the physics tests validate.
 */
export function maxLaneShift(gap: number, relSpeed: number, reactionTime: number): number {
  if (!(gap > 0) || !(relSpeed > 0)) return 0;
  const available = gap / relSpeed - reactionTime - FAIRNESS.lateralRamp;
  if (available <= 0) return 0;
  return Math.min(ROAD.laneCount - 1, Math.floor((available * FAIRNESS.lateralSpeed) / ROAD.laneWidth));
}

function freeLanes(blocked: readonly boolean[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < ROAD.laneCount; i++) if (!blocked[i]) out.push(i);
  return out;
}

/**
 * No dead ends: from every free lane of the previous row, some free lane of the next row
 * is within `shift` lanes. Also requires at least one free lane in the next row.
 */
export function transitionValid(prevBlocked: readonly boolean[], nextBlocked: readonly boolean[], shift: number): boolean {
  const nextFree = freeLanes(nextBlocked);
  if (nextFree.length === 0) return false;
  for (const p of freeLanes(prevBlocked)) {
    if (!nextFree.some((n) => Math.abs(n - p) <= shift)) return false;
  }
  return true;
}

/** Lanes of the next row reachable from any lane in `prevReachable`. */
export function reachableLanes(prevReachable: readonly boolean[], nextBlocked: readonly boolean[], shift: number): boolean[] {
  const out: boolean[] = [];
  for (let n = 0; n < ROAD.laneCount; n++) {
    let ok = false;
    if (!nextBlocked[n]) {
      for (let p = 0; p < ROAD.laneCount; p++) {
        if (prevReachable[p] && Math.abs(n - p) <= shift) {
          ok = true;
          break;
        }
      }
    }
    out.push(ok);
  }
  return out;
}
