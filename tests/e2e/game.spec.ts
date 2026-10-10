import { expect, test } from '@playwright/test';
import { call, expectPainted, trackErrors, waitState } from './support';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => {
    const hook = (window as unknown as { __NEON_DRIFT__?: { frameCount(): number } }).__NEON_DRIFT__;
    return (hook?.frameCount() ?? 0) > 2;
  });
});

test('main menu loads without console errors', async ({ page }) => {
  const errors = trackErrors(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'NEON DRIFT' })).toBeVisible();
  await expect(page.locator('#btn-endless')).toBeVisible();
  await expect(page.locator('#btn-time')).toBeVisible();
  await expect(page.locator('#btn-garage')).toBeVisible();
  await expect(page.locator('#btn-howto')).toBeVisible();
  await expect(page.locator('#btn-settings')).toBeVisible();
  await expectPainted(page);
  expect(errors).toEqual([]);
});

test('starting Endless Night from the menu enters gameplay', async ({ page }) => {
  await page.locator('#btn-endless').click();
  await expect(page.locator('#app')).toHaveAttribute('data-state', 'countdown');
  await expect(page.locator('#countdown-num')).toBeVisible();
  await waitState(page, 'playing');
  await expect(page.locator('#hud-score')).toBeVisible();
  await expectPainted(page);
});

test('keyboard steering and drift move the car', async ({ page }) => {
  const errors = trackErrors(page);
  await call(page, 'start', 'endless');
  await waitState(page, 'playing');
  const startX = (await call<{ x: number }>(page, 'getVehicle')).x;
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await call<{ x: number }>(page, 'getVehicle')).x).toBeGreaterThan(startX + 0.8);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.down('Space');
  await expect.poll(async () => (await call<{ drifting: boolean; driftAngle: number }>(page, 'getVehicle')).drifting).toBe(true);
  await page.keyboard.up('Space');
  await page.keyboard.up('ArrowLeft');
  expect(errors).toEqual([]);
});

test('collecting an energy orb increases the orb count', async ({ page }) => {
  await call(page, 'start', 'endless');
  await waitState(page, 'playing');
  const before = await call<number>(page, 'getOrbs');
  await call(page, 'spawnOrb', 4);
  await call(page, 'setInput', { steer: 0, drift: false, boost: false, brake: false });
  await expect.poll(() => call<number>(page, 'getOrbs')).toBeGreaterThan(before);
});

test('pause and resume freeze then continue the run', async ({ page }) => {
  await call(page, 'start', 'endless');
  await waitState(page, 'playing');
  await page.keyboard.press('p');
  await waitState(page, 'paused');
  await expect(page.locator('#btn-resume')).toBeVisible();
  const pausedAt = await call<{ y: number }>(page, 'getVehicle');
  const frame = await call<number>(page, 'frameCount');
  await page.waitForFunction((start) => {
    const hook = (window as unknown as { __NEON_DRIFT__: { frameCount(): number } }).__NEON_DRIFT__;
    return hook.frameCount() > start + 4;
  }, frame);
  const still = await call<{ y: number }>(page, 'getVehicle');
  expect(Math.abs(still.y - pausedAt.y)).toBeLessThan(0.01);
  await page.locator('#btn-resume').click();
  await waitState(page, 'playing');
});

test('restart does not add another animation loop', async ({ page }) => {
  await call(page, 'start', 'endless');
  await waitState(page, 'playing');
  const loops = await call<number>(page, 'loopCount');
  const binds = await call<number>(page, 'bindCount');
  expect(loops).toBe(1);
  for (let i = 0; i < 3; i++) {
    await call(page, 'crash');
    await waitState(page, 'results');
    await call(page, 'restart');
    await waitState(page, 'playing');
    expect(await call<number>(page, 'loopCount')).toBe(1);
    expect(await call<number>(page, 'bindCount')).toBe(binds);
  }
});

test('game over shows results and can return to the menu', async ({ page }) => {
  await call(page, 'start', 'endless');
  await waitState(page, 'playing');
  await call(page, 'crash');
  await waitState(page, 'results');
  await expect(page.locator('#results-score')).toBeVisible();
  await expect(page.locator('#btn-results-restart')).toBeVisible();
  await page.locator('#btn-results-menu').click();
  await waitState(page, 'menu');
  await expect(page.locator('#btn-endless')).toBeVisible();
});

test('settings persist across a reload', async ({ page }) => {
  await page.locator('#btn-settings').click();
  await page.locator('#opt-mute').check();
  await page.locator('#btn-settings-back').click();
  await page.reload();
  await page.locator('#btn-settings').click();
  await expect(page.locator('#opt-mute')).toBeChecked();
  await expect(page.locator('#btn-sound')).toHaveText('Sound off');
});

test('menus stay keyboard operable', async ({ page }) => {
  await expect(page.locator('#btn-endless')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#app')).toHaveAttribute('data-state', 'countdown');
  await page.keyboard.press('Escape');
  await waitState(page, 'paused');
  await page.keyboard.press('Escape');
  await waitState(page, 'playing');
});

test('the game still runs when audio APIs are missing', async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { configurable: true, get: () => undefined });
    Object.defineProperty(window, 'webkitAudioContext', { configurable: true, get: () => undefined });
  });
  const page = await context.newPage();
  const errors = trackErrors(page);
  await page.goto('/');
  await page.waitForFunction(() => Boolean((window as unknown as { __NEON_DRIFT__?: unknown }).__NEON_DRIFT__));
  await page.evaluate(() => {
    (window as unknown as { __NEON_DRIFT__: { start(mode: string): void } }).__NEON_DRIFT__.start('endless');
  });
  await page.waitForFunction(() => {
    return (window as unknown as { __NEON_DRIFT__: { getState(): string } }).__NEON_DRIFT__.getState() === 'playing';
  });
  expect(errors).toEqual([]);
  await context.close();
});
