import type { Road } from '../game/Road';
import type { VehicleStyle } from '../game/Progression';
import type { TrafficVehicle } from '../game/GameEngine';
import type { Camera, Projected } from './Camera';
import { roadToWorld } from './world';

interface Pt {
  x: number;
  y: number;
}

const scratch: Projected = { x: 0, y: 0, s: 1 };
const poly: Projected[] = Array.from({ length: 12 }, () => ({ x: 0, y: 0, s: 1 }));

const PHANTOM: Pt[] = [
  { x: -0.92, y: -2.05 },
  { x: -0.55, y: -2.2 },
  { x: 0.55, y: -2.2 },
  { x: 0.92, y: -2.05 },
  { x: 0.78, y: 1.15 },
  { x: 0.28, y: 2.15 },
  { x: -0.28, y: 2.15 },
  { x: -0.78, y: 1.15 },
];
const VIPER: Pt[] = [
  { x: -1.05, y: -2.05 },
  { x: 1.05, y: -2.05 },
  { x: 1.02, y: 0.15 },
  { x: 0.62, y: 1.85 },
  { x: 0.2, y: 2.15 },
  { x: -0.2, y: 2.15 },
  { x: -0.62, y: 1.85 },
  { x: -1.02, y: 0.15 },
];
const SPECTER: Pt[] = [
  { x: -0.88, y: -1.85 },
  { x: 0.88, y: -1.85 },
  { x: 0.42, y: 0.55 },
  { x: 0.16, y: 1.35 },
  { x: 0.07, y: 2.3 },
  { x: -0.07, y: 2.3 },
  { x: -0.16, y: 1.35 },
  { x: -0.42, y: 0.55 },
];

const TRAFFIC_COLORS = ['#7ef6ff', '#ff5ad2', '#ffb347', '#d7d4ff'] as const;

function bodyOf(id: string): Pt[] {
  if (id === 'viper') return VIPER;
  if (id === 'specter') return SPECTER;
  return PHANTOM;
}

function projectLocal(cam: Camera, road: Road, cx: number, cy: number, heading: number, lx: number, ly: number, out: Projected): Projected {
  const s = Math.sin(heading);
  const c = Math.cos(heading);
  const lateral = cx + c * lx + s * ly;
  const dist = cy - s * lx + c * ly;
  const w = roadToWorld(road, lateral, dist);
  return cam.project(w.x, w.y, out);
}

function trace(ctx: CanvasRenderingContext2D, pts: readonly Pt[], cam: Camera, road: Road, cx: number, cy: number, heading: number): number {
  let scale = 1;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i] as Pt;
    const proj = projectLocal(cam, road, cx, cy, heading, p.x, p.y, poly[i] as Projected);
    if (i === 0) scale = proj.s;
  }
  const first = poly[0] as Projected;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < pts.length; i++) {
    const p = poly[i] as Projected;
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  return scale;
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  road: Road,
  style: VehicleStyle,
  x: number,
  y: number,
  heading: number,
  quality: 'high' | 'low',
): void {
  const body = bodyOf(style.id);
  if (quality === 'high') {
    projectLocal(cam, road, x, y, heading, 0, 0, scratch);
    ctx.save();
    ctx.shadowColor = style.glow;
    ctx.shadowBlur = 18;
    ctx.fillStyle = style.glow;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(scratch.x, scratch.y + 8 * scratch.s, 22 * scratch.s, 10 * scratch.s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = '#12141f';
  const scale = trace(ctx, body, cam, road, x, y, heading);
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, 3 * scale);
  ctx.strokeStyle = style.primary;
  ctx.stroke();

  // Cabin.
  const cabin: Pt[] =
    style.id === 'specter'
      ? [
          { x: -0.22, y: -0.15 },
          { x: 0.22, y: -0.15 },
          { x: 0.1, y: 0.85 },
          { x: -0.1, y: 0.85 },
        ]
      : [
          { x: -0.42, y: -0.35 },
          { x: 0.42, y: -0.35 },
          { x: 0.28, y: 0.85 },
          { x: -0.28, y: 0.85 },
        ];
  ctx.fillStyle = 'rgba(190, 245, 255, 0.55)';
  trace(ctx, cabin, cam, road, x, y, heading);
  ctx.fill();

  drawStripe(ctx, cam, road, style, x, y, heading);
  drawWheels(ctx, cam, road, style, x, y, heading, style.id === 'viper' ? 0.78 : 0.68);
  drawLights(ctx, cam, road, x, y, heading, style.primary, style.secondary);
}

function drawStripe(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  road: Road,
  style: VehicleStyle,
  x: number,
  y: number,
  heading: number,
): void {
  ctx.strokeStyle = style.secondary;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (style.id === 'phantom') {
    const a = projectLocal(cam, road, x, y, heading, -0.18, -1.8, scratch);
    ctx.moveTo(a.x, a.y);
    const b = projectLocal(cam, road, x, y, heading, -0.18, 1.7, scratch);
    ctx.lineTo(b.x, b.y);
    const c = projectLocal(cam, road, x, y, heading, 0.18, -1.8, scratch);
    ctx.moveTo(c.x, c.y);
    const d = projectLocal(cam, road, x, y, heading, 0.18, 1.7, scratch);
    ctx.lineTo(d.x, d.y);
  } else if (style.id === 'viper') {
    const a = projectLocal(cam, road, x, y, heading, 0, -1.9, scratch);
    ctx.moveTo(a.x, a.y);
    const b = projectLocal(cam, road, x, y, heading, 0, 1.9, scratch);
    ctx.lineTo(b.x, b.y);
  } else {
    const a = projectLocal(cam, road, x, y, heading, -0.28, -1.4, scratch);
    ctx.moveTo(a.x, a.y);
    const b = projectLocal(cam, road, x, y, heading, -0.08, 1.5, scratch);
    ctx.lineTo(b.x, b.y);
    const c = projectLocal(cam, road, x, y, heading, 0.28, -1.4, scratch);
    ctx.moveTo(c.x, c.y);
    const d = projectLocal(cam, road, x, y, heading, 0.08, 1.5, scratch);
    ctx.lineTo(d.x, d.y);
  }
  ctx.stroke();
}

function drawWheels(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  road: Road,
  style: VehicleStyle,
  x: number,
  y: number,
  heading: number,
  half: number,
): void {
  ctx.fillStyle = '#0c0d12';
  ctx.strokeStyle = style.wheel;
  ctx.lineWidth = 1.5;
  for (const wy of [-1.35, 1.15]) {
    for (const wx of [-half, half]) {
      const rect: Pt[] = [
        { x: wx - 0.14, y: wy - 0.28 },
        { x: wx + 0.14, y: wy - 0.28 },
        { x: wx + 0.14, y: wy + 0.28 },
        { x: wx - 0.14, y: wy + 0.28 },
      ];
      trace(ctx, rect, cam, road, x, y, heading);
      ctx.fill();
      ctx.stroke();
    }
  }
}

function drawLights(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  road: Road,
  x: number,
  y: number,
  heading: number,
  front: string,
  rear: string,
): void {
  for (const side of [-0.42, 0.42]) {
    projectLocal(cam, road, x, y, heading, side, 1.9, scratch);
    ctx.fillStyle = front;
    ctx.beginPath();
    ctx.arc(scratch.x, scratch.y, Math.max(1.2, 3.2 * scratch.s), 0, Math.PI * 2);
    ctx.fill();
    projectLocal(cam, road, x, y, heading, side * 0.8, -1.95, scratch);
    ctx.fillStyle = rear;
    ctx.fillRect(scratch.x - 2, scratch.y - 1.5, Math.max(2, 4 * scratch.s), Math.max(2, 3 * scratch.s));
  }
}

export function drawTraffic(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  road: Road,
  car: TrafficVehicle,
  worldY: number,
): void {
  const color = TRAFFIC_COLORS[car.variant % TRAFFIC_COLORS.length] ?? '#7ef6ff';
  const hw = car.width / 2;
  const hl = car.length / 2;
  const body: Pt[] = [
    { x: -hw, y: -hl },
    { x: hw, y: -hl },
    { x: hw * 0.92, y: hl * 0.55 },
    { x: hw * 0.55, y: hl },
    { x: -hw * 0.55, y: hl },
    { x: -hw * 0.92, y: hl * 0.55 },
  ];
  ctx.fillStyle = car.kind === 'truck' ? '#242838' : '#1a1d2c';
  const scale = trace(ctx, body, cam, road, car.x, worldY, 0);
  if (scale < 0.04) return;
  ctx.fill();
  ctx.lineWidth = Math.max(1, 2.2 * scale);
  ctx.strokeStyle = color;
  ctx.stroke();

  if (car.kind === 'truck') {
    const cab: Pt[] = [
      { x: -hw * 0.85, y: hl * 0.35 },
      { x: hw * 0.85, y: hl * 0.35 },
      { x: hw * 0.7, y: hl * 0.95 },
      { x: -hw * 0.7, y: hl * 0.95 },
    ];
    ctx.fillStyle = '#2c3148';
    trace(ctx, cab, cam, road, car.x, worldY, 0);
    ctx.fill();
    // Rear chevron: shape plus contrast, not colour alone.
    ctx.strokeStyle = '#f0c14a';
    ctx.lineWidth = Math.max(1, 2 * scale);
    const p1 = projectLocal(cam, road, car.x, worldY, 0, -hw * 0.6, -hl * 0.75, scratch);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    const p2 = projectLocal(cam, road, car.x, worldY, 0, 0, -hl * 0.45, scratch);
    ctx.lineTo(p2.x, p2.y);
    const p3 = projectLocal(cam, road, car.x, worldY, 0, hw * 0.6, -hl * 0.75, scratch);
    ctx.lineTo(p3.x, p3.y);
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    const stripe: Pt[] = [
      { x: -hw * 0.15, y: -hl * 0.8 },
      { x: hw * 0.15, y: -hl * 0.8 },
      { x: hw * 0.15, y: hl * 0.7 },
      { x: -hw * 0.15, y: hl * 0.7 },
    ];
    trace(ctx, stripe, cam, road, car.x, worldY, 0);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  for (const side of [-hw * 0.55, hw * 0.55]) {
    projectLocal(cam, road, car.x, worldY, 0, side, hl * 0.82, scratch);
    ctx.fillStyle = '#f4f7ff';
    ctx.fillRect(scratch.x - 2, scratch.y - 2, Math.max(2, 4 * scale), Math.max(2, 3 * scale));
    projectLocal(cam, road, car.x, worldY, 0, side, -hl * 0.82, scratch);
    ctx.fillStyle = '#ff3355';
    ctx.fillRect(scratch.x - 2, scratch.y - 1, Math.max(2, 4 * scale), Math.max(2, 3 * scale));
  }
}

export function drawOrb(ctx: CanvasRenderingContext2D, cam: Camera, road: Road, x: number, y: number, time: number): void {
  const w = roadToWorld(road, x, y);
  cam.project(w.x, w.y, scratch);
  if (scratch.s < 0.05) return;
  const pulse = 0.85 + Math.sin(time * 5 + x) * 0.15;
  const r = Math.max(3, 7 * scratch.s * pulse);
  ctx.save();
  ctx.translate(scratch.x, scratch.y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffb347';
  ctx.strokeStyle = '#fff4d2';
  ctx.lineWidth = 1.5;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.strokeRect(-r, -r, r * 2, r * 2);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(scratch.x, scratch.y, r * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = '#fff8ea';
  ctx.fill();
}
