export function formatScore(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Math.max(0, Math.floor(n)).toLocaleString('en-US');
}

export function formatDistance(meters: number): string {
  const m = Number.isFinite(meters) ? Math.max(0, meters) : 0;
  if (m < 1000) return `${Math.floor(m)} m`;
  return `${(m / 1000).toFixed(2)} km`;
}

export function formatSpeed(metersPerSecond: number): string {
  const v = Number.isFinite(metersPerSecond) ? Math.max(0, metersPerSecond) : 0;
  return `${Math.round(v * 3.6)} km/h`;
}

export function formatMultiplier(value: number): string {
  if (!Number.isFinite(value)) return '1';
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
