export interface Floater {
  text: string;
  kind: string;
  age: number;
  ttl: number;
}

const MAX_FLOATERS = 4;

/** Screen-space feedback: combo callouts, hit flash, and camera shake. */
export class Effects {
  shake = 0;
  flash = 0;
  private time = 0;
  private readonly floaters: Floater[] = [];

  clear(): void {
    this.shake = 0;
    this.flash = 0;
    this.floaters.length = 0;
  }

  push(text: string, kind: string): void {
    if (this.floaters.length >= MAX_FLOATERS) this.floaters.shift();
    this.floaters.push({ text, kind, age: 0, ttl: kind === 'perfect' ? 1.3 : 0.95 });
  }

  bump(kind: 'hit' | 'crash' | 'wall', reduced: boolean): void {
    if (reduced) return;
    if (kind === 'crash') {
      this.shake = Math.min(14, this.shake + 10);
      this.flash = 0.35;
    } else if (kind === 'hit') {
      this.shake = Math.min(10, this.shake + 5);
      this.flash = 0.22;
    } else {
      this.shake = Math.min(6, this.shake + 2);
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 16);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    let w = 0;
    for (const f of this.floaters) {
      f.age += dt;
      if (f.age < f.ttl) this.floaters[w++] = f;
    }
    this.floaters.length = w;
  }

  offset(reduced: boolean): { x: number; y: number } {
    if (reduced || this.shake <= 0) return { x: 0, y: 0 };
    return {
      x: Math.sin(this.time * 46) * this.shake,
      y: Math.cos(this.time * 33) * this.shake * 0.55,
    };
  }

  draw(ctx: CanvasRenderingContext2D, width: number, height: number, reduced: boolean): void {
    if (this.flash > 0 && !reduced) {
      const g = ctx.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, `rgba(255, 40, 90, ${this.flash * 0.45})`);
      g.addColorStop(0.25, 'rgba(0,0,0,0)');
      g.addColorStop(0.75, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(255, 40, 90, ${this.flash * 0.45})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }
    if (this.floaters.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontPx = Math.max(16, Math.min(32, width * 0.035));
    ctx.font = `700 ${fontPx}px "Segoe UI", system-ui, sans-serif`;
    const baseY = height * 0.2;
    for (let i = 0; i < this.floaters.length; i++) {
      const f = this.floaters[i] as Floater;
      const fade = 1 - f.age / f.ttl;
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4, 6, 16, 0.85)';
      ctx.fillStyle = fillFor(f.kind);
      const y = baseY + i * (fontPx + 8);
      ctx.strokeText(f.text, width / 2, y);
      ctx.fillText(f.text, width / 2, y);
    }
    ctx.restore();
  }
}

function fillFor(kind: string): string {
  switch (kind) {
    case 'perfect':
      return '#ff4de0';
    case 'nice':
    case 'drift':
      return '#7ef6ff';
    case 'near':
      return '#ffc14d';
    case 'lost':
      return '#ff8aa0';
    case 'shield':
      return '#b9ffb0';
    default:
      return '#f4f7ff';
  }
}
