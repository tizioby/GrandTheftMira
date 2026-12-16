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
