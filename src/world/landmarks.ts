// Luoghi speciali di Mira, modellati uno per uno dal codice con i pezzi di kit.ts. Posizione e pianta sono quelle vere
// della mappa: gli edifici generici corrispondenti (riconosciuti dal primo vertice) si spengono ma restano come ingombro.
import { Kit, sub, lit } from './kit';
import { TILE, tileUV } from './facade';
import { villaMarks, dressVillas } from './villas';
import { pointInPoly, type GeoBuilder } from './geo';
import type { BuildingData } from './buildings';
import type { Props } from './props';
import type { LineData } from './terrain';

export interface Landmark { /** blocco che lo disegna */ key: string; build: (k: Kit) => Generator<void, void> }

const STONE = 0xe9e4d8, WARM = 0xead7ad, WHITE = 0xf1ece0, BRICK = 0xa5604a, DARK = 0x4a4844, GREY = 0xa9aaa6, STEEL = 0xbfc6c9, COPPER = 0x6f9d8a, IRON = 0x2c2f31;

// ---------- sistemi di riferimento: origine a metà della facciata, +z verso chi la guarda, +x alla sua destra ----------
/** (lx, lz) e (rx, rz): estremi sinistro e destro della facciata per chi la guarda */
function frame(lx: number, lz: number, rx: number, rz: number) {
  const w = Math.hypot(rx - lx, rz - lz), dx = (rx - lx) / w, dz = (rz - lz) / w, x = (lx + rx) / 2, z = (lz + rz) / 2;
  return { x, z, w, a: Math.atan2(-dz, dx), p: (u: number, v: number): [number, number] => [x + u * dx - v * dz, z + u * dz + v * dx] };
}
type Frame = ReturnType<typeof frame>;
const go = (k: Kit, f: Frame) => k.at(f.x, f.z, f.a);
/** rettangolo d'ingombro in un sistema di riferimento */
const solid = (f: Frame, u: number, v: number, w: number, d: number) => [...f.p(u - w / 2, v - d / 2), ...f.p(u + w / 2, v - d / 2), ...f.p(u + w / 2, v + d / 2), ...f.p(u - w / 2, v + d / 2)];
const round = (x: number, z: number, r: number) => Array.from({ length: 8 }, (_, i) => [x + Math.sin((i * Math.PI) / 4) * r, z + Math.cos((i * Math.PI) / 4) * r]).flat();

const MUN = frame(39.1, 45.7, -2.2, 50.1), PIAZZA = { x: 16.4, z: 29 }, MONUMENT = { x: 0.6, z: 32 };
const CHURCH = frame(693.6, -150.4, 709.6, -150.4), TOWER = { x: 688, z: -167.6 };
const LEONI = frame(425.4, -127.6, 386.1, -122.8), ORATORY = frame(400.3, -85.6, 408.3, -86.4);
const PLAY = frame(482, -110, 492, -111), GAZEBO = { x: 528, z: -112 }, FOUNT = { x: 508, z: -126 }, POND = { x: 484, z: -135, r: 5 };
// vialetti del parco: strade vere del blocco (lastricato e passanti), agganciate a quelle della mappa
const r1 = (v: number) => Math.round(v * 10) / 10;
const RING = Array.from({ length: 13 }, (_, i) => [r1(FOUNT.x + 7.5 * Math.sin((i * Math.PI) / 6)), r1(FOUNT.z + 7.5 * Math.cos((i * Math.PI) / 6))]).flat();
const AVENUES: { w: number; p: number[] }[] = [
  { w: 5, p: RING },
  { w: 3.4, p: [461.4, -121.2, 474, -123, 487, -124.7, RING[18], RING[19]] },
  { w: 3.4, p: [RING[0], RING[1], 508, -104, 509.7, -94.5] },
  { w: 2.4, p: [RING[12], RING[13], 508, -144, 494, -147, 476, -143, 462, -136, 451, -131.4] },
  { w: 2.4, p: [RING[6], RING[7], 528, -128, 540, -134, 538, -144, 524, -147.5, 508, -144] },
  { w: 2.4, p: [RING[4], RING[5], 521, -117.5, 525.2, -114] },
  { w: 2.4, p: [487, -124.7, 486.4, -117.2] },
];
/** punti a distanza regolare lungo un vialetto, spostati di lato: x, z, direzione verso il vialetto */
function along(p: number[], step: number, off: number, from = step / 2): [number, number, number][] {
  const out: [number, number, number][] = [];
  let next = from;
  for (let i = 0, s = 0; i + 3 < p.length; i += 2) {
    const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = Math.hypot(ex, ez), nx = -ez / l, nz = ex / l;
    for (; next <= s + l; next += step) { const t = (next - s) / l; out.push([p[i] + ex * t + nx * off, p[i + 1] + ez * t + nz * off, Math.atan2(-nx * Math.sign(off), -nz * Math.sign(off))]); }
    s += l;
  }
  return out;
}
const pathGap = (x: number, z: number) => {
  let best = Infinity;
  for (const { p, w } of AVENUES) for (let i = 0; i + 3 < p.length; i += 2) {
    const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez)));
    best = Math.min(best, Math.hypot(x - p[i] - t * ex, z - p[i + 1] - t * ez) - w / 2);
  }
  return best;
};
const BEDS: [number, number, number, number][] = [...along(AVENUES[1].p, 13, 2.9, 8), ...along(AVENUES[1].p, 13, -2.9, 8), ...along(AVENUES[2].p, 11, 2.9, 7), ...along(AVENUES[2].p, 11, -2.9, 7)].filter(([x, z]) => pathGap(x, z) > 0.9 && z < -101.5).map(([x, z, a]) => [x, z, a, 3.4]);
const TABLES = [[522, -134.5], [529.5, -139], [519.5, -140]];
const taken = (x: number, z: number, pad: number) => Math.hypot(x - GAZEBO.x, z - GAZEBO.z) < 4 + pad || Math.hypot(x - POND.x, z - POND.z) < POND.r + pad || Math.abs(x - PLAY.x) < 10.5 + pad && Math.abs(z - PLAY.z) < 7.5 + pad
  || BEDS.some((b) => Math.hypot(x - b[0], z - b[1]) < 1.6 + pad) || TABLES.some((t) => Math.hypot(x - t[0], z - t[1]) < 1.6 + pad);
const WT = { x: 467.9, z: 55.05 };
const SILOS = [[489.2, 33.3], [490.2, 46.6], [483.3, 40.5], [478.6, 47], [491.1, 54.1]];
const PLANT = frame(551, 130.8, 475.8, 137.2);
// linea ferroviaria: n = distanza attraverso i binari, s = lungo la linea
const rail = (n: number, s: number): [number, number] => [n * 0.734 - s * 0.679, n * 0.679 + s * 0.734];
const P1 = frame(...rail(1364.2, -285), ...rail(1364.2, -375)), P2 = frame(...rail(1383, -375), ...rail(1383, -285));
const DEPOT = frame(1236, 658.7, 1226, 669.8);
// passaggio a livello: verso della strada e posizione delle due sbarre
const CROSSING = { x: 1412, z: 516, dx: Math.sin(-2.53), dz: Math.cos(-2.53) };
const BARRIERS = [1, -1].map((s) => ({ x: CROSSING.x + s * (CROSSING.dx * 7 + CROSSING.dz * 4.2), z: CROSSING.z + s * (CROSSING.dz * 7 - CROSSING.dx * 4.2), a: Math.atan2(CROSSING.dx * s, CROSSING.dz * s) }));
const CHAPEL = frame(896.7, -401.8, 896.9, -407.9), GATE = { x: 935.1, z: -404.8 };

/** edifici generici sostituiti: primo vertice → che cosa farne ('via' toglie anche l'ingombro) */
const TAGS: [number, number, BuildingData['st'] | 'via'][] = [
  [40.4, 57.1, 'no'],
  [707.4, -148.3, 'no'], [683.8, -163, 'no'], [707.4, -150.4, 'no'], [690.9, -152.7, 'no'], [709.6, -148.3, 'no'],
  [386.1, -122.8, 'no'], [399.3, -94.7, 'no'], [405.8, -98.3, 'no'],
  [473.5, 54.8, 'no'], [492.5, 33.2, 'no'], [493.6, 46.4, 'no'], [486.3, 40.3, 'no'], [481.9, 46.8, 'no'], [494.5, 53.9, 'no'],
  [528.7, -9.5, 'fabbrica'], [425.7, 27.6, 'fabbrica'], [484.8, 74.8, 'fabbrica'], [432, 112.9, 'fabbrica'], [531.3, 108.4, 'fabbrica'], [525, 114.2, 'fabbrica'],
  [551, 130.8, 'fabbrica'], [452.1, 139.4, 'fabbrica'], [636.5, 396.4, 'fabbrica'], [652.8, 447.2, 'fabbrica'], [710.9, 117.6, 'fabbrica'], [470.9, 222.7, 'fabbrica'], [586, 286.6, 'fabbrica'],
  [1236, 658.7, 'no'], [1231, 699.9, 'via'], [1218.2, 682.9, 'via'], [1248.2, 678.9, 'via'], [1246.1, 648.6, 'via'],
  [870.4, -438.2, 'loculi'], [935, -365.8, 'loculi'], [900.8, -424.8, 'loculi'], [903.5, -375.6, 'loculi'], [889.7, -408.1, 'no'],
];

/** muro di cinta del cimitero: tratti da (x0, z0) a (x1, z1) */
const CEMETERY: [number, number, number, number][] = [
  [934.5, -366.2, 934.5, -369], [934.2, -376.6, 935, -402.6], [935.2, -407, 937.4, -436], [937.4, -436, 903.2, -437], [870.8, -354.4, 870.9, -373.8],
];
const thick = ([a, b, c, d]: number[], t: number) => { const L = Math.hypot(c - a, d - b), nx = (-(d - b) / L) * t, nz = ((c - a) / L) * t; return [a + nx, b + nz, c + nx, d + nz, c - nx, d - nz, a - nx, b - nz]; };
const GRAVES: [number, number][] = [];
for (const z of [-381.5, -386.5, -391.5, -396.5, -413, -418]) for (let x = 879; x <= 931; x += 2.2) if (Math.abs(x - 899.5) > 2) GRAVES.push([x, z]);

// ---------- piazza e municipio ----------
function* municipio(k: Kit): Generator<void, void> {
  go(k, MUN);
  const W = 41.3, D = 11, H = 10.8;
  k.box(0, 0, -D / 2, W, H, D, WARM, { top: false });
  k.box(0, 0, -D / 2, W + 0.24, 0.9, D + 0.24, STONE);
  k.box(0, 4.35, -D / 2, W + 0.2, 0.25, D + 0.2, STONE, { bottom: true });
  k.box(0, H - 0.35, -D / 2, W + 0.7, 0.35, D + 0.7, STONE, { bottom: true });
  k.hip(0, H, -D / 2, W, D, 2.7, 31, 0.55);
  yield;
  const floors = [{ y: 1.4, w: 1.4, h: 2.3 }, { y: 5.3, w: 1.4, h: 2.6 }, { y: 8.75, w: 1.2, h: 1.2, sill: false }];
  for (const s of [-1, 1]) { k.windows(s * 13.6, 0, 0, 13.6, 2.7, floors); yield; k.windows(s * (W / 2), -D / 2, (s * Math.PI) / 2, 9, 3, floors); }
  yield;
  k.windows(0, -D, Math.PI, 38, 3.2, floors);
  yield;
  // corpo centrale: portico, balcone, colonne giganti, timpano
  k.box(0.3, 0, 1.3, 12, 12, 4.8, WHITE);
  for (const s of [-1, 1]) k.face(TILE.ARCADE, 0.3 + s * 2.9, 0, 3.74, 5.6, 4);
  k.face(sub(TILE.SIGNS, 0, 0, 1, 0.25), 0.3, 4.15, 3.76, 4.4, 0.62);
  k.box(0.3, 4.9, 4.3, 11, 0.25, 1.3, STONE, { bottom: true });
  k.railing(-5.1, 4.85, 5.7, 4.85, 5.15, 0.95); k.railing(-5.1, 3.8, -5.1, 4.85, 5.15, 0.95); k.railing(5.7, 4.85, 5.7, 3.8, 5.15, 0.95);
  yield;
  for (const x of [-5.1, -1.75, 2.35, 5.7]) {
    k.box(x, 5.15, 3.95, 0.95, 0.4, 0.7, STONE);
    k.lathe(x, 5.55, 3.95, [[0.38, 0], [0.32, 4.9], [0.46, 5.2]], 10, STONE);
    k.box(x, 10.75, 3.95, 1, 0.3, 0.8, STONE);
  }
  for (const x of [-3.4, 0.3, 4]) k.face(lit(tileUV(TILE.ARCH), x === 0.3 ? 2 : 0), x, 5.2, 3.75, 1.9, 4.2);
  k.box(0.3, 11.1, 1.6, 12.8, 0.9, 5.8, STONE, { bottom: true });
  k.pediment(0.3, 12, 1.6, 12.6, 2.3, 5.4, WHITE, 0.3);
  yield;
  // torretta dell'orologio
  k.box(0.3, 12, -4.6, 3.8, 8.2, 3.8, WARM);
  k.box(0.3, 20.1, -4.6, 4.4, 0.3, 4.4, STONE, { bottom: true });
  for (let i = 0; i < 4; i++) k.sub(0.3, -4.6, (i * Math.PI) / 2, () => k.face(lit(tileUV(TILE.CLOCK), 2), 0, 17.1, 1.93, 2.7, 2.7));
  k.box(0.3, 20.4, -4.6, 2.4, 2.4, 2.4, WHITE);
  for (let i = 0; i < 4; i++) k.sub(0.3, -4.6, (i * Math.PI) / 2, () => k.face(TILE.BELL, 0, 20.5, 1.23, 1.7, 2.2));
  k.spire(0.3, 22.8, -4.6, 3, 2.6, COPPER); k.cyl(0.3, 25.2, -4.6, 0.05, 1.5, 5, IRON);
  for (const s of [-1, 1]) for (const x of [9, 17]) k.box(s * x, 11.4, -7.5, 0.9, 2.2, 0.7, WARM);
  k.box(0.3, 0, 4.6, 12.6, 0.14, 1.8, STONE);
  [0, 1, 2].forEach((i) => k.flag(-9 - i * 2.4, 0, 3, 9, i));
  yield;
}

function* piazza(k: Kit): Generator<void, void> {
  // fontana
  k.at(PIAZZA.x, PIAZZA.z);
  k.lathe(0, 0, 0, [[4.1, 0], [4.1, 0.14], [3.6, 0.14], [3.5, 0.62], [3.7, 0.74], [3.2, 0.74], [3.1, 0.3]], 20, STONE);
  k.water(0.5, 3.12);
  k.lathe(0, 0.3, 0, [[0.75, 0], [0.5, 0.4], [0.28, 0.9], [0.32, 1.4], [1.5, 1.75], [1.6, 1.9], [1.45, 1.9], [0.3, 1.75], [0.2, 2.4], [0.75, 2.65], [0.8, 2.75], [0.12, 2.7], [0.16, 3.1], [0, 3.35]], 14, STONE);
  for (let i = 0; i < 6; i++) k.sub(0, 0, (i * Math.PI) / 3, () => k.lathe(0, 0.5, 1.56, [[0.07, 0], [0.04, 1.65]], 5, 0xd8eef2));
  yield;
  // monumento ai Nove Martiri: nove lapidi e una figura, rivolto alla fontana
  k.at(MONUMENT.x, MONUMENT.z, Math.PI / 2);
  k.box(0, 0, 0, 6.4, 0.16, 3.4, STONE); k.box(0, 0.16, -0.2, 5.4, 0.16, 2.2, 0xcfc9bb);
  k.box(0, 0.32, -0.6, 5, 2.3, 0.5, 0x8c8a86);
  for (let i = 0; i < 9; i++) k.box(-2.08 + i * 0.52, 0.7, -0.33, 0.4, 1.5, 0.07, WHITE);
  k.box(0, 0.32, 0.4, 1, 0.9, 0.8, 0x8c8a86);
  k.statue(0, 1.22, 0.4, 2.1, 0x5d6a5d);
  yield;
}

// ---------- chiesa di San Nicolò ----------
function* chiesa(k: Kit): Generator<void, void> {
  go(k, CHURCH);
  const W = 15.6, D = 27.6, H = 13;
  k.box(0, 0, -D / 2, W, H, D, WARM, { top: false });
  k.gable(0, H, -D / 2, W, D, 3.6, WARM, 0.5);
  k.box(0, H - 0.4, -D / 2, W + 0.6, 0.4, D + 0.5, STONE, { bottom: true });
  // presbiterio
  k.box(-1.4, 0, -D - 4, 11.2, 11, 8, WARM, { top: false }); k.hip(-1.4, 11, -D - 4, 11.2, 8, 2.6, 3);
  yield;
  // ali della facciata, navatelle, cappelle rotonde
  for (const s of [-1, 1]) {
    k.box(s * 9.6, 0, -0.1, 3.8, 7, 4.4, WHITE); k.box(s * 9.6, 7, -0.1, 4.2, 0.35, 4.9, STONE, { bottom: true });
    k.pediment(s * 9.6, 7.35, -0.1, 3.8, 1, 4.4, WHITE, 0.18);
    k.face(TILE.PORTAL, s * 9.6, 0, 2.14, 1.9, 3.2); k.face(TILE.ARCH, s * 9.6, 4.2, 2.14, 1.5, 1.8);
    k.box(s * 9, 0, -7.4, 2.8, 6, 10.2, WARM); k.box(s * 9, 6, -7.4, 3.2, 0.25, 10.5, STONE, { bottom: true });
    k.lathe(s * 9.8, 0, -11, [[2.6, 0], [2.6, 6], [2.85, 6.1], [2.85, 6.35], [0, 7.6]], 14, WHITE);
    for (let i = 0; i < 5; i++) k.face(lit(tileUV(TILE.ARCH), i === 2 ? 1 : 0), s * (W / 2 + 0.04), 8, -3.5 - i * 5.2, 2, 3.2, (s * Math.PI) / 2);
    yield;
  }
  // sagrestia
  k.box(-11.4, 0, -20, 9, 6, 15, WARM, { top: false }); k.hip(-11.4, 6, -20, 9, 15, 1.9, 0.1);
  k.windows(-15.9, -20, -Math.PI / 2, 13, 3.4, [{ y: 1.6, w: 1.1, h: 1.8 }]);
  yield;
  // facciata: quattro colonne giganti, trabeazione, timpano e statue
  k.box(0, 0, 0.35, W - 0.4, H, 0.9, WHITE);
  k.box(0, 0, 1.1, W, 0.45, 2, STONE); k.box(0, 0, 2.3, 7, 0.22, 0.8, STONE);
  for (const x of [-6.4, -3.4, 3.4, 6.4]) {
    k.box(x, 0.45, 1.3, 1.5, 1.5, 1.2, STONE);
    k.lathe(x, 1.95, 1.3, [[0.62, 0], [0.55, 0.3], [0.46, 8.7], [0.72, 9.5]], 12, STONE);
    k.box(x, 11.4, 1.3, 1.5, 0.35, 1.2, STONE);
  }
  yield;
  k.box(0, 11.75, 0.9, W + 0.4, 1.25, 2.1, STONE, { bottom: true });
  k.pediment(0, 13, 0.9, W + 0.2, 3.5, 2, WHITE, 0.35);
  k.face(TILE.ROSE, 0, 13.35, 1.93, 2, 2);
  k.face(TILE.PORTAL, 0, 0.45, 0.84, 3.4, 5.4); k.box(0, 5.95, 1, 4.2, 0.35, 0.8, STONE, { bottom: true }); k.pediment(0, 6.3, 1, 4.2, 1, 0.8, STONE);
  k.face(lit(tileUV(TILE.ARCH), 2), 0, 7.8, 0.84, 2.6, 3.4);
  for (const s of [-1, 1]) {
    k.face(TILE.STONE, s * 4.9, 5, 0.84, 1.3, 3.2); k.box(s * 4.9, 4.8, 1.05, 1.2, 0.3, 0.8, STONE, { bottom: true }); k.statue(s * 4.9, 5.1, 1.05, 2.4);
    k.statue(s * 7.4, 13.1, 1.2, 2.2);
  }
  k.statue(0, 16.7, 0.9, 2.4);
  yield;
  // campanile alla veneziana
  k.at(TOWER.x, TOWER.z);
  k.box(0, 0, 0, 6.4, 1.6, 6.4, STONE); k.box(0, 1.6, 0, 5.8, 24.4, 5.8, BRICK, { top: false });
  for (let i = 0; i < 4; i++) k.sub(0, 0, (i * Math.PI) / 2, () => {
    for (const x of [-2.45, 2.45]) k.box(x, 1.6, 2.95, 0.8, 23, 0.22, 0xb56d55);
    k.box(0, 23.4, 2.95, 5.7, 1.2, 0.22, 0xb56d55);
    for (const y of [7, 13]) k.face(sub(TILE.TALL, 0.2, 0.2, 0.8, 1), 0, y, 2.93, 0.5, 1.6);
    k.face(lit(tileUV(TILE.CLOCK), 2), 0, 18.6, 2.96, 3, 3);
    k.face(TILE.BELL, -1.3, 26.6, 2.94, 2.3, 4.2); k.face(TILE.BELL, 1.3, 26.6, 2.94, 2.3, 4.2);
    k.railing(-3.2, 3.2, 3.2, 3.2, 31.5, 0.9);
  });
  yield;
  k.box(0, 26, 0, 6.6, 0.5, 6.6, STONE, { bottom: true }); k.box(0, 26.5, 0, 5.8, 4.5, 5.8, STONE, { top: false }); k.box(0, 31, 0, 6.8, 0.5, 6.8, STONE, { bottom: true });
  k.lathe(0, 31.5, 0, [[2.3, 0], [2.3, 2.6], [2.6, 2.7], [2.6, 3]], 8, BRICK);
  k.lathe(0, 34.5, 0, [[2.5, 0], [0, 7.5]], 8, COPPER);
  k.cyl(0, 41.6, 0, 0.06, 2, 5, IRON); k.box(0, 42.8, 0, 0.9, 0.12, 0.12, IRON, { bottom: true });
  yield;
}

// ---------- Villa dei Leoni e parco ----------
function* leoni(k: Kit): Generator<void, void> {
  go(k, LEONI);
  const W = 39.4, D = 10.2, H = 9.2, C = 0xf0dfbd;
  k.box(0, 0, -D / 2, W, H, D, C, { top: false });
  k.box(0, 0, -D / 2, W + 0.2, 0.7, D + 0.2, STONE);
  k.box(0, H - 0.3, -D / 2, W + 0.6, 0.3, D + 0.6, STONE, { bottom: true });
  k.hip(0, H, -D / 2, W, D, 2.5, 29);
  const floors = [{ y: 1.3, w: 1.3, h: 2.2 }, { y: 4.9, w: 1.3, h: 2.5 }];
  for (const s of [-1, 1]) { k.windows(s * 12.6, 0, 0, 13, 2.8, floors); yield; k.windows(s * 12.6, -D, Math.PI, 13, 2.8, floors); yield; k.windows((s * W) / 2, -D / 2, (s * Math.PI) / 2, 8, 3.4, floors); }
  yield;
  // parte centrale più alta, uguale davanti e dietro
  k.box(0, 0, -D / 2, 11.4, 12.2, D + 0.5, WHITE); k.box(0, 11.8, -D / 2, 12, 0.4, D + 1.1, STONE, { bottom: true });
  k.pediment(0, 12.2, -D / 2, 11.6, 2.3, D + 0.6, WHITE, 0.3);
  for (const r of [0, Math.PI]) k.sub(0, r ? -D - 0.25 : 0.25, r, () => {
    k.face(TILE.PORTAL, 0, 0.15, 0.04, 2.4, 3.6); k.face(lit(tileUV(TILE.ARCH), r ? 0 : 2), 0, 5, 0.04, 2.2, 3.8);
    for (const s of [-1, 1]) {
      k.face(lit(tileUV(TILE.ARCH), 1), s * 2.9, 5, 0.04, 1.8, 3.6); k.face(TILE.TALL, s * 3.4, 1.2, 0.04, 1.3, 2.3);
      for (const x of [1.55, 4.9]) k.lathe(s * x, 4.9, 0.12, [[0.3, 0], [0.24, 6.3], [0.4, 6.8]], 8, STONE);
    }
    for (const x of [-2.9, 0, 2.9]) k.face(sub(TILE.TALL, 0.1, 0.1, 0.9, 1), x, 9.7, 0.04, 1, 1.2);
    k.box(0, 4.5, 0.6, 7.4, 0.25, 1.2, STONE, { bottom: true }); k.railing(-3.6, 1.1, 3.6, 1.1, 4.75, 0.9);
    k.box(0, 0, 0.8, 5, 0.15, 1.6, STONE);
    for (const s of [-1, 0, 1]) k.statue(s * 5.4, s ? 12.3 : 14.7, -0.4, 1.9);
  });
  yield;
  for (const x of [-15, -8.5, 8.5, 15]) { k.box(x, 10, -6.8, 0.8, 2.6, 0.8, C); k.cyl(x, 12.6, -6.8, 0.45, 0.8, 8, 0xd9c49c, 0.75); }
  // i due leoni di pietra sui piedistalli, ai lati del viale
  for (const s of [-1, 1]) k.sub(s * 3.6, 5.5, 0, () => lion(k));
  k.box(0, 0, 5, 4.6, 0.06, 7, 0xd8cfbb);
  yield;
  // oratorio
  go(k, ORATORY);
  k.box(0, 0, -4.6, 8, 6.2, 9.2, WARM, { top: false }); k.gable(0, 6.2, -4.6, 8, 9.2, 2, WARM, 0.4);
  k.box(0, 0, -4.6, 8.2, 0.6, 9.4, STONE);
  k.face(TILE.PORTAL, 0, 0.1, 0.13, 1.9, 3.1); k.face(lit(tileUV(TILE.ROSE), 1), 0, 4.3, 0.05, 1.5, 1.5);
  for (const s of [-1, 1]) { k.box(s * 3.7, 0.6, 0.06, 0.6, 5.6, 0.2, STONE); k.face(TILE.ARCH, s * 4.04, 2.4, -4.6, 1.2, 2.2, (s * Math.PI) / 2); }
  k.box(0, 8, -0.8, 1.5, 1.9, 0.7, WARM); k.face(TILE.BELL, 0, 8.1, -0.42, 1.2, 1.6); k.face(TILE.BELL, 0, 8.1, -1.18, 1.2, 1.6, Math.PI); k.pediment(0, 9.9, -0.8, 1.8, 0.6, 0.9, STONE);
  yield;
}
function lion(k: Kit) {
  const C = 0xd9d2c0, M = 0xb3a688;
  k.box(0, 0, 0, 1.3, 1.1, 2.2, STONE); k.box(0, 1.1, 0, 1.5, 0.14, 2.4, STONE, { bottom: true });
  // seduto, di guardia: cosce, schiena inclinata, petto, zampe davanti dritte, criniera, muso
  const y = 1.24;
  k.ball(0, y + 0.42, -0.5, 0.45, C, 0.46);
  for (const s of [-1, 1]) {
    k.ball(s * 0.3, y + 0.3, -0.38, 0.24, C, 0.32, 8); k.box(s * 0.32, y, -0.02, 0.2, 0.14, 0.5, C);
    k.lathe(s * 0.19, y, 0.42, [[0.12, 0], [0.1, 0.15], [0.09, 0.5], [0.15, 0.95]], 8, C); k.box(s * 0.19, y, 0.5, 0.2, 0.13, 0.34, C);
  }
  k.beam(0, y + 0.5, -0.45, 0, y + 1.15, 0.25, 0.62, 0.6, C);
  k.ball(0, y + 0.92, 0.28, 0.34, C, 0.42);
  k.ball(0, y + 1.4, 0.2, 0.54, M, 0.56, 12); k.ball(0, y + 1.02, 0.36, 0.38, M, 0.42);
  // ciocche della criniera attorno al viso
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2, u = Math.sin(a), v = Math.cos(a); k.beam(u * 0.3, y + 1.42 + v * 0.32, 0.5, u * 0.6, y + 1.36 + v * 0.6, 0.12, 0.22, 0.16, i % 2 ? M : 0xa4967a); }
  k.ball(0, y + 1.45, 0.48, 0.3, C, 0.34); k.beam(0, y + 1.44, 0.6, 0, y + 1.36, 0.86, 0.26, 0.22, C); k.ball(0, y + 1.26, 0.78, 0.12, C, 0.1, 8); k.box(0, y + 1.41, 0.86, 0.15, 0.08, 0.06, 0x7d745f, { bottom: true });
  if (k.fine) {
    for (const s of [-1, 1]) { k.ball(s * 0.3, y + 1.76, 0.42, 0.09, C, 0.1, 6); k.box(s * 0.12, y + 1.53, 0.74, 0.06, 0.045, 0.04, 0x6f6755, { bottom: true }); }
    k.beam(0.3, y + 0.08, -0.85, 0.62, y + 0.1, -0.2, 0.1, 0.1, C); k.ball(0.62, y + 0.12, -0.12, 0.12, M, 0.12, 6);
  }
}

const BLOOM = [0xd8344a, 0xf2c230, 0xf4f1ea, 0xd76aa8, 0x8a55b8, 0xf08a2c];
/** un tulipano, ogni volta un po' diverso */
const bloom = (k: Kit, x: number, z: number, y: number, i: number, c: number) => k.tulip(x + Math.sin(i * 7.3) * 0.06, y + 0.02, z + Math.cos(i * 5.1) * 0.06, 0.1 + (i % 3) * 0.015, 0.2 + (i % 4) * 0.04, i * 1.9, c);

function* parco(k: Kit): Generator<void, void> {
  // fontana al centro, con la corona di fiori
  k.at(FOUNT.x, FOUNT.z);
  k.lathe(0, 0, 0, [[5, 0], [5, 0.22], [4.85, 0.22], [4.85, 0.16], [3.75, 0.16]], 24, STONE);
  k.lathe(0, 0.17, 0, [[4.85, 0], [3.7, 0.001]], 24, 0x4f7038);
  k.lathe(0, 0, 0, [[3.75, 0], [3.75, 0.62], [3.9, 0.7], [3.4, 0.72], [3.35, 0.3]], 24, STONE);
  k.water(0.5, 3.37);
  k.lathe(0, 0.3, 0, [[0.9, 0], [0.5, 0.35], [0.3, 1], [1.2, 1.35], [1.3, 1.5], [1.15, 1.5], [0.2, 1.4], [0.15, 1.9], [0, 2.1]], 14, STONE);
  // zampilli ad arco verso il centro
  if (k.fine) for (let i = 0; i < 8; i++) k.sub(0, 0, (i * Math.PI) / 4, () => { const q = [[2.9, 0.5], [2.5, 1.35], [1.9, 1.7], [1.35, 1.5], [1, 0.6]]; for (let j = 0; j < 4; j++) k.beam(0, q[j][1], q[j][0], 0, q[j + 1][1], q[j + 1][0], 0.06, 0.06, 0xd8eef2); });
  yield;
  for (let i = 0; i < (k.fine ? 152 : 32); i++) { const n = k.fine ? 76 : 32, q = Math.floor(i / n), a = (i / n) * Math.PI * 2 + (q % 2) * 0.033, r = 4.12 + q * 0.4; bloom(k, Math.sin(a) * r, Math.cos(a) * r, 0.17, i, BLOOM[Math.floor((i % n) / (n / 8)) % 2 ? 2 : Math.floor((i % n) / (n / 4)) % 4 === 1 ? 1 : 0]); }
  yield;
  // aiuole lungo i viali
  for (let b = 0; b < BEDS.length; b++) {
    const [x, z, a, w] = BEDS[b];
    k.at(x, z, a);
    k.box(0, 0, 0, w, 0.16, 1.3, STONE); k.box(0, 0.1, 0, w - 0.24, 0.12, 1.06, 0x4f7038);
    const n = k.fine ? 12 : 4;
    for (let i = 0; i < n; i++) for (const q of k.fine ? [-0.36, -0.12, 0.12, 0.36] : [0]) bloom(k, ((i + 0.5) / n - 0.5) * (w - 0.5), q, 0.22, i * 3 + b, Math.abs(q) > 0.2 ? BLOOM[b % 6] : BLOOM[(b + 2) % 6]);
    if (b % 3 === 2) yield;
  }
  yield;
  // laghetto con ninfee e canne
  k.at(POND.x, POND.z);
  k.lathe(0, 0, 0, [[POND.r + 0.1, 0], [POND.r, 0.2], [POND.r - 0.4, 0.22], [POND.r - 0.45, 0.06]], 22, 0xa9a292);
  k.water(0.1, POND.r - 0.4);
  if (k.fine) for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 1 + (i % 4) * 0.8, x = Math.sin(a) * r, z = Math.cos(a) * r; k.lathe(x, 0.13, z, [[0.34, 0], [0, 0.015]], 8, 0x4f8a3c); if (i % 2) bloom(k, x, z, 0.14, i, i % 4 === 1 ? 0xf0a9c4 : 0xf4f1ea); }
  if (k.fine) for (let i = 0; i < 24; i++) { const a = 2.2 + (i % 17) * 0.075 + (i % 3) * 0.02, r = POND.r - 0.65 - (i % 4) * 0.2, x = Math.sin(a) * r, z = Math.cos(a) * r, h = 1 + (i % 5) * 0.16; k.box(x, 0.1, z, 0.035, h, 0.035, 0x6d8a3d); if (i % 3 === 0) k.box(x, h, z, 0.08, 0.26, 0.08, 0x6b4526); }
  if (k.fine) for (let i = 0; i < 12; i++) { const a = i * 0.524 + 0.2; k.ball(Math.sin(a) * (POND.r + 0.1), 0.1, Math.cos(a) * (POND.r + 0.1), 0.3 + (i % 3) * 0.1, i % 2 ? 0xb3ad9f : 0x98938a, 0.22, 6); }
  yield;
  // gazebo ottagonale con parapetto, aperto verso il vialetto
  k.at(GAZEBO.x, GAZEBO.z, Math.atan2(525.2 - GAZEBO.x, -114 - GAZEBO.z));
  const W = 0xf2efe6;
  k.lathe(0, 0, 0, [[3.9, 0], [3.9, 0.1], [0, 0.101]], 8, 0xcfc9bb);
  const c = (i: number, r: number): [number, number] => [Math.sin((i + 0.5) * (Math.PI / 4)) * r, Math.cos((i + 0.5) * (Math.PI / 4)) * r];
  for (let i = 0; i < 8; i++) {
    const [x0, z0] = c(i, 3.2), [x1, z1] = c(i + 1, 3.2);
    k.cyl(x0, 0.1, z0, 0.1, 2.8, 8, W);
    k.beam(x0, 2.75, z0, x1, 2.75, z1, 0.12, 0.3, W);
    if (i !== 7) { k.railing(x0, z0, x1, z1, 0.1, 0.95, W); if (!k.fine) continue; const [a0, b0] = c(i, 2.75), [a1, b1] = c(i + 1, 2.75); k.beam(a0, 0.5, b0, a1, 0.5, b1, 0.45, 0.06, 0x8a5a36); }
  }
  k.sub(0, 0, Math.PI / 8, () => { k.lathe(0, 2.9, 0, [[3.6, 0], [3.8, 0.12], [1, 1.7], [1, 2.1], [1.2, 2.15], [0, 2.9]], 8, COPPER); k.lathe(0, 2.9, 0, [[0, 0.02], [3.6, 0]], 8, 0xe7e1d2); k.ball(0, 5.9, 0, 0.14, 0xc9a54a, 0.2, 6); });
  yield;
  // tavoli da picnic
  for (let i = 0; i < TABLES.length; i++) {
    k.at(TABLES[i][0], TABLES[i][1], 0.5 + i * 0.9);
    k.box(0, 0.72, 0, 1.9, 0.07, 0.8, 0x8a5a36, { bottom: true });
    for (const s of [-1, 1]) { k.box(0, 0.42, s * 0.75, 1.9, 0.06, 0.28, 0x8a5a36, { bottom: true }); for (const q of [-1, 1]) { if (k.fine) k.beam(s * 0.7, 0, q * 0.7, s * 0.7, 0.74, q * 0.2, 0.08, 0.08, 0x6b4526); } if (k.fine) k.beam(s * 0.7, 0.38, -0.85, s * 0.7, 0.38, 0.85, 0.08, 0.08, 0x6b4526); }
  }
  // ingresso dalla strada: due pilastri con la palla e muretti
  k.at(508.6, -101, 0);
  for (const s of [-1, 1]) { k.box(s * 2.7, 0, 0, 0.8, 2, 0.8, STONE); k.box(s * 2.7, 2, 0, 1, 0.16, 1, STONE, { bottom: true }); k.ball(s * 2.7, 2.5, 0, 0.36, STONE); k.box(s * 5.6, 0, 0, 5, 0.6, 0.4, 0xd8cfbb); k.box(s * 5.6, 0.6, 0, 5.1, 0.1, 0.55, STONE, { bottom: true }); }
  yield;
  yield* giochi(k);
}

function* giochi(k: Kit): Generator<void, void> {
  go(k, PLAY);
  const R = 0xd0413a, Y = 0xf0b92e, B = 0x2f78bd, G = 0x4aa052, W = 0xf2efe6, P = 0x8e5bb0;
  // pavimento di gomma colorata
  k.box(0, 0, 0, 20, 0.06, 14, 0x5aa08c);
  for (const [x, z, r, c] of [[-6, -3, 3, 0xe39a4e], [3.8, -2.6, 3.8, 0x4d86b8], [-5.2, 3.6, 2.6, 0xe6c65a], [1.6, 4, 2.4, 0xd9685a], [7, 4, 2, 0xe39a4e]]) k.lathe(x, 0.06, z, [[r, 0], [0, 0.012]], 20, c);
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
  for (const [x, o] of [[-7, 0.25], [-5, -0.35]]) { k.box(x, 0.55, -3 + o, 0.55, 0.07, 0.26, IRON, { bottom: true }); for (const s of [-1, 1]) k.beam(x + s * 0.24, 0.6, -3 + o, x + s * 0.24, 2.45, -3, 0.03, 0.03, GREY); }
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
  // bilico, giostrina, cavallucci a molla
  k.box(-5.2, 0, 3.6, 0.3, 0.5, 0.3, B); k.beam(-7, 0.3, 3.6, -3.4, 0.86, 3.6, 0.28, 0.07, R);
  for (const s of [-1, 1]) { const x = -5.2 + s * 1.6, y = 0.58 + s * 0.25; k.box(x, y, 3.6, 0.36, 0.08, 0.34, Y); k.box(x - s * 0.3, y, 3.6, 0.05, 0.34, 0.05, IRON); k.box(x - s * 0.3, y + 0.32, 3.6, 0.05, 0.05, 0.34, IRON); }
  k.lathe(1.6, 0.08, 4, [[1.5, 0], [1.5, 0.16], [0, 0.161]], 16, B); k.cyl(1.6, 0.2, 4, 0.08, 0.9, 8, Y); k.lathe(1.6, 1, 4, [[0.32, 0], [0.32, 0.06], [0, 0.1]], 10, R);
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, x = Math.sin(a), z = Math.cos(a); k.beam(1.6 + x * 1.35, 0.24, 4 + z * 1.35, 1.6 + x * 1.35, 0.9, 4 + z * 1.35, 0.05, 0.05, W); k.beam(1.6 + x * 1.35, 0.9, 4 + z * 1.35, 1.6 + x * 0.1, 0.9, 4 + z * 0.1, 0.05, 0.05, W); }
  for (const [x, z, a, c] of [[6.2, 3.4, 0.6, R], [8, 4.7, -0.5, B]]) k.sub(x, z, a, () => {
    for (let i = 0; i < 4; i++) k.box(0, 0.08 + i * 0.1, 0, i % 2 ? 0.24 : 0.18, 0.06, i % 2 ? 0.18 : 0.24, IRON, { bottom: true });
    k.beam(0, 0.6, -0.42, 0, 0.6, 0.42, 0.24, 0.3, c); k.beam(0, 0.68, 0.32, 0, 1.12, 0.56, 0.18, 0.24, c); k.beam(0, 1.1, 0.48, 0, 1.02, 0.84, 0.16, 0.18, c); k.box(0, 0.74, -0.05, 0.28, 0.06, 0.36, Y); k.beam(-0.24, 0.98, 0.42, 0.24, 0.98, 0.42, 0.04, 0.04, IRON); k.beam(0, 0.66, -0.42, 0, 0.42, -0.6, 0.08, 0.08, W);
  });
  yield;
}

// ---------- torre dell'acqua, sili, fabbrica ----------
function* torre(k: Kit): Generator<void, void> {
  k.at(WT.x, WT.z);
  const C = 0xd3cfc4;
  k.lathe(0, 0, 0, [[5.4, 0], [5.4, 0.6], [2, 0.601]], 16, GREY);
  for (let i = 0; i < 8; i++) k.sub(0, 0, (i * Math.PI) / 4, () => k.box(0, 0.6, 4.2, 0.7, 25, 0.7, C, { top: false }));
  yield;
  for (const y of [7, 13.5, 20]) k.lathe(0, y, 0, [[3.9, 0], [4.55, 0], [4.55, 0.5], [3.9, 0.5], [3.9, 0]], 16, C);
  k.cyl(0, 0.6, 0, 1.1, 25, 12, C);
  k.lathe(0, 24.6, 0, [[1.2, 0], [4.4, 0.2], [6.6, 2.4], [6.8, 2.6], [6.8, 7.4], [7, 7.5], [7, 7.9], [0.8, 10], [0.8, 11.2], [0, 11.8]], 24, 0xe2ded3);
  k.lathe(0, 28.4, 0, [[6.84, 0], [6.84, 1.2]], 24, 0x2f6aa8);
  k.cyl(0, 36.2, 0, 0.06, 3, 5, IRON);
  k.face(TILE.DOOR, 0, 0.6, 1.14, 0.9, 2);
  yield;
}

function* sili(k: Kit): Generator<void, void> {
  for (const [x, z] of SILOS) {
    k.at(x, z);
    k.lathe(0, 0, 0, [[3.1, 0], [3.1, 0.5], [2.95, 0.5], [2.95, 14.5], [1, 16], [1, 16.5], [0, 16.6]], 18, STEEL);
    for (const y of [4, 7.5, 11]) k.lathe(0, y, 0, [[3, 0], [3, 0.18]], 18, 0x9aa3a7);
    yield;
  }
  // nastri che li uniscono in alto
  for (const [i, j] of [[0, 2], [2, 3], [2, 1], [1, 4]]) {
    const a = SILOS[i], b = SILOS[j];
    k.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]));
    k.box(0, 16.5, 0, Math.hypot(b[0] - a[0], b[1] - a[1]), 0.8, 0.8, 0x8d979b, { bottom: true });
  }
  k.at(SILOS[0][0], SILOS[0][1]); k.box(0, 16.4, 0, 2.2, 3.2, 2.2, 0x7d878b);
  yield;
}

function* fabbrica(k: Kit): Generator<void, void> {
  go(k, PLANT);
  // tetto a denti di sega sul capannone grande (sotto c'è l'edificio della mappa, in mattoni)
  const H = 9.4, w = 68, step = 12.5;
  for (let i = 0; i < 9; i++) {
    k.sub(0, -8 - i * step, 0, () => {
      for (let j = 0; j < 8; j++) k.face(lit(tileUV(TILE.IND), (i * 3 + j) % 5 === 0 ? 1 : 0), -w / 2 + (j + 0.5) * (w / 8), H, 0, w / 8, 3);
      k.shed(w, step - 1, H, 3, 0x8b8f8e);
    });
    yield;
  }
  // ciminiera
  k.sub(24, -70, 0, () => {
    k.box(0, H, 0, 6, 4, 6, BRICK);
    k.lathe(0, H + 3, 0, [[2.3, 0], [1.5, 33], [1.75, 33.2], [1.75, 34], [1.3, 34], [1.2, 33]], 16, BRICK);
    for (const [y, c] of [[26, 0xe8e4da], [29, 0xb5382f]]) k.lathe(0, H + 3 + y, 0, [[2.33 - (0.8 * y) / 33, 0], [2.33 - (0.8 * (y + 3)) / 33, 3]], 16, c);
  });
  yield;
  // insegna sul tetto, davanti e dietro
  for (const r of [0, Math.PI]) k.sub(0, r ? -134.2 : -0.3, r, () => {
    k.face(sub(TILE.SIGNS, 0, 0.5, 1, 0.75), 0, H + 0.6, 0.06, 18, 4.5); k.box(0, H + 0.5, -0.1, 18.4, 4.7, 0.2, DARK);
    for (const x of [-7, 0, 7]) k.box(x, H, -0.6, 0.25, 4, 0.25, IRON);
  });
  yield;
  // condotte lungo i fianchi, con sostegni
  for (const s of [-1, 1]) k.sub(s * 35.8, -62, Math.PI / 2, () => {
    for (const y of [0, 1]) k.box(0, H + 0.6 + y, 0, 100, 0.55, 0.55, y ? 0xc9a43a : STEEL, { bottom: true });
    for (let i = -4; i <= 4; i++) k.box(i * 11, H, 0, 0.25, 2.2, 0.9, IRON);
  });
  yield;
}

// ---------- stazione ----------
function* stazione(k: Kit): Generator<void, void> {
  // edificio: facciata sul piazzale, binari dietro
  go(k, DEPOT);
  const W = 14.9, D = 9.6, H = 7.4, C = 0xe0b98a;
  k.box(0, 0, -D / 2, W, H, D, C, { top: false }); k.box(0, 0, -D / 2, W + 0.2, 0.8, D + 0.2, STONE); k.box(0, 3.75, -D / 2, W + 0.16, 0.22, D + 0.16, STONE, { bottom: true });
  k.hip(0, H, -D / 2, W, D, 2.3, 6, 0.8);
  for (const r of [0, Math.PI]) {
    k.sub(0, r ? -D : 0, r, () => {
      for (const x of [-5.4, -2.7, 0, 2.7, 5.4]) { k.face(x ? TILE.ARCH : TILE.PORTAL, x, x ? 0.9 : 0, 0.13, 1.7, x ? 2.5 : 3.3); k.face(lit(tileUV(TILE.TALL), x === 2.7 ? 1 : 0), x, 4.5, 0.05, 1.2, 1.9); }
      k.face(sub(TILE.SIGNS, 0, 0.25, 1, 0.5), 0, 6.45, 0.06, 3.2, 0.75);
    });
    yield;
  }
  for (const s of [-1, 1]) { k.windows((s * W) / 2, -D / 2, (s * Math.PI) / 2, 7, 3, [{ y: 1.2, w: 1.2, h: 2 }, { y: 4.5, w: 1.2, h: 1.9 }]); k.box(s * 4, 8.2, -3.4, 0.7, 1.8, 0.6, C); }
  // orologio a bandiera sul marciapiede
  k.sub(1.6 - W / 2, -D, Math.PI, () => { k.box(0, 4.35, 0.6, 0.1, 0.1, 1.2, IRON, { bottom: true }); k.box(0, 3.45, 1.1, 0.14, 1, 1, IRON, { bottom: true }); for (const r of [-1, 1]) k.face(lit(tileUV(TILE.CLOCK), 2), r * 0.08, 3.5, 1.1, 0.9, 0.9, (r * Math.PI) / 2); });
  yield;
  for (const [f, d] of [[P1, 3.2], [P2, 6.5]] as [Frame, number][]) {
    go(k, f); // il binario è davanti (+z)
    k.box(0, 0, d / 2, f.w, 0.07, d, 0xb9b5aa); k.box(0, 0.07, d - 0.25, f.w, 0.03, 0.5, STONE); k.box(0, 0.07, d - 0.7, f.w, 0.02, 0.14, 0xe3b92f);
    yield;
  }
  yield* track(k, [1285.9, 626.4, 1240.6, 675.4, 1235.7, 680.6, 1187.8, 732.5]); yield* track(k, [1289.5, 630.5, 1239.9, 684.1, 1190, 738.6]);
  // pensiline in ferro
  const G = 0x3f5a50;
  for (const [f, u, v, w, d] of SHELTERS) {
    go(k, f);
    k.sub(u, v, 0, () => {
      for (const x of posts(w)) { k.cyl(x, 0.07, 0, 0.1, 3.1, 8, G); k.box(x, 3, 0, 0.12, 0.14, d - 0.3, G, { bottom: true }); }
      k.box(0, 3.14, 0, w, 0.12, d, 0x8d4a3a, { bottom: true });
      for (const s of [-1, 1]) k.box(0, 3, (s * d) / 2, w, 0.3, 0.06, G, { bottom: true });
      for (const r of [0, Math.PI]) k.sub(0, 0, r, () => k.face(sub(TILE.SIGNS, 0, 0.25, 1, 0.5), 0, 2.3, 0.05, 2.6, 0.6));
    });
    yield;
  }
}
/** rotaie e traversine lungo una polilinea; `road` = [x, z, raggio] senza traversine (strada) */
function* track(k: Kit, p: number[], road?: number[]): Generator<void, void> {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], L = Math.hypot(ex, ez);
    k.at((p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2, Math.atan2(ex, ez));
    for (const s of [-1, 1]) k.box(s * 0.72, 0.03, 0, 0.09, 0.15, L, 0x8d8b88);
    if (k.fine) for (let u = -L / 2 + 0.4; u < L / 2; u += 0.9) {
      const w = k.p(0, 0, u);
      if (!road || Math.hypot(w[0] - road[0], w[2] - road[1]) > road[2]) k.box(0, 0.03, u, 2.5, 0.07, 0.26, 0x6f675c);
    }
    yield;
  }
}
const SHELTERS: [Frame, number, number, number, number][] = [[P1, 14, 1.5, 22, 2.6], [P2, -14, 4.5, 26, 3], [P2, 18, 4.5, 20, 3]];
const posts = (w: number) => { const m = Math.max(2, Math.round(w / 5)); return Array.from({ length: m }, (_, i) => (i / (m - 1) - 0.5) * (w - 1.5)); };

function* passaggio(k: Kit): Generator<void, void> {
  // sbarre alzate ai lati della strada, con croce di Sant'Andrea e luci
  yield* track(k, [CROSSING.x + 20, CROSSING.z - 15, CROSSING.x - 20, CROSSING.z + 15], [CROSSING.x, CROSSING.z, 5.5]);
  for (const b of BARRIERS) {
    k.at(b.x, b.z, b.a);
    k.box(0, 0, 0, 0.7, 1.15, 0.6, 0xd8d8d4); k.box(0, 0, 0.9, 0.12, 2.9, 0.12, GREY);
    for (let i = 0; i < 8; i++) k.box(0, 1.1 + i * 0.75, -0.4, 0.14, 0.75, 0.12, i % 2 ? 0xc22a30 : 0xf2f2ee);
    for (const q of [1, -1]) {
      for (let i = -2; i <= 2; i++) k.box(i * 0.2, 2.55 + q * i * 0.16, 0.98, 0.24, 0.18, 0.04, Math.abs(i) === 2 ? 0xc22a30 : 0xf2f2ee, { bottom: true });
      k.box(q * 0.2, 1.75, 0.98, 0.26, 0.26, 0.1, q > 0 ? 0xa3231f : 0x3a0f0e, { bottom: true });
    }
    yield;
  }
}

// ---------- cimitero ----------
function* cimitero(k: Kit): Generator<void, void> {
  for (const [a, b, c, d] of CEMETERY) {
    const L = Math.hypot(c - a, d - b);
    k.at((a + c) / 2, (b + d) / 2, Math.atan2(-(d - b), c - a));
    k.box(0, 0, 0, L, 2.5, 0.4, 0xe3d3b2, { top: false }); k.box(0, 2.5, 0, L + 0.1, 0.16, 0.62, STONE, { bottom: true });
    yield;
  }
  // ingresso: due pilastri, arco con la scritta, cancello aperto verso l'interno
  k.at(GATE.x, GATE.z, Math.PI / 2);
  for (const s of [-1, 1]) {
    k.box(s * 2.6, 0, 0, 1.1, 4.2, 1.1, STONE); k.box(s * 2.6, 4.2, 0, 1.5, 0.3, 1.5, STONE, { bottom: true });
    if (k.fine) for (let i = 0; i < 8; i++) k.box(s * 2, 0.1, -0.7 - i * 0.2, 0.04, 2.5, 0.04, IRON);
    for (const y of [0.3, 2.3]) k.box(s * 2, y, -1.4, 0.05, 0.08, 1.6, IRON, { bottom: true });
  }
  k.box(0, 4.5, 0, 6.6, 1, 0.9, STONE, { bottom: true }); for (const r of [0, Math.PI]) k.sub(0, 0, r, () => k.face(sub(TILE.SIGNS, 0, 0.75, 1, 1), 0, 4.65, 0.47, 4.2, 0.7));
  k.pediment(0, 5.5, 0, 6.4, 1.3, 0.9, STONE); k.box(0, 6.8, 0, 0.14, 1.1, 0.14, STONE); k.box(0, 7.35, 0, 0.65, 0.14, 0.14, STONE);
  yield;
  // cappella
  go(k, CHAPEL);
  k.box(0, 0, -3.6, 6.1, 5.4, 7.2, WHITE, { top: false }); k.gable(0, 5.4, -3.6, 6.1, 7.2, 1.9, WHITE, 0.35); k.box(0, 0, -3.6, 6.3, 0.5, 7.4, STONE);
  k.face(TILE.PORTAL, 0, 0.1, 0.13, 1.8, 3); k.face(lit(tileUV(TILE.ROSE), 2), 0, 3.9, 0.05, 1.3, 1.3);
  for (const s of [-1, 1]) { k.box(s * 2.75, 0.5, 0.05, 0.5, 4.9, 0.2, STONE); k.face(TILE.ARCH, s * 3.09, 2, -3.6, 1.1, 2.1, (s * Math.PI) / 2); }
  k.box(0, 7.2, -0.2, 0.16, 1.5, 0.16, STONE); k.box(0, 8, -0.2, 0.8, 0.16, 0.16, STONE, { bottom: true });
  yield;
  // viali e tombe
  k.at(0, 0);
  k.box(916, 0, -404.8, 37, 0.05, 3.4, 0xd5ccb8); k.box(899.5, 0, -398.6, 2.4, 0.045, 44, 0xd5ccb8);
  for (let i = 0; i < GRAVES.length; i++) {
    const [x, z] = GRAVES[i], c = [0xe6e2d8, 0xc9c5bb, 0x9b9892, 0x55555a, 0xf2efe8][(i * 7) % 5], h = 0.8 + (i % 3) * 0.15;
    if (k.fine) k.box(x, 0, z, 1, 0.28, 2, c);
    k.box(x, 0, z - 0.85, 0.85, h + 0.28, 0.16, c);
    if (k.fine) {
      if (i % 2) { k.box(x, 0.28 + h, z - 0.85, 0.07, 0.55, 0.07, STONE); k.box(x, 0.6 + h, z - 0.85, 0.32, 0.07, 0.07, STONE, { bottom: true }); }
      k.box(x + 0.28, 0.28, z - 0.5, 0.2, 0.22, 0.2, [0xc23b4e, 0xd9a52b, 0x8e4fa0, 0xe8e8e8][i % 4]);
    }
    if (i % 12 === 11) yield;
  }
}

export const MARKS: Landmark[] = [
  { key: '0_0', build: municipio }, { key: '0_0', build: piazza }, { key: '7_-2', build: chiesa }, { key: '4_-1', build: leoni }, { key: '5_-1', build: parco },
  { key: '5_1', build: torre }, { key: '5_0', build: sili }, { key: '5_2', build: fabbrica }, { key: '12_7', build: stazione }, { key: '14_5', build: passaggio }, { key: '9_-4', build: cimitero },
];

/** edificio tondo in zona industriale: una cisterna */
function isTank(b: BuildingData) {
  const q = box(b.p);
  return b.p.length >= 24 && b.k !== 'ind' && q[2] - q[0] < 24 && Math.abs(q[2] - q[0] - q[3] + q[1]) < 1.5 && q[0] > 360 && q[2] < 740 && q[1] > -50 && q[3] < 620;
}
function* cisterne(k: Kit, list: BuildingData[]): Generator<void, void> {
  for (const b of list) {
    const q = box(b.p), r = (q[2] - q[0]) / 2, h = r > 4 ? 9 : 7;
    k.at((q[0] + q[2]) / 2, (q[1] + q[3]) / 2);
    k.lathe(0, 0, 0, [[r, 0], [r, h], [r + 0.12, h + 0.05], [r + 0.12, h + 0.25], [0.4, h + r * 0.28], [0.4, h + r * 0.28 + 0.4], [0, h + r * 0.28 + 0.45]], 18, b.c % 2 ? STEEL : 0xe4e2da);
    if (k.fine) { for (const s of [-1, 1]) k.box(s * 0.25, 0, r + 0.12, 0.05, h + 0.9, 0.05, IRON); for (let y = 0.4; y < h; y += 0.5) k.box(0, y, r + 0.12, 0.5, 0.04, 0.04, IRON); }
    yield;
  }
}

const done = new WeakSet<BuildingData[]>();
/** luoghi disegnati dal blocco; segna (una volta) gli edifici generici che sostituiscono e aggiunge i muri di cinta */
export function landmarksOf(key: string, data: { buildings: BuildingData[]; roads: LineData[] }): Landmark[] {
  const list = data.buildings;
  if (!done.has(list)) {
    done.add(list);
    if (key === '5_-1') for (const a of AVENUES) data.roads.push({ t: 'footway', w: a.w, p: a.p, g: [0, 0] });
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i], t = TAGS.find((q) => Math.abs(q[0] - b.p[0]) < 0.15 && Math.abs(q[1] - b.p[1]) < 0.15)?.[2];
      if (!t) { if (isTank(b)) b.st = 'no'; continue; }
      if (t === 'via') { list.splice(i, 1); continue; }
      b.st = t;
      if (t === 'loculi') { b.l = 1; b.h = 3.9; b.k = 'res'; }
    }
    if (key === '9_-4') for (const w of CEMETERY) list.push({ st: 'no', p: thick(w, 0.2), h: 2.5, l: 1, k: 'small', r: 'flat', c: 0 });
  }
  const tanks = list.filter((b) => b.st === 'no' && isTank(b) && !SILOS.some(([x, z]) => Math.hypot(b.p[0] - x, b.p[1] - z) < 5) && Math.hypot(b.p[0] - WT.x, b.p[1] - WT.z) > 8);
  return [...MARKS.filter((m) => m.key === key), ...(tanks.length ? [{ key, build: (k: Kit) => cisterne(k, tanks) }] : []), ...villaMarks(key, list)];
}

export function* buildLandmarks(marks: Landmark[], walls: GeoBuilder, roofs: GeoBuilder, fac: GeoBuilder, fine: boolean): Generator<void, void> {
  for (const m of marks) yield* m.build(new Kit(walls, roofs, fac, fine));
}

// ---------- decorazioni e ingombri piccoli ----------
/** qui dentro niente decorazioni a caso */
const CLEAR: number[][] = [
  [868, -350, 937, -350, 940, -438, 868, -440],
  [...rail(1352, -380), ...rail(1385, -380), ...rail(1385, -280), ...rail(1352, -280)],
  solid(LEONI, 0, 7, 12, 14), [464, -149.9, 549.9, -149.9, 549.9, -103.5, 521, -100.5, 476.5, -95.5, 476.5, -112], [684, -148, 717, -148, 717, -140, 684, -140],
  round(CROSSING.x, CROSSING.z, 11),
];
const SOLIDS: number[][] = [
  round(PIAZZA.x, PIAZZA.z, 3.75), [MONUMENT.x - 1, MONUMENT.z - 2.6, MONUMENT.x + 0.9, MONUMENT.z - 2.6, MONUMENT.x + 0.9, MONUMENT.z + 2.6, MONUMENT.x - 1, MONUMENT.z + 2.6],
  ...[0, 1, 2].map((i) => solid(MUN, -9 - i * 2.4, 3, 0.2, 0.2)),
  ...[-6.4, -3.4, 3.4, 6.4].map((x) => solid(CHURCH, x, 1.3, 1.5, 1.2)),
  ...[-1, 1].map((s) => solid(LEONI, s * 3.6, 5.5, 1.5, 2.4)),
  round(FOUNT.x, FOUNT.z, 4.95), round(POND.x, POND.z, POND.r + 0.2), ...BEDS.map(([x, z, a, w]) => solid({ ...PLAY, p: (u, v) => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)] }, 0, 0, w, 1.3)),
  ...TABLES.map(([x, z]) => round(x, z, 1)), ...[-1, 1].flatMap((s) => [508.6 + s * 2.7 - 0.4, 508.6 + s * 5.6 - 2.5].map((x, i) => [x, -101.4, x + (i ? 5 : 0.8), -101.4, x + (i ? 5 : 0.8), -100.6, x, -100.6])),
  // parapetto del gazebo (sette lati) e recinto dei giochi (a tratti corti)
  ...Array.from({ length: 7 }, (_, i) => { const o = Math.atan2(525.2 - GAZEBO.x, -114 - GAZEBO.z), q = (j: number, r: number) => [GAZEBO.x + Math.sin(o + ((j + 0.5) * Math.PI) / 4) * r, GAZEBO.z + Math.cos(o + ((j + 0.5) * Math.PI) / 4) * r]; return [...q(i, 3.1), ...q(i + 1, 3.1), ...q(i + 1, 3.35), ...q(i, 3.35)]; }),
  ...[-7.5, -2.5, 2.5, 7.5].map((x) => solid(PLAY, x, 7, 5, 0.12)), ...[-7.9, -3.75, 3.75, 7.9].map((x) => solid(PLAY, x, -7, 4.2, 0.12)), ...[-10, 10].flatMap((x) => [-4.67, 0, 4.67].map((z) => solid(PLAY, x, z, 0.12, 4.67))),
  solid(PLAY, -8.2, -3, 0.2, 1.9), solid(PLAY, -3.8, -3, 0.2, 1.9), solid(PLAY, 2, -3, 1.8, 1.8), solid(PLAY, 2, -0.9, 0.8, 3), solid(PLAY, 0.6, -3, 1, 0.8), solid(PLAY, 4, -3, 2.4, 1.2), solid(PLAY, 6.4, -3, 2.8, 1.8),
  solid(PLAY, -5.2, 3.6, 3.6, 0.4), round(...PLAY.p(1.6, 4), 1.5), round(...PLAY.p(6.2, 3.4), 0.5), round(...PLAY.p(8, 4.7), 0.5),
  ...SHELTERS.flatMap(([f, u, v, w]) => posts(w).map((x) => solid(f, u + x, v, 0.25, 0.25))),
  ...BARRIERS.map((b) => round(b.x, b.z, 0.5)),
  ...[-1, 1].map((s) => [GATE.x - 0.55, GATE.z + s * 2.6 - 0.55, GATE.x + 0.55, GATE.z + s * 2.6 - 0.55, GATE.x + 0.55, GATE.z + s * 2.6 + 0.55, GATE.x - 0.55, GATE.z + s * 2.6 + 0.55]),
  ...GRAVES.map(([x, z]) => [x - 0.5, z - 1, x + 0.5, z - 1, x + 0.5, z + 1, x - 0.5, z + 1]),
];
/** x, z, variante (0 platano, 1 cipressino, 2 pino) */
const TREES: [number, number, number][] = [
  ...[-389, -399, -410, -424].map((z) => [877.2, z, 1] as [number, number, number]),
  ...[904, 912, 920, 928].flatMap((x) => [[x, -401.4, 1], [x, -408.4, 1]] as [number, number, number][]),
  ...[-6.5, 6.5].map((u) => [...LEONI.p(u, 8), 1] as [number, number, number]),
  // parco: viali alberati, pini attorno ai tavoli, boschetti ai bordi
  ...[...along(AVENUES[1].p, 8, 5.2, 2), ...along(AVENUES[1].p, 8, -5.2, 2), ...along(AVENUES[2].p, 7.5, 5.2, 5), ...along(AVENUES[2].p, 7.5, -5.2, 5)].filter(([x, z]) => z < -101 && pathGap(x, z) > 2 && !taken(x, z, 0.8)).map(([x, z]) => [x, z, 0] as [number, number, number]),
  ...([[518, -131, 2], [526, -134, 2], [533, -136, 2], [526, -142.5, 2], [515, -138, 2], [533, -142, 2], [545, -128, 0], [546, -138, 0], [544, -146, 1], [532, -149, 1], [516, -149, 0], [500, -139, 0], [500, -132.5, 1], [492, -141.5, 0], [474, -137, 0], [476, -131, 1], [470, -128.5, 0], [468, -145, 0], [484, -148.5, 1], [537, -121, 0], [543, -112, 0], [538, -105, 2], [519, -104.5, 0], [546, -106, 0], [498.5, -101.5, 0], [489, -100.5, 0], [480.5, -100, 0], [521, -108, 1], [500.8, -110, 1]] as [number, number, number][]),
];
/** cespugli del parco: siepi lungo i muretti, attorno a laghetto e gazebo */
const BUSHES: [number, number, number][] = [
  ...[-1, 1].flatMap((s) => Array.from({ length: 5 }, (_, i) => [508.6 + s * (3.9 + i * 1.1), -102, 0.6] as [number, number, number])),
  ...Array.from({ length: 16 }, (_, i) => [GAZEBO.x + Math.sin(i * 0.3927) * 4.6, GAZEBO.z + Math.cos(i * 0.3927) * 4.6, 0.55] as [number, number, number]).filter(([x, z]) => pathGap(x, z) > 0.6),
  ...[1.4, 1.9, 4.2, 4.7, 5.1].map((a) => [POND.x + Math.sin(a) * 6.3, POND.z + Math.cos(a) * 6.3, 0.8] as [number, number, number]),
  ...along(AVENUES[4].p, 5, 2, 4).map(([x, z], i) => [x, z, 0.6 + (i % 3) * 0.1] as [number, number, number]), ...along(AVENUES[3].p, 5, -2, 16).map(([x, z], i) => [x, z, 0.6 + (i % 3) * 0.1] as [number, number, number]),
].filter(([x, z]) => pathGap(x, z) > 0.4) as [number, number, number][];
/** x, z, direzione verso cui si guarda */
const BENCHES: [number, number, number][] = [
  ...[0.6, 2.2, 4.1, 5.7].map((a) => [PIAZZA.x + Math.sin(a) * 6.2, PIAZZA.z + Math.cos(a) * 6.2, a + Math.PI] as [number, number, number]),
  ...[0.52, 2.62, 3.67, 5.76].map((a) => [FOUNT.x + Math.sin(a) * 9.7, FOUNT.z + Math.cos(a) * 9.7, a + Math.PI] as [number, number, number]).filter(([x, z]) => !AVENUES.slice(1).some((v) => Math.hypot(v.p[2] - x, v.p[3] - z) < 2)),
  ...[...along(AVENUES[1].p, 13, 2.5, 14.5), ...along(AVENUES[1].p, 13, -2.5, 14.5), ...along(AVENUES[2].p, 11, 2.5, 12.5), ...along(AVENUES[3].p, 17, -1.8, 9), ...along(AVENUES[4].p, 17, 1.8, 9)].filter(([x, z]) => z < -101 && pathGap(x, z) > 0.4 && !taken(x, z, 0.2)),
  [...PLAY.p(-9.2, 0.5), PLAY.a + Math.PI / 2], [...PLAY.p(9.2, 0.5), PLAY.a - Math.PI / 2], [908, -402.4, Math.PI], [924, -402.4, Math.PI],
  ...[-30, -18, 32].map((u) => [...P1.p(u, 0.6), P1.a] as [number, number, number]), ...[-14, 18].map((u) => [...P2.p(u, 1), P2.a] as [number, number, number]),
];
const LAMPS: [number, number, number][] = [
  [-1.5, 22, 0], [31, 19, 2], [33.5, 36, 3], [4.5, 41, 1], [...LEONI.p(-8, 3), 0], [...LEONI.p(8, 3), 0], ...[...along(AVENUES[1].p, 19, 2.2, 5.5), ...along(AVENUES[2].p, 11, -2.2, 12.5), ...along(AVENUES[3].p, 24, 1.6, 8), ...along(AVENUES[4].p, 24, -1.6, 10), ...along(AVENUES[5].p, 20, 1.6, 6)].filter(([x, z]) => z < -101 && pathGap(x, z) > 0.2).map(([x, z, a]) => [x, z, a - Math.PI / 2] as [number, number, number]), [...PLAY.p(-9.4, 6.4), 0.7], [...PLAY.p(9.4, 6.4), 2.4],
  [692, -141, 1.5], [711, -141, 1.5], ...[-38, -24, 0, 40].map((u) => [...P1.p(u, 0.7), P1.a] as [number, number, number]), ...[-40, 3, 40].map((u) => [...P2.p(u, 0.7), P2.a] as [number, number, number]),
  [...DEPOT.p(-9, 4), 0], [932, -401.6, 0], [902, -408.2, 0],
];

const box = (q: number[]) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < q.length; i += 2) { a = Math.min(a, q[i]); c = Math.max(c, q[i]); b = Math.min(b, q[i + 1]); d = Math.max(d, q[i + 1]); } return [a, b, c, d]; };
const sq = (x: number, z: number, h: number) => [x - h, z - h, x + h, z - h, x + h, z + h, x - h, z + h];
/** toglie le decorazioni a caso dai luoghi speciali del blocco e mette quelle pensate per loro */
export function dressLandmarks(P: Props, x0: number, z0: number, S: number, buildings: BuildingData[], gardens: number[][] = []) {
  const inside = (x: number, z: number) => x >= x0 && z >= z0 && x < x0 + S && z < z0 + S;
  const clear = [...CLEAR, ...gardens].filter((q) => { const b = box(q); return b[0] < x0 + S && b[2] > x0 && b[1] < z0 + S && b[3] > z0; });
  if (clear.length) {
    const hit = (x: number, z: number) => clear.some((q) => pointInPoly(x, z, q));
    const drop = (a: number[], n: number, also?: number[][]) => { for (let i = a.length - n; i >= 0; i -= n) if (hit(a[i], a[i + 1])) { a.splice(i, n); also?.splice(i / n, 1); } };
    P.solids = P.solids.filter((q) => { const b = box(q); return !hit((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); });
    drop(P.trees, 5); drop(P.bushes, 4); drop(P.lamps, 3); drop(P.benches, 3); drop(P.bins, 3); drop(P.cars, 5, P.carSolids);
  }
  for (const q of SOLIDS) if (inside(q[0], q[1])) P.solids.push(q);
  for (const [x, z, v] of TREES) if (inside(x, z)) { P.trees.push(x, z, Math.abs(x * 7 + z) % 6, 0.85, v); P.solids.push(sq(x, z, 0.28)); }
  for (const [x, z, r] of BENCHES) if (inside(x, z)) { P.benches.push(x, z, r); P.solids.push(sq(x, z, 0.6)); }
  for (const [x, z, s] of BUSHES) if (inside(x, z)) P.bushes.push(x, z, Math.abs(x * 3 + z) % 6, s);
  for (const [x, z, r] of LAMPS) if (inside(x, z)) { P.lamps.push(x, z, r); P.solids.push(sq(x, z, 0.12)); }
  dressVillas(P, buildings);
}
