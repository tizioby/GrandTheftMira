// Modelli delle auto, costruiti dal codice (niente file): forme in bodies.ts (una per auto vera), costruttore in shell.ts.
// Qui: nomi (inventati), guida, colori, ruote, pezzi dell'officina e materiale.
// Assi locali: +z davanti, +x a sinistra (posto di guida), y in alto, ruote appoggiate a y = 0.
// Ogni vertice porta "cb" = (colore, tipo): il tipo sceglie vernice (colore dell'auto), vetro, plastica, cromo, fari...
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BODIES } from './bodies';
import { K, KC, Mesh, R, Shell, at, box, curve, type Spec } from './shell';

export interface CarModel {
  id: string; name: string;
  L: number; W: number; r: number;
  /** distanza dal muso degli assi */
  axles: [number, number];
  /** forma della carrozzeria */
  spec: Spec;
  /** tetto: dove comincia e dove finisce (distanza dal muso) */
  roof: [number, number];
  /** cerchi di serie: numero in STOCK */
  rim: number;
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
  /** esclusiva: solo in regalo da una missione secondaria (niente traffico, parcheggi e concessionaria) */
  only?: boolean;
  /** cerchi di serie di un colore suo */
  rimPaint?: number;
  /** trattore: carrozzeria a parte e ruote di due misure (raggio e larghezza), cerchi gialli */
  tractor?: { front: [number, number, number]; rear: [number, number, number] };
}

const SOBER = [0xf2f2f0, 0x1c1d21, 0x9aa1a8, 0x2c4a78, 0x7a1f22, 0xd9d0bd, 0x3d5a40, 0x5b6470];
const WORK = [0xf2f2f0, 0xf2f2f0, 0xd5d8dc, 0x2e86c1, 0xb03a2e, 0x7f8c8d];

/** come si guida ogni tipo di carrozzeria (i modelli possono cambiarlo) */
interface Feel { grip: number; steerK: number; brake: number; mass: number }
const CITY: Feel = { grip: 1.0, steerK: 1.2, brake: 0.9, mass: 950 }, HATCH: Feel = { grip: 1.05, steerK: 1.1, brake: 1.0, mass: 1200 };
const SEDAN: Feel = { grip: 1.0, steerK: 1.0, brake: 1.05, mass: 1450 }, WAGON: Feel = { grip: 0.97, steerK: 0.95, brake: 1.0, mass: 1550 };
const SUV: Feel = { grip: 0.85, steerK: 0.85, brake: 0.95, mass: 1900 }, COUPE: Feel = { grip: 1.3, steerK: 1.1, brake: 1.3, mass: 1350 };
const MPV: Feel = { grip: 0.88, steerK: 0.88, brake: 0.9, mass: 1700 }, VAN: Feel = { grip: 0.78, steerK: 0.8, brake: 0.8, mass: 2200 };
/** un modello: power e vmax sono rispetto alla berlina; rim = cerchi di serie */
function model(id: string, name: string, base: Feel, power: number, vmax: number, paints: number[], m: { rim?: number; feel?: Partial<Feel>; spec?: Spec } = {}): CarModel {
  const spec = m.spec ?? BODIES[id], { L, W, H, r, ax, cab } = spec, roof: [number, number] = [curve(cab.f)(1), curve(cab.r)(1)];
  // la testa di Santiago seduto (1,46 m sopra il sedile e 40 cm più indietro) deve restare sotto il tetto
  const head = roof[0] + Math.min(0.32, (roof[1] - roof[0]) * 0.5);
  return { id, name, power, vmax, paints, ...base, ...m.feel, L, W, r, axles: ax, spec, roof, rim: m.rim ?? 0, seat: [Math.min(W * 0.2, cab.w[1] - 0.22), Math.min(0.42, H - 1.58), L / 2 - head + 0.4] };
}

export const MODELS: CarModel[] = [
  // utilitarie
  model('pulce', 'Ardea Pulce', CITY, 0.8, 0.82, [0xf1e9d2, 0x9fd0d8, 0xc0392b, 0xf4f4f2, 0xb9d6b0, 0x2c3e50], { rim: 1, feel: { mass: 900 } }),
  model('pulce-x', 'Ardea Pulce Cross', CITY, 0.82, 0.82, [0x4f6b3c, 0xf2f2ee, 0xb9352a, 0xd9cba0, 0x3a5f8a], { rim: 5, feel: { grip: 0.92, mass: 1000 } }),
  model('gemma', 'Velia Gemma', CITY, 0.85, 0.85, [0xa31621, 0x1f4a35, 0x1f3f7a, 0xe0b81f, 0x2a2c30], { rim: 2, feel: { brake: 0.95 } }),
  model('grillo', 'Nembo Grillo', CITY, 0.75, 0.8, [0xf1c40f, 0xf4f4f2, 0xc0392b, 0x1d1e22, 0xe67e22], { rim: 3, feel: { mass: 880, steerK: 1.25 } }),
  // compatte
  model('onda', 'Velia Onda', HATCH, 0.95, 0.95, SOBER, { rim: 4, feel: { mass: 1150 } }),
  model('vento', 'Ardea Vento', HATCH, 1, 0.97, [0xc0392b, 0xe8e2d0, 0x2c5f9a, 0x9aa1a8, 0xf1c40f, 0x1c1d21], { rim: 3 }),
  model('lampo', 'Nembo Lampo', HATCH, 1.25, 1.1, [0xb01020, 0xf2f2f0, 0x14235a, 0xe3b51c, 0x111111], { rim: 6, feel: { grip: 1.2, brake: 1.15, mass: 1250 } }),
  model('rondine', 'Brenta Rondine', HATCH, 0.95, 0.95, [0x8fc0c4, 0xefe6cb, 0xb23a2c, 0x5c7f5a, 0x2b2d33, 0xe9b23a], { rim: 7, feel: { grip: 1.0, mass: 1180 } }),
  // berline
  model('corsa', 'Ardea Corsa', SEDAN, 1, 1, [0xb01c22, 0x1c1d21, 0xc9ccd0, 0xf2f2f0, 0x24427a, 0x2f4a3a], { rim: 6 }),
  model('aurea', 'Velia Aurea', SEDAN, 1.1, 1.05, [0x9c1019, 0x1c1d21, 0x7b8086, 0xf2f2f0, 0x1d3a6a], { rim: 8, feel: { grip: 1.05, mass: 1500 } }),
  model('console', 'Torva Console', SEDAN, 1.05, 1.02, SOBER, { rim: 2, feel: { mass: 1520, steerK: 0.95 } }),
  model('prefetto', 'Nembo Prefetto', SEDAN, 1.2, 1.1, [0x111111, 0x1c1d21, 0x9aa1a8, 0x2b2b3a], { rim: 2, feel: { grip: 1.05, brake: 1.15, mass: 1750 } }),
  model('doge', 'Brenta Doge', SEDAN, 1.3, 1.15, [0x16284f, 0x111111, 0x6b1a22, 0xe9e9e6, 0x5a5f66], { rim: 9, feel: { grip: 1.15, brake: 1.2, mass: 1480 } }),
  // station wagon
  model('sirio', 'Velia Sirio Station', WAGON, 0.95, 0.95, [0x7a1f22, 0xe9e2cc, 0x3f5a78, 0x5d6b4a, 0xa9adb0], { rim: 5 }),
  model('viaggio', 'Ardea Viaggio', WAGON, 0.95, 0.95, SOBER, { rim: 4, feel: { mass: 1500 } }),
  model('carovana', 'Torva Carovana', WAGON, 1, 0.97, [0x6b7076, 0x1a1b1e, 0xf0f0ee, 0x1d3f7a, 0x8c1a1f], { rim: 9, feel: { mass: 1600, steerK: 0.92 } }),
  // fuoristrada
  model('lince', 'Torva Lince', SUV, 1.05, 0.92, [0x5a6b3a, 0xb8322a, 0xd8a81f, 0xf0f0ec, 0x2a2c30, 0xc7b08a], { rim: 8 }),
  model('orso', 'Nembo Orso', SUV, 1.1, 0.92, [0x17181b, 0xf0f0ee, 0x3c4a34, 0x74797f, 0x5a1a20], { rim: 9, feel: { grip: 0.8, mass: 2300, steerK: 0.8 } }),
  model('volpe', 'Velia Volpe', SUV, 0.95, 0.9, [0xf0f0ec, 0xa52a20, 0x8d9298, 0x2f5d8a, 0xe08a2a], { rim: 8, feel: { grip: 0.9, mass: 1600, steerK: 0.95 } }),
  model('lupo', 'Brenta Lupo', SUV, 1.3, 1.05, [0x1d4f8c, 0xf0f0ee, 0x1a1b1e, 0x8e2a20, 0x6d7278], { rim: 9, feel: { grip: 1.0, brake: 1.15, mass: 2050 } }),
  // sportive
  model('saetta', 'Brenta Saetta', COUPE, 1.45, 1.25, [0x8d9298, 0xb3161b, 0x1f3f8c, 0x111111, 0xf2f2f0], { rim: 6 }),
  model('fulmine', 'Brenta Fulmine', COUPE, 1.6, 1.35, [0xf2f2f0, 0xc8102e, 0x1c1d21, 0xe6b80f, 0x1f4e8c], { rim: 9, feel: { grip: 1.42, brake: 1.4, mass: 1400 } }),
  model('stella', 'Velia Stella', COUPE, 1.3, 1.18, [0xc8102e, 0xf0b400, 0x1c3f8a, 0x111111, 0xf2f2f0, 0xe0621a], { rim: 6, feel: { grip: 1.22, steerK: 1.18, mass: 1250 } }),
  // monovolume
  model('nido', 'Ardea Nido', MPV, 0.85, 0.88, [0x3f7f8c, 0xd8c23a, 0xa9adb0, 0x7a2430, 0x4a6a3a], { rim: 5 }),
  model('tribu', 'Nembo Tribù', MPV, 0.9, 0.9, [0xb8322a, 0x3f8f9a, 0x4a7a4a, 0xe08a2a, 0x2f5a94], { rim: 7, feel: { mass: 1800 } }),
  // furgoni
  model('mulo', 'Torva Mulo', VAN, 0.75, 0.75, WORK, { rim: 5 }),
  model('facchino', 'Nembo Facchino', VAN, 0.72, 0.72, WORK, { rim: 5, feel: { mass: 2000, steerK: 0.85 } }),
  // supercar
  model('nove', 'Kessler Nove', COUPE, 1.68, 1.38, [0xd9dadc, 0xb3161b, 0xf0c419, 0x1a1b1e, 0x2a6fb0, 0x5a5f66], { rim: 1, feel: { grip: 1.48, brake: 1.45, steerK: 1.15, mass: 1480 } }),
  model('uragano', 'Zanin Uragano', COUPE, 1.85, 1.5, [0x8fc31f, 0xe8a20c, 0xe0571a, 0xf2f2f0, 0x141416, 0x5a2a8a], { rim: 9, feel: { grip: 1.52, brake: 1.5, mass: 1520 } }),
  model('corsara', 'Corsini Corsara', COUPE, 1.8, 1.48, [0xc4000c, 0xc4000c, 0xe9b800, 0x141416, 0xf2f2f0], { rim: 6, feel: { grip: 1.55, brake: 1.5, steerK: 1.14, mass: 1430 } }),
];

/** auto di servizio: fuori da MODELS, così non nascono nel traffico e nei parcheggi */
export const POLICE_CAR: CarModel = { ...model('pattuglia', 'Velia Aurea Polizia', SEDAN, 1.25, 1.08, [0x1b4f9c], { rim: 8, feel: { grip: 1.2, brake: 1.25, mass: 1700 } }), police: true };
export const POLICE_VAN: CarModel = { ...model('blindato', 'Torva Mulo Polizia', VAN, 1.0, 0.92, [0x16305c], { rim: 5, feel: { grip: 1.0, brake: 1.15, mass: 2900 } }), police: true };
/** trattore: fuori da MODELS (niente traffico né parcheggi), si trova solo in campagna (country.ts). Ruote: mezza carreggiata, raggio, larghezza */
export const TRACTOR: CarModel = { ...model('trattore', 'Brenta Bue 70', CITY, 0.32, 0.3, [0xb8322a, 0x2d6b3a, 0x2c5f9a], { spec: { ...BODIES.pulce, L: 3.9, W: 2.1, r: 0.8, ax: [0.72, 2.95] }, feel: { grip: 0.85, steerK: 1.5, brake: 0.55, mass: 3200 } }), seat: [0, 0.78, -0.72], tractor: { front: [0.72, 0.48, 0.3], rear: [0.82, 0.8, 0.46] } };
/** tutto ciò che si può trovare fermo e rubare (l'indice è salvato in Props.cars) */
export const PARKED: CarModel[] = [...MODELS, TRACTOR];
/** pezzi in più disegnati sopra la carrozzeria di partenza */
const over = (id: string, draw: (b: Shell) => void, more: Partial<Spec> = {}): Spec => ({ ...BODIES[id], ...more, draw: (b) => { BODIES[id].draw?.(b); draw(b); } });
const IVORY: [number, number, number] = [0.84, 0.76, 0.58], WOOD: [number, number, number] = [0.3, 0.13, 0.04], LEATHER: [number, number, number] = [0.22, 0.07, 0.03], GOLD: [number, number, number] = [0.72, 0.42, 0.08];
/** esclusive: le regalano le missioni secondarie e non si trovano altrove */
export const EXCLUSIVE: CarModel[] = [
  // La Rondine di Aldo: due colori, portapacchi di legno con le valigie, fari antinebbia e fascia cromata
  { ...model('rondine-aldo', 'La Rondine di Aldo', HATCH, 1.2, 1.1, [0x8fc0c4], { rim: 7, feel: { grip: 1.18, brake: 1.12, mass: 1120 }, spec: over('rondine', (b) => {
    b.cabin(K.Gloss, IVORY); b.side(K.Chrome, R(0.5, 0.86, 3.5, 0.878));
    for (const x of [0.46, 0.23]) b.b(K.Gloss, 0.05, 0.03, 1.15, x, 1.6, 2.2, 0, 0, 0, WOOD); b.b(K.Gloss, 0.05, 0.03, 1.15, 0, 1.6, 2.2, 0, 0, 0, WOOD);
    for (const d of [1.68, 2.72]) { b.b(K.Chrome, 1.02, 0.03, 0.03, 0, 1.575, d); b.b(K.Chrome, 0.025, 0.13, 0.025, 0.47, 1.51, d); }
    b.b(K.Chrome, 0.02, 0.02, 1.15, 0.52, 1.68, 2.2); for (const d of [1.66, 2.74]) b.b(K.Chrome, 1.04, 0.02, 0.02, 0, 1.68, d);
    b.one(box(0.78, 0.2, 0.46), K.Gloss, 0, 1.715, 1.98, 0, 0, 0, LEATHER); b.one(box(0.6, 0.17, 0.4), K.Gloss, 0.06, 1.7, 2.46, 0, 0.12, 0, [0.42, 0.27, 0.12]);
    for (const x of [-0.24, 0.24]) b.one(box(0.05, 0.21, 0.47), K.Gloss, x, 1.716, 1.98, 0, 0, 0, IVORY); b.one(box(0.14, 0.03, 0.03), K.Chrome, 0, 1.73, 1.74);
    b.two(() => new THREE.CylinderGeometry(0.075, 0.06, 0.07, 14).rotateX(Math.PI / 2), K.Chrome, 0.34, 0.54, -0.07); b.two(() => new THREE.CylinderGeometry(0.063, 0.063, 0.012, 14).rotateX(Math.PI / 2), K.Head, 0.34, 0.54, -0.11);
  }) }), only: true },
  // La Corsara di Rocco: da gara, strisce avorio, alettone alto, lama davanti, minigonne, cerchi d'oro
  { ...model('corsara-rocco', 'Corsara di Rocco', COUPE, 1.85, 1.5, [0xc4000c], { rim: 9, feel: { grip: 1.66, brake: 1.6, steerK: 1.18, mass: 1340 }, spec: over('corsara', (b) => {
    const s = [R(0, 0.09, 4.7, 0.27)]; b.cut('top', K.Gloss, s, IVORY, (k) => k === K.Paint); b.cut('roof', K.Gloss, s, IVORY, (k) => k === K.Paint);
    b.cut('side', K.Gloss, [R(1.5, 0.24, 3.2, 0.29)], IVORY, (k) => k === K.Paint);
    b.b(K.Trim, 1.2, 0.02, 0.3, 0, 0.13, 0.1); b.b(K.Trim, 0.5, 0.02, 0.3, 0.72, 0.13, 0.28, 0, 0.5); b.b(K.Trim, 0.07, 0.035, 1.75, 0.96, 0.15, 2.38);
    b.two(() => box(0.24, 0.02, 0.1), K.Trim, 0.84, 0.36, 0.24, 0.25, 0.4);
    b.one(box(0.34, 0.14, 0.62), K.Paint, 0, 1.235, 2.55, 0.08); b.one(box(0.28, 0.09, 0.02), K.Trim, 0, 1.235, 2.235);
    b.two(() => new THREE.CylinderGeometry(0.07, 0.07, 0.03, 14).rotateX(Math.PI / 2), K.Head, 0.2, 0.42, 0.01);
  }, { wing: (b) => { b.b(K.Trim, 1.76, 0.035, 0.34, 0, 1.36, 4.38, -0.12); b.b(K.Trim, 0.03, 0.42, 0.2, 0.52, 1.15, 4.3, -0.15); b.b(K.Paint, 0.025, 0.2, 0.42, 0.89, 1.34, 4.38); b.b(K.Gloss, 1.76, 0.012, 0.05, 0, 1.385, 4.53, -0.12, 0, 0, IVORY); } }) }), only: true, rimPaint: 0xd9a326 },
  // Il Bue di Bepi: corna, doppio scarico cromato, fari sul tettuccio
  { ...TRACTOR, id: 'bue-bepi', name: 'Il Bue di Bepi', power: 0.42, vmax: 0.37, grip: 0.95, paints: [0xb8322a], only: true },
];
export const modelById = (id: string) => [...PARKED, ...EXCLUSIVE, POLICE_CAR, POLICE_VAN].find((m) => m.id === id);

/** cerchi di serie: larghezza delle razze, quante, doppie, disco pieno, coppa */
interface Rim { spokes: number; w: number; dish?: boolean; steel?: boolean; twin?: number; cap?: boolean }
const STOCK: Rim[] = [
  { spokes: 5, w: 0.06 }, { spokes: 5, w: 0.075 }, { spokes: 10, w: 0.026 }, { spokes: 4, w: 0.09 }, { spokes: 5, w: 0.028, twin: 0.13 },
  { spokes: 0, w: 0, steel: true }, { spokes: 5, w: 0.05, dish: true }, { spokes: 0, w: 0, cap: true }, { spokes: 5, w: 0.022, twin: 0.2 }, { spokes: 10, w: 0.018, twin: 0.09 },
];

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
  if (mo.only) {
    const O = (g: THREE.BufferGeometry, k: K, m: THREE.Matrix4, c?: [number, number, number]) => out.add(g, k, m, false, c ?? KC[k]);
    for (const s of [1, -1]) {
      // corna sulla mascherina: tre pezzi che si chiudono in punta
      O(new THREE.CylinderGeometry(0.062, 0.075, 0.3, 10), K.Gloss, at(s * 0.24, 1.66, 1.78, 0, 0, -s * 1.35), IVORY); O(new THREE.CylinderGeometry(0.042, 0.062, 0.26, 10), K.Gloss, at(s * 0.45, 1.76, 1.79, 0, 0, -s * 0.75), IVORY); O(new THREE.ConeGeometry(0.042, 0.26, 10), K.Gloss, at(s * 0.54, 1.97, 1.8, 0, 0, -s * 0.05), IVORY);
      // scarichi cromati alti
      O(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 12), K.Chrome, at(s * 0.45, 2.02, 0.42)); O(new THREE.CylinderGeometry(0.075, 0.06, 0.22, 12), K.Chrome, at(s * 0.45, 2.85, 0.4, -0.2)); O(new THREE.CylinderGeometry(0.085, 0.085, 0.5, 12), K.Trim, at(s * 0.45, 1.75, 0.42));
      B(0.012, 0.05, 1.6, K.Gloss, s * 0.367, 1.38, 0.95); O(box(0.014, 0.05, 1.62), K.Gloss, at(s * 0.37, 1.0, 0.98), GOLD); O(box(0.015, 0.34, 0.7), K.Gloss, at(s * (rx - rw / 2 - 0.075), 1.24, bx), GOLD);
    }
    O(new THREE.SphereGeometry(0.11, 12, 8), K.Gloss, at(0, 1.64, 1.77), LEATHER); O(new THREE.TorusGeometry(0.075, 0.014, 6, 16), K.Chrome, at(0, 1.02, 1.93));
    B(1.05, 0.05, 0.06, K.Chrome, 0, 2.7, -0.02); for (let i = 0; i < 4; i++) { const x = -0.42 + i * 0.28; O(new THREE.CylinderGeometry(0.085, 0.07, 0.09, 12), K.Chrome, at(x, 2.78, 0, Math.PI / 2)); O(new THREE.CylinderGeometry(0.072, 0.072, 0.012, 12), K.Head, at(x, 2.78, 0.05, Math.PI / 2)); }
    for (const y of [0.55, 0.78]) B(0.95, 0.05, 0.05, K.Chrome, 0, y, 2.06); for (const s of [1, -1]) B(0.05, 0.4, 0.05, K.Chrome, s * 0.4, 0.66, 2.05);
  }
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
/** disegno dei cerchi di un'auto: quelli montati in officina o quelli di serie */
export const rimStyle = (mo: CarModel, mod = 0) => mod || 10 + mo.rim;
/** ruota (asse lungo x), larga 0,22 m: gomma, cerchio con razze sulle due facce */
function wheelGeometry(r: number, style = 0) {
  const out = new Mesh(), w = 0.22, st: Rim = style >= 10 ? STOCK[style - 10] : RIMS[style] ?? RIMS[0], q = st.steel || st.cap ? 0.66 : 0.78;
  out.add(new THREE.CylinderGeometry(r, r, w, 20, 1, true), K.Tire, at(0, 0, 0, 0, 0, Math.PI / 2));
  for (const s of [1, -1]) {
    out.add(new THREE.RingGeometry(r * q, r, 20), K.Tire, at(s * w / 2, 0, 0, 0, s * Math.PI / 2));
    const face = (dz: number) => at(s * (w / 2 - dz), 0, 0, 0, s * Math.PI / 2);
    // cerchio a filo gomma
    if (!st.steel && !st.cap) out.add(new THREE.RingGeometry(r * (q - 0.07), r * (q + 0.02), 20), K.Rim, face(-0.002));
    if (st.cap) { // disco pieno con la coppa cromata
      out.add(new THREE.CircleGeometry(r * 0.66, 18), K.Rim, face(0.02));
      out.add(new THREE.SphereGeometry(r * 0.42, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.18, 1).rotateZ(-s * Math.PI / 2), K.Chrome, at(s * (w / 2 - 0.02), 0, 0));
    } else if (st.steel) {
      // disco d'acciaio con i fori e il coprimozzo
      out.add(new THREE.CircleGeometry(r * 0.66, 18), K.Rim, face(0.02));
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; out.add(new THREE.CircleGeometry(0.03, 8), K.Tire, new THREE.Matrix4().makeRotationX(a).multiply(face(0.018)).multiply(at(0, r * 0.42, 0))); }
    } else {
      out.add(new THREE.CircleGeometry(r * q, 16), K.Tire, face(0.045));
      if (st.dish) out.add(new THREE.RingGeometry(r * 0.6, r * q, 20), K.Chrome, face(0.006));
      for (let k = 0; k < st.spokes; k++) {
        const len = r * (st.dish ? 0.48 : q - 0.07);
        for (const e of st.twin ? [-st.twin, st.twin] : [0]) { const a = (k / st.spokes) * Math.PI * 2 + e; out.add(box(0.025, len, st.w), K.Rim, new THREE.Matrix4().makeRotationX(a).multiply(at(s * (w / 2 - 0.012), len / 2 + 0.035, 0))); }
      }
    }
    out.add(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 10), K.Chrome, at(s * (w / 2 - 0.005), 0, 0, 0, 0, Math.PI / 2));
  }
  return out.build();
}

/** pezzi aggiunti in officina: alettone (0 niente, 1 labbro, 2 ala, 3 ala da corsa) e minigonne */
export function carExtras(mo: CarModel, spoiler: number, skirts: boolean) {
  const out = new Mesh(), sh = new Shell(mo.spec), hwf = (d: number) => sh.half(d);
  const d = mo.L - 0.22, z = -mo.L / 2 + 0.22, y = sh.topAt(d), hw = hwf(d) * (y > sh.s.H - 0.35 ? 0.72 : 0.94);
  if (spoiler === 1) out.add(box(hw * 1.7, 0.04, 0.12), K.Paint, at(0, y + 0.02, z + 0.04, -0.25));
  if (spoiler >= 2) {
    const up = spoiler === 2 ? 0.14 : 0.3, wide = spoiler === 2 ? hw * 1.75 : hw * 1.95;
    for (const sx of [0.55, -0.55]) out.add(box(0.04, up, 0.08), spoiler === 2 ? K.Paint : K.Trim, at(sx * hw, y + up / 2, z + 0.02));
    out.add(box(wide, 0.03, spoiler === 2 ? 0.22 : 0.3), spoiler === 2 ? K.Paint : K.Trim, at(0, y + up + 0.015, z, 0.12));
    if (spoiler === 3) for (const sx of [1, -1]) out.add(box(0.015, 0.14, 0.34), K.Trim, at(sx * wide / 2, y + up, z));
  }
  if (skirts) {
    const a0 = mo.axles[0] + mo.r + 0.12, a1 = mo.axles[1] - mo.r - 0.12, b = sh.bottom((a0 + a1) / 2);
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
    const x = new Shell(mo.spec).half(d) - 0.115 + (mo.spec.out ?? 0);
    for (const s of [1, -1]) out.push({ x: s * x, z: mo.L / 2 - d, front: i === 0, r: mo.r, k: 1 });
  }
  return out;
}

export const TRACTOR_RIM = 0xe0a81c;
const bodyCache = new Map<string, THREE.BufferGeometry>();
const wheelCache = new Map<string, THREE.BufferGeometry>();
const fullCache = new Map<string, THREE.BufferGeometry>();
/** carrozzeria senza ruote (wing: con l'alettone di serie, se c'è) */
export function carBody(mo: CarModel, wing = true) {
  const key = wing || !mo.spec.wing ? mo.id : mo.id + '-';
  let g = bodyCache.get(key);
  if (!g) bodyCache.set(key, (g = mo.tractor ? tractorGeometry(mo) : new Shell(mo.spec).finish(wing)));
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
    out.add(new THREE.RingGeometry(r * 0.72, r, 12), K.Tire, at(s * w / 2, 0, 0, 0, s * Math.PI / 2));
    out.add(new THREE.CircleGeometry(r * 0.72, 10), K.Rim, at(s * (w / 2 - 0.01), 0, 0, 0, s * Math.PI / 2));
  }
  return out.build();
}
/** carrozzeria con le ruote, in un pezzo solo (auto parcheggiate) */
export function carFull(mo: CarModel) {
  let g = fullCache.get(mo.id);
  if (!g) {
    const parts = [carBody(mo)];
    for (const w of wheelSpots(mo)) {
      const q = carWheel(w.r, mo.tractor ? 5 : rimStyle(mo)).clone().applyMatrix4(at(w.x, w.r, w.z, 0, w.x < 0 ? Math.PI : 0).scale(new THREE.Vector3(w.k, 1, 1)));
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
        roughnessFactor = kind < 0.5 ? uFinish.x : kind < 1.5 ? 0.04 : kind < 2.5 ? 0.75 : kind < 3.5 ? 0.18 : kind < 5.5 ? 0.15 : kind < 6.5 ? 0.92 : kind < 7.5 ? 0.3 : kind < 8.5 ? 0.6 : 0.22;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = kind < 0.5 ? uFinish.y : kind < 1.5 ? 0.5 : (kind > 2.5 && kind < 3.5) || (kind > 6.5 && kind < 7.5) ? 1.0 : 0.0;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (kind > 3.5 && kind < 4.5) totalEmissiveRadiance += uHead * (1.0 + uOn * gtmSky[0].w * 14.0);
        if (kind > 4.5 && kind < 5.5) totalEmissiveRadiance += vec3(0.3, 0.0, 0.0) * (1.0 + uOn * gtmSky[0].w * 4.0);`);
  };
  m.customProgramCacheKey = () => 'auto';
  return m;
}
