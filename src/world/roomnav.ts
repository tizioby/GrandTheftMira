// Strade dentro le stanze grandi (caserma, supermercato, villa, capannone, galleria): una griglia di caselle raggiungibili
// dalla porta, anche al piano di sopra passando dalle scale. Chi insegue o gira chiede il prossimo punto verso la meta.
import { resolveCircle, segmentHitsPoly, type Collider } from './collide';

/** pavimento rialzato (ax 0) o rampa che sale lungo x (1) o z (2) da y0 (lato basso della coordinata) a y1 */
export interface Deck { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number; ax: 0 | 1 | 2 }

const CELL = 0.4, R = 0.31;
/** oltre questa quota una casella appartiene al piano di sopra */
const UPPER = 1.7;

export class RoomNav {
  private nx: number; private nz: number; private n: number;
  /** quota di ogni casella raggiungibile (NaN = chiusa), piano terra poi piano di sopra */
  private h: Float32Array;
  /** distanze dalle mete chieste da poco */
  private fields = new Map<number, Int32Array>();
  private near: number[][] = [];

  constructor(private room: Collider, private w: number, private d: number, private door: { x: number; z: number }) {
    this.nx = Math.ceil(w / CELL); this.nz = Math.ceil(d / CELL); this.n = this.nx * this.nz;
    this.h = new Float32Array(this.n * 2);
    this.flood();
  }
  /** un ostacolo è cambiato (porta della cella): si ricalcola tutto, la stanza è piccola */
  refresh(_: number[]) { this.flood(); }

  private cx(i: number) { return (i % this.nx + 0.5) * CELL - this.w / 2; }
  private cz(i: number) { return (Math.floor((i % this.n) / this.nx) + 0.5) * CELL - this.d / 2; }
  private free(x: number, z: number, y: number) { return !resolveCircle(x, z, R, this.room.obstaclesNear(x, z, 0.6, this.near, y)).hit; }
  private flood() {
    this.fields.clear(); this.h.fill(NaN);
    const s = this.cell(this.door.x, this.door.z, 0);
    if (s < 0) return;
    this.h[s] = 0;
    const q = [s];
    for (let k = 0; k < q.length; k++) {
      const a = q[k], y = this.h[a];
      for (const b2 of this.sides(a % this.n)) {
        const x = this.cx(b2), z = this.cz(b2), g = this.room.groundAt?.(x, z, y) ?? 0, b = b2 + (g > UPPER ? this.n : 0);
        if (Math.abs(g - y) > 0.5 || !Number.isNaN(this.h[b]) || !this.free(x, z, g)) continue;
        this.h[b] = g; q.push(b);
      }
    }
  }
  private sides(i: number) {
    const x = i % this.nx, z = Math.floor(i / this.nx), o: number[] = [];
    if (x > 0) o.push(i - 1); if (x < this.nx - 1) o.push(i + 1);
    if (z > 0) o.push(i - this.nx); if (z < this.nz - 1) o.push(i + this.nx);
    return o;
  }
  private cell(x: number, z: number, y: number) {
    const i = Math.floor((x + this.w / 2) / CELL), j = Math.floor((z + this.d / 2) / CELL);
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i + (y > UPPER ? this.n : 0);
  }
  /** casella aperta più vicina a quel punto (chi sta contro un muro è in una casella chiusa) */
  /** un punto raggiungibile a caso, di solito al piano di quella quota: dove cercare chi si nasconde */
  somewhere(y: number) {
    const up = Math.random() < 0.7 ? y > UPPER : Math.random() < 0.5;
    for (let k = 0; k < 60; k++) { const i = Math.floor(Math.random() * this.n) + (up && k < 40 ? this.n : 0); if (!Number.isNaN(this.h[i])) return { x: this.cx(i), z: this.cz(i), y: this.h[i] }; }
    return null;
  }
  private open(x: number, z: number, y: number) {
    let best = -1, bd = Infinity;
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
      const i = this.cell(x + a * CELL, z + b * CELL, y);
      if (i < 0 || Number.isNaN(this.h[i]) || Math.abs(this.h[i] - y) > 0.9) continue;
      const d = Math.hypot(this.cx(i) - x, this.cz(i) - z);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  reaches(x: number, z: number, y = 0) { const i = this.cell(x, z, y); return i >= 0 && !Number.isNaN(this.h[i]); }
  private linked(a: number, b: number) { return Math.abs(this.h[a] - this.h[b]) <= 0.5; }
  private field(t: number) {
    const had = this.fields.get(t);
    if (had) return had;
    const f = new Int32Array(this.n * 2).fill(-1), q = [t];
    f[t] = 0;
    for (let k = 0; k < q.length; k++) {
      const a = q[k];
      for (const s of this.sides(a % this.n)) for (const b of [s, s + this.n]) if (f[b] < 0 && !Number.isNaN(this.h[b]) && this.linked(a, b)) { f[b] = f[a] + 1; q.push(b); }
    }
    if (this.fields.size > 5) this.fields.delete(this.fields.keys().next().value!);
    this.fields.set(t, f);
    return f;
  }
  /** linea libera per le spalle, sullo stesso piano */
  private clear(ax: number, az: number, bx: number, bz: number, y: number) {
    const d = Math.hypot(bx - ax, bz - az) || 1, ox = (-(bz - az) / d) * R, oz = ((bx - ax) / d) * R;
    for (const p of this.room.obstaclesNear((ax + bx) / 2, (az + bz) / 2, d / 2 + 0.5, [], y)) for (const s of [-1, 1]) if (segmentHitsPoly(ax + ox * s, az + oz * s, bx + ox * s, bz + oz * s, p) < 1) return false;
    return true;
  }
  /** prossimo punto verso (x, z) a quota y; null = si va dritti */
  next(from: { x: number; y: number; z: number }, x: number, z: number, y: number) {
    if (Math.abs(from.y - y) < 0.3 && this.clear(from.x, from.z, x, z, from.y)) return null;
    const a = this.open(from.x, from.z, from.y), b = this.open(x, z, y);
    if (a < 0 || b < 0) return null;
    const f = this.field(b);
    if (f[a] < 0) return null;
    // si segue la discesa, e si punta alla casella più lontana che si raggiunge dritti
    let c = a, best = a;
    for (let k = 0; k < 14 && f[c] > 0; k++) {
      let to = c;
      for (const s of this.sides(c % this.n)) for (const e of [s, s + this.n]) if (f[e] >= 0 && f[e] < f[to] && this.linked(c, e)) to = e;
      if (to === c) break;
      c = to;
      if (k < 1 || this.clear(from.x, from.z, this.cx(c), this.cz(c), from.y) && Math.abs(this.h[c] - from.y) < 1) best = c; else break;
    }
    return { x: this.cx(best), z: this.cz(best) };
  }
}
