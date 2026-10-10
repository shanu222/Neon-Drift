import { HITBOX_SCALE, PLAYER_SIZE, RUN, TRAFFIC_SIZE, laneCenter } from './config';
import { circleHit, isHit, lateralGap, longitudinalOverlap, type Box } from './Collision';
import { difficultyAt, type DifficultyParams, type GameMode } from './Difficulty';
import { bodyHalfWidth, createVehicle, heading, stepVehicle, type VehicleInput, type VehicleState } from './Physics';
import type { RunSummary } from './Progression';
import { Road } from './Road';
import { ScoreKeeper, type ScoreEvent } from './Scoring';
import { TrafficGenerator, ZoneGenerator, type BarrierZone, type TrafficKind } from './Traffic';

export interface TrafficVehicle {
  id: number;
  lane: number;
  /** Lateral position (lane centre for generated traffic). */
  x: number;
  kind: TrafficKind;
  frameY: number;
  width: number;
  length: number;
  variant: number;
  hit: boolean;
  hitTime: number;
  passed: boolean;
  minGap: number;
}

export interface Orb {
  id: number;
  x: number;
  frameY: number;
  collected: boolean;
}

export type GameEvent =
  | ScoreEvent
  | { type: 'driftStart' }
  | { type: 'driftFlip' }
  | { type: 'spin' }
  | { type: 'wall'; impact: number; side: number }
  | { type: 'hit'; shields: number; x: number; y: number }
  | { type: 'crash'; x: number; y: number }
  | { type: 'orbPickup'; x: number; y: number }
  | { type: 'shieldRestored'; shields: number }
  | { type: 'timeUp' };

export interface SessionOptions {
  mode: GameMode;
  seed: number;
  /** Attract mode: scenery only, used behind the menus. */
  attract?: boolean;
}

export type EndReason = 'crash' | 'timeUp';

export function cancelDrift(v: VehicleState): void {
  v.drifting = false;
  v.driftDir = 0;
  v.driftTime = 0;
  v.neutralTime = 0;
  v.flickTime = 0;
  v.fullLockTime = 0;
}

export function playerHitbox(v: VehicleState, scale: number = HITBOX_SCALE.player): Box {
  return {
    x: v.x,
    y: v.y,
    halfWidth: PLAYER_SIZE.width * 0.5 * scale,
    halfLength: PLAYER_SIZE.length * 0.5 * scale,
    angle: heading(v),
  };
}

export class GameSession {
  readonly mode: GameMode;
  readonly seed: number;
  readonly attract: boolean;
  readonly road: Road;
  readonly vehicle: VehicleState;
  readonly score = new ScoreKeeper();
  readonly events: GameEvent[] = [];
  readonly traffic: TrafficVehicle[] = [];
  readonly orbs: Orb[] = [];
  readonly zones: BarrierZone[] = [];

  prevX = 0;
  prevY = 0;
  prevHeading = 0;
  prevFlow = 0;
  flowOffset = 0;
  flowSpeed: number;
  time = 0;
  distance = 0;
  shields: number = RUN.shields;
  hits = 0;
  invulnerable = 0;
  timeLeft: number = RUN.timeAttackSeconds;
  crashed = false;
  crashTimer = 0;
  finished = false;
  endReason: EndReason | null = null;
  params: DifficultyParams;

  private cleanDistance = 0;
  private cleanMilestone = 0;
  private nextId = 1;
  private readonly trafficGen: TrafficGenerator;
  private readonly zoneGen: ZoneGenerator;

  constructor(opts: SessionOptions) {
    this.mode = opts.mode;
    this.seed = opts.seed >>> 0;
    this.attract = opts.attract ?? false;
    this.road = new Road(this.seed);
    this.params = difficultyAt(0, this.mode);
    this.flowSpeed = this.params.flowSpeed;
    this.vehicle = createVehicle(this.attract ? 30 : RUN.startSpeed);
    this.trafficGen = new TrafficGenerator(this.seed, this.mode);
    this.zoneGen = new ZoneGenerator(this.seed);
    this.savePrev();
  }

  get active(): boolean {
    return !this.finished && !this.crashed;
  }

  savePrev(): void {
    this.prevX = this.vehicle.x;
    this.prevY = this.vehicle.y;
    this.prevHeading = heading(this.vehicle);
    this.prevFlow = this.flowOffset;
  }

  update(dt: number, input: VehicleInput): void {
    if (this.finished || !(dt > 0)) return;
    this.savePrev();
    this.time += dt;
    const v = this.vehicle;
    this.params = difficultyAt(this.distance, this.mode);
    this.flowSpeed = this.params.flowSpeed;
    this.flowOffset += this.flowSpeed * dt;

    if (this.crashed) {
      this.crashTimer -= dt;
      v.speed = Math.max(0, v.speed - 32 * dt);
      v.y += v.speed * dt;
      v.driftAngle += (v.driftDir || 1) * 4 * dt * Math.min(1, v.speed / 20);
      if (this.crashTimer <= 0) this.finish('crash');
      return;
    }

    if (this.mode === 'timeAttack' && !this.attract) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.score.finalize();
        this.drainScoreEvents();
        this.events.push({ type: 'timeUp' });
        this.finish('timeUp');
        return;
      }
    }

    const prevY = v.y;
    const ev = stepVehicle(
      v,
      input,
      { cruiseSpeed: this.params.cruiseSpeed, minSpeed: this.params.minSpeed, curvature: this.road.curvature(v.y) },
      dt,
    );
    this.distance = Math.max(this.distance, v.y);

    if (!this.attract) {
      if (ev.driftStarted) this.events.push({ type: 'driftStart' });
      if (ev.driftFlipped) this.events.push({ type: 'driftFlip' });
      if (ev.spunOut) {
        this.score.breakChain('spin');
        this.events.push({ type: 'spin' });
      }
      if (ev.wallContact && ev.wallImpact > 3) {
        this.events.push({ type: 'wall', impact: ev.wallImpact, side: Math.sign(v.x) });
        if (v.drifting || this.score.pendingDrift > 0) {
          cancelDrift(v);
          this.score.breakChain('wall');
        }
      }
      this.score.setDistance(this.distance);
      this.score.updateDrift(dt, v.drifting, v.driftTime, v.driftAngle, v.speed);
      this.spawn();
      this.collide(dt);
      this.trackCleanRun(v.y - prevY);
      this.drainScoreEvents();
    }
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.despawn();
  }

  private finish(reason: EndReason): void {
    this.finished = true;
    this.endReason = reason;
  }

  private drainScoreEvents(): void {
    const se = this.score.events;
    for (let i = 0; i < se.length; i++) this.events.push(se[i] as ScoreEvent);
    se.length = 0;
  }

  private spawn(): void {
    const frameY = this.vehicle.y - this.flowOffset;
    const rows = this.trafficGen.generateUntil(frameY + RUN.spawnAhead, this.params);
    for (const row of rows) {
      for (const s of row.vehicles) {
        this.traffic.push({
          ...s,
          x: laneCenter(s.lane),
          id: this.nextId++,
          hit: false,
          hitTime: 0,
          passed: false,
          minGap: Infinity,
        });
      }
      for (const o of row.orbs) this.orbs.push({ id: this.nextId++, x: o.x, frameY: o.frameY, collected: false });
    }
    const zones = this.zoneGen.generateUntil(this.vehicle.y + RUN.spawnAhead + 100, this.params);
    for (const z of zones) this.zones.push(z);
  }

  private collide(dt: number): void {
    const v = this.vehicle;
    const hit = playerHitbox(v);
    const vis = playerHitbox(v, 1);
    const flow = this.flowOffset;

    for (const t of this.traffic) {
      if (t.hit) continue;
      const ty = t.frameY + flow;
      if (Math.abs(ty - v.y) > 16) {
        if (!t.passed && v.y - PLAYER_SIZE.length / 2 > ty + t.length / 2) t.passed = true;
        continue;
      }
      const tx = t.x;
      const tBox: Box = {
        x: tx,
        y: ty,
        halfWidth: (t.width / 2) * HITBOX_SCALE.traffic,
        halfLength: (t.length / 2) * HITBOX_SCALE.traffic,
        angle: 0,
      };
      if (this.invulnerable <= 0 && isHit(hit, tBox)) {
        this.onHit(t);
        continue;
      }
      const tVis: Box = { x: tx, y: ty, halfWidth: t.width / 2, halfLength: t.length / 2, angle: 0 };
      if (longitudinalOverlap(vis, tVis)) t.minGap = Math.min(t.minGap, lateralGap(vis, tVis));
      if (!t.passed && v.y - PLAYER_SIZE.length / 2 > ty + t.length / 2) {
        t.passed = true;
        if (t.minGap >= 0 && t.minGap < RUN.nearMissGap && this.invulnerable <= 0) this.score.nearMiss();
      }
    }

    for (const z of this.zones) {
      if (v.y + PLAYER_SIZE.length / 2 < z.y0 || v.y - PLAYER_SIZE.length / 2 > z.y1) continue;
      const outer = z.side * v.x + bodyHalfWidth(v, HITBOX_SCALE.player);
      const overlap = outer - RUN.zoneInnerX;
      if (overlap <= 0.05) continue;
      if (!z.hit && this.invulnerable <= 0) {
        z.hit = true;
        this.onHit(null);
      }
      v.x -= z.side * Math.min(overlap, RUN.zoneSlideOutSpeed * dt);
      if (Math.sign(v.travel) === z.side) v.travel *= 0.5;
    }

    for (const o of this.orbs) {
      if (o.collected) continue;
      if (circleHit(v.x, v.y, o.x, o.frameY + flow, RUN.orbPickupRadius)) {
        o.collected = true;
        this.score.orb();
        this.events.push({ type: 'orbPickup', x: o.x, y: o.frameY + flow });
      }
    }
  }

  private onHit(t: TrafficVehicle | null): void {
    const v = this.vehicle;
    if (t) {
      t.hit = true;
      t.hitTime = this.time;
    }
    this.hits++;
    this.shields = Math.max(0, this.shields - 1);
    this.invulnerable = RUN.invulnerableTime;
    this.cleanDistance = 0;
    this.cleanMilestone = 0;
    v.speed = Math.max(this.params.minSpeed, v.speed * 0.6);
    cancelDrift(v);
    this.score.breakChain('hit');
    this.events.push({ type: 'hit', shields: this.shields, x: v.x, y: v.y });
    if (this.shields <= 0) {
      this.crashed = true;
      this.crashTimer = RUN.crashDuration;
      this.events.push({ type: 'crash', x: v.x, y: v.y });
    }
  }

  private trackCleanRun(dy: number): void {
    this.cleanDistance += Math.max(0, dy);
    const milestone = Math.floor(this.cleanDistance / RUN.cleanBonusDistance);
    while (this.cleanMilestone < milestone) {
      this.cleanMilestone++;
      this.score.cleanRun();
      if ((this.cleanMilestone * RUN.cleanBonusDistance) % RUN.shieldRestoreDistance === 0 && this.shields < RUN.shields) {
        this.shields++;
        this.events.push({ type: 'shieldRestored', shields: this.shields });
      }
    }
  }

  private despawn(): void {
    const cutoff = this.vehicle.y - RUN.despawnBehind;
    const flow = this.flowOffset;
    compact(this.traffic, (t) => t.frameY + flow + t.length / 2 > cutoff && !(t.hit && this.time - t.hitTime > 0.8));
    compact(this.orbs, (o) => !o.collected && o.frameY + flow > cutoff);
    compact(this.zones, (z) => z.y1 > cutoff);
  }

  /** Spends every remaining shield and starts the crash. */
  forceWreck(): void {
    if (this.finished || this.crashed || this.attract) return;
    this.invulnerable = 0;
    while (this.shields > 0 && !this.crashed) this.onHit(null);
  }

  /** Places an energy orb directly ahead of the car (used by the tutorial and test hooks). */
  spawnOrbAhead(distance: number, x = this.vehicle.x): void {
    this.orbs.push({ id: this.nextId++, x, frameY: this.vehicle.y + distance - this.flowOffset, collected: false });
  }

  /** Places a traffic car directly ahead at lateral position `x` (test hook support). */
  spawnTrafficAhead(distance: number, x = this.vehicle.x): void {
    const size = TRAFFIC_SIZE.car;
    this.traffic.push({
      id: this.nextId++,
      lane: -1,
      x,
      kind: 'car',
      frameY: this.vehicle.y + distance - this.flowOffset,
      width: size.width,
      length: size.length,
      variant: 0,
      hit: false,
      hitTime: 0,
      passed: false,
      minGap: Infinity,
    });
  }

  summary(reason: RunSummary['reason'] = this.endReason ?? 'quit'): RunSummary {
    return {
      mode: this.mode,
      score: this.score.score,
      distance: Math.floor(this.distance),
      orbs: this.score.orbs,
      nearMisses: this.score.nearMisses,
      bestDrift: this.score.bestDrift,
      perfectDrifts: this.score.perfectDrifts,
      maxMultiplier: this.score.maxMultiplier,
      hits: this.hits,
      duration: this.time,
      reason,
    };
  }
}

function compact<T>(arr: T[], keep: (item: T) => boolean): void {
  let w = 0;
  for (let r = 0; r < arr.length; r++) {
    const item = arr[r] as T;
    if (keep(item)) arr[w++] = item;
  }
  arr.length = w;
}
