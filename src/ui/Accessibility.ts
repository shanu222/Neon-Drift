import type { MotionPreference } from '../storage/SaveSchema';

export function resolveReducedMotion(preference: MotionPreference, systemPrefersReduced: boolean): boolean {
  if (preference === 'reduced') return true;
  if (preference === 'full') return false;
  return systemPrefersReduced;
}

export function systemPrefersReducedMotion(): boolean {
  if (typeof matchMedia !== 'function') return false;
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function applyMotionClass(reduced: boolean): void {
  document.documentElement.classList.toggle('motion-reduced', reduced);
}

export function vibrate(enabled: boolean, pattern: number | number[]): void {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* Some browsers expose vibrate but reject the call. */
  }
}

export function announce(region: HTMLElement, message: string): void {
  region.textContent = '';
  region.textContent = message;
}
