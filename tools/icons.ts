// Genera le icone della PWA (Home di iPhone e manifest) da un SVG disegnato qui.
// Uso: node tools/icons.ts
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const svg = (pad: number) => Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2d5f93"/><stop offset="1" stop-color="#e9a65a"/></linearGradient></defs>
  <rect width="512" height="512" fill="url(#s)"/>
  <g transform="translate(${pad} ${pad}) scale(${(512 - 2 * pad) / 512})">
    <rect x="0" y="330" width="512" height="182" fill="#1f3a3a"/>
    <path d="M40 330 V210 L110 170 L180 210 V330 Z" fill="#d9a07a"/>
    <path d="M190 330 V160 L280 110 L370 160 V330 Z" fill="#e8d2a6"/>
    <path d="M380 330 V220 L440 185 L500 220 V330 Z" fill="#c98e6b"/>
    <g fill="#3f6b4a">${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect x="${215 + c * 50}" y="${180 + r * 45}" width="22" height="30"/>`).join('')).join('')}</g>
    <text x="256" y="455" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="86" fill="#f3ead2">GTM</text>
  </g>
</svg>`);

mkdirSync('public/icons', { recursive: true });
for (const size of [192, 512]) await sharp(svg(0)).resize(size, size).png().toFile(`public/icons/icon-${size}.png`);
await sharp(svg(60)).resize(512, 512).png().toFile('public/icons/maskable-512.png');
await sharp(svg(0)).resize(180, 180).png().toFile('public/icons/apple-touch-icon.png');
console.log('icone create in public/icons');
