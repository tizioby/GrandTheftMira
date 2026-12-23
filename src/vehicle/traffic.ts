// Tutte le auto vere del gioco: quella guidata da Santiago, il traffico (guidato da NPC) e quelle lasciate in giro.
// Le auto parcheggiate sono decorazioni (props.ts) finché qualcuno non le ruba: allora diventano auto vere.
// Il traffico segue un grafo delle strade carrabili dei blocchi caricati (le strade strette sono escluse),
// tiene la destra, rallenta in curva e frena se ha qualcosa davanti.
import * as THREE from 'three';
import type { ChunkManager } from '../world/chunks';
import { TRAFFIC_ROADS, pickModel, type PropRenderer, type Props } from '../world/props';
import { Car, WheelPool } from './car';
import { MODELS, PARKED } from './models';
import { Beams } from '../world/night';
import type { LineData } from '../world/terrain';
import { Reverse, clearRun, wrap } from './pilot';
import { buildRoadGraph, nodeKey, type RoadNode } from '../world/roadgraph';

type Node = RoadNode;
interface Ai {
  /** nodi da percorrere: il primo è quello appena passato */
  path: Node[]; stuck: number; back: Reverse; /** secondi fermo dietro a qualcuno che non si muove */ wait: number;
  /** sorpasso di chi è fermo: chi, di quanto ci si sposta, secondi */ pass: { o: Car; side: number; t: number } | null;
  /** secondi in cui ignora gli ostacoli piccoli (era incastrata) */ free: number;
}
/** corsia di un tratto in un verso: quanto sta a destra del centro; ok: ci si passa senza toccare niente */
interface Lane { off: number; ok: boolean }
const near: number[][] = [];

const MAX_TRAFFIC = 14;
const SPAWN_MIN = 70, SPAWN_MAX = 170, DESPAWN = 230;

export class Vehicles {
  readonly root = new THREE.Group();
  readonly pool = new WheelPool();
  private beams = new Beams();
  readonly cars: Car[] = [];
  private ai = new Map<Car, Ai>();
  /** tratti di strada carrabile (nodi, larghezza, strada) e nodi del grafo: li usa anche la polizia */
  edges: [Node, Node, number, LineData][] = [];
  graph = new Map<string, Node>();
  maxTraffic = MAX_TRAFFIC;
  private graphVersion = -1;
  private lanes = new Map<Node, Map<Node, Lane>>();
  /** nodi in fondo a un vicolo cieco: il traffico non ci entra */
  private blind = new Set<Node>();
  /** telecamera: chi è bloccato sparisce solo quando non si vede */
  eye: THREE.Camera | null = null;
  /** chiamato quando Santiago prende un'auto del traffico: il guidatore scende */
  onDriverOut?: (car: Car) => void;

  /** la città senza ostacoli piccoli (restano edifici e auto), per chi si è incastrato */
  readonly soft: ChunkManager;
  /** la città senza l'auto che si sta sorpassando: di fianco si sfiorano, non si agganciano */
  private readonly slip: ChunkManager;
  private skip: number[] | null = null;
  constructor(private world: ChunkManager, private props: PropRenderer) {
    this.slip = Object.create(world, {
      obstaclesNear: { value: (x: number, z: number, r: number, out: number[][] = []) => {
        world.obstaclesNear(x, z, r, out);
        const i = out.indexOf(this.skip!);
        if (i >= 0) out.splice(i, 1);
        return out;
      } },
    });
    this.soft = Object.create(world, {
      obstaclesNear: { value: (x: number, z: number, r: number, out: number[][] = []) => {
        world.buildingsNear(x, z, r, out);
        for (const p of world.dynamic) if (Math.abs(p[0] - x) < r + 6 && Math.abs(p[1] - z) < r + 6) out.push(p);
        return out;
      } },
    });
    this.root.name = 'auto';
    this.root.add(this.pool.root, this.beams.mesh);
  }

  add(car: Car) { this.cars.push(car); this.root.add(car.root); return car; }
  remove(car: Car) {
    const i = this.cars.indexOf(car);
    if (i >= 0) this.cars.splice(i, 1);
    this.ai.delete(car);
    car.dispose();
  }
  isTraffic(car: Car) { return this.ai.has(car); }

  /** auto vera più vicina entro r metri dal bordo */
  nearestCar(x: number, z: number, r: number) {
    let best: Car | null = null, bd = r;
    for (const c of this.cars) {
      const d = Math.hypot(x - c.pos.x, z - c.pos.z) - c.model.W / 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best ? { car: best, d: bd } : null;
  }

  /** auto parcheggiata più vicina (ancora decorazione) */
  nearestParked(x: number, z: number, r: number) {
    let best: { props: Props; i: number; d: number } | null = null;
    for (const c of this.world.chunks) {
      const p = c.props;
      if (!p) continue;
      for (let i = 0; i < p.cars.length; i += 5) {
        const d = Math.hypot(x - p.cars[i], z - p.cars[i + 1]) - PARKED[p.cars[i + 4]].W / 2;
        if (d < (best?.d ?? r)) best = { props: p, i, d };
      }
    }
    return best;
  }

  /** l'auto parcheggiata diventa un'auto vera (si può guidare) */
  takeParked(props: Props, i: number) {
    const l = props.cars, mo = PARKED[l[i + 4]];
    const car = this.add(new Car(mo, mo.paints[l[i + 3] % mo.paints.length]));
    car.place(l[i], l[i + 1], l[i + 2]);
    const solid = props.carSolids[i / 5];
    const si = props.solids.indexOf(solid);
    if (si >= 0) props.solids.splice(si, 1);
    l.splice(i, 5); props.carSolids.splice(i / 5, 1);
    this.props.invalidate();
    return car;
  }

  /** Santiago sale su un'auto: se era del traffico, il guidatore scende */
  takeOver(car: Car) {
    if (this.ai.delete(car)) this.onDriverOut?.(car);
  }

  /** una pattuglia del traffico passa alla polizia */
  release(car: Car) { this.ai.delete(car); }
  /** un'auto che nessuno guida più entra nel traffico, sul tratto più vicino */
  adopt(car: Car) {
    let best: Ai | null = null, bd = 25;
    for (const [a, b] of this.edges) {
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((car.pos.x - a.x) * dx + (car.pos.z - a.z) * dz) / l2));
      const d = Math.hypot(car.pos.x - a.x - dx * t, car.pos.z - a.z - dz * t);
      if (d >= bd) continue;
      const fwd = dx * Math.sin(car.heading) + dz * Math.cos(car.heading) >= 0;
      bd = d; best = this.newAi(fwd ? a : b, fwd ? b : a);
    }
    if (best) this.ai.set(car, best);
  }

  // ---------- grafo delle strade ----------
  private buildGraph() {
    const g = buildRoadGraph(this.world.chunks, (r) => !r.nr && TRAFFIC_ROADS.has(r.t ?? ''));
    this.edges = g.edges.map(([a, b, r]) => [a, b, r.w, r]);
    this.graph = g.map;
    this.lanes.clear();
    // vicoli ciechi veri: si parte dalle punte (non quelle tagliate dal bordo dei blocchi caricati) e si torna indietro fino al primo incrocio
    this.blind.clear();
    const S = 18, loaded = (n: Node) => [[S, 0], [-S, 0], [0, S], [0, -S]].every(([x, z]) => this.world.chunkAt(n.x + x, n.z + z)?.based);
    const tips = [...g.map.values()].filter((n) => n.links.length === 1 && loaded(n));
    while (tips.length) { const n = tips.pop()!; if (this.blind.has(n)) continue; this.blind.add(n); for (const m of n.links) if (!this.blind.has(m) && m.links.filter((q) => !this.blind.has(q)).length <= 1) tips.push(m); }
    // le auto del traffico ritrovano i loro nodi nel grafo nuovo
    for (const [car, ai] of this.ai) {
      const p: Node[] = [];
      for (const n of ai.path) { const q = g.map.get(nodeKey(n.x, n.z)); if (!q || (p.length && !p[p.length - 1].links.includes(q))) break; p.push(q); }
      if (p.length > 1) ai.path = p; else if (!car.keep) { this.ai.delete(car); this.adopt(car); if (!this.ai.has(car)) this.remove(car); }
    }
  }

  private newAi(from: Node, to: Node): Ai { return { path: [from, to], stuck: 0, back: new Reverse(), wait: 0, pass: null, free: 0 }; }

  /** corsia da a verso b: a destra, spostata verso il centro finché non passa fra muri, pali e auto parcheggiate */
  private lane(a: Node, b: Node): Lane {
    let m = this.lanes.get(a);
    if (!m) this.lanes.set(a, (m = new Map()));
    let l = m.get(b);
    if (l) return l;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, w = a.roads[a.links.indexOf(b)]?.w ?? 6;
    const off = THREE.MathUtils.clamp(w / 4 - 0.55, 0.95, 2.2);
    this.world.obstaclesNear((a.x + b.x) / 2, (a.z + b.z) / 2, L / 2 + 3, near);
    for (const c of this.cars) { const i = near.indexOf(c.rect); if (i >= 0) near.splice(i, 1); }
    l = { off: 0, ok: false };
    for (const o of [off, off - 0.4, off - 0.8, off - 1.2, off - 1.7, off + 0.5]) if (clearRun(near, this.world, a.x - uz * o, a.z + ux * o, ux, uz, L, 1.12) >= L - 0.01) { l = { off: o, ok: true }; break; }
    m.set(b, l);
    return l;
  }

  /** prossimo nodo dopo b arrivando da a: mai vicoli ciechi o tratti chiusi, se c'è altro; null: la strada finisce */
  private next(a: Node, b: Node): Node | null {
    const all = b.links.filter((n) => n !== a);
    let opts = all.filter((n) => !this.blind.has(n) && this.lane(b, n).ok);
    // niente inversioni a gomito
    const h = Math.atan2(b.x - a.x, b.z - a.z), easy = opts.filter((n) => Math.abs(wrap(Math.atan2(n.x - b.x, n.z - b.z) - h)) < 2.2);
    if (easy.length) opts = easy;
    if (!opts.length) opts = all.filter((n) => !this.blind.has(n));
    if (!opts.length) opts = all;
    return opts.length ? opts[Math.floor(Math.random() * opts.length)] : null;
  }

  private spawn(px: number, pz: number, minD: number) {
    if (!this.edges.length) return;
    for (let tries = 0; tries < 12; tries++) {
      const [a, b] = this.edges[Math.floor(Math.random() * this.edges.length)];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      if (L < 8 || this.blind.has(a) || this.blind.has(b)) continue;
      const fwd = Math.random() < 0.5;
      const from = fwd ? a : b, to = fwd ? b : a;
      const ux = (to.x - from.x) / L, uz = (to.z - from.z) / L;
      let x = (from.x + to.x) / 2, z = (from.z + to.z) / 2;
      const d = Math.hypot(x - px, z - pz);
      if (d < minD || d > SPAWN_MAX || this.world.isWater(x, z)) continue;
      if (this.cars.some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 12)) continue;
      const ln = this.lane(from, to);
      if (!ln.ok) continue;
      x -= uz * ln.off; z += ux * ln.off;
      const mo = MODELS[pickModel(Math.random())];
      const car = this.add(new Car(mo, mo.paints[Math.floor(Math.random() * mo.paints.length)]));
      car.place(x, z, Math.atan2(ux, uz));
      const v = 8;
      car.vel.set(ux * v, uz * v);
      this.ai.set(car, this.newAi(from, to));
      return;
    }
  }

  // ---------- ogni frame ----------
  /**
   * driving: l'auto guidata da Santiago (null a piedi); people: posizioni di persone da non investire.
   * Le auto lontane si tolgono, ne arrivano di nuove fuori dalla vista vicina.
   */
  update(dt: number, px: number, pz: number, driving: Car | null, people: THREE.Vector3[]) {
    if (this.world.version !== this.graphVersion) { this.graphVersion = this.world.version; this.buildGraph(); }
    // ingombri delle auto per collisioni di tutti
    this.world.dynamic = this.cars.map((c) => c.rect);
    for (const c of [...this.cars]) {
      const d = Math.hypot(c.pos.x - px, c.pos.z - pz);
      if (c !== driving && !c.owned && !c.controlled && !c.keep && d > (this.ai.has(c) ? DESPAWN : 320)) { this.remove(c); continue; }
      // auto di Santiago lontane: ferme e non disegnate
      if (c.owned) { c.root.visible = c === driving || d < 320; if (!c.root.visible) continue; }
      const ai = this.ai.get(c);
      if (ai) this.drive(c, ai, dt, people, px, pz, d);
      else if (c !== driving && !c.controlled) c.update(dt, null, this.world);
    }
    let traffic = this.ai.size;
    for (let n = 0; n < 2 && traffic < this.maxTraffic; n++, traffic++) this.spawn(px, pz, traffic < MAX_TRAFFIC / 2 ? 25 : SPAWN_MIN);
    // luci accese su chi è in marcia: traffico, auto guidata, pattuglie
    const on = this.cars.filter((c) => c === driving || c.controlled || this.ai.has(c));
    for (const c of this.cars) c.lights(on.includes(c));
    this.beams.update(on, px, pz);
    this.pool.begin();
    for (const c of this.cars) { const d = Math.hypot(c.pos.x - px, c.pos.z - pz); if (d < 180) c.drawWheels(this.pool, d > 22); }
    this.pool.end();
  }

  /** nessuno la vede: lontana, o alle spalle della telecamera */
  private unseen(c: Car, dist: number) {
    if (dist > 60 || !this.eye) return dist > 40;
    const e = this.eye.matrixWorld.elements, p = this.eye.position;
    return dist > 12 && (c.pos.x - p.x) * -e[8] + (c.pos.z - p.z) * -e[10] < -4;
  }

  private drive(c: Car, ai: Ai, dt: number, people: THREE.Vector3[], px: number, pz: number, dist: number) {
    const P = ai.path, v = c.speed, look = 3.6 + Math.max(0, v) * 0.42;
    // si passa al tratto dopo quando il nodo è superato
    let t = 0;
    for (;;) {
      const [a, b] = P, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
      t = ((c.pos.x - a.x) * dx + (c.pos.z - a.z) * dz) / L;
      if (P.length < 3 || t < L - Math.min(1.5, L / 2)) break;
      P.shift();
    }
    // strada già decisa per almeno 35 m
    let run = -t;
    for (let i = 0; i + 1 < P.length; i++) run += Math.hypot(P[i + 1].x - P[i].x, P[i + 1].z - P[i].z);
    while (run < 35) {
      const a = P[P.length - 2], b = P[P.length - 1], n = this.next(a, b);
      if (!n) { if (run < 4) { if (this.unseen(c, dist)) { this.remove(c); return; } ai.path = [b, a]; } break; }
      P.push(n); run += Math.hypot(n.x - b.x, n.z - b.z);
    }
    // punto da seguire sulla corsia, e velocità giusta per le curve in arrivo
    const wide = P[0].roads[P[0].links.indexOf(P[1])]?.w ?? 6, shift = ai.pass ? ai.pass.side : 0;
    let want = wide >= 7 ? 13 : 10.5, s = t, tx = 0, tz = 0, found = false, head = NaN, gone = -t;
    const Q = ai.path;
    for (let i = 0; i + 1 < Q.length; i++) {
      const a = Q[i], b = Q[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, h = Math.atan2(ux, uz);
      if (i) { const turn = Math.abs(wrap(h - head)); if (turn > 0.25) { const vc = Math.max(3.8, 11.5 - turn * 5.2); want = Math.min(want, Math.sqrt(vc * vc + 2 * 5 * Math.max(0, gone - 3))); } }
      head = h;
      if (!found && (s + look <= L || i + 2 === Q.length)) { const k = Math.max(0, s + look), o = this.lane(a, b).off + shift; tx = a.x + ux * k - uz * o; tz = a.z + uz * k + ux * o; found = true; }
      s -= L; gone += L;
    }
    // qualcosa davanti: auto, Santiago, passanti
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    const ahead = (x: number, z: number, r: number) => {
      const dx = x - c.pos.x, dz = z - c.pos.z, f = dx * fx + dz * fz, l = Math.abs(dx * fz - dz * fx);
      return f > 0 && f < 16 && l < r ? f : Infinity;
    };
    let gap = ahead(px, pz, 1.8), who: Car | null = null;
    for (const o of this.cars) {
      if (o === c || o === ai.pass?.o) continue;
      const cos = o.vel.lengthSq() > 1 || this.ai.has(o) ? Math.cos(o.heading - c.heading) : 1;
      const f = ahead(o.pos.x, o.pos.z, cos < -0.6 ? 1.6 : 1.9);
      if (f === Infinity) continue;
      // si danno la precedenza a vicenda all'incrocio: passa quella nata prima
      if (cos < 0.7 && f > 3.2 && this.ai.has(o)) {
        const gx = Math.sin(o.heading), gz = Math.cos(o.heading), dx = c.pos.x - o.pos.x, dz = c.pos.z - o.pos.z;
        if (dx * gx + dz * gz > 0 && Math.abs(dx * gz - dz * gx) < 2.4 && c.id < o.id && cos > -0.6) continue;
      }
      if (f - o.model.L / 2 < gap) { gap = f - o.model.L / 2; who = o; }
    }
    for (const p of people) { const f = ahead(p.x, p.z, 1.5); if (f < gap) { gap = f; who = null; } }
    gap -= c.model.L / 2;
    if (gap < 12) want = Math.min(want, Math.max(0, (gap - 2.5) * 1.2));
    // dietro a qualcuno che non si muove: dopo un po' ci si passa accanto
    ai.wait = who && gap < 6 && Math.abs(v) < 1 && Math.abs(who.speed) < 0.8 ? ai.wait + dt : 0;
    const other = who && this.ai.get(who);
    if (who && ai.wait > (other ? (Math.cos(who.heading - c.heading) < 0 ? 1.5 + (c.id % 3) : 5) : 2)) {
      const l = (who.pos.x - c.pos.x) * -fz + (who.pos.z - c.pos.z) * fx, side = [l - 2.35, l + 2.35].sort((a, b) => Math.abs(a) - Math.abs(b)); // positivo = destra
      this.world.obstaclesNear(c.pos.x + fx * 5, c.pos.z + fz * 5, 9, near);
      for (const r of [c.rect, who.rect]) { const i = near.indexOf(r); if (i >= 0) near.splice(i, 1); }
      const ok = side.find((q) => { const a = Math.atan2(-fz * q + fx * 5, fx * q + fz * 5); return clearRun(near, this.world, c.pos.x, c.pos.z, Math.sin(a), Math.cos(a), 6.5, c.model.W / 2 + 0.05, 1) > 6; });
      ai.wait = 0;
      if (ok !== undefined) { ai.pass = { o: who, side: ok, t: 6 }; if (other && !other.pass && Math.cos(who.heading - c.heading) < -0.6) other.pass = { o: c, side: 0, t: 6 }; } else ai.stuck += 4;
    }
    if (ai.pass) {
      const o = ai.pass.o; ai.pass.t -= dt; want = Math.min(want, 5);
      if (ai.pass.t < 0 || !this.cars.includes(o) || (o.pos.x - c.pos.x) * fx + (o.pos.z - c.pos.z) * fz < -4) ai.pass = null;
    }
    const diff = wrap(Math.atan2(tx - c.pos.x, tz - c.pos.z) - c.heading);
    if (Math.abs(diff) > 0.6) want = Math.min(want, 4.5);
    const input = { throttle: THREE.MathUtils.clamp((want - v) * 0.5, -1, 1), steer: THREE.MathUtils.clamp(-diff * 2.4, -1, 1), handbrake: want < 0.3 && Math.abs(v) < 1 };
    // incastrata: retromarcia; se non basta, per un paio di secondi ignora gli ostacoli piccoli (spigoli di parapetti, pali, panchine)
    const fails = ai.back.fails;
    ai.back.apply(dt, c, input, want, diff);
    if (ai.back.fails > fails && ai.back.fails >= 2) ai.free = 3.5;
    ai.free = Math.max(0, ai.free - dt);
    this.skip = ai.pass?.o.rect ?? null;
    c.update(dt, input, ai.free > 0 ? this.soft : ai.pass && this.ai.has(ai.pass.o) ? this.slip : this.world);
    // bloccata a lungo (incastrata o in coda): sparisce quando nessuno la vede
    ai.stuck = Math.abs(v) < 0.5 || ai.back.fails > 2 ? ai.stuck + dt : Math.max(0, ai.stuck - dt * 3);
    if (ai.stuck > 9 && this.unseen(c, dist)) this.remove(c);
  }
}
