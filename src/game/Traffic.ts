import { LANE_HALF, PHYSICS, ROAD, TRAFFIC_SIZE, laneCenter } from './config';
import { MODE_PROFILES, type DifficultyParams, type GameMode } from './Difficulty';
import { maxLaneShift, reachableLanes, transitionValid } from './Fairness';
import { Random } from './Random';

export type TrafficKind = 'car' | 'truck';

export interface TrafficSpawn {
  lane: number;
  kind: TrafficKind;
  /** Centre position in the traffic frame. */
  frameY: number;
  width: number;
  length: number;
  variant: number;
}

export interface OrbSpawn {
  lane: number;
  x: number;
  frameY: number;
}

export interface TrafficRow {
  index: number;
  startY: number;
  endY: number;
  gapBefore: number;
  relSpeed: number;
  reactionTime: number;
  maxShift: number;
  blocked: boolean[];
  reachable: boolean[];
  vehicles: TrafficSpawn[];
  orbs: OrbSpawn[];
}

const ALL_FREE = (): boolean[] => new Array<boolean>(ROAD.laneCount).fill(false);
const ALL_TRUE = (): boolean[] => new Array<boolean>(ROAD.laneCount).fill(true);

/**
 * Generates traffic rows in the traffic frame (a frame that moves with the shared traffic
 * flow speed). Because every traffic vehicle and energy orb moves with that frame, the
 * relative layout the fairness rules were checked against never changes after spawning.
 */
export class TrafficGenerator {
  private readonly rng: Random;
  private index = 0;
  private prevEnd: number;
  private prevBlocked = ALL_FREE();
  private prevReachable = ALL_TRUE();
  private introEmitted = false;
  readonly firstRowY: number;

  constructor(seed: number, mode: GameMode) {
    this.rng = new Random(seed ^ 0x2c1b3c6d);
    // The player covers roughly 60% of world distance in the traffic frame during the intro.
    this.firstRowY = MODE_PROFILES[mode].introDistance * 0.6;
    this.prevEnd = this.firstRowY;
  }

  get rowsGenerated(): number {
    return this.index;
  }

  /** Generates rows until the traffic frame position `frameY` is covered. */
  generateUntil(frameY: number, params: DifficultyParams): TrafficRow[] {
    const rows: TrafficRow[] = [];
    if (!this.introEmitted) {
      this.introEmitted = true;
      rows.push(this.introRow());
    }
    let guard = 0;
    while (this.prevEnd < frameY && guard++ < 64) rows.push(this.nextRow(params));
    return rows;
  }

  private introRow(): TrafficRow {
    const orbs: OrbSpawn[] = [];
    for (let i = 0; i < 5; i++) orbs.push({ lane: 1, x: 0, frameY: 28 + i * 14 });
    for (let i = 0; i < 4; i++) orbs.push({ lane: 2, x: laneCenter(2), frameY: 120 + i * 14 });
    return {
      index: -1,
      startY: 0,
      endY: 0,
      gapBefore: 0,
      relSpeed: PHYSICS.maxSpeed,
      reactionTime: 0,
      maxShift: ROAD.laneCount - 1,
      blocked: ALL_FREE(),
      reachable: ALL_TRUE(),
      vehicles: [],
      orbs,
    };
  }

  private nextRow(params: DifficultyParams): TrafficRow {
    const rng = this.rng;
    const relSpeed = PHYSICS.maxSpeed - params.flowSpeed;
    const first = this.index === 0;
    const gap = first ? this.firstRowY : params.minGap + rng.next() * params.gapVariance;
    const startY = first ? this.firstRowY : this.prevEnd + gap;
    const shift = first ? ROAD.laneCount - 1 : maxLaneShift(gap, relSpeed, params.reactionTime);

    let blocked: boolean[] | null = null;
    const maxBlocked = Math.max(1, Math.min(ROAD.laneCount - 1, params.maxBlocked));
    for (let attempt = 0; attempt < 15 && !blocked; attempt++) {
      const count = rng.int(1, Math.max(1, maxBlocked - Math.floor(attempt / 5)));
      const candidate = ALL_FREE();
      const lanes = [0, 1, 2, 3];
      for (let i = 0; i < count; i++) {
        const idx = rng.int(0, lanes.length - 1);
        candidate[lanes[idx] as number] = true;
        lanes.splice(idx, 1);
      }
      if (transitionValid(this.prevBlocked, candidate, shift)) blocked = candidate;
    }
    // Repeating the previous pattern is always valid (every free lane continues straight on).
    if (!blocked) blocked = this.prevBlocked.slice();

    const vehicles: TrafficSpawn[] = [];
    let endY = startY;
    for (let lane = 0; lane < ROAD.laneCount; lane++) {
      if (!blocked[lane]) continue;
      const kind: TrafficKind = rng.chance(params.truckChance) ? 'truck' : 'car';
      const size = TRAFFIC_SIZE[kind];
      const offset = rng.next() * params.stagger;
      vehicles.push({
        lane,
        kind,
        frameY: startY + offset + size.length / 2,
        width: size.width,
        length: size.length,
        variant: rng.int(0, 3),
      });
      endY = Math.max(endY, startY + offset + size.length);
    }

    const reachable = reachableLanes(this.prevReachable, blocked, shift);
    const orbs: OrbSpawn[] = [];
    const reachableFree = [0, 1, 2, 3].filter((l) => reachable[l]);
    if (reachableFree.length > 0 && rng.chance(params.orbChance)) {
      const lane = rng.pick(reachableFree);
      orbs.push({ lane, x: laneCenter(lane), frameY: (startY + endY) / 2 });
    }
    // Orb trails in the gap only use lanes that are reachable and stay free on both sides.
    if (!first && gap > 50 && rng.chance(params.trailChance)) {
      const lanes = [0, 1, 2, 3].filter((l) => this.prevReachable[l] && !this.prevBlocked[l] && !blocked[l]);
      if (lanes.length > 0) {
        const lane = rng.pick(lanes);
        for (const f of [0.3, 0.5, 0.7]) orbs.push({ lane, x: laneCenter(lane), frameY: this.prevEnd + gap * f });
      }
    }

    const row: TrafficRow = {
      index: this.index++,
      startY,
      endY,
      gapBefore: gap,
      relSpeed,
      reactionTime: params.reactionTime,
      maxShift: shift,
      blocked,
      reachable,
      vehicles,
      orbs,
    };
    this.prevEnd = endY;
    this.prevBlocked = blocked;
    this.prevReachable = reachable;
    return row;
  }
}

export interface FairnessReport {
  ok: boolean;
  errors: string[];
}

/** Independently re-validates a generated sequence against every fairness rule. */
export function verifyRows(rows: readonly TrafficRow[]): FairnessReport {
  const errors: string[] = [];
  let prevBlocked = ALL_FREE();
  let prevReachable = ALL_TRUE();
  let prevEnd = -Infinity;
  for (const row of rows) {
    if (row.index < 0) {
      for (const o of row.orbs) if (Math.abs(o.x) > LANE_HALF) errors.push(`intro orb outside road`);
      continue;
    }
    const free = row.blocked.filter((b) => !b).length;
    if (free < 1) errors.push(`row ${row.index}: no free lane`);
    if (Number.isFinite(prevEnd) && row.startY < prevEnd) errors.push(`row ${row.index}: overlaps previous row`);
    if (row.index > 0) {
      const shift = maxLaneShift(row.startY - prevEnd, row.relSpeed, row.reactionTime);
      if (shift !== row.maxShift) errors.push(`row ${row.index}: recorded shift ${row.maxShift} != ${shift}`);
    }
    if (!transitionValid(prevBlocked, row.blocked, row.maxShift)) errors.push(`row ${row.index}: dead-end lane`);
    const reach = reachableLanes(prevReachable, row.blocked, row.maxShift);
    if (!reach.some(Boolean)) errors.push(`row ${row.index}: no reachable route`);
    for (const v of row.vehicles) {
      const cx = laneCenter(v.lane);
      if (Math.abs(cx) + v.width / 2 > LANE_HALF + 1e-9) errors.push(`row ${row.index}: vehicle outside road`);
      if (!row.blocked[v.lane]) errors.push(`row ${row.index}: vehicle in a lane marked free`);
      if (v.frameY - v.length / 2 < row.startY - 1e-9 || v.frameY + v.length / 2 > row.endY + 1e-9) {
        errors.push(`row ${row.index}: vehicle outside row extent`);
      }
    }
    for (const o of row.orbs) {
      if (Math.abs(o.x) > LANE_HALF) errors.push(`row ${row.index}: orb outside road`);
      const inRow = o.frameY >= row.startY && o.frameY <= row.endY;
      if (inRow && !reach[o.lane]) errors.push(`row ${row.index}: unreachable orb`);
      if (!inRow && (!prevReachable[o.lane] || prevBlocked[o.lane] || row.blocked[o.lane])) {
        errors.push(`row ${row.index}: unreachable trail orb`);
      }
    }
    prevBlocked = row.blocked;
    prevReachable = reach;
    prevEnd = row.endY;
  }
  return { ok: errors.length === 0, errors };
}

export interface BarrierZone {
  id: number;
  side: -1 | 1;
  y0: number;
  y1: number;
  hit: boolean;
}

/** Roadside construction barriers. They sit on the shoulder only, never in traffic lanes. */
export class ZoneGenerator {
  private readonly rng: Random;
  private nextY: number;
  private id = 0;

  constructor(seed: number, startY = 650) {
    this.rng = new Random(seed ^ 0x7f4a7c15);
    this.nextY = startY;
  }

  generateUntil(y: number, params: DifficultyParams): BarrierZone[] {
    const out: BarrierZone[] = [];
    let guard = 0;
    while (this.nextY < y && guard++ < 32) {
      const len = this.rng.range(40, 110);
      if (this.rng.chance(params.zoneChance)) {
        out.push({ id: this.id++, side: this.rng.chance(0.5) ? -1 : 1, y0: this.nextY, y1: this.nextY + len, hit: false });
      }
      this.nextY += len + this.rng.range(250, 600);
    }
    return out;
  }
}
