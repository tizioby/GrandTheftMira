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
import { buildRoadGraph, nodeKey, type RoadNode } from '../world/roadgraph';

type Node = RoadNode;
interface Ai { from: Node; to: Node; w: number; turn: number; stuck: number; /** secondi in cui ignora gli ostacoli piccoli (era incastrata) */ free?: number; wedge?: number }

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
  /** chiamato quando Santiago prende un'auto del traffico: il guidatore scende */
  onDriverOut?: (car: Car) => void;

  /** la città senza ostacoli piccoli (restano edifici e auto), per chi si è incastrato */
  readonly soft: ChunkManager;
  constructor(private world: ChunkManager, private props: PropRenderer) {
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
    for (const [a, b, w] of this.edges) {
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((car.pos.x - a.x) * dx + (car.pos.z - a.z) * dz) / l2));
      const d = Math.hypot(car.pos.x - a.x - dx * t, car.pos.z - a.z - dz * t);
      if (d >= bd) continue;
      const fwd = dx * Math.sin(car.heading) + dz * Math.cos(car.heading) >= 0;
      bd = d; best = { from: fwd ? a : b, to: fwd ? b : a, w, turn: 0, stuck: 0 };
    }
    if (best) this.ai.set(car, best);
  }

  // ---------- grafo delle strade ----------
  private buildGraph() {
    const g = buildRoadGraph(this.world.chunks, (r) => !r.nr && TRAFFIC_ROADS.has(r.t ?? ''));
    this.edges = g.edges.map(([a, b, r]) => [a, b, r.w, r]);
    this.graph = g.map;
    // le auto del traffico ritrovano i loro nodi nel grafo nuovo
    for (const [car, ai] of this.ai) {
      const a = g.map.get(nodeKey(ai.from.x, ai.from.z)), b = g.map.get(nodeKey(ai.to.x, ai.to.z));
      if (a && b) { ai.from = a; ai.to = b; } else this.remove(car);
    }
  }

  private lane(ai: Ai) {
    const dx = ai.to.x - ai.from.x, dz = ai.to.z - ai.from.z, l = Math.hypot(dx, dz) || 1;
    const off = THREE.MathUtils.clamp(ai.w / 4 - 0.55, 0.95, 2.2);
    // a destra della direzione di marcia
    return { x: ai.to.x - (dz / l) * off, z: ai.to.z + (dx / l) * off, dx: dx / l, dz: dz / l };
  }

  private next(ai: Ai) {
    const opts = ai.to.links.filter((n) => n !== ai.from);
    const nx = opts.length ? opts[Math.floor(Math.random() * opts.length)] : ai.from;
    const i = ai.to.links.indexOf(nx);
    const a = Math.atan2(ai.to.x - ai.from.x, ai.to.z - ai.from.z), b = Math.atan2(nx.x - ai.to.x, nx.z - ai.to.z);
    ai.turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
    ai.from = ai.to; ai.to = nx; ai.w = ai.to.roads[i]?.w ?? ai.w;
  }

  private spawn(px: number, pz: number, minD: number) {
    if (!this.edges.length) return;
    for (let tries = 0; tries < 12; tries++) {
      const [a, b, w] = this.edges[Math.floor(Math.random() * this.edges.length)];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      if (L < 8) continue;
      const fwd = Math.random() < 0.5;
      const from = fwd ? a : b, to = fwd ? b : a;
      const ai: Ai = { from, to, w, turn: 0, stuck: 0 };
      const ln = this.lane(ai);
      const x = (from.x + to.x) / 2 + (ln.x - to.x), z = (from.z + to.z) / 2 + (ln.z - to.z);
      const d = Math.hypot(x - px, z - pz);
      if (d < minD || d > SPAWN_MAX || this.world.isWater(x, z)) continue;
      if (this.cars.some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 12)) continue;
      const mo = MODELS[pickModel(Math.random())];
      const car = this.add(new Car(mo, mo.paints[Math.floor(Math.random() * mo.paints.length)]));
      car.place(x, z, Math.atan2(ln.dx, ln.dz));
      const v = 8;
      car.vel.set(ln.dx * v, ln.dz * v);
      this.ai.set(car, ai);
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

  private drive(c: Car, ai: Ai, dt: number, people: THREE.Vector3[], px: number, pz: number, dist: number) {
    let ln = this.lane(ai);
    if (Math.hypot(ln.x - c.pos.x, ln.z - c.pos.z) < 4.5) { this.next(ai); ln = this.lane(ai); }
    const toNode = Math.hypot(ai.to.x - c.pos.x, ai.to.z - c.pos.z);
    let want = ai.w >= 7 ? 13 : 10;
    // curva in arrivo
    const after = ai.to.links.length > 2 || ai.turn > 0.5;
    if (after && toNode < 16) want = Math.min(want, 7);
    // qualcosa davanti: auto, Santiago, passanti
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    const ahead = (x: number, z: number, r: number) => {
      const dx = x - c.pos.x, dz = z - c.pos.z, f = dx * fx + dz * fz, l = Math.abs(dx * fz - dz * fx);
      return f > 0 && f < 16 && l < r ? f : Infinity;
    };
    let gap = ahead(px, pz, 1.8);
    for (const o of this.cars) if (o !== c) gap = Math.min(gap, ahead(o.pos.x, o.pos.z, 1.9) - o.model.L / 2);
    for (const p of people) gap = Math.min(gap, ahead(p.x, p.z, 1.5));
    gap -= c.model.L / 2;
    if (gap < 12) want = Math.min(want, Math.max(0, (gap - 2.5) * 1.2));
    const v = c.speed;
    const ang = Math.atan2(ln.x - c.pos.x, ln.z - c.pos.z);
    const diff = Math.atan2(Math.sin(ang - c.heading), Math.cos(ang - c.heading));
    if (Math.abs(diff) > 1.2) want = Math.min(want, 4);
    const input = {
      throttle: THREE.MathUtils.clamp((want - v) * 0.5, -1, 1),
      steer: THREE.MathUtils.clamp(-diff * 2.2, -1, 1),
      handbrake: want < 0.3 && v < 1,
    };
    // lontano dalla vista non serve la fisica completa
    const hits = c.hits;
    c.update(dt, input, (ai.free ?? 0) > 0 ? this.soft : this.world);
    // incastrata contro lo spigolo di un parapetto, un palo, una panchina: per un paio di secondi ci passa
    ai.wedge = c.hits > hits && Math.abs(c.speed) < 2.5 ? (ai.wedge ?? 0) + dt : Math.max(0, (ai.wedge ?? 0) - dt);
    if (ai.wedge > 0.8) { ai.free = 2.5; ai.wedge = 0; } else if (ai.free) ai.free = Math.max(0, ai.free - dt);
    // bloccata a lungo (incastrata o in coda): sparisce quando nessuno la vede
    ai.stuck = v < 0.5 && want > 1 ? ai.stuck + dt : 0;
    if (ai.stuck > 10 && dist > 40) this.remove(c);
  }
}
