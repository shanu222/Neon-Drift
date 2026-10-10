import type { Road } from '../game/Road';
import type { Camera } from './Camera';
import { roadToWorld } from './world';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

/** Fixed pool. `spawn` overwrites the oldest particle once the pool is full. */
export class ParticlePool {
  private readonly items: Particle[];
  private cursor = 0;
  count = 0;

  constructor(capacity: number) {
    this.items = Array.from({ length: capacity }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      max: 1,
      size: 1,
      color: '#fff',
    }));
  }

  get capacity(): number {
    return this.items.length;
  }

  clear(): void {
    this.count = 0;
    this.cursor = 0;
    for (const p of this.items) p.life = 0;
  }

  spawn(x: number, y: number, vx: number, vy: number, life: number, size: number, color: string): void {
    const p = this.items[this.cursor] as Particle;
    this.cursor = (this.cursor + 1) % this.items.length;
    if (this.count < this.items.length) this.count++;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.max = life;
    p.size = size;
    p.color = color;
  }

  update(dt: number): void {
    let alive = 0;
    for (const p of this.items) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      alive++;
    }
    this.count = alive;
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera, road: Road, minY: number, maxY: number): void {
    const scratch = { x: 0, y: 0, s: 1 };
    for (const p of this.items) {
      if (p.life <= 0 || p.y < minY || p.y > maxY) continue;
      const w = roadToWorld(road, p.x, p.y);
      cam.project(w.x, w.y, scratch);
      if (scratch.s < 0.05) continue;
      const alpha = Math.max(0, p.life / p.max);
      ctx.globalAlpha = alpha * alpha;
      ctx.fillStyle = p.color;
      const r = p.size * cam.pxPerM * scratch.s;
      ctx.beginPath();
      ctx.arc(scratch.x, scratch.y, Math.max(0.6, r), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
