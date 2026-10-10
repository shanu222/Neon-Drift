import { LANE_HALF, ROAD, WALL_X } from '../game/config';
import type { Road } from '../game/Road';
import type { BarrierZone } from '../game/Traffic';
import type { Camera, Projected } from './Camera';
import { roadToWorld } from './world';

export interface SkidMark {
  x: number;
  y: number;
  heading: number;
  life: number;
  color: string;
}

const STEPS_HIGH = 34;
const STEPS_LOW = 20;
const scratch: Projected = { x: 0, y: 0, s: 1 };

function project(cam: Camera, road: Road, lateral: number, dist: number, out: Projected): Projected {
  const w = roadToWorld(road, lateral, dist);
  return cam.project(w.x, w.y, out);
}

export class RoadRenderer {
  private readonly nearL: Projected[] = Array.from({ length: STEPS_HIGH + 1 }, () => ({ x: 0, y: 0, s: 1 }));
  private readonly nearR: Projected[] = Array.from({ length: STEPS_HIGH + 1 }, () => ({ x: 0, y: 0, s: 1 }));
  private readonly farL: Projected[] = Array.from({ length: STEPS_HIGH + 1 }, () => ({ x: 0, y: 0, s: 1 }));
  private readonly farR: Projected[] = Array.from({ length: STEPS_HIGH + 1 }, () => ({ x: 0, y: 0, s: 1 }));
  private readonly laneL: Projected[] = Array.from({ length: STEPS_HIGH + 1 }, () => ({ x: 0, y: 0, s: 1 }));
  private readonly laneR: Projected[] = Array.from({ length: STEPS_HIGH + 1 }, () => ({ x: 0, y: 0, s: 1 }));
  private readonly q: Projected[] = Array.from({ length: 4 }, () => ({ x: 0, y: 0, s: 1 }));

  draw(
    ctx: CanvasRenderingContext2D,
    cam: Camera,
    road: Road,
    originY: number,
    zones: readonly BarrierZone[],
    skids: readonly SkidMark[],
    quality: 'high' | 'low',
  ): void {
    const steps = quality === 'low' ? STEPS_LOW : STEPS_HIGH;
    const stepM = quality === 'low' ? 9 : 6;
    const start = originY - 10;

    for (let i = 0; i <= steps; i++) {
      const y = start + i * stepM;
      project(cam, road, -WALL_X, y, this.farL[i] as Projected);
      project(cam, road, WALL_X, y, this.farR[i] as Projected);
      project(cam, road, -LANE_HALF, y, this.nearL[i] as Projected);
      project(cam, road, LANE_HALF, y, this.nearR[i] as Projected);
      project(cam, road, -ROAD.laneWidth / 2, y, this.laneL[i] as Projected);
      project(cam, road, ROAD.laneWidth / 2, y, this.laneR[i] as Projected);
    }

    for (let i = steps - 1; i >= 0; i--) {
      const y = start + i * stepM;
      const t = i / steps;
      const band = Math.floor(y / 12) % 2 === 0;
      const shade = Math.round(26 - t * 14) + (band ? 2 : 0);
      quad(
        ctx,
        this.farL[i + 1] as Projected,
        this.farR[i + 1] as Projected,
        this.farR[i] as Projected,
        this.farL[i] as Projected,
        `rgb(${shade - 4},${shade},${shade + 8})`,
      );
      quad(
        ctx,
        this.nearL[i + 1] as Projected,
        this.nearR[i + 1] as Projected,
        this.nearR[i] as Projected,
        this.nearL[i] as Projected,
        `rgb(${shade + 4},${shade + 6},${shade + 16})`,
      );
      this.drawZones(ctx, cam, road, y, y + stepM, zones);
      if (band) {
        line(ctx, this.laneL[i] as Projected, this.laneL[i + 1] as Projected, 'rgba(210, 250, 255, 0.8)', 2);
        line(ctx, this.laneR[i] as Projected, this.laneR[i + 1] as Projected, 'rgba(210, 250, 255, 0.8)', 2);
      }
      line(ctx, this.nearL[i] as Projected, this.nearL[i + 1] as Projected, 'rgba(0, 229, 255, 0.9)', 2.5);
      line(ctx, this.nearR[i] as Projected, this.nearR[i + 1] as Projected, 'rgba(255, 45, 214, 0.9)', 2.5);
      if (isArch(y)) this.drawArch(ctx, cam, road, y + stepM * 0.5);
    }

    ctx.lineCap = 'round';
    for (const sk of skids) {
      if (sk.y < start || sk.y > start + steps * stepM) continue;
      const dx = Math.cos(sk.heading) * 0.7;
      const dy = -Math.sin(sk.heading) * 0.7;
      project(cam, road, sk.x - dx, sk.y - dy, scratch);
      const a = scratch.x;
      const b = scratch.y;
      const s = scratch.s;
      project(cam, road, sk.x + dx, sk.y + dy, scratch);
      if (s < 0.05) continue;
      ctx.globalAlpha = Math.max(0, sk.life);
      ctx.strokeStyle = sk.color;
      ctx.lineWidth = Math.max(1, 3.2 * s);
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.lineTo(scratch.x, scratch.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Posts along the shoulder, every few metres, culled by the segment range.
    if (quality === 'high') this.drawPosts(ctx, cam, road, start, steps * stepM);
  }

  private drawZones(
    ctx: CanvasRenderingContext2D,
    cam: Camera,
    road: Road,
    y0: number,
    y1: number,
    zones: readonly BarrierZone[],
  ): void {
    for (const z of zones) {
      if (z.y1 < y0 || z.y0 > y1) continue;
      const a0 = Math.max(y0, z.y0);
      const a1 = Math.min(y1, z.y1);
      const inner = z.side * (LANE_HALF + 0.7);
      const outer = z.side * (WALL_X - 0.15);
      const stripe = Math.floor(a0 / 4) % 2 === 0;
      const p0 = project(cam, road, inner, a0, this.q[0] as Projected);
      const p1 = project(cam, road, outer, a0, this.q[1] as Projected);
      const p2 = project(cam, road, outer, a1, this.q[2] as Projected);
      const p3 = project(cam, road, inner, a1, this.q[3] as Projected);
      quad(ctx, p3, p2, p1, p0, stripe ? '#f0c14a' : '#1a1a22');
      // Chevron so the barrier is recognizable without its colour.
      ctx.strokeStyle = stripe ? '#1a1a22' : '#f0c14a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
      ctx.lineTo((p3.x + p0.x) / 2, (p3.y + p0.y) / 2);
      ctx.lineTo((p3.x + p2.x) / 2, (p3.y + p2.y) / 2);
      ctx.stroke();
    }
  }

  private drawPosts(ctx: CanvasRenderingContext2D, cam: Camera, road: Road, start: number, length: number): void {
    const first = Math.ceil(start / 24) * 24;
    for (let y = first; y < start + length; y += 24) {
      for (const side of [-1, 1]) {
        project(cam, road, side * (WALL_X - 0.2), y, scratch);
        if (scratch.s < 0.08) continue;
        const h = 18 * scratch.s;
        ctx.fillStyle = side < 0 ? '#19e1ff' : '#ff3dcf';
        ctx.globalAlpha = 0.85;
        ctx.fillRect(scratch.x - 1.5, scratch.y - h, 3, h);
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawArch(ctx: CanvasRenderingContext2D, cam: Camera, road: Road, y: number): void {
    const left = project(cam, road, -WALL_X, y, this.q[0] as Projected);
    const right = project(cam, road, WALL_X, y, this.q[1] as Projected);
    const lift = 70 * left.s;
    ctx.strokeStyle = 'rgba(160, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(2, 6 * left.s);
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(left.x, left.y - lift);
    ctx.lineTo(right.x, right.y - lift);
    ctx.lineTo(right.x, right.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 61, 207, 0.75)';
    ctx.lineWidth = Math.max(1, 2 * left.s);
    ctx.beginPath();
    ctx.moveTo(left.x, left.y - lift * 0.55);
    ctx.lineTo(right.x, right.y - lift * 0.55);
    ctx.stroke();
  }
}

function isArch(y: number): boolean {
  if (y < 80) return false;
  const m = ((y % 850) + 850) % 850;
  return m < 6;
}

function quad(ctx: CanvasRenderingContext2D, a: Projected, b: Projected, c: Projected, d: Projected, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fill();
}

function line(ctx: CanvasRenderingContext2D, a: Projected, b: Projected, color: string, width: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, width * a.s);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}
