// Generates the launcher icons and Play Store graphics from SVG. Run: npm run store-assets
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'store/listing';
const RES = 'android/app/src/main/res';
mkdirSync(OUT, { recursive: true });

const defs = `
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#070814"/><stop offset="0.55" stop-color="#2a0b4d"/><stop offset="1" stop-color="#7a1470"/>
  </linearGradient>
  <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffb347"/><stop offset="1" stop-color="#ff4de0"/>
  </linearGradient>
  <linearGradient id="car" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#9ffaff"/><stop offset="1" stop-color="#2fb7ff"/>
  </linearGradient>
  <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>`;

// Artwork on a 512x512 canvas. `safe` shrinks content for adaptive-icon safe zone.
function art({ background = true, scale = 1 } = {}) {
  const t = `translate(${256 - 256 * scale} ${256 - 256 * scale}) scale(${scale})`;
  return `
  ${background ? '<rect width="512" height="512" fill="url(#sky)"/>' : ''}
  <g transform="${t}">
    <circle cx="256" cy="228" r="104" fill="url(#sun)" opacity="0.95"/>
    <clipPath id="sunclip"><circle cx="256" cy="228" r="104"/></clipPath><g clip-path="url(#sunclip)" stroke="#070814" stroke-width="7" opacity="0.55"><line x1="140" y1="226" x2="372" y2="226"/><line x1="148" y1="252" x2="364" y2="252"/><line x1="160" y1="278" x2="352" y2="278"/></g>
    ${background ? '<path d="M0 300 H512 V512 H0 Z" fill="#0a0a1c"/>' : '<path d="M256 300 L40 512 H472 Z" fill="#0a0a1c" opacity="0.75"/>'}
    <g filter="url(#glow)" stroke-linecap="round">
      <path d="M256 300 L40 512" stroke="#ff4de0" stroke-width="9" fill="none"/>
      <path d="M256 300 L472 512" stroke="#7ef6ff" stroke-width="9" fill="none"/>
      <path d="M256 300 V512" stroke="#f4f7ff" stroke-width="5" stroke-dasharray="26 22" fill="none" opacity="0.7"/>
      ${background ? '<path d="M20 330 H492" stroke="#7ef6ff" stroke-width="3" opacity="0.5"/>' : ''}
    </g>
    <g transform="rotate(-14 256 408)" filter="url(#glow)">
      <path d="M196 452 L214 372 Q256 356 298 372 L316 452 Q256 466 196 452 Z" fill="url(#car)"/>
      <path d="M222 380 Q256 370 290 380 L296 402 Q256 394 216 402 Z" fill="#070814" opacity="0.85"/>
      <rect x="206" y="440" width="26" height="9" rx="3" fill="#ff4de0"/><rect x="280" y="440" width="26" height="9" rx="3" fill="#ff4de0"/>
    </g>
    <path d="M150 470 Q200 500 262 492" stroke="#ff4de0" stroke-width="7" fill="none" opacity="0.8" stroke-linecap="round" filter="url(#glow)"/>
  </g>`;
}

const svg = (w, h, body, viewBox = '0 0 512 512') =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${viewBox}">${defs}${body}</svg>`);

async function png(buf, file, size) {
  await sharp(buf, { density: 144 }).resize(size.w, size.h ?? size.w).png().toFile(file);
}

// Play Store hi-res icon: 512x512, no transparency.
await png(svg(512, 512, art()), join(OUT, 'icon-512.png'), { w: 512 });

// Launcher icons (legacy square + round) and adaptive foreground per density.
const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const round = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><circle cx="256" cy="256" r="256"/></svg>');
for (const [name, px] of Object.entries(densities)) {
  const dir = join(RES, `mipmap-${name}`);
  const square = await sharp(svg(512, 512, art()), { density: 144 }).resize(px, px).png().toBuffer();
  writeFileSync(join(dir, 'ic_launcher.png'), square);
  const rounded = await sharp(square).composite([{ input: await sharp(round).resize(px, px).png().toBuffer(), blend: 'dest-in' }]).png().toBuffer();
  writeFileSync(join(dir, 'ic_launcher_round.png'), rounded);
  const fgPx = Math.round((px * 108) / 48);
  // Adaptive foreground: artwork shrunk into the 66% safe zone, transparent background.
  const fg = svg(432, 432, `<g transform="translate(0 0)">${art({ background: false, scale: 0.62 })}</g>`, '0 0 512 512');
  writeFileSync(join(dir, 'ic_launcher_foreground.png'), await sharp(fg, { density: 144 }).resize(fgPx, fgPx).png().toBuffer());
}
writeFileSync(
  join(RES, 'values', 'ic_launcher_background.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#2A0B4D</color>\n</resources>\n',
);

// Feature graphic 1024x500.
const feature = `
<rect width="1024" height="500" fill="url(#sky)"/>
<g transform="translate(560 -20) scale(0.98)"><svg x="0" y="0" width="512" height="512" viewBox="0 0 512 512">${art({ background: false })}</svg></g>
<g filter="url(#glow)">
  <text x="60" y="230" font-family="Arial Black, Impact, sans-serif" font-size="108" font-weight="900" fill="#7ef6ff" letter-spacing="4">NEON</text>
  <text x="60" y="334" font-family="Arial Black, Impact, sans-serif" font-size="108" font-weight="900" fill="#ff4de0" letter-spacing="4">DRIFT</text>
</g>
<text x="64" y="392" font-family="Arial, sans-serif" font-size="30" fill="#f4f7ff" opacity="0.9">Own the night. Master the drift.</text>`;
await png(svg(1024, 500, feature, '0 0 1024 500'), join(OUT, 'feature-graphic-1024x500.png'), { w: 1024, h: 500 });

// Dark splash background.
await sharp({ create: { width: 480, height: 800, channels: 3, background: '#070814' } }).png().toFile(join(RES, 'drawable', 'splash.png'));
console.log('Store assets written to', OUT);
