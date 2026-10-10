import { Random } from '../game/Random';
import type { Camera } from './Camera';

interface Building {
  x: number;
  w: number;
  h: number;
  layer: 0 | 1;
  sign: boolean;
  accent: string;
  sprite: HTMLCanvasElement | null;
}

const ACCENTS = ['#19e1ff', '#ff3dcf', '#ffb347', '#9b7bff', '#7dffa8'] as const;

/**
 * Sky, moon, stars and a seeded skyline. Building window grids are painted once
 * onto small canvases and then blitted.
 */
export class Background {
  private readonly stars: { x: number; y: number; r: number; a: number }[];
  private readonly buildings: Building[];
  private sky: CanvasGradient | null = null;
  private glowL: CanvasGradient | null = null;
  private glowR: CanvasGradient | null = null;
  private skyKey = '';
  private spritesReady = false;

  constructor(seed: number) {
    const rng = new Random(seed);
    this.stars = Array.from({ length: 70 }, () => ({
      x: rng.next(),
      y: rng.next() * 0.7,
      r: rng.range(0.4, 1.5),
      a: rng.range(0.25, 0.9),
    }));
    this.buildings = [];
    for (const layer of [0, 1] as const) {
      const count = layer === 0 ? 18 : 14;
      const span = 1000;
      for (let i = 0; i < count; i++) {
        this.buildings.push({
          x: (i + rng.next()) * (span / count),
          w: rng.range(layer === 0 ? 36 : 48, layer === 0 ? 70 : 110),
          h: rng.range(layer === 0 ? 70 : 110, layer === 0 ? 150 : 240),
          layer,
          sign: rng.chance(0.55),
          accent: rng.pick(ACCENTS),
          sprite: null,
        });
      }
    }
  }

  draw(
    ctx: CanvasRenderingContext2D,
    cam: Camera,
    distance: number,
    reduced: boolean,
    quality: 'high' | 'low',
  ): void {
    this.ensureSky(ctx, cam);
    ctx.fillStyle = this.sky ?? '#070816';
    ctx.fillRect(0, 0, cam.width, cam.height);
    this.drawGlow(ctx, cam, reduced);
    this.drawMoon(ctx, cam);
    this.drawStars(ctx, cam, distance, reduced);
    if (!this.spritesReady) this.buildSprites();
    const layers = quality === 'low' ? ([1] as const) : ([0, 1] as const);
    for (const layer of layers) this.drawLayer(ctx, cam, distance, layer, reduced);
  }

  private ensureSky(ctx: CanvasRenderingContext2D, cam: Camera): void {
    const key = `${cam.width}x${cam.height}`;
    if (this.sky && this.skyKey === key) return;
    this.skyKey = key;
    const g = ctx.createLinearGradient(0, 0, 0, cam.horizonY + 40);
    g.addColorStop(0, '#070814');
    g.addColorStop(0.55, '#141433');
    g.addColorStop(1, '#2a1850');
    this.sky = g;
    const y = cam.horizonY;
    const r = Math.max(cam.width, cam.height) * 0.5;
    this.glowL = ctx.createRadialGradient(cam.width * 0.15, y, 10, cam.width * 0.15, y, r);
    this.glowL.addColorStop(0, 'rgba(255, 45, 190, 0.28)');
    this.glowL.addColorStop(1, 'rgba(255, 45, 190, 0)');
    this.glowR = ctx.createRadialGradient(cam.width * 0.85, y, 10, cam.width * 0.85, y, r);
    this.glowR.addColorStop(0, 'rgba(0, 229, 255, 0.22)');
    this.glowR.addColorStop(1, 'rgba(0, 229, 255, 0)');
  }

  private drawGlow(ctx: CanvasRenderingContext2D, cam: Camera, reduced: boolean): void {
    if (reduced || !this.glowL || !this.glowR) return;
    ctx.fillStyle = this.glowL;
    ctx.fillRect(0, 0, cam.width, cam.height);
    ctx.fillStyle = this.glowR;
    ctx.fillRect(0, 0, cam.width, cam.height);
  }

  private drawMoon(ctx: CanvasRenderingContext2D, cam: Camera): void {
    const x = cam.width * 0.8;
    const y = cam.horizonY * 0.42;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#f6f1e4';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 6, y - 2, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#141433';
    ctx.fill();
  }

  private drawStars(ctx: CanvasRenderingContext2D, cam: Camera, distance: number, reduced: boolean): void {
    const drift = reduced ? 0 : distance * 0.01;
    for (const s of this.stars) {
      const x = (((s.x * cam.width - drift) % cam.width) + cam.width) % cam.width;
      const y = s.y * cam.horizonY;
      ctx.globalAlpha = s.a;
      ctx.fillStyle = '#e9f4ff';
      ctx.fillRect(x, y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  private buildSprites(): void {
    this.spritesReady = true;
    for (const b of this.buildings) b.sprite = paintBuilding(b);
  }

  private drawLayer(
    ctx: CanvasRenderingContext2D,
    cam: Camera,
    distance: number,
    layer: 0 | 1,
    reduced: boolean,
  ): void {
    const span = 1000;
    const parallax = reduced ? 0 : layer === 0 ? 0.04 : 0.12;
    const scroll = distance * (reduced ? 0.05 : layer === 0 ? 0.12 : 0.28);
    const ground = cam.horizonY + (layer === 0 ? 2 : 10);
    for (const b of this.buildings) {
      if (b.layer !== layer) continue;
      const sx = (((b.x - cam.x * parallax - scroll) % span) + span) % span;
      const screenX = (sx / span) * cam.width * 1.5 - cam.width * 0.25;
      const bh = b.h * (layer === 0 ? 0.55 : 0.85);
      const bw = b.w * (layer === 0 ? 0.7 : 1);
      if (screenX > cam.width + 20 || screenX + bw < -20) continue;
      if (b.sprite) ctx.drawImage(b.sprite, screenX, ground - bh, bw, bh);
      else {
        ctx.fillStyle = '#141422';
        ctx.fillRect(screenX, ground - bh, bw, bh);
      }
    }
  }
}

function paintBuilding(b: Building): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = Math.max(8, Math.ceil(b.w));
  c.height = Math.max(8, Math.ceil(b.h));
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = b.layer === 0 ? '#161628' : '#1c1c34';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(120, 200, 255, 0.25)';
  g.strokeRect(0.5, 0.5, c.width - 1, c.height - 1);
  const rng = new Random(Math.floor(b.x * 13 + b.h * 7));
  const cols = Math.max(2, Math.floor(c.width / 9));
  const rows = Math.max(3, Math.floor(c.height / 12));
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (rng.chance(0.35)) continue;
      g.fillStyle = rng.chance(0.55) ? b.accent : 'rgba(180, 210, 255, 0.35)';
      g.globalAlpha = rng.range(0.35, 0.95);
      g.fillRect(3 + col * 9, 4 + row * 12, 4, 6);
    }
  }
  g.globalAlpha = 1;
  if (b.sign) {
    const sw = Math.max(10, c.width * 0.55);
    const sh = 10;
    g.fillStyle = '#0a0a12';
    g.fillRect(4, 8, sw, sh);
    g.strokeStyle = b.accent;
    g.lineWidth = 1.5;
    g.strokeRect(4.5, 8.5, sw - 1, sh - 1);
    g.beginPath();
    g.moveTo(8, 13);
    g.lineTo(8 + sw * 0.2, 10);
    g.lineTo(8 + sw * 0.35, 15);
    g.lineTo(8 + sw * 0.55, 11);
    g.stroke();
  }
  return c;
}
