// Modifiche dell'auto fatte in officina: aspetto (vernice, finitura, strisce, cerchi, vetri, assetto, alettone,
// minigonne, fari, neon) e prestazioni (motore, turbo, freni, gomme). Ogni voce ha le sue scelte con un prezzo.
import { RIMS } from './models';

export interface Mods {
  paint: number; finish: number; stripe: number; stripeColor: number;
  rim: number; rimColor: number; tint: number; height: number;
  spoiler: number; skirts: number; head: number; neon: number;
  engine: number; turbo: number; brakes: number; tyres: number;
}
export const NO_MODS = (paint: number): Mods => ({
  paint, finish: 0, stripe: 0, stripeColor: 0, rim: 0, rimColor: 0, tint: 0, height: 1,
  spoiler: 0, skirts: 0, head: 0, neon: 0, engine: 0, turbo: 0, brakes: 0, tyres: 0,
});

export const PAINTS = [
  { n: 'Bianco ghiaccio', c: 0xeeeeea }, { n: 'Nero notte', c: 0x111214 }, { n: 'Argento', c: 0xa9adb3 }, { n: 'Grigio canna di fucile', c: 0x4b4f55 },
  { n: 'Rosso corsa', c: 0xb3161b }, { n: 'Bordeaux', c: 0x5e1420 }, { n: 'Arancio', c: 0xe0621a }, { n: 'Giallo', c: 0xf0c419 },
  { n: 'Verde bosco', c: 0x1f4a2c }, { n: 'Verde acido', c: 0x7fc41a }, { n: 'Blu laguna', c: 0x1d5c8c }, { n: 'Blu notte', c: 0x14213d },
  { n: 'Azzurro', c: 0x6fb6e0 }, { n: 'Viola', c: 0x5a2a7a }, { n: 'Rosa', c: 0xe07aa8 }, { n: 'Sabbia', c: 0xc7b08a },
];
export const FINISHES = [
  { n: 'Lucida', r: 0.32, m: 0.35 }, { n: 'Metallizzata', r: 0.22, m: 0.75 }, { n: 'Perlata', r: 0.15, m: 0.55 },
  { n: 'Opaca', r: 0.78, m: 0.1 }, { n: 'Cromata', r: 0.05, m: 1 },
];
const COLORS = [
  { n: 'Bianco', c: 0xf2f2f2 }, { n: 'Nero', c: 0x111111 }, { n: 'Rosso', c: 0xc0161c }, { n: 'Giallo', c: 0xf0c419 },
  { n: 'Blu', c: 0x1d5cc0 }, { n: 'Verde', c: 0x2fae4a }, { n: 'Oro', c: 0xc9a24a }, { n: 'Argento', c: 0xb8bcc2 },
];
const RIM_COLORS = [{ n: 'Argento', c: 0x9fa4aa }, { n: 'Nero', c: 0x16171a }, { n: 'Grafite', c: 0x3a3d42 }, { n: 'Oro', c: 0xc9a24a }, { n: 'Bianco', c: 0xeeeeee }, { n: 'Rosso', c: 0xc0161c }, { n: 'Bronzo', c: 0x8a5a2b }];
export const NEONS = [{ n: 'Niente', c: 0 }, { n: 'Blu', c: 0x2a7bff }, { n: 'Rosso', c: 0xff2030 }, { n: 'Verde', c: 0x20ff60 }, { n: 'Viola', c: 0xb030ff }, { n: 'Bianco', c: 0xffffff }, { n: 'Arancio', c: 0xff8a10 }];
export const HEADS = [{ n: 'Di serie', c: [0.25, 0.25, 0.22] }, { n: 'Xeno', c: [0.3, 0.34, 0.45] }, { n: 'Giallo', c: [0.42, 0.33, 0.08] }, { n: 'Blu', c: [0.1, 0.2, 0.5] }, { n: 'Viola', c: [0.3, 0.1, 0.45] }];
export const COLORS_STRIPE = COLORS;
export const COLORS_RIM = RIM_COLORS;

export interface Choice { n: string; price: number; swatch?: number }
export interface ModSlot { key: keyof Mods; name: string; group: 'Aspetto' | 'Prestazioni'; choices: Choice[] }
const lv = (names: string[], prices: number[]) => names.map((n, i) => ({ n, price: prices[i] }));
export const SLOTS: ModSlot[] = [
  { key: 'paint', name: 'Vernice', group: 'Aspetto', choices: PAINTS.map((p) => ({ n: p.n, price: 400, swatch: p.c })) },
  { key: 'finish', name: 'Finitura', group: 'Aspetto', choices: FINISHES.map((f, i) => ({ n: f.n, price: [0, 300, 500, 450, 1500][i] })) },
  { key: 'stripe', name: 'Strisce', group: 'Aspetto', choices: lv(['Niente', 'Sottili', 'Larghe'], [0, 250, 350]) },
  { key: 'stripeColor', name: 'Colore strisce', group: 'Aspetto', choices: COLORS.map((c) => ({ n: c.n, price: 100, swatch: c.c })) },
  { key: 'rim', name: 'Cerchi', group: 'Aspetto', choices: RIMS.map((r, i) => ({ n: r.name, price: [0, 600, 750, 900, 1100, 200][i] })) },
  { key: 'rimColor', name: 'Colore cerchi', group: 'Aspetto', choices: RIM_COLORS.map((c) => ({ n: c.n, price: 150, swatch: c.c })) },
  { key: 'tint', name: 'Vetri oscurati', group: 'Aspetto', choices: lv(['Di serie', 'Leggeri', 'Scuri', 'Limousine'], [0, 150, 250, 400]) },
  { key: 'height', name: 'Assetto', group: 'Aspetto', choices: lv(['Rialzato', 'Di serie', 'Sportivo', 'Rasoterra'], [300, 0, 400, 700]) },
  { key: 'spoiler', name: 'Alettone', group: 'Aspetto', choices: lv(['Niente', 'Labbro', 'Ala', 'Ala da corsa'], [0, 350, 700, 1200]) },
  { key: 'skirts', name: 'Minigonne', group: 'Aspetto', choices: lv(['Niente', 'Sportive'], [0, 500]) },
  { key: 'head', name: 'Fari', group: 'Aspetto', choices: HEADS.map((h, i) => ({ n: h.n, price: i ? 250 : 0 })) },
  { key: 'neon', name: 'Neon', group: 'Aspetto', choices: NEONS.map((h, i) => ({ n: h.n, price: i ? 800 : 0, swatch: h.c || undefined })) },
  { key: 'engine', name: 'Motore', group: 'Prestazioni', choices: lv(['Di serie', 'Livello 1', 'Livello 2', 'Livello 3', 'Livello 4'], [0, 900, 1800, 3200, 5000]) },
  { key: 'turbo', name: 'Turbo', group: 'Prestazioni', choices: lv(['Niente', 'Turbo'], [0, 4000]) },
  { key: 'brakes', name: 'Freni', group: 'Prestazioni', choices: lv(['Di serie', 'Sportivi', 'Da corsa', 'Carboceramici'], [0, 700, 1500, 2800]) },
  { key: 'tyres', name: 'Gomme', group: 'Prestazioni', choices: lv(['Di serie', 'Sportive', 'Semi-slick'], [0, 600, 1400]) },
];

/** moltiplicatori della fisica dati dalle modifiche */
export function tuning(m: Mods | null) {
  if (!m) return { power: 1, vmax: 1, brake: 1, grip: 1 };
  return {
    power: 1 + m.engine * 0.08 + m.turbo * 0.15,
    vmax: 1 + m.engine * 0.035 + m.turbo * 0.05,
    brake: 1 + m.brakes * 0.14,
    grip: 1 + m.tyres * 0.1 + (m.height >= 2 ? 0.04 * (m.height - 1) : m.height === 0 ? -0.04 : 0),
  };
}
/** abbassamento della carrozzeria (m) */
export const rideHeight = (m: Mods | null) => (m ? [0.05, 0, -0.035, -0.07][m.height] : 0);
