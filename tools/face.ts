// Prepara il volto di Santiago dalla foto: ritaglio del viso, ovale con bordo sfumato, webp con trasparenza.
// Uso: node tools/face.ts [data/santiago-volto.jpg]  →  public/assets/tex/santiago_face.webp
// Stampa anche il colore medio della pelle, da usare per testa e mani del modello.
import sharp from 'sharp';

const src = process.argv[2] ?? 'data/santiago-volto.jpg';
const img = sharp(src);
const { width = 0, height = 0 } = await img.metadata();
// riquadro del viso (fronte → mento, orecchio → orecchio), in frazioni della foto
const crop = { left: Math.round(width * 0.07), top: Math.round(height * 0.1), width: Math.round(width * 0.86), height: Math.round(height * 0.88) };
const W = 384, H = 512;
const face = await img.extract(crop).resize(W, H, { fit: 'fill' }).removeAlpha().toBuffer();
// ovale sfumato: pieno al centro, trasparente verso il bordo
const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs><radialGradient id="g" cx="50%" cy="50%" r="50%">
    <stop offset="0.7" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient></defs>
  <ellipse cx="${W / 2}" cy="${H / 2}" rx="${W * 0.45}" ry="${H / 2}" fill="url(#g)"/></svg>`);
const alpha = await sharp(mask).extractChannel('alpha').toBuffer();
await sharp(face).joinChannel(alpha).webp({ quality: 88, alphaQuality: 90 }).toFile('public/assets/tex/santiago_face.webp');
// colore medio delle guance
const cheek = await sharp(src).extract({ left: Math.round(width * 0.25), top: Math.round(height * 0.55), width: Math.round(width * 0.12), height: Math.round(height * 0.1) }).stats();
const hex = cheek.channels.slice(0, 3).map((c) => Math.round(c.mean).toString(16).padStart(2, '0')).join('');
console.log(`volto pronto, pelle #${hex}`);
