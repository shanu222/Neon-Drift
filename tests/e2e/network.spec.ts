import { expect, test } from '@playwright/test';

test('gameplay does not request third-party hosts', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (request) => urls.push(request.url()));
  await page.goto('/');
  await page.waitForFunction(() => Boolean((window as unknown as { __NEON_DRIFT__?: unknown }).__NEON_DRIFT__));
  await page.evaluate(() => {
    (window as unknown as { __NEON_DRIFT__: { start(mode: string): void } }).__NEON_DRIFT__.start('endless');
  });
  await page.waitForFunction(() => {
    return (window as unknown as { __NEON_DRIFT__: { getState(): string } }).__NEON_DRIFT__.getState() === 'playing';
  });
  const external = urls.filter((url) => {
    if (url.startsWith('data:') || url.startsWith('blob:')) return false;
    const host = new URL(url).hostname;
    return host !== '127.0.0.1' && host !== 'localhost';
  });
  expect(external).toEqual([]);
});
