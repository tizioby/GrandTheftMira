// Chiese, campanili, cappelle, capitelli e cimiteri, coi pezzi di kit.ts. Le chiese grandi sono modellate una per una guardando
// foto vere (Wikimedia Commons, solo come riferimento); oratori e cappelle condividono un modello che cambia con misure e stile.
// Muri di cinta, cancelli e tombe dei cimiteri li calcola tools/cemeteries.ts (`cem` nei blocchi).
import { Kit, BRICKS, sub, lit, frame, go, solid, round, type Frame } from './kit';
import { TILE, tileUV } from './facade';
import type { BuildingData } from './buildings';
import type { Props } from './props';

type P2 = [number, number];
const STONE = 0xe9e4d8, WHITE = 0xf1ece0, CREAM = 0xeedfb4, BRICK = BRICKS + 0xa5604a, TAN = BRICKS + 0xb5865f, OCHRE = 0xd9b27a, LEAD = 0x8d9490, CONC = 0xbdbbb3, IRON = 0x2c2f31, SLATE = 0x4d4f50, GRAVEL = 0xd5ccb8;
const pairs = (p: number[]): P2[] => Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i], p[2 * i + 1]]);

// ---------- pezzi comuni ----------
function cross(k: Kit, x: number, y: number, z: number, h: number, color = IRON, t = 0.1) {
  k.box(x, y, z, t, h, t, color); k.box(x, y + h * 0.62, z, h * 0.56, t, t, color, { bottom: true });
}
/** archetti sotto la gronda, da (x0, y0) a (x1, y1) sul piano z */
function corbels(k: Kit, x0: number, y0: number, x1: number, y1: number, z: number, color: number) {
  const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / 0.85));
  k.beam(x0, y0, z, x1, y1, z, 0.22, 0.28, color);
  if (k.fine) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.box(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - 0.62, z - 0.03, 0.2, 0.55, 0.15, color, { bottom: true, top: false }); }
}
/** ghiera di un arco a tutto sesto sul piano z */
function arch(k: Kit, x: number, y: number, z: number, r: number, t: number, color: number, d = 0.22) {
  const n = k.fine ? 10 : 5;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI; k.beam(x - Math.cos(a) * r, y + Math.sin(a) * r, z, x - Math.cos(b) * r, y + Math.sin(b) * r, z, d, t, color); }
}
/** gradini davanti alla porta */
function steps(k: Kit, w: number, n = 3, x = 0, z = 0) { for (let i = 0; i < n; i++) { const d = 0.38 * (n - i); k.box(x, 0.1 * i, z + d / 2, w + 0.7 * (n - i), 0.1, d, STONE); } }
/** porta con cornice in pietra; tim: 1 timpano, 2 lunetta, 0 architrave */
function door(k: Kit, x: number, y: number, z: number, w: number, h: number, tim: number) {
  k.face(TILE.PORTAL, x, y, z + 0.05, w, h);
  for (const s of [-1, 1]) k.box(x + s * (w / 2 + 0.16), y, z + 0.08, 0.32, h, 0.18, STONE, { top: false });
  k.box(x, y + h, z + 0.14, w + 0.9, 0.3, 0.34, STONE, { bottom: true });
  if (tim === 1) k.pediment(x, y + h + 0.3, z + 0.14, w + 0.9, 0.75, 0.34, STONE);
  if (tim === 2) k.face(lit(tileUV(TILE.ARCH), 2), x, y + h + 0.3, z + 0.05, w * 0.9, w * 0.62);
}
const octagon = (r: number): P2[] => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) * Math.PI) / 4; return [Math.sin(a) * r, Math.cos(a) * r]; });
/** corpo con tetto a due falde, cornicione in pietra e `win.n` finestre ad arco per fianco; colmo lungo z, facciata in z = 0 */
function nave(k: Kit, x: number, z: number, w: number, d: number, h: number, g: number, color: number, win?: { n: number; y: number; w: number; h: number }, over = 0.4) {
  k.box(x, 0, z - d / 2, w, h, d, color, { top: false }); k.gable(x, h, z - d / 2, w, d, g, color, over);
  for (const s of [-1, 1]) {
    k.box(x + s * (w / 2 + 0.06), h - 0.45, z - d / 2, 0.2, 0.4, d, STONE, { bottom: true });
    if (win) k.windows(x + (s * w) / 2, z - d / 2, (s * Math.PI) / 2, d - 1.6, (d - 1.6) / win.n - 0.01, [{ y: win.y, w: win.w, h: win.h, tile: TILE.ARCH }]);
  }
}
/** navata laterale col tetto a una falda, appoggiata in x al fianco s (-1 sinistra, 1 destra) */
function aisle(k: Kit, s: number, x: number, z: number, w: number, d: number, h: number, rise: number, color: number) {
  const b = x + s * w;
  k.box((x + b) / 2, 0, z - d / 2, w, h, d, color, { top: false });
  k.lean(x, b + s * 0.3, h + rise, h, z, z - d, color);
}

interface Tower {
  w: number; h: number; color: number;
  /** altezza dell'orologio */ clock?: number; /** lesene sugli spigoli */ les?: boolean; /** zoccolo in pietra */ base?: number;
  bell: { h: number; w?: number; color: number; /** archi per lato */ n: 1 | 2; rail?: boolean };
  top: 'cono' | 'ottagono' | 'tetto' | 'bulbo'; /** tamburo e cuspide */ drum?: number; cone?: number; tip?: number;
}
/** campanile centrato nell'origine locale */
function campanile(k: Kit, t: Tower) {
  const { w, h, bell } = t, bw = bell.w ?? w, base = t.base ?? 0;
  if (base) k.box(0, 0, 0, w + 0.7, base, w + 0.7, STONE);
  k.box(0, 0, 0, w, h, w, t.color, { top: false });
  const double = bell.n === 2;
  for (let i = 0; i < 4; i++) k.sub(0, 0, (i * Math.PI) / 2, () => {
    if (t.les) for (const x of [-1, 1]) k.box(x * (w / 2 - 0.4), base, w / 2 + 0.07, 0.8, h - base - 1, 0.16, t.color, { top: false });
    for (let y = 5; y < h - 5; y += 5.5) if (!t.clock || Math.abs(y + 0.6 - t.clock) > 2.2) k.face(sub(TILE.TALL, 0.2, 0.2, 0.8, 1), 0, y, w / 2 + 0.03, 0.4, 1.3);
    if (t.clock) k.face(lit(tileUV(TILE.CLOCK), 2), 0, t.clock - w * 0.28, w / 2 + 0.05, w * 0.56, w * 0.56);
    corbels(k, -w / 2, h - 0.5, w / 2, h - 0.5, w / 2 + 0.1, bell.color);
    for (const s of double ? [-1, 1] : [0]) k.face(TILE.BELL, s * bw * 0.21, h + 0.7, bw / 2 + 0.04, bw * (double ? 0.36 : 0.5), bell.h - 1.2);
    if (k.fine) for (const x of double ? [-0.44, 0, 0.44] : [-0.4, 0.4]) k.box(x * bw, h + 0.35, bw / 2 + 0.08, bw * 0.1, bell.h - 0.5, 0.2, bell.color, { top: false });
    if (bell.rail && k.fine) k.railing(-bw / 2, bw / 2 + 0.3, bw / 2, bw / 2 + 0.3, h + 0.35, 0.8);
  });
  k.box(0, h, 0, w + 0.9, 0.35, w + 0.9, STONE, { bottom: true });
  k.box(0, h + 0.35, 0, bw, bell.h - 0.35, bw, bell.color, { top: false });
  const y = h + bell.h;
  k.box(0, y, 0, bw + 0.8, 0.4, bw + 0.8, STONE, { bottom: true });
  if (t.top === 'tetto') { k.hip(0, y + 0.4, 0, bw, bw, bw * 0.32, 0, 0.45); cross(k, 0, y + 0.3 + bw * 0.32, 0, 1.2); return; }
  const r = bw * 0.46, dh = t.drum ?? 2, z = y + 0.7 + dh;
  k.prism(octagon(r), y + 0.4, dh, t.color, false); k.prism(octagon(r + 0.22), y + 0.4 + dh, 0.3, STONE);
  if (t.top === 'cono') {
    k.lathe(0, z, 0, [[r, 0], [r * 0.9, 0.12], [0, t.cone ?? 8]], 8, t.tip ?? BRICK);
    k.ball(0, z + (t.cone ?? 8), 0, 0.18, IRON); cross(k, 0, z + (t.cone ?? 8), 0, 1.7);
  } else if (t.top === 'ottagono') {
    // secondo giro di archi e coronamento a merli bassi
    for (let i = 0; i < 8; i++) k.sub(0, 0, (i * Math.PI) / 4, () => { k.face(TILE.BELL, 0, y + 0.8, r * 0.924 + 0.04, r * 0.5, dh - 0.9); k.box(0, z, r * 0.924 - 0.1, 0.8, 0.6, 0.3, t.color); });
  } else {
    k.lathe(0, z, 0, [[r, 0], [r * 1.02, r * 0.35], [r * 0.8, r * 0.85], [r * 0.42, r * 1.1], [r * 0.36, r * 1.7], [r * 0.5, r * 1.8], [r * 0.32, r * 2.2], [0.1, r * 2.6]], 12, t.tip ?? LEAD);
    k.statue(0, z + r * 2.55, 0, 1.9, 0xd9d4c6);
  }
}

// ---------- chiese modellate una per una ----------
function* oriago(k: Kit, f: Frame): Generator<void, void> {
  const W = 10, D = 22, H = 10.4, G = 2.9, P = 0xf6eccb;
  go(k, f);
  nave(k, 0.2, 0, W, D, H, G, CREAM, { n: 4, y: 7.2, w: 1.2, h: 1.8 });
  yield;
  // navate laterali col tetto spiovente, le porticine e gli oculi
  for (const s of [-1, 1]) {
    aisle(k, s, 0.2 + (s * W) / 2, -0.6, 2.3, D - 2, 4.6, 1.5, CREAM); door(k, 0.2 + s * 6.2, 0.2, -0.58, 0.95, 2.1, 0);
    for (let i = 0; i < 4; i++) k.face(lit(tileUV(TILE.ROSE), i === 1 ? 1 : 0), 0.2 + s * 7.33, 2.6, -4 - i * 4.6, 1, 1, (s * Math.PI) / 2);
  }
  yield;
  // facciata: lesene, archetti rampanti, due finestroni, nicchia col Cristo, oculo
  k.sub(0.2, 0, 0, () => {
    k.box(0, 0, 0.1, W + 0.1, 0.8, 0.25, STONE);
    for (const x of [-4.75, -1.75, 1.75, 4.75]) k.box(x, 0.8, 0.07, 0.5, (Math.abs(x) > 3 ? H : H + 1.5) - 0.8, 0.18, P, { top: false });
    for (const s of [-1, 1]) { corbels(k, s * 5, H - 0.1, 0, H + G - 0.2, 0.1, P); k.face(lit(tileUV(TILE.ARCH), s > 0 ? 1 : 0), s * 3.25, 4, 0.04, 1.2, 4.6); }
    door(k, 0, 0.3, 0, 1.7, 3.2, 1); steps(k, 4.5, 3, 0, 0.2);
    k.face(TILE.ARCH, 0, 5, 0.04, 1, 2.1); k.box(0, 4.85, 0.2, 1.2, 0.18, 0.5, STONE, { bottom: true }); k.statue(0, 5.03, 0.22, 1.5);
    k.face(TILE.ROSE, 0, 7.5, 0.06, 1.1, 1.1); k.face(lit(tileUV(TILE.ROSE), 2), 0, 10.4, 0.06, 0.95, 0.95);
  });
  cross(k, 0.2, H + G, -0.1, 1.2);
  k.lathe(0.4, 0, -D - 0.4, [[3.6, 0], [3.6, 7.5], [3.85, 7.6], [3.85, 7.9], [0, 9.6]], 14, CREAM);
  yield;
  k.at(3749.35, -2057.55, f.a);
  campanile(k, { w: 4, h: 23, color: TAN, clock: 19.8, les: true, base: 1, bell: { h: 4.2, color: TAN, n: 2, rail: true }, top: 'cono', drum: 2.6, cone: 7.5, tip: 0xa8603f });
  yield;
}
function* gambarare(k: Kit, f: Frame): Generator<void, void> {
  const W = 15, D = 33.5, H = 9.6, G = 4, C = 0xf3f1ea;
  go(k, f);
  nave(k, 0, 0, W, D, H, G, C, { n: 5, y: 4, w: 1.3, h: 3.2 });
  k.box(0, 0, -D / 2, W + 0.16, 0.8, D + 0.16, 0xcfc2a4);
  if (k.fine) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(s * (W / 2 + 0.06), 0.8, -0.8 - i * 6.38, 0.18, H - 1.2, 0.6, C);
  yield;
  // facciata: archi ciechi sotto la falda, due finestre alte
  for (const x of [-7, -2.9, 2.9, 7]) k.box(x, 0.8, 0.08, 0.7, (Math.abs(x) > 4 ? H : H + 2) - 1, 0.18, C, { top: false });
  for (const s of [-1, 1]) { corbels(k, s * 7.5, H - 0.1, 0, H + G - 0.2, 0.1, 0xdedace); k.face(lit(tileUV(TILE.ARCH), s > 0 ? 2 : 0), s * 5, 4.4, 0.04, 1.3, 3); arch(k, s * 4.95, 8.3, 0.07, 1.5, 0.25, 0xdedace, 0.16); arch(k, s * 1.45, 9.6, 0.07, 1.2, 0.25, 0xdedace, 0.16); }
  cross(k, 0, H + G, -0.1, 1.1);
  yield;
  // pronao aperto con gli archi e il timpano
  k.box(0, 4.7, 2.35, 6.4, 1.6, 4.7, C, { bottom: true }); k.gable(0, 6.3, 2.35, 6.4, 4.7, 1.7, C, 0.35);
  for (const s of [-1, 1]) {
    k.box(s * 2.75, 0.2, 4.2, 0.9, 4.5, 0.9, C); k.box(s * 2.75, 3.7, 4.2, 1.1, 0.25, 1.1, STONE, { bottom: true }); k.box(s * 2.9, 0.2, 0.2, 0.6, 4.5, 0.4, C);
    k.beam(s * 2.4, 3.9, 4.2, s * 1.2, 4.75, 4.2, 0.8, 0.5, C); k.beam(s * 2.75, 3.9, 3.8, s * 2.75, 4.75, 2.6, 0.8, 0.5, C); k.beam(s * 2.75, 3.9, 0.4, s * 2.75, 4.75, 1.5, 0.8, 0.5, C);
  }
  k.box(0, 5.05, 4.75, 3.4, 0.9, 0.08, STONE, { bottom: true }); k.box(0, 0, 2.35, 6.4, 0.2, 4.7, STONE);
  door(k, 0, 0.2, 0, 2.1, 3.4, 0); steps(k, 5.4, 2, 0, 4.7);
  yield;
  // ala a sinistra col suo piccolo timpano
  k.sub(-10.1, 0, 0, () => {
    nave(k, 0, 0, 5, 16.5, 6, 1.1, C); door(k, 0, 0.15, 0, 1.2, 2.3, 0); k.box(0, 3, 0.06, 5.1, 0.2, 0.2, STONE, { bottom: true });
    for (const s of [-1, 1]) k.face(TILE.ARCH, s * 1.1, 3.4, 0.04, 0.9, 1.9);
    k.windows(-2.5, -8.2, -Math.PI / 2, 15, 3.6, [{ y: 3.4, w: 0.9, h: 1.6, tile: TILE.ARCH }]);
  });
  // presbiterio più basso in fondo
  k.box(0, 0, -D - 2, 9, 7.5, 4, C, { top: false }); k.hip(0, 7.5, -D - 2, 9, 4, 1.7, 3);
  yield;
  k.at(2310.6, 863.6, f.a);
  campanile(k, { w: 5.6, h: 17.5, color: TAN, clock: 15, les: true, bell: { h: 1.6, color: TAN, n: 1 }, top: 'ottagono', drum: 6 });
  yield;
}
function* borbiago(k: Kit, f: Frame): Generator<void, void> {
  const W = 16.3, D = 25, H = 8.8, G = 4.2;
  go(k, f);
  nave(k, 0, 0, W, D, H, G, WHITE, { n: 4, y: 4.6, w: 1.3, h: 2.6 });
  k.box(0, 0, -D / 2, W + 0.14, 0.7, D + 0.14, STONE);
  for (const s of [-1, 1]) { k.box(s * 7.9, 0.7, 0.06, 0.5, H - 0.7, 0.14, STONE, { top: false }); k.beam(s * 8.1, H - 0.1, 0.1, 0, H + G - 0.1, 0.1, 0.3, 0.3, STONE); k.face(lit(tileUV(TILE.ARCH), s < 0 ? 1 : 0), s * 4.7, 4.7, 0.04, 1.4, 2.9); }
  door(k, 0, 0.3, 0, 1.9, 3.5, 1); steps(k, 4, 3); k.face(lit(tileUV(TILE.ROSE), 2), 0, 9.6, 0.05, 1.5, 1.5); cross(k, 0, H + G, -0.1, 1.6);
  yield;
  // ala bassa a nord e coro
  k.sub(-10.3, -1, 0, () => {
    k.box(0, 0, -19, 4, 4, 38, OCHRE, { top: false }); k.hip(0, 4, -19, 4, 38, 0.95, 0.1, 0.4);
    k.windows(-2, -19, -Math.PI / 2, 36, 4, [{ y: 1.2, w: 1.1, h: 1.7 }]);
  });
  k.box(-1.6, 0, -D - 3.4, 11, 7.6, 6.8, WHITE, { top: false }); k.hip(-1.6, 7.6, -D - 3.4, 11, 6.8, 1.8, 4.2);
  yield;
  k.at(2390.9, -2399.7, f.a);
  campanile(k, { w: 5.2, h: 27, color: BRICKS + 0xb0754f, clock: 19.5, base: 4, bell: { h: 6.6, w: 4.9, color: 0xf4f2ec, n: 2, rail: true }, top: 'cono', drum: 2.4, cone: 11.5, tip: 0xa9a797 });
  yield;
}
function* malcontenta(k: Kit, f: Frame): Generator<void, void> {
  const W = 12.7, D = 24.6, H = 8.6, C = BRICKS + 0xa8694c, L = BRICKS + 0xc58a66, T = 0x5a4030;
  go(k, f);
  nave(k, 0, 0, W, D, H, 2.7, C, { n: 4, y: 3.8, w: 1.3, h: 3.2 });
  if (k.fine) for (const s of [-1, 1]) k.sub((s * W) / 2, -D / 2, (s * Math.PI) / 2, () => corbels(k, -D / 2, H - 0.6, D / 2, H - 0.6, 0.1, C));
  yield;
  // avancorpo centrale più alto con le cinque finestrelle
  k.box(0, 0, -0.4, 6.4, 11.6, 1.5, C, { top: false }); k.gable(0, 11.6, -0.4, 6.4, 1.5, 1.9, C, 0.4);
  for (const s of [-1, 1]) { corbels(k, s * 3.2, 11.5, 0, 13.3, 0.42, L); corbels(k, s * 6.3, H, s * 3.3, H + 1.35, 0.1, L); }
  for (const x of [-2.1, -1.05, 0, 1.05, 2.1]) k.face(lit(tileUV(TILE.ARCH), x === 0 ? 2 : 1), x, 8.3, 0.4, 0.75, 2 - Math.abs(x) * 0.12);
  k.box(0, 8.05, 0.45, 5.6, 0.22, 0.3, STONE, { bottom: true }); cross(k, 0, 13.5, -0.3, 1.2);
  yield;
  // portale a fasce bianche e rosse con la lunetta e la tettoia
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) k.box(s * 1.35, 0.3 + i * 0.55, 0.45, 0.6, 0.55, 0.3, i % 2 ? 0xc27f66 : STONE);
  k.face(TILE.PORTAL, 0, 0.3, 0.42, 2.1, 3.3); k.face(lit(tileUV(TILE.ARCH), 2), 0, 3.6, 0.42, 2.1, 1.2); k.box(0, 3.5, 0.5, 2.2, 0.2, 0.3, STONE, { bottom: true }); steps(k, 4.4, 3, 0, 0.35);
  k.gable(0, 5.2, 0.75, 4.6, 0.9, 0.9, T, 0.2); for (const s of [-1, 1]) k.beam(s * 2, 4.3, 0.4, s * 2, 5.2, 1.1, 0.14, 0.14, T);
  k.lathe(0, 0, -D - 0.2, [[3.9, 0], [3.9, 6.4], [4.1, 6.5], [4.1, 6.8], [0, 8.4]], 14, C);
  yield;
  // monumento ai caduti a destra del sagrato
  k.sub(8.2, 5.5, 0, () => { k.box(0, 0, 0, 2.6, 0.3, 2.6, GRAVEL); k.box(0, 0.3, 0, 1.5, 1.3, 1.5, STONE); k.box(0, 1.6, 0, 1.1, 1.4, 1.1, WHITE); k.lathe(0, 3, 0, [[0.62, 0], [0.4, 3.2], [0, 3.9]], 8, WHITE); k.box(0, 0.6, 0.78, 1, 0.7, 0.05, 0x3f6a34); });
  yield;
}
function* sambruson(k: Kit, f: Frame): Generator<void, void> {
  const W = 15.6, D = 26, H = 11.4, C = 0xd9c9a0, R = 0xb4694a, X = -0.2;
  go(k, f);
  nave(k, X, 0, W, D, H, 3.4, BRICK, { n: 4, y: 7, w: 1.5, h: 2.4 });
  if (k.fine) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.box(X + s * (W / 2 + 0.15), 0, -1 - i * 6.1, 0.3, H - 0.8, 0.9, BRICK);
  yield;
  // facciata neoclassica: zoccolo, quattro lesene coi capitelli, riquadri color mattone, trabeazione e timpano
  k.box(0, 0, -1.2, 17.4, H, 2.5, C); k.box(0, 0, -1.1, 17.6, 1.5, 2.7, 0xc4896c);
  for (const x of [-7.9, -4.1, 4.1, 7.9]) { k.box(x, 1.5, 0.14, 1.2, H - 2.6, 0.3, 0xe8dcb8, { top: false }); k.box(x, H - 1.5, 0.2, 1.5, 0.75, 0.5, STONE, { bottom: true }); k.box(x, 1.5, 0.2, 1.45, 0.35, 0.4, STONE); }
  const panel = (x: number, y: number, w: number, h: number) => { k.box(x, y, 0.08, w, h, 0.14, STONE, { bottom: true }); k.box(x, y + 0.25, 0.12, w - 0.5, h - 0.5, 0.14, R, { bottom: true }); if (h > 2) k.box(x, y + 0.5, 0.15, w - 1, h - 1, 0.14, STONE, { bottom: true }); };
  for (const x of [-6, 6]) { panel(x, 2.4, 1.7, 3); panel(x, 6.2, 1.7, 2.8); } panel(0, 6.9, 3.6, 1.8);
  yield;
  door(k, 0, 0.3, 0.06, 2.2, 4.1, 0); steps(k, 4, 2, 0, 0.2);
  for (let i = 0, n = k.fine ? 8 : 4; i < n; i++) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI; k.beam(-Math.cos(a) * 1.8, 4.8 + Math.sin(a) * 1.1, 0.3, -Math.cos(b) * 1.8, 4.8 + Math.sin(b) * 1.1, 0.3, 0.5, 0.24, STONE); }
  k.box(0, H, -1.1, 18, 0.9, 3, STONE, { bottom: true }); k.pediment(0, H + 0.9, -1.1, 17.8, 3.9, 2.6, C, 0.35);
  k.box(0, H + 1.4, 0.2, 2.2, 2.2, 0.08, R, { bottom: true }); k.face(lit(tileUV(TILE.ROSE), 2), 0, H + 1.6, 0.27, 1.8, 1.8);
  cross(k, 0, H + 4.9, -0.6, 1.6);
  yield;
  // sagrestie e coro
  for (const s of [-1, 1]) k.sub(s * 8.2 + X, -21, 0, () => { k.box(0, 0, -7, 5, 6, 14, BRICK, { top: false }); k.hip(0, 6, -7, 5, 14, 1.4, 0.1, 0.4); k.windows(s * 2.5, -7, (s * Math.PI) / 2, 13, 4, [{ y: 2, w: 1.1, h: 2 }]); });
  k.box(0.3, 0, -30.6, 11, 9.5, 9.6, BRICK, { top: false }); k.hip(0.3, 9.5, -30.6, 11, 9.6, 2.4, 1.6);
  yield;
  k.at(-2178, 2252.2, f.a);
  campanile(k, { w: 5.2, h: 29, color: BRICKS + 0xa06a4e, les: true, base: 3, bell: { h: 5.4, w: 4.4, color: 0xb0a891, n: 2, rail: true }, top: 'bulbo', drum: 2.2 });
  yield;
}
function* calcroci(k: Kit, f: Frame): Generator<void, void> {
  // chiesa bassa in mattoni col grande tetto a spicchi, sulla pianta della mappa
  const c: P2 = [-1912, 5371.5];
  const body = pairs([-1905.7, 5361, -1898, 5372.4, -1903.6, 5375.8, -1900.9, 5380.2, -1906.3, 5383.6, -1908.5, 5380.6, -1915.1, 5384.6, -1919.6, 5378.3, -1923, 5380.8, -1926.6, 5375.2, -1922.3, 5372.6, -1925.9, 5366.9, -1921.9, 5363.7, -1917.7, 5361.3, -1915.7, 5360.1, -1914.3, 5359.3]);
  k.at(0, 0);
  k.prism(body, 0, 4.4, BRICKS + 0xa0604a, false);
  k.tent([body[0], body[1], body[6], body[11], body[15]], 4.3, c[0], c[1], 4.6, 1.1);
  for (const q of [[2, 3, 4, 5], [7, 8, 9, 10]]) { const p = q.map((i) => body[i]); k.tent(p, 4.3, p.reduce((s, a) => s + a[0] / 4, 0), p.reduce((s, a) => s + a[1] / 4, 0), 1.2, 0.7); }
  yield;
  // lucernario in cima e finestre in alto
  k.at(c[0], c[1]); k.prism(octagon(1.3), 8, 1.3, CONC); cross(k, 0, 9.3, 0, 2);
  for (const i of [0, 3, 6, 8, 10]) {
    const a = body[i], b = body[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    let n = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); if (Math.sin(n) * (x - c[0]) + Math.cos(n) * (z - c[1]) < 0) n += Math.PI;
    k.at(x, z, n); k.face(lit(tileUV(TILE.WIN), 1), 0, 2.4, 0.05, L * 0.6, 1);
  }
  yield;
  // ingresso a nord con la pensilina di cemento
  go(k, f);
  door(k, 0, 0.1, 0, 2.6, 2.6, 0); k.box(0, 3.1, 1.2, 7, 0.3, 2.6, CONC, { bottom: true }); for (const s of [-1, 1]) k.box(s * 3, 0, 2.1, 0.35, 3.1, 0.35, CONC);
  yield;
  // campanile di cemento: due lame, tre piani di campane e la croce a raggi
  k.at(-1898.2, 5361.4, 0.6);
  for (const s of [-1, 1]) {
    k.box(s * 1.15, 0, 0, 1.5, 20.5, 2.6, CONC); k.box(s * 1.45, 20.5, 0, 0.9, 1.3, 2, CONC);
    for (let i = 0; i < 3; i++) for (const q of [0, Math.PI]) k.sub(s * 1.15, 0, q, () => k.face(TILE.BELL, 0, 13 + i * 2.1, 1.33, 1.1, 1.7));
  }
  k.box(0, 0, 0, 0.9, 23, 0.9, 0xa9a79f); k.box(0, 0, 0, 4.8, 0.5, 3.6, CONC);
  if (k.fine) { for (const s of [-1, 1]) k.box(s * 0.3, 1, 1.36, 0.05, 20, 0.05, LEAD); for (let y = 1.4; y < 21; y += 0.7) k.box(0, y, 1.36, 0.6, 0.05, 0.05, LEAD); }
  for (const q of [0, Math.PI]) k.sub(0, 0, q, () => k.face(lit(tileUV(TILE.CLOCK), 2), -1.15, 19, 1.34, 1.4, 1.4));
  k.box(0, 23, 0, 0.14, 2.6, 0.14, SLATE); for (const a of [0, 1.05, 2.1]) k.beam(-Math.cos(a), 24.6 - Math.sin(a), 0, Math.cos(a), 24.6 + Math.sin(a), 0, 0.12, 0.12, SLATE);
  yield;
}
function* marano(k: Kit, f: Frame): Generator<void, void> {
  const W = 14.2, D = 27.6, H = 10.8, C = BRICKS + 0xb07a52, L = BRICKS + 0xc89468;
  go(k, f);
  nave(k, 0, 0, W, D, H, 2.7, C, { n: 5, y: 5, w: 1.3, h: 3 });
  if (k.fine) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(s * (W / 2 + 0.12), 0, -0.8 - i * 5.2, 0.28, H - 0.7, 0.7, C);
  yield;
  // rosone nell'arco grande, archi ciechi ai lati, cornice bianca lungo le falde
  arch(k, 0, 8.1, 0.08, 2.5, 0.45, L);
  for (const s of [-1, 1]) { arch(k, s * 4.9, 8.1, 0.08, 1.7, 0.35, L); for (const x of [2.8, 6.8]) k.box(s * x, 7.7, 0.1, 0.8, 0.42, 0.24, STONE, { bottom: true }); k.beam(s * 7.1, H, 0.1, 0, H + 2.6, 0.1, 0.3, 0.26, STONE); }
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, b = a + Math.PI / 6; k.beam(Math.cos(a) * 1.55, 8.2 + Math.sin(a) * 1.55, 0.14, Math.cos(b) * 1.55, 8.2 + Math.sin(b) * 1.55, 0.14, 0.28, 0.34, STONE); }
  k.face(lit(tileUV(TILE.ROSE), 2), 0, 6.75, 0.08, 2.9, 2.9);
  yield;
  // portichetto chiuso col timpano
  k.box(0, 0, 0.9, 11.2, 3.9, 1.8, C, { top: false }); k.gable(0, 3.9, 0.9, 5.4, 1.8, 2, C, 0.3);
  for (const s of [-1, 1]) { k.box(s * 4.2, 3.9, 0.9, 3, 0.2, 2.1, 0xa8603f, { bottom: true }); k.face(lit(tileUV(TILE.ARCH), 1), s * 4.2, 1.2, 1.84, 0.9, 2); k.beam(s * 2.7, 3.95, 1.9, 0, 5.95, 1.9, 0.25, 0.24, STONE); }
  door(k, 0, 0.3, 1.8, 2.5, 3.1, 0); arch(k, 0, 3.9, 1.88, 1.2, 0.25, L, 0.14); steps(k, 5.5, 3, 0, 1.8); cross(k, 0, H + 2.7, -0.1, 1.8);
  k.box(-1.6, 0, -D - 2.1, 16.6, 5.6, 4.1, C, { top: false }); k.hip(-1.6, 5.6, -D - 2.1, 16.6, 4.1, 1.1, 12.6);
  yield;
}
function* vetrego(k: Kit, f: Frame): Generator<void, void> {
  const W = 13.8, H = 10.4, C = 0xf4f3ee;
  go(k, f);
  nave(k, 0, 0, W, 20, H, 2.5, C, { n: 3, y: 7.4, w: 1.2, h: 1.7 });
  yield;
  // facciata bianca: lesene, archi ciechi, finestrone a quadrotti sopra il portale, timpano
  k.box(0, 0, 0.12, W + 0.3, 0.7, 0.3, STONE);
  for (const x of [-6.5, -4.1, -2.1, 2.1, 4.1, 6.5]) k.box(x, 0.7, 0.12, 0.7, H - 1.6, 0.26, 0xfaf9f5, { top: false });
  k.box(0, H - 0.95, 0.15, W + 0.5, 0.95, 0.5, C, { bottom: true }); k.pediment(0, H, 0.05, W + 0.4, 2.6, 0.6, C, 0.3);
  for (const s of [-1, 1]) { arch(k, s * 5.3, 7.6, 0.08, 0.75, 0.2, 0xfaf9f5, 0.16); k.box(s * 5.3, 0.9, 0.03, 1.3, 6.9, 0.06, 0xdcd9cf); }
  k.box(0, 0.3, 0.1, 3.2, 8.4, 0.16, 0xd8d5cb); k.face(lit(tileUV(TILE.IND), 2), 0, 4, 0.2, 2.5, 4.4); door(k, 0, 0.3, 0.16, 2, 3.2, 0); steps(k, 3.6, 2, 0, 0.2); cross(k, 0, H + 2.5, 0, 1.9);
  yield;
  // cappelle tonde sui fianchi, transetto e abside
  for (const s of [-1, 1]) for (const z of [-5.2, -14.2]) k.lathe(s * 6.6, 0, z, [[2.1, 0], [2.1, 5.2], [2.3, 5.3], [2.3, 5.6], [0, 6.7]], 12, C);
  k.box(0, 0, -23.2, 15.4, 8.8, 6.4, C, { top: false }); k.hip(0, 8.8, -23.2, 15.4, 6.4, 1.9, 9);
  k.lathe(0, 0, -27.6, [[4, 0], [4, 8], [4.2, 8.1], [4.2, 8.4], [0, 10.4]], 14, C);
  yield;
  k.at(-1925, -2637.3, f.a);
  campanile(k, { w: 3.7, h: 14, color: BRICKS + 0xb0754f, clock: 11.6, base: 3, bell: { h: 5.4, color: 0xf4f2ec, n: 1, rail: true }, top: 'cono', drum: 1.2, cone: 6, tip: SLATE });
  yield;
}
function* lughetto(k: Kit, f: Frame): Generator<void, void> {
  const C = 0xb9b4a8, B = BRICKS + 0x96583f;
  go(k, f);
  nave(k, 0, 0, 6, 10.4, 6.6, 2.2, C, { n: 2, y: 3.6, w: 0.9, h: 1.7 });
  door(k, 0, 0.2, 0, 1.5, 2.7, 0); steps(k, 3.4, 2); k.box(0, 3.9, 0.08, 1, 1.3, 0.16, STONE, { bottom: true }); k.face(TILE.ROSE, 0, 5.6, 0.05, 1.3, 1.3); cross(k, 0, 8.8, -0.1, 1);
  yield;
  // corpo più largo dietro
  k.sub(1, -10, 0, () => {
    k.box(0, 0, -6.4, 12.4, 5.8, 12.4, C, { top: false }); k.hip(0, 5.8, -6.4, 12.4, 12.4, 2.4, 0.1);
    for (const s of [-1, 1]) k.windows(s * 6.2, -6.4, (s * Math.PI) / 2, 11, 4, [{ y: 2.6, w: 1, h: 1.8, tile: TILE.ARCH }]);
  });
  yield;
  k.at(381.95, 5592.4, f.a);
  campanile(k, { w: 2.9, h: 10.4, color: B, bell: { h: 3, color: B, n: 1 }, top: 'tetto' });
  yield;
}
function* bosco(k: Kit, f: Frame): Generator<void, void> {
  // San Pietro in Bosco: facciata bianca larga, colmo che s'incurva al centro, travi e gronde rosse
  const W = 23, D = 42, H = 7.4, C = 0xeceae4, R = 0xa8402f;
  go(k, f);
  k.box(0, 0, -D / 2, W, H, D, C, { top: false });
  // profilo del tetto: basso, punta piccola ai lati, vela al centro
  const P: P2[] = [[-W / 2, 8.4], [-9.4, 7.6], [-7.4, 9.3], [-5.2, 8.2], [-3.4, 8.9], [-1.6, 10.2], [0, 12], [1.6, 10.2], [3.4, 8.9], [5.2, 8.2], [7.4, 9.3], [9.4, 7.6], [W / 2, 8.4]];
  for (let i = 0; i + 1 < P.length; i++) { const [a, y0] = P[i], [b, y1] = P[i + 1]; k.lean(a, b, y0, y1, 0, -D, C, H, 0x8f8578); k.beam(a, y0, 0.25, b, y1, 0.25, 0.7, 0.28, R); }
  for (const s of [-1, 1]) k.sub((s * W) / 2, -D / 2, (s * Math.PI) / 2, () => k.wall(-D / 2, 0, D / 2, 0, H, 8.4, C));
  yield;
  for (const s of [-1, 1]) { k.box(s * 6.6, 2.2, 0.06, 0.6, 5, 0.14, R, { bottom: true }); k.box(s * 6.6, 2.5, 0.1, 0.3, 4.4, 0.14, IRON, { bottom: true }); k.windows((s * W) / 2, -D / 2, (s * Math.PI) / 2, D - 3, 4, [{ y: 4, w: 2.6, h: 2, tile: TILE.IND }]); }
  // tettoia rossa a vela sul portale
  door(k, 0, 0.5, 0, 3.2, 3.8, 0); for (const s of [-1, 1]) { k.beam(s * 2.9, 5, 0.9, s * 1.2, 5.3, 0.9, 1.8, 0.22, R); k.beam(s * 1.2, 5.3, 0.9, 0, 6.2, 0.9, 1.8, 0.22, R); }
  k.box(0, 4.6, 0.2, 3.4, 0.9, 0.3, R, { bottom: true }); steps(k, 11, 5); cross(k, 0, 12, 0.1, 2.2, SLATE);
  yield;
}
function* lavoratore(k: Kit, f: Frame): Generator<void, void> {
  const W = 15.4, D = 38, H = 13.4, C = BRICKS + 0xa8694c, M = 0xcdbf9d;
  go(k, f);
  nave(k, 0, 0, W, D, H, 3, C, { n: 6, y: 8, w: 1.4, h: 3.2 });
  for (const s of [-1, 1]) for (const z of [-9, -16.5, -24]) k.lathe(s * 7.2, 0, z, [[3, 0], [3, 5], [3.15, 5.05], [3.15, 5.35], [0, 6.6]], 12, C);
  yield;
  // tre arconi altissimi coi mosaici e i tre portoni
  for (const x of [-4.4, 0, 4.4]) {
    k.box(x, 0.5, 0.04, 2.9, 8.8, 0.06, M); for (let i = 0; i < 7; i++) k.box(x, 9.3 + i * 0.2, 0.04, 2 * Math.sqrt(1.5 * 1.5 - i * i * 0.04), 0.2, 0.06, M);
    arch(k, x, 9.3, 0.16, 1.6, 0.36, 0xbb7d5c, 0.34); for (const s of [-1, 1]) k.box(x + s * 1.6, 0.5, 0.16, 0.36, 8.8, 0.34, 0xbb7d5c, { top: false });
    // figure del mosaico: il Cristo al centro, i lavoratori ai lati
    const c = [0x6c86a0, 0xb5764f, 0x8a9a6a];
    if (x) for (let i = 0; i < 3; i++) { const u = x - 0.8 + i * 0.8, y = 4.1 + (i % 2) * 0.35; k.box(u, y, 0.09, 0.6, 0.9, 0.04, c[i]); k.box(u, y + 0.9, 0.09, 0.44, 0.75, 0.04, c[(i + 1) % 3]); k.box(u, y + 1.65, 0.09, 0.28, 0.34, 0.04, 0xd9a883); k.box(u, y + 1.99, 0.09, 0.3, 0.1, 0.04, 0x5a4030); }
    // sopra i lavoratori: il sole coi raggi
    if (x) for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; k.beam(x + Math.cos(a) * 0.45, 8 + Math.sin(a) * 0.45, 0.07, x + Math.cos(a) * 0.95, 8 + Math.sin(a) * 0.95, 0.07, 0.04, 0.12, 0xc9973f); }
    if (x) k.box(x, 7.75, 0.09, 0.5, 0.5, 0.04, 0xe3c070);
    else { k.box(0, 4.2, 0.09, 1.2, 2.4, 0.04, 0xf0ead8); k.box(0, 6.6, 0.09, 1, 1.3, 0.04, 0xf0ead8); k.box(0.22, 4.2, 0.11, 0.5, 3.7, 0.04, 0x9c4f3c); for (const s of [-1, 1]) { k.beam(s * 0.4, 7.6, 0.09, s * 1.05, 8.1, 0.09, 0.04, 0.3, 0xf0ead8); k.box(s * 1.1, 8.1, 0.09, 0.18, 0.22, 0.04, 0xd9a883); } k.box(0, 7.95, 0.07, 1.05, 1.05, 0.04, 0xe3c070); k.box(0, 8.1, 0.1, 0.46, 0.6, 0.04, 0xd9a883); k.box(0, 8.6, 0.11, 0.54, 0.16, 0.04, 0x5a4030); for (const s of [-1, 1]) k.box(s * 0.26, 8.2, 0.11, 0.1, 0.45, 0.04, 0x5a4030); }
    k.box(x, 0.5, 0.1, 2.8, 3.1, 0.1, 0x9c3a34); k.face(TILE.PORTAL, x, 0.5, 0.18, 1.7, 2.8);
  }
  steps(k, 15, 5); k.box(0, 13.6, 0.12, 0.28, 1.1, 0.1, STONE, { bottom: true }); k.box(0, 14, 0.12, 1.1, 0.28, 0.1, STONE, { bottom: true });
  yield;
  // corpo largo in fondo
  k.sub(3, -D + 1, 0, () => {
    k.box(0, 0, -5.4, 29, 9, 10.6, C, { top: false }); k.hip(0, 9, -5.4, 29, 10.6, 2.4, 19);
    for (const s of [-1, 1]) k.windows(s * 14.5, -5.4, (s * Math.PI) / 2, 9, 3, [{ y: 2, w: 1.2, h: 2 }, { y: 5.6, w: 1.2, h: 2 }]);
    k.windows(0, -10.7, Math.PI, 27, 4.5, [{ y: 5, w: 1.2, h: 2.6, tile: TILE.ARCH }]);
  });
  yield;
}
function* pio(k: Kit, f: Frame): Generator<void, void> {
  // San Pio X: pianta a ventaglio, grande tetto teso verso una lanterna di vetro
  const p = pairs([7587.2, -3952.8, 7582.6, -3953.7, 7581, -3957.1, 7586.5, -3964.7, 7583, -3974.1, 7589.6, -3983.3, 7596.3, -3991.9, 7606.1, -3991.4, 7616.6, -3989.7, 7619.7, -3981.3, 7626.9, -3980.5, 7634.3, -3963.4, 7625.2, -3951.1, 7621.9, -3951, 7620.8, -3953.5, 7607.3, -3955, 7605.5, -3959.4, 7593.3, -3961]);
  const hall = pairs([7586.5, -3964.7, 7583, -3974.1, 7596.3, -3991.9, 7616.6, -3989.7, 7626.9, -3980.5, 7632.5, -3964, 7620.8, -3954.4, 7607.3, -3956]);
  k.at(0, 0);
  k.prism(p, 0, 4.6, 0xd9d5ca); k.prism(hall, 4.6, 1.1, 0x9fb4bd, false); k.tent(hall, 5.7, 7607, -3974, 6.4, 1);
  yield;
  k.at(7607, -3974); k.prism(octagon(2.6), 10.2, 3.4, 0xaec4cc); k.prism(octagon(2.9), 13.6, 0.35, CONC);
  for (let i = 0; i < 8; i++) k.sub(0, 0, (i * Math.PI) / 4, () => k.face(lit(tileUV(TILE.IND), 2), 0, 10.9, 2.45, 1.7, 2.5));
  cross(k, 0, 13.9, 0, 3, SLATE, 0.16);
  yield;
  go(k, f);
  k.face(TILE.PORTAL, 0, 0.2, 0.06, 3, 2.9); for (const x of [-4, 4]) k.face(lit(tileUV(TILE.TALL), 1), x, 0.5, 0.06, 1.6, 2.6);
  k.box(0, 3.4, 1.3, 13, 0.35, 2.8, CONC, { bottom: true }); for (const s of [-1, 1]) k.box(s * 5.8, 0, 2.3, 0.4, 3.4, 0.4, CONC); steps(k, 10, 2);
  yield;
}
function* porte(k: Kit, f: Frame): Generator<void, void> {
  // aula ottagonale con l'anello basso attorno
  const ring = pairs([1313.1, -673.2, 1316, -680.7, 1317.9, -680, 1327.1, -684.7, 1333.1, -682.6, 1336.3, -676.5, 1346, -672.3, 1341.4, -659.8, 1337.1, -661.6, 1332.8, -664.2, 1331.2, -663.7, 1324.4, -660.8, 1319.3, -663.1]);
  const oct = pairs([1326.9, -681.6, 1332.3, -679.3, 1336.1, -673.9, 1333, -665.8, 1324.6, -665.1, 1320.4, -666.4, 1317.5, -672.6, 1320, -678.6]), cx = 1326.8, cz = -673.2, C = BRICKS + 0xb07452;
  k.at(0, 0);
  k.prism(ring, 0, 4.2, 0xd8b48c); k.prism(oct, 4.2, 3.6, C, false); k.tent(oct, 7.7, cx, cz, 4.2, 0.8);
  yield;
  k.at(cx, cz); k.prism(octagon(0.9), 11.2, 1.4, STONE); k.lathe(0, 12.6, 0, [[1.1, 0], [0, 1.5]], 8, SLATE); cross(k, 0, 14, 0, 1.6);
  oct.forEach((a, i) => { const b = oct[(i + 1) % 8], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; let n = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); if (Math.sin(n) * (x - cx) + Math.cos(n) * (z - cz) < 0) n += Math.PI; k.at(x, z, n); k.face(lit(tileUV(TILE.ROSE), i % 2 ? 2 : 1), 0, 5.2, 0.06, 1.6, 1.6); });
  yield;
  go(k, f); k.box(0, 0, 0.4, 4.6, 4.6, 0.8, C); k.pediment(0, 4.6, 0.4, 4.8, 1.5, 0.9, STONE, 0.2); door(k, 0, 0.2, 0.8, 2.2, 3.1, 0); steps(k, 4, 2, 0, 0.8);
  for (const s of [-1, 1]) k.face(lit(tileUV(TILE.ARCH), 1), s * 3.7, 1.2, 0.06, 1.1, 2);
  yield;
}
function* sabbioni(k: Kit, f: Frame): Generator<void, void> {
  const W = 12.4, D = 21, H = 8.8, C = 0xe6cda0;
  go(k, f);
  nave(k, 0, 0, W, D, H, 2.8, C, { n: 4, y: 4, w: 1.2, h: 2.8 });
  k.box(0, 0, 0.1, W + 0.2, 0.9, 0.3, STONE); for (const x of [-5.9, -2.6, 2.6, 5.9]) k.box(x, 0.9, 0.08, 0.7, H - 1, 0.2, 0xf3e6c8, { top: false });
  k.box(0, H - 0.2, 0.12, W + 0.5, 0.5, 0.4, STONE, { bottom: true }); k.pediment(0, H + 0.3, -0.1, W + 0.4, 2.8, 0.6, C, 0.28);
  yield;
  door(k, 0, 0.3, 0, 1.9, 3.3, 1); steps(k, 4, 3, 0, 0.2); k.face(lit(tileUV(TILE.ROSE), 2), 0, 5.6, 0.06, 2, 2); for (const s of [-1, 1]) k.face(TILE.ARCH, s * 4.2, 3.6, 0.06, 1.2, 3); cross(k, 0, H + 3.1, -0.1, 1.4);
  belfry(k, 3.6, -D + 1, H, 4.2, 2.6, C);
  yield;
}
/** campaniletto a vela: un muretto con l'arco e la campana */
function belfry(k: Kit, x: number, z: number, y: number, h: number, w: number, color: number) {
  k.sub(x, z, 0, () => {
    k.box(0, y, 0, w, h, w * 0.36, color); for (const r of [0, Math.PI]) k.sub(0, 0, r, () => k.face(TILE.BELL, 0, y + h - w * 0.95, w * 0.18 + 0.03, w * 0.55, w * 0.85));
    k.pediment(0, y + h, 0, w * 1.1, w * 0.35, w * 0.4, color, 0.12); cross(k, 0, y + h + w * 0.35, 0, 0.8);
  });
}

// ---------- oratori, cappelle e capitelli ----------
/** stile: 0 intonaco col timpano, 1 mattoni con archetti, 2 gotico coi pinnacoli, 3 rudere senza tetto, 4 cappella di cimitero coi pilastri, 5 capitello */
interface Small { f: { x: number; z: number; a: number; w: number }; d: number; st: number; c: number; h?: number; /** campaniletto a vela */ v?: boolean }
function* chapel(k: Kit, o: Small): Generator<void, void> {
  const W = o.f.w - 0.1, D = o.d, H = o.h ?? Math.min(6, 3 + W * 0.38), C = o.c, G = W * (o.st === 2 ? 0.48 : 0.27);
  k.at(o.f.x, o.f.z, o.f.a);
  if (o.st === 5) {
    // edicola: nicchia con la Madonna, tettuccio e fiori
    k.box(0, 0, -D / 2, W, 0.5, D, STONE); k.box(0, 0.5, -D / 2, W * 0.86, 2.6, D * 0.86, C, { top: false }); k.gable(0, 3.1, -D / 2, W * 0.9, D * 0.9, W * 0.4, C, 0.22);
    k.sub(0, -D * 0.07, 0, () => {
      k.face(TILE.ARCH, 0, 1.1, 0.03, W * 0.56, 1.75); k.box(0, 0.95, 0.12, W * 0.66, 0.12, 0.4, STONE, { bottom: true }); k.statue(0, 1.07, 0.14, 1.15, 0xdfe6ef);
      if (k.fine) for (let i = 0; i < 4; i++) k.tulip((i - 1.5) * 0.32, 1.05, 0.24, 0.08, 0.26, i, i % 2 ? 0xc23b4e : 0xf0e6d8);
    });
    cross(k, 0, 3.05 + W * 0.4, -D / 2, 0.6); yield; return;
  }
  if (o.st === 3) {
    // rudere: muri sbrecciati ad altezze diverse, erba dentro
    const n = k.fine ? 9 : 4, top = (i: number) => H * (0.42 + 0.5 * Math.abs(Math.sin(i * 2.3 + 1)));
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) k.box(s * (W / 2 - 0.2), 0, -((i + 0.5) / n) * D, 0.4, top(i + (s > 0 ? 4 : 0)), D / n, C);
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * (W / 4); k.box(x, 0, -D + 0.2, W / 4, top(i + 2) * 0.9, 0.4, C); if (i === 0 || i === 3) k.box(x, 0, -0.2, W / 4, H * (i ? 0.95 : 0.7), 0.4, C); }
    k.box(0, 3.1, -0.2, W / 2, 1.1, 0.4, C, { bottom: true }); k.box(0, 0.02, -D / 2, W - 0.8, 0.1, D - 0.8, 0x6f7a48);
    for (const [x, z] of [[-1, -2.5], [1.2, -5], [0, -7.5]]) if (-z < D - 1) k.ball(x, 0.15, z, 0.5, C, 0.3, 6);
    yield; return;
  }
  nave(k, 0, 0, W, D, H, G, C, { n: Math.max(1, Math.round(D / 5)), y: H * 0.42, w: 0.85, h: Math.min(1.6, H * 0.4) }, 0.3);
  k.box(0, 0, -D / 2, W + 0.12, 0.45, D + 0.12, STONE);
  yield;
  if (o.st === 0) { for (const s of [-1, 1]) k.box(s * (W / 2 - 0.3), 0.45, 0.06, 0.5, H - 0.45, 0.18, STONE, { top: false }); k.box(0, H - 0.1, 0.05, W + 0.3, 0.35, 0.45, STONE, { bottom: true }); k.pediment(0, H + 0.25, -0.1, W + 0.2, G, 0.5, C, 0.16); }
  else if (o.st === 1) for (const s of [-1, 1]) corbels(k, (s * W) / 2, H - 0.1, 0, H + G - 0.1, 0.08, BRICKS + 0xc58a66);
  else for (const s of [-1, 1]) {
    k.box(s * (W / 2 - 0.22), 0, 0.12, 0.5, H + 0.3, 0.5, STONE); k.beam((s * W) / 2, H, 0.1, 0, H + G, 0.1, 0.3, 0.22, STONE);
    k.lathe(s * (W / 2 - 0.22), H + 0.3, 0.12, o.st === 2 ? [[0.28, 0], [0, 2]] : [[0.18, 0], [0.26, 0.3], [0.1, 0.5], [0, 1]], 6, STONE);
  }
  const dw = Math.min(1.5, W * 0.34), dh = Math.min(2.6, H * 0.55); door(k, 0, 0.15, 0, dw, dh, o.st === 1 ? 1 : 0); steps(k, dw + 1, 2);
  const r = Math.min(1.1, W * 0.2); k.face(lit(tileUV(TILE.ROSE), 1), 0, H - r * (o.st ? 0.4 : 1.25), 0.05, r, r);
  if (o.st < 2 && W > 5.6) for (const s of [-1, 1]) k.face(TILE.ARCH, s * W * 0.31, 1.5, 0.05, 0.8, 1.6);
  cross(k, 0, H + G + (o.st ? 0 : 0.25), -0.05, 0.9);
  if (o.v) belfry(k, 0, -D + 0.7, H, G + 2.1, 1.6, C);
  yield;
}

interface Church {
  f: Frame; /** primi vertici degli edifici generici sostituiti */ tags: number[][]; /** tolti del tutto */ via?: number[][];
  small?: Small; build?: (k: Kit, f: Frame) => Generator<void, void>;
  /** ostacoli in più: x, z, larghezza, profondità */ solids?: [number, number, number, number][]; /** spazio libero davanti: larghezza, profondità */ clear: [number, number];
}
/** cappella: estremi sinistro e destro della facciata, profondità, stile, colore, primi vertici degli edifici sostituiti */
const little = (l: [number, number, number, number], d: number, st: number, c: number, tags: number[][], o: { h?: number; v?: boolean } = {}): Church => { const f = frame(...l); return { f, tags, small: { f, d, st, c, ...o }, clear: [4, 5] }; };
export const CHURCHES: Church[] = [
  { f: frame(3759.1, -2036.5, 3772, -2044.5), tags: [[3749.9, -2059.8]], build: oriago, clear: [14, 7] },
  { f: frame(2291.4, 857.1, 2284.2, 870.5), tags: [[2324.9, 885.2], [2321, 890.4], [2308.8, 860.6], [2323.5, 878], [2306.3, 865.1]], via: [[2282, 864.6]], build: gambarare, solids: [[-2.75, 4.2, 0.9, 0.9], [2.75, 4.2, 0.9, 0.9]], clear: [17, 14] },
  { f: frame(2358.2, -2408.2, 2363.8, -2392.7), tags: [[2358.2, -2408.2], [2387.3, -2401.3]], build: borbiago, clear: [20, 30] },
  { f: frame(6405.6, -375.2, 6411, -363.5), tags: [[6428.1, -385.6]], build: malcontenta, solids: [[8.2, 5.5, 2.4, 2.4]], clear: [22, 26] },
  { f: frame(-2194.9, 2256.7, -2212.9, 2256.8), tags: [[-2199.9, 2282.8], [-2207.8, 2292.2], [-2194.2, 2277.7], [-2174.7, 2255.2]], build: sambruson, clear: [18, 10] },
  { f: frame(-1905.7, 5361, -1914.3, 5359.3), tags: [[-1905.7, 5361], [-1902.4, 5360.4]], build: calcroci, solids: [[-3, 2.1, 0.4, 0.4], [3, 2.1, 0.4, 0.4]], clear: [16, 26] },
  { f: frame(-449.6, -3562.6, -436.4, -3569), tags: [[-461.7, -3587]], build: marano, solids: [[-3.5, 0.9, 4.2, 1.8], [0, 0.9, 2.8, 1.8], [3.5, 0.9, 4.2, 1.8]], clear: [24, 24] },
  { f: frame(-1935.8, -2659.4, -1921.9, -2655.5), tags: [[-1921.9, -2655.5], [-1922.4, -2638.7]], build: vetrego, clear: [18, 20] },
  { f: frame(386.1, 5598.5, 383.8, 5593.1), tags: [[365.4, 5608.8], [382.8, 5590.6]], build: lughetto, clear: [8, 7] },
  { f: frame(3392.6, -1672.8, 3369.3, -1670), tags: [[3392.6, -1672.8]], build: bosco, clear: [23, 24] },
  { f: frame(7791, -3256, 7796.7, -3271), tags: [[7796.7, -3271]], build: lavoratore, clear: [18, 24] },
  { f: frame(7607.3, -3955, 7620.8, -3953.5), tags: [[7587.2, -3952.8]], build: pio, solids: [[-5.8, 2.3, 0.4, 0.4], [5.8, 2.3, 0.4, 0.4]], clear: [13, 8] },
  { f: frame(1327.1, -684.7, 1317.9, -680), tags: [[1315.2, -672.5], [1337.1, -661.6], [1326.9, -681.6]], build: porte, clear: [8, 6] },
  { f: frame(4916.5, -2548.3, 4929.7, -2545.8), tags: [[4933.2, -2566.8]], build: sabbioni, clear: [13, 8] },
  // oratori e cappelle
  little([2147.8, -3503.8, 2154.3, -3503.5], 20.8, 0, 0xf0dfbd, [[2148.8, -3524.8]], { v: true }),
  little([822.5, 1583.3, 825.2, 1588.3], 13.6, 1, BRICKS + 0xb07a52, [[832.9, 1573.6]], { v: true }),
  little([2065.6, 2043.2, 2064.8, 2048.7], 14, 0, 0xe6c98f, [[2065.6, 2043.2]], { v: true }),
  little([5166.2, 2116.4, 5170.8, 2114.2], 10.5, 0, WHITE, [[5166.1, 2104.7]], { v: true }),
  little([7754.5, -2922.3, 7755.6, -2916.9], 15, 1, TAN, [[7770.4, -2919.9]]),
  little([-2696.4, 754.4, -2691.5, 755.2], 13.4, 0, 0xead7ad, [[-2689, 753.3]], { h: 6, v: true }),
  little([-3075.1, 711.2, -3071.5, 706.8], 11, 3, BRICKS + 0x9d6a50, [[-3082.2, 700.7]], { h: 6 }),
  little([1731.7, -500.6, 1730.5, -495.3], 11.1, 0, 0xf1dcc0, [[1731.7, -500.6]]),
  little([6164.9, -2694.7, 6171.6, -2695], 10.5, 1, BRICK, [[6164.7, -2705.7]], { v: true }),
  little([-275.1, -3401.8, -270.6, -3399.9], 15.8, 0, 0xf3e7c4, [[-269, -3416.6]], { v: true }),
  little([-1288.7, 2156.5, -1281.5, 2155.9], 8, 0, 0xe3b98f, [[-1281.5, 2155.9], [-1284.9, 2148]]),
  little([-1834.7, 847.4, -1834.7, 852.4], 9.8, 0, 0xf1ece0, [[-1834.7, 847.4]]),
  little([-396, -32.9, -391.8, -32.9], 10.9, 0, 0xead7ad, [[-396.1, -43.9]], { v: true }),
  little([-618.6, 23.2, -612.7, 20.4], 9, 0, 0xe9d0c0, [[-622, 14.4]]),
  little([2056.1, -919.9, 2062.1, -919.9], 6.4, 2, WHITE, [[2062.1, -926.4]]),
  little([119.5, 0.4, 115.5, 0.9], 5, 1, BRICK, [[115.5, 0.9]], { h: 3.8 }),
  little([3039.2, 5675.8, 3036.7, 5672.1], 8, 0, 0xf0dfbd, [[3036.7, 5672.1]], { v: true }),
  little([4726.7, -3097.7, 4729.4, -3096.2], 6.4, 0, 0xe6c98f, [[4726.7, -3097.7]], { h: 3.4 }),
  // capitelli
  little([271.3, 17, 268.9, 17.2], 2.2, 5, 0xead7ad, [[271.5, 20.8]]),
  { ...little([2085, 2515, 2085, 2517], 1.9, 5, 0xf1ece0, []), solids: [[0, -0.95, 2, 1.9]] },
  // cappelle dei cimiteri
  little([-19.9, -2690.7, -17.3, -2694.6], 2.9, 4, WHITE, [[-22.3, -2692.4]], { h: 4.4 }),
  little([-1470.1, 4935.2, -1466.2, 4935.8], 5.4, 2, WHITE, [[-1466.2, 4935.8]], { h: 4.6 }),
  little([2266, 789.7, 2271.4, 791.1], 4.6, 4, BRICKS + 0xb5674a, [[2272.7, 786.6]], { h: 5 }),
  little([6100.4, 0.8, 6101.1, -3.8], 5.9, 4, BRICKS + 0xb5674a, [[6095.2, -5]], { h: 5 }),
  little([6122.5, -23.8, 6127.6, -23.1], 5, 2, WHITE, [[6122.5, -23.8]], { h: 4.8 }),
  // tempietto tondo del cimitero di Sambruson
  { f: frame(-2382, 2476.6, -2379, 2476.6), tags: [[-2380.4, 2469.2]], clear: [4, 5], *build(k) {
    k.at(-2380.4, 2472.9); k.cyl(0, 0, 0, 3.6, 0.2, 20, STONE); k.cyl(0, 0.2, 0, 2.5, 4.2, 16, WHITE);
    for (let i = 0; i < 10; i++) k.sub(0, 0, ((i + 0.5) * Math.PI) / 5, () => k.lathe(0, 0.2, 3.1, [[0.26, 0], [0.2, 3.8], [0.32, 4.2]], 7, STONE));
    k.lathe(0, 4.4, 0, [[0, 0], [3.5, 0], [3.5, 0.5], [3.1, 0.6]], 20, STONE); k.dome(0, 5, 0, 3, 2.4, 16, LEAD); cross(k, 0, 7.4, 0, 1.2); k.face(TILE.PORTAL, 0, 0.2, 2.53, 1.4, 2.8);
    yield;
  } },
];
/** edifici generici segnati come chiese che sono solo annessi */
const PLAIN = [[6400.7, -388.8]];

const same = (b: BuildingData, q: number[]) => Math.abs(q[0] - b.p[0]) < 0.15 && Math.abs(q[1] - b.p[1]) < 0.15;
const keyOf = (f: Frame) => `${Math.floor((f.x + 50) / 100)}_${Math.floor((f.z + 50) / 100)}`;
/** una volta per blocco: spegne gli edifici generici sostituiti */
export function tagChurches(list: BuildingData[]) {
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i];
    if (CHURCHES.some((c) => c.via?.some((q) => same(b, q)))) { list.splice(i, 1); continue; }
    if (CHURCHES.some((c) => c.tags.some((q) => same(b, q)))) b.st = 'no';
    else if (PLAIN.some((q) => same(b, q))) { b.k = 'res'; b.h = 4.4; b.l = 1; }
  }
}
export function churchMarks(key: string, cem?: Cemetery) {
  const out = CHURCHES.filter((c) => keyOf(c.f) === key).map((c) => ({ key, build: (k: Kit) => (c.small ? chapel(k, c.small) : c.build!(k, c.f)) }));
  return cem ? [...out, { key, build: (k: Kit) => cemetery(k, cem) }] : out;
}

// ---------- cimiteri ----------
export interface Cemetery {
  /** verso delle tombe */ a: number; /** tombe: x, z */ t: number[]; /** muro di cinta: x0, z0, x1, z1 */ w: number[]; /** cancello: x, z, angolo verso fuori */ g?: number[];
  /** vialetti: x0, z0, x1, z1 */ v?: number[]; /** cipressi: x, z */ c?: number[]; /** cappelle di famiglia: x e z della facciata, angolo, larghezza, profondità */ f?: number[];
}
const MARBLE = [0xe6e2d8, 0xc9c5bb, 0x9b9892, 0x55555a, 0xf2efe8], BLOOMS = [0xc23b4e, 0xd9a52b, 0x8e4fa0, 0xe8e8e8];
function* cemetery(k: Kit, c: Cemetery): Generator<void, void> {
  for (let i = 0; i < c.w.length; i += 4) {
    const [a, b, e, d] = c.w.slice(i, i + 4), L = Math.hypot(e - a, d - b);
    k.at((a + e) / 2, (b + d) / 2, Math.atan2(-(d - b), e - a));
    k.box(0, 0, 0, L + 0.02, 2.4, 0.36, 0xe3d3b2, { top: !k.fine }); if (k.fine) k.box(0, 2.4, 0, L + 0.02, 0.16, 0.58, STONE, { bottom: true });
    if (i % 40 === 36) yield;
  }
  yield;
  if (c.g) {
    k.at(c.g[0], c.g[1], c.g[2]);
    for (const s of [-1, 1]) {
      k.box(s * 2.6, 0, 0, 1, 3.6, 1, STONE); k.box(s * 2.6, 3.6, 0, 1.35, 0.28, 1.35, STONE, { bottom: true }); k.ball(s * 2.6, 4.3, 0, 0.4, STONE);
      if (k.fine) for (let j = 0; j < 8; j++) k.box(s * 2, 0.1, -0.7 - j * 0.2, 0.04, 2.4, 0.04, IRON);
      for (const y of [0.3, 2.2]) k.box(s * 2, y, -1.4, 0.05, 0.08, 1.6, IRON, { bottom: true });
    }
    // arco di ferro con la croce
    const n = k.fine ? 10 : 5; for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI, b = ((j + 1) / n) * Math.PI; k.beam(-Math.cos(a) * 2.3, 3.9 + Math.sin(a) * 1.1, 0, -Math.cos(b) * 2.3, 3.9 + Math.sin(b) * 1.1, 0, 0.08, 0.1, IRON); }
    cross(k, 0, 5, 0, 1, IRON, 0.08);
    yield;
  }
  for (let i = 0, v = c.v ?? []; i < v.length; i += 4) { const L = Math.hypot(v[i + 2] - v[i], v[i + 3] - v[i + 1]); k.at((v[i] + v[i + 2]) / 2, (v[i + 1] + v[i + 3]) / 2, Math.atan2(-(v[i + 3] - v[i + 1]), v[i + 2] - v[i])); k.box(0, 0, 0, L, i ? 0.045 : 0.05, 3, GRAVEL); }
  for (let i = 0, f = c.f ?? []; i < f.length; i += 5) {
    const n = i / 5 + Math.abs(Math.round(f[i]));
    yield* chapel(k, { f: { x: f[i], z: f[i + 1], a: f[i + 2], w: f[i + 3] }, d: f[i + 4], st: [4, 2, 0, 4][n % 4], c: [WHITE, BRICKS + 0xb5674a, 0xe9e4d8, 0xcfc9bb][n % 4], h: 3.4 + (n % 3) * 0.3 });
  }
  for (let i = 0; i < c.t.length; i += 2) {
    const x = c.t[i], z = c.t[i + 1], j = Math.abs(Math.round(x * 3.1 + z * 7.7)), m = MARBLE[j % 5], h = 0.8 + (j % 3) * 0.15;
    k.at(x, z, c.a);
    k.box(0, 0, -0.85, 0.85, h + 0.28, 0.16, m);
    if (k.fine) {
      k.box(0, 0, 0.05, 1, 0.28, 1.9, m); k.box(0.28, 0.28, -0.5, 0.2, 0.22, 0.2, BLOOMS[j % 4]);
      if (j % 2) { k.box(0, 0.28 + h, -0.85, 0.07, 0.5, 0.07, STONE); k.box(0, 0.55 + h, -0.85, 0.3, 0.07, 0.07, STONE, { bottom: true }); }
    }
    if (i % 24 === 22) yield;
  }
}

// ---------- ostacoli, alberi e spazio libero ----------
/** davanti alle facciate niente decorazioni a caso: chi guarda dalla strada vede la chiesa, non un albero */
export const CHURCH_CLEAR: number[][] = CHURCHES.map((c) => solid(c.f, 0, c.clear[1] / 2 - 0.2, c.clear[0], c.clear[1] + 0.4));
const SOLIDS = CHURCHES.flatMap((c) => (c.solids ?? []).map((s) => solid(c.f, ...s)));
export function dressChurches(P: Props, inside: (x: number, z: number) => boolean, cem?: Cemetery) {
  for (const q of SOLIDS) if (inside(q[0], q[1])) P.solids.push(q);
  if (!cem) return;
  const at = (x: number, z: number, a: number, w: number, d: number) => { const c = Math.cos(a), s = Math.sin(a); P.solids.push([[-w, -d], [w, -d], [w, d], [-w, d]].flatMap(([u, v]) => [x + (u * c + v * s) / 2, z + (-u * s + v * c) / 2])); };
  for (let i = 0; i < cem.w.length; i += 4) { const [a, b, e, d] = cem.w.slice(i, i + 4); at((a + e) / 2, (b + d) / 2, Math.atan2(-(d - b), e - a), Math.hypot(e - a, d - b), 0.4); }
  if (cem.g) { const [x, z, a] = cem.g; for (const s of [-1, 1]) at(x + s * 2.6 * Math.cos(a), z - s * 2.6 * Math.sin(a), a, 1, 1); }
  for (let i = 0; i < cem.t.length; i += 2) at(cem.t[i], cem.t[i + 1], cem.a, 1, 2);
  for (let i = 0, c = cem.c ?? []; i < c.length; i += 2) { P.trees.push(c[i], c[i + 1], Math.abs(c[i] * 7) % 6, 0.8, 1); P.solids.push(round(c[i], c[i + 1], 0.3)); }
}
