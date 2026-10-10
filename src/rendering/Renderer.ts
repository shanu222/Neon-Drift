import { heading } from '../game/Physics';
import type { VehicleStyle } from '../game/Progression';
import type { GameSession } from '../game/GameEngine';
import { Background } from './Background';
import { Camera } from './Camera';
import { Effects } from './Effects';
import { ParticlePool } from './Particles';
import { RoadRenderer, type SkidMark } from './RoadRenderer';
import { drawOrb, drawPlayer, drawTraffic } from './VehicleRenderer';
import { roadToWorld } from './world';

export interface RenderView {
  reducedMotion: boolean;
  quality: 'high' | 'low';
  rain: boolean;
  vehicle: VehicleStyle;
  touchLayout: boolean;
  /** When true, cosmetic effects do not advance (pause, results). */
  frozen: boolean;
}

interface RainDrop {
  x: number;
  y: number;
  v: number;
  len: number;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function orderFarToNear(ys: number[], is: number[], n: number): void {
  for (let i = 1; i < n; i++) {
    const y = ys[i] as number;
    const id = is[i] as number;
    let j = i - 1;
    while (j >= 0 && (ys[j] as number) < y) {
      ys[j + 1] = ys[j] as number;
      is[j + 1] = is[j] as number;
      j--;
    }
    ys[j + 1] = y;
    is[j + 1] = id;
  }
}

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  readonly camera = new Camera();
  readonly effects = new Effects();
  private readonly background: Background;
  private readonly road = new RoadRenderer();
  private readonly particles = new ParticlePool(180);
  private readonly skids: SkidMark[] = [];
  private rain: RainDrop[] = [];
  private followReady = false;
  private lastSkidY = -1000;
  private sparkAcc = 0;
  private cssW = 1;
  private cssH = 1;

  constructor(canvas: HTMLCanvasElement, seed: number) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.background = new Background(seed);
  }

  get contextReady(): boolean {
    return this.ctx !== null;
  }

  resetFollow(): void {
    this.followReady = false;
    this.skids.length = 0;
    this.lastSkidY = -1000;
    this.particles.clear();
    this.effects.clear();
  }

  resize(cssWidth: number, cssHeight: number, quality: 'high' | 'low', touchLayout: boolean): void {
    this.cssW = Math.max(1, cssWidth);
    this.cssH = Math.max(1, cssHeight);
    const cap = quality === 'low' ? 1.15 : 1.75;
    let dpr = Math.min(cap, typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1);
    const maxPixels = quality === 'low' ? 900_000 : 2_200_000;
    while (this.cssW * dpr * this.cssH * dpr > maxPixels && dpr > 0.6) dpr *= 0.85;
    this.canvas.width = Math.max(1, Math.round(this.cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(this.cssH * dpr));
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.resize(this.cssW, this.cssH, touchLayout);
    this.seedRain(quality);
  }

  render(session: GameSession, alpha: number, frameDelta: number, view: RenderView): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = Math.min(1, Math.max(0, alpha));
    const v = session.vehicle;
    const poseX = lerp(session.prevX, v.x, t);
    const poseY = lerp(session.prevY, v.y, t);
    const poseH = lerp(session.prevHeading, heading(v), t);
    const flow = lerp(session.prevFlow, session.flowOffset, t);

    const anchor = roadToWorld(session.road, poseX * 0.45, poseY);
    if (!this.followReady) {
      this.camera.x = anchor.x;
      this.followReady = true;
    } else {
      const followDt = view.frozen ? 0 : frameDelta;
    const k = view.reducedMotion || followDt === 0 ? 1 : 1 - Math.exp(-8 * Math.max(0.001, followDt));
      this.camera.x += (anchor.x - this.camera.x) * k;
    }
    this.camera.y = poseY;
    const shake = this.effects.offset(view.reducedMotion);
    this.camera.shakeX = shake.x;
    this.camera.shakeY = shake.y;

    this.background.draw(ctx, this.camera, poseY, view.reducedMotion, view.quality);
    this.road.draw(ctx, this.camera, session.road, poseY, session.zones, this.skids, view.quality);

    const minY = poseY + this.camera.nearDz;
    const maxY = poseY + this.camera.farDz;
    this.drawOrbs(ctx, session, flow, minY, maxY);
    this.drawTraffic(ctx, session, flow, poseX, poseY, poseH, minY, maxY, view);

    this.updateFx(session, poseX, poseY, poseH, view.frozen ? 0 : frameDelta, view);
    this.particles.draw(ctx, this.camera, session.road, minY, maxY);
    if (view.rain && !view.reducedMotion && view.quality === 'high') this.drawRain(ctx, frameDelta);
    this.drawVignette(ctx);
    this.effects.draw(ctx, this.cssW, this.cssH, view.reducedMotion);
  }

  private drawOrbs(ctx: CanvasRenderingContext2D, session: GameSession, flow: number, minY: number, maxY: number): void {
    const time = session.time;
    for (const o of session.orbs) {
      if (o.collected) continue;
      const y = o.frameY + flow;
      if (y < minY || y > maxY) continue;
      drawOrb(ctx, this.camera, session.road, o.x, y, time);
    }
  }

  private readonly aheadY: number[] = [];
  private readonly aheadI: number[] = [];
  private readonly behindY: number[] = [];
  private readonly behindI: number[] = [];

  private drawTraffic(
    ctx: CanvasRenderingContext2D,
    session: GameSession,
    flow: number,
    poseX: number,
    poseY: number,
    poseH: number,
    minY: number,
    maxY: number,
    view: RenderView,
  ): void {
    let na = 0;
    let nb = 0;
    const list = session.traffic;
    for (let i = 0; i < list.length; i++) {
      const car = list[i];
      if (!car || car.hit) continue;
      const y = car.frameY + flow;
      if (y < minY - 8 || y > maxY) continue;
      if (y >= poseY) {
        this.aheadY[na] = y;
        this.aheadI[na] = i;
        na++;
      } else {
        this.behindY[nb] = y;
        this.behindI[nb] = i;
        nb++;
      }
    }
    orderFarToNear(this.aheadY, this.aheadI, na);
    orderFarToNear(this.behindY, this.behindI, nb);
    for (let i = 0; i < na; i++) {
      const car = list[this.aheadI[i] as number];
      if (car) drawTraffic(ctx, this.camera, session.road, car, this.aheadY[i] as number);
    }
    drawPlayer(ctx, this.camera, session.road, view.vehicle, poseX, poseY, poseH, view.quality);
    for (let i = 0; i < nb; i++) {
      const car = list[this.behindI[i] as number];
      if (car) drawTraffic(ctx, this.camera, session.road, car, this.behindY[i] as number);
    }
  }

  private updateFx(session: GameSession, x: number, y: number, hdg: number, dt: number, view: RenderView): void {
    const v = session.vehicle;
    const cap = view.quality === 'low' || view.reducedMotion ? 48 : 180;
    if (v.drifting && Math.abs(v.driftAngle) > 0.12 && !view.reducedMotion) {
      if (y - this.lastSkidY > 1.5) {
        this.lastSkidY = y;
        this.skids.push({ x, y, heading: hdg, life: 1, color: view.vehicle.trail });
        if (this.skids.length > 140) this.skids.splice(0, this.skids.length - 140);
      }
      if (this.particles.count < cap && Math.random() < 0.55) {
        this.particles.spawn(x, y - 1.2, (Math.random() - 0.5) * 1.5, -4, 0.45, 0.28, 'rgba(210, 250, 255, 0.8)');
      }
      this.sparkAcc += dt;
      if (Math.abs(v.driftAngle) > 0.35 && this.sparkAcc > 0.04 && this.particles.count < cap) {
        this.sparkAcc = 0;
        const color = Math.random() < 0.5 ? '#7ef6ff' : '#ff5ad2';
        this.particles.spawn(x + Math.sign(v.driftAngle) * 0.8, y - 1.4, Math.sign(v.driftAngle) * 3, -2, 0.25, 0.12, color);
      }
    }
    let w = 0;
    for (const sk of this.skids) {
      sk.life -= dt * 0.35;
      if (sk.life > 0 && y - sk.y < 80) this.skids[w++] = sk;
    }
    this.skids.length = w;
    this.particles.update(dt);
    this.effects.update(dt);
  }

  private seedRain(quality: 'high' | 'low'): void {
    const n = quality === 'low' ? 0 : Math.min(80, Math.round(this.cssW / 16));
    this.rain = Array.from({ length: n }, () => ({
      x: Math.random() * this.cssW,
      y: Math.random() * this.cssH,
      v: 500 + Math.random() * 400,
      len: 10 + Math.random() * 12,
    }));
  }

  private drawRain(ctx: CanvasRenderingContext2D, dt: number): void {
    ctx.strokeStyle = 'rgba(180, 220, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const d of this.rain) {
      d.y += d.v * dt;
      if (d.y > this.cssH) {
        d.y = -20;
        d.x = Math.random() * this.cssW;
      }
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 2, d.y + d.len);
    }
    ctx.stroke();
  }

  private drawVignette(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(0, 0, this.cssW, 18);
  }
}
