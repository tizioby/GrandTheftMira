// Piloti delle missioni: rivali di una gara (seguono una linea) e inseguitori (seguono la scia di Santiago).
// Guidano auto vere, con la stessa fisica del giocatore (Car.update), ignorando solo gli ostacoli piccoli.
import * as THREE from 'three';
import type { Car } from './car';
import type { Vehicles } from './traffic';
import { Pilot, bump } from './pilot';

export type P2 = { x: number; z: number };
const turn = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** smussa gli angoli di una linea (Chaikin) */
export function smooth(p: P2[], rounds = 2): P2[] {
  for (let r = 0; r < rounds; r++) {
    const o: P2[] = [p[0]];
    for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1]; o.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 }); }
    o.push(p[p.length - 1]); p = o;
  }
  return p.filter((q, i) => !i || Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) > 0.05);
}

/** linea con le distanze già sommate */
export class Line {
  readonly length: number;
  private at = [0];
  constructor(readonly p: P2[]) {
    for (let i = 1; i < p.length; i++) this.at.push(this.at[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z));
    this.length = this.at[this.at.length - 1];
  }
  /** punto a s metri dall'inizio, spostato a destra di `side`; oltre la fine prosegue dritto */
  point(s: number, side = 0) {
    let lo = 0, hi = this.at.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.at[m] <= s) lo = m; else hi = m - 1; }
    const a = this.p[lo], b = this.p[lo + 1], l = this.at[lo + 1] - this.at[lo] || 1, k = (s - this.at[lo]) / l, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
    return { x: a.x + dx * l * k - dz * side, z: a.z + dz * l * k + dx * side, h: Math.atan2(dx, dz) };
  }
  /** metri percorsi da chi sta in (x, z), cercando attorno a s, e distanza dalla linea */
  project(x: number, z: number, s = 0, back = 30, fwd = 80) {
    let best = s, bd = Infinity;
    for (let i = 0; i + 1 < this.p.length; i++) {
      if (this.at[i + 1] < s - back || this.at[i] > s + fwd) continue;
      const a = this.p[i], b = this.p[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
      if (d < bd) { bd = d; best = this.at[i] + (this.at[i + 1] - this.at[i]) * t; }
    }
    return { s: best, d: bd };
  }
}

/** gas, freno e sterzo per andare verso (x, z) a `want` m/s */
function steerTo(c: Car, x: number, z: number, want: number) {
  const diff = turn(Math.atan2(x - c.pos.x, z - c.pos.z), c.heading), v = c.speed;
  return { throttle: THREE.MathUtils.clamp((want - v) * 0.5, -1, 1), steer: THREE.MathUtils.clamp(-diff * 2.4, -1, 1), handbrake: false };
}
/** scarto di lato per non tamponare chi va piano davanti */
function dodge(c: Car, cars: Car[]) {
  const fx = Math.sin(c.heading), fz = Math.cos(c.heading), v = c.speed;
  for (const o of cars) {
    if (o === c) continue;
    const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z, f = dx * fx + dz * fz, r = -dx * fz + dz * fx;
    if (f > 1 && f < 8 + v * 1.1 && Math.abs(r) < 2.3 && o.vel.x * fx + o.vel.y * fz < v - 1.5) return r >= 0 ? -2.9 + r : 2.9 + r;
  }
  return 0;
}

/** rivale: segue la linea il più in fretta possibile, frenando prima delle curve; con `foe` lotta: sorpassa, affianca e tampona */
export class Racer {
  s = 0;
  done = false;
  private stuck = 0;
  private side: number;
  private pilot = new Pilot();
  /** secondi al prossimo colpo */
  private cool = 3 + Math.random() * 3;
  constructor(readonly car: Car, private line: Line, side: number) { this.side = side; this.s = line.project(car.pos.x, car.pos.z, 0, 60, 120).s; }
  /** velocità giusta qui, guardando le curve che arrivano */
  static limit(line: Line, s: number, grip: number, max: number) {
    let v = max;
    for (let d = 2; d < 90; d += 6) {
      const a = Math.abs(turn(line.point(s + d + 7).h, line.point(s + d - 7).h));
      if (a > 0.03) v = Math.min(v, Math.sqrt(9.5 * grip * (14 / a) + 2 * 8 * Math.max(0, d - 4)));
    }
    return v;
  }
  /** foe: l'auto del giocatore e a che metro della linea sta. Restituisce la forza del colpo che gli ha dato (0: nessuno) */
  step(dt: number, vehicles: Vehicles, max: number, far: boolean, foe: { car: Car; s: number } | null = null) {
    const c = this.car, v = c.speed;
    this.s = Math.max(this.s, this.line.project(c.pos.x, c.pos.z, this.s).s);
    if (this.s > this.line.length - 3) this.done = true;
    this.cool -= dt;
    let side = THREE.MathUtils.clamp(this.side + dodge(c, vehicles.cars), -3.6, 3.6), want = this.done ? 0 : Racer.limit(this.line, this.s, c.model.grip * c.boost, max), prey: Car | null = null;
    if (foe && !this.done) {
      const gap = foe.s - this.s, q = this.line.point(foe.s), fs = -(foe.car.pos.x - q.x) * Math.cos(q.h) + (foe.car.pos.z - q.z) * Math.sin(q.h);
      const mad = this.cool < 0 && foe.car.speed > 7;
      if (mad && gap > -3 && gap < 13) { side = fs; prey = foe.car; want = Math.min(want + 3, foe.car.speed + 7); } // addosso
      else if (gap > 0 && gap < 22) side = THREE.MathUtils.clamp(fs > 0.3 ? fs - 2.9 : fs + 2.9, -3.8, 3.8); // sorpassa dal lato più largo
      if (this.cool < -5) this.cool = 3;
    }
    const q = this.line.point(this.s + 6 + v * 0.42, side);
    // i pali e le panchine non lo fermano: su una gara intera ne toccherebbe sempre uno
    this.pilot.go(dt, c, vehicles.soft, vehicles.cars, q.x, q.z, want, prey);
    let hit = 0;
    if (foe && this.cool <= 0 && !this.done) { hit = bump(c, foe.car, 3.6, 0.5); if (hit) this.cool = 7 + Math.random() * 5; }
    this.stuck = !this.done && Math.abs(c.speed) < 1.5 && want > 5 ? this.stuck + dt : 0;
    // incastrato: rimesso sulla linea, prima se nessuno lo vede
    if (this.stuck > (far ? 1.2 : 3.5) || (far && this.pilot.back.fails >= 2)) { this.stuck = 0; this.pilot.back.fails = 0; const p = this.line.point(this.s + 4, this.side); c.place(p.x, p.z, p.h); c.vel.set(Math.sin(p.h) * 8, Math.cos(p.h) * 8); }
    return hit;
  }
}

/** inseguitore: corre lungo la scia lasciata da Santiago, e da vicino gli va addosso */
export class Chaser {
  private i = 0;
  private stuck = 0;
  /** secondi da quando è lontano */
  lostT = 0;
  /** secondi prima del prossimo colpo */
  cool = 1;
  constructor(readonly car: Car, private trail: P2[]) { this.i = trail.length > 1 ? this.near(0) : 0; }
  private near(from: number) { let b = from, bd = Infinity; for (let k = from; k < this.trail.length; k++) { const d = Math.hypot(this.trail[k].x - this.car.pos.x, this.trail[k].z - this.car.pos.z); if (d < bd) { bd = d; b = k; } } return b; }
  /** restituisce la forza del colpo dato a `prey` in questo fotogramma (0: nessuno) */
  step(dt: number, vehicles: Vehicles, prey: Car, max: number, ram: number) {
    const c = this.car, d = Math.hypot(prey.pos.x - c.pos.x, prey.pos.z - c.pos.z), v = c.speed;
    this.cool -= dt;
    this.i = Math.max(this.i, this.near(this.i));
    let to: P2 = prey.pos;
    if (d > 16) { const look = 7 + v * 0.5; let k = this.i; while (k + 1 < this.trail.length && Math.hypot(this.trail[k].x - c.pos.x, this.trail[k].z - c.pos.z) < look) k++; to = this.trail[k] ?? to; }
    const bend = Math.abs(turn(Math.atan2(to.x - c.pos.x, to.z - c.pos.z), c.heading));
    let want = bend > 0.9 ? 6 : bend > 0.45 ? 11 : max;
    if (d < 14) want = Math.min(want, Math.max(0, Math.abs(prey.speed) + (ram ? ram : 0.5)));
    if (d < 7 && !ram) want = Math.min(want, Math.max(0, Math.abs(prey.speed) - 1));
    c.update(dt, steerTo(c, to.x, to.z, want), vehicles.soft);
    this.stuck = Math.abs(c.speed) < 1.2 && want > 4 ? this.stuck + dt : 0;
    if (this.stuck > 3 && this.trail[this.i]) { this.stuck = 0; const a = this.trail[Math.max(0, this.i - 1)], b = this.trail[Math.min(this.trail.length - 1, this.i + 1)]; if (d > 25) c.place(b.x, b.z, Math.atan2(b.x - a.x, b.z - a.z)); }
    this.lostT = d > 85 ? this.lostT + dt : 0;
    if (!ram || this.cool > 0) return 0;
    // sagome a contatto: spinta nella direzione di chi arriva più forte
    const reach = (c.model.L + prey.model.L) / 2 + 0.35, fx = (prey.pos.x - c.pos.x) / (d || 1), fz = (prey.pos.z - c.pos.z) / (d || 1), close = (c.vel.x - prey.vel.x) * fx + (c.vel.y - prey.vel.y) * fz;
    if (d > reach || close < 0.8) return 0;
    this.cool = 1.6;
    const f = Math.min(5, 2 + close * 0.5);
    prey.shove(fx * f, fz * f, (Math.random() < 0.5 ? 1 : -1) * 0.5);
    return f;
  }
}
