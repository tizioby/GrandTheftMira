// Costruttore delle carrozzerie: due gusci (corpo e cabina) fatti di sagome in pianta sovrapposte, su cui vetri, fari,
// griglie, fessure delle portiere e passaruota si ritagliano di netto (niente bordi a scalini, niente pezzi sovrapposti).
// Si costruisce la metà sinistra (x ≥ 0) e la si specchia. d = distanza dal muso, y = altezza, x = distanza dal centro.
import * as THREE from 'three';

export const enum K { Paint, Glass, Trim, Chrome, Head, Tail, Tire, Rim, Plate, /** colore proprio lucido */ Gloss }
export type RGB = [number, number, number];
export const KC: RGB[] = [
  [1, 1, 1], [0.035, 0.045, 0.055], [0.05, 0.05, 0.055], [0.82, 0.82, 0.84], [0.95, 0.95, 0.9],
  [0.65, 0.04, 0.03], [0.03, 0.03, 0.03], [0.62, 0.64, 0.67], [0.93, 0.93, 0.9], [0.02, 0.02, 0.022],
];
export type Keys = [number, number][];
export type Pt = [number, number];

/** curva liscia (Hermite monotona) per i punti chiave */
export function curve(keys: Keys) {
  const n = keys.length, m: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[Math.min(n - 1, i + 1)];
    const s0 = i > 0 ? (b[1] - a[1]) / (b[0] - a[0]) : 0, s1 = i < n - 1 ? (c[1] - b[1]) / (c[0] - b[0]) : 0;
    m.push(i === 0 ? s1 : i === n - 1 ? s0 : s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1));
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

/** triangoli con normali e "cb" = (colore, tipo) */
export class Mesh {
  pos: number[] = []; nrm: number[] = []; cb: number[] = [];
  vert(p: ArrayLike<number>, sx: number, k: K, c: RGB) { this.pos.push(p[0] * sx, p[1], p[2]); this.nrm.push(p[3] * sx, p[4], p[5]); this.cb.push(c[0], c[1], c[2], k); }
  add(g: THREE.BufferGeometry, k: K, m?: THREE.Matrix4, flip = false, col: RGB = KC[k], mirror = false) {
    const geo = g.index ? g.toNonIndexed() : g;
    if (m) geo.applyMatrix4(m);
    const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
    for (let j = 0; j < p.count; j++) { // mirror: geometria specchiata, si gira solo il verso delle facce
      const i = flip || mirror ? j - (j % 3) + 2 - (j % 3) : j, f = flip ? -1 : 1;
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nrm.push(n.getX(i) * f, n.getY(i) * f, n.getZ(i) * f);
      this.cb.push(...col, k);
    }
  }
  /** geometria con i vertici uguali in comune (un quarto della memoria) */
  build() {
    const { pos, nrm, cb } = this, n = pos.length / 3, idx: number[] = [], P: number[] = [], N: number[] = [], C: number[] = [];
    // tabella dei vertici già visti: chiave = posizione, normale e colore arrotondati
    const size = 1 << Math.ceil(Math.log2(n + 1)), head = new Int32Array(size).fill(-1), next: number[] = [], keys: number[] = [], k = new Int32Array(8);
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = i * 4;
      for (let j = 0; j < 3; j++) { k[j] = Math.round(pos[a + j] * 2e4); k[3 + j] = Math.round(nrm[a + j] * 60); }
      k[6] = cb[b + 3]; k[7] = Math.round(cb[b] * 1000) * 1e6 + Math.round(cb[b + 1] * 1000) * 1000 + Math.round(cb[b + 2] * 1000);
      let h = 0; for (let j = 0; j < 8; j++) h = Math.imul(h ^ k[j], 0x9e3779b1) ^ (h >>> 13);
      h = (h ^ (h >>> 16)) & (size - 1);
      let q = head[h];
      find: while (q >= 0) { for (let j = 0; j < 8; j++) if (keys[q * 8 + j] !== k[j]) { q = next[q]; continue find; } break; }
      if (q < 0) { q = P.length / 3; next.push(head[h]); head[h] = q; for (let j = 0; j < 8; j++) keys.push(k[j]); P.push(pos[a], pos[a + 1], pos[a + 2]); N.push(nrm[a], nrm[a + 1], nrm[a + 2]); C.push(cb[b], cb[b + 1], cb[b + 2], cb[b + 3]); }
      idx.push(q);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('cb', new THREE.Float32BufferAttribute(C, 4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
}
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

// ---------- sagome piane ----------
export const R = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const C = (x: number, y: number, rx: number, ry = rx, n = 16): Pt[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * rx, y + Math.sin((i / n) * Math.PI * 2) * ry]);
/** linea spezzata larga w */
export const line = (w: number, ...p: Pt[]): Pt[][] => p.slice(1).map((b, i) => { const a = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / l) * w / 2, ny = ((b[0] - a[0]) / l) * w / 2; return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]; });
/** anello (cornice) fra un contorno e lo stesso allargato di w */
export const grow = (p: Pt[], w: number): Pt[] => { const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length; return p.map(([x, y]) => { const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy) || 1; return [x + (dx / l) * w * 1.25, y + (dy / l) * w * 1.25]; }); };

/** forma di un'auto: misure in metri */
export interface Spec {
  L: number; W: number; H: number; r: number; ax: [number, number];
  /** fondo lungo l'auto */
  bot: Keys;
  /** spigolo alto della fiancata (cofano, linea di cintura, coda) */
  deck: Keys;
  /** quanto sale il centro del cofano e del baule rispetto allo spigolo (negativo: parafanghi più alti del cofano) */
  crown?: Keys;
  /** arretramento di muso e coda per altezza (0 = in basso, 1 = in cima) */
  nose?: Keys; tail?: Keys;
  /** quanto è bombato il muso (e la coda) in pianta, e quanto sono squadrati gli angoli */
  bow?: [number, number]; sq?: [number, number];
  /** mezza larghezza lungo l'auto (1 = tutta) e in altezza */
  hw?: Keys; sec?: Keys;
  cab: {
    /** parabrezza e lunotto: distanza dal muso per altezza (0 = base, 1 = tetto) */
    f: Keys; r: Keys;
    /** mezza larghezza alla base e al tetto */
    w: [number, number]; bow?: [number, number]; sq?: [number, number];
    /** quanto si stringe dietro, e di quanto si abbassa il tetto davanti e dietro */
    taper?: number; arch?: [number, number]; /** bombatura del tetto */ crown?: number;
    /** vetri davanti e dietro: da che altezza a che altezza (0..1) */
    fg?: [number, number]; rg?: [number, number] | null;
  };
  /** contorno dei vetri laterali; montanti: [d in basso, d in alto, larghezza] */
  win?: Pt[]; pil?: [number, number, number][]; frame?: K; frameC?: RGB;
  /** fessure delle portiere (d in basso, d in alto) */
  doors?: [number, number][]; handles?: Pt[]; handleK?: K;
  /** altezza della fascia scura in basso e larghezza dei passaruota di plastica */
  sill?: number; flare?: number; arch?: number;
  /** specchietti: d, y */
  mirror?: Pt | null; mirrorK?: K; mirrorC?: RGB;
  plateF?: number | null; plateR?: number | null; /** targa davanti spostata di lato */ plateX?: number;
  /** quanto le ruote stanno in fuori o in dentro rispetto alla fiancata */ out?: number;
  /** fessure del cofano: mezza larghezza, da d a d */
  hood?: [number, number, number] | null;
  draw?: (b: Shell) => void;
  /** alettone di serie: si toglie se in officina se ne monta un altro */
  wing?: (b: Shell) => void;
}

type On = 'front' | 'side' | 'rear' | 'top' | 'win' | 'roof' | 'ws';
const enum T { Front = 1, FCorner = 2, Side = 4, RCorner = 8, Rear = 16, Top = 32, CFront = 64, CSide = 128, CRear = 256, CRCorner = 512, CTop = 1024, CFCorner = 2048 }
const MASK: Record<On, number> = {
  front: T.Front | T.FCorner | T.Top, side: T.FCorner | T.Side | T.RCorner, rear: T.Rear | T.RCorner | T.Top | T.CRear | T.CRCorner,
  ws: T.CFront | T.CFCorner, top: T.Top, win: T.CSide | T.CFCorner | T.CRCorner, roof: T.CTop,
};
interface Frag { t: number; k: K; c: RGB; /** x y z nx ny nz */ v: number[][]; /** ingombro (calcolato una volta): x, y, d */ b?: number[] }
function bounds(f: Frag, L2: number) {
  const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  for (const v of f.v) { const x = v[0], y = v[1], d = L2 - v[2]; if (x < b[0]) b[0] = x; if (x > b[1]) b[1] = x; if (y < b[2]) b[2] = y; if (y > b[3]) b[3] = y; if (d < b[4]) b[4] = d; if (d > b[5]) b[5] = d; }
  return (f.b = b);
}

const S_COL = [0, 0.22, 0.42, 0.6, 0.75, 0.86, 0.94, 0.985, 1];

export class Shell {
  readonly out = new Mesh();
  frags: Frag[] = [];
  readonly L2: number;
  private bot; private deck; private crown; private hw; private sec;
  constructor(readonly s: Spec) {
    this.L2 = s.L / 2;
    this.bot = curve(s.bot); this.deck = curve(s.deck); this.crown = curve(s.crown ?? [[0, 0], [0.5, 0.035], [s.L - 0.4, 0.03], [s.L, 0]]);
    this.hw = curve(s.hw ?? [[0, 0.94], [0.6, 1], [s.L - 0.6, 1], [s.L, 0.95]]); this.sec = curve(s.sec ?? [[0, 0.92], [0.2, 0.975], [0.55, 1], [0.86, 0.975], [1, 0.91]]);
  }
  half(d: number) { return (this.hw(d) * this.s.W) / 2; }
  /** altezza della carrozzeria (cabina compresa) al centro, a distanza d dal muso */
  topAt(d: number) {
    const c = this.s.cab, f = curve(c.f), r = curve(c.r), y0 = this.deck(d) + this.crown(d);
    for (let v = 1; v > 0; v -= 0.05) if (d >= f(v) && d <= r(v)) return Math.max(y0, this.deck(d) + (this.s.H - this.deck(d)) * v);
    return y0;
  }
  bottom(d: number) { return this.bot(d); }

  // ---------- gusci ----------
  /** griglia di sagome in pianta: righe dal basso in alto, colonne dal centro del muso al centro della coda */
  private rows(ts: number[], o: { f: (t: number) => number; r: (t: number) => number; hw: (t: number, d: number) => number; y: (t: number, d: number) => number; bow: [number, number]; sq: [number, number]; n: number }) {
    return ts.map((t) => {
      const f = o.f(t), r = o.r(t), row: number[][] = [], put = (x: number, d: number) => row.push([x, o.y(t, d), this.L2 - d]);
      const bend = (s: number, p: number) => 1 - Math.pow(1 - Math.pow(s, p), 1 / p);
      const df = f + o.bow[0], dr = r - o.bow[1], wf = o.hw(t, df), wr = o.hw(t, dr);
      for (const s of S_COL) put(s * wf, f + o.bow[0] * bend(s, o.sq[0]));
      for (let i = 1; i < o.n; i++) { const d = df + ((dr - df) * i) / o.n; put(o.hw(t, d), d); }
      for (const s of [...S_COL].reverse()) put(s * wr, r - o.bow[1] * bend(s, o.sq[1]));
      return row;
    });
  }
  private quads: { t: number; k: K; c: RGB; v: number[][] }[] = [];
  private quad(a: number[], b: number[], c: number[], d: number[], t: number, k: K = K.Paint, col: RGB = KC[k]) {
    const same = (p: number[], q: number[]) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-5;
    for (const v of [[a, b, c], [a, c, d]]) if (!same(v[0], v[1]) && !same(v[1], v[2]) && !same(v[0], v[2])) this.quads.push({ t, k, c: col, v });
  }
  /** chiusura in alto: dallo spigolo verso il centro, col centro più alto di crown */
  private cap(edge: number[][], crown: (d: number) => number, t: number, skip?: (d: number) => boolean) {
    const F = [1, 0.82, 0.5, 0], w = Math.max(...edge.map((e) => e[0])); // davanti e dietro, dove il bordo gira, la bombatura si spegne
    const P = edge.map((e) => F.map((f) => [e[0] * f, e[1] + crown(this.L2 - e[2]) * (1 - f * f) * Math.min(1, (e[0] / w) * 1.15) ** 2, e[2]]));
    for (let i = 0; i + 1 < edge.length; i++) for (let j = 0; j < 3; j++) {
      if (skip && skip(this.L2 - edge[i][2]) && skip(this.L2 - edge[i + 1][2])) continue;
      this.quad(P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1], t);
    }
  }
  private build() {
    const s = this.s, c = s.cab, nF = S_COL.length;
    // corpo
    const nose = curve(s.nose ?? [[0, 0.12], [0.3, 0.01], [0.55, 0], [1, 0.1]]), tail = curve(s.tail ?? [[0, 0.12], [0.3, 0.01], [0.6, 0], [1, 0.05]]);
    const TS = [0, 0.1, 0.24, 0.4, 0.56, 0.7, 0.82, 0.92, 1], n = Math.round(s.L / 0.19);
    const body = this.rows(TS, {
      f: nose, r: (t) => s.L - tail(t), hw: (t, d) => this.half(d) * this.sec(t),
      y: (t, d) => this.bot(d) + (this.deck(d) - this.bot(d)) * t, bow: s.bow ?? [0.24, 0.2], sq: s.sq ?? [2.6, 2.8], n,
    });
    const tag = (i: number, cols: number, [a, b, m, e, r]: number[]) => (i < 5 ? a : i < nF - 1 ? b : i < cols - nF ? m : i < cols - 6 ? e : r);
    for (let j = 0; j + 1 < TS.length; j++) for (let i = 0; i + 1 < body[j].length; i++) this.quad(body[j][i], body[j][i + 1], body[j + 1][i + 1], body[j + 1][i], tag(i, body[j].length, [T.Front, T.FCorner, T.Side, T.RCorner, T.Rear]));
    const cf = curve(c.f), cr = curve(c.r);
    const top = body[TS.length - 1];
    this.cap(top, this.crown, T.Top, (d) => d > cf(0) + (c.bow?.[0] ?? 0.2) + 0.12 && d < cr(0) - (c.bow?.[1] ?? 0.1) - 0.12);
    // fondo piatto
    const low = body[0];
    for (let i = 0; i + 1 < low.length; i++) this.quad(low[i + 1], low[i], [0, low[i][1], low[i][2]], [0, low[i + 1][1], low[i + 1][2]], 0, K.Trim);
    // cabina
    const VS = [0, 0.05, 0.25, 0.48, 0.7, 0.86, 0.95, 1], [w0, w1] = c.w, arch = c.arch ?? [0.03, 0.05];
    const d0 = cf(1), d1 = cr(1), mid = (d0 + d1) / 2, base = (d: number) => this.deck(d) - 0.015;
    const roof = (d: number) => { const q = (d - mid) / ((d1 - d0) / 2 || 1), k = Math.min(1, Math.abs(q)); return s.H - (q < 0 ? arch[0] : arch[1]) * k * k; };
    const wide = (v: number, d: number) => { const g = Math.pow(v, 1.35), t = Math.max(0, (d - mid) / (s.L - mid)); return Math.min((w0 + (w1 - w0) * g) * (1 - (c.taper ?? 0) * t * t), v < 0.03 ? this.half(d) * this.sec(1) : 9); };
    const cab = this.rows(VS, { f: cf, r: cr, hw: wide, y: (v, d) => base(d) + (roof(d) - base(d)) * v, bow: c.bow ?? [0.2, 0.1], sq: c.sq ?? [2.6, 3], n: 11 });
    const [g0, g1] = c.fg ?? [0.05, 0.95], rg = c.rg === undefined ? [0.05, 0.95] : c.rg;
    for (let j = 0; j + 1 < VS.length; j++) for (let i = 0; i + 1 < cab[j].length; i++) {
      const m = (VS[j] + VS[j + 1]) / 2, len = cab[j].length;
      const front = i < nF - 2, back = i >= len - nF + 1;
      const k = (front && m > g0 && m < g1) || (back && rg && m > rg[0] && m < rg[1]) ? K.Glass : (front && m <= g0) ? K.Trim : K.Paint;
      this.quad(cab[j][i], cab[j][i + 1], cab[j + 1][i + 1], cab[j + 1][i], tag(i, len, [T.CFront, T.CFCorner, T.CSide, T.CRCorner, T.CRear]), k);
    }
    const cr1 = c.crown ?? 0.035;
    this.cap(cab[VS.length - 1], () => cr1, T.CTop);
    this.smooth();
  }
  /** normali lisce, tranne dove la lamiera fa uno spigolo */
  private smooth() {
    const key = (p: number[]) => `${Math.round(p[0] * 2e4)},${Math.round(p[1] * 2e4)},${Math.round(p[2] * 2e4)}`, near = new Map<string, number[][]>();
    const fn = this.quads.map(({ v: [a, b, c] }) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx], l = Math.hypot(n[0], n[1], n[2]) || 1;
      return [n[0] / l, n[1] / l, n[2] / l, l];
    });
    this.quads.forEach((q, i) => { for (const p of q.v) { const k = key(p); let l = near.get(k); if (!l) near.set(k, (l = [])); l.push(fn[i]); } });
    this.frags = this.quads.map((q, i) => ({ t: q.t, k: q.k, c: q.c, v: q.v.map((p) => {
      const f = fn[i], s = [0, 0, 0];
      for (const o of near.get(key(p))!) if (o[0] * f[0] + o[1] * f[1] + o[2] * f[2] > 0.72) { s[0] += o[0] * o[3]; s[1] += o[1] * o[3]; s[2] += o[2] * o[3]; }
      if (Math.abs(p[0]) < 1e-4) s[0] = 0;
      const l = Math.hypot(s[0], s[1], s[2]) || 1;
      return [p[0], p[1], p[2], s[0] / l, s[1] / l, s[2] / l];
    }) }));
    this.quads = [];
  }

  // ---------- ritagli ----------
  /** colora la parte di lamiera dentro le sagome (k = null: la toglie); only: solo su questi materiali */
  cut(on: On, k: K | null, polys: Pt[][], c?: RGB, only?: (k: K) => boolean) {
    const max = 1.1;
    const mask = MASK[on], side = on === 'side' || on === 'win', L2 = this.L2;
    const U = side || on === 'top' || on === 'roof' ? (v: number[]) => L2 - v[2] : (v: number[]) => v[0];
    const iu = side || on === 'top' || on === 'roof' ? 4 : 0, iv = on === 'top' || on === 'roof' ? 0 : 2;
    const V = on === 'top' || on === 'roof' ? (v: number[]) => v[0] : (v: number[]) => v[1];
    for (const raw of polys) for (const p of convex(raw)) {
      const x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0])), y0 = Math.min(...p.map((q) => q[1])), y1 = Math.max(...p.map((q) => q[1]));
      const next: Frag[] = [];
      for (const f of this.frags) {
        if (!(f.t & mask) || (only && !only(f.k))) { next.push(f); continue; }
        const q = f.b ?? bounds(f, L2), dmin = q[4], dmax = q[5], a = q[iu], b = q[iu + 1], e = q[iv], g = q[iv + 1];
        if (b <= x0 || a >= x1 || g <= y0 || e >= y1 || (on === 'front' && dmin > max) || (on === 'rear' && dmax < this.s.L - max)) { next.push(f); continue; }
        let ins = f.v; const outs: number[][][] = [];
        for (let i = 0; i < p.length && ins.length; i++) {
          const A = p[i], B = p[(i + 1) % p.length], [q, o] = split(ins, (v) => (B[0] - A[0]) * (V(v) - A[1]) - (B[1] - A[1]) * (U(v) - A[0]));
          ins = q; if (o.length) outs.push(o);
        }
        if (ins.length < 3) { next.push(f); continue; }
        for (const o of outs) next.push({ t: f.t, k: f.k, c: f.c, v: o });
        if (k !== null) next.push({ t: f.t, k, c: c ?? KC[k], v: ins });
      }
      this.frags = next;
    }
  }
  front(k: K, ...p: Pt[][]) { this.cut('front', k, p); }
  rear(k: K, ...p: Pt[][]) { this.cut('rear', k, p); }
  side(k: K, ...p: Pt[][]) { this.cut('side', k, p); }
  top(k: K, ...p: Pt[][]) { this.cut('top', k, p); }
  /** colora la vernice della cabina (tetto e montanti), o solo il tetto */
  cabin(k: K, c?: RGB, only = false) { for (const f of this.frags) if (f.k === K.Paint && (only ? f.t === T.CTop : f.t >= T.CFront)) { f.k = k; f.c = c ?? KC[k]; } }
  /** punto della lamiera visto da davanti (x, y), da dietro o di lato (d, y): distanza dal muso, x e normale */
  hit(on: 'front' | 'rear' | 'side', u: number, v: number) {
    const mask = on === 'front' ? T.Front | T.FCorner | T.Top : on === 'rear' ? T.Rear | T.RCorner | T.Top : T.Side | T.FCorner | T.RCorner, L2 = this.L2;
    let best: number[] | null = null;
    for (const f of this.frags) if (f.t & mask) { const e = f.b ?? bounds(f, L2), iu = on === 'side' ? 4 : 0; if (u < e[iu] - 1e-3 || u > e[iu + 1] + 1e-3 || v < e[2] - 1e-3 || v > e[3] + 1e-3) continue; for (let i = 1; i + 1 < f.v.length; i++) {
      const [a, b, c] = [f.v[0], f.v[i], f.v[i + 1]], U = (p: number[]) => (on === 'side' ? L2 - p[2] : p[0]);
      const q = (U(b) - U(a)) * (c[1] - a[1]) - (U(c) - U(a)) * (b[1] - a[1]); if (Math.abs(q) < 1e-9) continue;
      const s = ((u - U(a)) * (c[1] - a[1]) - (U(c) - U(a)) * (v - a[1])) / q, t = ((U(b) - U(a)) * (v - a[1]) - (u - U(a)) * (b[1] - a[1])) / q;
      if (s < -1e-3 || t < -1e-3 || s + t > 1.001) continue;
      const p = a.map((x, j) => x + (b[j] - x) * s + (c[j] - x) * t);
      if (!best || (on === 'front' ? p[2] > best[2] : on === 'rear' ? p[2] < best[2] : p[0] > best[0])) best = p;
    } }
    const p = best ?? (on === 'side' ? [this.half(u), v, L2 - u, 1, 0, 0] : [u, v, on === 'front' ? L2 : -L2, 0, 0, on === 'front' ? 1 : -1]);
    return { x: p[0], y: p[1], d: L2 - p[2], n: [p[3], p[4], p[5]] };
  }
  /** scatola appoggiata al muso o alla coda, sui due lati (o al centro se x = 0) */
  on(w: 'front' | 'rear', k: K, x: number, y: number, bw: number, bh: number, bl = 0.03, out = 0, c?: RGB) { const h = this.hit(w, x, y); this.b(k, bw, bh, bl, x, y, h.d + (w === 'front' ? -out : out), 0, 0, 0, c); }
  /** fanale tondo sulla lamiera, orientato come lei (k = quanto la segue) */
  eye(w: 'front' | 'rear', x: number, y: number, r: number, o: { k?: K; ring?: K | null; ry?: number; deep?: number; follow?: number; out?: number } = {}) {
    const h = this.hit(w, x, y), q = o.follow ?? 0.6, s = w === 'front' ? 1 : -1, n = new THREE.Vector3(h.n[0] * q, h.n[1] * q, h.n[2] * q + s * (1 - q)).normalize(), deep = o.deep ?? 0.04;
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.z < -0.999 ? new THREE.Vector3(1e-3, 0, -1).normalize() : n);
    const dome = (k: K, a: number, z: number, e: number) => { for (const m of [1, -1]) {
      const g = new THREE.SphereGeometry(1, 16, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(a, (a * (o.ry ?? r)) / r, e).translate(0, 0, z - 0.012).applyQuaternion(turn).translate(x, y, this.L2 - h.d + s * (o.out ?? 0));
      this.out.add(g, k, m < 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : undefined, false, KC[k], m < 0);
    } };
    if (o.ring !== null) dome(o.ring ?? K.Chrome, r * 1.17, 0, deep * 0.8);
    dome(o.k ?? K.Head, r, 0.006, deep);
  }
  /** scarichi */
  pipes(y: number, r: number, ...xs: number[]) { for (const x of xs) { const z = this.L2 - this.hit('rear', x + 1e-3, y).d; for (const s of x ? [1, -1] : [1]) { this.out.add(new THREE.CylinderGeometry(r, r, 0.12, 12, 1, true), K.Chrome, at(s * x, y, z + 0.02, Math.PI / 2)); this.out.add(new THREE.CircleGeometry(r * 0.86, 10), K.Tire, at(s * x, y, z - 0.02, 0, Math.PI)); } } }
  // ---------- pezzi aggiunti ----------
  /** pezzo sui due lati (x > 0 = sinistra) */
  two(g: () => THREE.BufferGeometry, k: K, x: number, y: number, d: number, rx = 0, ry = 0, rz = 0, c?: RGB) { for (const s of [1, -1]) this.out.add(g(), k, at(s * x, y, this.L2 - d, rx, s * ry, s * rz), false, c); }
  one(g: THREE.BufferGeometry, k: K, x: number, y: number, d: number, rx = 0, ry = 0, rz = 0, c?: RGB) { this.out.add(g, k, at(x, y, this.L2 - d, rx, ry, rz), false, c); }
  /** scatola sui due lati, o al centro se x = 0 */
  b(k: K, w: number, h: number, l: number, x: number, y: number, d: number, rx = 0, ry = 0, rz = 0, c?: RGB) { if (x) this.two(() => box(w, h, l), k, x, y, d, rx, ry, rz, c); else this.one(box(w, h, l), k, 0, y, d, rx, 0, 0, c); }
  finish(wing: boolean) {
    const s = this.s, o = this.out;
    this.build();
    const clear = this.bot(s.L / 2), arch = s.arch ?? 0.055, sill = s.sill ?? 0.07;
    // fascia bassa
    if (sill > 0) this.side(K.Trim, sill >= 0.12 ? R(0, 0, s.L, clear + sill) : R(s.ax[0], 0, s.ax[1], clear + sill));
    if (s.flare) for (const a of s.ax) this.side(K.Trim, C(a, s.r, s.r + arch + s.flare, undefined, 22));
    // fessure delle portiere e del cofano
    const gap = 0.011;
    const y0 = clear + sill + 0.03;
    for (const [a, b] of s.doors ?? []) this.side(K.Trim, ...line(gap, [a, y0], [a, y0 + 0.3], [b, 1.4]));
    if (s.doors && s.doors.length > 1) this.side(K.Trim, R(s.doors[0][0], y0 - gap / 2, s.doors[s.doors.length - 1][0], y0 + gap / 2));
    if (s.hood) { const [w, a, b] = s.hood; this.top(K.Trim, R(a, w - gap / 2, b, w + gap / 2)); }
    // vetri laterali
    if (s.win) {
      this.cut('win', s.frame ?? K.Trim, [grow(s.win, 0.022)], s.frameC, (k) => k !== K.Glass);
      this.cut('win', K.Glass, [s.win]);
      for (const [a, b, w] of s.pil ?? []) { const lo = Math.min(...s.win.map((p) => p[1])) - 0.03, hi = Math.max(...s.win.map((p) => p[1])) + 0.03; this.cut('win', s.frameC && s.frame !== K.Chrome ? s.frame! : K.Trim, line(w, [a, lo], [b, hi])); }
    }
    s.draw?.(this);
    if (wing) s.wing?.(this);
    // passaruota: buco vero, con dentro la lamiera scura
    for (const a of s.ax) {
      const q = s.r + arch, N = 20, y0 = this.bot(a), t0 = Math.asin(Math.max(-1, Math.min(1, (y0 - s.r) / q)));
      // bordo dell'arco sulla lamiera, da davanti a dietro passando sopra
      const rim = Array.from({ length: N + 1 }, (_, i) => { const t = Math.PI - t0 - ((Math.PI - 2 * t0) * i) / N, d = a + Math.cos(t) * q, y = s.r + Math.sin(t) * q, h = this.hit('side', d, y + (i === 0 || i === N ? 0.02 : 0)); return { x: h.x, y, d, n: [0, -Math.sin(t), Math.cos(t)] }; });
      this.cut('side', null, [C(a, s.r, q, undefined, 24)]);
      const xi = Math.min(...rim.map((p) => p.x)) - 0.3;
      for (const sd of [1, -1]) {
        const v = (p: (typeof rim)[0], inn: boolean) => [inn ? xi : p.x, p.y, this.L2 - p.d, ...(p.n)], put = (...t: number[][]) => { for (const p of sd > 0 ? t : [t[0], t[2], t[1]]) o.vert(p, sd, K.Trim, KC[K.Trim]); };
        const mid = [xi, y0, this.L2 - a, 1, 0, 0], flat = (p: (typeof rim)[0]) => [xi, p.y, this.L2 - p.d, 1, 0, 0];
        for (let i = 0; i < N; i++) { const p = rim[i], e = rim[i + 1]; put(v(p, false), v(e, true), v(e, false)); put(v(p, false), v(p, true), v(e, true)); put(mid, flat(e), flat(p)); }
      }
    }
    if (s.mirror) {
      const [d, y] = s.mirror, x = this.half(d) * 0.94;
      this.two(() => new THREE.SphereGeometry(1, 10, 6).scale(0.105, 0.07, 0.06), s.mirrorK ?? K.Paint, x + 0.1, y, d, 0, 0, 0, s.mirrorC);
      this.b(K.Trim, 0.12, 0.025, 0.04, x, y - 0.045, d);
    }
    for (const [d, y] of s.handles ?? []) this.b(s.handleK ?? K.Paint, 0.03, 0.026, 0.17, this.hit('side', d, y).x + 0.006, y, d);
    const plate = (y: number, f: boolean) => { const x = f ? s.plateX ?? 0 : 0, q = this.hit(f ? 'front' : 'rear', Math.abs(x) + 0.001, y), z = this.L2 - q.d + (f ? 0.012 : -0.012); o.add(box(0.5, 0.11, 0.02), K.Plate, at(x, y, z)); for (const e of [-0.235, 0.235]) o.add(box(0.03, 0.112, 0.022), K.Gloss, at(x + e, y, z), false, [0.04, 0.12, 0.45]); };
    if (s.plateF !== null) plate(s.plateF ?? 0.36, true);
    if (s.plateR !== null) plate(s.plateR ?? 0.6, false);
    for (const f of this.frags) for (const sx of [1, -1]) for (let i = 1; i + 1 < f.v.length; i++) {
      const t = sx > 0 ? [f.v[0], f.v[i], f.v[i + 1]] : [f.v[0], f.v[i + 1], f.v[i]];
      for (const v of t) o.vert(v, sx, f.k, f.c);
    }
    return o.build();
  }
}

/** taglia un poligono: parte con f ≥ 0 e parte con f < 0 */
function split(v: number[][], f: (p: number[]) => number): [number[][], number[][]] {
  const e = v.map(f), eps = 1e-7;
  if (e.every((q) => q >= -eps)) return [v, []];
  if (e.every((q) => q <= eps)) return [[], v];
  const a: number[][] = [], b: number[][] = [];
  for (let i = 0; i < v.length; i++) {
    const j = (i + 1) % v.length, p = v[i], q = v[j];
    if (e[i] >= 0) a.push(p);
    if (e[i] <= 0) b.push(p);
    if ((e[i] > 0 && e[j] < 0) || (e[i] < 0 && e[j] > 0)) { const t = e[i] / (e[i] - e[j]), m = p.map((x, n) => x + (q[n] - x) * t); a.push(m); b.push(m); }
  }
  return [a, b];
}
/** sagoma in pezzi convessi, in senso antiorario */
function convex(p: Pt[]): Pt[][] {
  const area = p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0), q = area < 0 ? [...p].reverse() : p;
  const ok = q.every((b, i) => { const a = q[(i + q.length - 1) % q.length], c = q[(i + 1) % q.length]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) >= -1e-9; });
  if (ok) return [q];
  const v = q.map((a) => new THREE.Vector2(...a));
  return THREE.ShapeUtils.triangulateShape(v, []).map((t) => t.map((i) => q[i]));
}
