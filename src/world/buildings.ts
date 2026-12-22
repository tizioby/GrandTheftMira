// Edifici dal kit modulare: ogni lato è diviso in campate; ogni campata, per ogni piano,
// riceve un modulo (finestra, finestra chiusa, porta, vetrina, muro pieno).
// LOD0: aperture incassate con spallette, davanzali e persiane; LOD1: quad piatti.
import * as THREE from 'three';
import { GeoBuilder, type V3, type P2, toPts, ccw, signedArea } from './geo';
import { TILE, tileUV, litUV } from './facade';
import { BOXES } from './servicesdata';
import { villaColor, frontWidth, type Villa } from './villas';

export interface ShopData { t: string; n: string; x: number; z: number; /** campate in più della vetrina, prima e dopo la porta (shopfront.ts) */ l?: number; r?: number; /** porta proprio in quel punto, non a metà campata */ at?: 1; /** immobile in vendita (estate.ts) */ e?: string }
export interface BuildingData { /** stile di un luogo speciale (landmarks.ts); 'no' = lo disegna il luogo stesso, qui resta solo l'ingombro */ st?: 'no' | 'fabbrica' | 'loculi' | 'villa' | 'forte' | 'box' | /** campagna e industria (country.ts) */ 'camp'; /** cosa disegna country.ts: tipo e misure */ cy?: (string | number)[]; /** supermercato o centro commerciale: indice in BOXES (servicesdata.ts) */ bx?: number; /** villa o luogo storico (villas.ts) */ v?: Villa; p: number[]; h: number; l: number; k: string; r: string; c: number; n?: string; s?: ShopData; /** altri negozi (centri commerciali) */ ss?: ShopData[] }

/** ingresso del negozio: lato e campata del piano terra più vicini al punto OSM (stessa logica per mesh e interazione) */
export function shopDoor(b: BuildingData, s = b.s) {
  if (!s) return null;
  const ring = simplify(ccw(toPts(b.p)));
  let best = { i: -1, d: Infinity, t: 0 };
  for (let i = 0; i < ring.length; i++) {
    const A = ring[i], B = ring[(i + 1) % ring.length], L = dist(A, B);
    if (L < 2.2) continue;
    const ex = (B[0] - A[0]) / L, ez = (B[1] - A[1]) / L;
    const t = Math.max(0, Math.min(L, (s.x - A[0]) * ex + (s.z - A[1]) * ez));
    const d = Math.hypot(A[0] + ex * t - s.x, A[1] + ez * t - s.z);
    if (d < best.d) best = { i, d, t };
  }
  if (best.i < 0) return null;
  const A = ring[best.i], B = ring[(best.i + 1) % ring.length], L = dist(A, B);
  const bays = Math.max(1, Math.round(L / (b.k === 'ind' ? 5 : 3.1))), bw = L / bays;
  const k = Math.min(bays - 1, Math.floor(best.t / bw));
  const tc = s.at ? best.t : (k + 0.5) * bw, ex = (B[0] - A[0]) / L, ez = (B[1] - A[1]) / L;
  return { edge: best.i, bay: k, bays, width: bw, x: A[0] + ex * tc, z: A[1] + ez * tc, nx: ez, nz: -ex, floorH: b.h / Math.max(1, b.l), shop: s, b, /** dentro uno scatolone commerciale: numero in BOXES, da 1 */ big: b.st === 'box' ? (b.bx ?? 0) + 1 : 0 };
}
/** tutti gli ingressi dell'edificio */
export function shopDoors(b: BuildingData) {
  const c = b as { _d?: NonNullable<ReturnType<typeof shopDoor>>[] };
  if (c._d && c._d[0]?.shop === b.s) return c._d;
  const out: NonNullable<ReturnType<typeof shopDoor>>[] = [];
  for (const s of [b.s, ...(b.ss ?? [])]) { const d = shopDoor(b, s); if (d) out.push(d); }
  return (c._d = out);
}

/** pianta semplificata, in senso antiorario */
export const outline = (b: BuildingData) => simplify(ccw(toPts(b.p)));
const SCHOOL = ['#f0dfb4', '#e9d2c0', '#d9e2d2', '#efe6d2'].map(hex);
const PALETTE = ['#e8d2a6', '#e3b98f', '#d9a07a', '#efe6d2', '#c98e6b', '#e6d8b8', '#d8c3a5', '#f0dcc0', '#cfb28d', '#e2c9a0', '#d6967a', '#ece0c8'].map(hex);
const BRICK = hex('#a5604a'), CREAM = hex('#d8c39a');
const GREY = hex('#b9b6ae'), DARK = hex('#8f8a80'), GRASS = hex('#6f7a48');
const hexNum = (n: number) => hex('#' + n.toString(16).padStart(6, '0'));
function hex(s: string): [number, number, number] { const c = new THREE.Color(s); return [c.r, c.g, c.b]; }

const PLAIN = new Set(['casa', 'officina', 'caserma', 'villa', 'capannone', 'galleria', 'municipio', 'chiesa', 'salute', 'fabbrica', 'dimora', 'garage']); // ingressi senza vetrina
const WALL_UV = 3; // metri per ripetizione dell'intonaco
const ROOF_UV = 2.5;
const OVERHANG = 0.45;
const PITCH = 0.42; // pendenza dei tetti in coppi (circa 23°)

// generatore pseudo-casuale deterministico per edificio
function rng(seed: number) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

export interface BuildingGeos { walls: THREE.BufferGeometry | null; roofs: THREE.BufferGeometry | null; facade: THREE.BufferGeometry | null }

/** a pezzi (un edificio alla volta): chi chiama decide quanto fare a ogni fotogramma */
export function* buildBuildings(list: BuildingData[], lod: 0 | 1, special?: (walls: GeoBuilder, roofs: GeoBuilder, facade: GeoBuilder) => Generator<void, void>): Generator<void, BuildingGeos> {
  const walls = new GeoBuilder(), roofs = new GeoBuilder(), facade = new GeoBuilder();
  for (const b of list) {
    if (b.st === 'no' || b.st === 'camp') continue;
    const ring = simplify(ccw(toPts(b.p)));
    if (ring.length < 3) continue;
    const rand = rng(b.c + ring.length * 7);
    walls.color = b.st === 'box' ? hexNum(BOXES[b.bx!].c[0]) : b.k === 'school' ? SCHOOL[b.c % 4] : b.st === 'villa' ? hexNum(villaColor(b)) : b.st === 'forte' ? BRICK : b.st === 'fabbrica' ? (b.c % 3 ? BRICK : CREAM) : b.k === 'ind' ? GREY : b.k === 'small' ? (rand() < 0.5 ? GREY : PALETTE[b.c % PALETTE.length]) : PALETTE[b.c % PALETTE.length];
    const wallTop = b.h;
    yield* addWalls(b, ring, wallTop, lod, rand, walls, facade);
    if (lod === 0 && b.k !== 'small' && b.st !== 'box' && (b.k !== 'ind' || b.st)) addCornice(ring, wallTop, facade);
    yield;
    addRoof(b, ring, wallTop, roofs, walls);
    yield;
  }
  if (special) yield* special(walls, roofs, facade);
  const w = yield* walls.buildSteps(true);
  const r = yield* roofs.buildSteps();
  return { walls: w, roofs: r, facade: yield* facade.buildSteps() };
}

// ---------- muri e moduli ----------
function* addWalls(b: BuildingData, ring: P2[], top: number, lod: 0 | 1, rand: () => number, walls: GeoBuilder, fac: GeoBuilder): Generator<void, void> {
  const floors = Math.max(1, b.l);
  const doors = shopDoors(b);
  const fh = top / floors;
  const plain = b.k === 'small';
  const industrial = b.k === 'ind';
  // la porta va sul lato più lungo
  let doorEdge = 0, best = 0;
  for (let i = 0; i < ring.length; i++) { const L = dist(ring[i], ring[(i + 1) % ring.length]); if (L > best) { best = L; doorEdge = i; } }
  const shops = b.k === 'res' && floors >= 3 && rand() < 0.45;
  let perim = 0;
  // forte e fornace sono abbandonati: di notte restano bui
  const glow = (t: number, p: V3) => (b.st === 'forte' ? tileUV(t) : litUV(tileUV(t), p));
  for (let i = 0; i < ring.length; i++) {
    const A = ring[i], B = ring[(i + 1) % ring.length];
    const L = dist(A, B);
    const d: P2 = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
    const n: V3 = [d[1], 0, -d[0]];
    const P = (t: number, y: number, depth = 0): V3 => [A[0] + d[0] * t + n[0] * depth, y, A[1] + d[1] * t + n[2] * depth];
    const wallQuad = (t0: number, t1: number, y0: number, y1: number) => {
      if (t1 - t0 < 0.01 || y1 - y0 < 0.01) return;
      walls.quadUV(P(t0, y0), P(t1, y0), P(t1, y1), P(t0, y1), n, [(perim + t0) / WALL_UV, y0 / WALL_UV, (perim + t1) / WALL_UV, y1 / WALL_UV]);
    };
    const bays = plain || L < 2.2 ? 0 : Math.max(1, Math.round(L / (industrial ? 5 : 3.1)));
    if (!bays) { wallQuad(0, L, 0, top); perim += L; continue; }
    const bw = L / bays;
    let doorBay = i === doorEdge && !b.v ? Math.floor(bays / 2) : -1;
    // villa: sotto il corpo centrale e dietro gli archi niente finestre
    const v = b.st === 'villa' ? b.v! : null, across = v ? (x: number, z: number) => (x - v.x) * Math.cos(v.a) - (z - v.z) * Math.sin(v.a) : null;
    const isFront = !!v && Math.abs((A[0] - v.x) * Math.sin(v.a) + (A[1] - v.z) * Math.cos(v.a)) + Math.abs((B[0] - v.x) * Math.sin(v.a) + (B[1] - v.z) * Math.cos(v.a)) < 1;
    const bayShop = new Map<number, ShopData>();
    for (const d of doors) if (d.edge === i) bayShop.set(d.bay, d.shop);
    // campate coperte dalle vetrine (shopfront.ts): qui solo muro
    const front = new Set<number>();
    for (const d of doors) if (d.edge === i && !PLAIN.has(d.shop.t)) for (let q = d.bay - (d.shop.l ?? 0); q <= d.bay + (d.shop.r ?? 0); q++) front.add(q);
    if (bayShop.has(doorBay) || front.has(doorBay)) { let q = 0; while (q < bays && (front.has(q) || bayShop.has(q))) q++; doorBay = q < bays ? q : -1; }
    if (lod === 1 || b.st === 'box') wallQuad(0, L, 0, top);
    if (b.st === 'box') { perim += L; continue; }
    for (let f = 0; f < floors; f++) {
      if (f || i) yield; // un piano di un lato alla volta: un palazzo intero sull'iPhone costava fino a 24 ms
      const y0 = f * fh;
      for (let k = 0; k < bays; k++) {
        const t0 = k * bw;
        // scelta del modulo
        let mod: number = TILE.WIN;
        let ow = Math.min(1.05, bw - 0.9), oh = Math.min(1.6, fh - 1.1), oy = y0 + Math.min(0.95, fh - oh - 0.35);
        // officina: serranda grande al piano terra; casa: portone
        const shopHere = f === 0 ? bayShop.get(k) : undefined;
        if (f === 0 && front.has(k)) mod = -1;
        else if (b.st === 'forte') { if (b.v!.t === 'R') { mod = TILE.ARCH; ow = bw - 0.9; oh = 3.4; oy = 0; } else if (k % 3 === 1) { ow = 1; oh = 1; oy = 1.6; mod = TILE.ARCH; } else mod = -1; }
        else if (isFront && !shopHere && (v!.t === 'B' && f < 2 || Math.abs(across!(A[0] + d[0] * (t0 + bw / 2), A[1] + d[1] * (t0 + bw / 2))) < frontWidth(v!) / 2 + 0.6)) mod = -1;
        else if (b.st === 'villa' && !shopHere) { mod = TILE.TALL; ow = Math.min(1.1, bw - 0.9); oh = f === 2 ? 0.95 : Math.min(f ? 2.2 : 1.9, fh - 0.9); oy = y0 + (f === 2 ? 1 : 0.95); }
        else if (b.st === 'loculi') { mod = TILE.NICHES; ow = bw - 0.35; oh = fh - 1; oy = 0.35; }
        else if (shopHere && (industrial || shopHere.t === 'officina' || shopHere.t === 'garage')) { mod = TILE.SHUTTER; ow = bw - 0.6; oh = Math.min(3.4, fh - 0.5); oy = y0; }
        else if (shopHere?.t === 'casa' || shopHere?.t === 'caserma') { mod = TILE.DOOR; ow = Math.min(shopHere.t === 'casa' ? 1.3 : 1.7, bw - 0.8); oh = Math.min(2.5, fh - 0.4); oy = y0; }
        else if (industrial) { mod = TILE.IND; ow = bw - 1.2; oh = Math.min(2.2, fh * 0.4); oy = y0 + fh - oh - 1; }
        else if (b.k === 'school' && !(f === 0 && k === doorBay)) { mod = TILE.SCHOOL; ow = Math.min(2.4, bw - 0.5); oh = Math.min(2, fh - 0.9); oy = y0 + 0.75; }
        else if (f === 0 && k === doorBay) { mod = TILE.DOOR; ow = Math.min(1.3, bw - 0.8); oh = Math.min(2.5, fh - 0.4); oy = y0; }
        else if (f === 0 && shops && (k % 2 === 0)) { mod = TILE.SHOP; ow = bw - 0.7; oh = Math.min(2.7, fh - 0.4); oy = y0; }
        else if (rand() < 0.12) mod = -1; // muro pieno
        else if (rand() < 0.3) mod = TILE.WIN_CLOSED;
        if (ow < 0.5 || oh < 0.6) mod = -1;
        const ox0 = t0 + (bw - ow) / 2, ox1 = ox0 + ow, oy1 = oy + oh;
        if (lod === 1) {
          if (mod < 0) continue;
          const far = mod === TILE.WIN && bw > ow * 2 + 0.2;
          const w2 = far ? ow : 0;
          fac.quadUV(P(ox0 - w2 / 2, oy, 0.03), P(ox1 + w2 / 2, oy, 0.03), P(ox1 + w2 / 2, oy1, 0.03), P(ox0 - w2 / 2, oy1, 0.03), n, glow(far ? TILE.WIN_FAR : mod, P(t0, y0, 0)));
          continue;
        }
        if (mod < 0) { wallQuad(t0, t0 + bw, y0, y0 + fh); continue; }
        // muro attorno all'apertura
        wallQuad(t0, ox0, y0, y0 + fh); wallQuad(ox1, t0 + bw, y0, y0 + fh);
        wallQuad(ox0, ox1, y0, oy); wallQuad(ox0, ox1, oy1, y0 + fh);
        // spallette (rientranza)
        const D = mod === TILE.SHOP ? 0.12 : 0.22;
        const dn: V3 = [d[0], 0, d[1]], dm: V3 = [-d[0], 0, -d[1]];
        const rv = (q: V3[], nn: V3) => walls.quadUV(q[0], q[1], q[2], q[3], nn, [0, 0, D / WALL_UV, 0.5]);
        rv([P(ox0, oy, 0), P(ox0, oy, -D), P(ox0, oy1, -D), P(ox0, oy1, 0)], dn);
        rv([P(ox1, oy, -D), P(ox1, oy, 0), P(ox1, oy1, 0), P(ox1, oy1, -D)], dm);
        rv([P(ox0, oy1, 0), P(ox1, oy1, 0), P(ox1, oy1, -D), P(ox0, oy1, -D)], [0, -1, 0]);
        if (oy > y0 + 0.01) rv([P(ox0, oy, -D), P(ox1, oy, -D), P(ox1, oy, 0), P(ox0, oy, 0)], [0, 1, 0]);
        // fondo dell'apertura con la tessera dell'atlante
        fac.quadUV(P(ox0, oy, -D), P(ox1, oy, -D), P(ox1, oy1, -D), P(ox0, oy1, -D), n, glow(mod, P(t0, y0, 0)));
        if (mod === TILE.WIN || mod === TILE.WIN_CLOSED) {
          // davanzale in pietra
          const s0 = ox0 - 0.08, s1 = ox1 + 0.08, sy0 = oy - 0.07, sp = 0.09, st = tileUV(TILE.STONE);
          fac.quadUV(P(s0, sy0, sp), P(s1, sy0, sp), P(s1, oy, sp), P(s0, oy, sp), n, st);
          fac.quadUV(P(s0, oy, sp), P(s1, oy, sp), P(s1, oy, 0), P(s0, oy, 0), [0, 1, 0], st);
          fac.quadUV(P(s0, sy0, 0), P(s1, sy0, 0), P(s1, sy0, sp), P(s0, sy0, sp), [0, -1, 0], st);
          // persiane aperte ai lati
          if (mod === TILE.WIN && bw > ow * 2 + 0.2) {
            const su = tileUV(TILE.SHUTTER), e = 0.03;
            fac.quadUV(P(ox0 - ow / 2, oy, e), P(ox0, oy, e), P(ox0, oy1, e), P(ox0 - ow / 2, oy1, e), n, su);
            fac.quadUV(P(ox1, oy, e), P(ox1 + ow / 2, oy, e), P(ox1 + ow / 2, oy1, e), P(ox1, oy1, e), n, su);
          }
        }
      }
    }
    perim += L;
  }
}

// cornicione in pietra sotto la gronda
function addCornice(ring: P2[], top: number, fac: GeoBuilder) {
  const st = tileUV(TILE.STONE), h = 0.22, out = 0.14;
  const off = offsetRing(ring, out);
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    const a = ring[i], b = ring[j], oa = off[i], ob = off[j];
    const L = dist(a, b), n: V3 = [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L];
    fac.quadUV([oa[0], top - h, oa[1]], [ob[0], top - h, ob[1]], [ob[0], top, ob[1]], [oa[0], top, oa[1]], n, st);
    fac.quadUV([a[0], top - h, a[1]], [b[0], top - h, b[1]], [ob[0], top - h, ob[1]], [oa[0], top - h, oa[1]], [0, -1, 0], st);
  }
}

// ---------- tetti ----------
function addRoof(b: BuildingData, ring: P2[], top: number, roofs: GeoBuilder, walls: GeoBuilder) {
  const flatRoof = b.r === 'flat' || b.k === 'ind';
  if (!flatRoof && ring.length === 4 && isRectish(ring)) return hipRoof(offsetRing(ring, OVERHANG), top, roofs);
  if (!flatRoof) {
    const A = Math.abs(signedArea(ring)), P = perimeter(ring);
    for (const d of [Math.min(4, (A / P) * 0.95), Math.min(2, (A / P) * 0.5), ...(b.st === 'villa' ? [1.3, 0.8, 0.5] : [])]) {
      const inner = offsetRing(ring, -d);
      if (validInset(ring, inner)) return insetRoof(offsetRing(ring, OVERHANG), inner, d + OVERHANG, top, roofs, walls);
    }
  }
  // tetto piano: guaina grigia; sul forte, terra ed erba
  const saved = walls.color; walls.color = b.st === 'forte' ? GRASS : DARK;
  flatPoly(ring, top, walls, WALL_UV);
  walls.color = saved;
}

export function roofFace(roofs: GeoBuilder, pts: V3[], eaveA: V3, eaveB: V3) {
  // u lungo la gronda, v lungo la falda (righe di coppi parallele alla gronda)
  const ex = eaveB[0] - eaveA[0], ez = eaveB[2] - eaveA[2], el = Math.hypot(ex, ez) || 1;
  const dx = ex / el, dz = ez / el;
  const n = triNormal(pts[0], pts[1], pts[2]);
  const uvs = pts.map((p) => {
    const rx = p[0] - eaveA[0], rz = p[2] - eaveA[2];
    const u = (rx * dx + rz * dz) / ROOF_UV;
    const across = Math.abs(rx * -dz + rz * dx);
    const v = Math.hypot(across, p[1] - eaveA[1]) / ROOF_UV;
    return [u, v] as [number, number];
  });
  if (pts.length === 4) roofs.quad(pts[0], pts[1], pts[2], pts[3], n, uvs);
  else roofs.poly(pts, [0, 1, 2], n, (p) => uvs[pts.indexOf(p)]);
}

function hipRoof(c: P2[], top: number, roofs: GeoBuilder) {
  const y0 = top - 0.15;
  const e = [0, 1, 2, 3].map((i) => dist(c[i], c[(i + 1) % 4]));
  // ruota in modo che i lati 0 e 2 siano i lunghi
  if (e[0] + e[2] < e[1] + e[3]) { c = [c[1], c[2], c[3], c[0]]; e.push(e.shift()!); }
  const W = (e[1] + e[3]) / 2, Lg = (e[0] + e[2]) / 2;
  const m1: P2 = mid(c[1], c[2]), m3: P2 = mid(c[3], c[0]);
  const ax = m3[0] - m1[0], az = m3[1] - m1[1], al = Math.hypot(ax, az) || 1;
  const k = Lg > W ? W / 2 : al / 2;
  const rise = (W / 2) * PITCH, yr = y0 + rise;
  const R1: V3 = [m1[0] + (ax / al) * k, yr, m1[1] + (az / al) * k];
  const R3: V3 = [m3[0] - (ax / al) * k, yr, m3[1] - (az / al) * k];
  const C = c.map((p) => [p[0], y0, p[1]] as V3);
  roofFace(roofs, [C[0], C[1], R1, R3], C[0], C[1]);
  roofFace(roofs, [C[1], C[2], R1], C[1], C[2]);
  roofFace(roofs, [C[2], C[3], R3, R1], C[2], C[3]);
  roofFace(roofs, [C[3], C[0], R3], C[3], C[0]);
}

function insetRoof(outer: P2[], inner: P2[], d: number, top: number, roofs: GeoBuilder, _walls: GeoBuilder) {
  const y0 = top - 0.15, yr = y0 + d * PITCH;
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    const a: V3 = [outer[i][0], y0, outer[i][1]], b: V3 = [outer[j][0], y0, outer[j][1]];
    roofFace(roofs, [a, b, [inner[j][0], yr, inner[j][1]], [inner[i][0], yr, inner[i][1]]], a, b);
  }
  flatPoly(inner, yr, roofs, ROOF_UV);
}

function flatPoly(ring: P2[], y: number, g: GeoBuilder, scale: number) {
  const tris = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []);
  g.poly(ring.map((p) => [p[0], y, p[1]] as V3), tris.flat(), [0, 1, 0], (p) => [p[0] / scale, p[2] / scale]);
}

// ---------- geometria 2D ----------
const dist = (a: P2, b: P2) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const mid = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const perimeter = (r: P2[]) => r.reduce((s, p, i) => s + dist(p, r[(i + 1) % r.length]), 0);
function triNormal(a: V3, b: V3, c: V3): V3 {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
  return n[1] < 0 ? [-n[0], -n[1], -n[2]] : n;
}
/** toglie punti quasi allineati e lati cortissimi */
function simplify(r: P2[]): P2[] {
  let out = r.slice(), changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length && out.length > 3; i++) {
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const ab = dist(a, b), bc = dist(b, c);
      const cross = ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) / (ab * bc || 1);
      if (ab < 0.4 || Math.abs(cross) < 0.12) { out.splice(i, 1); changed = true; i--; }
    }
  }
  return out;
}
function isRectish(r: P2[]) {
  for (let i = 0; i < 4; i++) {
    const a = r[(i + 3) % 4], b = r[i], c = r[(i + 1) % 4];
    const ux = a[0] - b[0], uz = a[1] - b[1], vx = c[0] - b[0], vz = c[1] - b[1];
    const cos = (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz));
    if (Math.abs(cos) > 0.26) return false;
  }
  return true;
}
/** sposta ogni lato di d verso l'esterno (d<0 = verso l'interno), per anello antiorario */
function offsetRing(r: P2[], d: number): P2[] {
  const n = r.length, out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n];
    const l1 = dist(a, b), l2 = dist(b, c);
    const n1: P2 = [(b[1] - a[1]) / l1, -(b[0] - a[0]) / l1], n2: P2 = [(c[1] - b[1]) / l2, -(c[0] - b[0]) / l2];
    let mx = n1[0] + n2[0], mz = n1[1] + n2[1];
    const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = Math.min(3, 1 / Math.max(0.2, mx * n1[0] + mz * n1[1]));
    out.push([b[0] + mx * d * k, b[1] + mz * d * k]);
  }
  return out;
}
function validInset(outer: P2[], inner: P2[]) {
  if (signedArea(inner) <= signedArea(outer) * 0.05) return false;
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    const ox = outer[j][0] - outer[i][0], oz = outer[j][1] - outer[i][1];
    const ix = inner[j][0] - inner[i][0], iz = inner[j][1] - inner[i][1];
    if (ox * ix + oz * iz <= 0) return false; // lato rovesciato
  }
  // nessun incrocio tra lati non adiacenti
  for (let i = 0; i < inner.length; i++) for (let j = i + 2; j < inner.length; j++) {
    if (i === 0 && j === inner.length - 1) continue;
    if (segX(inner[i], inner[(i + 1) % inner.length], inner[j], inner[(j + 1) % inner.length])) return false;
  }
  return true;
}
function segX(a: P2, b: P2, c: P2, d: P2) {
  const o = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
