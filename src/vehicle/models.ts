// Modelli delle auto, costruiti dal codice (niente file): una carrozzeria "estrusa" lungo l'auto da profili
// (fondo, cintura, tetto, larghezza) con vetri, fari, mascherina, targhe e ruote. Marche e nomi sono inventati.
// Assi locali: +z davanti, +x a sinistra (posto di guida), y in alto, ruote appoggiate a y = 0.
// Ogni vertice porta "cb" = (colore, tipo): il tipo sceglie vernice (colore dell'auto), vetro, plastica, cromo, fari...
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const enum K { Paint, Glass, Trim, Chrome, Head, Tail, Tire, Rim, Plate }
const KC: [number, number, number][] = [
  [1, 1, 1], [0.035, 0.045, 0.055], [0.05, 0.05, 0.055], [0.82, 0.82, 0.84], [0.95, 0.95, 0.9],
  [0.65, 0.04, 0.03], [0.03, 0.03, 0.03], [0.62, 0.64, 0.67], [0.93, 0.93, 0.9],
];

type Keys = [number, number][];
export interface CarModel {
  id: string; name: string;
  L: number; W: number; r: number;
  /** distanza dal muso degli assi */
  axles: [number, number];
  top: Keys; belt: Keys; bot: Keys; hw: Keys;
  windshield: [number, number]; side: [number, number]; bPillar: number; rear: [number, number];
  /** quanto rientra il tetto (1 = fiancata dritta) */
  tuck: number;
  /** spinta e velocità massima rispetto alla berlina */
  power: number; vmax: number;
  /** posto di guida (Santiago seduto) */
  seat: [number, number, number];
  /** colori tipici */
  paints: number[];
  /** guida: aderenza, sterzo e freni rispetto alla berlina; peso in kg */
  grip: number; steerK: number; brake: number; mass: number;
  /** auto di servizio: livrea e lampeggianti (livery.ts) */
  police?: boolean;
  /** trattore: carrozzeria a parte e ruote di due misure (raggio e larghezza), cerchi gialli */
  tractor?: { front: [number, number, number]; rear: [number, number, number] };
}

/** forma di base di una carrozzeria (misure in metri, distanze dal muso) */
interface Shape {
  L: number; W: number; H: number; r: number; clear: number; axles: [number, number];
  nose: number; cowl: [number, number]; roof: number; back: [number, number]; tail: number; belt: number; noseBot: number; tailBot: number;
  tuck?: number; sideEnd?: number; noRear?: boolean; bPillar: number; seat: [number, number, number];
}

/** profilo semplice: muso, cofano, parabrezza, tetto, lunotto, coda */
function body(o: Shape) {
  const { L, W, H, clear } = o, hw = W / 2;
  const [cd, cy] = o.cowl, [bd, by] = o.back;
  const roofEnd = Math.max(o.roof + 0.3, bd - (bd - o.roof) * 0.35);
  const top: Keys = [[0, o.nose], [0.16, o.nose + 0.07], [cd * 0.6, (o.nose + cy) / 2 + 0.05], [cd, cy], [o.roof, H], [roofEnd, H - 0.03], [bd, by], [L - 0.14, o.tail + 0.05], [L, o.tail]];
  const belt: Keys = [[0, o.nose - 0.03], [0.16, o.nose + 0.04], [cd * 0.6, (o.nose + cy) / 2 + 0.03], [cd, cy - 0.01], [cd + 0.4, o.belt], [bd, Math.min(by, o.belt + 0.06) - 0.01], [L - 0.14, o.tail + 0.03], [L, o.tail - 0.02]];
  const bot: Keys = [[0, o.noseBot], [0.2, clear + 0.1], [0.55, clear], [L - 0.6, clear], [L - 0.15, clear + 0.12], [L, o.tailBot]];
  const hws: Keys = [[0, hw * 0.88], [0.09, hw * 0.95], [0.4, hw], [L - 0.4, hw], [L - 0.07, hw * 0.96], [L, hw * 0.9]];
  return {
    L, W, r: o.r, axles: o.axles, bPillar: o.bPillar, seat: o.seat, top, belt, bot, hw: hws,
    windshield: [cd + 0.02, o.roof - 0.02] as [number, number],
    side: [cd + (o.roof - cd) * 0.55, o.sideEnd ?? bd - 0.05] as [number, number],
    rear: (o.noRear ? [0, 0] : [roofEnd + 0.03, bd - 0.03]) as [number, number],
    tuck: o.tuck ?? 0.8,
  };
}

// tipi di carrozzeria
const CITY: Shape = { L: 3.65, W: 1.66, H: 1.55, r: 0.3, clear: 0.15, axles: [0.7, 3.0], nose: 0.72, cowl: [0.95, 0.98], roof: 1.65, back: [3.45, 1.02], tail: 0.95, belt: 0.98, noseBot: 0.3, tailBot: 0.36, sideEnd: 3.2, tuck: 0.82, bPillar: 2.18, seat: [0.34, 0.26, -0.05] };
const HATCH: Shape = { L: 4.25, W: 1.78, H: 1.47, r: 0.32, clear: 0.15, axles: [0.86, 3.47], nose: 0.68, cowl: [1.3, 0.93], roof: 2.05, back: [4.1, 1.0], tail: 0.94, belt: 0.97, noseBot: 0.3, tailBot: 0.37, sideEnd: 3.65, bPillar: 2.55, seat: [0.36, 0.25, -0.08] };
const SEDAN: Shape = { L: 4.55, W: 1.8, H: 1.45, r: 0.32, clear: 0.15, axles: [0.92, 3.62], nose: 0.66, cowl: [1.45, 0.92], roof: 2.2, back: [3.75, 0.99], tail: 0.92, belt: 0.95, noseBot: 0.3, tailBot: 0.38, bPillar: 2.72, seat: [0.37, 0.24, -0.1] };
const WAGON: Shape = { L: 4.72, W: 1.8, H: 1.5, r: 0.32, clear: 0.15, axles: [0.93, 3.72], nose: 0.67, cowl: [1.42, 0.93], roof: 2.15, back: [4.5, 1.0], tail: 0.92, belt: 0.96, noseBot: 0.3, tailBot: 0.38, sideEnd: 4.3, bPillar: 2.7, seat: [0.37, 0.25, -0.1] };
const SUV: Shape = { L: 4.45, W: 1.86, H: 1.7, r: 0.36, clear: 0.22, axles: [0.9, 3.55], nose: 0.86, cowl: [1.3, 1.1], roof: 2.0, back: [4.25, 1.15], tail: 1.08, belt: 1.12, noseBot: 0.42, tailBot: 0.48, sideEnd: 3.95, tuck: 0.84, bPillar: 2.52, seat: [0.38, 0.4, -0.05] };
const COUPE: Shape = { L: 4.4, W: 1.9, H: 1.24, r: 0.34, clear: 0.12, axles: [1.0, 3.55], nose: 0.58, cowl: [1.65, 0.84], roof: 2.45, back: [3.9, 0.92], tail: 0.86, belt: 0.86, noseBot: 0.22, tailBot: 0.32, tuck: 0.74, bPillar: 0, seat: [0.36, 0.14, -0.25] };
const MPV: Shape = { L: 4.5, W: 1.82, H: 1.7, r: 0.32, clear: 0.16, axles: [0.85, 3.65], nose: 0.8, cowl: [1.0, 1.05], roof: 1.75, back: [4.4, 1.1], tail: 1.02, belt: 1.05, noseBot: 0.34, tailBot: 0.4, sideEnd: 4.1, tuck: 0.88, bPillar: 2.35, seat: [0.37, 0.34, 0.05] };
const VAN: Shape = { L: 4.9, W: 1.92, H: 1.98, r: 0.33, clear: 0.18, axles: [0.85, 3.85], nose: 0.9, cowl: [0.95, 1.12], roof: 1.55, back: [4.7, 1.9], tail: 1.85, belt: 1.15, noseBot: 0.38, tailBot: 0.4, sideEnd: 2.2, tuck: 0.95, noRear: true, bPillar: 0, seat: [0.42, 0.42, 0.15] };

const SOBER = [0xf2f2f0, 0x1c1d21, 0x9aa1a8, 0x2c4a78, 0x7a1f22, 0xd9d0bd, 0x3d5a40, 0x5b6470];
const BRIGHT = [0xe8e2d0, 0xc0392b, 0x8fb8c9, 0x2c3e50, 0xf1c40f, 0x7f8c8d, 0xffffff, 0x6d9b5f, 0xe67e22];
const SPORT = [0xc8102e, 0xf1c40f, 0x111111, 0xf2f2f0, 0x1f4e8c, 0xe67e22, 0x2e8b57];
const WORK = [0xf2f2f0, 0xf2f2f0, 0xd5d8dc, 0x2e86c1, 0xb03a2e, 0x7f8c8d];

/**
 * Un modello: forma di base allungata (sL), alzata (sH), allargata (sW), con eventuali ritocchi.
 * power e vmax sono rispetto alla berlina.
 */
/** come si guida ogni tipo di carrozzeria (i modelli possono cambiarlo) */
interface Feel { grip: number; steerK: number; brake: number; mass: number }
const FEEL = new Map<Shape, Feel>([
  [CITY, { grip: 1.0, steerK: 1.2, brake: 0.9, mass: 950 }],
  [HATCH, { grip: 1.05, steerK: 1.1, brake: 1.0, mass: 1200 }],
  [SEDAN, { grip: 1.0, steerK: 1.0, brake: 1.05, mass: 1450 }],
  [WAGON, { grip: 0.97, steerK: 0.95, brake: 1.0, mass: 1550 }],
  [SUV, { grip: 0.85, steerK: 0.85, brake: 0.95, mass: 1900 }],
  [COUPE, { grip: 1.3, steerK: 1.1, brake: 1.3, mass: 1350 }],
  [MPV, { grip: 0.88, steerK: 0.88, brake: 0.9, mass: 1700 }],
  [VAN, { grip: 0.78, steerK: 0.8, brake: 0.8, mass: 2200 }],
]);
function model(id: string, name: string, base: Shape, power: number, vmax: number, paints: number[], m: { sL?: number; sH?: number; sW?: number; feel?: Partial<Feel> } & Partial<Shape> = {}): CarModel {
  const { sL = 1, sH = 1, sW = 1, feel, ...over } = m;
  const s: Shape = { ...base };
  const d = (v: number) => v * sL, h = (v: number) => v * sH;
  Object.assign(s, {
    L: d(s.L), W: s.W * sW, H: h(s.H), clear: h(s.clear), axles: [d(s.axles[0]), d(s.axles[1])], nose: h(s.nose), cowl: [d(s.cowl[0]), h(s.cowl[1])],
    roof: d(s.roof), back: [d(s.back[0]), h(s.back[1])], tail: h(s.tail), belt: h(s.belt), noseBot: h(s.noseBot), tailBot: h(s.tailBot),
    sideEnd: s.sideEnd && d(s.sideEnd), bPillar: s.bPillar && d(s.bPillar), seat: [s.seat[0] * sW, h(s.seat[1] + 0.3) - 0.3, d(s.seat[2])],
  }, over);
  // la testa di Santiago seduto deve restare sotto il tetto
  s.seat = [s.seat[0], Math.min(s.seat[1], s.H - 1.42), s.seat[2]];
  return { id, name, power, vmax, paints, ...FEEL.get(base)!, ...feel, ...body(s) };
}

export const MODELS: CarModel[] = [
  // utilitarie
  model('pulce', 'Ardea Pulce', CITY, 0.8, 0.82, BRIGHT, { feel: { mass: 900 } }),
  model('pulce-x', 'Ardea Pulce Cross', CITY, 0.82, 0.82, BRIGHT, { sH: 1.06, clear: 0.2, r: 0.32, feel: { grip: 0.92, mass: 1000 } }),
  model('gemma', 'Velia Gemma', CITY, 0.85, 0.85, BRIGHT, { sL: 1.05, sH: 0.96, sW: 1.02, feel: { brake: 0.95 } }),
  model('grillo', 'Nembo Grillo', CITY, 0.75, 0.8, BRIGHT, { sL: 0.93, sH: 1.04, sW: 0.97, feel: { mass: 880, steerK: 1.25 } }),
  // compatte
  model('onda', 'Velia Onda', HATCH, 0.95, 0.95, SOBER, { feel: { mass: 1150 } }),
  model('vento', 'Ardea Vento', HATCH, 1, 0.97, BRIGHT, { sL: 0.97, sH: 0.98 }),
  model('lampo', 'Nembo Lampo', HATCH, 1.25, 1.1, SPORT, { sH: 0.95, sW: 1.03, r: 0.33, feel: { grip: 1.2, brake: 1.15, mass: 1250 } }),
  model('rondine', 'Brenta Rondine', HATCH, 0.95, 0.95, SOBER, { sL: 1.03, sH: 1.02, feel: { grip: 1.0, mass: 1180 } }),
  // berline
  model('corsa', 'Ardea Corsa', SEDAN, 1, 1, SOBER),
  model('aurea', 'Velia Aurea', SEDAN, 1.1, 1.05, SOBER, { sL: 1.04, sH: 0.98, sW: 1.02, feel: { grip: 1.05, mass: 1500 } }),
  model('console', 'Torva Console', SEDAN, 1.05, 1.02, SOBER, { sL: 1.07, sH: 1.02, sW: 1.03, feel: { mass: 1520, steerK: 0.95 } }),
  model('prefetto', 'Nembo Prefetto', SEDAN, 1.2, 1.1, [0x111111, 0x1c1d21, 0x9aa1a8, 0x2b2b3a], { sL: 1.12, sH: 1.03, sW: 1.05, r: 0.34, feel: { grip: 1.05, brake: 1.15, mass: 1750 } }),
  model('doge', 'Brenta Doge', SEDAN, 1.3, 1.15, SPORT, { sL: 1.02, sH: 0.94, sW: 1.04, r: 0.34, feel: { grip: 1.15, brake: 1.2, mass: 1480 } }),
  // station wagon
  model('sirio', 'Velia Sirio Station', WAGON, 0.95, 0.95, SOBER),
  model('viaggio', 'Ardea Viaggio', WAGON, 0.95, 0.95, SOBER, { sL: 0.96, sH: 1.02, feel: { mass: 1500 } }),
  model('carovana', 'Torva Carovana', WAGON, 1, 0.97, SOBER, { sL: 1.04, sW: 1.03, feel: { mass: 1600, steerK: 0.92 } }),
  // fuoristrada
  model('lince', 'Torva Lince', SUV, 1.05, 0.92, SOBER),
  model('orso', 'Nembo Orso', SUV, 1.1, 0.92, SOBER, { sL: 1.1, sH: 1.06, sW: 1.05, r: 0.38, feel: { grip: 0.8, mass: 2300, steerK: 0.8 } }),
  model('volpe', 'Velia Volpe', SUV, 0.95, 0.9, BRIGHT, { sL: 0.92, sH: 0.94, sW: 0.97, r: 0.34, feel: { grip: 0.9, mass: 1600, steerK: 0.95 } }),
  model('lupo', 'Brenta Lupo', SUV, 1.3, 1.05, SPORT, { sL: 1.04, sH: 0.95, sW: 1.05, r: 0.37, feel: { grip: 1.0, brake: 1.15, mass: 2050 } }),
  // sportive
  model('saetta', 'Brenta Saetta', COUPE, 1.45, 1.25, SPORT),
  model('fulmine', 'Brenta Fulmine', COUPE, 1.6, 1.35, SPORT, { sL: 1.03, sH: 0.92, sW: 1.04, feel: { grip: 1.42, brake: 1.4, mass: 1400 } }),
  model('stella', 'Velia Stella', COUPE, 1.3, 1.18, SPORT, { sL: 0.95, sH: 1.03, feel: { grip: 1.22, steerK: 1.18, mass: 1250 } }),
  // monovolume
  model('nido', 'Ardea Nido', MPV, 0.85, 0.88, SOBER),
  model('tribu', 'Nembo Tribù', MPV, 0.9, 0.9, SOBER, { sL: 1.06, sH: 1.03, sW: 1.02, feel: { mass: 1800 } }),
  // furgoni
  model('mulo', 'Torva Mulo', VAN, 0.75, 0.75, WORK),
  model('facchino', 'Nembo Facchino', VAN, 0.72, 0.72, WORK, { sL: 0.92, sH: 0.97, feel: { mass: 2000, steerK: 0.85 } }),
];

/** auto di servizio: fuori da MODELS, così non nascono nel traffico e nei parcheggi */
export const POLICE_CAR: CarModel = { ...model('pattuglia', 'Nembo Prefetto Polizia', SEDAN, 1.25, 1.08, [0x1b4f9c], { sL: 1.08, sH: 1.03, sW: 1.04, r: 0.34, feel: { grip: 1.2, brake: 1.25, mass: 1700 } }), police: true };
export const POLICE_VAN: CarModel = { ...model('blindato', 'Torva Mulo Polizia', VAN, 1.0, 0.92, [0x16305c], { feel: { grip: 1.0, brake: 1.15, mass: 2900 } }), police: true };
/** trattore: fuori da MODELS (niente traffico né parcheggi), si trova solo in campagna (country.ts). Ruote: mezza carreggiata, raggio, larghezza */
export const TRACTOR: CarModel = { ...model('trattore', 'Brenta Bue 70', CITY, 0.32, 0.3, [0xb8322a, 0x2d6b3a, 0x2c5f9a], { L: 3.9, W: 2.1, r: 0.8, axles: [0.72, 2.95], feel: { grip: 0.85, steerK: 1.5, brake: 0.55, mass: 3200 } }), seat: [0, 0.78, -0.72], tractor: { front: [0.72, 0.48, 0.3], rear: [0.82, 0.8, 0.46] } };
/** tutto ciò che si può trovare fermo e rubare (l'indice è salvato in Props.cars) */
export const PARKED: CarModel[] = [...MODELS, TRACTOR];
export const modelById = (id: string) => [...PARKED, POLICE_CAR, POLICE_VAN].find((m) => m.id === id);

// ---------- profili ----------
/** curva liscia (Hermite monotona) per i punti chiave */
function curve(keys: Keys) {
  const n = keys.length, m: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[Math.min(n - 1, i + 1)];
    const s0 = i > 0 ? (b[1] - a[1]) / (b[0] - a[0]) : 0, s1 = i < n - 1 ? (c[1] - b[1]) / (c[0] - b[0]) : 0;
    m.push(i === 0 ? s1 : i === n - 1 ? s0 : s0 * s1 <= 0 ? 0 : (s0 + s1) / 2);
  }
  return (d: number) => {
    if (d <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < n - 1; i++) {
      const [x0, y0] = keys[i], [x1, y1] = keys[i + 1];
      if (d > x1) continue;
      const h = x1 - x0, t = (d - x0) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m[i + 1];
    }
    return keys[n - 1][1];
  };
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- costruzione ----------
class Mesh {
  pos: number[] = []; nrm: number[] = []; cb: number[] = [];
  tri(a: number[], b: number[], c: number[], na: number[], nb: number[], nc: number[], k: K, col?: [number, number, number]) {
    this.pos.push(...a, ...b, ...c); this.nrm.push(...na, ...nb, ...nc);
    const cc = col ?? KC[k];
    for (let i = 0; i < 3; i++) this.cb.push(cc[0], cc[1], cc[2], k);
  }
  add(g: THREE.BufferGeometry, k: K, m?: THREE.Matrix4, flip = false) {
    const geo = (g.index ? g.toNonIndexed() : g);
    if (m) geo.applyMatrix4(m);
    const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
    for (let j = 0; j < p.count; j++) {
      const i = flip ? j - (j % 3) + 2 - (j % 3) : j, f = flip ? -1 : 1;
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nrm.push(n.getX(i) * f, n.getY(i) * f, n.getZ(i) * f);
      this.cb.push(...KC[k], k);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('cb', new THREE.Float32BufferAttribute(this.cb, 4));
    g.computeBoundingSphere();
    return g;
  }
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

/** carrozzeria senza ruote */
function bodyGeometry(mo: CarModel) {
  const top = curve(mo.top), belt = curve(mo.belt), bot = curve(mo.bot), hwf = curve(mo.hw);
  const L = mo.L, out = new Mesh();
  // stazioni lungo l'auto: fitte sulle ruote e sui bordi dei vetri
  const ds = new Set<number>();
  for (let d = 0; d <= L + 1e-6; d += 0.12) ds.add(+d.toFixed(3));
  for (const a of mo.axles) for (let d = a - mo.r - 0.12; d <= a + mo.r + 0.12; d += 0.06) ds.add(+d.toFixed(3));
  const marks = [...mo.windshield, ...mo.side, ...mo.rear, 0.03, L - 0.03];
  if (mo.bPillar) marks.push(mo.bPillar - 0.05, mo.bPillar + 0.05);
  for (const m of marks) ds.add(+m.toFixed(3));
  const st = [...ds].filter((d) => d >= 0 && d <= L).sort((a, b) => a - b).filter((d, i, a) => i === 0 || d - a[i - 1] > 0.015);

  // anello di metà sezione (x ≥ 0), dal centro sotto al centro del tetto
  const ring = (d: number) => {
    const b = bot(d), be = belt(d), t = Math.max(top(d), be + 0.03), hw = hwf(d);
    const g = smooth(0.05, 0.28, t - be);
    const rw = hw * (0.9 + (mo.tuck - 0.9) * g);
    const pts: [number, number][] = [[0, b], [hw * 0.9, b], [hw * 0.985, b + 0.08]];
    const y0 = b + 0.08, y1 = be - 0.05;
    for (let s = 1; s <= 5; s++) { const f = s / 6; pts.push([hw * (0.995 + 0.012 * Math.sin(Math.PI * f)), y0 + (y1 - y0) * f]); }
    pts.push([hw * 0.99, y1], [hw * 0.955, be], [hw * (0.86 + 0.07 * g), be + 0.015]);
    pts.push([hw * 0.62 + (rw - hw * 0.62) * g, be + 0.03 + (t - 0.05 - be - 0.03) * g]);
    pts.push([hw * 0.42 + (rw * 0.9 - hw * 0.42) * g, be + 0.045 + (t - be - 0.045) * g]);
    pts.push([0, be + 0.06 + (t + 0.015 - be - 0.06) * g]);
    return { pts, g };
  };
  const rings = st.map((d) => ({ d, z: L / 2 - d, ...ring(d) }));
  const P = rings[0].pts.length;
  // posizioni dei vertici (entrambi i lati) e normali lisce
  // passaruota: i punti della fiancata dentro l'arco vanno sul bordo (sopra il mozzo) o ai lati (sotto)
  const R = mo.r + 0.075;
  for (const rg of rings) for (let k = 1; k <= 8; k++) {
    const p = rg.pts[k];
    for (const a of mo.axles) {
      const dd = rg.d - a, dy = p[1] - mo.r;
      if (Math.hypot(dd, dy) >= R) continue;
      if (dy > 0) { const l = Math.hypot(dd, dy) || 1; (p as any).d = a + (dd / l) * R; p[1] = mo.r + (dy / l) * R; }
      else (p as any).d = a + (dd < 0 ? -R : R);
    }
  }
  const zOf = (rg: { z: number }, p: [number, number]) => ((p as any).d !== undefined ? L / 2 - (p as any).d : rg.z);
  const vp: THREE.Vector3[][] = rings.map((r) => [...r.pts.map((p) => new THREE.Vector3(p[0], p[1], zOf(r, p))), ...r.pts.map((p) => new THREE.Vector3(-p[0], p[1], zOf(r, p)))]);
  const vn = vp.map((row) => row.map(() => new THREE.Vector3()));
  const quads: [number, number, number, number, number][] = []; // anello, punto, lato (0 sinistra 1 destra)
  const fn = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let i = 0; i + 1 < rings.length; i++) for (let side = 0; side < 2; side++) for (let k = 0; k + 1 < P; k++) {
    const o = side * P;
    const a = vp[i][o + k], b = vp[i + 1][o + k], c = vp[i + 1][o + k + 1], d = vp[i][o + k + 1];
    e1.subVectors(c, a); e2.subVectors(b, d);
    fn.crossVectors(e1, e2);
    if (side === 0) fn.negate();
    for (const [ri, pi] of [[i, o + k], [i + 1, o + k], [i + 1, o + k + 1], [i, o + k + 1]]) vn[ri][pi].add(fn);
    quads.push([i, k, side, 0, 0]);
  }
  for (const row of vn) for (const n of row) n.normalize();

  const [w0, w1] = mo.windshield, [s0, s1] = mo.side, [r0, r1] = mo.rear;
  const kind = (i: number, k: number): K => {
    const d = (rings[i].d + rings[i + 1].d) / 2, g = Math.min(rings[i].g, rings[i + 1].g);
    const p = rings[i].pts, y = (p[k][1] + p[k + 1][1]) / 2;
    if (k <= 1) return K.Trim;
    // passaruota scuri
    if (k <= 7) for (const a of mo.axles) if (Math.hypot(d - a, y - mo.r) < mo.r + 0.075) return K.Trim;
    if (k >= 2 && k <= 3 && (d < 0.35 || d > mo.L - 0.3)) return K.Trim; // paraurti, parte bassa
    if (k >= 6 && k <= 8 && d < 0.16) return K.Head; // fari che girano sul fianco
    if (k >= 6 && k <= 8 && d > mo.L - 0.1) return K.Tail;
    const inSide = d > s0 && d < s1 && g > 0.5 && !(mo.bPillar && Math.abs(d - mo.bPillar) < 0.05);
    if (k === 10 && mo.bPillar && Math.abs(d - mo.bPillar) < 0.05 && g > 0.5) return K.Trim; // montante centrale
    if (k === 9 && inSide) return K.Trim; // guarnizione
    if (k === 10 && inSide) return K.Glass;
    if (k >= 11 && ((d > w0 && d < w1) || (d > r0 && d < r1 && r1 - r0 > 0.2))) return K.Glass;
    return K.Paint;
  };
  for (const [i, k, side] of quads) {
    const o = side * P, t = kind(i, k);
    const ids: [number, number][] = [[i, o + k], [i + 1, o + k], [i + 1, o + k + 1], [i, o + k + 1]];
    const v = ids.map(([r, p]) => vp[r][p].toArray()), n = ids.map(([r, p]) => vn[r][p].toArray());
    // verso delle facce: fuori dall'auto
    if (side === 1) { out.tri(v[0], v[2], v[1], n[0], n[2], n[1], t); out.tri(v[0], v[3], v[2], n[0], n[3], n[2], t); }
    else { out.tri(v[0], v[1], v[2], n[0], n[1], n[2], t); out.tri(v[0], v[2], v[3], n[0], n[2], n[3], t); }
  }
  // musetto e coda: tappi piatti
  for (const [ri, nz] of [[0, 1], [rings.length - 1, -1]] as const) {
    const r = vp[ri], poly = [...r.slice(0, P), ...r.slice(P).reverse()];
    const c = new THREE.Vector3();
    poly.forEach((p) => c.add(p)); c.divideScalar(poly.length);
    const nn = [0, 0, nz];
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length];
      if (nz > 0) out.tri(c.toArray(), a.toArray(), b.toArray(), nn, nn, nn, K.Paint);
      else out.tri(c.toArray(), b.toArray(), a.toArray(), nn, nn, nn, K.Paint);
    }
  }
  // dettagli davanti: mascherina, fari, targa; dietro: fanali e targa
  const zf = L / 2, zb = -L / 2;
  const nb = bot(0.02), nt = belt(0.02), hwN = hwf(0.02);
  const fy = (nb + nt) / 2;
  out.add(box(hwN * 0.9, (nt - nb) * 0.28, 0.03), K.Trim, at(0, fy - 0.02, zf + 0.005));
  out.add(box(hwN * 1.1, 0.03, 0.025), K.Chrome, at(0, fy + (nt - nb) * 0.16, zf + 0.01));
  for (const s of [1, -1]) out.add(box(hwN * 0.42, (nt - nb) * 0.24, 0.035), K.Head, at(s * hwN * 0.66, nt - (nt - nb) * 0.2, zf - 0.005));
  out.add(box(0.5, 0.11, 0.02), K.Plate, at(0, nb + (nt - nb) * 0.2, zf + 0.012));
  const bb = bot(L - 0.02), bt = belt(L - 0.02), hwB = hwf(L - 0.02);
  for (const s of [1, -1]) out.add(box(hwB * 0.5, (bt - bb) * 0.22, 0.035), K.Tail, at(s * hwB * 0.68, bt - (bt - bb) * 0.2, zb + 0.005));
  out.add(box(0.5, 0.11, 0.02), K.Plate, at(0, bb + (bt - bb) * 0.42, zb - 0.012));
  out.add(box(hwB * 1.6, 0.06, 0.04), K.Trim, at(0, bb + 0.05, zb + 0.01));
  // interno dei passaruota (si vede sopra la gomma)
  for (const a of mo.axles) for (const sd of [1, -1]) out.add(new THREE.CylinderGeometry(R, R, 0.36, 16, 1, true), K.Trim, at(sd * (hwf(a) - 0.17), mo.r, L / 2 - a, 0, 0, Math.PI / 2), true);
  // specchietti
  const dm = mo.windshield[0] + 0.12, ym = belt(dm) + 0.1, xm = hwf(dm) + 0.08;
  for (const s of [1, -1]) {
    out.add(box(0.14, 0.1, 0.07), K.Paint, at(s * xm, ym, L / 2 - dm));
    out.add(box(0.1, 0.03, 0.03), K.Trim, at(s * (xm - 0.08), ym - 0.03, L / 2 - dm));
  }
  return out.build();
}

/** trattore: cofano, posto aperto col tettuccio su quattro montanti, parafanghi, scarico */
function tractorGeometry(mo: CarModel) {
  const out = new Mesh(), B = (w: number, h: number, d: number, k: K, x: number, y: number, z: number, rx = 0) => out.add(box(w, h, d), k, at(x, y, z, rx));
  const ax = mo.L / 2 - mo.axles[0], bx = mo.L / 2 - mo.axles[1], [rx, rr, rw] = mo.tractor!.rear;
  B(0.44, 0.4, 3.1, K.Trim, 0, 0.72, 0.1); B(1.3, 0.16, 0.18, K.Trim, 0, 0.5, ax); B(1.4, 0.3, 0.34, K.Trim, 0, rr, bx);
  // cofano con la mascherina, le feritoie e i fari
  B(0.72, 0.62, 1.75, K.Paint, 0, 1.2, 0.98); B(0.6, 0.08, 1.7, K.Paint, 0, 1.54, 0.97); B(0.62, 0.56, 0.05, K.Trim, 0, 1.18, 1.87); B(0.5, 0.12, 0.3, K.Trim, 0, 0.72, 1.78);
  for (const s of [1, -1]) { out.add(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12), K.Head, at(s * 0.19, 1.34, 1.9, Math.PI / 2)); for (let i = 0; i < 4; i++) B(0.015, 0.05, 0.6, K.Trim, s * 0.365, 1.04 + i * 0.1, 1.15); B(0.02, 0.07, 1.3, K.Chrome, s * 0.366, 1.46, 0.95); }
  out.add(new THREE.CylinderGeometry(0.045, 0.045, 1, 8), K.Trim, at(0.24, 2.0, 1.2)); out.add(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 8), K.Trim, at(0.24, 1.85, 1.2));
  // pedana, cruscotto, volante, sedile
  B(1.15, 0.06, 1.25, K.Trim, 0, 0.82, -0.4); B(0.62, 0.5, 0.16, K.Paint, 0, 1.25, 0.06); B(0.5, 0.2, 0.03, K.Trim, 0, 1.42, -0.04, 0.3);
  out.add(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 6), K.Trim, at(0, 1.4, -0.14, -0.7)); out.add(new THREE.TorusGeometry(0.2, 0.018, 6, 18), K.Trim, at(0, 1.55, -0.27, 0.87));
  B(0.5, 0.12, 0.5, K.Trim, 0, 1.14, -0.82); B(0.5, 0.5, 0.1, K.Trim, 0, 1.42, -1.08, -0.12); B(0.3, 0.3, 0.3, K.Trim, 0, 0.95, -0.82);
  // parafanghi ad arco sulle ruote grandi
  for (const s of [1, -1]) {
    for (let i = 0; i < 5; i++) { const a = -0.45 + i * 0.42, R = rr + 0.1; B(rw + 0.1, 0.045, R * 0.45, K.Paint, s * rx, rr + Math.cos(a) * R, bx - Math.sin(a) * R + 0.0, -a); }
    B(0.04, 0.5, 0.9, K.Paint, s * (rx - rw / 2 - 0.05), 1.2, bx); B(0.12, 0.1, 0.05, K.Tail, s * 0.85, 1.4, -1.74); B(0.16, 0.06, 0.08, K.Trim, s * 0.85, 1.4, -1.69);
    for (const z of [-0.12, -1.42]) B(0.07, 1.42, 0.07, K.Trim, s * 0.56, 1.82, z);
    B(0.06, 0.06, 1.3, K.Trim, s * 0.56, 2.5, -0.77); B(0.18, 0.05, 0.3, K.Trim, s * 0.62, 0.55, -0.1);
  }
  B(1.32, 0.09, 1.6, K.Paint, 0, 2.57, -0.77); B(1.2, 0.05, 1.48, K.Paint, 0, 2.63, -0.77); B(0.4, 0.11, 0.02, K.Plate, 0, 0.98, -1.5); B(0.9, 0.08, 0.5, K.Trim, 0, 0.55, -1.6);
  return out.build();
}

/** disegni dei cerchi (razze: quante e quanto larghe) */
export const RIMS = [
  { name: 'Di serie', spokes: 5, w: 0.06 },
  { name: 'Sport a 6 razze', spokes: 6, w: 0.035 },
  { name: 'Multirazza', spokes: 10, w: 0.024 },
  { name: 'Turbina', spokes: 3, w: 0.12 },
  { name: 'Canale profondo', spokes: 8, w: 0.02, dish: true },
  { name: 'Acciaio', spokes: 0, w: 0, steel: true },
];
/** ruota (asse lungo x), larga 0,22 m: gomma, cerchio con razze sulle due facce */
function wheelGeometry(r: number, style = 0) {
  const out = new Mesh(), w = 0.22, st = RIMS[style] ?? RIMS[0];
  out.add(new THREE.CylinderGeometry(r, r, w, 20, 1, true), K.Tire, at(0, 0, 0, 0, 0, Math.PI / 2));
  for (const s of [1, -1]) {
    out.add(new THREE.RingGeometry(r * 0.66, r, 20), K.Tire, at(s * w / 2, 0, 0, 0, s * Math.PI / 2));
    const face = (dz: number) => at(s * (w / 2 - dz), 0, 0, 0, s * Math.PI / 2);
    if (st.steel) {
      // disco d'acciaio con i fori e il coprimozzo
      out.add(new THREE.CircleGeometry(r * 0.66, 18), K.Rim, face(0.02));
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; out.add(new THREE.CircleGeometry(0.03, 8), K.Tire, new THREE.Matrix4().makeRotationX(a).multiply(face(0.018)).multiply(at(0, r * 0.42, 0))); }
    } else {
      out.add(new THREE.CircleGeometry(r * 0.66, 16), K.Tire, face(0.045));
      if (st.dish) out.add(new THREE.RingGeometry(r * 0.5, r * 0.66, 20), K.Chrome, face(0.006));
      for (let k = 0; k < st.spokes; k++) {
        const a = (k / st.spokes) * Math.PI * 2, len = st.dish ? r * 0.32 : r * 0.56;
        out.add(box(0.025, len, st.w), K.Rim, new THREE.Matrix4().makeRotationX(a).multiply(at(s * (w / 2 - 0.012), len / 2 + 0.035, 0)));
      }
    }
    out.add(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 10), K.Chrome, at(s * (w / 2 - 0.005), 0, 0, 0, 0, Math.PI / 2));
  }
  return out.build();
}

/** pezzi aggiunti in officina: alettone (0 niente, 1 labbro, 2 ala, 3 ala da corsa) e minigonne */
export function carExtras(mo: CarModel, spoiler: number, skirts: boolean) {
  const out = new Mesh(), top = curve(mo.top), hwf = curve(mo.hw);
  const d = mo.L - 0.22, z = -mo.L / 2 + 0.22, y = top(d), hw = hwf(d);
  if (spoiler === 1) out.add(box(hw * 1.7, 0.04, 0.12), K.Paint, at(0, y + 0.02, z + 0.04, -0.25));
  if (spoiler >= 2) {
    const up = spoiler === 2 ? 0.14 : 0.3, wide = spoiler === 2 ? hw * 1.75 : hw * 1.95;
    for (const sx of [0.55, -0.55]) out.add(box(0.04, up, 0.08), spoiler === 2 ? K.Paint : K.Trim, at(sx * hw, y + up / 2, z + 0.02));
    out.add(box(wide, 0.03, spoiler === 2 ? 0.22 : 0.3), spoiler === 2 ? K.Paint : K.Trim, at(0, y + up + 0.015, z, 0.12));
    if (spoiler === 3) for (const sx of [1, -1]) out.add(box(0.015, 0.14, 0.34), K.Trim, at(sx * wide / 2, y + up, z));
  }
  if (skirts) {
    const a0 = mo.axles[0] + mo.r + 0.12, a1 = mo.axles[1] - mo.r - 0.12, b = curve(mo.bot)((a0 + a1) / 2);
    for (const sx of [1, -1]) out.add(box(0.06, 0.1, a1 - a0), K.Paint, at(sx * (hwf((a0 + a1) / 2) - 0.01), b + 0.05, mo.L / 2 - (a0 + a1) / 2));
  }
  return out.pos.length ? out.build() : null;
}

/** posizioni delle ruote in coordinate locali */
export function wheelSpots(mo: CarModel) {
  const out: { x: number; z: number; front: boolean; r: number; /** larghezza rispetto alla ruota normale */ k: number }[] = [];
  if (mo.tractor) {
    for (const [i, [x, r, w]] of [mo.tractor.front, mo.tractor.rear].entries()) for (const s of [1, -1]) out.push({ x: s * x, z: mo.L / 2 - mo.axles[i], front: i === 0, r, k: w / 0.22 });
    return out;
  }
  for (const [i, d] of mo.axles.entries()) {
    const x = curve(mo.hw)(d) - 0.1;
    for (const s of [1, -1]) out.push({ x: s * x, z: mo.L / 2 - d, front: i === 0, r: mo.r, k: 1 });
  }
  return out;
}

export const TRACTOR_RIM = 0xe0a81c;
const bodyCache = new Map<string, THREE.BufferGeometry>();
const wheelCache = new Map<string, THREE.BufferGeometry>();
const fullCache = new Map<string, THREE.BufferGeometry>();
export function carBody(mo: CarModel) {
  let g = bodyCache.get(mo.id);
  if (!g) bodyCache.set(mo.id, (g = mo.tractor ? tractorGeometry(mo) : bodyGeometry(mo)));
  return g;
}
export function carWheel(r: number, style = 0) {
  const key = `${r}|${style}`;
  let g = wheelCache.get(key);
  if (!g) wheelCache.set(key, (g = wheelGeometry(r, style)));
  return g;
}
/** ruota semplice per le auto lontane: gomma e cerchio, senza razze */
export function carWheelFar(r: number) {
  const w = 0.22, out = new Mesh();
  out.add(new THREE.CylinderGeometry(r, r, w, 12, 1, true), K.Tire, at(0, 0, 0, 0, 0, Math.PI / 2));
  for (const s of [1, -1]) {
    out.add(new THREE.RingGeometry(r * 0.62, r, 12), K.Tire, at(s * w / 2, 0, 0, 0, s * Math.PI / 2));
    out.add(new THREE.CircleGeometry(r * 0.62, 10), K.Rim, at(s * (w / 2 - 0.01), 0, 0, 0, s * Math.PI / 2));
  }
  return out.build();
}
/** carrozzeria con le ruote, in un pezzo solo (auto parcheggiate) */
export function carFull(mo: CarModel) {
  let g = fullCache.get(mo.id);
  if (!g) {
    const parts = [carBody(mo)];
    for (const w of wheelSpots(mo)) {
      const q = carWheel(w.r, mo.tractor ? 5 : 0).clone().applyMatrix4(at(w.x, w.r, w.z, 0, w.x < 0 ? Math.PI : 0).scale(new THREE.Vector3(w.k, 1, 1)));
      if (mo.tractor) { const c = q.getAttribute('cb'), y = new THREE.Color(TRACTOR_RIM); for (let i = 0; i < c.count; i++) if (c.getW(i) === K.Rim) c.setXYZW(i, y.r, y.g, y.b, K.Plate); } // cerchi gialli: colore proprio, non quello comune
      parts.push(q);
    }
    fullCache.set(mo.id, (g = mergeGeometries(parts, false)!));
  }
  return g;
}

/**
 * Materiale delle auto: un solo materiale per vernice, vetri, plastiche, cromature, fari.
 * La vernice viene da uPaint (auto singola) o dal colore per istanza (auto parcheggiate).
 */
/** aspetto modificabile in officina: finitura della vernice, strisce, vetri, fari, cerchi */
export interface CarLook {
  finish: THREE.Vector2; // ruvidità, metallo della vernice
  stripe: THREE.Vector4; // colore, mezza larghezza (0 = niente)
  tint: { value: number }; // vetri: 0 chiari, 1 neri
  head: THREE.Color; // luce dei fari
  rim: THREE.Color; // colore dei cerchi
  on: { value: number }; // 1: luci accese quando fa buio
  rimInst: { value: number }; // 1: il colore dei cerchi arriva per istanza (ruote in instancing)
}
export function carMaterial(paint = new THREE.Color(1, 1, 1)) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 });
  const uPaint = { value: paint };
  const look: CarLook = { finish: new THREE.Vector2(0.32, 0.35), stripe: new THREE.Vector4(1, 1, 1, 0), tint: { value: 0.45 }, head: new THREE.Color(0.25, 0.25, 0.22), rim: new THREE.Color(...KC[K.Rim]), rimInst: { value: 0 }, on: { value: 0 } };
  m.userData.paint = uPaint;
  m.userData.look = look;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPaint = uPaint;
    sh.uniforms.uFinish = { value: look.finish }; sh.uniforms.uStripe = { value: look.stripe };
    sh.uniforms.uGlass = look.tint; sh.uniforms.uHead = { value: look.head }; sh.uniforms.uRim = { value: look.rim }; sh.uniforms.uRimInst = look.rimInst; sh.uniforms.uOn = look.on;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 cb;\nvarying vec4 vCb;\nvarying vec3 vTint;\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCb = cb; vTint = vec3(1.0); vLocal = position;
        #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor.rgb;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPaint;\nuniform vec2 uFinish;\nuniform vec4 uStripe;\nuniform float uGlass;\nuniform vec3 uHead;\nuniform vec3 uRim;\nuniform float uRimInst;\nuniform float uOn;\nvarying vec4 vCb;\nvarying vec3 vTint;\nvarying vec3 vLocal;')
      .replace('#include <color_fragment>', `
        float kind = floor(vCb.w + 0.5);
        diffuseColor.rgb = kind < 0.5 ? uPaint * vTint : vCb.rgb;
        // strisce doppie lungo cofano, tetto e baule
        if (kind < 0.5 && uStripe.w > 0.0 && vLocal.y > 0.6 && abs(vLocal.x) > 0.05 && abs(vLocal.x) < 0.05 + uStripe.w) diffuseColor.rgb = uStripe.rgb;
        if (kind > 0.5 && kind < 1.5) diffuseColor.rgb = mix(vec3(0.11, 0.14, 0.17), vec3(0.008), uGlass);
        if (kind > 6.5 && kind < 7.5) diffuseColor.rgb = uRim * mix(vec3(1.0), vTint, uRimInst);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = kind < 0.5 ? uFinish.x : kind < 1.5 ? 0.04 : kind < 2.5 ? 0.75 : kind < 3.5 ? 0.18 : kind < 5.5 ? 0.15 : kind < 6.5 ? 0.92 : kind < 7.5 ? 0.3 : 0.6;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = kind < 0.5 ? uFinish.y : kind < 1.5 ? 0.5 : (kind > 2.5 && kind < 3.5) || (kind > 6.5 && kind < 7.5) ? 1.0 : 0.0;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (kind > 3.5 && kind < 4.5) totalEmissiveRadiance += uHead * (1.0 + uOn * gtmSky[0].w * 14.0);
        if (kind > 4.5 && kind < 5.5) totalEmissiveRadiance += vec3(0.3, 0.0, 0.0) * (1.0 + uOn * gtmSky[0].w * 4.0);`);
  };
  m.customProgramCacheKey = () => 'auto';
  return m;
}
