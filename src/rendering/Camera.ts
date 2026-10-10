import { WALL_X } from '../game/config';

export interface Projected {
  x: number;
  y: number;
  /** Perspective scale relative to the player plane (1 at the player). */
  s: number;
}

/**
 * Elevated chase-camera projection. A ground point `dz` metres ahead of the reference plane
 * maps to screen y = baseY - pxPerM * fore * dz * s, where s = D / (D + dz). The far
 * distance converges to `horizonY`, so every viewport gets a real look-ahead regardless of
 * aspect ratio (portrait screens get a flatter, longer view).
 */
export class Camera {
  width = 1;
  height = 1;
  pxPerM = 30;
  baseY = 0;
  horizonY = 0;
  depth = 15;
  readonly fore = 0.82;
  /** World x/y the camera centres on. */
  x = 0;
  y = 0;
  shakeX = 0;
  shakeY = 0;

  resize(width: number, height: number, touchLayout: boolean): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const portrait = this.height > this.width;
    const targetRoadPx = Math.min(this.width * (portrait ? 0.92 : 0.78), this.height * 0.92, 980);
    this.pxPerM = targetRoadPx / (WALL_X * 2);
    this.baseY = this.height * (touchLayout ? (portrait ? 0.6 : 0.7) : portrait ? 0.72 : 0.8);
    this.horizonY = this.height * (portrait ? 0.16 : 0.14);
    this.depth = Math.max(8, (this.baseY - this.horizonY) / (this.pxPerM * this.fore));
  }

  scaleAt(dz: number): number {
    const d = Math.max(dz, -this.depth * 0.55);
    return this.depth / (this.depth + d);
  }

  project(wx: number, wy: number, out: Projected): Projected {
    const dz = wy - this.y;
    const s = this.scaleAt(dz);
    const dzc = Math.max(dz, -this.depth * 0.55);
    out.s = s;
    out.x = this.width / 2 + (wx - this.x) * this.pxPerM * s + this.shakeX;
    out.y = this.baseY - this.pxPerM * this.fore * dzc * s + this.shakeY;
    return out;
  }

  /** Visible depth range for culling. */
  get nearDz(): number {
    return -Math.min(this.depth * 0.5, ((this.height - this.baseY) / (this.pxPerM * this.fore)) * 1.6 + 2);
  }

  readonly farDz = 230;
}
