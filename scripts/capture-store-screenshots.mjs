// Captures 1080x1920 phone screenshots for the Play listing. Run after `npm run build`:
//   node scripts/capture-store-screenshots.mjs
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4199', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const out = 'store/listing';
try {
  await page.goto('http://localhost:4199/');
  await page.waitForSelector('#btn-endless');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/phone-1-menu.png` });
  await page.click('#btn-endless');
  await page.waitForTimeout(7500);
  await page.screenshot({ path: `${out}/phone-2-drive.png` });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/phone-3-drive.png` });
  await page.click('#btn-pause').catch(() => {});
  await page.waitForTimeout(400);
  await page.click('#btn-quit').catch(() => {});
  await page.waitForSelector('#btn-garage', { state: 'visible' }).catch(() => {});
  await page.click('#btn-garage').catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/phone-4-garage.png` });
} finally {
  await browser.close();
  server.kill();
}
