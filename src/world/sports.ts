// Stadio, campi da calcio, calcetto, basket e tennis, piscina, skatepark e parchi giochi, coi pezzi di kit.ts.
// I posti li sceglie tools/sports.ts (`sp` nei blocchi); qui ci sono il disegno, gli ostacoli e le decorazioni attorno.
// Sistema locale di ogni impianto: origine al centro, x lungo il lato lungo.
import { low } from './collide';
import { Kit, frame, go, lit, round, solid, type Frame } from './kit';
import { TILE, tileUV } from './facade';
import type { BuildingData } from './buildings';
import type { Props } from './props';
import { WATER_Y } from './terrain';

export interface Sport { t: string; x: number; z: number; a: number; w: number; d: number; v: number }
type P2 = [number, number];
type Box = [number, number, number, number]; // x, z, larghezza, profondità

const WHITE = 0xf6f5f0, STEEL = 0xaeb4b6, IRON = 0x2c2f31, CONC = 0xbdbbb3, WIRE = 0x7d8884, GREEN = 0x3f7a4c, BLUE = 0x2f78bd, RED = 0xd0413a, YEL = 0xf0b92e;
const at = (s: Sport): Frame => ({ x: s.x, z: s.z, w: s.w, a: s.a, p: (u, v) => [s.x + u * Math.cos(s.a) + v * Math.sin(s.a), s.z - u * Math.sin(s.a) + v * Math.cos(s.a)] });

// ---------- righe a terra ----------
const Y = 0.05, L = 0.075; // quota del fondo e delle righe
/** riga dritta parallela agli assi */
const line = (k: Kit, x0: number, z0: number, x1: number, z1: number, w = 0.12, c = WHITE, y = L) => k.flat((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) + w, Math.abs(z1 - z0) + w, y, c);
const rect = (k: Kit, x0: number, z0: number, x1: number, z1: number, w = 0.12, c = WHITE, y = L) => { line(k, x0, z0, x1, z0, w, c, y); line(k, x0, z1, x1, z1, w, c, y); line(k, x0, z0, x0, z1, w, c, y); line(k, x1, z0, x1, z1, w, c, y); };
/** arco da a0 a a1 (0 verso +x, quarto di giro verso +z) */
function arc(k: Kit, x: number, z: number, r: number, a0: number, a1: number, w = 0.12, c = WHITE, y = L) {
  const n = Math.max(3, Math.ceil(((a1 - a0) / 6.283) * (k.fine ? 28 : 14))), p = (a: number, q: number): P2 => [x + Math.cos(a) * q, z + Math.sin(a) * q];
  for (let i = 0; i < n; i++) { const b = a0 + ((a1 - a0) * i) / n, e = a0 + ((a1 - a0) * (i + 1)) / n; k.ground([p(b, r - w / 2), p(b, r + w / 2), p(e, r + w / 2), p(e, r - w / 2)], y, c); }
}

// ---------- pezzi ripetuti ----------
/** rete alta `h` attorno a w x d, con un varco di `gap` metri a metà del lato +z */
function fence(k: Kit, w: number, d: number, h: number, gap = 3) {
  const n = k.fine ? Math.round(h / 0.45) : 2, X = w / 2, Z = d / 2, side = (w - gap) / 2;
  for (let i = 1; i <= n; i++) {
    const y = (h * i) / n - 0.04, t = i === n ? 0.07 : 0.025;
    k.box(0, y, -Z, w, t, t, WIRE); for (const s of [-1, 1]) { k.box(s * X, y, 0, t, t, d, WIRE); k.box(s * (gap / 2 + side / 2), y, Z, side, t, t, WIRE); }
  }
  const st = k.fine ? 3 : 8, post = (x: number, z: number) => k.box(x, 0, z, 0.08, h, 0.08, WIRE);
  for (let i = 0, m = Math.round(w / st); i <= m; i++) { const x = (i / m - 0.5) * w; post(x, -Z); if (Math.abs(x) > gap / 2) post(x, Z); }
  for (let i = 1, m = Math.round(d / st); i < m; i++) for (const s of [-1, 1]) post(s * X, (i / m - 0.5) * d);
  for (const s of [-1, 1]) post((s * gap) / 2, Z);
  k.box(0, h - 0.04, Z, gap, 0.07, 0.07, WIRE);
}
/** gli stessi lati come ostacoli, a tratti corti */
function fenceSolids(w: number, d: number, gap = 3): Box[] {
  const out: Box[] = [], run = (a: number, b: number, f: (c: number, l: number) => Box) => { const n = Math.ceil((b - a) / 4.5), l = (b - a) / n; for (let i = 0; i < n; i++) out.push(f(a + (i + 0.5) * l, l)); };
  run(-w / 2, w / 2, (c, l) => [c, -d / 2, l, 0.16]); run(-w / 2, -gap / 2, (c, l) => [c, d / 2, l, 0.16]); run(gap / 2, w / 2, (c, l) => [c, d / 2, l, 0.16]);
  for (const s of [-1, 1]) run(-d / 2, d / 2, (c, l) => [(s * w) / 2, c, 0.16, l]);
  return out;
}
/** porta col sacco di rete, in x, rivolta verso il centro (s: lato) */
function goal(k: Kit, s: number, x: number, w: number, h: number, dp: number) {
  for (const z of [-w / 2, w / 2]) k.box(s * x, 0, z, 0.12, h, 0.12, WHITE);
  k.box(s * x, h - 0.06, 0, 0.12, 0.12, w + 0.12, WHITE, { bottom: true });
  if (!k.fine) return;
  for (const z of [-w / 2, w / 2]) { k.beam(s * x, h, z, s * (x + dp * 0.5), h, z, 0.05, 0.05, STEEL); k.beam(s * (x + dp * 0.5), h, z, s * (x + dp), 0, z, 0.05, 0.05, STEEL); for (let i = 1; i < 4; i++) k.beam(s * x, (h * i) / 4, z, s * (x + dp * (1 - i / 8)), (h * i) / 4, z, 0.02, 0.02, WHITE); }
  for (let i = 0, n = Math.round(w / 0.5); i <= n; i++) k.beam(s * (x + dp * 0.5), h, (i / n - 0.5) * w, s * (x + dp), 0, (i / n - 0.5) * w, 0.02, 0.02, WHITE);
  for (let i = 0; i < 5; i++) k.beam(s * (x + dp * (1 - i / 8)), (h * i) / 4, -w / 2, s * (x + dp * (1 - i / 8)), (h * i) / 4, w / 2, 0.02, 0.02, WHITE);
}
const goalSolids = (x: number, w: number, dp: number): Box[] => [-1, 1].flatMap((s) => [...[-1, 1].map((q): Box => [s * (x + dp / 2), (q * w) / 2, dp, 0.16]), ...[-0.5, 0.5].map((q): Box => [s * (x + dp), (q * w) / 2, 0.16, w / 2])]);
/** torre faro: i pannelli si accendono di notte; `a` verso il campo */
function flood(k: Kit, x: number, z: number, h: number, a: number, rows = 2) {
  k.sub(x, z, a, () => {
    k.cyl(0, 0, 0, 0.22, h, 8, STEEL, 0.12);
    for (let i = 0; i < rows; i++) { const y = h - 0.3 + i * 0.75; k.box(0, y, 0.1, 2.6, 0.6, 0.2, IRON, { bottom: true }); for (let j = 0; j < 3; j++) k.face(lit(tileUV(TILE.IND), 3), (j - 1) * 0.85, y + 0.06, 0.22, 0.75, 0.48); }
  });
}
/** prato a fasce chiare e scure, w x d */
function turf(k: Kit, w: number, d: number, n: number, a = 0x5a9142, b = 0x4d8238) { for (let i = 0; i < n; i++) k.flat(((i + 0.5) / n - 0.5) * w, 0, w / n, d, Y, i % 2 ? a : b); }
/** righe del campo da calcio a 11 */
function pitch(k: Kit, w: number, d: number) {
  const X = w / 2, Z = d / 2;
  rect(k, -X, -Z, X, Z); line(k, 0, -Z, 0, Z); arc(k, 0, 0, 9.15, 0, 6.283); k.flat(0, 0, 0.4, 0.4, L, WHITE);
  for (const s of [-1, 1]) {
    rect(k, s * X, -20.15, s * (X - 16.5), 20.15); rect(k, s * X, -9.15, s * (X - 5.5), 9.15); k.flat(s * (X - 11), 0, 0.35, 0.35, L, WHITE);
    const m = s > 0 ? Math.PI : 0; arc(k, s * (X - 11), 0, 9.15, m - 0.925, m + 0.925);
    if (k.fine) for (const q of [-1, 1]) { k.box(s * X, 0, q * Z, 0.05, 1.5, 0.05, YEL); k.box(s * X + 0.18, 1.2, q * Z, 0.34, 0.28, 0.03, RED, { bottom: true }); }
  }
  goalPair(k, X, 7.32, 2.44, 2);
}
const goalPair = (k: Kit, x: number, w: number, h: number, dp: number) => { goal(k, 1, x, w, h, dp); goal(k, -1, x, w, h, dp); };
/** panchina coperta delle squadre, aperta verso +z */
function dugout(k: Kit, x: number, z: number, a: number) {
  k.sub(x, z, a, () => { k.box(0, 0, -0.7, 6, 1.9, 0.08, 0x9fc0cc); for (const s of [-1, 1]) k.box(s * 3, 0, -0.1, 0.08, 1.9, 1.3, 0x9fc0cc); k.box(0, 1.9, -0.05, 6.2, 0.08, 1.5, STEEL, { bottom: true }); k.box(0, 0.35, -0.4, 5.6, 0.1, 0.45, BLUE, { bottom: true }); });
}
/** cartellone pubblicitario basso, coi colori delle squadre e degli sponsor inventati */
const ADS = [BLUE, WHITE, RED, YEL, GREEN, 0x1f3f6d];

// ---------- stadio ----------
const PW = 100, PD = 64; // campo dentro la pista
function* stadio(k: Kit, f: Frame): Generator<void, void> {
  go(k, f);
  const S = 39, R = 36.5, T = 6.2, C = 0xa8503a;
  // pista di atletica: due rettilinei e due curve
  for (const s of [-1, 1]) k.flat(0, s * (R + T / 2), S * 2, T, Y - 0.02, C);
  arc(k, S, 0, R + T / 2, -Math.PI / 2, Math.PI / 2, T, C, Y - 0.02); arc(k, -S, 0, R + T / 2, Math.PI / 2, Math.PI * 1.5, T, C, Y - 0.02);
  for (let i = 0; i <= (k.fine ? 5 : 1); i++) {
    const r = R + (k.fine ? i / 5 : i) * T; for (const s of [-1, 1]) line(k, -S, s * r, S, s * r, 0.06, WHITE, Y);
    arc(k, S, 0, r, -Math.PI / 2, Math.PI / 2, 0.08, WHITE, Y); arc(k, -S, 0, r, Math.PI / 2, Math.PI * 1.5, 0.08, WHITE, Y);
  }
  line(k, 30, R, 30, R + T, 0.3, WHITE, Y);
  yield;
  turf(k, PW + 4, PD + 4, 16); pitch(k, PW, PD);
  yield;
  for (const x of [-9, 9]) dugout(k, x, PD / 2 + 2.6, Math.PI);
  // cartelloni lungo i lati e dietro le porte
  ads().forEach(([x, z, w, d], i) => k.box(x, 0, z, w, 0.85, d, ADS[(i * 5 + 1) % 6]));
  for (const [x, z] of FLOODS) flood(k, x, z, 19, Math.atan2(-x, -z), 3);
  yield;
  // tabellone dietro la porta nord
  k.sub(-72, 0, Math.PI / 2, () => {
    for (const s of [-1, 1]) k.box(s * 3, 0, 0, 0.3, 4, 0.3, STEEL); k.box(0, 4, 0, 9, 3.2, 0.5, 0x15181a, { bottom: true });
    for (const s of [-1, 1]) { k.box(s * 2.6, 6.3, 0.27, 2.4, 0.4, 0.04, s > 0 ? RED : BLUE, { bottom: true }); digit(k, s * 2.4, 4.4, 0.27, s > 0 ? 1 : 2); }
    k.box(0, 5.2, 0.27, 0.5, 0.14, 0.04, YEL, { bottom: true });
  });
  yield;
  // tribune: ovest con la tettoia, est dritta, curva a sud
  k.at(0, 0);
  for (const s of STANDS) { stand(k, s.i, s.o, s.n, s.h, s.c); yield; }
  yield* canopy(k, frame(1843.2, -656, 1849.6, -607), 8.6, 5.2);
}
const digit = (k: Kit, x: number, y: number, z: number, n: 1 | 2) => {
  const seg = n === 1 ? [2, 5] : [0, 2, 3, 4, 6];
  // 0 alto, 1 sinistra alta, 2 destra alta, 3 mezzo, 4 sinistra bassa, 5 destra bassa, 6 basso
  const P: Box[] = [[0, 1.4, 0.8, 0.14], [-0.4, 0.8, 0.14, 0.65], [0.4, 0.8, 0.14, 0.65], [0, 0.7, 0.8, 0.14], [-0.4, 0.08, 0.14, 0.65], [0.4, 0.08, 0.14, 0.65], [0, 0, 0.8, 0.14]];
  for (const i of seg) { const [a, b, w, h] = P[i]; k.box(x + a, y + b, z, w, h, 0.04, YEL, { bottom: true }); }
};
const ads = (): Box[] => [
  ...[-1, 1].flatMap((s) => Array.from({ length: 14 }, (_, i): Box => [(i - 6.5) * 6.2, s * (PD / 2 + 1.5), 4.6, 0.14])).filter(([x, z]) => z < 0 || Math.abs(Math.abs(x) - 9) > 6),
  ...[-1, 1].flatMap((s) => [-18, -12, 12, 18].map((z): Box => [s * (PW / 2 + 3.4), z, 0.14, 4.6])),
];
const FLOODS: P2[] = [[-44, -46.5], [44, -46.5], [-44, 46], [40, 46]];
/** gradinata fra due linee (i: verso il campo, o: dietro), n gradoni fino ad altezza h */
function stand(k: Kit, i: number[], o: number[], n: number, h: number, seats: number) {
  const walk = (p: number[], m: number): P2[] => {
    const len = [0]; for (let j = 2; j < p.length; j += 2) len.push(len[len.length - 1] + Math.hypot(p[j] - p[j - 2], p[j + 1] - p[j - 1]));
    return Array.from({ length: m + 1 }, (_, q) => { const s = (q / m) * len[len.length - 1]; let j = 1; while (j < len.length - 1 && len[j] < s) j++; const t = (s - len[j - 1]) / (len[j] - len[j - 1] || 1); return [p[2 * j - 2] + (p[2 * j] - p[2 * j - 2]) * t, p[2 * j - 1] + (p[2 * j + 1] - p[2 * j - 1]) * t]; });
  };
  const straight = i.length === 4, long = Math.hypot(i[0] - i[i.length - 2], i[1] - i[i.length - 1]), m = straight ? Math.max(1, Math.round(long / 25)) : Math.max(5, Math.round(long / (k.fine ? 7 : 14)));
  const A = walk(i, m), B = walk(o, m), P = (q: number, t: number): P2 => [A[q][0] + (B[q][0] - A[q][0]) * t, A[q][1] + (B[q][1] - A[q][1]) * t];
  // muro che guarda verso il punto `to`
  const w = (a: P2, b: P2, y0: number, y1: number, c: number, to: P2) => { const s = -(b[1] - a[1]) * (to[0] - a[0]) + (b[0] - a[0]) * (to[1] - a[1]) > 0; k.wall(...(s ? a : b), ...(s ? b : a), y0, y1, c); };
  const T = k.fine ? n : Math.ceil(n / 2);
  for (let q = 0; q < m; q++) {
    for (let j = 0; j < T; j++) {
      const t0 = j / T, t1 = (j + 1) / T, y0 = (h * j) / T, y1 = (h * (j + 1)) / T, a = P(q, t0), b = P(q + 1, t0), c = P(q + 1, t1), d = P(q, t1);
      w(a, b, y0, y1, CONC, P(q, t0 - 1)); k.ground([a, b, c, d], y1, 0xcac8c0);
      // seggiolini: una fila di schienali per gradone
      const e = P(q, t0 + 0.62 / T), g = P(q + 1, t0 + 0.62 / T); k.beam(e[0], y1 + 0.2, e[1], g[0], y1 + 0.2, g[1], 0.34, 0.36, (q + j) % 5 === 4 ? WHITE : seats);
    }
    const a = P(q, 1), b = P(q + 1, 1); w(a, b, 0, h + 1, 0xd6cfbd, P(q, 2)); w(a, b, h, h + 1, 0xd6cfbd, P(q, 0));
  }
  for (const q of [0, m]) for (let j = 0; j < T; j++) w(P(q, j / T), P(q, (j + 1) / T), 0, (h * (j + 1)) / T, CONC, P(q ? m + 0 : 0, 0).map((v, z) => v + (q ? 1 : -1) * (P(m, 0)[z] - P(0, 0)[z])) as P2);
}
interface Stand { i: number[]; o: number[]; n: number; h: number; c: number }
const STANDS: Stand[] = [
  { i: [1844.3, -686.8, 1843, -679.8, 1842.8, -675.3, 1845.1, -656.5, 1853.1, -597.4, 1854.3, -589.5, 1855.7, -584.9, 1857.2, -580.1, 1859.3, -575.6, 1863.5, -569.1, 1868.2, -563.3, 1873.7, -557.9, 1880, -553.4], o: [1840.5, -687.8, 1839.1, -679.8, 1838.1, -670.5, 1840.8, -651.1, 1846.5, -607.3, 1849.2, -587.7, 1854, -571.6, 1858.9, -563.4, 1867.3, -554.8, 1877.2, -547.8], n: 6, h: 3.6, c: BLUE },
  { i: [1943.3, -681.8, 1955.1, -597.4], o: [1949.5, -682.7, 1961.3, -598.2], n: 6, h: 3.6, c: BLUE },
  { i: [1923, -545.2, 1932.1, -550.2, 1936.9, -552.6, 1945.8, -561.2, 1951.5, -566, 1957.9, -572.5, 1960.1, -579.1], o: [1925.8, -536.8, 1929.2, -538.3, 1941.5, -545, 1953.3, -555.9, 1960.4, -566.7, 1965.7, -577.9], n: 6, h: 3.6, c: RED },
];
/** tettoia di lamiera su travi a sbalzo: facciata f verso il campo, sporge all'indietro */
function* canopy(k: Kit, f: Frame, y: number, d: number): Generator<void, void> {
  go(k, f);
  const W = f.w, n = Math.round(W / 7);
  for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * W; k.box(x, 0, -0.6, 0.35, y - 0.4, 0.35, STEEL); k.beam(x, y - 0.5, -2.4, x, y + 0.1, d + 0.6, 0.2, 0.3, STEEL); }
  k.beam(0, y - 0.3, -2.6, 0, y + 0.4, d + 1, W + 1.6, 0.14, 0xdfe3e2); k.box(0, y + 0.15, d + 1, W + 1.6, 0.55, 0.12, BLUE, { bottom: true });
  yield;
}

// ---------- campi ----------
function* calcio(k: Kit, s: Sport): Generator<void, void> {
  const w = s.w - 5, d = s.d - 5;
  turf(k, s.w, s.d, 12); pitch(k, w, d); for (const x of [-9, 9]) dugout(k, x, d / 2 + 1.6, Math.PI);
  yield;
  if (s.v === 1) { for (const [x, z] of [[-30, -d / 2 - 2.2], [30, -d / 2 - 2.2], [-30, d / 2 + 2.2], [30, d / 2 + 2.2]]) flood(k, x, z, 14, z > 0 ? Math.PI : 0); yield; }
}
function* calcetto(k: Kit, s: Sport): Generator<void, void> {
  turf(k, s.w, s.d, 8, 0x4f9a5a, 0x458c50);
  rect(k, -19, -9.5, 19, 9.5, 0.1); line(k, 0, -9.5, 0, 9.5, 0.1); arc(k, 0, 0, 3, 0, 6.283, 0.1);
  for (const q of [-1, 1]) { const m = q > 0 ? Math.PI : 0; arc(k, q * 19, 0, 6, m - Math.PI / 2, m + Math.PI / 2, 0.1); k.flat(q * 13, 0, 0.25, 0.25, L, WHITE); }
  goalPair(k, 19, 3, 2, 1.1); yield;
  fence(k, s.w, s.d, 3.6); for (const x of [-12, 12]) for (const z of [-1, 1]) flood(k, x, z * (s.d / 2 + 0.4), 7, z > 0 ? Math.PI : 0, 1);
  yield;
}
const COURT: [number, number][] = [[0x3f6fa3, 0xb5503c], [0xb5563f, 0x3d7a55], [0x3d7a5a, 0xc07a35], [0x6a5a9a, 0x3f7fa0]];
function* basket(k: Kit, s: Sport): Generator<void, void> {
  const [c, key] = COURT[s.v];
  k.flat(0, 0, s.w, s.d, Y - 0.01, 0x6d7072); k.flat(0, 0, 28, 15, Y, c);
  for (const q of [-1, 1]) {
    k.flat(q * 11.1, 0, 5.8, 4.9, Y + 0.012, key); rect(k, q * 14, -2.45, q * 8.2, 2.45, 0.08); const m = q > 0 ? Math.PI : 0;
    arc(k, q * 8.2, 0, 1.8, m - Math.PI / 2, m + Math.PI / 2, 0.08); arc(k, q * 12.4, 0, 6.75, m - 1.36, m + 1.36, 0.08); for (const z of [-6.6, 6.6]) line(k, q * 14, z, q * 11, z, 0.08);
  }
  rect(k, -14, -7.5, 14, 7.5, 0.08); line(k, 0, -7.5, 0, 7.5, 0.08); arc(k, 0, 0, 1.8, 0, 6.283, 0.08);
  yield;
  for (const q of [-1, 1]) k.sub(q * 14.9, 0, (-q * Math.PI) / 2, () => {
    k.box(0, 0, 0, 0.22, 3.2, 0.22, 0x2b4a6a); k.box(0, 0, 0.14, 0.5, 1.6, 0.16, YEL); k.beam(0, 3, 0, 0, 3.4, 1.7, 0.14, 0.14, 0x2b4a6a);
    k.box(0, 2.9, 1.75, 1.8, 1.05, 0.06, WHITE, { bottom: true }); k.box(0, 3.05, 1.79, 0.62, 0.46, 0.02, RED, { bottom: true }); k.box(0, 3.11, 1.8, 0.5, 0.34, 0.02, WHITE, { bottom: true });
    k.lathe(0, 3.03, 2.08, [[0.22, 0], [0.26, 0], [0.26, 0.04], [0.22, 0.04], [0.22, 0]], 12, 0xe0602a); if (k.fine) for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; k.beam(Math.sin(a) * 0.23, 3.03, 2.08 + Math.cos(a) * 0.23, Math.sin(a + 0.4) * 0.13, 2.62, 2.08 + Math.cos(a + 0.4) * 0.13, 0.02, 0.02, WHITE); }
  });
  yield;
}
function* tennis(k: Kit, s: Sport): Generator<void, void> {
  const C = s.v % 2 ? 0x3f78a0 : 0xb9603a, X = 11.885;
  k.flat(0, 0, s.w, s.d, Y - 0.01, s.v % 2 ? 0x3f7a55 : 0xa9532f); k.flat(0, 0, 23.77, 10.97, Y, C);
  rect(k, -X, -5.485, X, 5.485, 0.07); for (const z of [-4.115, 4.115]) line(k, -X, z, X, z, 0.07); for (const x of [-6.4, 6.4]) line(k, x, -4.115, x, 4.115, 0.07); line(k, -6.4, 0, 6.4, 0, 0.07);
  for (const z of [-6.2, 6.2]) k.box(0, 0, z, 0.1, 1.07, 0.1, IRON);
  k.box(0, 0.12, 0, 0.03, 0.8, 12.4, 0x39423e, { bottom: true }); k.box(0, 0.9, 0, 0.06, 0.08, 12.4, WHITE, { bottom: true });
  // sedia dell'arbitro e panchine
  k.box(0, 1.5, 7.1, 0.6, 0.08, 0.6, GREEN, { bottom: true }); k.box(0, 1.58, 7.35, 0.6, 0.6, 0.08, GREEN); for (const x of [-0.3, 0.3]) { k.beam(x, 1.5, 6.9, x * 1.4, 0, 6.7, 0.06, 0.06, WHITE); k.beam(x, 1.5, 7.3, x * 1.4, 0, 7.5, 0.06, 0.06, WHITE); }
  yield;
  fence(k, s.w, s.d, 3.2); yield;
}

// ---------- piscina ----------
const POOL: Box = [-5, 0, 25, 12.5]; // la vasca (l'acqua vera la mette tools/sports.ts)
function* piscina(k: Kit, s: Sport): Generator<void, void> {
  const D = 0xd9cfbb, [px, pz, pw, pd] = POOL, X = s.w / 2, Z = s.d / 2, l = px - pw / 2, r = px + pw / 2, b = pz - pd / 2, f = pz + pd / 2;
  // marciapiede attorno alla vasca
  k.flat((l - X) / 2, 0, l + X, s.d, 0.06, D); k.flat((r + X) / 2, 0, X - r, s.d, 0.06, D); k.flat(px, (b - Z) / 2, pw, b + Z, 0.06, D); k.flat(px, (f + Z) / 2, pw, Z - f, 0.06, D);
  rect(k, l - 0.25, b - 0.25, r + 0.25, f + 0.25, 0.5, 0x5fb3cf, 0.08);
  // pareti azzurre e pelo dell'acqua
  const A = 0x8fd3e6, y0 = WATER_Y - 0.1; k.wall(l, b, r, b, y0, 0.08, A); k.wall(r, f, l, f, y0, 0.08, A); k.wall(l, f, l, b, y0, 0.08, A); k.wall(r, b, r, f, y0, 0.08, A);
  k.flat(px, pz, pw, pd, WATER_Y + 0.05, 0x58c8e6);
  for (let i = 1; i < 5; i++) { const z = b + (pd * i) / 5; if (k.fine) for (let j = 0; j < 25; j++) k.box(l + j + 0.5, WATER_Y + 0.05, z, 0.8, 0.09, 0.14, j % 5 < 2 ? RED : WHITE); else k.box(px, WATER_Y + 0.05, z, pw, 0.09, 0.14, RED); }
  yield;
  for (let i = 0; i < 5; i++) { const z = b + (pd * (i + 0.5)) / 5; k.box(l - 0.8, 0, z, 0.7, 0.55, 0.7, WHITE); k.box(l - 0.8, 0.55, z, 0.75, 0.06, 0.75, BLUE, { bottom: true }); }
  if (k.fine) for (const x of [l + 1.5, r - 1.5]) for (const z of [-0.25, 0.25]) { k.beam(x + z, -0.6, f - 0.1, x + z, 0.9, f - 0.1, 0.05, 0.05, STEEL); k.beam(x + z, 0.9, f - 0.1, x + z, 0.9, f + 0.6, 0.05, 0.05, STEEL); k.beam(x + z, 0.9, f + 0.6, x + z, 0, f + 0.6, 0.05, 0.05, STEEL); }
  // vaschetta dei bambini, col funghetto
  k.sub(15.5, 5, 0, () => { k.lathe(0, 0, 0, [[4, 0], [4, 0.4], [3.6, 0.4], [3.6, 0.2]], 20, 0x5fb3cf); k.lathe(0, 0.3, 0, [[3.6, 0], [0, 0.001]], 20, 0x58c8e6); k.cyl(0, 0.2, 0, 0.14, 2, 8, WHITE); k.dome(0, 2.1, 0, 1.3, 0.6, 12, RED); });
  yield;
  // spogliatoi e bar, in fondo
  k.sub(4, -Z + 2.6, 0, () => {
    k.box(0, 0, 0, 24, 3.1, 4.6, 0xe9e2d0); k.box(0, 3.1, 0, 25, 0.3, 6, BLUE, { bottom: true });
    for (const [x, t] of [[-9, TILE.DOOR], [-5, TILE.WIN], [-1, TILE.DOOR], [3, TILE.WIN]] as [number, number][]) k.face(t === TILE.DOOR ? t : lit(tileUV(t), 1), x, t === TILE.DOOR ? 0 : 1.1, 2.34, t === TILE.DOOR ? 1 : 1.3, t === TILE.DOOR ? 2.1 : 1.3);
    k.box(8.5, 1, 2.5, 5, 0.12, 0.7, WHITE, { bottom: true }); k.box(8.5, 1.12, 2.33, 4.6, 1.4, 0.06, 0x33414a); k.beam(8.5, 2.7, 2.4, 8.5, 2.3, 3.7, 5.4, 0.06, YEL);
  });
  // lettini e ombrelloni
  for (const [i, [x, z, a]] of BEDS.entries()) k.sub(x, z, a, () => {
    for (const q of [-0.8, 0.8]) { k.box(q, 0.3, 0.2, 0.65, 0.07, 1.3, WHITE, { bottom: true }); k.beam(q, 0.34, -0.45, q, 0.8, -0.95, 0.65, 0.07, WHITE); if (k.fine) for (const u of [-0.25, 0.25]) for (const v of [-0.35, 0.75]) k.box(q + u, 0, v, 0.05, 0.3, 0.05, STEEL); }
    k.cyl(0, 0, -0.4, 0.04, 2.3, 6, WHITE); const c = [YEL, BLUE, RED, WHITE][i % 4]; k.lathe(0, 2, -0.4, [[1.5, 0], [0, 0.55]], 8, c); k.lathe(0, 1.99, -0.4, [[0, 0.5], [1.5, 0]], 8, c);
  });
  yield;
  // sedia del bagnino
  k.sub(px + 2, f + 1.6, Math.PI, () => { for (const x of [-0.4, 0.4]) for (const z of [-0.4, 0.4]) k.beam(x * 1.4, 0, z * 1.4, x, 1.8, z, 0.08, 0.08, WHITE); k.box(0, 1.8, 0, 0.9, 0.08, 0.9, RED, { bottom: true }); k.box(0, 1.88, -0.4, 0.9, 0.7, 0.08, RED); });
  fence(k, s.w, s.d, 2, 4); yield;
}
const BEDS: [number, number, number][] = [...[-19, -14.5, -10, -5.5, 4].map((x): [number, number, number] => [x, 12, Math.PI]), [-20.6, 4, Math.PI / 2], [-20.6, 0, Math.PI / 2], [-20.6, -4, Math.PI / 2]];
/** scivoli d'acqua fra piscina e tribuna, dove li segna la mappa */
function* scivoli(k: Kit): Generator<void, void> {
  k.at(433, -799.2);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x, 0, z, 0.2, 4.2, 0.2, STEEL);
  k.box(0, 4, 0, 2.6, 0.2, 2.6, CONC, { bottom: true }); for (const s of [-1, 1]) k.box(0, 4.2, s * 1.25, 2.6, 0.9, 0.08, BLUE, { bottom: true });
  for (let i = 0; i < 12; i++) k.box(-1.3 - i * 0.28, 3.7 - i * 0.34, 0, 0.32, 0.08, 1.1, STEEL, { bottom: true }); for (const s of [-1, 1]) k.beam(-1.2, 3.9, s * 0.55, -4.6, 0, s * 0.55, 0.08, 0.2, STEEL);
  for (const [c, P] of [[YEL, [[1.3, 4.1, -0.6], [5, 2.6, -0.3], [9, 1, 0.1], [12.4, 0.5, 0.5]]], [0x35b0a0, [[1.2, 4.1, 0.6], [4.5, 2.5, 2.2], [8, 1, 4], [11.5, 0.5, 5.9]]]] as [number, number[][]][])
    for (let i = 0; i < 3; i++) { const [a, b] = [P[i], P[i + 1]]; k.beam(a[0], a[1], a[2], b[0], b[1], b[2], 0.9, 0.08, c); for (const s of [-1, 1]) k.beam(a[0], a[1] + 0.2, a[2] + s * 0.45, b[0], b[1] + 0.2, b[2] + s * 0.45, 0.07, 0.4, c); if (i) k.box(a[0], 0, a[2], 0.16, a[1], 0.16, STEEL); }
  yield;
}

// ---------- skatepark ----------
function* skate(k: Kit, s: Sport): Generator<void, void> {
  const C = 0xc4c3bd, C2 = 0xaeb0ae, G = [0xe0457b, 0x35b0a0, YEL, 0x6a5acd, 0xf07a35, BLUE];
  k.flat(0, 0, s.w, s.d, Y, 0xa9aaa6);
  // due quarter pipe ai capi, con la piattaforma e la ringhiera
  for (const q of [-1, 1]) {
    const R = 2.6, H = 1.7, n = k.fine ? 6 : 3, X = (i: number) => q * (12.9 - R * (1 - Math.sin((i / n) * 1.21) / Math.sin(1.21))), Yq = (i: number) => (H * (1 - Math.cos((i / n) * 1.21))) / (1 - Math.cos(1.21));
    for (let i = 0; i < n; i++) k.lean(X(i), X(i + 1), Yq(i), Yq(i + 1), 6.5, -6.5, C, 0, C);
    k.box(q * 13.98, 0, 0, 2.16, H, 13, C2); k.box(q * 12.95, H + 0.02, 0, 0.1, 0.08, 13, STEEL, { bottom: true });
    for (let i = 0; i < 5; i++) { k.box(q * 15, H, (i - 2) * 3.2, 0.06, 1, 0.06, IRON); } for (const y of [0.5, 0.96]) k.box(q * 15, H + y, 0, 0.05, 0.05, 12.8, IRON, { bottom: true });
    // graffiti sul retro
    for (let i = 0; i < 6; i++) k.box(q * 15.06, 0.25 + (i % 2) * 0.3, (i - 2.5) * 2, 0.02, 0.6 + (i % 3) * 0.2, 1.3, G[(i * 5 + (q > 0 ? 2 : 0)) % 6], { bottom: true });
  }
  yield;
  // funbox al centro con la ringhiera da grind
  k.lean(-4.4, -1.6, 0.02, 0.8, 2.2, -2.2, C2, 0, C); k.lean(4.4, 1.6, 0.02, 0.8, 2.2, -2.2, C2, 0, C); k.box(0, 0, 0, 3.2, 0.88, 4.4, C2);
  for (const x of [-1.2, 1.2]) k.box(x, 0.88, 1, 0.06, 0.45, 0.06, STEEL); k.box(0, 1.3, 1, 3, 0.07, 0.07, RED, { bottom: true });
  for (let i = 0; i < 3; i++) k.box((i - 1) * 1, 0.15, 2.22, 0.8, 0.5, 0.02, G[i + 1], { bottom: true });
  // muretti, piramide e ringhiera bassa
  k.box(-6, 0, -6.5, 5, 0.45, 0.9, C2); k.box(-6, 0.43, -6.02, 5, 0.05, 0.06, STEEL, { bottom: true }); k.spire(6, 0, -5.4, 4.4, 0.9, C);
  for (const x of [3.6, 8.4]) k.box(x, 0, 6, 0.06, 0.5, 0.06, STEEL); k.box(6, 0.48, 6, 5.2, 0.07, 0.07, STEEL, { bottom: true });
  yield;
}

/** altezza del terreno dello skatepark in (x, z); muretto e ringhiere contano solo per chi ci arriva da sopra (y) */
export function skateHeight(x: number, z: number, y: number) {
  const ax = Math.abs(x), az = Math.abs(z);
  if (az < 6.5 && ax > 10.3) { if (ax >= 12.9) return 1.7; const t = Math.asin(Math.sin(1.21) * (1 - (12.9 - ax) / 2.6)); return (1.7 * (1 - Math.cos(t))) / (1 - Math.cos(1.21)); }
  if (az < 2.2 && ax < 4.4) { if (Math.abs(z - 1) < 0.22 && ax < 1.5 && y > 1.2) return 1.37; return ax < 1.6 ? 0.88 : 0.88 * (1 - (ax - 1.6) / 2.8); }
  const px = Math.abs(x - 6), pz = Math.abs(z + 5.4); if (px < 2.2 && pz < 2.2) return 0.9 * (1 - Math.max(px, pz) / 2.2);
  if (Math.abs(x + 6) < 2.5 && Math.abs(z + 6.5) < 0.5) return 0.47;
  if (Math.abs(x - 6) < 2.6 && Math.abs(z - 6) < 0.25 && y > 0.4) return 0.55;
  return 0;
}

// ---------- parco giochi (anche quello del Parco Bepi Spolaor) ----------
const FLOORS = [[0x5aa08c, 0xe39a4e, 0x4d86b8, 0xe6c65a, 0xd9685a], [0x7a9a5a, 0xe6c65a, 0xd9685a, 0x4d86b8, 0xe39a4e], [0x5f88a8, 0xd9685a, 0xe6c65a, 0x6aae7a, 0xe39a4e], [0xb57a5a, 0x4d86b8, 0x6aae7a, 0xe6c65a, 0x8e5bb0]];
export function* giochi(k: Kit, v = 0): Generator<void, void> {
  const F = FLOORS[v];
  const R = 0xd0413a, Y = 0xf0b92e, B = 0x2f78bd, G = 0x4aa052, W = 0xf2efe6, P = 0x8e5bb0;
  // pavimento di gomma colorata
  k.box(0, 0, 0, 20, 0.06, 14, F[0]);
  for (const [x, z, r, c] of [[-6, -3, 3, F[1]], [3.8, -2.6, 3.8, F[2]], [-5.2, 3.6, 2.6, F[3]], [1.6, 4, 2.4, F[4]], [7, 4, 2, F[1]]]) k.lathe(x, 0.06, z, [[r, 0], [0, 0.012]], 20, c);
  // recinto a pali colorati, aperto verso il viale
  const C = [R, Y, B, G], post = (x: number, z: number, i: number) => k.box(x, 0, z, 0.1, 0.95, 0.1, C[i % 4]);
  const st = k.fine ? 0.5 : 2;
  for (let x = -10, i = 0; x <= 10; x += st, i++) { post(x, 7, i); if (Math.abs(x) > 1.6) post(x, -7, i); }
  for (let z = -7 + st, i = 1; z < 7; z += st, i++) { post(-10, z, i); post(10, z, i); }
  for (const y of [0.25, 0.7]) { k.box(0, y, 7, 20, 0.06, 0.05, W, { bottom: true }); for (const s of [-1, 1]) { k.box(s * 5.85, y, -7, 8.3, 0.06, 0.05, W, { bottom: true }); k.box(s * 10, y, 0, 0.05, 0.06, 14, W, { bottom: true }); } }
  yield;
  // altalena a due posti, con i montanti a V rovesciata
  for (const x of [-8.2, -3.8]) for (const s of [-1, 1]) k.beam(x, 0, -3 + s * 0.95, x, 2.5, -3, 0.12, 0.12, B);
  k.beam(-8.3, 2.5, -3, -3.7, 2.5, -3, 0.14, 0.14, R);
  if (!k.fine) for (const [x, o] of [[-7, 0.25], [-5, -0.35]]) { k.box(x, 0.55, -3 + o, 0.55, 0.07, 0.26, IRON, { bottom: true }); for (const s of [-1, 1]) k.beam(x + s * 0.24, 0.6, -3 + o, x + s * 0.24, 2.45, -3, 0.03, 0.03, 0xa9aaa6); }
  yield;
  // castello: due torrette col tetto, ponte, scivolo, scala e parete da arrampicata
  for (const [tx, ty, rc] of [[2, 1.5, R], [6, 1.2, P]] as number[][]) {
    for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) k.box(tx + x, 0, -3 + z, 0.14, ty + 1.9, 0.14, Y);
    k.box(tx, ty - 0.1, -3, 1.7, 0.1, 1.7, 0x9a6a3e, { bottom: true });
    k.spire(tx, ty + 1.85, -3, 2.2, 1.3, rc); k.lathe(tx, ty + 1.85, -3, [[0, 0], [1.5, 0.001]], 4, rc);
    k.box(tx, ty, -3.82, 1.5, 0.7, 0.07, G, { bottom: true });
    k.ball(tx, ty + 3.15, -3, 0.12, Y, 0.12, 6);
  }
  k.beam(2.85, 1.45, -3, 5.15, 1.15, -3, 1.1, 0.08, 0x9a6a3e); for (const s of [-1, 1]) { k.beam(2.85, 2.15, -3 + s * 0.55, 5.15, 1.85, -3 + s * 0.55, 0.06, 0.06, B); if (k.fine) for (let i = 1; i < 6; i++) { const t = i / 6; k.beam(2.85 + 2.3 * t, 1.45 - 0.3 * t, -3 + s * 0.55, 2.85 + 2.3 * t, 2.12 - 0.3 * t, -3 + s * 0.55, 0.04, 0.04, B); } }
  yield;
  // scivolo: piano inclinato e sponde, con l'uscita dritta
  const sl = [[1.5, -2.15], [0.45, 0], [0.32, 0.7]];
  for (let i = 0; i < 2; i++) { const [y0, z0] = sl[i], [y1, z1] = sl[i + 1]; k.beam(2, y0, z0, 2, y1, z1, 0.62, 0.06, Y); for (const s of [-1, 1]) k.beam(2 + s * 0.33, y0 + 0.12, z0, 2 + s * 0.33, y1 + 0.12, z1, 0.06, 0.28, R); }
  k.box(2, 0, 0.4, 0.1, 0.34, 0.1, IRON);
  for (const s of [-1, 1]) k.beam(0.15, 0, -3 + s * 0.3, 1.2, 2.1, -3 + s * 0.3, 0.07, 0.07, B); for (let i = 1; i < 6; i++) k.beam(0.15 + i * 0.15, i * 0.3, -3.3, 0.15 + i * 0.15, i * 0.3, -2.7, 0.06, 0.06, W);
  k.beam(7.9, 0.02, -3, 6.85, 1.18, -3, 1.3, 0.08, B); if (k.fine) for (let i = 0; i < 9; i++) k.ball(7.75 - (i % 5) * 0.19, 0.22 + (i % 5) * 0.21, -3.4 + (i % 3) * 0.4, 0.07, C[i % 2], 0.07, 5);
  yield;
  if (!k.fine) return;
  k.box(-5.2, 0, 3.6, 0.3, 0.5, 0.3, B); // il resto del bilico, la giostrina, le altalene e i cavallucci si muovono: play.ts
  yield;
}
// parti mobili, disegnate attorno al loro perno
export function swing(k: Kit) { k.box(0, -1.9, 0, 0.55, 0.07, 0.26, IRON, { bottom: true }); for (const s of [-1, 1]) k.beam(s * 0.24, -1.85, 0, s * 0.24, 0, 0, 0.03, 0.03, 0xa9aaa6); }
export function seesaw(k: Kit) {
  k.beam(-1.8, 0, 0, 1.8, 0, 0, 0.28, 0.07, RED);
  for (const s of [-1, 1]) { k.box(s * 1.6, 0.03, 0, 0.36, 0.08, 0.34, YEL); k.box(s * 1.3, 0.03, 0, 0.05, 0.34, 0.05, IRON); k.box(s * 1.3, 0.35, 0, 0.05, 0.05, 0.34, IRON); }
}
export function carousel(k: Kit) {
  k.lathe(0, 0.08, 0, [[1.5, 0], [1.5, 0.16], [0, 0.161]], 16, BLUE); k.cyl(0, 0.2, 0, 0.08, 0.9, 8, YEL); k.lathe(0, 1, 0, [[0.32, 0], [0.32, 0.06], [0, 0.1]], 10, RED);
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, x = Math.sin(a), z = Math.cos(a); k.beam(x * 1.35, 0.24, z * 1.35, x * 1.35, 0.9, z * 1.35, 0.05, 0.05, WHITE); k.beam(x * 1.35, 0.9, z * 1.35, x * 0.1, 0.9, z * 0.1, 0.05, 0.05, WHITE); k.flat(x * 0.75, z * 0.75, 0.3, 0.3, 0.245, i % 2 ? YEL : RED); }
}
export function springer(k: Kit, c: number) {
  for (let i = 0; i < 4; i++) k.box(0, 0.08 + i * 0.1, 0, i % 2 ? 0.24 : 0.18, 0.06, i % 2 ? 0.18 : 0.24, IRON, { bottom: true });
  k.beam(0, 0.6, -0.42, 0, 0.6, 0.42, 0.24, 0.3, c); k.beam(0, 0.68, 0.32, 0, 1.12, 0.56, 0.18, 0.24, c); k.beam(0, 1.1, 0.48, 0, 1.02, 0.84, 0.16, 0.18, c); k.box(0, 0.74, -0.05, 0.28, 0.06, 0.36, YEL); k.beam(-0.24, 0.98, 0.42, 0.24, 0.98, 0.42, 0.04, 0.04, IRON); k.beam(0, 0.66, -0.42, 0, 0.42, -0.6, 0.08, 0.08, WHITE);
}
/** i primi ostacoli del parco giochi sono il recinto */
export const FENCE = 14;
export const GIOCHI_SOLIDS: Box[] = [
  ...[-7.5, -2.5, 2.5, 7.5].map((x): Box => [x, 7, 5, 0.12]), ...[-7.9, -3.75, 3.75, 7.9].map((x): Box => [x, -7, 4.2, 0.12]), ...[-10, 10].flatMap((x) => [-4.67, 0, 4.67].map((z): Box => [x, z, 0.12, 4.67])),
  [-8.2, -3, 0.2, 1.9], [-3.8, -3, 0.2, 1.9], [2, -3, 1.8, 1.8], [2, -0.9, 0.8, 3], [0.6, -3, 1, 0.8], [4, -3, 2.4, 1.2], [6.4, -3, 2.8, 1.8],
  [-5.2, 3.6, 3.6, 0.4], [1.6, 4, 2.6, 2.6], [6.2, 3.4, 0.9, 0.9], [8, 4.7, 0.9, 0.9],
];

// ---------- campo coperto (pallone bianco, pianta vera della mappa): dentro si gioca, porta a metà del lato +z ----------
const DOME = { w: 34.6, d: 33.9, h: 9, door: 3 };
function* coperto(k: Kit, s: Sport): Generator<void, void> {
  const W = s.w / 2, Z = s.d / 2, n = k.fine ? 14 : 8, Y = (x: number) => Math.sqrt(Math.max(0, 1 - (x / W) ** 2)) * DOME.h + 0.5;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI, x0 = -Math.cos(a0) * W, x1 = -Math.cos(a1) * W, y0 = Math.sin(a0) * DOME.h + 0.5, y1 = Math.sin(a1) * DOME.h + 0.5, m = (a0 + a1) / 2;
    k.sheet([[x0, y0, Z], [x1, y1, Z], [x1, y1, -Z], [x0, y0, -Z]], [-Math.cos(m), Math.sin(m), 0], i % 4 === 1 ? 0xdfe6ea : 0xf4f4f0);
  }
  for (const q of [-1, 1]) k.sheet([[q * W, 0, Z], [q * W, 0, -Z], [q * W, 0.5, -Z], [q * W, 0.5, Z]], [q, 0, 0], 0xeeeeea);
  yield;
  const xs = [...Array.from({ length: n + 1 }, (_, i) => -Math.cos((i / n) * Math.PI) * W).filter((x) => Math.abs(x) > 2), -1.5, 1.5].sort((a, b) => a - b);
  for (const q of [-1, 1]) for (let i = 0; i + 1 < xs.length; i++) { const a = xs[i], b = xs[i + 1], y = q > 0 && a === -1.5 ? 2.8 : 0; k.sheet([[a, y, q * Z], [b, y, q * Z], [b, Y(b), q * Z], [a, Y(a), q * Z]], [0, 0, q], 0xeeeeea); }
  for (const x of [-1.62, 1.62]) k.box(x, 0, Z, 0.24, 2.95, 1, BLUE); k.box(0, 2.8, Z, 3.48, 0.25, 1, BLUE, { bottom: true });
  for (const q of [-1, 1]) for (const x of [-10, -5, 5, 10]) { k.face(lit(tileUV(TILE.IND), 2), x, 1, q * (Z + 0.06), 3.4, 1.6, q > 0 ? 0 : Math.PI); k.face(lit(tileUV(TILE.IND), 2), x, 1, q * (Z - 0.06), 3.4, 1.6, q > 0 ? Math.PI : 0); }
  yield;
  k.flat(0, 0, s.w - 0.3, s.d - 0.3, Y0, 0x5a9ac0); k.flat(0, 0, 28, 16, Y0 + 0.012, 0xeba35c); rect(k, -14, -8, 14, 8, 0.09); line(k, 0, -8, 0, 8, 0.09); arc(k, 0, 0, 2.5, 0, 6.283, 0.09);
  for (const q of [-1, 1]) { const m = q > 0 ? Math.PI : 0; arc(k, q * 14, 0, 5, m - Math.PI / 2, m + Math.PI / 2, 0.09); }
  goalPair(k, 14, 3, 2, 1.1);
  // lampade appese e gradoni per il pubblico
  for (const x of [-7, 0, 7]) for (const z of [-5, 5]) { k.box(x, 6.6, z, 1.6, 0.12, 0.5, IRON, { bottom: true }); k.beam(x, 6.7, z, x, Y(x), z, 0.03, 0.03, IRON); for (const a of [0, Math.PI]) k.face(lit(tileUV(TILE.IND), 3), x, 6.36, z, 1.5, 0.26, a); }
  for (let i = 0; i < 3; i++) k.box(0, i * 0.42, -Z + 2.8 - i * 0.8, 22, 0.42, 0.8, i % 2 ? BLUE : WHITE);
  yield;
}
const Y0 = Y;
const DOME_WALLS = (f: Frame) => { const Z = DOME.d / 2, W = DOME.w / 2, g = (W - 1.5) / 2; return [solid(f, 0, -Z, W * 2, 0.3), solid(f, -W, 0, 0.3, Z * 2), solid(f, W, 0, 0.3, Z * 2), solid(f, -1.5 - g, Z, g * 2, 0.3), solid(f, 1.5 + g, Z, g * 2, 0.3)]; };

// ---------- misure per giocarci (play.ts) ----------
/** campo, porta (larga, alta, profonda), recinto e quanto arriva il portiere */
export const PITCH: Record<string, { w: number; d: number; gw: number; gh: number; gp: number; cage: boolean; save: number }> = {
  stadio: { w: PW, d: PD, gw: 7.32, gh: 2.44, gp: 2, cage: false, save: 0.95 }, calcio: { w: 89, d: 53, gw: 7.32, gh: 2.44, gp: 2, cage: false, save: 0.95 },
  calcetto: { w: 38, d: 19, gw: 3, gh: 2, gp: 1.1, cage: true, save: 0.6 }, coperto: { w: 28, d: 16, gw: 3, gh: 2, gp: 1.1, cage: true, save: 0.6 },
};
/** pista: mezzo rettilineo, raggio a metà delle corsie, mezza larghezza */
export const TRACK = { S: 39, r: 39.6, half: 3.1 };
export const SLIDES: Sport = { t: 'scivoli', x: 433, z: -799.2, a: 0, w: 28, d: 14, v: 0 };

// ---------- aggancio ai blocchi ----------
const FAR2 = frame(453.2, -907.3, 446.1, -809.4); // tribuna del secondo campo, vista dal campo
const DRAW: Record<string, (k: Kit, s: Sport) => Generator<void, void>> = { calcio, calcetto, basket, tennis, piscina, skate, coperto, giochi: (k, s) => giochi(k, s.v) };
/** primi vertici degli edifici generici sostituiti: 'via' li toglie del tutto */
const TAGS: [number, number, string][] = [[1880, -553.4, 'no'], [1943.3, -681.8, 'no'], [1960.4, -566.7, 'no'], [1956.2, -568.7, 'no'], [1833.2, -650.1, 'sotto'], [446.1, -809.4, 'no'], [430.5, -801.3, 'no'], [1565.1, 458.5, 'coperto']];
const SPECIAL: [string, (k: Kit) => Generator<void, void>][] = [
  ['4_-8', scivoli],
  ['4_-9', function* (k) { k.at(0, 0); stand(k, [446.1, -809.4, 453.2, -907.3], [454.2, -808.8, 461.4, -906.8], 8, 4.6, 0x2f8f5a); yield; yield* canopy(k, frame(...FAR2.p(-20, -2.5), ...FAR2.p(20, -2.5)), 8.4, 3.4); }],
];
export function tagSports(list: BuildingData[]) {
  for (const b of [...list]) { const t = TAGS.find((q) => Math.abs(q[0] - b.p[0]) < 0.15 && Math.abs(q[1] - b.p[1]) < 0.15)?.[2]; if (t === 'sotto') { b.h = 3.5; b.l = 1; b.r = 'flat'; b.k = 'ind'; } 
    // il pallone si apre: al posto della pianta piena le quattro pareti, con la porta
    else if (t === 'coperto') { list.splice(list.indexOf(b), 1); for (const p of DOME_WALLS(at({ t, x: 1573.4, z: 435.76, a: 0.446, ...DOME, v: 0 }))) list.push({ ...b, p, st: 'no' }); }
    else if (t) b.st = 'no'; }
}
export function sportMarks(key: string, sp: Sport[] = []) {
  return [...sp.map((s) => ({ key, build: s.t === 'stadio' ? (k: Kit) => stadio(k, at(s)) : function* (k: Kit) { go(k, at(s)); yield* DRAW[s.t](k, s); } })), ...SPECIAL.filter((q) => q[0] === key).map(([, build]) => ({ key, build }))];
}

const SOLIDS: Record<string, (s: Sport) => Box[]> = {
  stadio: () => [...goalSolids(PW / 2, 7.32, 2), ...ads(), ...[-9, 9].map((x): Box => [x, PD / 2 + 2.8, 4.8, 1.5]), ...FLOODS.map(([x, z]): Box => [x, z, 0.5, 0.5]), [-72, -3, 0.4, 0.4], [-72, 3, 0.4, 0.4]],
  calcio: (s) => [...goalSolids((s.w - 5) / 2, 7.32, 2), ...[-9, 9].flatMap((x) => [-1.5, 1.5].map((q): Box => [x + q, (s.d - 5) / 2 + 1.8, 3, 1.4])), ...(s.v === 1 ? [-30, 30].flatMap((x) => [-1, 1].map((q): Box => [x, q * ((s.d - 5) / 2 + 2.2), 0.5, 0.5])) : [])],
  calcetto: (s) => [...goalSolids(19, 3, 1.1), ...fenceSolids(s.w, s.d)],
  basket: () => [-1, 1].map((q): Box => [q * 14.85, 0, 0.5, 0.6]),
  tennis: (s) => [...fenceSolids(s.w, s.d), ...[-4.1, 0, 4.1].map((z): Box => [0, z, 0.2, 4.2]), [0, 7.1, 1, 1]],
  piscina: (s) => [...fenceSolids(s.w, s.d, 4), ...[-9.6, -4.8, 0, 4.8, 9.6].map((x): Box => [4 + x, -s.d / 2 + 2.6, 4.8, 4.6]), [-18.3, 0, 0.8, 12], ...BEDS.map(([x, z, a]): Box => (a > 3 ? [x, z, 2.4, 1.8] : [x, z, 1.8, 2.4])), [-3, 7.85, 1.1, 1.1]],
  coperto: () => [...goalSolids(14, 3, 1.1), ...[-8.8, -4.4, 0, 4.4, 8.8].map((x): Box => [x, -14.95, 4.4, 2.4])],
  skate: () => [...[-1, 1].flatMap((q) => [-4.4, 0, 4.4].map((z): Box => [q * 12.9, z, 4.3, 4.3])), [-2.2, 0, 4.4, 4.4], [2.2, 0, 4.4, 4.4], [-6, -6.5, 5, 0.9], [6, -5.4, 4.2, 4.2], [6, 6, 5.2, 0.2]],
  giochi: () => GIOCHI_SOLIDS,
};
/** altezza di quelli che si scavalcano: recinto dei giochi, rete da tennis, cartelloni dello stadio */
const LOW: Record<string, (b: Box, i: number) => number> = {
  giochi: (_, i) => (i < FENCE ? 0.95 : 0), tennis: (b) => (b[0] === 0 && b[2] === 0.2 ? 1 : 0), stadio: (b) => (Math.min(b[2], b[3]) === 0.14 ? 0.85 : 0),
};
export function dressSports(P: Props, sp: Sport[] = []) {
  const bench = (q: P2, a: number) => { P.benches.push(q[0], q[1], a); P.solids.push(low(round(q[0], q[1], 0.6), 0.8, true)); }, lamp = (q: P2, a: number) => { P.lamps.push(q[0], q[1], a); P.solids.push(round(q[0], q[1], 0.14)); };
  for (const s of sp) {
    const f = at(s);
    SOLIDS[s.t](s).forEach((b, i) => { const q = solid(f, ...b), h = LOW[s.t]?.(b, i); P.solids.push(h ? low(q, h, s.t !== 'stadio') : q); });
    if (s.t === 'piscina') P.solids.push(round(...f.p(15.5, 5), 4));
    // panchine e lampioni sul bordo: `a` è la direzione verso cui si guarda
    if (s.t === 'giochi') { bench(f.p(-6, -6.2), f.a); bench(f.p(6, -6.2), f.a); lamp(f.p(9.4, 6.4), f.a); lamp(f.p(-9.4, -6.4), f.a); }
    if (s.t === 'basket') { for (const x of [-6, 6]) bench(f.p(x, 8.6), f.a + Math.PI); lamp(f.p(-14.9, -8.5), f.a); lamp(f.p(14.9, 8.5), f.a); }
    if (s.t === 'skate') { for (const x of [-4, 4]) bench(f.p(x, 8.5), f.a + Math.PI); lamp(f.p(-10, 8.6), f.a); lamp(f.p(10, -8.6), f.a); }
    if (s.t === 'tennis') for (const x of [-3, 3]) bench(f.p(x, 7.6), f.a + Math.PI);
  }
}
