import { expect, test } from '@playwright/test';

test('the game runs inside a cross-origin iframe', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  // localhost and 127.0.0.1 are different origins, both loopback, so the embed is
  // cross-origin without tripping private-network blocking of a public host.
  await page.route('http://localhost:4173/iframe-host.html', (route) => {
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><body style="margin:0">
        <iframe title="NEON DRIFT" src="http://127.0.0.1:4173/" style="width:100vw;height:100vh;border:0" allow="fullscreen"></iframe>
      </body></html>`,
    });
  });
  await page.goto('http://localhost:4173/iframe-host.html');
  const frame = page.frameLocator('iframe');
  await expect(frame.getByRole('heading', { name: 'NEON DRIFT' })).toBeVisible();
  await frame.locator('#btn-endless').click();
  await expect(frame.locator('#app')).toHaveAttribute('data-state', 'countdown');
  await expect(frame.locator('#countdown-num')).toBeVisible();
  expect(errors).toEqual([]);
});
