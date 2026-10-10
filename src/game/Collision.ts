/** Oriented rectangle in road space. `angle` rotates the length axis away from +y (forward). */
export interface Box {
  x: number;
  y: number;
  halfWidth: number;
  halfLength: number;
  angle: number;
}

function axesOf(b: Box): [number, number, number, number] {
  const s = Math.sin(b.angle);
  const c = Math.cos(b.angle);
  // Forward (length) axis and right (width) axis.
  return [s, c, c, -s];
}

function projectRadius(b: Box, ax: number, ay: number): number {
  const [fx, fy, rx, ry] = axesOf(b);
  return Math.abs(fx * ax + fy * ay) * b.halfLength + Math.abs(rx * ax + ry * ay) * b.halfWidth;
}

/**
 * Separating-axis test for two oriented rectangles.
 * Returns the minimum penetration depth (> 0 when overlapping) or 0 when separated.
 */
export function overlapDepth(a: Box, b: Box): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const [afx, afy, arx, ary] = axesOf(a);
  const [bfx, bfy, brx, bry] = axesOf(b);
  const axes = [afx, afy, arx, ary, bfx, bfy, brx, bry];
  let minDepth = Infinity;
  for (let i = 0; i < 8; i += 2) {
    const ax = axes[i] as number;
    const ay = axes[i + 1] as number;
    const dist = Math.abs(dx * ax + dy * ay);
    const depth = projectRadius(a, ax, ay) + projectRadius(b, ax, ay) - dist;
    if (depth <= 0) return 0;
    if (depth < minDepth) minDepth = depth;
  }
  return minDepth;
}

/** Overlaps shallower than this are treated as visual grazes, not crashes. */
export const MIN_HIT_DEPTH = 0.04;

export function isHit(a: Box, b: Box): boolean {
  return overlapDepth(a, b) > MIN_HIT_DEPTH;
}

/** Lateral clearance between two boxes measured in road space (negative = overlapping laterally). */
export function lateralGap(a: Box, b: Box): number {
  const aw = Math.abs(Math.cos(a.angle)) * a.halfWidth + Math.abs(Math.sin(a.angle)) * a.halfLength;
  const bw = Math.abs(Math.cos(b.angle)) * b.halfWidth + Math.abs(Math.sin(b.angle)) * b.halfLength;
  return Math.abs(a.x - b.x) - aw - bw;
}

export function longitudinalOverlap(a: Box, b: Box): boolean {
  const al = Math.abs(Math.cos(a.angle)) * a.halfLength + Math.abs(Math.sin(a.angle)) * a.halfWidth;
  const bl = Math.abs(Math.cos(b.angle)) * b.halfLength + Math.abs(Math.sin(b.angle)) * b.halfWidth;
  return Math.abs(a.y - b.y) < al + bl;
}

export function circleHit(ax: number, ay: number, bx: number, by: number, radius: number): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy <= radius * radius;
}
