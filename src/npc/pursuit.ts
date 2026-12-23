// Come si insegue Santiago in auto: lo usano le pattuglie (police.ts) e gli inseguitori delle missioni (hunt.ts).
// Chi insegue fa parte di un gruppo (`Pack`) che sa le stesse cose: dov'è stato visto, la sua scia, quanto è calmo.
import * as THREE from 'three';
import type { ChunkManager } from '../world/chunks';
import type { RoadNode } from '../world/roadgraph';
import type { Car } from '../vehicle/car';
import type { Vehicles } from '../vehicle/traffic';
import { bump, clearRun, wrap, type Pilot } from '../vehicle/pilot';

type P2 = { x: number; z: number };
export interface Pursuer {
  car: Car; pilot: Pilot; path: P2[]; pathT: number; goal: P2 | null;
  /** di ronda fuori dal cerchio: non sa dov'è Santiago */ roam: boolean; /** fermo in un posto di blocco */ block: boolean;
  /** agenti a bordo (0: auto vuota) */ crew?: number; /** spinta in più dei modelli lenti */ base?: number;
  /** punto della scia di Santiago che sta seguendo (-1: nessuno) */ trail: number; /** secondi al prossimo colpo */ ram: number;
  sees: boolean; /** tra l'auto e Santiago non c'è niente in mezzo, nemmeno acqua */ direct: boolean;
}
export interface Pack {
  readonly s: { pos: { x: number; z: number }; speed: number; car: Car | null; off: boolean };
  readonly world: ChunkManager; readonly vehicles: Vehicles; readonly units: Pursuer[];
  /** gravità della caccia, da 1 a 5 */ readonly stars: number; readonly calm: number; /** secondi da quando nessuno lo vede */ readonly unseenT: number;
  /** ultimo posto dove l'hanno visto (x, z), e raggio in cui lo cercano */ readonly last: THREE.Vector2; readonly radius: number;
  readonly trail: P2[]; beat?(): P2 | null;
}
/** tamponamenti per numero di stelle: forza massima, secondi fra un colpo e l'altro, quanto arrivano più veloci di lui (m/s) */
const RAM = [0, 2, 2.4, 3, 3.6, 4.2], RAM_EVERY = [0, 9, 7.5, 6, 5, 4], RAM_V = [0, 2, 2.5, 3.5, 4.5, 5.5];
/** velocità delle pattuglie di ronda */
const ROAM_V = 8.5;
const near: number[][] = [];

/** allunga la scia finché sanno dov'è */
export function track(H: Pack) {
  const T = H.trail, end = T[T.length - 1], p = H.s.pos;
  if (H.unseenT >= 2.5 || (end && Math.hypot(end.x - p.x, end.z - p.z) <= 3.5)) return;
  T.push({ x: p.x, z: p.z });
  if (T.length > 90) { T.shift(); for (const u of H.units) u.trail = Math.max(-1, u.trail - 1); }
}
/** lo vede e può andargli incontro dritto */
export function straight(H: Pack, u: Pursuer, d: number) {
  if (!u.sees || d >= 70) return false;
  const c = u.car, p = H.s.pos;
  H.world.obstaclesNear((c.pos.x + p.x) / 2, (c.pos.z + p.z) / 2, d / 2 + 2, near);
  for (const o of H.vehicles.cars) { const i = near.indexOf(o.rect); if (i >= 0) near.splice(i, 1); }
  return clearRun(near, H.world, c.pos.x, c.pos.z, (p.x - c.pos.x) / (d || 1), (p.z - c.pos.z) / (d || 1), d, c.model.W / 2, 1.5) > d - 3;
}

/** guida verso Santiago (restituisce la forza del colpo dato in questo fotogramma): dritto quando lo vede (anche fuori strada), altrimenti sulla sua scia, altrimenti sulle strade */
export function pursue(H: Pack, u: Pursuer, dt: number, d: number, fleeing: boolean) {
  const s = H.s, c = u.car, v = c.speed, T = H.trail, me = Math.abs(s.speed);
  let tx: number, tz: number, want: number, prey: Car | null = null;
  const fresh = H.unseenT < 4 && !u.roam;
  u.ram -= dt;
  // rimasta indietro spinge di più, da vicino guida come tutti
  const calm = u.roam ? 0 : H.calm;
  c.boost = fleeing && fresh ? THREE.MathUtils.clamp(1 + (d - 20) / 160, 1, 1.2) - 0.25 * calm : 1;
  c.boost *= u.base ?? 1;
  // la scia: il punto più vicino, senza tornare indietro
  if (!u.roam && H.unseenT < 6 * (1 - calm) + 1 && (fleeing || !fresh) && T.length > 1) {
    let k = -1, bd = u.trail < 0 ? 14 : 22;
    for (let i = Math.max(0, u.trail); i < T.length; i++) { const q = Math.hypot(T[i].x - c.pos.x, T[i].z - c.pos.z); if (q <= bd) { bd = q; k = i; } }
    u.trail = !fresh && k > T.length - 4 ? -1 : k; // finita la scia senza vederlo: lo cercano
  } else u.trail = -1;
  const direct = u.sees && !u.roam && (u.direct || d < 12);
  if (direct) {
    u.path = []; u.pathT = 0; prey = s.car;
    const e = fleeing ? Math.min(0.9, d / Math.max(14, v + 6)) : 0, vx = s.car?.vel.x ?? 0, vz = s.car?.vel.y ?? 0;
    tx = s.pos.x + vx * e; tz = s.pos.z + vz * e;
    if (fleeing) {
      // la prima tampona da dietro; le altre lo affiancano e gli tagliano la strada
      const rank = H.units.filter((q) => q !== u && !q.roam && !q.block && q.sees && q.crew !== 0 && Math.hypot(q.car.pos.x - s.pos.x, q.car.pos.z - s.pos.z) < d).length;
      const fx = vx / me, fz = vz / me, along = (c.pos.x - s.pos.x) * fx + (c.pos.z - s.pos.z) * fz, side = (c.pos.x - s.pos.x) * -fz + (c.pos.z - s.pos.z) * fx;
      if (rank && d < 20) {
        const k = side >= 0 ? 1 : -1, off = along > 1 && u.ram < 0 ? 0 : 2.5; // superato: gli va addosso
        tx = s.pos.x + fx * (along + 9 + v * 0.25) - fz * off * k; tz = s.pos.z + fz * (along + 9 + v * 0.25) + fx * off * k;
      }
      // fra un colpo e l'altro resta a distanza; da calma segue e basta, sempre più indietro
      const keep = 11 + 22 * calm;
      want = me + (along > 5 ? -3 : u.ram < 0.4 && calm < 0.3 ? RAM_V[H.stars] + Math.max(0, d - 14) * 0.25 : THREE.MathUtils.clamp((d - keep) * 0.35, -4, 7 - 5 * calm));
    } else want = Math.max(4, (d - 7) * 1.3);
  } else if (u.trail >= 0) {
    u.path = []; u.pathT = 0;
    const look = 7 + v * 0.45;
    let k = u.trail, l = Math.hypot(T[k].x - c.pos.x, T[k].z - c.pos.z), ang = c.heading, run = 0;
    want = Math.min(42, me + 9 - 8 * calm);
    while (k + 1 < T.length && l < look) { l += Math.hypot(T[k + 1].x - T[k].x, T[k + 1].z - T[k].z); k++; }
    tx = T[k].x; tz = T[k].z;
    // frena in tempo per le curve che ha fatto lui
    ang = Math.atan2(tx - c.pos.x, tz - c.pos.z);
    for (let i = k; i + 3 < T.length && run < 55; i += 3) { const a = Math.atan2(T[i + 3].x - T[i].x, T[i + 3].z - T[i].z), turn = Math.abs(wrap(a - ang)); if (turn > 0.22) want = Math.min(want, Math.sqrt(Math.max(8, 27 - 14 * turn) ** 2 + 2 * 11 * Math.max(0, run + look - 6))); ang = a; run += Math.hypot(T[i + 3].x - T[i].x, T[i + 3].z - T[i].z); }
  } else {
    u.pathT -= dt;
    if (u.pathT <= 0 || !u.path.length) {
      // via radio sanno dove sta andando: gli vanno incontro
      if (fresh) { const e = fleeing ? Math.min(3, d / 30) : 0; u.goal = { x: H.last.x + (s.car?.vel.x ?? 0) * e, z: H.last.y + (s.car?.vel.y ?? 0) * e }; }
      else if (u.roam) { if (!u.goal || Math.hypot(u.goal.x - c.pos.x, u.goal.z - c.pos.z) < 20 || !u.path.length) u.goal = H.beat?.() ?? { x: c.pos.x, z: c.pos.z }; }
      else if (!u.goal || Math.hypot(u.goal.x - c.pos.x, u.goal.z - c.pos.z) < 18 || !u.path.length) {
        // perso di vista: gira per la zona
        const a = Math.random() * 6.28, r = Math.random() * H.radius * 0.8;
        u.goal = { x: H.last.x + Math.cos(a) * r, z: H.last.y + Math.sin(a) * r };
      }
      u.path = roadPath(H.vehicles, { x: c.pos.x + Math.sin(c.heading) * 5, z: c.pos.z + Math.cos(c.heading) * 5 }, u.goal!) ?? [];
      u.pathT = fresh ? 1.1 + Math.random() * 0.4 : 6;
    }
    const P = u.path;
    while (P.length > 1 && (Math.hypot(P[0].x - c.pos.x, P[0].z - c.pos.z) < 6 || (P[1].x - P[0].x) * (c.pos.x - P[0].x) + (P[1].z - P[0].z) * (c.pos.z - P[0].z) > 0)) P.shift();
    // strade finite ma sanno dov'è: tagliano dritto
    if (!P.length && fresh) { tx = H.last.x; tz = H.last.y; want = 14; }
    else if (!P.length) { c.update(dt, { throttle: 0, steer: 0, handbrake: true }, H.world); u.goal = null; u.pathT = Math.min(u.pathT, 0.5); return 0; }
    else {
      // punto da seguire un po' avanti, e velocità giusta per le curve in arrivo
      const look = 6 + Math.abs(v) * 0.38;
      want = u.roam ? ROAM_V : fresh ? 32 - 10 * calm : 14;
      tx = P[0].x; tz = P[0].z;
      let px = c.pos.x, pz = c.pos.z, run = 0, ang = c.heading, found = false;
      for (const q of P) {
        const l = Math.hypot(q.x - px, q.z - pz), a = Math.atan2(q.x - px, q.z - pz), turn = l > 1 ? Math.abs(wrap(a - ang)) : 0;
        if (turn > 0.2) want = Math.min(want, Math.sqrt(Math.max(6, 25 - 13.5 * turn) ** 2 + 2 * 11 * Math.max(0, run - 4)));
        if (!found && run + l >= look) { const k = (look - run) / l; tx = px + (q.x - px) * k + Math.cos(a) * -1.1; tz = pz + (q.z - pz) * k + Math.sin(a) * 1.1; found = true; }
        run += l; px = q.x; pz = q.z; if (l > 1) ang = a;
        if (run > 75) break;
      }
      if (!found) { tx = px; tz = pz; if (!fresh) want = Math.min(want, 9); }
    }
  }
  // dopo due manovre a vuoto passa sopra pali e panchine
  u.pilot.go(dt, c, u.pilot.back.fails >= 2 ? H.vehicles.soft : H.world, H.vehicles.cars, tx, tz, want, prey);
  // tamponamento
  let hit = 0;
  if (s.car && !s.off && fleeing && calm < 0.3 && u.ram <= 0 && (hit = bump(c, s.car, RAM[H.stars]))) u.ram = RAM_EVERY[H.stars] * (0.8 + Math.random() * 0.5);
  return hit;
}

/** percorso sul grafo del traffico (A*), coppie di punti senza la partenza; null se non c'è strada */
export function roadPath(vehicles: Vehicles, from: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number }[] | null {
  const nodes = vehicles.graph;
  let a: RoadNode | null = null, b: RoadNode | null = null, da = 120, db = 200;
  for (const n of nodes.values()) {
    const p = Math.hypot(n.x - from.x, n.z - from.z), q = Math.hypot(n.x - to.x, n.z - to.z);
    if (p < da) { da = p; a = n; }
    if (q < db) { db = q; b = n; }
  }
  if (!a || !b) return null;
  const goal = b, h = (n: RoadNode) => Math.hypot(n.x - goal.x, n.z - goal.z);
  const cost = new Map<RoadNode, number>([[a, 0]]), prev = new Map<RoadNode, RoadNode>(), done = new Set<RoadNode>();
  const heap: [number, RoadNode][] = [[h(a), a]];
  const push = (e: [number, RoadNode]) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const top = heap[0], l = heap.pop()!;
    if (heap.length) { heap[0] = l; for (let i = 0; ;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k][0] < heap[m][0]) m = k; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
    return top[1];
  };
  while (heap.length) {
    const n = pop();
    if (n === goal) break;
    if (done.has(n)) continue;
    done.add(n);
    const g = cost.get(n)!;
    for (const m of n.links) {
      const c = g + Math.hypot(m.x - n.x, m.z - n.z);
      if (c < (cost.get(m) ?? Infinity)) { cost.set(m, c); prev.set(m, n); push([c + h(m), m]); }
    }
  }
  if (a !== goal && !prev.has(goal)) return null;
  const out: { x: number; z: number }[] = [];
  for (let n: RoadNode | undefined = goal; n; n = prev.get(n)) out.push({ x: n.x, z: n.z });
  return out.reverse();
}
