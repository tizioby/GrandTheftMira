// Unisce le foto in un foglio solo. node tools/prova/foglio.mjs <uscita> <inizio dei nomi…> [col=3] [titolo="…"]   → .prof/<uscita>.jpg
import sharp from 'sharp'; import fs from 'node:fs'; import { FOTO, opzioni } from './base.mjs';
const a = process.argv.slice(2), A = opzioni(a.filter((s) => s.includes('='))), [out, ...pre] = a.filter((s) => !s.includes('='));
const F = fs.readdirSync(FOTO).filter((f) => f.endsWith('.png') && pre.some((p) => f.startsWith(p))).sort(), C = Math.min(+(A.col ?? 3), F.length), W = 640, H = 360, T = A.titolo ? 44 : 0;
if (!F.length) { console.error('nessuna foto con questi nomi in', FOTO); process.exit(1); }
const svg = (w, h, t, s, c) => Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#111"/><text x="6" y="${h * 0.74}" font-size="${s}" font-weight="bold" fill="${c}" font-family="Arial">${t.replace(/[&<]/g, (q) => (q === '&' ? '&amp;' : '&lt;'))}</text></svg>`);
const L = T ? [{ input: svg(W * C, T, A.titolo, 28, '#ff2d95'), left: 0, top: 0 }] : [];
for (let i = 0; i < F.length; i++) { const left = (i % C) * W, top = T + Math.floor(i / C) * H; L.push({ input: await sharp(`${FOTO}/${F[i]}`).resize(W, H, { fit: 'contain', background: '#000' }).toBuffer(), left, top }); if (!T) L.push({ input: svg(150, 18, F[i].slice(0, -4), 13, '#fff'), left, top }); }
await sharp({ create: { width: W * C, height: T + H * Math.ceil(F.length / C), channels: 3, background: '#000' } }).composite(L).jpeg({ quality: 82 }).toFile(`.prof/${out}.jpg`);
console.log(`.prof/${out}.jpg`, F.length, 'foto');
