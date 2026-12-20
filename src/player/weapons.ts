// Armi di Santiago, divise per categoria, ognuna con le sue statistiche (danno, cadenza, precisione, gittata,
// caricatore, ricarica, ingrandimento del mirino). I modelli sono costruiti dal codice con pezzi semplici
// (castello, canna, impugnatura, caricatore, calcio, cannocchiale) e dagli stessi pezzi si disegna la sagoma nel menu.
// Comandi: ruota delle armi (ui/wheel.ts) dal pulsante in alto a destra o tenendo Tab (su PC anche 1-6 per categoria, 0 mani e coltello, Q arma dopo, R ricarica),
// Mira e Spara su telefono, tasto destro e sinistro del mouse su PC. In mira: telecamera sopra la spalla e mirino.
// Lo sparo è un raggio: colpisce passanti, auto, edifici o il suolo; si vedono lampo e traccia.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { segmentHitsPoly } from '../world/collide';
import type { Collider } from '../world/collide';
import { icon } from '../ui/icons';

// ---------- pezzi dei modelli (canna verso +z, impugnatura in basso, origine nell'impugnatura) ----------
type Mat = 'steel' | 'dark' | 'wood' | 'poly' | 'glass' | 'blade';
interface Part { k: 'b' | 'c' | 'x'; s: [number, number, number]; p: [number, number, number]; rx?: number; m: Mat }
const COLOR: Record<Mat, number> = { steel: 0x3a3d42, dark: 0x16171a, wood: 0x6b4426, poly: 0x2b2f26, glass: 0x0d1a22, blade: 0xf2f5f8 };
const SIL: Record<Mat, string> = { steel: '#e9eef5', dark: '#cfd6e0', wood: '#e0a866', poly: '#b9c4a6', glass: '#7fd0ff', blade: '#f4f7fb' };

interface Spec {
  len: number; h: number; w?: number; bar: number; br?: number;
  mag: 'grip' | 'box' | 'curved' | 'drum' | 'tube' | 'cyl' | 'belt' | 'none'; magL?: number;
  stock?: 'wood' | 'metal' | 'fold' | 'poly'; stockL?: number;
  guard?: number; guardM?: Mat; body?: Mat; scope?: number; double?: boolean; knife?: boolean;
}
/** pezzi del modello e posizione della bocca (y, z) */
function parts(s: Spec): { list: Part[]; muzzle: [number, number] } {
  // coltello: manico nella mano, guardia e lama in avanti
  if (s.knife) return { list: [
    { k: 'b', s: [0.022, 0.03, 0.115], p: [0, 0, 0], m: 'dark' }, { k: 'b', s: [0.03, 0.055, 0.012], p: [0, 0, 0.062], m: 'steel' },
    { k: 'b', s: [0.005, 0.034, 0.15], p: [0, 0, 0.142], m: 'blade' }, { k: 'b', s: [0.005, 0.02, 0.05], p: [0, -0.004, 0.232], rx: -0.12, m: 'blade' },
  ], muzzle: [0, 0.26] };
  const w = s.w ?? 0.04, br = s.br ?? 0.011, body = s.body ?? 'steel';
  const y0 = 0.045 + s.h / 2, z0 = s.len * 0.15, front = s.len * 0.65, by = y0 + s.h * 0.15;
  const L: Part[] = [];
  L.push({ k: 'b', s: [w, s.h, s.len], p: [0, y0, z0], m: body });
  L.push({ k: 'b', s: [w * 0.85, s.mag === 'grip' ? 0.12 : 0.1, 0.042], p: [0, -0.005, 0], rx: 0.28, m: 'dark' });
  if (s.double) {
    L.push({ k: 'c', s: [br, s.bar, 0], p: [0.012, by, front + s.bar / 2], m: 'steel' }, { k: 'c', s: [br, s.bar, 0], p: [-0.012, by, front + s.bar / 2], m: 'steel' });
  } else L.push({ k: 'c', s: [br, s.bar, 0], p: [0, by, front + s.bar / 2], m: 'steel' });
  if (s.guard) L.push({ k: 'b', s: [w * 1.15, s.h * 0.75, s.guard], p: [0, y0 - s.h * 0.05, front + s.guard / 2], m: s.guardM ?? 'dark' });
  const mz = s.len * 0.28, ml = s.magL ?? 0.14;
  if (s.mag === 'box') L.push({ k: 'b', s: [w * 0.7, ml, 0.045], p: [0, 0.05 - ml / 2, mz], rx: -0.08, m: 'dark' });
  if (s.mag === 'curved') {
    L.push({ k: 'b', s: [w * 0.7, ml * 0.55, 0.05], p: [0, 0.05 - ml * 0.27, mz], rx: -0.12, m: 'dark' });
    L.push({ k: 'b', s: [w * 0.7, ml * 0.55, 0.05], p: [0, 0.05 - ml * 0.72, mz + ml * 0.13], rx: -0.42, m: 'dark' });
  }
  if (s.mag === 'drum') L.push({ k: 'x', s: [ml * 0.5, w * 1.7, 0], p: [0, 0.03 - ml * 0.3, mz], m: 'dark' });
  if (s.mag === 'belt') L.push({ k: 'b', s: [w * 2.2, ml, 0.12], p: [0.02, 0.05 - ml / 2, mz], m: 'poly' });
  if (s.mag === 'tube') L.push({ k: 'c', s: [br * 0.85, s.bar * 0.75, 0], p: [0, by - br * 2.2, front + s.bar * 0.375], m: 'steel' });
  if (s.mag === 'cyl') L.push({ k: 'c', s: [0.026, 0.055, 0], p: [0, by - 0.004, front - 0.03], m: 'steel' });
  const sl = s.stockL ?? 0.26, sz = -s.len * 0.35 - sl / 2;
  if (s.stock === 'wood' || s.stock === 'poly') L.push({ k: 'b', s: [w * 0.95, 0.085, sl], p: [0, y0 - 0.02, sz], rx: -0.1, m: s.stock === 'wood' ? 'wood' : 'poly' });
  if (s.stock === 'metal') L.push({ k: 'b', s: [0.022, 0.07, sl], p: [0, y0 - 0.015, sz], m: 'dark' }, { k: 'b', s: [0.03, 0.09, 0.02], p: [0, y0 - 0.02, sz - sl / 2], m: 'dark' });
  if (s.stock === 'fold') L.push({ k: 'b', s: [0.014, 0.016, sl], p: [0, y0 + 0.01, sz], m: 'steel' }, { k: 'b', s: [0.03, 0.07, 0.015], p: [0, y0 - 0.015, sz - sl / 2], m: 'dark' });
  if (s.scope) {
    L.push({ k: 'c', s: [0.022, s.scope, 0], p: [0, y0 + s.h / 2 + 0.04, z0], m: 'dark' });
    L.push({ k: 'c', s: [0.028, 0.03, 0], p: [0, y0 + s.h / 2 + 0.04, z0 + s.scope / 2], m: 'glass' });
    L.push({ k: 'b', s: [0.015, 0.03, 0.015], p: [0, y0 + s.h / 2 + 0.015, z0 - s.scope * 0.25], m: 'dark' }, { k: 'b', s: [0.015, 0.03, 0.015], p: [0, y0 + s.h / 2 + 0.015, z0 + s.scope * 0.25], m: 'dark' });
  } else L.push({ k: 'b', s: [0.006, 0.014, 0.01], p: [0, y0 + s.h / 2 + 0.007, front - 0.01], m: 'dark' });
  return { list: L, muzzle: [by, front + s.bar] };
}
function geometry(list: Part[]) {
  const g = list.map((q) => {
    let geo: THREE.BufferGeometry = q.k === 'b' ? new THREE.BoxGeometry(...q.s)
      : q.k === 'c' ? new THREE.CylinderGeometry(q.s[0], q.s[0], q.s[1], 10).rotateX(Math.PI / 2)
        : new THREE.CylinderGeometry(q.s[0], q.s[0], q.s[1], 14).rotateZ(Math.PI / 2);
    geo = geo.toNonIndexed();
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...q.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(q.rx ?? 0, 0, 0)), new THREE.Vector3(1, 1, 1)));
    const c = new THREE.Color(COLOR[q.m]), n = geo.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    geo.deleteAttribute('uv');
    return geo;
  });
  return mergeGeometries(g, false)!;
}
/** sagoma di lato (la canna verso destra) per il menu */
function silhouette(list: Part[]) {
  let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
  const shapes: string[] = [];
  for (const q of list) {
    const [w, h] = q.k === 'b' ? [q.s[2], q.s[1]] : q.k === 'c' ? [q.s[1], q.s[0] * 2] : [q.s[0] * 2, q.s[0] * 2];
    const cx = q.p[2], cy = -q.p[1];
    const r = Math.hypot(w, h) / 2;
    x0 = Math.min(x0, cx - r); x1 = Math.max(x1, cx + r); y0 = Math.min(y0, cy - r); y1 = Math.max(y1, cy + r);
    const rot = q.rx ? ` transform="rotate(${((-q.rx * 180) / Math.PI).toFixed(1)} ${cx.toFixed(3)} ${cy.toFixed(3)})"` : '';
    shapes.push(q.k === 'x'
      ? `<circle cx="${cx.toFixed(3)}" cy="${cy.toFixed(3)}" r="${q.s[0].toFixed(3)}" fill="${SIL[q.m]}"/>`
      : `<rect x="${(cx - w / 2).toFixed(3)}" y="${(cy - h / 2).toFixed(3)}" width="${w.toFixed(3)}" height="${h.toFixed(3)}" rx="0.004" fill="${SIL[q.m]}"${rot}/>`);
  }
  const pad = 0.02;
  return `<svg class="gun-sil" viewBox="${(x0 - pad).toFixed(3)} ${(y0 - pad).toFixed(3)} ${(x1 - x0 + pad * 2).toFixed(3)} ${(y1 - y0 + pad * 2).toFixed(3)}" preserveAspectRatio="xMidYMid meet">${shapes.join('')}</svg>`;
}

const UP = new THREE.Vector3(0, 1, 0);

// ---------- armi ----------
export interface Weapon {
  id: string; name: string; cat: string; desc: string;
  /** danno per pallino/proiettile (un passante ha 100 punti; alla testa vale il triplo) */
  dmg: number;
  /** colpi al secondo */
  rps: number; auto: boolean; pellets: number;
  /** dispersione in radianti (mirando; senza mirare è 2,5 volte tanto) */
  spread: number;
  range: number; mag: number; reload: number;
  /** ingrandimento in mira */
  zoom: number;
  /** arma bianca: niente mira né colpi, si usa da vicino */
  melee?: boolean;
  spec: Spec;
}
export const CATEGORIES = [
  { id: 'mani', name: 'Corpo a corpo' },
  { id: 'pistole', name: 'Pistole' },
  { id: 'mitragliette', name: 'Mitragliette' },
  { id: 'assalto', name: "Fucili d'assalto" },
  { id: 'pompa', name: 'Fucili a pompa' },
  { id: 'precisione', name: 'Precisione' },
  { id: 'pesanti', name: 'Mitragliatrici' },
];
type Stats = Omit<Weapon, 'id' | 'name' | 'cat' | 'desc' | 'spec' | 'auto' | 'pellets' | 'zoom'> & { auto?: boolean; pellets?: number; zoom?: number };
const W = (id: string, name: string, cat: string, desc: string, st: Stats, spec: Spec): Weapon =>
  ({ id, name, cat, desc, auto: false, pellets: 1, zoom: 1, ...st, spec });
export const WEAPONS: Weapon[] = [
  { id: 'none', name: 'Mani nude', cat: 'mani', desc: 'Niente in mano: nessuno si spaventa.', dmg: 0, rps: 0, auto: false, pellets: 0, spread: 0, range: 0, mag: 0, reload: 0, zoom: 1, spec: { len: 0, h: 0, bar: 0, mag: 'none' } },
  W('vespa', 'Vespa 9', 'pistole', 'Pistola leggera, precisa e veloce da ricaricare.', { dmg: 34, rps: 3.5, spread: 0.01, range: 60, mag: 15, reload: 1.3 }, { len: 0.17, h: 0.035, w: 0.03, bar: 0.03, mag: 'grip', body: 'dark' }),
  W('toro', 'Toro .44', 'pistole', 'Revolver potente, sei colpi e ricarica lenta.', { dmg: 75, rps: 1.4, spread: 0.006, range: 70, mag: 6, reload: 2.4 }, { len: 0.12, h: 0.04, w: 0.034, bar: 0.15, br: 0.012, mag: 'cyl' }),
  W('mastino', 'Mastino .50', 'pistole', 'Pistola pesante: pochi colpi ma fa male.', { dmg: 58, rps: 2, spread: 0.012, range: 65, mag: 7, reload: 1.6 }, { len: 0.23, h: 0.045, w: 0.036, bar: 0.03, br: 0.013, mag: 'grip' }),
  W('calabrone', 'Calabrone', 'pistole', 'Pistola automatica: tanti colpi, poca precisione.', { dmg: 22, rps: 14, auto: true, spread: 0.035, range: 40, mag: 20, reload: 1.4 }, { len: 0.18, h: 0.035, w: 0.03, bar: 0.04, mag: 'box', magL: 0.2, body: 'dark' }),
  W('furetto', 'Furetto', 'mitragliette', 'Compatta e rapidissima, poco precisa.', { dmg: 20, rps: 15, auto: true, spread: 0.03, range: 45, mag: 30, reload: 1.6 }, { len: 0.22, h: 0.06, bar: 0.06, mag: 'box', magL: 0.2, stock: 'fold', stockL: 0.18, body: 'dark' }),
  W('sciame', 'Sciame', 'mitragliette', 'La mitraglietta di tutti i giorni.', { dmg: 24, rps: 11.5, auto: true, spread: 0.022, range: 55, mag: 32, reload: 1.8 }, { len: 0.3, h: 0.065, bar: 0.1, mag: 'box', magL: 0.17, stock: 'metal', stockL: 0.2, guard: 0.1 }),
  W('riccio', 'Riccio', 'mitragliette', 'Tattica: meno veloce, molto più precisa.', { dmg: 28, rps: 9, auto: true, spread: 0.014, range: 60, mag: 25, reload: 1.9 }, { len: 0.3, h: 0.07, bar: 0.12, mag: 'curved', magL: 0.16, stock: 'poly', stockL: 0.22, guard: 0.14, guardM: 'poly', body: 'dark' }),
  W('laguna', 'Laguna AR', 'assalto', "Fucile d'assalto robusto, calcio in legno.", { dmg: 32, rps: 10, auto: true, spread: 0.015, range: 85, mag: 30, reload: 2.2 }, { len: 0.34, h: 0.075, bar: 0.22, mag: 'curved', magL: 0.22, stock: 'wood', stockL: 0.3, guard: 0.16, guardM: 'wood' }),
  W('carabina', 'Carabina Brenta', 'assalto', 'Leggera e precisa, buona a ogni distanza.', { dmg: 30, rps: 11, auto: true, spread: 0.011, range: 85, mag: 30, reload: 2 }, { len: 0.3, h: 0.07, bar: 0.18, mag: 'box', magL: 0.17, stock: 'metal', stockL: 0.24, guard: 0.18, body: 'dark', scope: 0.1 }),
  W('ferro', 'Ferro 7', 'assalto', 'Fucile da battaglia: lento ma ogni colpo conta.', { dmg: 48, rps: 6.5, auto: true, spread: 0.01, range: 100, mag: 20, reload: 2.4 }, { len: 0.38, h: 0.08, bar: 0.26, mag: 'box', magL: 0.15, stock: 'poly', stockL: 0.3, guard: 0.2, guardM: 'poly' }),
  W('pompa', 'Pompa 12', 'pompa', 'Otto pallini a colpo: devastante da vicino.', { dmg: 18, pellets: 8, rps: 1.1, spread: 0.075, range: 30, mag: 8, reload: 3 }, { len: 0.22, h: 0.065, bar: 0.5, br: 0.014, mag: 'tube', stock: 'wood', stockL: 0.32, guard: 0.15, guardM: 'wood' }),
  W('doppietta', 'Doppietta', 'pompa', 'Due canne, due colpi rapidi, poi si ricarica.', { dmg: 20, pellets: 9, rps: 4, spread: 0.09, range: 25, mag: 2, reload: 2.2 }, { len: 0.16, h: 0.06, bar: 0.55, br: 0.013, mag: 'none', stock: 'wood', stockL: 0.34, guard: 0.22, guardM: 'wood', double: true }),
  W('tempesta', 'Tempesta', 'pompa', 'A pompa automatico con caricatore a tamburo.', { dmg: 14, pellets: 7, rps: 4, auto: true, spread: 0.085, range: 26, mag: 12, reload: 3.2 }, { len: 0.32, h: 0.08, w: 0.05, bar: 0.3, br: 0.015, mag: 'drum', magL: 0.24, stock: 'poly', stockL: 0.26, guard: 0.14, body: 'dark' }),
  W('falco', 'Falco', 'precisione', 'Fucile di precisione: un colpo, un bersaglio. Mirino 4×.', { dmg: 150, rps: 0.7, spread: 0.0015, range: 220, mag: 5, reload: 3, zoom: 4 }, { len: 0.36, h: 0.07, bar: 0.5, br: 0.012, mag: 'box', magL: 0.08, stock: 'wood', stockL: 0.34, scope: 0.3 }),
  W('airone', 'Airone', 'precisione', 'Semiautomatico di precisione. Mirino 2,5×.', { dmg: 70, rps: 2.5, spread: 0.004, range: 160, mag: 10, reload: 2.4, zoom: 2.5 }, { len: 0.36, h: 0.075, bar: 0.36, mag: 'box', magL: 0.13, stock: 'poly', stockL: 0.3, guard: 0.22, guardM: 'poly', scope: 0.22, body: 'dark' }),
  W('martello', 'Martello', 'pesanti', 'Mitragliatrice: cento colpi, ricarica lunghissima.', { dmg: 36, rps: 12, auto: true, spread: 0.03, range: 90, mag: 100, reload: 4.5 }, { len: 0.42, h: 0.09, w: 0.05, bar: 0.42, br: 0.014, mag: 'belt', magL: 0.13, stock: 'poly', stockL: 0.28, guard: 0.18 }),
  W('rullo', 'Rullo', 'pesanti', 'Leggera, caricatore a tamburo da 75.', { dmg: 32, rps: 13, auto: true, spread: 0.034, range: 80, mag: 75, reload: 3.8 }, { len: 0.38, h: 0.08, bar: 0.34, br: 0.013, mag: 'drum', magL: 0.26, stock: 'wood', stockL: 0.3, guard: 0.16, guardM: 'wood' }),
  { id: 'coltello', name: 'Coltello', cat: 'mani', desc: 'Silenzioso: due colpi da vicino bastano.', dmg: 55, rps: 1.9, auto: false, pellets: 1, spread: 0, range: 1.5, mag: 0, reload: 0, zoom: 1, melee: true, spec: { len: 0, h: 0, bar: 0, mag: 'none', knife: true } },
];
const BUILT = new Map(WEAPONS.slice(1).map((w) => { const p = parts(w.spec); return [w.id, { ...p, svg: silhouette(p.list) }]; }));
/** prezzi in armeria */
export const PRICES: Record<string, number> = {
  vespa: 500, toro: 1400, mastino: 1900, calabrone: 2300, furetto: 3200, sciame: 3900, riccio: 4600, laguna: 6200, carabina: 7400,
  ferro: 8800, pompa: 3500, doppietta: 2600, tempesta: 9500, falco: 12000, airone: 10500, martello: 16000, rullo: 14000, coltello: 150,
};
/** si parte con questa */
const START = ['vespa'];
/** modello 3D dell'arma (per le vetrine dell'armeria) */
export const gunGeometry = (id: string) => geometry(BUILT.get(id)!.list);
/** sagoma dell'arma per l'interfaccia */
export const gunSvg = (id: string) => BUILT.get(id)?.svg ?? '';

/** barre del menu: nome, valore da 0 a 1, testo */
export function weaponBars(w: Weapon) {
  if (w.melee) return [['Danno', w.dmg / 150, `${w.dmg}`], ['Velocità', w.rps / 4, `${w.rps.toLocaleString('it-IT')}/s`], ['Portata', w.range / 5, `${w.range.toLocaleString('it-IT')} m`]] as [string, number, string][];
  return [
    ['Danno', Math.min(1, (w.dmg * w.pellets) / 150), `${w.dmg * w.pellets}`],
    ['Cadenza', Math.min(1, w.rps / 15), `${w.rps.toLocaleString('it-IT')}/s`],
    ['Precisione', Math.max(0.03, 1 - Math.log(w.spread / 0.0015) / Math.log(0.1 / 0.0015)), ''],
    ['Gittata', Math.min(1, w.range / 220), `${w.range} m`],
    ['Caricatore', Math.min(1, w.mag / 100), `${w.mag}`],
    ['Ricarica', Math.max(0.05, 1 - (w.reload - 1) / 4), `${w.reload.toLocaleString('it-IT')} s`],
  ] as [string, number, string][];
}

export interface Shot { from: THREE.Vector3; to: THREE.Vector3; dir: THREE.Vector3; dmg: number }

export class Weapons {
  index = 0;
  aiming = false;
  /** colpi sparati in questo frame (chi viene colpito lo decide main) */
  readonly shots: Shot[] = [];
  /** rinculo da applicare alla telecamera (radianti) */
  kick = 0;
  /** distanza del primo passante lungo un raggio (la imposta main): il mirino punta lì */
  personAt: (o: THREE.Vector3, d: THREE.Vector3, max: number) => number | null = () => null;
  private ammo = new Map<string, number>();
  private reloadT = 0;
  private cooldown = 0;
  private fireHeld = false;
  private firePressed = false;
  /** clic o pulsante usato per altro (tirare un pallone) */
  takeFire() { const f = this.firePressed; this.firePressed = false; return f; }
  private aimHeld = false;
  private aimToggle = false;
  private guns = new Map<string, THREE.Mesh>();
  readonly fx = new THREE.Group();
  private flash: THREE.Sprite;
  private flashT = 0;
  private tracers: { line: THREE.Line; t: number }[] = [];
  private baseFov = 0;
  private ui: { sel: HTMLElement; aim?: HTMLElement; fire?: HTMLElement; cross: HTMLElement; money: HTMLElement; gain: HTMLElement };
  /** pulsante in alto a destra toccato: apre la ruota */
  onSelect?: () => void;
  /** oggetto in mano (nome, quanti, icona): il pulsante Spara diventa Usa */
  item: { name: string; count: number; icon: string } | null = null;
  /** Usa premuto in questo frame (con un oggetto in mano) */
  usePressed = false;
  /** ruota aperta: niente mira e niente spari */
  blocked = false;

  /** armi di Santiago (le mani ci sono sempre), salvate in gtm-armi */
  readonly owned = new Set<string>(['none', ...((JSON.parse(localStorage.getItem('gtm-armi') || 'null') as string[] | null) ?? START)]);
  own(id: string) { this.owned.add(id); localStorage.setItem('gtm-armi', JSON.stringify([...this.owned].filter((x) => x !== 'none'))); this.ammo.set(id, WEAPONS.find((w) => w.id === id)!.mag); }
  /** a mani nude (senza oggetto) o col coltello il pulsante spara dà un colpo: main lo legge */
  punchPressed = false;
  get weapon() { return WEAPONS[this.index]; }
  get armed() { return this.index > 0; }
  /** arma da fuoco in mano (non mani nude né coltello) */
  get firearm() { return this.armed && !this.weapon.melee; }
  /** affondo col coltello in corso: la lama punta in avanti */
  thrust = false;
  private thrustK = 0;
  /** arrestato: caricatori vuoti e arma via */
  seize() { for (const id of this.ammo.keys()) this.ammo.set(id, 0); this.select(0); }
  ammoOf(id: string) { return this.ammo.get(id) ?? 0; }

  constructor(hud: HTMLElement, canvas: HTMLCanvasElement, touch: boolean) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.45 });
    for (const w of WEAPONS.slice(1)) {
      const m = new THREE.Mesh(geometry(BUILT.get(w.id)!.list), mat);
      m.castShadow = true; m.visible = false; m.frustumCulled = false;
      this.guns.set(w.id, m); this.fx.add(m);
      this.ammo.set(w.id, w.mag);
    }
    // lampo dello sparo
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.35, 'rgba(255,190,80,.9)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.scale.setScalar(0.35); this.flash.visible = false;
    this.fx.add(this.flash);

    // ---------- interfaccia ----------
    const el = (cls: string, html = '', tag = 'div', parent: HTMLElement = hud) => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; parent.appendChild(e); return e; };
    const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    const money = el('money', '€ 0');
    const gain = el('money-gain', '');
    const sel = el('weapon-sel', '', 'button');
    sel.addEventListener('pointerdown', (e) => { stop(e); this.onSelect?.(); });
    const cross = el('crosshair');
    this.ui = { sel, cross, money, gain };
    if (touch) {
      const aim = el('tbtn b-aim', `<span class="ic">${icon('target')}</span><span>Mira</span>`, 'button');
      const fire = el('tbtn b-fire', `<span class="ic">${icon('burst')}</span><span>Spara</span>`, 'button');
      aim.addEventListener('pointerdown', (e) => { stop(e); this.aimToggle = !this.aimToggle; });
      fire.addEventListener('pointerdown', (e) => { stop(e); try { fire.setPointerCapture(e.pointerId); } catch { /* */ } this.fireHeld = true; this.firePressed = true; fire.classList.add('on'); });
      const up = () => { this.fireHeld = false; fire.classList.remove('on'); };
      fire.addEventListener('pointerup', up); fire.addEventListener('pointercancel', up);
      this.ui.aim = aim; this.ui.fire = fire;
    }
    // PC: 1-6 categoria (di nuovo per l'arma dopo nella stessa), 0 mani e coltello, Q arma dopo, R ricarica
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const n = Number(e.key);
      if (e.key >= '0' && e.key <= '9' && n < CATEGORIES.length) {
        const cat = CATEGORIES[n].id, inCat = WEAPONS.map((w, i) => [w, i] as const).filter(([w]) => w.cat === cat && this.owned.has(w.id));
        const k = inCat.findIndex(([, i]) => i === this.index);
        if (inCat.length) this.select(inCat[(k + 1) % inCat.length][1]);
      }
      if (e.code === 'KeyQ') {
        // arma dopo, tra quelle che si hanno
        for (let k = 1; k <= WEAPONS.length; k++) { const i = (this.index + k) % WEAPONS.length; if (this.owned.has(WEAPONS[i].id)) { this.select(i); break; } }
      }
      if (e.code === 'KeyR') this.startReload();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 2) this.aimHeld = true;
      if (e.button === 0 && (document.pointerLockElement === canvas || this.aimHeld || !this.firearm)) { this.fireHeld = true; this.firePressed = true; }
    });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.aimHeld = false; if (e.button === 0) this.fireHeld = false; });
    this.select(0);
  }

  select(i: number) {
    if (i !== this.index) this.reloadT = 0;
    this.index = i;
    if (!this.firearm) this.aimToggle = false;
    this.refresh(true);
    this.updateSel();
  }
  updateSel() {
    const w = this.weapon;
    if (!this.armed && this.item) {
      this.ui.sel.innerHTML = `<span class="gun-sil fist">${this.item.icon}</span><span class="ws-txt"><b>${this.item.name}</b><em>× ${this.item.count}</em></span>`;
      this.refresh();
      return;
    }
    const pic = this.armed ? BUILT.get(w.id)!.svg : `<span class="gun-sil fist">${icon('fist')}</span>`;
    const ammo = !this.firearm ? '' : this.reloadT > 0 ? `<em class="reloading">${icon('reload')} Ricarica</em>` : `<em>${this.ammo.get(w.id)} / ${w.mag}</em>`;
    this.ui.sel.innerHTML = `${pic}<span class="ws-txt"><b>${w.name}</b>${ammo}</span>`;
  }
  private startReload() {
    const w = this.weapon;
    if (!this.firearm || this.reloadT > 0 || this.ammo.get(w.id) === w.mag) return;
    this.reloadT = w.reload;
    this.updateSel();
  }

  /** mostra/nasconde i comandi (in auto e nei menu non si spara) */
  private enabled = true;
  refresh(enabled = this.enabled) {
    this.enabled = enabled;
    const show = enabled && this.firearm;
    if (this.ui.aim) this.ui.aim.style.display = show ? '' : 'none';
    if (this.ui.fire) {
      this.ui.fire.style.display = enabled ? '' : 'none';
      const label = this.firearm ? 'Spara' : this.armed ? 'Colpisci' : this.item ? 'Usa' : 'Pugno';
      if (this.ui.fire.dataset.label !== label) { this.ui.fire.dataset.label = label; this.ui.fire.innerHTML = `<span class="ic">${icon(this.firearm ? 'burst' : this.armed ? 'knife' : this.item ? 'food' : 'fist')}</span><span>${label}</span>`; }
    }
    this.ui.sel.style.display = enabled ? '' : 'none';
  }

  setMoney(n: number, gained = 0) {
    this.ui.money.textContent = `€ ${n.toLocaleString('it-IT')}`;
    if (gained) {
      this.ui.gain.textContent = `${gained > 0 ? '+' : '−'} € ${Math.abs(gained).toLocaleString('it-IT')}`;
      this.ui.gain.classList.toggle('spent', gained < 0);
      this.ui.gain.classList.remove('on'); void this.ui.gain.offsetWidth; this.ui.gain.classList.add('on');
    }
  }

  /**
   * Ogni frame. hand: mano destra di Santiago; heading: dove guarda; camera: per il raggio di mira.
   * Riempie this.shots con i colpi sparati (punto d'arrivo contro edifici, auto e suolo; i passanti li controlla main).
   */
  update(dt: number, enabled: boolean, hand: THREE.Object3D, heading: number, camera: THREE.PerspectiveCamera, world: Collider, carRects: number[][]) {
    this.shots.length = 0;
    this.kick = 0;
    if (enabled !== this.enabled) this.refresh(enabled);
    const w = this.weapon;
    this.aiming = enabled && this.firearm && !this.blocked && (this.aimHeld || this.aimToggle);
    this.ui.cross.classList.toggle('on', this.aiming);
    this.ui.cross.classList.toggle('scope', this.aiming && w.zoom > 2);
    this.ui.aim?.classList.toggle('on', this.aiming);
    // ingrandimento del mirino
    if (!this.baseFov) this.baseFov = camera.fov;
    const fov = this.baseFov / (this.aiming ? w.zoom : 1);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 12); camera.updateProjectionMatrix(); }
    this.cooldown -= dt;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { this.reloadT = 0; this.ammo.set(w.id, w.mag); this.updateSel(); }
    }
    for (const [id, m] of this.guns) m.visible = enabled && id === w.id;
    // effetti che svaniscono
    this.flashT -= dt; this.flash.visible = this.flashT > 0;
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i]; t.t -= dt;
      (t.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, t.t / 0.08);
      if (t.t <= 0) { this.fx.remove(t.line); t.line.geometry.dispose(); (t.line.material as THREE.Material).dispose(); this.tracers.splice(i, 1); }
    }
    const pressed = this.firePressed && !this.blocked;
    this.firePressed = false;
    // telefono: con un oggetto in mano il pulsante è Usa; su PC gli oggetti si usano con E
    this.usePressed = enabled && !this.armed && !!this.item && pressed && !!this.ui.fire;
    this.punchPressed = enabled && pressed && (this.armed ? !!w.melee : !this.item);
    if (!enabled || !this.armed) return;

    // l'arma in mano: in mira punta al centro dello schermo, altrimenti verso il basso davanti
    const gun = this.guns.get(w.id)!;
    const handPos = hand.getWorldPosition(new THREE.Vector3());
    const camDir = camera.getWorldDirection(new THREE.Vector3());
    if (w.melee) {
      // coltello: lama bassa in avanti, dritta nell'affondo
      this.thrustK += ((this.thrust ? 1 : 0) - this.thrustK) * Math.min(1, dt * 18);
      const d = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)).multiplyScalar(0.6 + this.thrustK).add(new THREE.Vector3(0, -0.6 * (1 - this.thrustK), 0)).normalize();
      gun.position.copy(handPos).addScaledVector(d, 0.1); // handPos è il polso: il manico sta nel palmo
      gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), d, UP).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
      return;
    }
    const aimPoint = this.rayEnd(camera.position, camDir, Math.min(w.range, 150), world, carRects);
    const pt = this.personAt(camera.position, camDir, aimPoint.distanceTo(camera.position));
    if (pt !== null) aimPoint.copy(camera.position).addScaledVector(camDir, pt + 0.2);
    const fwd = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const dir = this.aiming ? aimPoint.clone().sub(handPos).normalize() : fwd.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, -0.85, 0)).normalize();
    gun.position.copy(handPos).addScaledVector(dir, 0.04);
    gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, new THREE.Vector3(0, 1, 0)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));

    const want = !this.blocked && (w.auto ? this.fireHeld : pressed);
    if (!want || this.cooldown > 0 || this.reloadT > 0) return;
    const left = this.ammo.get(w.id)!;
    if (left <= 0) { this.startReload(); return; }
    this.ammo.set(w.id, left - 1);
    this.cooldown = 1 / w.rps;
    const [my, mz] = BUILT.get(w.id)!.muzzle;
    const muzzle = gun.localToWorld(new THREE.Vector3(0, my, mz));
    // senza mirare si spara dritto davanti a sé, meno precisi
    const baseDir = this.aiming ? aimPoint.clone().sub(muzzle).normalize() : fwd.clone();
    const spread = w.spread * (this.aiming ? 1 : 2.5);
    for (let k = 0; k < w.pellets; k++) {
      const d = baseDir.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread * 2)).normalize();
      const to = this.rayEnd(muzzle, d, w.range, world, carRects);
      this.shots.push({ from: muzzle.clone(), to, dir: d, dmg: w.dmg });
      if (k < 4) this.tracer(muzzle, to);
    }
    this.flash.position.copy(muzzle); this.flash.material.rotation = Math.random() * 6; this.flashT = 0.05;
    this.flash.scale.setScalar(0.25 + Math.min(0.35, (w.dmg * w.pellets) / 400));
    this.kick = Math.min(0.06, (w.dmg * w.pellets) / 2500) * (this.aiming ? 1 : 0.5);
    if (this.ammo.get(w.id) === 0) this.startReload();
    this.updateSel();
  }

  /** fin dove arriva un raggio: edifici, auto, suolo o portata massima */
  rayEnd(o: THREE.Vector3, d: THREE.Vector3, range: number, world: Collider, carRects: number[][]) {
    let t = range;
    if (d.y < -1e-3) t = Math.min(t, -o.y / d.y);
    const ex = o.x + d.x * range, ez = o.z + d.z * range;
    const polys = [...world.buildingsNear((o.x + ex) / 2, (o.z + ez) / 2, range / 2 + 1), ...carRects];
    for (const p of polys) {
      const f = segmentHitsPoly(o.x, o.z, ex, ez, p);
      if (f >= 1) continue;
      const tt = f * range;
      // sopra il tetto delle auto (circa 1,5 m) e sopra i banconi si passa
      const h = o.y + d.y * tt - (world.levelOf?.(p) ?? 0);
      if (h > (carRects.includes(p) ? 1.5 : world.topOf?.(p) ?? Infinity) || h < -0.2) continue;
      t = Math.min(t, tt);
    }
    return o.clone().addScaledVector(d, t);
  }

  /** colpo di un altro (passanti che reagiscono): lampo e traccia */
  foreignShot(from: THREE.Vector3, to: THREE.Vector3) {
    this.tracer(from, to);
    this.flash.position.copy(from); this.flash.material.rotation = Math.random() * 6; this.flash.scale.setScalar(0.3); this.flashT = 0.05;
  }
  /** arma che fa esplodere una testa: fucili a pompa, di precisione e mitragliatrici */
  get heavy() { return ['pompa', 'precisione', 'pesanti'].includes(this.weapon.cat); }

  private tracer(a: THREE.Vector3, b: THREE.Vector3) {
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 1 }));
    line.frustumCulled = false;
    this.fx.add(line);
    this.tracers.push({ line, t: 0.08 });
  }
}
