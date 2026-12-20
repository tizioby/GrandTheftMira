// Ville venete, barchesse, forte e fornace. Posizione, facciata e spazio per il giardino li calcola tools/villas.ts (campo `v`
// degli edifici); qui c'è il disegno coi pezzi di kit.ts. Malcontenta e Widmann hanno un modello proprio, le altre ne
// condividono uno con misure, colori e dettagli scelti dal numero dell'edificio: ogni villa resta sempre uguale a sé stessa.
import { Kit, lit } from './kit';
import { TILE, tileUV, litUV } from './facade';
import { shopDoors, type BuildingData } from './buildings';
import type { Props } from './props';

/** V villa intera, K facciata su una pianta irregolare, B barchessa con gli archi, M Malcontenta, W Widmann, F forte, R fornace */
export interface Villa { t: 'V' | 'K' | 'B' | 'M' | 'W' | 'F' | 'R'; /** metà della facciata; +z locale verso chi la guarda */ x: number; z: number; a: number; w: number; d: number; /** spazio libero davanti */ f?: number; /** giardino: profondità, larghezza a sinistra e a destra */ g?: [number, number, number] }

const STONE = 0xe9e4d8, GRAVEL = 0xd5ccb8, HEDGE = 0x3f5a2c, IRON = 0x2c2f31, BRICK = 0xa5604a;
const COLORS = [0xf0dfbd, 0xead7ad, 0xe6c98f, 0xd9a07a, 0xf1ece0, 0xe3b98f, 0xcf8f72, 0xf3e7c4, 0xe9d0c0, 0xdcc79a];
const FLOWERS = [0xc23b4e, 0xe0b23a, 0xe8e4ea, 0x9a5fb0, 0xe58aa8];
/** larghezza del corpo centrale sulle piante irregolari e sulle barchesse */
export const frontWidth = (v: Villa) => (v.t === 'B' ? Math.min(8, v.w * 0.28) : Math.min(8, Math.max(4.2, v.w * 0.3), v.w - 0.6));
export const villaColor = (b: BuildingData) => COLORS[b.c % COLORS.length];
/** numero da 0 a n - 1 fisso per edificio; `k` distingue le scelte */
const pick = (b: BuildingData, k: number, n: number) => Math.floor((((b.c + 11) * (k * 37 + 101) * 0.6180339) % 1) * n);
const point = (v: Villa, x: number, z: number): [number, number] => [v.x + x * Math.cos(v.a) + z * Math.sin(v.a), v.z - x * Math.sin(v.a) + z * Math.cos(v.a)];

// ---------- pezzi comuni ----------
/** camino alla veneziana: canna dritta e testa a cono rovesciato */
function chimney(k: Kit, x: number, y: number, z: number, h: number, color: number) {
  k.box(x, y, z, 0.7, h, 0.7, color, { top: false });
  k.lathe(x, y + h, z, [[0.4, 0], [0.66, 0.75], [0.66, 0.9], [0, 1.05]], 8, color);
}
/** fila di finestre coi davanzali e, da vicino, gli scuri aperti */
function windows(k: Kit, x: number, z: number, ry: number, len: number, step: number, floors: { y: number; w: number; h: number; tile?: number }[], shutters: boolean, gap = 0) {
  // attorno al corpo centrale: un gruppo di finestre per lato, senza che ne finisca una a metà sotto la cornice
  if (gap) { const l = (len - gap) / 2 - 0.3, c = Math.cos(ry), s = Math.sin(ry); if (l > 1.5) for (const e of [-1, 1]) { const q = e * ((gap + l) / 2 + 0.3); windows(k, x + q * c, z - q * s, ry, l, l < 2.4 ? l : step, floors, shutters && l > 2.1); } return; }
  if (len < 1.5) return;
  k.windows(x, z, ry, len, step, floors);
  if (!shutters || !k.fine) return;
  const n = Math.max(1, Math.floor(len / step)), c = Math.cos(ry), s = Math.sin(ry);
  for (let i = 0; i < n; i++) {
    const t = (i - (n - 1) / 2) * (len / n);
    for (const f of floors) for (const e of [-1, 1]) { const q = t + e * f.w * 0.75; k.face(TILE.SHUTTER, x + q * c + 0.05 * s, f.y, z - q * s + 0.05 * c, f.w * 0.48, f.h, ry); }
  }
}
/** vaso con palla di bosso */
function pot(k: Kit, x: number, z: number) {
  k.lathe(x, 0, z, [[0.28, 0], [0.42, 0.6], [0.46, 0.7], [0.3, 0.7]], 8, 0xb5674a);
  k.ball(x, 1.15, z, 0.5, HEDGE, 0.5, 8);
}
/** statua sul piedistallo */
function figure(k: Kit, x: number, z: number) {
  k.box(x, 0, z, 0.8, 0.2, 0.8, STONE); k.box(x, 0.2, z, 0.6, 0.9, 0.6, STONE); k.box(x, 1.1, z, 0.76, 0.14, 0.76, STONE, { bottom: true });
  k.statue(x, 1.24, z, 1.75);
}
function fountain(k: Kit, x: number, z: number, r: number) {
  k.sub(x, z, 0, () => {
    k.lathe(0, 0, 0, [[r, 0], [r, 0.5], [r + 0.12, 0.55], [r + 0.12, 0.68], [r - 0.22, 0.68], [r - 0.22, 0.3]], 20, STONE);
    k.water(0.5, r - 0.2);
    k.lathe(0, 0.3, 0, [[0.45, 0], [0.22, 0.4], [0.2, 1], [r * 0.42, 1.35], [r * 0.42, 1.45], [0.2, 1.4], [0.14, 1.9], [0.3, 2.05], [0, 2.3]], 12, STONE);
  });
}

// ---------- corpo centrale: portale, trifora, balcone, frontone ----------
/** davanti al piano z = 0, largo `w`; `low`: lascia libero il piano terra (c'è l'ingresso di un negozio) */
function centre(k: Kit, b: BuildingData, w: number, h: number, y1: number, low: boolean) {
  const fh = Math.min(2.9, h - y1 - 0.9), side = Math.min(1.25, (w - 2.3) / 2 - 0.35), x1 = 1.15 + side / 2 + 0.3;
  if (!low) {
    k.box(0, 0, 0.55, 3, 0.16, 1.1, STONE); k.box(0, 0.16, 0.35, 2.5, 0.14, 0.7, STONE);
    k.face(TILE.PORTAL, 0, 0.3, 0.04, 1.9, Math.min(3, y1 - 0.7));
    if (w > 5.4) for (const s of [-1, 1]) k.face(litUV(tileUV(TILE.TALL), k.p(s * w * 0.34, 1, 0)), s * w * 0.34, 1.1, 0.04, 0.95, 1.8);
  }
  // trifora al piano nobile
  k.face(lit(tileUV(TILE.ARCH), 1 + pick(b, 1, 3)), 0, y1, 0.04, 1.7, fh);
  if (side > 0.5) for (const s of [-1, 1]) k.face(lit(tileUV(TILE.ARCH), pick(b, 2, 4)), s * x1, y1, 0.04, side, fh * 0.92);
  if (k.fine) for (const x of side > 0.5 ? [1, x1 + side / 2 + 0.2] : [1]) for (const s of [-1, 1]) k.lathe(s * x, y1, 0.12, [[0.16, 0], [0.13, fh], [0.22, fh + 0.22]], 7, STONE);
  const bw = side > 0.5 ? 2 * x1 + side + 0.7 : 2.8;
  k.box(0, y1 - 0.22, 0.5, bw, 0.2, 1, STONE, { bottom: true }); k.railing(-bw / 2 + 0.1, 0.9, bw / 2 - 0.1, 0.9, y1, 0.9);
  if (k.fine) for (const s of [-1, 1]) { k.railing(s * (bw / 2 - 0.1), 0.1, s * (bw / 2 - 0.1), 0.9, y1, 0.9); k.box(s * bw * 0.36, y1 - 0.6, 0.35, 0.2, 0.4, 0.6, STONE, { bottom: true }); }
}

// ---------- modello comune ----------
function* villa(k: Kit, b: BuildingData): Generator<void, void> {
  const v = b.v!, { w, d } = v, C = villaColor(b), H = b.h, shutters = pick(b, 3, 3) > 0, tall = H > 8;
  k.at(v.x, v.z, v.a);
  const y1 = tall ? 4.3 : 3.55, f0 = { y: 1.1, w: 1, h: 1.9 }, f1 = { y: y1, w: 1.05, h: tall ? 2.4 : 1.9 }, f2 = { y: 7.75, w: 0.95, h: 0.95 };
  // le ville lunghe hanno il corpo centrale più alto e due ali basse
  const wings = w > 27 && tall, W = wings ? Math.min(20, w * 0.46) : w, low = 6.5;
  const body = (x: number, bw: number, h: number, floors: { y: number; w: number; h: number }[], skip: number, ends: number[], back: number) => {
    k.box(x, 0, -d / 2, bw, h, d, C, { top: false });
    k.box(x, 0, -d / 2, bw + 0.2, 0.7, d + 0.2, STONE);
    if (k.fine) k.box(x, y1 - 0.45, -d / 2, bw + 0.12, 0.18, d + 0.12, STONE, { bottom: true });
    k.box(x, h - 0.3, -d / 2, bw + 0.6, 0.3, d + 0.6, STONE, { bottom: true });
    k.hip(x, h, -d / 2, bw >= d ? bw : d, bw >= d ? d : bw, Math.min(bw, d) * 0.22, Math.abs(bw - d));
    windows(k, x, 0, 0, bw - 1, 2.7, floors, shutters, skip);
    windows(k, x, -d, Math.PI, bw - 1, back, floors, shutters);
    for (const s of ends) windows(k, x + (s * bw) / 2, -d / 2, (s * Math.PI) / 2, d - 1.2, 3, floors, shutters);
  };
  const cw = Math.max(Math.min(W * 0.36, 8.4), Math.min(3.4, w - 0.4)), style = W < 9 ? 3 : pick(b, 4, 4), floors = tall ? [f0, f1, f2] : [f0, f1];
  if (W < d && !wings) {
    // pianta più profonda che larga: il colmo corre verso l'interno, come nel tetto a padiglione girato
    k.box(0, 0, -d / 2, W, H, d, C, { top: false }); k.box(0, 0, -d / 2, W + 0.2, 0.7, d + 0.2, STONE); k.box(0, H - 0.3, -d / 2, W + 0.6, 0.3, d + 0.6, STONE, { bottom: true });
    k.sub(0, -d / 2, Math.PI / 2, () => k.hip(0, H, 0, d, W, W * 0.22, d - W));
    windows(k, 0, 0, 0, W - 1, 2.7, floors, shutters, cw); windows(k, 0, -d, Math.PI, W - 1, 2.9, floors, shutters);
    for (const s of [-1, 1]) windows(k, (s * W) / 2, -d / 2, (s * Math.PI) / 2, d - 1.2, 3, floors, shutters);
  } else body(0, W, H, floors, cw, [-1, 1], 2.9);
  yield;
  if (wings) for (const s of [-1, 1]) { const q = (w - W) / 2; body(s * (W / 2 + q / 2), q, low, [f0, { ...f1, y: 4, h: 1.7 }], 0, [s], 3); yield; }
  // corpo centrale: 0 frontone rialzato, 1 frontone sul tetto, 2 abbaino con volute, 3 liscio
  const up = style === 0 ? 1.7 : 0;
  if (style < 2) {
    k.box(0, 0, -0.6, cw, H + up, 1.7, C); k.box(0, H + up - 0.3, -0.6, cw + 0.4, 0.3, 2.1, STONE, { bottom: true });
    k.pediment(0, H + up, -1, cw + 0.2, cw * 0.2, 2.6, C, 0.26);
    if (k.fine) k.face(lit(tileUV(TILE.ROSE), 0), 0, H + up + 0.15, 0.34, cw * 0.13, cw * 0.13);
    for (const s of [-1, 0, 1]) if (s ? pick(b, 5, 2) : true) k.statue(s * cw * 0.5, H + up + (s ? 0.2 : cw * 0.2 + 0.25), -0.4, 1.5);
    if (k.fine) for (const s of [-1, 1]) k.box(s * (cw / 2 - 0.22), 0.7, 0.27, 0.44, H + up - 1, 0.14, STONE, { top: false });
  } else if (style === 2) {
    k.box(0, H - 0.1, -1.4, cw * 0.66, 2.5, 2.6, C); k.face(lit(tileUV(TILE.ARCH), 2), 0, H + 0.35, -0.06, 1.2, 1.7);
    for (const s of [-1, 1]) { k.face(litUV(tileUV(TILE.TALL), k.p(s, H, 0)), s * cw * 0.22, H + 0.35, -0.06, 0.6, 1.4); k.cyl(s * cw * 0.45, H, -0.6, 0.28, 1.9, 6, STONE, 0.02); }
    k.pediment(0, H + 2.4, -1.4, cw * 0.72, 1, 2.8, C, 0.2);
  }
  k.sub(0, style < 2 ? 0.25 : 0, 0, () => {
    centre(k, b, cw, H, y1, false);
    if (tall && cw > 4) for (const x of [-cw * 0.3, 0, cw * 0.3]) k.face(litUV(tileUV(TILE.TALL), k.p(x, 7.75, 0)), x, 7.75, 0.04, 0.9, 0.9);
  });
  yield;
  for (const s of [-1, 1]) if (W > 7) chimney(k, s * W * 0.31, H, -d * 0.68, Math.min(W, d) * 0.22 + 0.9, C);
  if (wings) for (const s of [-1, 1]) chimney(k, s * w * 0.4, low, -d * 0.35, 2.6, C);
  if ((v.f ?? 0) >= 2) for (const s of [-1, 1]) pot(k, s * 2.1, 0.9);
  yield;
}

/** facciata appoggiata a un edificio di pianta irregolare (i muri li disegna buildings.ts con le finestre da villa) */
function* front(k: Kit, b: BuildingData): Generator<void, void> {
  const v = b.v!, C = villaColor(b), H = b.h, cw = frontWidth(v);
  k.at(v.x, v.z, v.a);
  // un negozio vicino al centro: il corpo centrale comincia sopra l'insegna
  const low = doorsOn(b).some((u) => Math.abs(u) < cw / 2 + 2.2), y1 = H > 8 ? 4.3 : 3.6, y0 = low ? 3.5 : 0;
  k.box(0, y0, -0.35, cw, H + 1.2 - y0, 1.2, C, { bottom: low }); k.box(0, H + 0.95, -0.35, cw + 0.4, 0.25, 1.6, STONE, { bottom: true });
  k.pediment(0, H + 1.2, -0.7, cw + 0.2, cw * 0.2, 2.2, C, 0.26);
  for (const s of [-1, 0, 1]) k.statue(s * cw * 0.5, H + 1.25 + (s ? 0.1 : cw * 0.2 + 0.2), -0.4, 1.5);
  for (const s of [-1, 1]) k.box(s * (cw / 2 - 0.22), Math.max(y0, 0.7), 0.27, 0.44, H + 0.2 - Math.max(y0, 0.7), 0.14, STONE, { top: false, bottom: low });
  yield;
  k.sub(0, 0.27, 0, () => {
    centre(k, b, cw - 0.7, H, y1, low);
    if (H > 8) for (const x of [-cw * 0.27, 0, cw * 0.27]) k.face(litUV(tileUV(TILE.TALL), k.p(x, 7.75, 0)), x, 7.75, 0.04, 0.9, 0.9);
  });
  if ((v.f ?? 0) >= 2 && !low) for (const s of [-1, 1]) pot(k, s * 2.1, 1);
  yield;
}

/** posizione lungo la facciata degli ingressi dei negozi */
function doorsOn(b: BuildingData) {
  const v = b.v!, c = Math.cos(v.a), s = Math.sin(v.a);
  return shopDoors(b).map((d) => [(d.x - v.x) * c - (d.z - v.z) * s, (d.x - v.x) * s + (d.z - v.z) * c]).filter((q) => Math.abs(q[1]) < 1).map((q) => q[0]);
}

/** barchessa: portico cieco ad archi con semicolonne lungo tutta la facciata, statue sul cornicione */
function* barchessa(k: Kit, b: BuildingData): Generator<void, void> {
  const v = b.v!, C = villaColor(b), doors = doorsOn(b), n = Math.max(3, Math.round(v.w / 3.9)), step = v.w / n, top = Math.min(5.5, b.h - 1), over = b.h > top + 3;
  k.at(v.x, v.z, v.a);
  const shop = (x: number) => doors.some((u) => Math.abs(u - x) < step / 2 + 1.7);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step - v.w / 2;
    if (shop(x)) { k.box(x, 3.6, 0.13, step, top - 3.6, 0.26, C, { bottom: true, top: false }); continue; }
    k.box(x, 0, 0.13, step, top, 0.26, C, { top: false });
    k.face(TILE.ARCH, x, 0.1, 0.3, step * 0.66, top * 0.82);
    if (k.fine) { k.box(x, 0, 0.45, step * 0.7, 0.12, 0.4, STONE); k.box(x, top * 0.82 + 0.02, 0.3, 0.35, 0.45, 0.18, STONE, { bottom: true }); }
    if (i % 4 === 3) yield;
  }
  for (let i = 0; i <= n; i++) {
    const x = Math.max(-v.w / 2 + 0.3, Math.min(v.w / 2 - 0.3, i * step - v.w / 2));
    if (shop(x)) continue;
    if (!k.fine) { k.box(x, 0, 0.35, 0.5, top, 0.4, STONE, { top: false }); continue; }
    k.box(x, 0, 0.36, 0.8, 0.5, 0.6, STONE); k.lathe(x, 0.5, 0.34, [[0.32, 0], [0.26, top - 0.9], [0.42, top - 0.5]], 8, STONE);
    if (i % 5 === 4) yield;
  }
  k.box(0, top, 0.25, v.w + 0.2, 0.4, 0.9, STONE, { bottom: true });
  // timpano al centro, sopra il tetto
  const cw = frontWidth(v);
  if (over) { k.box(0, top + 0.4, -0.3, cw, b.h + 0.9 - top - 0.4, 1, C); k.sub(0, 0.2, 0, () => { for (const x of [-cw * 0.28, 0, cw * 0.28]) k.face(lit(tileUV(TILE.ARCH), x ? 0 : 2), x, top + 0.9, 0.04, cw * 0.2, Math.min(2.6, b.h - top - 1)); }); }
  const y = over ? b.h + 0.9 : b.h;
  k.box(0, y - 0.25, -0.6, cw + 0.5, 0.25, 2, STONE, { bottom: true });
  k.pediment(0, y, -0.6, cw + 0.3, cw * 0.22, 1.8, C, 0.26);
  for (const s of [-1, 0, 1]) k.statue(s * cw * 0.5, y + (s ? 0.1 : cw * 0.22 + 0.2), -0.4, 1.6);
  yield;
}

// ---------- giardino all'italiana ----------
const GATE = 3.6;
/** aiuole: x, z, larghezza, profondità (specchiate ai due lati del viale) */
function beds(v: Villa) {
  const [f, l, r] = v.g!, out: [number, number, number, number][] = [], n = f > 18 ? 2 : 1, len = Math.min(7, (f - 5.5) / n - 1.6);
  if (f < 11) return out;
  for (const s of [-1, 1]) {
    const w = Math.min(7, (s < 0 ? l : r) - 4.6);
    if (w < 2) continue;
    for (let i = 0; i < n; i++) out.push([s * (2.6 + w / 2), 4 + (i + 0.5) * ((f - 5.5) / n), w, len]);
  }
  return out;
}
const hasFountain = (v: Villa) => !!v.g && v.g[0] >= 22 && Math.min(v.g[1], v.g[2]) > 8;
/** statue ai lati del viale */
const figures = (v: Villa): [number, number][] => { const f = v.g![0], zs = hasFountain(v) ? [f * 0.25, f * 0.8] : f > 15 ? [f * 0.35, f * 0.75] : [f * 0.62]; return Math.min(v.g![1], v.g![2]) < 3.2 ? [] : zs.flatMap((z) => [[-2.1, z], [2.1, z]] as [number, number][]); };
function* garden(k: Kit, b: BuildingData): Generator<void, void> {
  const v = b.v!, [f, l, r] = v.g!, style = pick(b, 6, 3);
  k.at(v.x, v.z, v.a);
  k.box(0, 0, (f + 1) / 2, 2.8, 0.05, f - 1, GRAVEL); k.box((r - l) / 2, 0, 1.9, Math.min(l + r - 2, v.w), 0.045, 2, GRAVEL);
  // muretto e cancellata sul fronte
  const z = f - 0.3;
  for (const s of [-1, 1]) {
    const e = s < 0 ? l : r, len = e - GATE / 2 - 0.8, c = s * (GATE / 2 + 0.8 + len / 2);
    k.box(s * (GATE / 2 + 0.4), 0, z, 0.8, 2.7, 0.8, STONE, { top: false }); k.box(s * (GATE / 2 + 0.4), 2.7, z, 1.05, 0.2, 1.05, STONE, { bottom: true });
    if (style === 0) k.statue(s * (GATE / 2 + 0.4), 2.9, z, 1.5); else if (style === 1) k.ball(s * (GATE / 2 + 0.4), 3.25, z, 0.38, STONE); else k.lathe(s * (GATE / 2 + 0.4), 2.9, z, [[0.2, 0], [0.4, 0.5], [0.3, 0.6], [0, 1.1]], 8, STONE);
    if (len > 0.5) {
      k.box(c, 0, z, len, 0.8, 0.35, b.c % 2 ? STONE : BRICK); k.box(c, 0.8, z, len, 0.1, 0.5, STONE, { bottom: true });
      k.box(c, 1.85, z, len, 0.06, 0.06, IRON, { bottom: true });
      if (k.fine) k.row(Math.round(len / 0.32), (_, t) => k.box(c + (t - 0.5) * (len - 0.2), 0.9, z, 0.04, 1.15, 0.04, IRON, { top: false }));
    }
    // battente di ferro aperto verso l'interno
    k.sub(s * (GATE / 2), z - 0.2, s * 1.35, () => {
      const g = -s * 0.85; k.box(g, 2.1, 0, 1.7, 0.07, 0.07, IRON, { bottom: true }); k.box(g, 0.2, 0, 1.7, 0.07, 0.07, IRON, { bottom: true });
      if (k.fine) k.row(8, (_, t) => k.box(g + (t - 0.5) * 1.65, 0.1, 0, 0.045, 2.3, 0.045, IRON, { top: false }));
    });
    // siepe di lato: finisce prima della casa, così dal giardino si esce anche di lì
    k.box(s * (e - 0.4), 0, (f + 2) / 2, 0.8, 1.5, f - 3.2, HEDGE);
  }
  yield;
  for (const [x, zz, w, d] of beds(v)) {
    const t = 0.45;
    for (const s of [-1, 1]) { k.box(x, 0, zz + s * (d / 2 - t / 2), w, 0.5, t, HEDGE); k.box(x + s * (w / 2 - t / 2), 0, zz, t, 0.5, d - 2 * t, HEDGE); }
    k.lathe(x, 0, zz, [[0.65, 0], [0.5, 0.9], [0, 2.4]], 8, HEDGE);
    if (k.fine) {
      const color = FLOWERS[pick(b, 7, FLOWERS.length)], color2 = FLOWERS[pick(b, 8, FLOWERS.length)];
      for (let i = 0; i < 16; i++) { const a = i * 0.3927, q = i % 2; k.tulip(x + Math.sin(a) * (w / 2 - 1), 0.05, zz + Math.cos(a) * (d / 2 - 1), 0.17, 0.42, a, q ? color : color2); }
    }
    yield;
  }
  for (const [x, zz] of figures(v)) figure(k, x, zz);
  if (hasFountain(v)) { k.sub(0, f * 0.52, 0, () => k.cyl(0, 0, 0, 3.9, 0.055, 18, GRAVEL)); fountain(k, 0, f * 0.52, 1.8); }
  yield;
}

// ---------- Villa Foscari "La Malcontenta": blocco alto sul basamento, pronao ionico e le due scale ----------
function* malcontenta(k: Kit, b: BuildingData): Generator<void, void> {
  const v = b.v!, W = v.w, D = v.d - 4.6, zc = -4.6 - D / 2, C = 0xf0e8d6, B0 = 3.4, H = 13.4, P = 13.7;
  k.at(v.x, v.z, v.a);
  k.box(0, 0, zc, W, H, D, C, { top: false });
  k.box(0, 0, zc, W + 0.3, 0.5, D + 0.3, STONE); k.box(0, B0 - 0.15, zc, W + 0.3, 0.3, D + 0.3, STONE, { bottom: true });
  k.box(0, 9.9, zc, W + 0.5, 0.45, D + 0.5, STONE, { bottom: true }); k.box(0, H - 0.4, zc, W + 0.9, 0.4, D + 0.9, STONE, { bottom: true });
  k.hip(0, H, zc, W, D, 3.1, W - D);
  // bugnato: le righe dell'intonaco
  if (k.fine) for (const y of [4.6, 5.6, 6.6, 7.6, 8.6, 9.4, 11, 12]) k.box(0, y, zc, W + 0.03, 0.05, D + 0.03, 0xc9bfa9, { top: false });
  yield;
  const floors = [{ y: 1, w: 1, h: 1.3 }, { y: 4.5, w: 1.25, h: 3.4 }, { y: 10.9, w: 1.1, h: 1.2 }];
  for (const s of [-1, 1]) {
    k.windows(s * 9.7, -4.6, 0, 5, 2.4, floors); k.windows((s * W) / 2, zc, (s * Math.PI) / 2, D - 2, 3.4, floors);
    k.windows(s * 9.2, -4.6 - D, Math.PI, 6, 2.9, floors);
    yield;
  }
  // retro: la grande finestra termale sopra le tre porte-finestre
  k.sub(0, -4.6 - D, Math.PI, () => {
    k.box(0, 0, 0.2, 10, 12.4, 0.6, C); k.pediment(0, 12.4, 0, 10.4, 2.1, 1.4, C, 0.3);
    for (const x of [-3, 0, 3]) { k.face(litUV(tileUV(TILE.TALL), k.p(x, 4.4, 0)), x, 4.2, 0.54, 1.6, 3.4); k.face(TILE.TALL, x, 0.8, 0.54, 1.2, 1.6); }
    k.face(lit(tileUV(TILE.ARCH), 2), 0, 8.1, 0.54, 3.4, 3.8); for (const s of [-1, 1]) k.face(lit(tileUV(TILE.ARCH), 1), s * 2.9, 8.1, 0.54, 2, 2.9);
  });
  yield;
  // pronao
  k.box(0, 0, -2.3, P, B0, 4.6, C); k.box(0, B0 - 0.2, -2.3, P + 0.3, 0.25, 4.7, STONE, { bottom: true });
  for (const x of [-4.6, 0, 4.6]) k.face(TILE.ARCH, x, 0.2, 0.04, 1.6, 2.5);
  const col = (x: number, z: number) => {
    k.box(x, B0, z, 1, 0.3, 1, STONE); k.lathe(x, B0 + 0.3, z, [[0.46, 0], [0.4, 0.2], [0.4, 2], [0.34, 5.7], [0.42, 5.8]], 12, 0xd9b49a);
    k.box(x, B0 + 6.1, z, 1.05, 0.35, 0.85, STONE, { bottom: true });
  };
  for (let i = 0; i < 6; i++) { col(-5.9 + i * 2.36, -0.7); if (i === 2) yield; }
  for (const s of [-1, 1]) col(s * 5.9, -3.2);
  k.box(0, 9.85, -2.1, P - 0.6, 1.1, 5, C, { bottom: true }); k.box(0, 10.75, -2.1, P, 0.3, 5.4, STONE, { bottom: true });
  k.pediment(0, 11.05, -2.1, P - 0.2, 2.6, 5, C, 0.34);
  k.sub(0, -4.6, 0, () => { k.face(TILE.PORTAL, 0, B0, 0.05, 2.4, 4.4); for (const s of [-1, 1]) k.face(litUV(tileUV(TILE.TALL), k.p(s, 5, 0)), s * 3.6, B0 + 0.9, 0.05, 1.4, 3.2); });
  k.railing(-5.4, -0.55, 5.4, -0.55, B0, 0.95);
  yield;
  // scale: una rampa per lato, dal giardino fino al pronao
  for (const s of [-1, 1]) {
    const n = k.fine ? 16 : 5, L = 9.4, x = s * (P / 2 + 1.1);
    k.row(n, (i) => k.box(x, 0, 6.6 - ((i + 0.5) * L) / n, 2.2, (B0 * (i + 1)) / n, L / n, STONE));
    k.box(x, 0, -3.7, 2.2, B0, 1.8, C);
    for (const e of [-1, 1]) k.beam(x + e * 1.1, 0.75, 6.7, x + e * 1.1, B0 + 0.8, -2.6, 0.24, 0.2, STONE);
    if (k.fine) for (const e of [-1, 1]) k.row(9, (_, t) => k.box(x + e * 1.1, B0 * t, 6.5 - t * 9, 0.16, 0.75, 0.16, STONE, { top: false }));
    k.box(x, 0, 7, 2.7, 0.06, 1.4, GRAVEL);
    yield;
  }
  // i camini alti, riconoscibili da lontano
  for (const [x, z] of [[-6.5, -9], [6.5, -9], [-6.5, -18], [6.5, -18]]) { k.box(x, H, z, 1, 4.2, 1, C, { top: false }); k.lathe(x, H + 4.2, z, [[0.55, 0], [1.05, 1.2], [1.05, 1.4], [0, 1.7]], 8, C); }
  yield;
}

// ---------- Villa Widmann: rococò, facciata liscia col fastigio curvo ----------
function* widmann(k: Kit, b: BuildingData): Generator<void, void> {
  const v = b.v!, W = v.w, D = v.d, C = 0xf2e3d0, H = 9.4, cw = 8.6;
  k.at(v.x, v.z, v.a);
  k.box(0, 0, -D / 2, W, H, D, C, { top: false }); k.box(0, 0, -D / 2, W + 0.2, 0.8, D + 0.2, STONE);
  k.box(0, 3.9, -D / 2, W + 0.16, 0.2, D + 0.16, STONE, { bottom: true }); k.box(0, H - 0.35, -D / 2, W + 0.7, 0.35, D + 0.7, STONE, { bottom: true });
  k.hip(0, H, -D / 2, W, D, 2.7, W - D);
  const floors = [{ y: 1.1, w: 1.1, h: 2.1 }, { y: 4.5, w: 1.15, h: 2.5 }, { y: 7.8, w: 1, h: 0.9 }];
  yield;
  for (const s of [-1, 1]) windows(k, (s * W) / 2, -D / 2, (s * Math.PI) / 2, D - 1.4, 2.9, floors, true);
  yield;
  // davanti e dietro uguali: guarda sia il Naviglio sia il parco
  for (const r of [0, Math.PI]) {
    k.sub(0, r ? -D : 0, r, () => {
      for (const s of [-1, 1]) windows(k, s * (W + cw) / 4, 0, 0, (W - cw) / 2 - 0.6, 2.5, floors, true);
      k.box(0, 0, -0.7, cw, 12, 2, C, { top: false }); k.box(0, 11.7, -0.7, cw + 0.4, 0.3, 2.4, STONE, { bottom: true });
      for (const s of [-1, 1]) k.box(s * (cw / 2 - 0.3), 0.8, 0.34, 0.6, 10.9, 0.14, STONE, { top: false });
      // fastigio curvo: spicchi ad arco con la cornice
      const n = k.fine ? 12 : 6, R = cw / 2, y = (t: number) => 12 + 2.1 * Math.sin(t * Math.PI) ** 0.8;
      for (let i = 0; i < n; i++) {
        const a = i / n, e = (i + 1) / n, x0 = -R + a * cw, x1 = -R + e * cw, h = Math.min(y(a), y(e));
        for (const q of [0.25, -0.75]) { if (h > 12) k.wall(q > 0 ? x0 : x1, q, q > 0 ? x1 : x0, q, 12, h, C); }
        k.beam(x0, y(a), -0.25, x1, y(e), -0.25, 1.3, 0.28, STONE);
      }
      k.face(lit(tileUV(TILE.ROSE), 2), 0, 12, 0.3, 1.5, 1.5);
      for (const s of [-1, 0, 1]) k.statue(s * (R + (s ? -0.1 : 0)), s ? 12 : 14.2, -0.25, 1.7);
      k.sub(0, 0.3, 0, () => { centre(k, b, cw - 1.2, H, 4.5, false); for (const x of [-2.4, 0, 2.4]) k.face(litUV(tileUV(TILE.TALL), k.p(x, 8.6, r)), x, 8.7, 0.04, 1.1, 1.9); });
    });
    yield;
  }
  for (const s of [-1, 1]) for (const z of [-3.4, -D + 3.4]) chimney(k, s * 8, H + 0.6, z, 2.4, C);
  // nel parco: la fontana in mezzo al vialetto rotondo, coi ninfei di pietra attorno
  k.at(PARK.x, PARK.z); fountain(k, 0, 0, 3);
  for (const a of PARK_ST) figure(k, Math.sin(a) * 6.6, Math.cos(a) * 6.6);
  for (const a of PARK_BED) k.sub(Math.sin(a) * 6.6, Math.cos(a) * 6.6, a, () => {
    k.box(0, 0, 0, 2.6, 0.45, 1.1, HEDGE);
    if (k.fine) for (let i = 0; i < 6; i++) k.tulip(-1 + i * 0.4, 0.4, (i % 2) * 0.4 - 0.2, 0.18, 0.4, i, FLOWERS[i % 2 ? 0 : 2]);
  });
  yield;
}
const PARK = { x: 1771.6, z: -997 }, PARK_ST = [0.4, 1.6, 2.7, 3.6, 4.7, 5.9], PARK_BED = [1, 2.15, 4.15, 5.3];

// ---------- forte e fornace ----------
function* forte(k: Kit, b: BuildingData): Generator<void, void> {
  const v = b.v!;
  k.at(v.x, v.z, v.a);
  // porta d'ingresso in pietra e cannoniere
  k.box(0, 0, -0.6, 9, 6.4, 2, BRICK); k.box(0, 6.4, -0.6, 9.5, 0.4, 2.5, STONE, { bottom: true });
  for (const s of [-1, 1]) { k.box(s * 3.6, 0, 0.5, 1.2, 6.4, 0.4, STONE, { top: false }); k.ball(s * 3.9, 7.25, -0.4, 0.45, STONE); }
  k.face(TILE.ARCH, 0, 0, 0.45, 4, 4.6); k.box(0, 4.7, 0.5, 5, 0.3, 0.4, STONE, { bottom: true }); k.box(0, 5.1, 0.46, 3, 0.8, 0.16, STONE, { bottom: true });
  yield;
  const n = 4;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const x = s * (6.2 + i * 2.7); k.box(x, 1.3, 0.08, 1.7, 1.4, 0.24, STONE, { bottom: true }); k.face(TILE.ARCH, x, 1.5, 0.22, 1.1, 1); }
  k.flag(0, 6.8, -0.8, 5.5, 0);
  yield;
}
function* fornace(k: Kit, b: BuildingData): Generator<void, void> {
  const v = b.v!, cx = -1631.5, cz = 874.5;
  // ciminiera in mattoni con gli anelli di ferro, e il tetto rialzato del forno
  k.at(cx, cz, v.a);
  k.box(0, 5.5, 0, 34, 1.6, 8, BRICK, { top: false }); k.hip(0, 7.1, 0, 34, 8, 2.4, 25, 0.9);
  yield;
  k.box(0, 5, 0, 4.4, 5.4, 4.4, BRICK); k.box(0, 10.4, 0, 4.8, 0.4, 4.8, STONE, { bottom: true });
  k.lathe(0, 10.8, 0, [[1.7, 0], [1.15, 17], [1.45, 17.4], [1.45, 18.2], [0.9, 18.2]], 14, 0x9a5743);
  for (const y of [14, 18, 22, 26]) { const r = 1.7 - ((y - 10.8) / 17) * 0.55 + 0.05; k.lathe(0, y, 0, [[r, 0], [r, 0.18]], 14, IRON); }
  yield;
}

/** disegno degli edifici con una villa del blocco */
export function villaMarks(key: string, list: BuildingData[]) {
  return list.filter((b) => b.v).map((b) => ({
    key, *build(k: Kit): Generator<void, void> {
      yield* { V: villa, K: front, B: barchessa, M: malcontenta, W: widmann, F: forte, R: fornace }[b.v!.t](k, b);
      if (b.v!.g) yield* garden(k, b);
    },
  }));
}

/** ostacoli piccoli, cipressi e lampioni dei giardini */
export function dressVillas(P: Props, list: BuildingData[]) {
  for (const b of list) {
    const v = b.v; if (!v) continue;
    const solid = (x: number, z: number, w: number, d: number) => {
      // a tratti corti: gli ostacoli piccoli si cercano dal primo vertice
      const along = w > d, L = Math.max(w, d), n = Math.ceil(L / 4.5);
      for (let i = 0; i < n; i++) { const o = ((i + 0.5) / n - 0.5) * L, X = along ? x + o : x, Z = along ? z : z + o, a = (along ? L / n : w) / 2, e = (along ? d : L / n) / 2; P.solids.push([...point(v, X - a, Z - e), ...point(v, X + a, Z - e), ...point(v, X + a, Z + e), ...point(v, X - a, Z + e)]); }
    };
    const tree = (x: number, z: number, kind: number) => { const q = point(v, x, z); P.trees.push(q[0], q[1], (b.c + x) % 6, 0.8, kind); solid(x, z, 0.56, 0.56); };
    if (v.t === 'M') { for (const s of [-1, 1]) { solid(s * 7.95, 1, 2.4, 11.4); solid(s * 3.4, -2.3, 6.8, 4.6); } continue; }
    if (v.t === 'W') for (const [a, r] of [...[0, 1, 2, 3, 4, 5].map((i) => [i * 1.047, 1.6]), ...PARK_ST.map((q) => [q, 6.6]), ...PARK_BED.map((q) => [q, 6.6])]) {
      const x = PARK.x + Math.sin(a) * r, z = PARK.z + Math.cos(a) * r, h = r < 2 ? 1.5 : 0.5; P.solids.push([x - h, z - h, x + h, z - h, x + h, z + h, x - h, z + h]);
    }
    if ('VK'.includes(v.t) && (v.f ?? 0) >= 2 && !(v.t === 'K' && doorsOn(b).length)) for (const s of [-1, 1]) solid(s * 2.1, 0.95, 0.8, 0.8);
    if (!v.g) continue;
    const [f, l, r] = v.g, z = f - 0.3;
    for (const s of [-1, 1]) {
      const e = s < 0 ? l : r, len = e - GATE / 2;
      solid(s * (GATE / 2 + len / 2), z, len, 0.5); solid(s * (e - 0.4), (f + 2) / 2, 0.8, f - 3.2);
      solid(s * (GATE / 2 + 0.2), z - 1, 0.25, 1.6);
      if (e > 6.5) for (let q = 5; q < f - 2; q += 5.5) tree(s * (e - 1.6), q, 1);
      const q = point(v, s * 2, f - 2.4); if (f > 9) { P.lamps.push(q[0], q[1], v.a); solid(s * 2, f - 2.4, 0.24, 0.24); }
    }
    for (const [x, q, w, d] of beds(v)) solid(x, q, w, d);
    for (const [x, q] of figures(v)) solid(x, q, 0.8, 0.8);
    if (hasFountain(v)) solid(0, f * 0.52, 3.5, 3.5);
  }
}
