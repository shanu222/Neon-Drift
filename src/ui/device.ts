/** True on phones/tablets (coarse pointer) and always inside the Android app. */
export function isTouchDevice(): boolean {
  if (import.meta.env.VITE_ANDROID === 'true') return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}
