import { expect, test } from '@playwright/test';
import { trackErrors, waitState } from './support';

test('reduced motion is honored from the device setting', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/');
  await page.waitForFunction(() => {
    const hook = (window as unknown as { __NEON_DRIFT__?: { reducedMotion(): boolean } }).__NEON_DRIFT__;
    return hook?.reducedMotion() === true;
  });
  await expect(page.locator('html')).toHaveClass(/motion-reduced/);
  await context.close();
});

test('fullscreen fails gracefully when the browser blocks it', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await page.locator('#btn-settings').click();
  await page.locator('#btn-fullscreen').click();
  await expect(page.locator('#screen-settings')).toBeVisible();
  expect(errors).toEqual([]);
});

test('storage failure does not crash the game', async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    const deny = () => {
      throw new Error('blocked');
    };
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        return { getItem: deny, setItem: deny, removeItem: deny };
      },
    });
  });
  const page = await context.newPage();
  const errors = trackErrors(page);
  await page.goto('/');
  await expect(page.locator('#notice-storage')).toContainText('this session only');
  await page.evaluate(() => {
    (window as unknown as { __NEON_DRIFT__: { start(mode: string): void } }).__NEON_DRIFT__.start('timeAttack');
  });
  await waitState(page, 'playing');
  await expect(page.locator('#hud-time')).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});
