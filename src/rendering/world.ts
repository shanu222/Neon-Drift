import type { Road } from '../game/Road';

/** Road-relative point (lateral offset, distance) to world metres. */
export function roadToWorld(road: Road, lateral: number, dist: number): { x: number; y: number } {
  const slope = road.slope(dist);
  const inv = 1 / Math.hypot(1, slope);
  return {
    x: road.centerX(dist) + lateral * inv,
    y: dist - lateral * slope * inv,
  };
}
