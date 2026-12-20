// Campagna e zona industriale: cascine, fienili, serre, serbatoi, capannoni, porto, cantieri, tralicci, cartelli, fermate, edicole, pontili.
// Posti e misure li calcola tools/country.ts (`cy` negli edifici, `ct` nei blocchi: tipo, x, z, verso e misure); qui il disegno e gli ostacoli.
// Le vigne (`vy`) sono piante disegnate in instancing da props.ts.
import { low } from './collide';
import * as THREE from 'three';
import { Kit, BRICKS, frame, go, lit, round, solid, sub, type Frame } from './kit';
import { TILE } from './facade';
import { outline, type BuildingData } from './buildings';
import { PANEL, type Sign } from './shopfront';
import type { Props } from './props';
import { pointInPoly } from './geo';
import { PARKED, TRACTOR } from '../vehicle/models';
import type { Landmark } from './landmarks';

/** oggetto: tipo, x, z, verso (come rotation.y) e misure */
export type Thing = (string | number)[];
export interface CountryData { buildings: BuildingData[]; ct?: Thing[]; /** filari: x, z del primo pezzo, verso, pezzi, tipo (0 vigna, 1 frutteto, 2 vivaio) */ vy?: number[] }
type Draw = (k: Kit, t: number[]) => Generator<void, void>;
type UV4 = ReturnType<typeof sub>;

const WHITE = 0xf2f0ea, STEEL = 0xb4babd, IRON = 0x2c2f31, WOOD = 0x7a5a3a, STRAW = 0xd9b964, CONC = 0xb9b5aa, RUST = 0x8a5638, YELLOW = 0xe9b320, RED = 0xb8322a;
const SANS = 'bold $px Arial, sans-serif';
/** ritaglio di una tessera in pixel (0-256): tileUV toglie 3 px ai lati e 15 sopra e sotto */
const crop = (id: number, x0: number, y0: number, x1: number, y1: number): UV4 => sub(id, (x0 - 3) / 250, (y0 - 15) / 226, (x1 - 3) / 250, (y1 - 15) / 226);
const cell = (id: number, i: number): UV4 => crop(id, (i % 2) * 128 + 3, Math.floor(i / 2) * 128 + 3, (i % 2) * 128 + 125, Math.floor(i / 2) * 128 + 125);
const HAY = cell(TILE.FARM, 0), SPIRAL = cell(TILE.FARM, 1), PLANKS = cell(TILE.FARM, 2), PRESS = cell(TILE.FARM, 3);
const TURN = cell(TILE.ROAD, 1), BUS = cell(TILE.ROAD, 2), PANE = cell(TILE.ROAD, 3);
const BOX = [0xa83a2c, 0x2b5d8c, 0x3f7a52, 0xc8752a], strip = (i: number): UV4 => crop(TILE.CONT, 2, (i % 4) * 64 + 2, 254, (i % 4) * 64 + 62);
const at = (x: number, z: number, a: number): Frame => ({ x, z, w: 0, a, p: (u, v) => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)] });

// ---------- pezzi comuni ----------
/** tetto a due falde col colmo lungo x; `metal`: lamiera di quel colore, altrimenti coppi */
function roofX(k: Kit, y: number, w: number, d: number, h: number, wall: number, metal = 0, over = 0.5) {
  k.sub(0, 0, Math.PI / 2, () => {
    if (!metal) { k.gable(0, y, 0, d, w, h, wall, over); return; }
    const e = (over * h) / (d / 2);
    for (const s of [-1, 1]) k.lean(s * (d / 2 + over), 0, y - e, y + h, w / 2 + over, -w / 2 - over, wall, y - e, metal);
  });
}
/** ruota coricata lungo x */
const wheel = (k: Kit, x: number, z: number, r: number, t: number, hub: number) => { k.pipe(x - t / 2, z, x + t / 2, z, r, r, 12, 0x1b1c1e); if (k.fine) k.pipe(x - t / 2 - 0.02, z, x + t / 2 + 0.02, z, r, r * 0.5, 8, hub); };
/** container lungo x (o z), base alla quota y */
function crate(k: Kit, x: number, y: number, z: number, c: number, alongZ = false) {
  const [w, d] = alongZ ? [2.44, 12.1] : [12.1, 2.44];
  k.box(x, y, z, w, 2.58, d, BOX[c % 4], { bottom: y > 0.5 });
  if (!k.fine) return;
  const r = strip(c), e = crop(TILE.CONT, 2, (c % 4) * 64 + 2, 50, (c % 4) * 64 + 62), q = 0.015;
  if (alongZ) { k.face(r, x + w / 2 + q, y, z, d, 2.58, Math.PI / 2); k.face(r, x - w / 2 - q, y, z, d, 2.58, -Math.PI / 2); k.face(e, x, y, z + d / 2 + q, w, 2.58); k.face(e, x, y, z - d / 2 - q, w, 2.58, Math.PI); }
  else { k.face(r, x, y, z + d / 2 + q, w, 2.58); k.face(r, x, y, z - d / 2 - q, w, 2.58, Math.PI); k.face(e, x + w / 2 + q, y, z, d, 2.58, Math.PI / 2); k.face(e, x - w / 2 - q, y, z, d, 2.58, -Math.PI / 2); }
}
/** disco o poligono di lamiera rivolto in avanti */
const plate = (k: Kit, x: number, y: number, z: number, r: number, n: number, a0: number, color: number) => k.sheet(Array.from({ length: n }, (_, i) => [x + Math.sin(a0 + (i / n) * 6.2832) * r, y + Math.cos(a0 + (i / n) * 6.2832) * r, z]), [0, 0, 1], color);
/** pallet di balle: scatola di paglia con le facce disegnate da vicino */
function straw(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number) {
  k.box(x, y, z, w, h, d, STRAW);
  if (!k.fine) return;
  const n = Math.max(1, Math.round(w / 2.4)), m = Math.max(1, Math.round(d / 2.4));
  for (let i = 0; i < n; i++) for (const s of [1, -1]) k.face(HAY, x + ((i + 0.5) / n - 0.5) * w, y, z + s * (d / 2 + 0.012), w / n, h, s > 0 ? 0 : Math.PI);
  for (let i = 0; i < m; i++) for (const s of [1, -1]) k.face(HAY, x + s * (w / 2 + 0.012), y, z + ((i + 0.5) / m - 0.5) * d, d / m, h, (s * Math.PI) / 2);
}
function bale(k: Kit, x: number, y: number, z: number) {
  k.pipe(x - 0.62, z, x + 0.62, z, y + 0.75, 0.75, 12, STRAW);
  if (k.fine) for (const s of [1, -1]) k.face(SPIRAL, x + s * 0.635, y + 0.22, z, 1.06, 1.06, (s * Math.PI) / 2);
}

// ---------- edifici agricoli ----------
const PLASTER = [0xe6d3a8, 0xd9a77c, 0xe9dcc2, 0xc98f6c, 0xe0c48e, 0xd8c9ae], BRICK = [0xb5674a, 0xa85c40, 0xbb7350].map((c) => BRICKS + c);
function* barn(k: Kit, [, x, z, a, w, d, s, seed]: number[], H: number): Generator<void, void> {
  k.at(x, z, a);
  const f = k.fine, X = w / 2, Z = d / 2, r = (n: number) => ((seed * (n * 7 + 3)) % 101) / 101;
  if (s === 0) {
    // fienile: tre muri di mattoni, davanti pilastri aperti col fieno dentro e una staccionata
    const B = BRICK[seed % 3], n = Math.max(2, Math.round(w / 4.2));
    k.wall(X, -Z, -X, -Z, 0, H, B); k.wall(X, Z, X, -Z, 0, H, B); k.wall(-X, -Z, -X, Z, 0, H, B);
    k.wall(-X, -Z + 0.1, X, -Z + 0.1, 0, H, 0x5a4434); k.wall(X - 0.1, -Z, X - 0.1, Z, 0, H, 0x6b5140); k.wall(-X + 0.1, Z, -X + 0.1, -Z, 0, H, 0x6b5140);
    k.sheet([[-X, H - 0.4, -Z], [X, H - 0.4, -Z], [X, H - 0.4, Z], [-X, H - 0.4, Z]], [0, -1, 0], 0x4a3628); k.flat(0, 0, w, d, 0.04, 0x8a7455);
    for (let i = 0; i <= n; i++) k.box((i / n - 0.5) * (w - 0.6), 0, Z - 0.3, 0.6, H, 0.6, B);
    k.box(0, H - 0.5, Z - 0.3, w, 0.5, 0.5, 0x6b4a30, { bottom: true });
    yield;
    for (let i = 0; i < n; i++) { const p = w / n, c = (i + 0.5) * p - X, h = [0.75, 0.5, 0, 0.62][(seed + i * 3) % 4] * (H - 0.5); if (h) straw(k, c, 0, -Z * 0.25, p - 0.15, h, d * 0.6); if (f) for (const y of [0.35, 0.75, 1.1]) k.box(c, y, Z - 0.3, p - 0.6, 0.13, 0.06, WOOD, { bottom: true }); }
    roofX(k, H, w, d, d * 0.22, B);
  } else if (s === 1) {
    // rustico in muratura: portone di assi, finestrelle, porta del fieno in alto
    const c = seed % 4 === 0 ? BRICK[seed % 3] : PLASTER[seed % 6];
    k.box(0, 0, 0, w, H, d, c, { top: false }); roofX(k, H, w, d, d * 0.22, c);
    k.wall(-X, Z + 0.02, X, Z + 0.02, 0, 0.5, 0x9a8f7c);
    const g = Math.min(3, w * 0.3), q = (r(1) - 0.5) * w * 0.3;
    k.box(q, 0, Z, g + 0.4, 2.75, 0.1, 0xd9d0bc); k.face(PLANKS, q, 0.02, Z + 0.06, g, 2.55);
    for (const u of [-X + 1.1, X - 1.1]) if (Math.abs(u - q) > g / 2 + 0.7) k.face(TILE.WIN_CLOSED, u, 1.2, Z + 0.03, 0.95, 1.05);
    for (const e of [1, -1]) { k.face(PLANKS, e * (X + 0.03), H - 0.5, 0, 1.1, 1.2, (e * Math.PI) / 2); if (f) k.face(TILE.WIN_CLOSED, e * (X + 0.03), 1.2, Z * 0.4, 0.9, 1, (e * Math.PI) / 2); }
  } else if (s === 2) {
    // capannone agricolo: metà aperto con balle e pilastri, metà chiuso con la porta scorrevole
    const c = [0x9aa58e, 0xb9ab8c, 0xa9b0b3, 0x7f9179][seed % 4], R = [0x8a4436, 0x7c8589, 0x59705c][seed % 3], m = X * 0.1;
    k.wall(X, -Z, -X, -Z, 0, H, c); k.wall(X, Z, X, -Z, 0, H, c); k.wall(-X, -Z, -X, Z, 0, H, c); k.wall(m, Z, X, Z, 0, H, c); k.wall(m, -Z, m, Z, 0, H, c);
    for (const [x0, z0, x1, z1] of [[X, -Z, -X, -Z], [X, Z, X, -Z], [-X, -Z, -X, Z], [m, Z, X, Z]]) { const L = Math.hypot(x1 - x0, z1 - z0), ox = (-(z1 - z0) / L) * 0.05, oz = ((x1 - x0) / L) * 0.05; k.wall(x0 + ox, z0 + oz, x1 + ox, z1 + oz, 0, 1.5, CONC); }
    k.wall(-X, -Z + 0.1, m, -Z + 0.1, 0, H, 0x5d635a); k.wall(-X + 0.1, Z, -X + 0.1, -Z, 0, H, 0x6b7168); k.wall(m - 0.02, Z, m - 0.02, -Z, 0, H, 0x6b7168);
    k.flat((m - X) / 2, 0, X + m, d, 0.04, 0x9a9384); k.box((m - X) / 2, H - 0.6, Z - 0.2, X + m, 0.6, 0.3, c, { bottom: true });
    k.sheet([[-X, H - 0.15, -Z], [m, H - 0.15, -Z], [m, H - 0.15, Z], [-X, H - 0.15, Z]], [0, -1, 0], 0x4e534c);
    yield;
    const n = Math.max(1, Math.round((X + m) / 5)); for (let i = 0; i <= n; i++) k.box(-X + 0.2 + (i / n) * (X + m - 0.4), 0, Z - 0.2, 0.35, H, 0.35, STEEL);
    straw(k, -X * 0.45, 0, -Z * 0.35, (X + m) * 0.8, H * 0.62, d * 0.5);
    if (f) { for (let i = 0; i < n * 2; i++) bale(k, -X + 1.6 + i * 2.3 > m - 1 ? m - 1.4 : -X + 1.6 + i * 2.3, 0, Z * 0.35); for (const y of [0.5, 1]) k.box((m - X) / 2, y, Z - 0.2, X + m, 0.09, 0.07, STEEL, { bottom: true }); }
    const g = Math.min(5, (X - m) * 0.6); k.face(TILE.METAL, (X + m) / 2, 0.03, Z + 0.09, g, Math.min(4.2, H - 0.8)); k.box((X + m) / 2, Math.min(4.2, H - 0.8) + 0.05, Z + 0.1, g * 1.9, 0.14, 0.16, IRON, { bottom: true });
    roofX(k, H, w, d, d * 0.13, c, R);
  } else {
    // stalla lunga: muretto, tende, colmo aerato
    const c = 0xc9c3b2, n = Math.min(16, Math.max(3, Math.round(w / (f ? 5 : 12))));
    k.box(0, 0, 0, w, 1.1, d, c, { top: false }); k.box(0, 1.1, 0, w - 0.3, 1.5, d - 0.3, 0x2a2c28, { top: false }); k.box(0, 2.5, 0, w, H - 2.5, d, 0xe4e6e0, { top: false, bottom: true });
    for (const e of [1, -1]) { k.wall(e * X + e * 0.02, e * Z, e * X + e * 0.02, -e * Z, 0, H, c); k.face(TILE.METAL, e * (X + 0.05), 0.02, 0, Math.min(4, d * 0.35), 3, (e * Math.PI) / 2); }
    for (let i = 0; i <= n; i++) for (const e of [1, -1]) k.box((i / n - 0.5) * (w - 0.3), 0, e * (Z - 0.08), 0.25, H, 0.25, STEEL, { top: false });
    yield;
    roofX(k, H, w, d, d * 0.14, 0xd5d0c2, [0x9b4b3a, 0x8d9598, 0x8f6a52][seed % 3], 0.8); k.box(0, H + d * 0.14 - 0.1, 0, w * 0.96, 0.55, 1.5, 0x6f7578);
  }
  yield;
}
function* cascina(k: Kit, [, x, z, a, w, d, seed]: number[]): Generator<void, void> {
  k.at(x, z, a);
  // casa colonica: due piani, un pezzo di portico ad archi, camino grande sul fianco
  const H = 6, X = w / 2, Z = d / 2, f = k.fine, c = seed % 5 === 0 ? BRICK[seed % 3] : PLASTER[(seed >> 2) % 6], side = seed % 2 ? 1 : -1, n = Math.max(1, Math.floor((w * 0.42) / 2.7)), pw = n * 2.7;
  k.box(0, 0, 0, w, H, d, c, { top: false }); roofX(k, H, w, d, d * 0.2, c, 0, 0.6);
  for (const s of [1, -1]) k.wall(-s * X, s * (Z + 0.02), s * X, s * (Z + 0.02), 0, 0.55, 0xa89c88);
  k.wall(-X, Z + 0.03, X, Z + 0.03, 2.95, 3.1, 0xe4dfd2);
  const u0 = side * (X - pw / 2 - 0.4);
  for (let i = 0; i < n; i++) k.face(sub(TILE.ARCADE, 0, 0, 0.5, 1), u0 + (i - (n - 1) / 2) * 2.7, 0, Z + 0.04, 2.6, 2.85);
  yield;
  const free = w - pw - 0.8, m = -side * (X - free / 2 - 0.2); // parte senza portico: porta e finestre
  k.face(TILE.DOOR, m, 0.02, Z + 0.05, 1.15, 2.2);
  if (free > 4.4) k.windows(m, Z, 0, free, 2.6, [{ y: 1, w: 1.05, h: 1.3, tile: TILE.WIN }], 1.8);
  k.windows(0, Z, 0, w - 0.6, 2.7, [{ y: 3.8, w: 1.05, h: 1.35, tile: TILE.WIN }]);
  k.windows(0, -Z, Math.PI, w - 0.8, 3.2, [{ y: 1, w: 0.95, h: 1.2, tile: TILE.WIN }, { y: 3.8, w: 0.95, h: 1.2, tile: TILE.WIN }]);
  yield;
  k.windows(-side * X, 0, (-side * Math.PI) / 2, d - 1, 3.2, [{ y: 3.8, w: 0.95, h: 1.2, tile: TILE.WIN }]);
  const cx = side * (X + 0.35), top = H + d * 0.2 + 0.9; // camino alla veneziana, largo in cima
  k.box(cx, 0, 0, 0.8, 3, 1.9, c); k.box(cx, 3, 0, 0.7, top - 3, 0.9, c, { top: false }); k.lathe(cx, top, 0, [[0.45, 0], [0.85, 0.75], [0.85, 0.95], [0, 1.15]], 8, 0xc98f6c);
  if (f) { k.box(m + 1.6, 0, Z + 0.4, 1.4, 0.45, 0.4, WOOD); for (const [i, q] of [[0, 1], [1, 1.5]]) k.cyl(m - 1.1 - i * 0.6, 0, Z + 0.4, 0.2, 0.35, 8, 0xb5633f, 0.26 * q); }
  yield;
}
function* glasshouse(k: Kit, [, x, z, a, w, d]: number[]): Generator<void, void> {
  k.at(x, z, a);
  const n = Math.max(1, Math.round(d / (k.fine ? 5 : 16))), p = d / n, H = 3.4, R = 1.5, X = w / 2, G = TILE.GLASS;
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) * p - d / 2;
    for (const s of [1, -1]) { k.face(G, s * X, 0, c, p, H, (s * Math.PI) / 2); k.sub(0, c, (s * Math.PI) / 2, () => k.cap(sub(G, 0, 0, 1, 0.55), 0, H, X / 2, p, X, false, R)); }
    if (i % 6 === 5) yield;
  }
  for (const s of [1, -1]) {
    k.face(G, 0, 0, s * (d / 2), w, H, s > 0 ? 0 : Math.PI);
    k.sheet([[-X, H, s * d / 2], [X, H, s * d / 2], [0, H + R, s * d / 2]], [0, 0, s], 0xc9dcd6);
    if (k.fine) { k.box(s * X, H - 0.08, 0, 0.22, 0.16, d, WHITE, { bottom: true }); k.box(0, 0, s * (d / 2 + 0.03), 1.8, 2.3, 0.06, WHITE); k.face(PANE, 0, 0.05, s * (d / 2 + 0.08), 1.6, 2.1, s > 0 ? 0 : Math.PI); }
  }
  k.box(0, H + R - 0.04, 0, 0.14, 0.1, d, WHITE);
  yield;
}
function* tunnel(k: Kit, [, x, z, a, w, d]: number[]): Generator<void, void> {
  k.at(x, z, a);
  // telo teso sugli archi; H è un po' più alta dell'ingombro
  const m = k.fine ? 8 : 5, H = 2.9, P = (i: number, g = 0): [number, number] => [-Math.cos((i / m) * Math.PI) * (w / 2 + g), Math.pow(Math.sin((i / m) * Math.PI), 0.75) * (H + g)], Z = d / 2;
  const arch = (z0: number, z1: number, g: number, c: number) => { for (let i = 0; i < m; i++) { const [a0, b0] = P(i, g), [a1, b1] = P(i + 1, g), L = Math.hypot(a1 - a0, b1 - b0); k.sheet([[a0, b0, z0], [a1, b1, z0], [a1, b1, z1], [a0, b0, z1]], [-(b1 - b0) / L, (a1 - a0) / L, 0], c); } };
  arch(-Z, Z, 0, 0xe2ebe4);
  for (const s of [1, -1]) { k.sheet(Array.from({ length: m + 1 }, (_, i) => [...P(i), s * Z] as [number, number, number]), [0, 0, s], 0xd3dfd8); k.sheet([[-1.2, 0, s * (Z + 0.03)], [1.2, 0, s * (Z + 0.03)], [1.2, 2.1, s * (Z + 0.03)], [-1.2, 2.1, s * (Z + 0.03)]], [0, 0, s], 0x55684f); }
  yield;
  if (k.fine) { const n = Math.round(d / 6); for (let i = 0; i <= n; i++) { const c = (i / n - 0.5) * (d - 0.1); arch(c - 0.05, c + 0.05, 0.03, 0x8f9a94); } }
  yield;
}
function* cabina(k: Kit, [, x, z, a, w, d]: number[]): Generator<void, void> {
  k.at(x, z, a);
  // torretta elettrica: base, porta di ferro, feritoie, isolatori e tetto a punta
  const H = 7.2, c = 0xe3cfa4;
  k.box(0, 0, 0, w, H, d, c, { top: false }); k.box(0, 0, 0, w + 0.12, 0.7, d + 0.12, 0xa59c8c); k.box(0, H - 1.5, 0, w + 0.16, 0.18, d + 0.16, WHITE, { bottom: true });
  k.face(TILE.METAL, 0, 0.1, d / 2 + 0.07, Math.min(1.3, w * 0.5), 2.3); k.hip(0, H, 0, w, d, 1.1, 0, 0.3);
  if (k.fine) { for (const u of [-0.7, 0, 0.7]) { k.cyl(u * w * 0.4, H - 1, d / 2 + 0.2, 0.07, 0.3, 6, 0x7a3f2a); k.box(u * w * 0.4, H - 1.08, d / 2 + 0.12, 0.06, 0.08, 0.3, IRON, { bottom: true }); } k.sheet([[-0.2, 1.75, d / 2 + 0.1], [0.2, 1.75, d / 2 + 0.1], [0, 2.1, d / 2 + 0.1]], [0, 0, 1], YELLOW); for (const s of [1, -1]) k.box(s * (w / 2), H - 2.6, 0, 0.06, 0.5, 0.7, IRON); }
  yield;
}

// ---------- industria ----------
function* tank(k: Kit, [, x, z, R, col]: number[], H: number): Generator<void, void> {
  k.at(x, z, 0);
  const c = [0xe9e6dc, 0xd3d8d9, 0xc5ccb6, 0xe2d6bd, 0xb7c3c9][col], n = Math.max(10, Math.min(30, Math.round(R * 1.8 + 8)));
  if (R < 2.6) { k.lathe(0, 0, 0, [[R, 0], [R, H - R * 0.5], [R * 0.75, H - R * 0.12], [0, H]], n, c); k.lathe(0, H * 0.55, 0, [[R + 0.03, 0], [R + 0.03, 0.35]], n, col % 2 ? 0x2f6f9c : RED); }
  else { k.lathe(0, 0, 0, [[R, 0], [R, H], [R + 0.14, H], [R + 0.14, H + 0.22], [0, H + 0.22 + R * 0.1]], n, c); k.lathe(0, 0, 0, [[R + 0.03, 0], [R + 0.03, 0.5]], n, RUST); if (col % 2) k.lathe(0, H - 1.5, 0, [[R + 0.03, 0], [R + 0.03, 0.7]], n, [RED, 0x2f6f9c, 0x3f7a52][col % 3]); }
  yield;
  if (k.fine && R > 2.6) {
    // scala che gira attorno al serbatoio, ringhiera in cima, tubi alla base
    const m = Math.ceil(H / 1.1), st = Math.min(0.42, 1.5 / R), q = (i: number, r: number): [number, number] => [Math.sin(col + i * st) * r, Math.cos(col + i * st) * r];
    for (let i = 0; i < m; i++) { const [a, b] = q(i, R + 0.5), [e, g] = q(i + 1, R + 0.5), [a1, b1] = q(i, R + 0.92), [e1, g1] = q(i + 1, R + 0.92), y = (i / m) * H, Y = ((i + 1) / m) * H; k.beam(a, y, b, e, Y, g, 0.85, 0.07, 0x7d8488); k.beam(a1, y + 1, b1, e1, Y + 1, g1, 0.05, 0.05, 0x7d8488); if (i % 2) k.beam(a1, y, b1, a1, y + 1, b1, 0.05, 0.05, 0x7d8488); }
    yield;
    const s = Math.min(20, n); for (let i = 0; i < s; i++) { const A = (i / s) * 6.2832, B = ((i + 1) / s) * 6.2832; k.beam(Math.sin(A) * R, H + 1.2, Math.cos(A) * R, Math.sin(B) * R, H + 1.2, Math.cos(B) * R, 0.06, 0.06, 0x8d9498); k.box(Math.sin(A) * R, H + 0.2, Math.cos(A) * R, 0.06, 1, 0.06, 0x8d9498); }
  }
  yield;
}
const BAND = [0x2b5d8c, 0xa83a2c, 0x3f7a52, 0xd08a2a, 0x5a6166, 0x2f8590];
function* shed(k: Kit, b: BuildingData): Generator<void, void> {
  const [, col, lx, lz, rx, rz, docks, name] = b.cy as [string, number, number, number, number, number, number, string], H = b.h, ring = outline(b), c = BAND[col];
  for (let i = 0; i < ring.length; i++) {
    const A = ring[i], B = ring[(i + 1) % ring.length], f = frame(B[0], B[1], A[0], A[1]), W = f.w; if (W < 0.6) continue;
    go(k, f); k.wall(-W / 2, 0.1, W / 2, 0.1, H - 0.95, H + 0.4, c); k.wall(W / 2, -0.15, -W / 2, -0.15, H - 0.1, H + 0.4, CONC); k.wall(-W / 2, 0.06, W / 2, 0.06, 0, 0.6, 0x8b887f);
    // pilastri prefabbricati
    if (k.fine && W > 9) { const n = Math.round(W / 9); for (let j = 0; j <= n; j++) k.box((j / n - 0.5) * (W - 0.5), 0, 0.08, 0.5, H - 0.95, 0.24, CONC, { top: false }); }
    if (i % 4 === 3) yield;
  }
  yield;
  // tetto a denti di sega (solo piante rettangolari)
  if (ring.length === 4 && col % 3 === 0) {
    const f = frame(ring[1][0], ring[1][1], ring[0][0], ring[0][1]), D = Math.hypot(ring[2][0] - ring[1][0], ring[2][1] - ring[1][1]), n = Math.min(7, Math.floor(D / 8));
    if (f.w > 14 && n > 1) { go(k, f); for (let i = 0; i < n; i++) k.sub(0, -0.6 - (i / n) * (D - 1.2), 0, () => { const p = (D - 1.2) / n; k.shed(f.w - 1, p, H, 2.1, 0x9a9488); k.wall(-f.w / 2 + 0.5, 0, f.w / 2 - 0.5, 0, H, H + 2.1, CONC); const m = k.fine ? Math.max(1, Math.round(f.w / 7)) : 1; for (let j = 0; j < m; j++) k.face(TILE.IND, ((j + 0.5) / m - 0.5) * (f.w - 1), H + 0.35, 0.04, (f.w - 1) / m - 0.5, 1.5); }); }
    yield;
  }
  if (lx === undefined) return;
  const f = frame(lx, lz, rx, rz); go(k, f);
  for (let i = 0; i < docks; i++) {
    const u = ((i + 0.5) / docks - 0.5) * f.w, h = Math.min(3.7, H - 2.6);
    k.box(u, 0, 0.06, 4, h + 0.35, 0.2, 0x3a3e42); k.face(sub(TILE.METAL, 0, 0, 0.5, 1), u, 0.05, 0.18, 3.3, h);
    if (k.fine) { for (const s of [-1, 1]) { k.box(u + s * 1.75, 0, 0.3, 0.2, 1, 0.35, YELLOW); k.box(u + s * 1.75, 0.35, 0.3, 0.21, 0.25, 0.36, 0x1c1c1c); } k.box(u, h + 0.4, 0.75, 4.2, 0.16, 1.4, c, { bottom: true }); }
  }
  if (name) { const w = Math.min(10, f.w * 0.55); k.box(0, H - 0.75, 0.16, w + 0.5, w * 0.1875 + 0.35, 0.22, WHITE, { bottom: true }); }
  yield;
}
const shedSign = (b: BuildingData): Sign | null => { const [, , lx, lz, rx, rz, , name] = b.cy as [string, number, number, number, number, number, number, string]; if (!name) return null; const f = frame(lx, lz, rx, rz), w = Math.min(10, f.w * 0.55), [x, z] = f.p(0, 0.29); return { text: name, bg: '#f2f0ea', fg: '#' + BAND[(b.cy as number[])[1]].toString(16).padStart(6, '0'), font: SANS, x, y: b.h - 0.58, z, a: f.a, w }; };
function* building(k: Kit, b: BuildingData): Generator<void, void> {
  // cantiere: solai, pilastri, ponteggio col telo al piano terra
  const ring = outline(b), n = b.l, under = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []); k.at(0, 0, 0);
  for (let f = 1; f <= n; f++) { k.prism(ring.map((p) => [p[0], p[1]]), f * 3.1 - 0.28, 0.28, 0xb9b5aa); for (const t of under) k.sheet(t.map((i) => [ring[i][0], f * 3.1 - 0.29, ring[i][1]]), [0, -1, 0], 0x8a867c); }
  yield;
  for (let i = 0; i < ring.length; i++) {
    const A = ring[i], B = ring[(i + 1) % ring.length], f = frame(B[0], B[1], A[0], A[1]), m = Math.max(1, Math.round(f.w / 5)); go(k, f);
    for (let j = 0; j < m; j++) { const u = (j / m - 0.5) * f.w + 0.3; k.box(u, 0, -0.3, 0.4, n * 3.1, 0.4, 0xa9a598, { top: false }); if (k.fine) for (const q of [-0.1, 0.1]) k.box(u + q, n * 3.1, -0.3, 0.03, 0.8, 0.03, RUST); }
    // telo verde e assi: si capisce che lì non si entra
    k.wall(-f.w / 2, 0.06, f.w / 2, 0.06, 0, 2.2, i % 2 ? 0x3f7a4f : 0x4a8a58); k.wall(f.w / 2, -0.02, -f.w / 2, -0.02, 0, 2.2, 0x35623f);
    if (i === 0) { const s = Math.max(2, Math.round(f.w / 2.6)); for (let j = 0; j <= s; j++) for (const v of [0.35, 1.15]) k.box((j / s - 0.5) * f.w, 0, v, 0.07, n * 3.1 + 0.8, 0.07, 0x8d9498, { top: false }); for (let y = 1; y <= n; y++) { k.box(0, y * 3.1 - 1, 0.75, f.w, 0.07, 0.8, 0x9a7a4a, { bottom: true }); k.box(0, y * 3.1, 1.15, f.w, 0.06, 0.05, 0x8d9498, { bottom: true }); } }
    yield;
  }
}

// ---------- oggetti ----------
const THINGS: Record<string, Draw> = {
  *rimorchio(k, [, , , , c]) {
    crate(k, 0, 1.15, 0, c, true); k.box(0, 0.95, 0, 1.2, 0.2, 12, IRON, { bottom: true });
    for (const z of [-4.6, -3.3, -2]) { for (const s of [-1, 1]) wheel(k, s * 0.95, z, 0.5, 0.5, 0x9a9fa3); }
    for (const s of [-1, 1]) k.box(s * 0.8, 0, 3.6, 0.14, 0.95, 0.14, STEEL); yield;
  },
  *container(k, [, , , , h, seed]) {
    for (const [r, z] of [[0, -1.32], [1, 1.32]]) { const n = Math.max(1, Math.min(4, h - ((seed >> r) & 1) + (r ? 0 : 0))); for (let y = 0; y < n; y++) crate(k, 0, y * 2.6 + 0.02, z, (seed >> (y + r * 2)) + y + r); yield; }
  },
  *gruporto(k, [, , , , v]) {
    // gru di banchina: portale su ruote, braccio sopra l'acqua, torre coi tiranti, cabina e cavi
    const c = [0x2b5d8c, 0xb8402f, 0xd9a427][v], Y = 23;
    for (const x of [-5.6, 5.6]) for (const z of [-5.6, 5.6]) { k.box(x, 1.4, z, 1, Y - 1.4, 1, c); k.box(x, 0.35, z, 2.6, 1.1, 0.9, IRON, { bottom: true }); if (k.fine) for (const q of [-0.8, 0.8]) k.pipe(x + q, z - 0.3, x + q, z + 0.3, 0.38, 0.38, 8, 0x55595c); }
    for (const z of [-5.6, 5.6]) { k.box(0, Y, z, 12.2, 1.4, 1.2, c, { bottom: true }); k.box(0, 9, z, 10.4, 0.8, 0.6, c, { bottom: true }); }
    for (const x of [-5.6, 5.6]) { k.box(x, Y, 0, 1.1, 1.4, 12, c, { bottom: true }); k.beam(x, 9.4, -5.6, x, Y, 5.6, 0.45, 0.45, c); k.box(x, 9, 0, 0.6, 0.8, 10.4, c, { bottom: true }); }
    yield;
    for (const x of [-1.6, 1.6]) { k.box(x, Y + 1.5, 9, 0.7, 1.4, 52, c, { bottom: true }); for (const z of [-5.6, 5.6]) k.beam(x * 2.6, Y + 1.4, z, x * 0.4, Y + 15, 2, 0.5, 0.5, c); k.beam(x * 0.4, Y + 15, 2, x, Y + 2.8, 31, 0.16, 0.16, IRON); k.beam(x * 0.4, Y + 15, 2, x, Y + 2.8, 17, 0.16, 0.16, IRON); k.beam(x * 0.4, Y + 15, 2, x, Y + 2.8, -15, 0.16, 0.16, IRON); }
    for (let z = -16; z <= 34; z += k.fine ? 5 : 12.5) k.box(0, Y + 1.7, z, 3.2, 0.5, 0.4, c, { bottom: true });
    k.box(0, Y + 2.9, -10, 4.6, 3.2, 6.5, WHITE); k.box(0, Y + 15, 2, 2.6, 0.6, 0.8, c, { bottom: true });
    yield;
    const t = [14, 22, 5][v]; k.box(0, Y + 0.9, t, 3.6, 0.6, 2.4, IRON, { bottom: true }); k.box(2.6, Y - 1.9, t - 2.4, 1.7, 2.1, 1.9, 0x33424c, { bottom: true });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.beam(x, Y + 0.9, t + z * 0.8, x, 12.8, t + z * 0.8, 0.05, 0.05, IRON);
    k.box(0, 12.4, t, 12, 0.4, 2.2, YELLOW, { bottom: true }); if (v !== 2) crate(k, 0, 9.8, t, v + 2); yield;
  },
  *grutorre(k, [, , , , H, J]) {
    const s = 0.75, c = YELLOW, m = Math.round(H / 2.6);
    k.box(0, 0, 0, 4.6, 0.9, 4.6, CONC); for (const x of [-1.5, 1.5]) k.box(x, 0.9, 0, 1, 0.9, 3.6, 0xa29e92);
    for (const x of [-s, s]) for (const z of [-s, s]) k.box(x, 0.9, z, 0.2, H, 0.2, c);
    for (let i = 0; i < m; i++) { const y = 0.9 + (i / m) * H, Y = 0.9 + ((i + 1) / m) * H, q = i % 2 ? 1 : -1; for (const e of [-s, s]) { k.beam(-s * q, y, e, s * q, Y, e, 0.1, 0.1, c); k.beam(e, y, -s * q, e, Y, s * q, 0.1, 0.1, c); } if (i % 8 === 7) yield; }
    yield;
    const T = H + 0.9, n = k.fine ? Math.round(J / 2) : Math.round(J / 5);
    k.box(0, T, 0, 1.9, 0.7, 1.9, IRON); k.box(1.5, T - 0.4, 0.6, 1.2, 2, 1.5, 0x33424c, { bottom: true }); k.box(0, T + 0.7, 0, 0.9, 6, 0.9, c);
    for (const x of [-0.6, 0.6]) k.box(x, T + 0.9, J / 2, 0.16, 0.16, J, c, { bottom: true }); k.box(0, T + 2.1, J / 2, 0.16, 0.16, J - 1, c, { bottom: true });
    for (let i = 0; i < n; i++) { const z = (i / n) * J + 0.5, Z = ((i + 1) / n) * J, q = i % 2 ? 1 : -1; k.beam(-0.6 * q, T + 1, z, 0, T + 2.1, Z, 0.08, 0.08, c); k.beam(0.6 * q, T + 1, z, 0, T + 2.1, Z, 0.08, 0.08, c); }
    k.box(0, T + 0.9, -5.5, 1.3, 0.25, 11, c, { bottom: true }); k.box(0, T - 1.2, -9.8, 1.5, 2.2, 1.8, CONC, { bottom: true });
    k.beam(0, T + 6.7, 0, 0, T + 2.2, J * 0.7, 0.09, 0.09, IRON); k.beam(0, T + 6.7, 0, 0, T + 1.1, -9.5, 0.09, 0.09, IRON);
    const h = J * 0.55; k.box(0, T + 0.6, h, 1.1, 0.3, 1.1, IRON, { bottom: true }); for (const x of [-0.2, 0.2]) k.beam(x, T + 0.6, h, x, 9, h, 0.04, 0.04, IRON); k.box(0, 8.4, h, 0.5, 0.7, 0.3, RED, { bottom: true }); yield;
  },
  *cumulo(k, [, , , a, r]) { k.lathe(0, 0, 0, [[r, 0], [r * 0.78, r * 0.26], [r * 0.4, r * 0.52], [0, r * 0.62]], 11, a > 3 ? 0x8a6a48 : 0xb0a88f); yield; },
  *impianto(k, [, , , , seed]) {
    // colonne di distillazione, traliccio coi ripiani, serbatoi coricati, tubi
    const G = 0xb9c0c2, P = [0xc9ccc8, 0xa9b2b6, 0xd9d3c2][seed % 3], f = k.fine;
    k.box(0, 0, 0, 32, 0.25, 18, 0xa5a197);
    [[-12, -4, 1.6, 24], [-7.5, -5, 1.15, 18], [-11.5, 3.6, 1.35, 14]].forEach(([x, z, r, h], i) => {
      k.lathe(x, 0.25, z, [[r * 1.15, 0], [r * 1.15, 1.2], [r, 1.6], [r, h], [r * 0.6, h + r * 0.6], [0, h + r * 0.75]], 14, P);
      for (let y = 6; y < h; y += f ? 4 : 9) { k.lathe(x, y, z, [[r, 0], [r + 0.95, 0], [r + 0.95, 0.14], [r, 0.14]], 12, 0x6f767a); if (f) k.lathe(x, y + 1, z, [[r + 0.95, 0], [r + 0.95, 0.07]], 12, YELLOW); }
      k.beam(x + r + 0.3, 0.25, z, x + r + 0.3, h, z, 0.35, 0.35, [0x7d8a5a, RUST, G][i]);
    });
    yield;
    for (const x of [-2.5, 4.5]) for (const z of [-6.5, -0.5]) k.box(x, 0.25, z, 0.45, 15, 0.45, 0x7a8286);
    for (const y of [4.5, 9, 13.5]) { k.box(1, y, -3.5, 8, 0.22, 7, 0x8d9498, { bottom: true }); k.cyl(-0.4, y + 0.22, -4.6, 0.9, 2.2, 10, P); k.box(2.8, y + 0.22, -2.6, 2, 1.5, 1.6, [0x3f7a52, 0x2b5d8c, RUST][Math.round(y / 4.5) - 1]); if (f) for (const [x0, z0, x1, z1] of [[-3, 0, 5, 0], [-3, -7, 5, -7], [5, -7, 5, 0], [-3, -7, -3, 0]]) { k.beam(x0, y + 1.2, z0, x1, y + 1.2, z1, 0.06, 0.06, YELLOW); k.beam(x0, y + 0.7, z0, x1, y + 0.7, z1, 0.05, 0.05, YELLOW); } }
    if (f) for (let i = 0; i < 3; i++) k.beam(i % 2 ? 4.4 : -2.4, 0.4 + i * 4.5, 0.6, i % 2 ? -2.4 : 4.4, 4.6 + i * 4.5, 0.6, 0.8, 0.1, 0x8d9498);
    yield;
    for (const z of [-5.5, -1, 3.5]) { k.pipe(8, z, 15, z, 2.6, 1.35, 12, P); for (const x of [9.3, 13.7]) k.box(x, 0.25, z, 0.5, 1.4, 1.9, CONC); }
    for (const [z, y, c] of [[6.2, 5.4, G], [6.7, 5.4, 0x7d8a5a], [7.3, 5.4, RUST], [6.5, 6.1, YELLOW]]) k.pipe(-15.5, z, 15.5, z, y, 0.2, 7, c, false);
    for (let x = -15; x <= 15; x += 7.5) { for (const z of [5.9, 7.6]) k.box(x, 0.25, z, 0.28, 5.6, 0.28, 0x7a8286); k.box(x, 5, 6.75, 0.28, 0.25, 2, 0x7a8286, { bottom: true }); }
    yield;
  },
  *ciminiera(k, [, , , , H]) {
    k.box(0, 0, 0, 6, 0.6, 6, CONC); const n = 7; for (let i = 0; i < n; i++) { const r = (t: number) => 2.4 - 1.1 * t; k.lathe(0, 0.6, 0, [[r(i / n), (i / n) * H], [r((i + 1) / n), ((i + 1) / n) * H]], 16, i < n - 4 ? 0xc9c4b8 : (n - i) % 2 ? RED : WHITE); }
    k.lathe(0, H + 0.6, 0, [[1.3, 0], [1, 0], [1, -1.5]], 16, 0x2c2a28); yield;
    for (const t of [0.45, 0.8]) { const r = 2.4 - 1.1 * t; k.lathe(0, H * t, 0, [[r, 0], [r + 1, 0], [r + 1, 0.15], [r, 0.15]], 14, 0x6f767a); if (k.fine) k.lathe(0, H * t + 1, 0, [[r + 1, 0], [r + 1, 0.08]], 14, YELLOW); }
    k.beam(0, 0.6, 2.6, 0, H, 1.5, 0.5, 0.12, 0x6f767a); yield;
  },
  *tubi(k, [, , , , L]) {
    const n = 6; for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * (L - 1); for (const z of [-1.5, 1.5]) k.box(x, 0, z, 0.3, 6.2, 0.3, 0x7a8286); k.box(x, 4.6, 0, 0.3, 0.28, 3.3, 0x7a8286, { bottom: true }); k.box(x, 5.9, 0, 0.3, 0.28, 3.3, 0x7a8286, { bottom: true }); }
    for (const [z, y, r, c] of [[-1.1, 5.1, 0.22, STEEL], [-0.5, 5.05, 0.17, RUST], [0.1, 5.15, 0.27, 0xd9d5c8], [0.9, 5.1, 0.22, 0x7d8a5a], [-0.7, 6.45, 0.27, STEEL], [0.2, 6.38, 0.2, YELLOW], [0.95, 6.4, 0.22, 0xd9d5c8]]) k.pipe(-L / 2, z, L / 2, z, y, r, 7, c); yield;
  },
  *traliccio(k) {
    const G = 0x8f979b, W = (y: number) => (y < 20 ? 2.7 - 1.9 * (y / 20) : 0.8 - 0.35 * ((y - 20) / 10)), lv = k.fine ? [0, 5, 9.5, 13.5, 17, 20, 23, 26, 30] : [0, 10, 20, 30];
    for (const x of [-1, 1]) for (const z of [-1, 1]) { k.beam(x * 2.7, 0, z * 2.7, x * 0.8, 20, z * 0.8, 0.17, 0.17, G); k.beam(x * 0.8, 20, z * 0.8, x * 0.45, 30, z * 0.45, 0.14, 0.14, G); k.box(x * 2.7, 0, z * 2.7, 0.7, 0.35, 0.7, CONC); }
    yield;
    for (let i = 0; i + 1 < lv.length; i++) { const a = W(lv[i]), b = W(lv[i + 1]); for (const s of [-1, 1]) { k.beam(-a, lv[i], s * a, b, lv[i + 1], s * b, 0.08, 0.08, G); k.beam(s * a, lv[i], a, s * b, lv[i + 1], -b, 0.08, 0.08, G); if (k.fine) { k.beam(a, lv[i], s * a, -b, lv[i + 1], s * b, 0.08, 0.08, G); k.beam(s * a, lv[i], -a, s * b, lv[i + 1], b, 0.08, 0.08, G); } } }
    yield;
    for (const [y, w] of ARMS) for (const s of [-1, 1]) { for (const z of [-0.5, 0.5]) k.beam(s * 0.5, y, z, s * w, y, 0, 0.1, 0.1, G); k.beam(s * 0.4, y + 1.5, 0, s * w, y, 0, 0.1, 0.1, G); k.beam(s * w, y, 0, s * w, y - 1.5, 0, 0.14, 0.14, 0x5d4a3c); }
    k.beam(0, 30, 0, 0, 32, 0, 0.1, 0.1, G); yield;
  },
  *filo(k, [, x0, z0, a0, x1, z1, a1, s, e, n]) {
    // sette cavi appesi ai bracci, con la pancia in mezzo alla campata
    k.at(0, 0, 0); const h = k.fine ? 0.035 : 0.06;
    for (const [w, y, sag] of [...ARMS.flatMap(([Y, W]) => [[W, Y - 1.5, 4.5], [-W, Y - 1.5, 4.5]]), [0, 32, 3]]) {
      const A = at(x0, z0, a0).p(w, 0), B = at(x1, z1, a1).p(w, 0), P = (i: number): [number, number, number] => { const t = i / n; return [A[0] + (B[0] - A[0]) * t, y - sag * 4 * t * (1 - t), A[1] + (B[1] - A[1]) * t]; }, L = Math.hypot(B[0] - A[0], B[1] - A[1]), N: [number, number, number] = [(B[1] - A[1]) / L, 0, -(B[0] - A[0]) / L];
      for (let i = s; i < e; i += 2) { const p = P(i), q = P(Math.min(e, i + 2)); k.sheet([[p[0], p[1] - h, p[2]], [q[0], q[1] - h, q[2]], [q[0], q[1] + h, q[2]], [p[0], p[1] + h, p[2]]], N, 0x2b2e31); }
    }
    yield;
  },
  *segnale(k, [, , , , v]) {
    k.cyl(0, 0, 0, 0.035, v === 2 ? 3 : 2.5, 6, STEEL); const y = v === 2 ? 2.6 : 2.15;
    if (v === 0) { plate(k, 0, y, 0.045, 0.43, 8, Math.PI / 8, WHITE); plate(k, 0, y, 0.055, 0.39, 8, Math.PI / 8, 0xc01c22); k.face(crop(TILE.ROAD, 6, 38, 122, 92), 0, y - 0.15, 0.065, 0.66, 0.3); }
    else { plate(k, 0, y, 0.045, 0.5, 3, Math.PI, 0xc01c22); plate(k, 0, y, 0.055, 0.31, 3, Math.PI, WHITE); }
    if (v === 2) { plate(k, 0, 1.75, 0.045, 0.36, 14, 0, 0x1d57a8); if (k.fine) k.face(TURN, 0, 1.5, 0.055, 0.5, 0.5); } yield;
  },
  *paese(k) { for (const x of [-0.85, 0.85]) k.cyl(x, 0, -0.05, 0.04, 2.35, 6, STEEL); k.box(0, 1.65, 0, 2.15, 0.62, 0.05, 0x17181a, { bottom: true }); k.box(0, 1.69, 0.01, 2.07, 0.54, 0.05, 0xf4f4f0, { bottom: true }); yield; },
  *fermata(k) {
    const C = 0x2f3b40;
    for (const x of [-1.95, 1.95]) for (const z of [-0.6, 0.55]) k.box(x, 0, z, 0.09, 2.5, 0.09, C); k.box(0, 2.48, 0.05, 4.4, 0.14, 1.7, C, { bottom: true }); k.box(0, 2.36, 0.88, 4.4, 0.34, 0.06, 0x1f5f9c, { bottom: true });
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) k.face(PANE, (i - 1) * 1.28, 0.25, -0.6 + s * 0.012, 1.24, 2.05, s > 0 ? 0 : Math.PI);
    for (const s of [1, -1]) k.face(lit(PANEL, 4), -1.95 + s * 0.055, 0.45, -0.02, 0.95, 1.6, (s * Math.PI) / 2);
    k.box(-1.95, 0.35, -0.02, 0.1, 1.8, 1.05, C); k.box(0.3, 0.42, -0.35, 2.6, 0.07, 0.4, 0x8a5a36, { bottom: true });
    if (k.fine) { for (const x of [-0.7, 1.3]) k.box(x, 0, -0.35, 0.07, 0.42, 0.35, C); for (const [y, c] of [[1.45, 0xd8402f], [0.95, 0x2f7fb0], [0.6, 0x26282a]]) for (const s of [1, -1]) k.box(-1.95 + s * 0.06, y, -0.02, 0.02, 0.28, 0.7, c); k.cyl(2.6, 0, 0.6, 0.12, 0.75, 8, 0x3f6b4a); }
    k.cyl(-2.35, 0, 0.75, 0.04, 2.9, 6, STEEL); for (const s of [1, -1]) k.face(BUS, -2.35, 2.3, 0.75 + s * 0.05, 0.55, 0.55, s > 0 ? 0 : Math.PI); yield;
  },
  *edicola(k) {
    const G = 0x39765a, D = 0x2a5743;
    k.box(0, 0, -0.2, 3.3, 2.6, 2, G, { top: false }); k.box(0, 0, -0.2, 3.4, 0.35, 2.1, D); k.box(0, 2.55, 0, 3.9, 0.18, 3, D, { bottom: true }); k.sub(0, 0, 0, () => { k.box(0, 2.73, -0.1, 3.5, 0.5, 2.3, G); k.box(0, 3.23, -0.1, 2.6, 0.18, 1.5, D); });
    k.box(0, 0.35, 0.95, 2.9, 0.6, 0.35, 0x5a3b26); k.cap(PRESS, 0, 0.96, 0.95, 2.9, 0.33);
    k.face(lit(PRESS, 4), 0, 1.02, 0.815, 2.9, 1.35); yield;
    for (const s of [1, -1]) { k.face(lit(PRESS, 4), s * 1.665, 0.6, -0.2, 1.7, 1.7, (s * Math.PI) / 2); if (k.fine) { k.box(s * 1.55, 0, 1.35, 0.5, 1.1, 0.06, G); k.face(PRESS, s * 1.55, 0.3, 1.385, 0.44, 0.75); } }
    k.face(PLANKS, 0, 0.05, -1.215, 0.9, 2.1, Math.PI); yield;
  },
  *pontile(k, [, , , , L]) {
    const n = k.fine ? Math.round((L + 1.6) / 0.42) : 1, p = (L + 1.6) / n;
    for (let i = 0; i < n; i++) k.flat(0, -1.5 + (i + 0.5) * p, 2.5, p - (k.fine ? 0.03 : 0), 0.05, [0x8f7350, 0x836848, 0x9a7d58][(i * 5) % 3]);
    for (const s of [-1, 1]) k.box(s * 1.2, -0.28, L / 2 - 0.3, 0.12, 0.3, L + 1.6, 0x5e4a34, { bottom: true }); k.box(0, -0.28, L + 0.06, 2.5, 0.3, 0.1, 0x5e4a34);
    for (let z = 0.6; z < L; z += 2.2) for (const s of [-1, 1]) k.cyl(s * 1.2, -2, z, 0.12, 2.75, 7, 0x5a4631);
    yield;
    // paline da ormeggio a strisce
    for (const s of [-1, 1]) { const x = s * 1.9; k.cyl(x, -2, L - 0.4, 0.1, 4.9, 8, 0xe9e4d8); if (k.fine) for (let y = 0.2; y < 2.7; y += 0.6) k.cyl(x, y, L - 0.4, 0.106, 0.3, 8, 0x2b5d8c); k.ball(x, 2.95, L - 0.4, 0.14, YELLOW, 0.14, 7); } yield;
  },
  *carro(k) {
    for (const s of [-1, 1]) for (const z of [-1.5, 1.5]) wheel(k, s * 0.9, z, 0.42, 0.28, 0x9a3a2c); k.box(0, 0.8, 0, 2.2, 0.16, 5, 0x9a3a2c, { bottom: true }); k.beam(0, 0.6, 2.4, 0, 0.35, 3.1, 0.1, 0.1, IRON);
    for (const [x, z, w, d] of [[0, 2.45, 2.2, 0.08], [0, -2.45, 2.2, 0.08], [1.06, 0, 0.08, 5], [-1.06, 0, 0.08, 5]]) k.box(x, 0.96, z, w, 0.45, d, WOOD); straw(k, 0, 0.96, -0.2, 1.95, 1.35, 4.1); yield;
  },
  *balle(k, [, , , , v]) {
    if (v) { for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) { for (const z of [-0.8, 0.8]) bale(k, x, 0, z); } yield; for (const x of [-1.95, -0.65, 0.65]) bale(k, x, 1.25, 0); }
    else { straw(k, 0, 0, 0, 7.2, 1.3, 3.6); straw(k, -0.5, 1.3, 0, 5.8, 1.2, 2.6); straw(k, -0.9, 2.5, 0, 3, 1.1, 1.4); } yield;
  },
  *balla(k) { bale(k, 0, 0, 0); yield; },
  *silos(k, [, , , , v]) {
    if (v === 1) { for (const x of [-2.4, 2.4]) { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(x + a * 1.05, 0, b * 1.05, 0.14, 2.6, 0.14, STEEL); k.lathe(x, 1, 0, [[0.2, 0], [1.6, 1.6], [1.6, 7], [0.3, 8], [0, 8.1]], 14, 0xc9cfd1); if (k.fine) for (const y of [3.6, 5, 6.4]) k.lathe(x, y, 0, [[1.63, 0], [1.63, 0.1]], 14, 0x8d9498); } k.beam(-2.4, 9, 0, 2.4, 9, 0, 0.5, 0.12, 0x8d9498); }
    else { const c = v ? 0xc9c2b0 : 0xd9d5c8; for (const [x, h] of [[-2.3, 11], [2.3, v ? 9 : 11]]) { k.lathe(x, 0, 0, [[2.05, 0], [2.05, h], [1.5, h + 0.9], [0, h + 1.3]], 16, c); if (k.fine) for (let y = 1.6; y < h; y += 1.6) k.lathe(x, y, 0, [[2.08, 0], [2.08, 0.1]], 16, 0x9a968a); k.box(x, 0.8, 2.08, 0.6, h - 0.8, 0.3, STEEL); } } yield;
  },
};
/** bracci dei tralicci: quota e mezza larghezza */
const ARMS: [number, number][] = [[20.5, 5.2], [24.5, 6.4], [28.3, 4.4]];

const BUILT: Record<string, (k: Kit, t: number[], b: BuildingData) => Generator<void, void>> = { tank: (k, t, b) => tank(k, t, b.h), barn: (k, t, b) => barn(k, t, b.h), cascina, serra: glasshouse, tunnel, cabina, cantiere: (k, _t, b) => building(k, b) };

export function countryMarks(key: string, d: CountryData): Landmark[] {
  const out: Landmark[] = [], add = (build: Landmark['build']) => out.push({ key, build });
  for (const b of d.buildings) { if (!b.cy) continue; const t = b.cy[0] as string; if (t === 'cap') { if (!b.st) add((k) => shed(k, b)); } else if (b.st === 'camp') add((k) => BUILT[t](k, b.cy as number[], b)); }
  for (const t of d.ct ?? []) if (t[0] !== 'trattore') add((k) => { const n = t as number[]; k.at(n[1], n[2], n[3]); return THINGS[t[0]](k, n); });
  return out;
}
export function countrySigns(d: CountryData): Sign[] {
  const out: Sign[] = [];
  for (const b of d.buildings) if (b.cy?.[0] === 'cap' && !b.st) { const s = shedSign(b); if (s) out.push(s); }
  for (const t of d.ct ?? []) {
    const [k, x, z, a, n] = t as [string, number, number, number, string], f = at(x, z, a), put = (u: number, v: number, y: number, w: number, text: string, bg: string, fg: string) => { const [X, Z] = f.p(u, v); out.push({ text, bg, fg, font: SANS, x: X, y, z: Z, a, w }); };
    if (k === 'paese') put(0, 0.045, 1.78, 1.95, n, '#f4f4f0', '#17181a');
    else if (k === 'fermata') put(0, 0.92, 2.38, 1.7, n, '#1f5f9c', '#ffffff');
    else if (k === 'edicola') put(0, 1.52, 2.6, 1.9, 'EDICOLA', '#2a5743', '#f7e3a0');
  }
  return out;
}

/** ostacoli (pezzi corti: si cercano dal primo vertice entro 5 m) e filari */
/** un angolo di a cade dentro b */
const hits = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i += 2) if (pointInPoly(a[i], a[i + 1], b)) return true; return false; };
export function dressCountry(P: Props, d: CountryData) {
  for (const t of d.ct ?? []) {
    const n = t as number[], f = at(n[1], n[2], n[3]), box = (u: number, v: number, w: number, e: number) => P.solids.push(solid(f, u, v, w, e)), disc = (u: number, v: number, r: number) => P.solids.push(round(...f.p(u, v), r));
    switch (t[0]) {
      case 'rimorchio': for (const v of [-4, 0, 4]) box(0, v, 2.5, 4.1); break;
      case 'container': for (const u of [-4, 0, 4]) box(u, 0, 4.1, 5.1); break;
      case 'gruporto': for (const u of [-5.6, 5.6]) for (const v of [-5.6, 5.6]) box(u, v, 2.6, 1.1); break;
      case 'grutorre': box(0, 0, 4.6, 4.6); break;
      case 'cumulo': disc(0, 0, n[4] * 0.85); break;
      case 'impianto': for (let u = -13.5; u <= 13.5; u += 4.5) for (const v of [-6.75, -2.25, 2.25, 6.75]) box(u, v, 4.6, 4.5); break;
      case 'ciminiera': box(0, 0, 6, 6); break;
      case 'tubi': for (let i = 0; i <= 6; i++) for (const v of [-1.5, 1.5]) box((i / 6 - 0.5) * (n[4] - 1), v, 0.35, 0.35); break;
      case 'traliccio': for (const u of [-2.7, 2.7]) for (const v of [-2.7, 2.7]) box(u, v, 0.7, 0.7); break;
      case 'segnale': disc(0, 0, 0.1); break;
      case 'paese': for (const u of [-0.85, 0.85]) disc(u, -0.05, 0.1); break;
      case 'fermata': box(0, -0.5, 4, 0.4); box(-1.95, 0, 0.2, 1.2); box(1.95, 0.55, 0.15, 0.15); disc(-2.35, 0.75, 0.1); break;
      case 'edicola': box(0, 0.1, 3.4, 2.5); break;
      case 'pontile': for (let z = 0.6; z < n[4]; z += 2.2) for (const u of [-1.2, 1.2]) disc(u, z, 0.14); break;
      // veicolo vero parcheggiato: si ruba come le auto
      case 'trattore': {
        const q = solid(f, 0, 0, TRACTOR.W, TRACTOR.L);
        if (P.solids.some((s) => hits(s, q) || hits(q, s))) break; // c'è già un'auto o un lampione
        P.cars.push(n[1], n[2], n[3], n[4], PARKED.indexOf(TRACTOR)); P.solids.push(q); P.carSolids.push(q); break; }
      case 'carro': box(0, 0, 2.2, 5); break;
      case 'balle': for (const u of [-1.8, 1.8]) box(u, 0, 3.6, n[4] ? 3 : 3.6); break;
      case 'balla': box(0, 0, 1.3, 1.45); low(P.solids[P.solids.length - 1], 1.25); break;
      case 'silos': for (const u of [-2.35, 2.35]) disc(u, 0, n[4] === 1 ? 1.6 : 2.1); break;
    }
  }
  const v = d.vy ?? [];
  for (let i = 0; i < v.length; i += 5) {
    const [x, z, a, n, kind] = v.slice(i, i + 5), s = [1, 1.5, 0.62][kind], L = 8 * s, c = Math.cos(a), e = -Math.sin(a), w = 0.3 * s;
    for (let j = 0; j < n; j++) {
      const X = x + c * j * L, Z = z + e * j * L, p = (u: number, q: number) => [X + c * u - e * q, Z + e * u + c * q];
      P.vines.push(X, Z, a, s);
      // il primo vertice è a metà, così il pezzo si trova da tutti e due i capi
      for (const m of L > 9 ? [-L / 4, L / 4] : [0]) { const h = L > 9 ? L / 4 : L / 2; P.solids.push([...p(m, w), ...p(m + h, w), ...p(m + h, -w), ...p(m - h, -w), ...p(m - h, w)]); }
    }
  }
}
