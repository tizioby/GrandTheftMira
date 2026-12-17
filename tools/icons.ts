// Genera le icone della PWA (Home di iPhone e manifest) e il logo della schermata di caricamento
// dal logo del gioco (data/logo.jpg, 1024×1024 su fondo bianco).
// Uso: node tools/icons.ts
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

// il file ha una cornice sottile sui bordi: via 8 pixel per lato
const LOGO = await sharp('data/logo.jpg').extract({ left: 8, top: 8, width: 1008, height: 1008 }).toBuffer();
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };

mkdirSync('public/icons', { recursive: true });
for (const size of [192, 512]) await sharp(LOGO).resize(size, size).png().toFile(`public/icons/icon-${size}.png`);
await sharp(LOGO).resize(180, 180).png().toFile('public/icons/apple-touch-icon.png');
// maskable: Android ritaglia un cerchio, quindi il logo sta nell'80% centrale
await sharp(LOGO).resize(410, 410).extend({ top: 51, bottom: 51, left: 51, right: 51, background: WHITE }).png().toFile('public/icons/maskable-512.png');
// logo della schermata di caricamento
await sharp(LOGO).resize(640, 640).webp({ quality: 88 }).toFile('public/logo.webp');
console.log('icone create in public/icons e logo in public/logo.webp');

// logo per fondo scuro (caricamento e menu): il bianco esterno diventa trasparente, la scritta rossa rosa neon
{
  const S = 720;
  const { data, info } = await sharp(LOGO).resize(S, S).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, out = Buffer.from(data);
  const white = (i: number) => data[i] > 200 && data[i + 1] > 200 && data[i + 2] > 200;
  // riempimento dai bordi: solo il bianco collegato all'esterno è fondo
  const seen = new Uint8Array(W * H), stack: number[] = [];
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const p = stack.pop()!;
    if (seen[p] || !white(p * 4)) continue;
    seen[p] = 1;
    const x = p % W, y = (p - x) / W;
    if (x > 0) stack.push(p - 1); if (x < W - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - W); if (y < H - 1) stack.push(p + W);
  }
  for (let p = 0; p < W * H; p++) {
    const i = p * 4, r = data[i], g = data[i + 1], b = data[i + 2];
    if (seen[p]) { out[i + 3] = 0; continue; }
    // bordo antialias tra fondo e nero: semitrasparente scuro
    if (r > 150 && g < 110 && b < 110) { out[i] = 255; out[i + 1] = 45; out[i + 2] = 149; } // rosso → rosa neon
  }
  // i pixel chiari a contatto col fondo (alone dell'antialias) si sfumano
  for (let p = 0; p < W * H; p++) {
    if (seen[p]) continue;
    const x = p % W, y = (p - x) / W, i = p * 4;
    const nearBg = (x > 0 && seen[p - 1]) || (x < W - 1 && seen[p + 1]) || (y > 0 && seen[p - W]) || (y < H - 1 && seen[p + W]);
    if (nearBg && data[i] > 140 && data[i + 1] > 140) out[i + 3] = 90;
  }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).trim().webp({ quality: 90, alphaQuality: 100 }).toFile('public/logo-dark.webp');
  console.log('logo per fondo scuro in public/logo-dark.webp');
}
