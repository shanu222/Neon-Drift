import { expect, test } from '@playwright/test';
import { call, expectPainted, waitState } from './support';

test('portrait layout keeps the menu and the touch controls usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const panel = page.locator('#screen-menu .panel');
  await expect(panel).toBeVisible();
  const box = await panel.boundingBox();
  expect(box).not.toBeNull();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844 + 1);
  await expectPainted(page);
  await page.screenshot({ path: 'screenshots/menu-portrait.png' });
  await call(page, 'start', 'endless');
  await waitState(page, 'playing');
  await expect(page.locator('.tc-drift')).toBeVisible();
  const drift = await page.locator('.tc-drift').boundingBox();
  expect((drift?.width ?? 0) >= 44 && (drift?.height ?? 0) >= 44).toBe(true);
  const left = page.locator('.tc-left');
  const leftBox = await left.boundingBox();
  expect(leftBox).not.toBeNull();
  await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    target?.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 4, bubbles: true, pointerType: 'touch', clientX: x, clientY: y }));
  }, { x: (leftBox?.x ?? 0) + 10, y: (leftBox?.y ?? 0) + 10 });
  await expect.poll(async () => (await call<{ x: number }>(page, 'getVehicle')).x).toBeLessThan(-0.4);
  await page.screenshot({ path: 'screenshots/play-portrait.png' });
});

test('landscape layout keeps controls inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  await expect(page.locator('#btn-endless')).toBeVisible();
  const box = await page.locator('#btn-endless').boundingBox();
  expect(box).not.toBeNull();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(390 + 1);
  await page.screenshot({ path: 'screenshots/menu-landscape.png' });
  await call(page, 'start', 'endless');
  await waitState(page, 'playing');
  await expect(page.locator('.tc-drift')).toBeVisible();
  const drift = await page.locator('.tc-drift').boundingBox();
  expect((drift?.x ?? 0) + (drift?.width ?? 0)).toBeLessThanOrEqual(844 + 1);
  expect((drift?.y ?? 0) + (drift?.height ?? 0)).toBeLessThanOrEqual(390 + 1);
  await page.screenshot({ path: 'screenshots/play-landscape.png' });
});

test('desktop screens cover menu, play, pause, results, settings, and garage', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expectPainted(page);
  await page.screenshot({ path: 'screenshots/menu-desktop.png' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: 'screenshots/menu-laptop.png' });
  await page.setViewportSize({ width: 1366, height: 768 });
  await call(page, 'start', 'endless');
  await waitState(page, 'playing');
  await expectPainted(page);
  await page.screenshot({ path: 'screenshots/play-desktop.png' });
  await page.keyboard.press('p');
  await waitState(page, 'paused');
  await page.screenshot({ path: 'screenshots/pause-desktop.png' });
  await page.keyboard.press('p');
  await waitState(page, 'playing');
  await call(page, 'crash');
  await waitState(page, 'results');
  await page.screenshot({ path: 'screenshots/results-desktop.png' });
  await page.locator('#btn-results-garage').click();
  await expect(page.locator('#screen-garage')).toBeVisible();
  await page.screenshot({ path: 'screenshots/garage-desktop.png' });
  await page.locator('#btn-garage-back').click();
  await page.locator('#btn-results-menu').click();
  await page.locator('#btn-settings').click();
  await expect(page.locator('#screen-settings')).toBeVisible();
  await page.screenshot({ path: 'screenshots/settings-desktop.png' });
});
