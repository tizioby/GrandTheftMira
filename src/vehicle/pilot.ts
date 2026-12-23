// Pilota comune di pattuglie e rivali: va verso un punto evitando muri, acqua e auto ferme, frena in tempo e,
// se resta incastrato, fa retromarcia. Il traffico usa solo `Reverse` (la sua corsia è già controllata in traffic.ts).
import * as THREE from 'three';
import type { ChunkManager } from '../world/chunks';
import type { Car, DriveInput } from './car';

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** quanti metri sono liberi da (x, z) in direzione (dx, dz) per un cerchio di raggio r */
export function clearRun(polys: number[][], world: ChunkManager, x: number, z: number, dx: number, dz: number, len: number, r: number, from = 0) {
  let free = len;
  for (const p of polys) {
    // distanza minima fra il segmento percorso e ogni lato: basta trovare il primo punto dove scende sotto r
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let i = 0; i < p.length; i += 2) { const px = p[i] - x, pz = p[i + 1] - z, f = px * dx + pz * dz, l = px * dz - pz * dx; if (f < a) a = f; if (f > b) b = f; if (l < c) c = l; if (l > d) d = l; }
    if (a > free + r || b < from || c > r || d < -r) continue;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      // lato in coordinate (avanti, di lato), tagliato alla striscia larga 2r
      let f0 = (p[j] - x) * dx + (p[j + 1] - z) * dz, l0 = (p[j] - x) * dz - (p[j + 1] - z) * dx, f1 = (p[i] - x) * dx + (p[i + 1] - z) * dz, l1 = (p[i] - x) * dz - (p[i + 1] - z) * dx;
      if (l0 > l1) { [f0, f1] = [f1, f0]; [l0, l1] = [l1, l0]; }
      if (l1 < -r || l0 > r) continue;
      if (l0 < -r) { f0 += ((f1 - f0) * (-r - l0)) / (l1 - l0); l0 = -r; }
      if (l1 > r) f1 = f0 + ((f1 - f0) * (r - l0)) / (l1 - l0 || 1);
      const lo = Math.min(f0, f1), hi = Math.max(f0, f1);
      if (hi < from) continue;
      free = Math.min(free, Math.max(from, lo - r * 0.6));
    }
  }
  for (let s = from + 1; s < free; s += 2.5) if (world.isWater(x + dx * s, z + dz * s)) { free = s; break; }
  return free;
}

/** retromarcia quando l'auto spinge e non si muove */
export class Reverse {
  private stuck = 0;
  private t = 0;
  private side = 1;
  /** manovre di fila senza ripartire davvero */
  fails = 0;
  get on() { return this.t > 0; }
  /** corregge i comandi; diff: angolo fra il muso e il punto da raggiungere */
  apply(dt: number, c: Car, input: DriveInput, want: number, diff: number) {
    const v = c.speed;
    if (this.t > 0) {
      this.t -= dt;
      input.throttle = -0.85; input.handbrake = false; input.steer = this.side;
      // dietro è chiuso: si riprova in avanti
      if (this.t < 0.9 && Math.abs(v) < 0.3) this.t = 0;
      return true;
    }
    if (Math.abs(v) < 0.9 && want > 2) {
      this.stuck += dt;
      if (this.stuck > 0.7) { this.stuck = 0; this.fails++; this.t = 1 + Math.min(1.6, this.fails * 0.35); this.side = Math.abs(diff) > 0.15 ? Math.sign(diff) : this.fails % 2 ? 0.8 : -0.8; if (this.fails % 3 === 0) this.side = -this.side; }
    } else { this.stuck = Math.max(0, this.stuck - dt); if (v > 6) this.fails = Math.max(0, this.fails - dt * 0.7); }
    return false;
  }
}

const FAN = [0, 0.16, -0.16, 0.34, -0.34, 0.58, -0.58, 0.9, -0.9, 1.3, -1.3];
const polys: number[][] = [];

export class Pilot {
  readonly back = new Reverse();
  private t = Math.random() * 0.1;
  private bend = 0;
  /** metri liberi nella direzione scelta */
  free = 99;

  /**
   * guida verso (tx, tz) a `want` m/s. world: ostacoli contro cui si urta davvero; cars: le altre auto; prey: chi si insegue (non è un ostacolo).
   * Restituisce la violenza degli urti di questo fotogramma.
   */
  go(dt: number, c: Car, world: ChunkManager, cars: Car[], tx: number, tz: number, want: number, prey: Car | null = null) {
    const v = c.speed, dist = Math.hypot(tx - c.pos.x, tz - c.pos.z), to = Math.atan2(tx - c.pos.x, tz - c.pos.z);
    // fianco a fianco con un'altra auto (non la preda): ognuno si allarga un po'
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    let apart = 0;
    for (const o of cars) if (o !== c && o !== prey) { const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z, f = dx * fx + dz * fz, l = dx * fz - dz * fx; if (Math.abs(f) < 6 && Math.abs(l) < 3) apart -= (l >= 0 ? 1 : -1) * (3 - Math.abs(l)) * 0.09; }
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.09;
      const reach = Math.max(7, Math.min(dist, 9 + Math.abs(v) * 0.95));
      world.obstaclesNear(c.pos.x + Math.sin(to) * reach * 0.5, c.pos.z + Math.cos(to) * reach * 0.5, reach * 0.5 + 6, polys);
      // delle altre auto contano quelle ferme o molto più lente
      for (const o of cars) if (o === c || o === prey || o.vel.x * Math.sin(c.heading) + o.vel.y * Math.cos(c.heading) > v - 2.5) { const i = polys.indexOf(o.rect); if (i >= 0) polys.splice(i, 1); }
      const r = c.model.W / 2 + 0.22;
      let best = -Infinity;
      for (const a of FAN) {
        // girarsi molto quando si corre non serve: l'auto non ce la fa
        const f = clearRun(polys, world, c.pos.x, c.pos.z, Math.sin(to + a), Math.cos(to + a), reach, r, 1.2), turn = Math.abs(wrap(to + a - c.heading));
        const q = (f / reach) * 2.2 - Math.abs(a) * 0.55 - turn * (0.12 + Math.abs(v) * 0.012) - Math.abs(a - this.bend) * 0.12;
        if (q > best) { best = q; this.bend = a; this.free = f; }
        if (!a && f > reach - 0.5) break;
      }
      if (this.free < reach - 0.5) this.free = Math.max(0, this.free - 2); else this.free = 99;
    } else this.free = Math.max(0, this.free - Math.max(0, v) * dt);
    if (this.free < 90) want = Math.min(want, Math.max(5, Math.sqrt(2 * 13 * this.free)));
    const diff = wrap(to + this.bend + THREE.MathUtils.clamp(apart, -0.25, 0.25) - c.heading), turn = Math.abs(diff);
    if (turn > 0.3) want = Math.min(want, Math.max(6.5, 42 - (turn - 0.3) * 50));
    const input = { throttle: THREE.MathUtils.clamp((want - v) * 0.6, -1, 1), steer: THREE.MathUtils.clamp(-diff * 2.5, -1, 1), handbrake: false };
    this.back.apply(dt, c, input, want, diff);
    const before = c.hits;
    c.update(dt, input, world);
    // chi finisce contro un'altra auto la sposta, invece di restarci incagliato
    if (c.hits - before > 1.5) for (const o of cars) if (o !== c && o !== prey && !o.owned) {
      const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d < 5.2) { const k = Math.min(6, (c.hits - before) * 0.5) * Math.min(1.3, c.model.mass / o.model.mass); o.shove((dx / d) * k, (dz / d) * k, (dx * fz - dz * fx > 0 ? 1 : -1) * Math.min(0.8, k * 0.15)); }
    }
    return c.hits - before;
  }
}

/** colpo di un'auto contro un'altra a contatto: la vittima viene spinta e un po' girata. Restituisce la forza (0: non si toccano) */
export function bump(c: Car, prey: Car, max: number, least = 0.8) {
  const dx = prey.pos.x - c.pos.x, dz = prey.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1, fx = Math.sin(prey.heading), fz = Math.cos(prey.heading);
  // sagome: di coda conta la lunghezza, di fianco la larghezza
  const along = Math.abs(dx * fx + dz * fz) / d, reach = along * (c.model.L + prey.model.L) / 2 + (1 - along) * (c.model.W + prey.model.W) / 2 + 0.45;
  const close = ((c.vel.x - prey.vel.x) * dx + (c.vel.y - prey.vel.y) * dz) / d;
  if (d > reach || close < least) return 0;
  const f = Math.min(max, 1.4 + close * 0.5) * Math.min(1.3, c.model.mass / prey.model.mass);
  // toccata su un angolo della coda: l'auto si gira dalla parte opposta
  const side = dx * fz - dz * fx;
  prey.shove((dx / d) * f, (dz / d) * f, (Math.abs(side) > 0.25 ? Math.sign(side) : Math.random() < 0.5 ? 1 : -1) * Math.min(0.9, f * 0.13));
  c.shove((-dx / d) * f * 0.35, (-dz / d) * f * 0.35, 0);
  return f;
}
