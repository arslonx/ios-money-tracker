// Generates app icons and iOS launch images into public/, and writes the
// <link rel="apple-touch-startup-image"> tags into index.html.
// Run: node scripts/generate-assets.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const glyph = (cx, cy, s, color) => {
  // A "₩": W stroke with two crossbars, drawn as paths so no font is needed.
  const w = s * 0.62;
  const h = s * 0.5;
  const x0 = cx - w / 2;
  const y0 = cy - h / 2;
  const pts = [
    [x0, y0], [x0 + w * 0.22, y0 + h], [x0 + w * 0.5, y0 + h * 0.18], [x0 + w * 0.78, y0 + h], [x0 + w, y0],
  ].map((p) => p.join(',')).join(' ');
  const sw = s * 0.075;
  const bar = (y) => `<line x1="${x0 - w * 0.06}" x2="${x0 + w * 1.06}" y1="${y}" y2="${y}" stroke="${color}" stroke-width="${sw * 0.8}" stroke-linecap="round"/>`;
  return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>${bar(y0 + h * 0.42)}${bar(y0 + h * 0.64)}`;
};

const iconSvg = (size, { padded = false } = {}) => {
  const s = size * (padded ? 0.66 : 0.82);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34C759"/><stop offset="1" stop-color="#0A9F6A"/></linearGradient></defs>
  <rect width="${size}" height="${size}" fill="url(#g)"/>
  ${glyph(size / 2, size / 2, s, '#FFFFFF')}
</svg>`;
};

const DEVICES = [
  [440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3], [414, 896, 2], [402, 874, 3],
  [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2],
];

const splashSvg = (w, h, dark) => {
  const icon = Math.round(Math.min(w, h) * 0.24);
  const x = (w - icon) / 2;
  const y = (h - icon) / 2;
  const r = icon * 0.225;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="${dark ? '#000000' : '#F2F2F7'}"/>
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34C759"/><stop offset="1" stop-color="#0A9F6A"/></linearGradient>
  <clipPath id="c"><rect x="${x}" y="${y}" width="${icon}" height="${icon}" rx="${r}"/></clipPath></defs>
  <rect x="${x}" y="${y}" width="${icon}" height="${icon}" rx="${r}" fill="url(#g)"/>
  <g clip-path="url(#c)">${glyph(w / 2, h / 2, icon, '#FFFFFF')}</g>
</svg>`;
};

await mkdir('public/icons', { recursive: true });
await mkdir('public/splash', { recursive: true });
const png = (svg, out) => sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true }).toFile(out);

await png(iconSvg(180), 'public/icons/apple-touch-icon.png');
await png(iconSvg(192), 'public/icons/icon-192.png');
await png(iconSvg(512), 'public/icons/icon-512.png');
await png(iconSvg(512, { padded: true }), 'public/icons/icon-512-maskable.png');

const links = [];
for (const [w, h, dpr] of DEVICES) {
  for (const dark of [false, true]) {
    const name = `splash-${w * dpr}x${h * dpr}${dark ? '-dark' : ''}.png`;
    await png(splashSvg(w * dpr, h * dpr, dark), `public/splash/${name}`);
    links.push(
      `    <link rel="apple-touch-startup-image" href="./splash/${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait) and (prefers-color-scheme: ${dark ? 'dark' : 'light'})" />`,
    );
  }
}

const html = await readFile('index.html', 'utf8');
const block = `<!--SPLASH-->\n${links.join('\n')}\n    <!--/SPLASH-->`;
const next = html.includes('<!--/SPLASH-->') ? html.replace(/<!--SPLASH-->[\s\S]*<!--\/SPLASH-->/, block) : html.replace('<!--SPLASH-->', block);
await writeFile('index.html', next);
console.log(`icons: 4, splash: ${links.length}`);
