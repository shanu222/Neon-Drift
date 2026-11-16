import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'dist';
const banned =
  /https?:\/\/|googlesyndication|adsense|doubleclick|google-analytics|gtag\(|facebook\.net|sentry\.io|fonts\.googleapis|fonts\.gstatic|__NEON_DRIFT__|parent\.document|localStorage\.setItem\('ga/i;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    // The privacy policy page links to Google/Vercel policy pages by necessity; it runs no game code.
    else if (/\.(html|js|css)$/.test(name) && name !== 'privacy-policy.html') out.push(path);
  }
  return out;
}

const files = walk(root);
const hits = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  if (banned.test(text)) hits.push(file);
}

const html = readFileSync(join(root, 'index.html'), 'utf8');
const absolute = /(?:src|href)="\/(?!\/)/.test(html);
if (absolute) hits.push('index.html uses an absolute asset path');
if (!html.includes('./')) hits.push('index.html has no relative asset URLs');

if (hits.length > 0) {
  console.error('Production audit failed:');
  for (const hit of hits) console.error(` - ${hit}`);
  process.exit(1);
}

console.log(`Audited ${files.length} production files in ${root}. No remote URLs, ads, telemetry, or test hooks.`);
