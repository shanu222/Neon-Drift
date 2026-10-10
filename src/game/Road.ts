import { Random } from './Random';

const CURVE_RAMP_START = 150;
const CURVE_RAMP_LENGTH = 600;
const H = 2;

/**
 * Road centre-line geometry. Gameplay runs in road-relative coordinates
 * (x = lateral offset from the centre line, y = distance along the road);
 * this class supplies the world-space bend used by rendering and the
 * curvature that pushes the car outward in corners.
 */
export class Road {
  private readonly a1: number;
  private readonly a2: number;
  private readonly f1: number;
  private readonly f2: number;
  private readonly p1: number;
  private readonly p2: number;

  constructor(seed: number) {
    const rng = new Random(seed ^ 0x51ed270b);
    this.a1 = rng.range(22, 34);
    this.a2 = rng.range(8, 16);
    this.f1 = 1 / rng.range(380, 480);
    this.f2 = 1 / rng.range(150, 210);
    this.p1 = rng.range(0, Math.PI * 2);
    this.p2 = rng.range(0, Math.PI * 2);
  }

  private ramp(y: number): number {
    const t = Math.min(1, Math.max(0, (y - CURVE_RAMP_START) / CURVE_RAMP_LENGTH));
    return t * t * (3 - 2 * t);
  }

  /** World-space x of the road centre at distance y. */
  centerX(y: number): number {
    const raw =
      this.a1 * (Math.sin(y * this.f1 + this.p1) - Math.sin(this.p1)) +
      this.a2 * (Math.sin(y * this.f2 + this.p2) - Math.sin(this.p2));
    return raw * this.ramp(y);
  }

  /** Slope dx/dy of the centre line. */
  slope(y: number): number {
    return (this.centerX(y + H) - this.centerX(y - H)) / (2 * H);
  }

  /** Signed curvature (1/m). Positive bends to the right. */
  curvature(y: number): number {
    return (this.centerX(y + H) - 2 * this.centerX(y) + this.centerX(y - H)) / (H * H);
  }
}
