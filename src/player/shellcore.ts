// Calcolo dei gusci dei vestiti: gli stessi vertici del corpo spinti in fuori, lisciati, con i dettagli in rilievo.
// Solo numeri e three.js, niente pagina: gira anche nel worker (shell.worker.ts), così i passanti si vestono
// senza fermare il gioco (sull'iPhone un guscio costava 170-575 ms sulla linea del gioco).
import * as THREE from 'three';
import { Detail, hemLines, type Ctx, type Hit } from './garments';
import { DETAILS, SKIRTED, skirt } from './clothes';

export type Fabric = 'jersey' | 'fleece' | 'nylon' | 'denim' | 'twill' | 'mesh' | 'leather' | 'knit' | 'corduroy' | 'silk';

// ---------- capi: zone coperte ----------
export type Part = 'torso' | 'neck' | 'head' | 'arm' | 'leg';
export interface V { y: number; x: number; part: Part; s: number } // s: lungo l'arto (braccio: spalla 0, gomito 1, polso 2; gamba: anca 0, ginocchio 1, caviglia 2)
export interface Spec {
  slot: 'top' | 'legs' | 'shoes' | 'back'; offset: number; fabric: Fabric; rough: number;
  /** margine dentro al capo, in metri: > 0 coperto, < 0 scoperto */
  inside(v: V, r: Ref): number;
  band?: number; // altezza della costina sugli orli (felpa, tuta)
  stripe?: boolean;
  /** maglia infilata nei pantaloni (la camicia): non passa sopra la vita */
  tucked?: boolean;
  /** spinta in più in certe zone (pantaloni a zampa, maniche strette) */
  extra?(v: V, r: Ref): number;
  /** niente stoffa sul corpo: solo i dettagli appoggiati (ciabatte, zaini, mantelli) */
  bare?: boolean;
  /** passate di ammorbidimento: la stoffa non ricalca i muscoli */
  smooth: number;
}
export interface Ref { hem: number; waist: number; neck: number; arm: number; leg: number; ground: number }
const ARM_UNIT = 0.26, LEG_UNIT = 0.43;
// busto tra orlo e collo; sulle gambe solo la parte alta delle anche, mai tra le cosce
const torsoBand = (v: V, r: Ref, hem: number, neckUp: number) => Math.min(v.y - hem, r.neck + neckUp - v.y, v.part === 'leg' ? -1 : 1);
/** maglia o giacca: maniche fino ad armS (polso 2; di più: anche le mani), orlo a hem dal bacino, collo che sale di neckUp (neck: copre anche il collo) */
const top = (offset: number, smooth: number, fabric: Fabric, rough: number, armS: number, hem: number, neckUp: number, neck = false): Spec => ({ slot: 'top', smooth, offset, fabric, rough, inside: (v, r) => {
  if (v.part === 'head' || (v.part === 'neck' && !neck && neckUp < 0)) return -1;
  return v.part === 'arm' ? (armS - v.s) * ARM_UNIT : torsoBand(v, r, r.hem + hem, neckUp);
} });
/** pantaloni fino a s lungo la gamba (ginocchio 1, caviglia 2) */
const legs = (offset: number, smooth: number, fabric: Fabric, rough: number, s: number): Spec => ({ slot: 'legs', smooth, offset, fabric, rough, inside: (v, r) => {
  if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
  const t = r.waist - v.y; return v.part === 'leg' ? Math.min(t, (s - v.s) * LEG_UNIT) : t;
} });
const shoe = (offset: number, fabric: Fabric, rough: number, s: number): Spec => ({ slot: 'shoes', smooth: 12, offset, fabric, rough, inside: (v) => (v.part === 'leg' ? (v.s - s) * LEG_UNIT : -1) });
export const SPECS: Record<string, Spec> = {
  tshirt: { slot: 'top', smooth: 4, offset: 0.019, fabric: 'jersey', rough: 0.9, inside: (v, r) => {
    if (v.part === 'head' || v.part === 'neck') return -1;
    if (v.part === 'arm') return (0.42 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem + 0.02, -0.012);
  } },
  tank: { slot: 'top', smooth: 4, offset: 0.019, fabric: 'jersey', rough: 0.9, inside: (v, r) => {
    if (v.part === 'head' || v.part === 'neck') return -1;
    const strap = 0.15 - Math.abs(v.x);
    if (v.part === 'arm') return Math.min((-0.45 - v.s) * ARM_UNIT, strap);
    return Math.min(torsoBand(v, r, r.hem + 0.02, -0.05), v.y > r.neck - 0.17 ? strap : 1);
  } },
  polo: { slot: 'top', smooth: 4, offset: 0.019, fabric: 'jersey', rough: 0.85, inside: (v, r) => {
    if (v.part === 'head' || v.part === 'neck') return -1;
    if (v.part === 'arm') return (0.4 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem + 0.02, -0.008);
  } },
  shirt: { slot: 'top', smooth: 6, offset: 0.013, fabric: 'twill', rough: 0.8, tucked: true, inside: (v, r) => {
    if (v.part === 'head') return -1;
    if (v.part === 'arm') return (1.9 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.waist - 0.006, -0.004);
  } },
  tracktop: { slot: 'top', smooth: 7, offset: 0.022, fabric: 'nylon', rough: 0.6, inside: (v, r) => {
    if (v.part === 'head') return -1;
    if (v.part === 'arm') return (1.92 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem, 0.045);
  } },
  leather: { slot: 'top', smooth: 9, offset: 0.03, fabric: 'leather', rough: 0.38, inside: (v, r) => {
    if (v.part === 'head') return -1;
    if (v.part === 'arm') return (1.9 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem + 0.02, 0.035);
  } },
  hoodie: { slot: 'top', smooth: 8, offset: 0.024, fabric: 'fleece', rough: 0.95, band: 0.05, inside: (v, r) => {
    if (v.part === 'head') return -1;
    if (v.part === 'arm') return (1.94 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem - 0.005, 0.035);
  } },
  jacket: { slot: 'top', smooth: 9, offset: 0.032, fabric: 'nylon', rough: 0.55, band: 0.035, inside: (v, r) => {
    if (v.part === 'head') return -1;
    if (v.part === 'arm') return (1.9 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem + 0.01, 0.05);
  } },
  jeans: { slot: 'legs', smooth: 7, offset: 0.015, fabric: 'denim', rough: 0.95, inside: (v, r) => {
    if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
    const top = r.waist - v.y;
    return v.part === 'leg' ? Math.min(top, (1.93 - v.s) * LEG_UNIT) : top;
  } },
  track: { slot: 'legs', smooth: 8, offset: 0.018, fabric: 'fleece', rough: 0.9, band: 0.05, stripe: true, inside: (v, r) => {
    if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
    const top = r.waist + 0.01 - v.y;
    return v.part === 'leg' ? Math.min(top, (1.95 - v.s) * LEG_UNIT) : top;
  } },
  cargo: { slot: 'legs', smooth: 8, offset: 0.019, fabric: 'twill', rough: 0.92, inside: (v, r) => {
    if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
    const top = r.waist - v.y;
    return v.part === 'leg' ? Math.min(top, (1.9 - v.s) * LEG_UNIT) : top;
  } },
  chino: { slot: 'legs', smooth: 7, offset: 0.014, fabric: 'twill', rough: 0.9, inside: (v, r) => {
    if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
    const top = r.waist - v.y;
    return v.part === 'leg' ? Math.min(top, (1.9 - v.s) * LEG_UNIT) : top;
  } },
  shorts: { slot: 'legs', smooth: 7, offset: 0.016, fabric: 'twill', rough: 0.9, inside: (v, r) => {
    if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
    const top = r.waist - v.y;
    return v.part === 'leg' ? Math.min(top, (0.78 - v.s) * LEG_UNIT) : top;
  } },
  // ---------- forme nuove (le fantasie e i colori sono in catalog.ts) ----------
  longtee: top(0.019, 4, 'jersey', 0.9, 1.9, 0.02, -0.012),
  jersey: top(0.024, 6, 'mesh', 0.75, 0.5, 0.0, -0.012),
  bball: { slot: 'top', smooth: 5, offset: 0.025, fabric: 'mesh', rough: 0.75, inside: (v, r) => {
    if (v.part === 'head' || v.part === 'neck') return -1;
    const strap = 0.165 - Math.abs(v.x);
    return v.part === 'arm' ? Math.min((-0.4 - v.s) * ARM_UNIT, strap) : Math.min(torsoBand(v, r, r.hem - 0.01, -0.045), v.y > r.neck - 0.19 ? strap : 1);
  } },
  sweater: { ...top(0.027, 8, 'knit', 0.95, 1.92, 0.0, -0.004), band: 0.045 },
  turtle: { ...top(0.02, 7, 'knit', 0.95, 1.92, 0.005, 0.062, true), band: 0.035 },
  cardigan: { ...top(0.028, 8, 'knit', 0.95, 1.92, 0.0, -0.004), band: 0.04 },
  blazer: top(0.027, 11, 'twill', 0.8, 1.84, 0.0, -0.002),
  tux: top(0.027, 11, 'silk', 0.5, 1.84, 0.0, -0.002),
  vest: { ...top(0.021, 8, 'twill', 0.8, 1.88, 0.045, -0.004), extra: (v) => (v.part === 'arm' ? -0.006 : 0) },
  braces: { ...top(0.014, 6, 'twill', 0.8, 1.9, 0, -0.004), tucked: true, inside: (v, r) => v.part === 'head' ? -1 : v.part === 'arm' ? (1.9 - v.s) * ARM_UNIT : torsoBand(v, r, r.waist - 0.006, -0.004) },
  bowling: top(0.024, 9, 'silk', 0.7, 0.52, 0.0, -0.004),
  flannel: top(0.024, 9, 'fleece', 0.92, 1.88, 0.0, -0.004),
  denimj: top(0.029, 9, 'denim', 0.92, 1.88, 0.035, 0.02),
  puffer: { ...top(0.05, 12, 'nylon', 0.45, 1.9, 0.0, 0.05, true), band: 0.02 },
  puffvest: { ...top(0.046, 12, 'nylon', 0.45, -0.15, 0.0, 0.05, true) },
  racer: top(0.026, 9, 'leather', 0.35, 1.9, 0.02, 0.035, true),
  windbreaker: { ...top(0.03, 9, 'nylon', 0.4, 1.92, 0.0, 0.04, true), band: 0.02 },
  parka: top(0.038, 11, 'twill', 0.85, 1.9, 0.0, 0.035, true),
  raincoat: top(0.036, 11, 'silk', 0.25, 1.9, 0.0, 0.035, true),
  coat: top(0.033, 12, 'fleece', 0.95, 1.88, 0.0, 0.0),
  trench: top(0.031, 11, 'twill', 0.75, 1.88, 0.0, 0.0),
  robe: top(0.032, 11, 'fleece', 0.95, 1.7, 0.0, 0.0),
  bodysuit: { ...top(0.009, 2, 'nylon', 0.55, 9, -0.02, 0.06, true), extra: (v) => (v.part === 'arm' && v.s > 1.9 ? -0.0045 : 0) },
  jumpsuit: top(0.026, 9, 'twill', 0.85, 1.92, -0.01, 0.0),
  jumphood: top(0.026, 9, 'twill', 0.85, 1.92, -0.01, 0.03, true),
  gown: { ...top(0.036, 12, 'leather', 0.55, 9, 0.0, 0.05, true), extra: (v) => (v.part === 'arm' && v.s > 1.9 ? -0.03 : 0) },
  santa: top(0.042, 12, 'fleece', 0.95, 1.86, 0.0, 0.02),
  space: { ...top(0.05, 12, 'nylon', 0.5, 9, -0.01, 0.05, true), extra: (v) => (v.part === 'arm' && v.s > 1.9 ? -0.038 : 0) },
  diver: { ...top(0.046, 12, 'twill', 0.9, 9, -0.01, 0.03, true), extra: (v) => (v.part === 'arm' && v.s > 1.9 ? -0.034 : 0) },
  gloves: { slot: 'top', smooth: 1, offset: 0.0035, fabric: 'jersey', rough: 0.85, tucked: true, inside: (v) => (v.part === 'arm' ? (v.s - 1.84) * ARM_UNIT : -1) }, glove1: { slot: 'top', smooth: 1, offset: 0.0035, fabric: 'jersey', rough: 0.85, tucked: true, inside: (v) => (v.part === 'arm' && v.x < 0 ? (v.s - 1.84) * ARM_UNIT : -1) },
  skinsuit: { ...top(0.009, 2, 'nylon', 0.55, 9, -0.02, 0.06, true), extra: (v) => (v.part === 'arm' && v.s > 1.9 ? -0.0045 : 0) },
  boxer: { ...top(0.004, 2, 'leather', 0.3, 9, 0.0, 0.0), bare: true, tucked: true }, bib: { ...top(0.02, 7, 'jersey', 0.9, 1.9, 0, -0.004), tucked: true, inside: (v, r) => v.part === 'head' ? -1 : v.part === 'arm' ? (1.9 - v.s) * ARM_UNIT : torsoBand(v, r, r.waist - 0.006, -0.004) },
  dark: { ...top(0.02, 8, 'leather', 0.45, 9, -0.02, 0.06, true), extra: (v) => (v.part === 'arm' && v.s > 1.9 ? -0.014 : 0) }, armor: { ...top(0.022, 9, 'silk', 0.22, 9, -0.01, 0.055, true), extra: (v) => (v.part === 'arm' && v.s > 1.9 ? -0.016 : 0) }, armorp: { ...legs(0.02, 9, 'silk', 0.22, 2.0) },
  clownsuit: { ...top(0.036, 11, 'silk', 0.5, 9, -0.01, 0.0), extra: (v) => (v.part === 'arm' && v.s > 1.9 ? -0.03 : 0) }, hoodgown: { ...top(0.036, 12, 'fleece', 0.95, 1.95, 0.0, 0.05, true) }, ghostsuit: top(0.027, 9, 'twill', 0.85, 1.92, -0.01, 0.0), trainer: top(0.026, 8, 'twill', 0.85, 0.55, 0.0, 0.0),
  slim: legs(0.009, 5, 'denim', 0.95, 1.95), skinnyl: legs(0.009, 5, 'leather', 0.35, 1.95), leggings: legs(0.006, 3, 'nylon', 0.6, 2.1),
  flare: { ...legs(0.012, 7, 'denim', 0.95, 1.97), extra: (v) => (v.part === 'leg' ? 0.055 * THREE.MathUtils.smoothstep(v.s, 1.05, 1.95) : 0) },
  baggy: { ...legs(0.018, 10, 'denim', 0.95, 1.93), extra: (v) => (v.part === 'leg' ? 0.02 * THREE.MathUtils.smoothstep(v.s, 0.1, 0.8) : 0) },
  jogger: { ...legs(0.019, 9, 'fleece', 0.9, 1.9), band: 0.05 }, suitp: legs(0.016, 9, 'twill', 0.82, 1.94), cordp: legs(0.017, 8, 'corduroy', 0.95, 1.92), workp: legs(0.022, 9, 'twill', 0.92, 1.92), jumpp: legs(0.023, 9, 'twill', 0.85, 1.92),
  gymshorts: legs(0.024, 8, 'mesh', 0.7, 0.68), swim: legs(0.02, 8, 'nylon', 0.5, 0.45), jshorts: legs(0.017, 7, 'denim', 0.95, 0.82), pajamap: legs(0.021, 9, 'silk', 0.75, 1.92),
  kilt: { ...legs(0.012, 7, 'twill', 0.9, 0.12) }, spacep: legs(0.045, 12, 'nylon', 0.5, 1.95), diverp: legs(0.04, 12, 'twill', 0.9, 1.95),
  runner: shoe(0.022, 'mesh', 0.7, 1.88), loafer: shoe(0.012, 'leather', 0.3, 1.94), espadrille: shoe(0.012, 'twill', 0.9, 1.94), rubber: shoe(0.027, 'silk', 0.25, 1.28), combat: shoe(0.025, 'leather', 0.5, 1.42), cowboy: shoe(0.026, 'leather', 0.45, 1.32), moon: shoe(0.045, 'nylon', 0.5, 1.45),
  slipper: { ...shoe(0.004, 'fleece', 0.9, 1.7), bare: true }, flipflop: { ...shoe(0.003, 'jersey', 0.9, 1.7), bare: true }, sandal: { ...shoe(0.004, 'leather', 0.6, 1.7), bare: true },
  protonpack: { slot: 'back', smooth: 6, offset: 0.05, fabric: 'nylon', rough: 0.6, bare: true, inside: (v) => (v.part === 'torso' ? 1 : -1) }, swords: { slot: 'back', smooth: 6, offset: 0.03, fabric: 'leather', rough: 0.5, bare: true, inside: (v) => (v.part === 'torso' ? 1 : -1) }, scarf: { slot: 'back', smooth: 6, offset: 0.05, fabric: 'knit', rough: 0.95, bare: true, inside: (v) => (v.part === 'torso' || v.part === 'neck' ? 1 : -1) },
  cape: { slot: 'back', smooth: 6, offset: 0.055, fabric: 'silk', rough: 0.7, bare: true, inside: (v) => (v.part === 'torso' ? 1 : -1) },
  shortcape: { slot: 'back', smooth: 6, offset: 0.055, fabric: 'fleece', rough: 0.9, bare: true, inside: (v) => (v.part === 'torso' ? 1 : -1) },
  backpack: { slot: 'back', smooth: 6, offset: 0.045, fabric: 'nylon', rough: 0.75, bare: true, inside: (v) => (v.part === 'torso' ? 1 : -1) },
  trekpack: { slot: 'back', smooth: 6, offset: 0.045, fabric: 'nylon', rough: 0.75, bare: true, inside: (v) => (v.part === 'torso' ? 1 : -1) },
  satchel: { slot: 'back', smooth: 6, offset: 0.045, fabric: 'leather', rough: 0.5, bare: true, inside: (v) => (v.part === 'torso' ? 1 : -1) },
  cane: { slot: 'back', smooth: 6, offset: 0.03, fabric: 'silk', rough: 0.4, bare: true, inside: (v) => (v.part === 'torso' ? 1 : -1) },
  lifesupport: { slot: 'back', smooth: 6, offset: 0.055, fabric: 'nylon', rough: 0.5, bare: true, inside: (v) => (v.part === 'torso' ? 1 : -1) },
  sneakers: { slot: 'shoes', smooth: 12, offset: 0.02, fabric: 'mesh', rough: 0.7, inside: (v) => v.part === 'leg' ? (v.s - 1.9) * LEG_UNIT : -1 },
  hightop: { slot: 'shoes', smooth: 12, offset: 0.021, fabric: 'twill', rough: 0.8, inside: (v) => v.part === 'leg' ? (v.s - 1.7) * LEG_UNIT : -1 },
  boots: { slot: 'shoes', smooth: 12, offset: 0.022, fabric: 'leather', rough: 0.45, inside: (v) => v.part === 'leg' ? (v.s - 1.62) * LEG_UNIT : -1 },
  dress: { slot: 'shoes', smooth: 12, offset: 0.012, fabric: 'leather', rough: 0.28, inside: (v) => v.part === 'leg' ? (v.s - 1.91) * LEG_UNIT : -1 },
};
const SOFT = 0.012; // larghezza della sfumatura dell'orlo in metri

/** tutto quello che serve del corpo per vestirlo (copiabile nel worker) */
export interface BodyData {
  verts: V[];
  ref: Ref;
  rest: Float32Array; // posizioni di riposo (spazio del corpo)
  normals: Float32Array; // normali saldate sulle cuciture delle UV
  weld: Int32Array; // vertice → rappresentante della stessa posizione
  nbr: number[][]; // vicini (sui rappresentanti)
  full: Uint16Array | Uint32Array; // indice completo del corpo
  bones: Record<string, [number, number, number]>; // ossa nella posa di riposo
  front: number;
  skinIndex: Uint8Array | Uint16Array;
  skinWeight: Float32Array | Uint8Array | Uint16Array;
  weightsNormalized: boolean;
  uv: Float32Array;
}
/** il guscio pronto: array da mettere in una BufferGeometry */
export interface ShellData {
  P: Float32Array; N: Float32Array; UV: Float32Array; G: Float32Array; D: Float32Array;
  SI: Uint8Array | Uint16Array; SW: Float32Array | Uint8Array | Uint16Array; idx: Uint32Array;
  covered: Uint8Array;
}
export const shellBuffers = (s: ShellData) => [s.P, s.N, s.UV, s.G, s.D, s.SI, s.SW, s.idx, s.covered].map((a) => a.buffer as ArrayBuffer);

export function buildShell(b: BodyData, spec: Spec, id: string, under: number): ShellData {
  const g = shellSteps(b, spec, id, under);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}

/**
 * Raggio contro i triangoli del capo, numeri soltanto: il Raycaster di three.js qui costava fino a 1 s a capo sull'iPhone.
 * Restituisce il triangolo più vicino (posizione nell'indice) e la distanza.
 */
function caster(pos: Float32Array, idx: number[]) {
  const n = idx.length / 3, T = new Float64Array(n * 9), S = new Float64Array(n * 4);
  for (let t = 0; t < n; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    let r = 0;
    for (let k = 0; k < 3; k++) {
      const A = pos[a + k], m = (S[t * 4 + k] = (A + pos[b + k] + pos[c + k]) / 3);
      T[t * 9 + k] = A; T[t * 9 + 3 + k] = pos[b + k] - A; T[t * 9 + 6 + k] = pos[c + k] - A;
      r += Math.max((A - m) ** 2, (pos[b + k] - m) ** 2, (pos[c + k] - m) ** 2);
    }
    S[t * 4 + 3] = r + 1e-9; // sfera attorno al triangolo (raggio al quadrato, per eccesso)
  }
  return (o: THREE.Vector3, d: THREE.Vector3, far: number) => {
    let best = -1, bd = far;
    for (let t = 0; t < n; t++) {
      const sx = S[t * 4] - o.x, sy = S[t * 4 + 1] - o.y, sz = S[t * 4 + 2] - o.z, along = sx * d.x + sy * d.y + sz * d.z;
      if (sx * sx + sy * sy + sz * sz - along * along > S[t * 4 + 3]) continue;
      const i = t * 9, ax = T[i + 3], ay = T[i + 4], az = T[i + 5], bx = T[i + 6], by = T[i + 7], bz = T[i + 8];
      const px = d.y * bz - d.z * by, py = d.z * bx - d.x * bz, pz = d.x * by - d.y * bx, det = ax * px + ay * py + az * pz;
      if (det === 0) continue;
      const wx = o.x - T[i], wy = o.y - T[i + 1], wz = o.z - T[i + 2], u = (wx * px + wy * py + wz * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = wy * az - wz * ay, qy = wz * ax - wx * az, qz = wx * ay - wy * ax, v = (d.x * qx + d.y * qy + d.z * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const l = (bx * qx + by * qy + bz * qz) / det;
      if (l >= 0 && l < bd) { bd = l; best = t * 3; }
    }
    return best < 0 ? null : { t: best, d: bd };
  };
}

/** contesto per le ricette dei dettagli: superficie del capo nella posa di riposo */
function ctx(b: BodyData, pos: Float32Array, nrm: Float32Array, idx: number[], cover: Float32Array): Ctx {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const hitTri = caster(pos, idx);
  const tri = new THREE.Triangle(), bc = new THREE.Vector3();
  const bone = (name: string) => { const p = b.bones[name]; return p ? new THREE.Vector3(p[0], p[1], p[2]) : new THREE.Vector3(); };
  const torsoBones = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'].map(bone).sort((x, y) => x.y - y.y);
  const chains = { leg: ['thigh', 'calf', 'foot', 'ball', 'ball_leaf'], arm: ['upperarm', 'lowerarm', 'hand', 'middle_01'] };
  const hems = hemLines(cover, pos, nrm, b.weld, idx);
  return {
    front: b.front,
    ref: b.ref,
    bone,
    hems,
    torso: (y) => {
      const t = torsoBones;
      if (y <= t[0].y) return t[0].clone().setY(y);
      for (let i = 0; i < t.length - 1; i++) if (y <= t[i + 1].y) return t[i].clone().lerp(t[i + 1], (y - t[i].y) / (t[i + 1].y - t[i].y));
      return t[t.length - 1].clone().setY(y);
    },
    limb: (side, kind, s) => {
      const pts = chains[kind].map((n) => bone(`${n}_${side}`));
      const k = THREE.MathUtils.clamp(Math.floor(s), 0, pts.length - 2);
      return pts[k].clone().lerp(pts[k + 1], s - k);
    },
    cast: (origin, dir): Hit | null => {
      const rd = dir.clone().normalize(), h = hitTri(origin, rd, 0.6);
      if (!h) return null;
      const a = idx[h.t], bb = idx[h.t + 1], c = idx[h.t + 2], point = origin.clone().addScaledVector(rd, h.d);
      tri.setFromAttributeAndIndices(geo.getAttribute('position') as THREE.BufferAttribute, a, bb, c);
      tri.getBarycoord(point, bc);
      const n = new THREE.Vector3();
      for (const [v, w] of [[a, bc.x], [bb, bc.y], [c, bc.z]]) n.x += nrm[v * 3] * w, n.y += nrm[v * 3 + 1] * w, n.z += nrm[v * 3 + 2] * w;
      n.normalize();
      if (n.dot(rd) < 0) n.negate();
      const vi = bc.x >= bc.y && bc.x >= bc.z ? a : bc.y >= bc.z ? bb : c;
      return { p: point, n, vi };
    },
    near: (p, part) => {
      let best = 0, bd = Infinity;
      for (let i = 0; i < b.verts.length; i++) {
        if (b.weld[i] !== i || b.verts[i].part !== part || (part === 'leg' && p.x * b.verts[i].x < 0)) continue;
        const dd = (b.rest[i * 3] - p.x) ** 2 + (b.rest[i * 3 + 1] - p.y) ** 2 + (b.rest[i * 3 + 2] - p.z) ** 2;
        if (dd < bd) { bd = dd; best = i; }
      }
      return best;
    },
    girth: (y, a, z0) => {
      let r = 0; const sx = Math.sin(a), sz = Math.cos(a) * b.front;
      for (let i = 0; i < b.verts.length; i++) {
        if (b.weld[i] !== i || b.verts[i].part === 'arm' || Math.abs(b.rest[i * 3 + 1] - y) > 0.035) continue;
        const x = b.rest[i * 3], z = b.rest[i * 3 + 2] - z0, d = x * sx + z * sz; if (d > r && d > Math.hypot(x, z) * 0.94) r = d;
      }
      return r;
    },
    covered: () => {
      const out: { p: THREE.Vector3; vi: number }[] = [];
      for (let i = 0; i < cover.length; i++) if (cover[i] >= 0.5 && b.weld[i] === i) out.push({ p: new THREE.Vector3().fromArray(pos, i * 3), vi: i });
      return out;
    },
  };
}

/**
 * Il calcolo del guscio a pezzi: si ferma ogni tanto (yield) così, dove non c'è il worker,
 * si può fare in sottofondo un po' a ogni fotogramma.
 */
export function* shellSteps(b: BodyData, spec: Spec, id: string, under: number): Generator<void, ShellData> {
  const n = b.verts.length, covered = new Uint8Array(n);
  const pos = new Float32Array(n * 3), garb = new Float32Array(n * 4), cover = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = b.verts[i];
    const m = spec.inside(v, b.ref);
    cover[i] = THREE.MathUtils.clamp(0.5 + m / (2 * SOFT), 0, 1);
    if (m > 0.025 && !spec.bare) covered[i] = 1;
    const nx = b.normals[i * 3], ny = b.normals[i * 3 + 1], nz = b.normals[i * 3 + 2];
    const off = spec.offset + (spec.extra?.(v, b.ref) ?? 0) + under * (1 - THREE.MathUtils.smoothstep(v.y, b.ref.waist, b.ref.waist + 0.08));
    pos[i * 3] = b.rest[i * 3] + nx * off;
    pos[i * 3 + 1] = b.rest[i * 3 + 1] + ny * off;
    pos[i * 3 + 2] = b.rest[i * 3 + 2] + nz * off;
    garb[i * 4] = cover[i];
    garb[i * 4 + 1] = spec.band ? 1 - THREE.MathUtils.smoothstep(m, spec.band * 0.9, spec.band) : 0;
    // striscia della tuta sul fianco esterno della gamba
    garb[i * 4 + 2] = spec.stripe && v.part === 'leg' && v.s < 1.85 ? THREE.MathUtils.smoothstep(nx * Math.sign(v.x), 0.9, 0.95) : 0;
    if ((i & 1023) === 1023) yield;
  }
  // Taubin: passate alterne che lisciano senza far rimpicciolire il guscio
  const p0 = new Float32Array(pos), tmp = new Float32Array(pos.length);
  for (let it = 0; it < spec.smooth * 2; it++) {
    const f = it % 2 ? -0.53 : 0.5;
    tmp.set(p0);
    for (let i = 0; i < n; i++) {
      const nb = b.nbr[i];
      if (!nb.length) continue;
      for (let c = 0; c < 3; c++) {
        let m = 0;
        for (const j of nb) m += tmp[j * 3 + c];
        p0[i * 3 + c] = tmp[i * 3 + c] + f * (m / nb.length - tmp[i * 3 + c]);
      }
      if ((i & 1023) === 1023) yield;
    }
  }
  for (let i = 0; i < n; i++) { const r = b.weld[i]; pos[i * 3] = p0[r * 3]; pos[i * 3 + 1] = p0[r * 3 + 1]; pos[i * 3 + 2] = p0[r * 3 + 2]; }
  // le scarpe non scendono sotto il piano del piede: lì c'è la suola
  if (spec.slot === 'shoes') for (let i = 0; i < n; i++) pos[i * 3 + 1] = Math.max(pos[i * 3 + 1], b.ref.ground + 0.006);
  const full = b.full, idx: number[] = [];
  for (let t = 0; t < full.length; t += 3) if (cover[full[t]] >= 0.5 || cover[full[t + 1]] >= 0.5 || cover[full[t + 2]] >= 0.5) idx.push(full[t], full[t + 1], full[t + 2]);
  // normali saldate (niente linee di luce sulle cuciture)
  const nrm = new Float32Array(n * 3), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  for (let t = 0; t < full.length; t += 3) {
    va.fromArray(pos, full[t] * 3); vb.fromArray(pos, full[t + 1] * 3); vc.fromArray(pos, full[t + 2] * 3);
    const fn = vb.sub(va).cross(vc.sub(va));
    for (let k = 0; k < 3; k++) { const r = b.weld[full[t + k]] * 3; nrm[r] += fn.x; nrm[r + 1] += fn.y; nrm[r + 2] += fn.z; }
    if ((t & 4095) === 4095 - 2) yield;
  }
  yield;
  for (let i = 0; i < n; i++) { const r = b.weld[i] * 3; va.set(nrm[r], nrm[r + 1], nrm[r + 2]).normalize().toArray(nrm, i * 3); }

  // dettagli in rilievo del capo
  const d = new Detail();
  const recipe = DETAILS[id];
  if (recipe) {
    const c = ctx(b, pos, nrm, idx, cover);
    // le maglie scendono dritte sui fianchi: senza, il guscio finirebbe a punta fra le gambe come un body
    if (spec.slot === 'top' && !spec.tucked) {
      c.hems = c.hems.filter((h) => h.y > b.ref.hem + 0.12);
      if (!SKIRTED.has(id)) skirt(d, c, { y1: b.ref.hem - (spec.band ? 0.035 : 0.05), flare: spec.band ? -0.004 : 0.004, lift: 0.0008, col: { rgb: [1, 1, 1], kind: 0 }, thick: spec.band ? 0.01 : 0.0042, rib: spec.band ? 1 : 0 });
    }
    recipe(d, c);
  }
  if (spec.bare) idx.length = 0;
  yield;
  const dn = d.count, tot = n + dn;
  const P = new Float32Array(tot * 3), N = new Float32Array(tot * 3), UV = new Float32Array(tot * 2), G = new Float32Array(tot * 4), D = new Float32Array(tot * 4);
  const SI = new (b.skinIndex.constructor as Uint16ArrayConstructor)(tot * 4), SW = new (b.skinWeight.constructor as Float32ArrayConstructor)(tot * 4);
  P.set(pos); N.set(nrm); G.set(garb); SI.set(b.skinIndex); SW.set(b.skinWeight); UV.set(b.uv);
  for (let i = 0; i < n; i++) D.set([1, 1, 1, 0], i * 4);
  if (dn) {
    const dN = d.normals();
    P.set(d.pos, n * 3); N.set(dN, n * 3); UV.set(d.uv, n * 2); D.set(d.col, n * 4);
    for (let i = 0; i < dn; i++) {
      const k = n + i, vi = d.vi[i];
      G[k * 4] = 1; G[k * 4 + 1] = d.rib[i];
      // valori grezzi: i pesi possono essere interi normalizzati
      const mix = d.mix.get(i);
      if (mix) {
        const w = new Map<number, number>(); let full = 0;
        for (let c = 0; c < 4; c++) full += b.skinWeight[mix[0][0] * 4 + c];
        for (const [v, q] of mix) for (let c = 0; c < 4; c++) { const j = b.skinIndex[v * 4 + c]; w.set(j, (w.get(j) ?? 0) + q * b.skinWeight[v * 4 + c]); }
        const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1;
        for (let c = 0; c < 4; c++) { SI[k * 4 + c] = top[c]?.[0] ?? 0; SW[k * 4 + c] = ((top[c]?.[1] ?? 0) / sum) * full; }
        continue;
      }
      for (let c = 0; c < 4; c++) { SI[k * 4 + c] = b.skinIndex[vi * 4 + c]; SW[k * 4 + c] = b.skinWeight[vi * 4 + c]; }
    }
    for (const t of d.idx) idx.push(t + n);
  }
  return { P, N, UV, G, D, SI, SW, idx: new Uint32Array(idx), covered };
}
