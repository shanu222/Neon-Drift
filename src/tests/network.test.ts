import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function filesUnder(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) filesUnder(path, out);
    else if (/\.(ts|css|html)$/.test(entry)) out.push(path);
  }
  return out;
}

describe('network policy', () => {
  it('keeps runtime source free of remote URLs and ad hooks', () => {
    // src/ads is the Android-only AdMob layer; web builds tree-shake it and `npm run build` audits dist/.
    const skipped = [join('src', 'tests'), join('src', 'ads')];
    const paths = [...filesUnder(join(ROOT, 'src')).filter((path) => !skipped.some((dir) => path.includes(dir))), join(ROOT, 'index.html')];
    const banned = /https?:\/\/|googlesyndication|adsense|doubleclick|google-analytics|gtag\(|facebook\.net|sentry\.io|cdn\.|fonts\.googleapis|fonts\.gstatic/i;
    const hits: string[] = [];
    for (const path of paths) {
      const text = readFileSync(path, 'utf8');
      if (banned.test(text)) hits.push(path);
    }
    expect(hits).toEqual([]);
  });
});
