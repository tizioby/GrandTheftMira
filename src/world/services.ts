// Benzinai, supermercati e centri commerciali, parcheggi, scuole, Casa della salute, caserma e mercato di Oriago.
// Posti e misure in servicesdata.ts (e, per scuole e posti auto, in tools/services.ts); qui il disegno e gli ostacoli.
import { Kit, frame, go, solid, round, sub, lit, type Frame } from './kit';
import { TILE, tileUV } from './facade';
import { outline, shopDoors, type BuildingData } from './buildings';
import { BOXES, STATIONS, STALLS, type Station } from './servicesdata';
import { portal, goods, PANEL, type Sign } from './shopfront';
import { pickModel, type Props } from './props';
import { MODELS } from '../vehicle/models';
import type { Landmark } from './landmarks';

export interface School { x: number; z: number; a: number; w: number; n: string }
export interface ServiceData { buildings: BuildingData[]; /** posti auto: x, z, verso, occupato */ pk?: number[]; sch?: School[] }
const STONE = 0xe4dfd2, WHITE = 0xf2f0ea, STEEL = 0xb4babd, IRON = 0x2c2f31, SANS = 'bold $px Arial, sans-serif';
const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
const at = (x: number, z: number, a: number, w = 0): Frame => ({ x, z, w, a, p: (u, v) => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)] });
const home = (x: number, z: number) => `${Math.floor((x + 50) / 100)}_${Math.floor((z + 50) / 100)}`;

const HEALTH = frame(352.2, -237, 379.5, -235.5), POLICE = frame(94.1, 3.5, 73.1, 5.9), MARKET = home(3061, -1461);

// ---------- benzinai ----------
function* station(k: Kit, s: Station): Generator<void, void> {
  const { w, d, c: [c, c2] } = s, f = k.fine;
  k.at(s.x, s.z, s.a);
  k.box(0, 4.9, 0, w, 0.9, d, WHITE, { bottom: true });
  for (const q of [1, -1]) {
    const z = q * (d / 2 + 0.04), x = q * (w / 2 + 0.04), X = w / 2 + 0.04, Z = d / 2 + 0.04;
    k.wall(-q * X, z, q * X, z, 5.05, 5.65, c); k.wall(-q * X, z + q * 0.01, q * X, z + q * 0.01, 4.98, 5.1, c2);
    k.wall(x, q * Z, x, -q * Z, 5.05, 5.65, c); k.wall(x + q * 0.01, q * Z, x + q * 0.01, -q * Z, 4.98, 5.1, c2);
  }
  for (let x = -w / 2 + 2; x < w / 2; x += 3.4) for (const z of [-d / 4, d / 4]) k.cap(PANEL, x, 4.88, z, 1.5, 0.5, true);
  k.flat(0, 0, w + 1, d + 1, 0.03, 0x9a9a94);
  yield;
  for (const [ix, iz, turn] of s.is) k.sub(ix, iz, (turn * Math.PI) / 2, () => {
    k.box(0, 0, 0, 5.6, 0.17, 1.15, 0xd9d6cc);
    for (const q of [-1, 1]) {
      k.box(q * 2.45, 0.17, 0, 0.34, 4.75, 0.34, STEEL, { top: false });
      if (f) k.box(q * 2.45, 0.17, 0, 0.42, 1, 0.42, c2);
      k.box(q * 1.15, 0.17, 0, 0.95, 1.65, 0.55, WHITE); k.box(q * 1.15, 1.82, 0, 1.02, 0.36, 0.62, c, { bottom: true });
      // schermo, pistole e tubi sui due lati
      if (f) for (const back of [0, Math.PI]) k.sub(q * 1.15, 0, back, () => {
        k.box(0, 1.3, 0.285, 0.6, 0.36, 0.03, 0x15181b); k.face(PANEL, 0, 1.36, 0.305, 0.5, 0.11); k.face(PANEL, 0, 1.51, 0.305, 0.5, 0.1);
        [0x2f8a4c, 0x1d1e20, 0xd9b02c].forEach((col, i) => { const x = (i - 1) * 0.26; k.box(x, 0.85, 0.33, 0.09, 0.3, 0.12, col, { bottom: true }); k.beam(x, 0.86, 0.36, x + 0.06, 0.38, 0.42, 0.035, 0.035, 0x1a1b1d); k.beam(x + 0.06, 0.38, 0.42, x + 0.1, 1.1, 0.3, 0.035, 0.035, 0x1a1b1d); });
      });
    }
    if (f) { k.box(0, 0.17, 0, 0.3, 0.8, 0.3, 0x3b3f44); k.cyl(2, 0.17, 0.35, 0.1, 0.5, 7, 0xc8302a); }
  });
  yield;
  // totem dei prezzi
  k.at(...s.tot);
  for (const q of [-1, 1]) k.box(q * 0.95, 0, 0, 0.16, 5.6, 0.24, STEEL);
  k.box(0, 2.2, 0, 2.3, 3.5, 0.3, 0x1b1f24, { bottom: true }); k.box(0, 4.5, 0, 2.36, 1.1, 0.36, c, { bottom: true }); k.box(0, 4.42, 0, 2.38, 0.1, 0.38, c2, { bottom: true });
  k.box(0, 0, 0, 2.4, 0.25, 0.7, STONE);
  yield;
}
function stationSigns(s: Station): Sign[] {
  const f = at(s.x, s.z, s.a), t = at(...s.tot), out: Sign[] = [], w = Math.min(3.1, s.w * 0.45), bg = css(s.c[0]);
  for (const q of [1, -1]) {
    const [x, z] = f.p(0, q * (s.d / 2 + 0.07)), [a, b] = t.p(0, q * 0.2), [e, g] = t.p(0, q * 0.17), A = q > 0 ? 0 : Math.PI;
    out.push({ text: s.n, bg, fg: '#ffffff', font: SANS, x, y: 5.37 - w * 0.094, z, a: s.a + A, w }, { text: s.n, bg, fg: '#ffffff', font: SANS, x: a, y: 4.82, z: b, a: s.tot[2] + A, w: 2.2 });
    s.price.forEach((text, i) => out.push({ text, bg: '#15181b', fg: i ? '#ffd23a' : '#56e08a', font: 'bold $px "Courier New", monospace', x: e, y: 3.7 - i * 0.75, z: g, a: s.tot[2] + A, w: 2.1 }));
  }
  return out;
}

// ---------- supermercati e centri commerciali ----------
function* bigBox(k: Kit, b: BuildingData): Generator<void, void> {
  const q = BOXES[b.bx!], H = q.h, ring = outline(b);
  for (let i = 0; i < ring.length; i++) {
    const A = ring[i], B = ring[(i + 1) % ring.length], f = frame(B[0], B[1], A[0], A[1]), W = f.w;
    if (W < 0.6) continue;
    go(k, f);
    k.wall(-W / 2, 0.12, W / 2, 0.12, H - 1.1, H + 0.25, q.c[1]); k.wall(W / 2, -0.25, -W / 2, -0.25, H, H + 0.25, STONE);
    k.wall(-W / 2, 0.1, W / 2, 0.1, H - 1.3, H - 1.16, WHITE); k.wall(-W / 2, 0.05, W / 2, 0.05, 0, 0.55, 0x8f8c84);
    // pannelli alternati e nastro di finestre in alto
    const n = Math.floor(W / 6);
    for (let j = 0; j < n; j++) {
      const x = ((j + 0.5) / n - 0.5) * W;
      if (j % 2) k.wall(x - 1.4, 0.06, x + 1.4, 0.06, 3.3, H - 1.5, q.c[2]);
      else if (j % 4 === 0) k.face(lit(sub(TILE.IND, 0, 0, 1, 0.33), (j * 7 + i) % 3 ? 0 : 3), x, H - 2.9, 0.07, 4.2, 1.1);
    }
    yield;
  }
  for (const [, lx, lz, rx, rz, t, w, door] of q.signs) {
    const f = frame(lx, lz, rx, rz), u = (t - 0.5) * f.w;
    go(k, f);
    if (door) k.sub(u, 0, 0, () => portal(k, q.c[1], q.c[0], 22, 8));
    else k.box(u, H - 1.5, 0.2, w + 0.6, w * 0.1875 + 0.5, 0.4, q.c[1], { bottom: true });
    yield;
  }
  // macchine sul tetto
  if (k.fine) {
    const p = b.p, n = p.length / 2; let x = 0, z = 0;
    for (let i = 0; i < n; i++) { x += p[2 * i] / n; z += p[2 * i + 1] / n; }
    k.at(x, z, 0.3);
    for (let i = 0; i < 4; i++) { k.box(i * 5 - 8, H, (i % 2) * 4 - 2, 2.6, 1.3, 1.8, STEEL); k.cyl(i * 5 - 8, H + 1.3, (i % 2) * 4 - 2, 0.6, 0.15, 8, 0x5d6468); }
  }
}
const boxSigns = (b: BuildingData): Sign[] => BOXES[b.bx!].signs.map(([text, lx, lz, rx, rz, t, w, door]) => {
  const f = frame(lx, lz, rx, rz), q = BOXES[b.bx!], [x, z] = f.p((t - 0.5) * f.w, door ? 1.7 : 0.43);
  return { text, bg: css(q.c[1]), fg: '#ffffff', font: SANS, x, y: door ? 4.3 : q.h - 1.25, z, a: f.a, w };
});

// ---------- posti auto ----------
function* stalls(k: Kit, pk: number[]): Generator<void, void> {
  for (let i = 0; i < pk.length; i += 4) {
    k.at(pk[i], pk[i + 1], pk[i + 2]);
    if (k.fine) k.flat(-1.28, 0, 0.1, 4.8, 0.035, 0xffffff);
    k.flat(1.28, 0, 0.1, 4.8, 0.035, 0xffffff);
    if (i % 160 === 156) yield;
  }
}

// ---------- scuole ----------
function* school(k: Kit, s: School): Generator<void, void> {
  k.at(s.x, s.z, s.a);
  const w = Math.min(8, s.w - 1), C = [0xd9543a, 0xe8b53a, 0x3f84ad];
  k.flat(0, 1.6, w, 3.2, 0.05, 0xc9c4b6);
  k.box(0, 3, 1.5, w, 0.35, 3, C[2], { bottom: true });
  [-1, -0.33, 0.33, 1].forEach((q, i) => k.box(q * (w / 2 - 0.25), 0, 2.75, 0.25, 3, 0.25, C[i % 3], { top: false }));
  k.box(0, 0, 0.03, 4.8, 2.8, 0.06, WHITE);
  for (const x of [-1.15, 1.15]) k.face(TILE.GDOOR, x, 0.02, 0.08, 2.2, 2.6);
  k.box(0, 3.35, 2.7, 5, 1, 0.16, WHITE);
  yield;
  if (k.fine && s.w > 14) { [0, 1].forEach((i) => k.flag(w / 2 + 0.8 + i * 1.6, 0, 0.9, 6.5, i)); for (let i = 0; i < 5; i++) k.beam(-w / 2 - 1 - i * 0.5, 0, 0.6, -w / 2 - 1 - i * 0.5, 0.75, 0.6, 0.05, 0.4, STEEL); }
  yield;
}

// ---------- Casa della salute e caserma ----------
function* salute(k: Kit): Generator<void, void> {
  go(k, HEALTH);
  const W = HEALTH.w, BLUE = 0x2a7fb0;
  k.wall(-W / 2, 0.08, W / 2, 0.08, 3.05, 3.5, BLUE); k.wall(-W / 2, 0.08, W / 2, 0.08, 6.3, 6.7, BLUE);
  // pensilina dell'ingresso, porte a vetri, croce
  k.box(0, 3, 2, 9, 0.3, 4, WHITE, { bottom: true }); k.box(0, 3.06, 2, 9.1, 0.14, 4.1, BLUE, { top: false });
  for (const x of [-4.1, 4.1]) k.box(x, 0, 3.6, 0.28, 3, 0.28, STEEL, { top: false });
  k.flat(0, 2, 9, 4, 0.05, 0xc9c4b6);
  k.box(0, 0, 0.04, 8, 3, 0.08, WHITE);
  for (const x of [-2.6, 0, 2.6]) k.face(lit(tileUV(x ? TILE.V_PHARM : TILE.GDOOR), 4), x, 0.04, 0.1, 2.5, 2.8);
  for (const x of [-2.5, 0, 2.5]) k.cap(PANEL, x, 2.98, 2, 1.3, 0.4, true);
  k.box(0, 3.3, 3.7, 6.6, 1.35, 0.2, WHITE);
  yield;
  k.box(W / 2 - 2, 3.8, 0.25, 2, 2, 0.3, WHITE, { bottom: true });
  for (const [a, b] of [[0.45, 1.5], [1.5, 0.45]]) k.box(W / 2 - 2, 4.8 - b / 2, 0.45, a, b, 0.14, 0xc8262e, { bottom: true });
  if (k.fine) { k.railing(-4.4, 4.1, -1.8, 4.1, 0, 0.95, STEEL); k.railing(1.8, 4.1, 4.4, 4.1, 0, 0.95, STEEL); k.flag(-W / 2 + 1.5, 0, 1.6, 7, 0); k.flag(-W / 2 + 3.1, 0, 1.6, 7, 2); }
  yield;
}
function* caserma(k: Kit): Generator<void, void> {
  go(k, POLICE);
  const W = POLICE.w, BLUE = 0x1b4f9c;
  k.wall(-W / 2, 0.08, W / 2, 0.08, 3.1, 3.55, BLUE); k.wall(-W / 2, 0.09, W / 2, 0.09, 3.26, 3.36, WHITE);
  k.box(0, 3, 0.7, 4.4, 0.16, 1.4, BLUE, { bottom: true });
  for (const x of [-1.9, 1.9]) { k.box(x, 2.3, 0.2, 0.3, 0.46, 0.3, 0x2f74d8, { bottom: true }); k.box(x, 2.76, 0.2, 0.36, 0.06, 0.36, IRON); }
  yield;
  if (k.fine) {
    // bandiere inclinate sulla facciata, paletti davanti
    for (const i of [0, 1, 2]) k.sub(-6.2 - i * 1.7, 0.15, 0, () => {
      const r = sub(TILE.FLAGS, 0.01, i / 4 + 0.01, 0.75, (i + 1) / 4 - 0.01);
      k.beam(0, 4, 0, 0, 5.6, 1.3, 0.05, 0.05, 0xd8d8d4); k.face(r, 0.03, 4.1, 0.85, 1.1, 0.8, Math.PI / 2); k.face([r[2], r[1], r[0], r[3]], -0.03, 4.1, 0.85, 1.1, 0.8, -Math.PI / 2);
    });
    for (const x of [-5, -3.4, 3.4, 5]) k.cyl(x, 0, 1, 0.12, 0.85, 8, 0xd8d4c8);
  }
  yield;
}

// ---------- mercato ----------
const CLOTH: [number, number][] = [[0x2f8a4c, 0xf2efe4], [0xc23b34, 0xf2efe4], [0x2d6aa8, 0xf2efe4], [0xd98a2a, 0xf6ecd4], [0x7a4a96, 0xf0eaf4]];
function* market(k: Kit): Generator<void, void> {
  const f = k.fine;
  for (let i = 0; i < STALLS.length; i++) {
    const [x, z, a, g] = STALLS[i], cs = CLOTH[(i * 3 + g) % 5], n = f ? 7 : 1;
    k.at(x, z, a);
    for (const q of [-1, 1]) for (const v of [-1, 1]) k.box(q * 1.45, 0, v * 0.95, 0.06, v > 0 ? 2.1 : 2.45, 0.06, STEEL, { top: false });
    for (let j = 0; j < n; j++) {
      const p = 3.2 / n, l = -1.6 + j * p;
      k.sheet([[l, 2.5, -1.1], [l + p, 2.5, -1.1], [l + p, 2.08, 1.25], [l, 2.08, 1.25]], [0, 1, 0.18], cs[j % 2]);
      k.sheet([[l, 2.08, 1.25], [l + p, 2.08, 1.25], [l + p, 1.88, 1.25], [l, 1.88, 1.25]], [0, 0, 1], cs[j % 2]);
    }
    k.box(0, 0, 0.45, 2.8, 0.78, 0.85, cs[0]);
    if (g < 4) {
      for (const q of [-1, 1]) k.cap(goods(q > 0 && g < 2 ? 1 - g : g), q * 0.7, 0.8, 0.45, 1.4, 0.85);
      k.box(0, 0.78, -0.15, 2.8, 0.25, 0.35, 0x8a5a32); k.cap(goods(g), 0, 1.05, -0.15, 2.8, 0.33);
    } else k.box(0, 0.78, 0.45, 2.8, 0.03, 0.85, 0xe9e4d8);
    if (f) {
      if (g === 4) {
        for (let j = 0; j < 8; j++) k.box(-1.15 + (j % 4) * 0.77, 0.81, j < 4 ? 0.25 : 0.65, 0.5, 0.1, 0.3, [0xa03a48, 0x23324a, 0xe0d4bc, 0x4b5d48, 0xc9763a][j % 5]);
        [0x2d5f9c, 0xd9c7a0, 0x8a2f3c, 0x3a3f46, 0xd8843c, 0x5f7d4e].forEach((c, j) => k.box(-1.2 + j * 0.48, 1.2, -0.85, 0.36, 0.75, 0.1, c, { bottom: true }));
      }
      if (g === 2) [0xd8577e, 0xf0c93e, 0xf1ecea, 0xb04ab8, 0xe8482f].forEach((c, j) => k.ball(-1.1 + j * 0.55, 1, 0.3, 0.2, c, 0.24, 6));
      if (g < 2) for (const q of [-1, 1]) { k.box(q * 0.8, 0, 1.15, 0.6, 0.28, 0.4, 0x9a6a3a); k.cap(goods(g), q * 0.8, 0.29, 1.15, 0.55, 0.35); }
    }
    if (i % 3 === 2) yield;
  }
}

export function serviceMarks(key: string, d: ServiceData): Landmark[] {
  const out: Landmark[] = [], add = (build: Landmark['build']) => out.push({ key, build });
  for (const s of STATIONS) if (home(s.x, s.z) === key) add((k) => station(k, s));
  for (const b of d.buildings) if (b.st === 'box') add((k) => bigBox(k, b));
  if (d.pk) add((k) => stalls(k, d.pk!));
  for (const s of d.sch ?? []) add((k) => school(k, s));
  if (home(HEALTH.x, HEALTH.z) === key) add(salute);
  if (home(POLICE.x, POLICE.z) === key) add(caserma);
  if (MARKET === key) add(market);
  return out;
}
export function serviceSigns(key: string, d: ServiceData): Sign[] {
  const out: Sign[] = [];
  for (const s of STATIONS) if (home(s.x, s.z) === key) out.push(...stationSigns(s));
  for (const b of d.buildings) if (b.st === 'box') out.push(...boxSigns(b));
  for (const s of d.sch ?? []) { const [x, z] = at(s.x, s.z, s.a).p(0, 2.8); out.push({ text: s.n, bg: '#f2f0ea', fg: '#24506e', font: SANS, x, y: 3.42, z, a: s.a, w: 4.7 }); }
  if (home(HEALTH.x, HEALTH.z) === key) { const [x, z] = HEALTH.p(0, 3.82); out.push({ text: 'CASA DELLA SALUTE', bg: '#f2f0ea', fg: '#1d6a98', font: SANS, x, y: 3.4, z, a: HEALTH.a, w: 6.2 }); }
  return out;
}

/** auto parcheggiate e ostacoli */
export function dressServices(P: Props, key: string, d: ServiceData) {
  const box = (f: Frame, u: number, v: number, w: number, e: number) => P.solids.push(solid(f, u, v, w, e));
  for (const s of STATIONS) if (home(s.x, s.z) === key) {
    const f = at(s.x, s.z, s.a);
    // pezzi corti: gli ostacoli si cercano dal primo vertice
    for (const [x, z, turn] of s.is) for (const q of [-1.4, 1.4]) if (turn) box(f, x, z + q, 1.15, 2.8); else box(f, x + q, z, 2.8, 1.15);
    box(at(...s.tot), 0, 0, 2.4, 0.7);
  }
  const pk = d.pk ?? [];
  for (let i = 0; i < pk.length; i += 4) if (pk[i + 3]) {
    const x = pk[i], z = pk[i + 1], a = pk[i + 2], r = Math.abs(Math.sin(x * 3.7 + z * 9.1) * 1e4) % 1, m = pickModel((Math.floor(r * 8) + 0.5) / 8), M = MODELS[m], b = solid(at(x, z, a), 0, 0, M.W, M.L);
    // pochi modelli diversi: ognuno è un disegno in più
    P.cars.push(x, z, (r * 53) % 1 > 0.5 ? a : a + Math.PI, Math.floor(r * 97) % M.paints.length, m); P.solids.push(b); P.carSolids.push(b);
  }
  for (const s of d.sch ?? []) {
    const f = at(s.x, s.z, s.a), w = Math.min(8, s.w - 1);
    for (const q of [-1, -0.33, 0.33, 1]) box(f, q * (w / 2 - 0.25), 2.75, 0.25, 0.25);
    if (s.w > 14) { for (const i of [0, 1]) box(f, w / 2 + 0.8 + i * 1.6, 0.9, 0.2, 0.2); box(f, -w / 2 - 2, 0.6, 2.4, 0.4); }
  }
  for (const b of d.buildings) if (b.st === 'box') {
    for (const [, lx, lz, rx, rz, t, , door] of BOXES[b.bx!].signs) if (door) { const f = frame(lx, lz, rx, rz); for (const q of [-1, 1]) box(f, (t - 0.5) * f.w + q * 10.6, 0.85, 0.8, 1.7); }
    for (const e of shopDoors(b)) if (e.shop.t === 'alimentari') for (const q of [-1, 1]) box(at(e.x, e.z, Math.atan2(e.nx, e.nz)), q * 5.6, 0.85, 0.8, 1.7);
  }
  if (home(HEALTH.x, HEALTH.z) === key) { for (const x of [-4.1, 4.1]) box(HEALTH, x, 3.6, 0.28, 0.28); for (const x of [-3.1, 3.1]) box(HEALTH, x, 4.1, 2.6, 0.2); for (const q of [1.5, 3.1]) box(HEALTH, -HEALTH.w / 2 + q, 1.6, 0.2, 0.2); }
  if (home(POLICE.x, POLICE.z) === key) for (const x of [-5, -3.4, 3.4, 5]) P.solids.push(round(...POLICE.p(x, 1), 0.14));
  if (MARKET === key) for (const [x, z, a, g] of STALLS) { const f = at(x, z, a); box(f, 0, 0.3, 2.9, 1.3); if (g < 2) for (const q of [-1, 1]) box(f, q * 0.8, 1.15, 0.6, 0.4); }
}
