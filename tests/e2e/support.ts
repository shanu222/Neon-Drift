import { expect, type Page } from '@playwright/test';

export async function call<T>(page: Page, method: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    ({ method, args }) => {
      const hook = (window as unknown as { __NEON_DRIFT__: Record<string, (...a: unknown[]) => unknown> }).__NEON_DRIFT__;
      return hook[method]?.(...args) as T;
    },
    { method, args },
  );
}

export async function waitState(page: Page, state: string): Promise<void> {
  await page.waitForFunction((expected) => {
    const hook = (window as unknown as { __NEON_DRIFT__?: { getState(): string } }).__NEON_DRIFT__;
    return hook?.getState() === expected;
  }, state);
}

export async function paintedPixels(page: Page): Promise<number> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!(canvas instanceof HTMLCanvasElement)) return 0;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const data = ctx.getImageData(0, 0, Math.min(canvas.width, 240), Math.min(canvas.height, 180)).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      if (r + g + b > 24) count++;
    }
    return count;
  });
}

export async function expectPainted(page: Page): Promise<void> {
  await expect.poll(() => paintedPixels(page)).toBeGreaterThan(20);
}

export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}
