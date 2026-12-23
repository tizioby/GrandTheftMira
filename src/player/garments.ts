// Dettagli dei vestiti: la geometria che rende un capo più di un guscio del corpo (orli spessi, colletti, cappuccio,
// cerniere, tasche, bottoni, cinture, lacci, suole). Ogni pezzo si costruisce nella posa di riposo, appoggiato sulla
// superficie del capo (raggi lanciati da dentro il corpo verso fuori), e prende i pesi dello scheletro dal vertice
// del capo più vicino: così segue le animazioni e finisce nello stesso disegno del capo (una draw call per capo).
import * as THREE from 'three';

export interface Hit { p: THREE.Vector3; n: THREE.Vector3; vi: number }
export interface Hem { pts: THREE.Vector3[]; nrm: THREE.Vector3[]; vi: number[]; closed: boolean; y: number }
/** colore di un pezzo: 0 = colore del capo moltiplicato, 1 = colore proprio (stoffa), 2 = metallo, 3 = secondo colore del capo, 4 = camicia sotto, 5 = cravatta */
export interface Col { rgb: [number, number, number]; kind: 0 | 1 | 2 | 3 | 4 | 5 }
export const tint = (k: number): Col => ({ rgb: [k, k, k], kind: 0 });
const hex = (h: string): [number, number, number] => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const paint = (h: string): Col => ({ rgb: hex(h), kind: 1 });
export const second = (k = 1): Col => ({ rgb: [k, k, k], kind: 3 });
export const under = (k = 1): Col => ({ rgb: [k, k, k], kind: 4 });
export const tie = (k = 1): Col => ({ rgb: [k, k, k], kind: 5 });
export const metal = (h = '#c9ccd2'): Col => ({ rgb: hex(h), kind: 2 });

export interface Ctx {
  /** +1 o -1: verso dove guarda Santiago lungo z */
  front: number;
  ref: { hem: number; waist: number; neck: number; ground: number };
  bone(name: string): THREE.Vector3;
  /** asse del busto all'altezza y */
  torso(y: number): THREE.Vector3;
  /** asse di un arto: s 0 = prima articolazione, 1 = seconda… (gamba: anca, ginocchio, caviglia, pianta, punta) */
  limb(side: 'l' | 'r', kind: 'leg' | 'arm', s: number): THREE.Vector3;
  /** primo punto del capo lungo il raggio (da dentro verso fuori) */
  cast(origin: THREE.Vector3, dir: THREE.Vector3): Hit | null;
  hems: Hem[];
  /** vertice del corpo più vicino in una zona (gambe: dallo stesso lato) */
  near(p: THREE.Vector3, part: 'torso' | 'leg'): number;
  /** quanto sporgono le gambe a quota y nella direzione a (0 davanti) dall'asse (0, z0) */
  girth(y: number, a: number, z0: number): number;
  /** vertici coperti dal capo */
  covered(): { p: THREE.Vector3; vi: number }[];
}

const UP = new THREE.Vector3(0, 1, 0);

export class Detail {
  pos: number[] = []; uv: number[] = []; vi: number[] = []; col: number[] = []; rib: number[] = [];
  private hint: number[] = [];
  /** vertici che seguono più parti del corpo insieme (falde): [vertice del corpo, peso] */
  mix = new Map<number, [number, number][]>();
  idx: number[] = [];
  get count() { return this.pos.length / 3; }

  vert(p: THREE.Vector3, hint: THREE.Vector3, u: number, w: number, vi: number, c: Col, rib = 0) {
    this.pos.push(p.x, p.y, p.z); this.hint.push(hint.x, hint.y, hint.z); this.uv.push(u, w); this.vi.push(vi);
    this.col.push(c.rgb[0], c.rgb[1], c.rgb[2], c.kind); this.rib.push(rib);
    return this.count - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }

  /** tubo lungo un percorso; r(t) raggio (o [verticale, orizzontale]) con t tra 0 e 1 */
  tube(path: { p: THREE.Vector3; vi: number; mix?: [number, number][] }[], r: number | ((t: number) => number | [number, number]), c: Col,
    o: { sides?: number; closed?: boolean; up?: THREE.Vector3; cap?: boolean; rib?: number } = {}) {
    const m = path.length, sides = o.sides ?? 7;
    if (m < 2) return;
    const rings: number[][] = [];
    let len = 0;
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), q = new THREE.Vector3(), h = new THREE.Vector3();
    for (let i = 0; i < m; i++) {
      const prev = path[o.closed ? (i - 1 + m) % m : Math.max(0, i - 1)].p, next = path[o.closed ? (i + 1) % m : Math.min(m - 1, i + 1)].p;
      T.subVectors(next, prev).normalize();
      if (i) len += path[i].p.distanceTo(path[i - 1].p);
      const up = o.up ?? UP;
      N.copy(up).addScaledVector(T, -up.dot(T));
      if (N.lengthSq() < 1e-6) N.set(1, 0, 0).addScaledVector(T, -T.x);
      N.normalize();
      B.crossVectors(T, N);
      const rr = typeof r === 'number' ? r : r(m > 1 ? i / (m - 1) : 0);
      const [ra, rb] = Array.isArray(rr) ? rr : [rr, rr];
      const ring: number[] = [];
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        h.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        q.copy(path[i].p).addScaledVector(N, Math.cos(a) * ra).addScaledVector(B, Math.sin(a) * rb);
        ring.push(this.vert(q, h, len * 0.7, j / sides * 0.06, path[i].vi, c, o.rib ?? 0)); const mix = path[i].mix; if (mix) this.mix.set(this.count - 1, mix);
      }
      rings.push(ring);
    }
    const segs = o.closed ? m : m - 1;
    for (let i = 0; i < segs; i++) {
      const a = rings[i], b = rings[(i + 1) % m];
      for (let j = 0; j < sides; j++) this.quad(a[j], b[j], b[j + 1], a[j + 1]);
    }
    if (o.cap && !o.closed) for (const [ring, k, s] of [[rings[0], 0, -1], [rings[m - 1], m - 1, 1]] as const) {
      const prev = path[Math.max(0, k - 1)].p, next = path[Math.min(m - 1, k + 1)].p;
      T.subVectors(next, prev).normalize().multiplyScalar(s);
      const cv = this.vert(path[k].p, T, 0, 0, path[k].vi, c);
      for (let j = 0; j < sides; j++) this.idx.push(cv, ring[j], ring[j + 1]);
    }
  }

  /** nastro appoggiato sulla superficie (cuciture, cerniere, strisce, cinture) */
  ribbon(path: Hit[], width: number, lift: number, c: Col, o: { closed?: boolean; rib?: number } = {}) {
    const m = path.length;
    if (m < 2) return;
    const T = new THREE.Vector3(), S = new THREE.Vector3(), q = new THREE.Vector3();
    const L: number[] = [], R: number[] = [];
    let len = 0;
    for (let i = 0; i < m; i++) {
      const prev = path[o.closed ? (i - 1 + m) % m : Math.max(0, i - 1)].p, next = path[o.closed ? (i + 1) % m : Math.min(m - 1, i + 1)].p;
      T.subVectors(next, prev).normalize();
      S.crossVectors(T, path[i].n).normalize();
      if (i) len += path[i].p.distanceTo(path[i - 1].p);
      q.copy(path[i].p).addScaledVector(path[i].n, lift).addScaledVector(S, -width / 2);
      L.push(this.vert(q, path[i].n, len * 0.7, 0, path[i].vi, c, o.rib ?? 0));
      q.addScaledVector(S, width);
      R.push(this.vert(q, path[i].n, len * 0.7, width * 0.7, path[i].vi, c, o.rib ?? 0));
    }
    for (let i = 0; i < (o.closed ? m : m - 1); i++) { const k = (i + 1) % m; this.quad(L[i], L[k], R[k], R[i]); }
  }

  /** pezza in rilievo (tasche, patte): griglia di punti sulla superficie, con il bordo che scende sul capo */
  panel(grid: (Hit | null)[][], lift: number, c: Col, seam?: Col) {
    const rows = grid.length, cols = grid[0].length;
    if (grid.some((r) => r.some((h) => !h))) return;
    const g = grid as Hit[][];
    const id: number[][] = [], q = new THREE.Vector3();
    for (let i = 0; i < rows; i++) {
      id.push([]);
      for (let j = 0; j < cols; j++) {
        const h = g[i][j];
        id[i].push(this.vert(q.copy(h.p).addScaledVector(h.n, lift), h.n, j * 0.02, i * 0.02, h.vi, c));
      }
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) this.quad(id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j]);
    // bordo: giro completo, con il fianco che scende sotto la superficie
    const ring: Hit[] = [];
    for (let j = 0; j < cols; j++) ring.push(g[0][j]);
    for (let i = 1; i < rows; i++) ring.push(g[i][cols - 1]);
    for (let j = cols - 2; j >= 0; j--) ring.push(g[rows - 1][j]);
    for (let i = rows - 2; i > 0; i--) ring.push(g[i][0]);
    const mid = new THREE.Vector3();
    for (const h of ring) mid.add(h.p);
    mid.divideScalar(ring.length);
    const top: number[] = [], bot: number[] = [];
    for (const h of ring) {
      const out = h.p.clone().sub(mid).normalize();
      top.push(this.vert(q.copy(h.p).addScaledVector(h.n, lift), out, 0, 0, h.vi, seam ?? c));
      bot.push(this.vert(q.copy(h.p).addScaledVector(h.n, -0.003), out, 0, 0.01, h.vi, seam ?? c));
    }
    for (let i = 0; i < ring.length; i++) { const k = (i + 1) % ring.length; this.quad(bot[i], bot[k], top[k], top[i]); }
    if (seam) this.ribbon([...ring, ring[0]].map((h) => ({ ...h })), 0.0025, lift + 0.0006, seam);
  }

  /** bottone, rivetto: cilindretto appoggiato sulla superficie */
  disc(h: Hit, r: number, height: number, c: Col, sides = 10) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3();
    a.set(1, 0, 0).addScaledVector(h.n, -h.n.x);
    if (a.lengthSq() < 1e-4) a.set(0, 1, 0).addScaledVector(h.n, -h.n.y);
    a.normalize(); b.crossVectors(h.n, a);
    const lo: number[] = [], hi: number[] = [];
    for (let j = 0; j <= sides; j++) {
      const t = (j / sides) * Math.PI * 2;
      d.copy(a).multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t));
      lo.push(this.vert(q.copy(h.p).addScaledVector(d, r).addScaledVector(h.n, -0.001), d, 0, 0, h.vi, c));
      hi.push(this.vert(q.copy(h.p).addScaledVector(d, r).addScaledVector(h.n, height), d, 0, 0, h.vi, c));
    }
    for (let j = 0; j < sides; j++) this.quad(lo[j], lo[j + 1], hi[j + 1], hi[j]);
    const top: number[] = [];
    for (let j = 0; j <= sides; j++) { const t = (j / sides) * Math.PI * 2; d.copy(a).multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); top.push(this.vert(q.copy(h.p).addScaledVector(d, r * 0.85).addScaledVector(h.n, height + r * 0.15), h.n, 0, 0, h.vi, c)); }
    const cv = this.vert(q.copy(h.p).addScaledVector(h.n, height + r * 0.2), h.n, 0, 0, h.vi, c);
    for (let j = 0; j < sides; j++) { this.quad(hi[j], hi[j + 1], top[j + 1], top[j]); this.idx.push(cv, top[j], top[j + 1]); }
  }

  /** scatola orientata: centro e semiassi (fibbie, linguette) */
  box(c0: THREE.Vector3, ax: THREE.Vector3, ay: THREE.Vector3, az: THREE.Vector3, vi: number, c: Col) {
    const q = new THREE.Vector3();
    for (const [n, u, v] of [[ax, ay, az], [ay, az, ax], [az, ax, ay]] as const) for (const s of [1, -1]) {
      const nn = n.clone().normalize().multiplyScalar(s), ids: number[] = [];
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) ids.push(this.vert(q.copy(c0).addScaledVector(n, s).addScaledVector(u, i).addScaledVector(v, j), nn, 0, 0, vi, c));
      this.quad(ids[0], ids[1], ids[2], ids[3]);
    }
  }

  /** normali: triangoli girati verso il lato giusto (suggerito da ogni vertice) e mediati */
  normals() {
    const n = this.count, out = new Float32Array(n * 3);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), h = new THREE.Vector3();
    for (let t = 0; t < this.idx.length; t += 3) {
      const [i, j, k] = [this.idx[t], this.idx[t + 1], this.idx[t + 2]];
      a.fromArray(this.pos, i * 3); b.fromArray(this.pos, j * 3); c.fromArray(this.pos, k * 3);
      const fn = b.sub(a).cross(c.sub(a));
      h.fromArray(this.hint, i * 3).add(c.fromArray(this.hint, j * 3)).add(a.fromArray(this.hint, k * 3));
      if (fn.dot(h) < 0) { this.idx[t + 1] = k; this.idx[t + 2] = j; fn.negate(); }
      for (const v of [i, j, k]) { out[v * 3] += fn.x; out[v * 3 + 1] += fn.y; out[v * 3 + 2] += fn.z; }
    }
    for (let i = 0; i < n; i++) {
      a.fromArray(out, i * 3);
      if (a.lengthSq() < 1e-14) a.fromArray(this.hint, i * 3);
      a.normalize().toArray(out, i * 3);
    }
    return out;
  }
}

// ---------- orli: le linee dove il capo finisce (copertura = 0,5), concatenate in polilinee ----------
export function hemLines(cover: Float32Array, pos: Float32Array, nrm: Float32Array, weld: Int32Array, index: ArrayLike<number>): Hem[] {
  const adj = new Map<string, string[]>(), pts = new Map<string, { p: THREE.Vector3; n: THREE.Vector3; vi: number }>();
  const ek = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  for (let t = 0; t < index.length; t += 3) {
    const v = [weld[index[t]], weld[index[t + 1]], weld[index[t + 2]]], cross: string[] = [];
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3];
      if (a === b) continue;
      const ca = cover[a] - 0.5, cb = cover[b] - 0.5;
      if ((ca < 0) === (cb < 0)) continue;
      const k = ek(a, b);
      if (!pts.has(k)) {
        const f = ca / (ca - cb);
        const p = new THREE.Vector3().fromArray(pos, a * 3).lerp(new THREE.Vector3().fromArray(pos, b * 3), f);
        const n = new THREE.Vector3().fromArray(nrm, a * 3).lerp(new THREE.Vector3().fromArray(nrm, b * 3), f).normalize();
        pts.set(k, { p, n, vi: f < 0.5 ? a : b });
      }
      if (!cross.includes(k)) cross.push(k);
    }
    if (cross.length !== 2) continue;
    const [x, y] = cross;
    (adj.get(x) ?? adj.set(x, []).get(x)!).push(y);
    (adj.get(y) ?? adj.set(y, []).get(y)!).push(x);
  }
  const seen = new Set<string>(), lines: Hem[] = [];
  const walk = (start: string) => {
    const chain = [start];
    seen.add(start);
    let cur = start;
    for (;;) {
      const nx = (adj.get(cur) ?? []).find((k) => !seen.has(k));
      if (!nx) break;
      seen.add(nx); chain.push(nx); cur = nx;
    }
    const closed = chain.length > 3 && (adj.get(cur) ?? []).includes(start);
    const P = chain.map((k) => pts.get(k)!);
    // via lo zig-zag dei triangoli
    const p = P.map((x) => x.p.clone()), m = p.length;
    for (let it = 0; it < 4; it++) {
      const old = p.map((x) => x.clone());
      for (let i = 0; i < m; i++) {
        if (!closed && (i === 0 || i === m - 1)) continue;
        p[i].copy(old[i]).multiplyScalar(0.5).addScaledVector(old[(i - 1 + m) % m], 0.25).addScaledVector(old[(i + 1) % m], 0.25);
      }
    }
    let len = 0;
    for (let i = 1; i < m; i++) len += p[i].distanceTo(p[i - 1]);
    if (len < 0.04) return;
    lines.push({ pts: p, nrm: P.map((x) => x.n), vi: P.map((x) => x.vi), closed, y: p.reduce((s, x) => s + x.y, 0) / m });
  };
  for (const [k, v] of adj) if (v.length === 1 && !seen.has(k)) walk(k);
  for (const k of adj.keys()) if (!seen.has(k)) walk(k);
  return lines;
}

/** orlo spesso: un tubo lungo la linea dove il capo finisce, appena dentro, così la stoffa ha spessore */
export function hemTubes(d: Detail, hems: Hem[], r: number, c: Col, rib = 0) {
  for (const h of hems) {
    const path = h.pts.map((p, i) => ({ p: p.clone().addScaledVector(h.nrm[i], -r * 0.35), vi: h.vi[i] }));
    d.tube(path, r, c, { closed: h.closed, sides: 6, rib });
  }
}
