// Disegna la mappa di Mira per la minimappa e la mappa intera, a partire dai blocchi in public/map.
// Uso: node tools/build-minimap.ts   (dopo tools/build-map.ts)
// Esce in public/map/tiles/: tasselli da 1024 m a 1 px/m (t_X_Y.webp) e una panoramica (overview.webp),
// più public/map/pois.json con i negozi.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import sharp from 'sharp';

const idx = JSON.parse(readFileSync('public/map/index.json', 'utf8'));
const [bx0, bz0, bx1, bz1] = idx.bounds as number[];
const TILE = 1024;

type Chunk = { buildings: any[]; roads: any[]; water: any[]; areas: any[]; rails: any[] };
const chunks: [number, number, Chunk][] = [];
for (const f of readdirSync('public/map')) {
  if (!f.startsWith('r_')) continue;
  const r = JSON.parse(readFileSync(`public/map/${f}`, 'utf8'));
  for (const [k, c] of Object.entries(r)) { const [i, j] = k.split('_').map(Number); chunks.push([i, j, c as Chunk]); }
}
console.log(`${chunks.length} blocchi`);

// stile: notte blu scuro, strade chiare, principali dorate, acqua turchese
const AREA: Record<string, string> = { grass: '#1d3a2b', farm: '#222d25', res: '#222a36', ind: '#2a2c33', piazza: '#39404c' };
const ROAD: Record<string, [string, number]> = {
  motorway: ['#f0b44c', 1.5], trunk: ['#f0b44c', 1.5], primary: ['#f0c262', 1.45], secondary: ['#eac874', 1.4], tertiary: ['#d9dde4', 1.35],
  footway: ['#5d6879', 1], path: ['#5d6879', 1], cycleway: ['#4f7f86', 1], steps: ['#5d6879', 1], track: ['#4d5562', 1], pedestrian: ['#6c7686', 1],
};
const r1 = (v: number) => Math.round(v * 10) / 10;
const path = (p: number[], ox: number, oz: number, close: boolean) => {
  let s = '';
  for (let k = 0; k < p.length; k += 2) s += `${k ? 'L' : 'M'}${r1(p[k] - ox)} ${r1(p[k + 1] - oz)}`;
  return close ? s + 'Z' : s;
};

/** SVG della zona [ox, oz, ox+w, oz+h] in metri, scala px/m */
function svg(ox: number, oz: number, w: number, h: number, scale: number, detail: boolean) {
  const inside = (i: number, j: number) => i * 100 + 50 >= ox && i * 100 - 50 <= ox + w && j * 100 + 50 >= oz && j * 100 - 50 <= oz + h;
  const sel = chunks.filter(([i, j]) => inside(i, j)).map((c) => c[2]);
  const out: string[] = [];
  const g = (attrs: string, body: string[]) => body.length && out.push(`<g ${attrs}>${body.join('')}</g>`);
  for (const t of ['farm', 'res', 'ind', 'grass', 'piazza']) {
    const parts: string[] = [];
    for (const c of sel) for (const a of c.areas) if (a.t === t) parts.push(`<path d="${path(a.o, ox, oz, true)}${a.h.map((hh: number[]) => path(hh, ox, oz, true)).join('')}"/>`);
    g(`fill="${AREA[t]}" stroke="${AREA[t]}" stroke-width="0.8" fill-rule="evenodd"`, parts);
  }
  const wp: string[] = [], wl: string[] = [];
  for (const c of sel) for (const wt of c.water) {
    if ('o' in wt) wp.push(`<path d="${path(wt.o, ox, oz, true)}${wt.h.map((hh: number[]) => path(hh, ox, oz, true)).join('')}"/>`);
    else wl.push(`<path stroke-width="${wt.w}" d="${path(wt.p, ox, oz, false)}"/>`);
  }
  g('fill="#1c6a80" stroke="#1c6a80" stroke-width="0.8" fill-rule="evenodd"', wp);
  g('fill="none" stroke="#1c6a80" stroke-linecap="round" stroke-linejoin="round"', wl);
  if (detail) {
    const bp: string[] = [];
    for (const c of sel) for (const b of c.buildings) bp.push(`<path d="${path(b.p, ox, oz, true)}"/>`);
    g('fill="#3c4757" stroke="#56637a" stroke-width="0.6"', bp);
  }
  // strade: bordo scuro e poi riempimento, le principali sopra
  const roads = sel.flatMap((c) => c.roads).filter((r) => detail || !['footway', 'path', 'cycleway', 'steps', 'track'].includes(r.t));
  const rank = (t: string) => ['primary', 'secondary', 'trunk', 'motorway'].includes(t) ? 3 : t === 'tertiary' ? 2 : ['footway', 'path', 'cycleway', 'steps', 'track'].includes(t) ? 0 : 1;
  roads.sort((a, b) => rank(a.t) - rank(b.t));
  const minW = detail ? 0 : 3 / scale;
  const casing = roads.filter((r) => rank(r.t) > 0).map((r) => `<path stroke-width="${Math.max(r.w * (ROAD[r.t]?.[1] ?? 1.3), minW) + 2.4 / scale}" d="${path(r.p, ox, oz, false)}"/>`);
  g('fill="none" stroke="#0e131a" stroke-linecap="round" stroke-linejoin="round"', casing);
  for (const r of roads) {
    const [col, k] = ROAD[r.t] ?? ['#a9b1bd', 1.3];
    out.push(`<path fill="none" stroke="${col}" stroke-linecap="round" stroke-linejoin="round" stroke-width="${Math.max(r.w * k, minW)}" d="${path(r.p, ox, oz, false)}"/>`);
  }
  const rl = sel.flatMap((c) => c.rails).map((r) => `<path d="${path(r.p, ox, oz, false)}"/>`);
  g(`fill="none" stroke="#8f7fb0" stroke-width="${Math.max(2, 2 / scale)}" stroke-dasharray="${6 / scale} ${4 / scale}"`, rl);
  const W = Math.round(w * scale), H = Math.round(h * scale);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#18202a"/>${out.join('')}</svg>`;
}

rmSync('public/map/tiles', { recursive: true, force: true });
mkdirSync('public/map/tiles', { recursive: true });
const nx = Math.ceil((bx1 - bx0) / TILE), nz = Math.ceil((bz1 - bz0) / TILE);
let bytes = 0;
for (let tx = 0; tx < nx; tx++) for (let tz = 0; tz < nz; tz++) {
  const ox = bx0 + tx * TILE, oz = bz0 + tz * TILE;
  const buf = await sharp(Buffer.from(svg(ox, oz, TILE, TILE, 1, true))).webp({ quality: 78 }).toBuffer();
  writeFileSync(`public/map/tiles/t_${tx}_${tz}.webp`, buf);
  bytes += buf.length;
}
// panoramica di tutta Mira (2048 px di larghezza) per la mappa rimpicciolita
const OW = 2048, os = OW / (bx1 - bx0);
const ov = await sharp(Buffer.from(svg(bx0, bz0, bx1 - bx0, bz1 - bz0, os, false))).webp({ quality: 80 }).toBuffer();
writeFileSync('public/map/tiles/overview.webp', ov);
writeFileSync('public/map/tiles/index.json', JSON.stringify({ tile: TILE, nx, nz, origin: [bx0, bz0], overview: { w: OW, h: Math.round((bz1 - bz0) * os), m: [bx1 - bx0, bz1 - bz0] } }));

// negozi per la mappa
const shops: { x: number; z: number; t: string; n?: string }[] = [];
for (const [, , c] of chunks) for (const b of c.buildings) for (const s of [b.s, ...(b.ss ?? [])]) if (s) shops.push({ x: Math.round(s.x), z: Math.round(s.z), t: s.t, ...(s.n ? { n: s.n } : {}) });
writeFileSync('public/map/pois.json', JSON.stringify({ shops }));
console.log(`${nx * nz} tasselli (${(bytes / 1048576).toFixed(1)} MB), panoramica ${(ov.length / 1024).toFixed(0)} KB, ${shops.length} negozi`);
