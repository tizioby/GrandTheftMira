// Facciate dei negozi: una per tipo (vetrina, insegna, tenda, insegna a bandiera) coi pezzi di kit.ts, negli stessi disegni
// degli edifici. Le cose sul marciapiede (tavolini, cassette, vasi) si mettono solo dove c'è posto davvero.
import { low } from './collide';
import { Kit, sub, lit, round, type Frame } from './kit';
import { TILE, tileUV } from './facade';
import { shopDoors, type BuildingData } from './buildings';
import { BOXES } from './servicesdata';
import { pointInPoly } from './geo';
import { STYLES, styleOf as clothesStyle, type Style as ClothesStyle } from '../player/catalog';
import type { Props } from './props';
import type { LineData } from './terrain';
import type { Landmark } from './landmarks';

/** scritta su un cartello: centro della base in (x, y, z), verso, larghezza (l'altezza è larghezza x 0,1875) */
export interface Sign { text: string; bg: string; fg: string; font?: string; x: number; y: number; z: number; a: number; w: number }
export type Door = ReturnType<typeof shopDoors>[number];
interface Extra { t: string; u: number; v: number; a: number }
export interface Front { d: Door; box: number; f: Frame; /** larghezza e centro della vetrina rispetto alla porta */ W: number; c: number; extras: Extra[]; /** sporgenza possibile della tenda */ awn: number; seed: number }

interface Style { f: number; fg: string; t: number; aw: [number, number] | null; tile: number; font?: string; label: string }
const SERIF = '600 $px Georgia, serif', SANS = 'bold $px Arial, sans-serif', SLIM = '500 $px "Trebuchet MS", Arial, sans-serif', ITAL = 'italic 600 $px Georgia, serif';
const STYLE: Record<string, Style> = {
  bar: { f: 0x5b1f1f, fg: '#f6e6bf', t: 0x3c2417, aw: [0x8a2430, 0xefe6d2], tile: TILE.V_BAR, font: ITAL, label: 'BAR' },
  ristorante: { f: 0x2f3b22, fg: '#f3ead2', t: 0x4a3220, aw: [0x3c5230, 0x3c5230], tile: TILE.V_REST, font: SERIF, label: 'RISTORANTE' },
  alimentari: { f: 0x1f6b3c, fg: '#ffffff', t: 0xdad4c4, aw: [0x2f8a4c, 0xf2efe4], tile: TILE.V_FOOD, font: SANS, label: 'ALIMENTARI' },
  farmacia: { f: 0x15803f, fg: '#ffffff', t: 0xdfe6e2, aw: null, tile: TILE.V_PHARM, font: SANS, label: 'FARMACIA' },
  tabacchi: { f: 0x1c2a4c, fg: '#ffffff', t: 0x8f8a7c, aw: [0x1c2a4c, 0x1c2a4c], tile: TILE.V_TABAC, font: SANS, label: 'TABACCHI' },
  negozio: { f: 0x3b2a4a, fg: '#f3ead2', t: 0x6a6258, aw: [0x6a4a86, 0xe9e2ee], tile: TILE.V_GOODS, font: SLIM, label: 'NEGOZIO' },
  lavanderia: { f: 0x1f6f9c, fg: '#ffffff', t: 0xdfe6e8, aw: [0x3a9ac4, 0xf2f6f8], tile: TILE.V_GOODS, font: SANS, label: 'LAVANDERIA' },
  vestiti: { f: 0x26242a, fg: '#f6f1ea', t: 0x26242a, aw: null, tile: TILE.V_CLOTH, font: SLIM, label: 'ABBIGLIAMENTO' },
  parrucchiere: { f: 0x2a5a6b, fg: '#ffffff', t: 0xdfe6e8, aw: null, tile: TILE.V_HAIR, font: SLIM, label: 'PARRUCCHIERE' },
  armeria: { f: 0x3a3a22, fg: '#e8dcae', t: 0x2c2b1c, aw: null, tile: TILE.V_GUNS, font: SERIF, label: 'ARMERIA' },
  gioielleria: { f: 0x1c1a24, fg: '#e8c25a', t: 0x8c6d2e, aw: [0x2a1f33, 0x2a1f33], tile: TILE.V_JEWEL, font: SERIF, label: 'GIOIELLERIA' },
  banca: { f: 0x1f4a44, fg: '#ffffff', t: 0xc9c4b6, aw: null, tile: TILE.V_BANK, font: SANS, label: 'BANCA' },
  officina: { f: 0x1d3f6e, fg: '#f3ead2', t: 0, aw: null, tile: 0, font: SANS, label: 'OFFICINA' },
  casa: { f: 0xc9b27a, fg: '#3a2c14', t: 0, aw: null, tile: 0, font: SERIF, label: 'N. COZZI' },
  caserma: { f: 0x1b4f9c, fg: '#ffffff', t: 0, aw: null, tile: 0, font: SANS, label: 'POLIZIA' },
};
/** i negozi generici non sono tutti uguali: colore dell'insegna e della tenda dalla posizione */
const MIX: [number, number, number][] = [[0x3b2a4a, 0x6a4a86, 0xe9e2ee], [0x7a3a1e, 0xc4682e, 0xf2e6d2], [0x1f4b5c, 0x2f7a92, 0xeaf2f2], [0x5c2438, 0x9c3a58, 0xf4e4e8], [0x3d4a24, 0x6d8a38, 0xf0f2e0], [0x2a3550, 0x40588a, 0xe6eaf4]];
/** tende dei negozi di vestiti, per stile */
const CLOTH_AWN: Partial<Record<ClothesStyle, [number, number]>> = { elegante: [0x1c1f2a, 0xd9c48a], retro: [0xc4682e, 0xf2e6d2], mare: [0x2aa0ac, 0xf6f6ee], scarpe: [0x7a2430, 0xf0e2d2], casa: [0xd890a8, 0xfaf0f2], outlet: [0xe8c01c, 0xc8301c] };
const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
/** ingressi senza vetrina */
export const PLAIN = new Set(['casa', 'officina', 'caserma', 'villa', 'capannone', 'galleria', 'municipio', 'chiesa', 'salute', 'fabbrica', 'dimora', 'garage']);
/** ingressi degli interni grandi: porta e scritta le ha già l'edificio */
const INSIDE = new Set(['dimora', 'villa', 'capannone', 'galleria', 'municipio', 'chiesa', 'salute', 'fabbrica']);
const STONE = 0xe4dfd2, IRON = 0x2c2f31, WOOD = 0x8a5a32;
const H = 3.05; // altezza della facciata del negozio

function styleOf(t: string, n: string, seed: number, at: { x: number; z: number }): Style {
  const s = STYLE[t] ?? STYLE.negozio;
  if (t === 'vestiti') { const id = clothesStyle({ n, ...at }), c = STYLES[id], a = CLOTH_AWN[id]; return { ...s, f: c.sign, t: c.sign, fg: c.ink, label: c.label, font: id === 'elegante' || id === 'retro' ? SERIF : id === 'casa' ? ITAL : id === 'mare' || id === 'scarpe' ? SLIM : SANS, aw: a ?? null }; }
  if (t !== 'negozio') return s;
  if (/fior/i.test(n)) return { ...s, f: 0x2f6a44, aw: [0xd05a86, 0xf6e6ec] };
  const m = MIX[seed % MIX.length];
  return { ...s, f: m[0], aw: [m[1], m[2]] };
}

/** quante campate occupa la vetrina: quelle accanto alla porta, se libere e non coperte da un altro edificio (una volta per blocco) */
export function spanShops(list: BuildingData[], near: { p: number[] }[]) {
  const blocked = (x: number, z: number, b: BuildingData) => [...list, ...near].some((o) => o !== b && Math.abs(o.p[0] - x) < 250 && Math.abs(o.p[1] - z) < 250 && pointInPoly(x, z, o.p));
  for (const b of list) {
    if (!b.s || b.s.l !== undefined) continue;
    const ds = shopDoors(b), used = new Set(ds.map((d) => `${d.edge}_${d.bay}`));
    for (const d of ds) {
      d.shop.l = d.shop.r = 0;
      if (PLAIN.has(d.shop.t) || b.st === 'villa') continue;
      for (const s of d.shop.t === 'tabacchi' || d.shop.t === 'gioielleria' ? [-1] : [-1, 1]) {
        const k = d.bay + s, id = `${d.edge}_${k}`, x = d.x - d.nz * d.width * s + d.nx * 0.5, z = d.z + d.nx * d.width * s + d.nz * 0.5;
        if (k < 0 || k >= d.bays || used.has(id) || d.width > 6 || blocked(x, z, b)) continue;
        used.add(id);
        if (s < 0) d.shop.l = 1; else d.shop.r = 1;
      }
    }
  }
}

/** niente alberi, cespugli, lampioni e panchine davanti alle vetrine */
export function clearShops(P: Props, buildings: BuildingData[]) {
  for (const b of buildings) for (const d of shopDoors(b)) {
    const l = d.shop.l ?? 0, r = d.shop.r ?? 0, hit = (x: number, z: number, deep: number, side: number) => { const ex = x - d.x, ez = z - d.z, v = ex * d.nx + ez * d.nz, u = ex * d.nz - ez * d.nx; return v > -1 && v < deep && u > -(r + 0.5) * d.width - side && u < (l + 0.5) * d.width + side; };
    const drop = (a: number[], n: number, deep: number, side: number, solid: boolean) => { for (let i = a.length - n; i >= 0; i -= n) if (hit(a[i], a[i + 1], deep, side)) { const [x, z] = a.splice(i, n); if (solid) P.solids = P.solids.filter((q) => Math.hypot((q[0] + q[4]) / 2 - x, (q[1] + q[5]) / 2 - z) > 0.3); } };
    drop(P.trees, 5, 4, 0.6, true); drop(P.bushes, 4, 4.2, 1, true); drop(P.lamps, 3, 1.6, -0.5, true); drop(P.benches, 3, 2.5, 0.5, true); drop(P.bins, 3, 2, 0.3, true);
  }
}

const segD = (x: number, z: number, p: number[], i: number) => { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - p[i] - t * ex, z - p[i + 1] - t * ez); };

/** altezza delle cose sul marciapiede (si scavalcano) */
const EXTRA_H: Record<string, number> = { ombrellone: Infinity, vaso: 1.1, lavagna: 1, giornali: 1.2, gomme: 0.9 };
/** ingressi di un blocco con quello che ci sta davanti; gli ostacoli vanno in P.solids */
export function* layShops(buildings: BuildingData[], near: { p: number[] }[], roads: LineData[], P: Props, inside: (x: number, z: number) => boolean, water: (x: number, z: number) => boolean): Generator<string, Front[]> {
  const out: Front[] = [], polys = [...buildings, ...near], doors = buildings.flatMap((b) => shopDoors(b));
  for (const b of buildings) for (const d of shopDoors(b)) {
    const a = Math.atan2(d.nx, d.nz), rx = Math.cos(a), rz = -Math.sin(a), seed = Math.abs(Math.round(d.x * 7 + d.z * 13));
    const p = (u: number, v: number): [number, number] => [d.x + rx * u + d.nx * v, d.z + rz * u + d.nz * v];
    const f: Frame = { x: d.x, z: d.z, w: d.width, a, p }, l = d.shop.l ?? 0, r = d.shop.r ?? 0, W = (l + r + 1) * d.width - 0.3, c = ((l - r) / 2) * d.width;
    /** metri dal bordo della strada più vicina (`walk`: lasciando libero il marciapiede) */
    const road = (x: number, z: number, walk: boolean) => { let m = 9; for (const q of roads) for (let i = 0; i + 3 < q.p.length; i += 2) m = Math.min(m, segD(x, z, q.p, i) - q.w / 2 - (walk ? (q.sw ? 1.9 : 0.5) : 0)); return m; };
    const box = b.st === 'box' ? b.bx! : -1, t = d.shop.t, extras: Extra[] = [];
    out.push({ d, box, f, W, c, extras, awn: Math.min(1.25, road(...p(c, 0.2), false) + 0.05), seed });
    const put = (kind: string, u: number, v: number, rad: number, ang = 0) => {
      const [x, z] = p(u, v);
      if (!inside(x, z)) return false;
      for (let i = 0; i < 9; i++) {
        const X = i ? x + Math.sin(i * 0.785) * rad : x, Z = i ? z + Math.cos(i * 0.785) * rad : z;
        if (!inside(X, Z) || water(X, Z) || road(X, Z, true) < 0 || polys.some((o) => Math.abs(o.p[0] - X) < 250 && Math.abs(o.p[1] - Z) < 250 && pointInPoly(X, Z, o.p))) return false;
      }
      if (P.solids.some((q) => Math.abs(q[0] - x) < 8 && Math.abs(q[1] - z) < 8 && (pointInPoly(x, z, q) || q.some((_, i) => i % 2 === 0 && Math.hypot(q[i] - x, q[i + 1] - z) < rad + 0.5)))) return false;
      if (doors.some((o) => { const q = (x - o.x) * o.nx + (z - o.z) * o.nz, s = Math.abs((x - o.x) * o.nz - (z - o.z) * o.nx); return q > -0.5 && q < 3.2 && s < 0.85 + rad; })) return false;
      extras.push({ t: kind, u, v, a: ang }); P.solids.push(low(round(x, z, rad), EXTRA_H[kind] ?? 0.8, true));
      return true;
    };
    yield 'vetrine';
    if (t !== 'officina' && PLAIN.has(t)) continue;
    const e0 = c - W / 2, e1 = c + W / 2, pots = () => { put('vaso', e0 - 0.1, 0.62, 0.3); put('vaso', e1 + 0.1, 0.62, 0.3); };
    if (t === 'officina') { put('gomme', e0 - 0.4, 0.55, 0.42); put('gomme', e1 + 0.5, 0.55, 0.42); }
    else if (t === 'bar' || t === 'ristorante') {
      pots();
      let n = 0;
      for (const v of [2, 4.4]) for (const s of [1, -1]) for (const u of [2.1, 4.7]) if (n < 4 && put(v > 3 || t === 'ristorante' ? 'ombrellone' : 'tavolo', s * u, v, 1.05, (seed % 7) * 0.3 + n)) n++;
      if (t === 'ristorante') put('lavagna', 1.3, 1.1, 0.3, 0.2);
    } else if (t === 'alimentari') { if (box < 0) for (const u of [2, -2, 3.3, -3.3]) put('cassette', u, 0.75, 0.55); }
    else if (t === 'tabacchi') { put('giornali', 1.35, 0.7, 0.35); put('giornali', -2.2, 0.7, 0.35); }
    else if (/fior/i.test(d.shop.n)) for (const u of [-3.2, -2, 2, 3.2]) put('fiori', u, 0.75, 0.5);
    else if (t !== 'negozio' && t !== 'armeria') pots();
    else if (seed % 3 === 0) put('lavagna', 1.4, 0.9, 0.3, 0.2);
  }
  return out;
}

/** scritte degli ingressi di un blocco */
export function shopSigns(fronts: Front[]): Sign[] {
  return fronts.filter((q) => !INSIDE.has(q.d.shop.t)).map(({ d, f, W, c, box, seed }) => {
    const t = d.shop.t, st = styleOf(t, d.shop.n, seed, d.shop), text = (d.shop.n || st.label).toUpperCase(), big = box >= 0 && t === 'alimentari';
    const w = t === 'casa' ? 0.5 : t === 'officina' || t === 'garage' ? Math.min(d.width - 0.3, 4.2) : big ? 8 : Math.min(W - 0.35, 3.3), h = w * 0.1875;
    const u = t === 'casa' ? 0.95 : PLAIN.has(t) || big ? 0 : c, v = big ? 1.72 : PLAIN.has(t) ? 0.06 : 0.35;
    const y = t === 'casa' ? 1.55 : t === 'officina' ? 3.5 : t === 'garage' ? Math.min(3.5, d.floorH - 0.6) : t === 'caserma' ? 2.45 : big ? 4 : 2.72 - h / 2, [x, z] = f.p(u, v);
    return { text, bg: css(big ? BOXES[box].c[1] : st.f), fg: big ? '#ffffff' : st.fg, font: big ? SANS : st.font, x, y, z, a: f.a, w };
  });
}

type UV4 = [number, number, number, number];
const quarter = (tile: number, i: number) => sub(tile, (i % 2) / 2 + 0.01, i > 1 ? 0.51 : 0.01, (i % 2) / 2 + 0.49, i > 1 ? 0.99 : 0.49);
const blade = (i: number) => lit(quarter(TILE.BLADES, i), 4);
/** pannello luminoso bianco */
export const PANEL = blade(3);
/** merce sui banchi: 0 frutta, 1 verdura, 2 fiori, 3 pane e formaggi */
export const goods = (i: number) => quarter(TILE.GOODS, i);

/** insegna a bandiera, di taglio rispetto alla facciata */
function flagSign(k: Kit, r: UV4, u: number, y: number, s: number) {
  k.sub(u, 0.35 + s / 2, Math.PI / 2, () => { k.box(0, y, 0, s + 0.06, s + 0.06, 0.12, IRON, { bottom: true }); k.face(r, 0, y + 0.03, 0.07, s, s); k.face(r, 0, y + 0.03, -0.07, s, s, Math.PI); });
  k.box(u, y + s * 0.5, 0.2, 0.06, 0.06, 0.4, IRON, { bottom: true });
}
function chair(k: Kit, x: number, z: number, a: number, c: number) {
  k.sub(x, z, a, () => { k.box(0, 0.42, 0, 0.42, 0.05, 0.42, c, { bottom: true }); k.box(0, 0.47, -0.2, 0.42, 0.42, 0.04, c); for (const s of [-1, 1]) k.box(s * 0.18, 0, 0, 0.04, 0.42, 0.4, IRON, { top: false }); });
}
function extra(k: Kit, e: Extra, seed: number, aw: number) {
  k.sub(e.u, e.v, e.a, () => {
    if (e.t === 'vaso') { k.cyl(0, 0, 0, 0.2, 0.42, 7, 0xa5603c, 0.28); k.ball(0, 0.78, 0, 0.34, 0x3f6f38, 0.42, 7); }
    else if (e.t === 'tavolo' || e.t === 'ombrellone') {
      k.cyl(0, 0, 0, 0.22, 0.04, 8, IRON); k.box(0, 0, 0, 0.07, 0.72, 0.07, IRON, { top: false }); k.cyl(0, 0.72, 0, 0.38, 0.04, 10, 0xe9e4d8);
      for (let i = 0; i < 3; i++) { const q = i * 2.094 + 0.4; chair(k, Math.sin(q) * 0.68, Math.cos(q) * 0.68, q + Math.PI, seed % 2 ? 0x7a4a2a : 0x9a2f35); }
      if (e.t === 'ombrellone') { k.cyl(0, 0.7, 0, 0.03, 1.75, 5, 0xd8d2c2); k.lathe(0, 2.1, 0, [[1.3, 0], [0, 0.5]], 8, aw); k.lathe(0, 2.1, 0, [[0, 0.46], [1.28, -0.02]], 8, aw); }
    } else if (e.t === 'cassette' || e.t === 'fiori') {
      const fl = e.t === 'fiori', q = fl ? 2 : (seed + Math.round(e.u)) & 1;
      // espositore inclinato verso la strada, due cassette
      for (const s of [-1, 1]) { k.box(s * 0.53, 0, -0.18, 0.05, 1, 0.36, WOOD); k.cap(goods(s > 0 ? q : fl ? 2 : 1 - q), s * 0.265, 0.42, -0.02, 0.5, 0.64, false, 0.52); }
      k.box(0, 0, 0.28, 1.1, 0.5, 0.05, WOOD); k.box(0, 0, -0.36, 1.1, 1, 0.05, WOOD);
      if (fl) [0xd8577e, 0xf0c93e, 0xf1ecea].forEach((c, i) => k.ball((i - 1) * 0.35, 0.98, -0.22, 0.17, c, 0.2, 6));
    } else if (e.t === 'giornali') { k.box(0, 0, 0, 0.6, 1.5, 0.3, 0x4d5358); k.face(sub(TILE.V_TABAC, 0.03, 0.03, 0.6, 0.97), 0, 0.2, 0.16, 0.54, 1.2); }
    else if (e.t === 'lavagna') { k.beam(0, 0, 0.22, 0, 1, 0, 0.6, 0.04, 0x23302a); k.beam(0, 0, -0.22, 0, 1, 0, 0.6, 0.04, WOOD); }
    else if (e.t === 'gomme') for (let i = 0; i < 4; i++) k.lathe((i % 2) * 0.04, i * 0.21, 0, [[0.24, 0], [0.36, 0.03], [0.36, 0.18], [0.24, 0.21]], 10, 0x1d1e20);
  });
}

function* shopfront(k: Kit, F: Front): Generator<void, void> {
  const { d, f, W, c, box, seed } = F, t = d.shop.t, st = styleOf(t, d.shop.n, seed, d.shop);
  k.at(f.x, f.z, f.a);
  if (k.fine) for (const e of F.extras) extra(k, e, seed, st.aw?.[0] ?? 0xb8473a);
  if (PLAIN.has(t)) return;
  if (box >= 0 && t === 'alimentari') { portal(k, BOXES[box].c[1], BOXES[box].c[0], 12); return; }
  const L = c - W / 2, R = c + W / 2, dw = Math.min(1.25, W - 0.6), glow = (i: number) => lit(tileUV(i), 4);
  if (!k.fine) {
    k.wall(L, 0.3, R, 0.3, 2.38, H, st.f); k.face(glow(st.tile), c, 0.3, 0.08, W - 0.3, 2.08);
    if (st.aw && F.awn > 0.5) k.sheet([[L, 2.42, 0.3], [R, 2.42, 0.3], [R, 2.05, F.awn], [L, 2.05, F.awn]], [0, 0.95, 0.3], st.aw[0]);
    return;
  }
  // cornice: pilastrini e fascia dell'insegna
  for (const x of [L, R]) k.box(x, 0, 0.13, 0.24, 2.4, 0.26, st.t, { top: false });
  k.box(c, 2.38, 0.16, W + 0.24, H - 2.38, 0.32, st.f, { bottom: true });
  k.box(c, H, 0.2, W + 0.34, 0.07, 0.4, STONE, { bottom: true });
  // porta a vetri e vetrine ai lati, con zoccolo e montanti
  k.face(glow(TILE.GDOOR), 0, 0.04, 0.07, dw, 2.34); k.box(0, 0, 0.2, dw + 0.1, 0.05, 0.4, STONE);
  for (const [a, b] of [[L + 0.12, -dw / 2], [dw / 2, R - 0.12]]) {
    const w = b - a;
    if (w < 0.25) continue;
    k.box((a + b) / 2, 0, 0.1, w, 0.4, 0.2, st.t);
    const n = Math.max(1, Math.round(w / 2.2)), p = w / n, u = tileUV(st.tile), q = Math.min(1, p / 1.95);
    for (let i = 0; i < n; i++) {
      const o = (((seed + i) % 3) / 2) * (1 - q);
      k.face(lit([u[0] + (u[2] - u[0]) * o, u[1], u[0] + (u[2] - u[0]) * (o + q), u[3]], 4), a + (i + 0.5) * p, 0.4, 0.07, p, 1.98);
      if (i) k.box(a + i * p, 0.4, 0.09, 0.07, 1.98, 0.1, st.t, { top: false });
    }
  }
  for (const s of [-1, 1]) k.box((s * dw) / 2, 0, 0.1, 0.09, 2.38, 0.14, st.t, { top: false });
  yield;
  // tenda a righe con la mantovana
  if (st.aw && F.awn > 0.5) {
    const plain = st.aw[0] === st.aw[1], n = plain ? 1 : Math.max(3, Math.round(W / 0.5)) | 1, p = W / n, D = F.awn;
    for (let i = 0; i < n; i++) {
      const a = L + i * p, b = a + p, col = st.aw[i % 2];
      k.sheet([[a, 2.42, 0.3], [b, 2.42, 0.3], [b, 2.08, D], [a, 2.08, D]], [0, 0.95, 0.3], col);
      k.sheet([[a, 2.08, D], [b, 2.08, D], [b, 1.92, D], [a, 1.92, D]], [0, 0, 1], col);
    }
    for (const x of [L, R]) k.beam(x, 2.08, 0.2, x, 2.06, D, 0.03, 0.03, IRON);
  }
  // segni particolari
  if (t === 'farmacia') flagSign(k, blade(0), L, 3.15, 0.95);
  if (t === 'tabacchi') flagSign(k, blade(1), L, 3.15, 0.7);
  if (t === 'parrucchiere') { for (let i = 0; i < 6; i++) k.cyl(R, 1.2 + i * 0.14, 0.4, 0.09, 0.14, 8, [0xc8303a, 0xf4f2ec, 0x2d5f9c][i % 3]); k.ball(R, 2.1, 0.4, 0.11, 0xd8d4c8, 0.11, 7); k.box(R, 1.14, 0.32, 0.2, 0.06, 0.3, IRON, { bottom: true }); }
  if (t === 'gioielleria' || t === 'vestiti') k.row(Math.max(2, Math.round(W / 1.6)), (_, q) => k.box(L + 0.5 + q * (W - 1), 2.3, 0.42, 0.14, 0.1, 0.16, 0xd9c48a, { bottom: true }));
  if (t === 'armeria') for (let x = L + 0.4; x < R - 0.2; x += 0.35) if (Math.abs(x) > dw / 2 + 0.08) k.box(x, 0.4, 0.17, 0.03, 1.95, 0.03, 0x1f201c, { top: false });
  if (t === 'ristorante') for (const x of [L, R]) { k.box(x, 2, 0.36, 0.16, 0.3, 0.16, IRON, { bottom: true }); k.face(PANEL, x, 2.04, 0.445, 0.11, 0.2); }
  yield;
}

/** ingresso vetrato dei supermercati e delle gallerie: piloni, vetrata, fascia con l'insegna (la scritta è a parte) */
export function portal(k: Kit, band: number, wall: number, w: number, hi = 6.2) {
  const n = Math.round(w / 3.2), g = w - 1.6, r = lit(tileUV(TILE.SUPER), 4);
  for (const s of [-1, 1]) k.box((s * (w - 0.8)) / 2, 0, 0.85, 0.8, hi, 1.7, wall);
  k.box(0, 3.4, 0.82, w - 1.6, hi - 3.4, 1.64, band, { bottom: true });
  k.box(0, hi, 0.9, w + 0.3, 0.25, 2, STONE, { bottom: true });
  for (let i = 0; i < n; i++) k.face(r, ((i + 0.5) / n - 0.5) * g, 0, 0.1, g / n, 3.4);
  k.face(lit(tileUV(TILE.GDOOR), 4), 0, 0, 0.14, 2.6, 2.5);
  if (k.fine) for (let i = 0; i < 3; i++) k.cap(PANEL, (i - 1) * (w / 3.4), 3.38, 0.9, 1.2, 0.5, true);
}

export const shopMarks = (key: string, fronts: Front[]): Landmark[] => (fronts.length ? [{ key, build: function* (k: Kit) { for (const f of fronts) { yield* shopfront(k, f); yield; } } }] : []);
