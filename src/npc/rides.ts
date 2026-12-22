// Auto con autista chiamate dal telefono: Nicolò che riporta un'auto di Santiago, e il taxi.
// Seguono un percorso senza urti (Car.glide), così arrivano sempre: frenano per auto e persone davanti, e se restano bloccate passano oltre.
import * as THREE from 'three';
import { Car } from '../vehicle/car';
import { carBody, modelById, type CarModel } from '../vehicle/models';
import type { Vehicles } from '../vehicle/traffic';
import { buildRoadGraph, type RoadNode } from '../world/roadgraph';
import { LANES, TRAFFIC_ROADS } from '../world/props';
import type { ChunkManager } from '../world/chunks';
import { findDrive } from '../world/route';

const TAXI: CarModel = modelById('prefetto')!, WHITE = 0xf1f1ec;
const CRUISE = { arrive: 11, ride: 17 }, WAIT = 90;
type P2 = { x: number; z: number };

/** scarta a destra una linea di punti [x, z, larghezza della strada] */
export function rightLane(p: number[][]): P2[] {
  const n = p.length, dir = (i: number) => { const a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  return p.map(([x, z, w], i) => {
    const a = dir(Math.max(0, i - 1)), b = dir(Math.min(n - 2, i)), dx = a[0] + b[0], dz = a[1] + b[1], l = Math.hypot(dx, dz);
    const off = THREE.MathUtils.clamp(w / 4 - 0.55, 0.95, 2.2);
    return l < 0.3 ? { x, z } : { x: x - (dz / l) * off, z: z + (dx / l) * off };
  });
}

/** guida un'auto lungo una linea */
class Driver {
  s = 0; readonly length: number;
  private at: number[] = [0];
  private v = 0; private stuck = 0; private ghost = 0;
  constructor(private car: Car, private p: P2[]) {
    for (let i = 1; i < p.length; i++) this.at.push(this.at[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z));
    this.length = this.at[this.at.length - 1];
  }
  /** da quanti secondi è ferma */
  get still() { return this.stuck; }
  point(s: number) {
    const t = THREE.MathUtils.clamp(s, 0, this.length); let i = 1;
    while (i < this.at.length - 1 && this.at[i] < t) i++;
    const k = (t - this.at[i - 1]) / (this.at[i] - this.at[i - 1] || 1), a = this.p[i - 1], b = this.p[i];
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, h: Math.atan2(b.x - a.x, b.z - a.z) };
  }
  /** mette l'auto sulla linea */
  jump(s: number) { this.s = Math.max(0, s); const q = this.point(this.s); this.v = 0; this.car.place(q.x, q.z, q.h); }
  /** vero quando è arrivata e ferma */
  step(dt: number, cruise: number, cars: Car[], people: { x: number; z: number }[]) {
    const c = this.car, left = this.length - this.s;
    if (left < 1 || (left < 7 && this.v < 0.3 && this.stuck > 1)) { c.glide(c.pos.x, c.pos.z, c.heading, 0, dt); return true; }
    const look = this.point(this.s + 4 + this.v * 0.35), far = this.point(this.s + 6 + this.v * 1.3);
    const turn = (h: number) => Math.atan2(Math.sin(h - c.heading), Math.cos(h - c.heading));
    const diff = turn(Math.atan2(look.x - c.pos.x, look.z - c.pos.z)), bend = Math.abs(turn(far.h));
    let want = Math.min(cruise, Math.sqrt(5 * Math.max(0, left - 0.6)) + 0.4);
    if (bend > 0.35) want = Math.min(want, bend > 1 ? 5 : 8.5);
    if (Math.abs(diff) > 0.9) want = Math.min(want, 3);
    // qualcosa davanti
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    const ahead = (x: number, z: number, r: number) => { const dx = x - c.pos.x, dz = z - c.pos.z, f = dx * fx + dz * fz; return f > 0 && Math.abs(dx * fz - dz * fx) < r ? f : Infinity; };
    let gap = Infinity, who = Infinity;
    if (this.ghost > 0) this.ghost -= dt; else for (const o of cars) if (o !== c) gap = Math.min(gap, ahead(o.pos.x, o.pos.z, 1.7) - o.model.L / 2);
    for (const q of people) who = Math.min(who, ahead(q.x, q.z, 1.4));
    gap = Math.min(gap, who) - c.model.L / 2;
    if (gap < 24) want = Math.min(want, Math.max(0, (gap - 2.5) * 0.9));
    this.v += THREE.MathUtils.clamp(want - this.v, -9 * dt, 3.5 * dt); this.v = Math.max(0, this.v);
    this.stuck = this.v < 0.3 ? this.stuck + dt : 0;
    if (this.stuck > (who === Infinity ? 3 : 8)) { this.ghost = 4; this.stuck = 0; }
    const rate = Math.min(1.3, this.v / 2.4), h = c.heading + THREE.MathUtils.clamp(diff * 3.2, -rate, rate) * dt;
    c.glide(c.pos.x + Math.sin(h) * this.v * dt, c.pos.z + Math.cos(h) * this.v * dt, h, this.v, dt);
    // quanta strada ha fatto: il punto della linea più vicino, solo in avanti
    const d = (s: number) => { const q = this.point(s); return Math.hypot(q.x - c.pos.x, q.z - c.pos.z); };
    let s = this.s, best = d(s);
    for (let i = 1; i <= 12; i++) { const e = d(this.s + i * 0.4); if (e < best) { best = e; s = this.s + i * 0.4; } }
    this.s = best > 9 ? Math.max(s, this.s + this.v * dt) : s;
    return false;
  }
}

/** strada fino al punto più vicino a `to`, partendo da 80-170 m di distanza (blocchi caricati) */
type Edges = readonly (readonly [RoadNode, RoadNode, number, ...unknown[]])[];
function approach(edges: Edges, to: P2, max: number): number[][] | null {
  let e: { a: RoadNode; b: RoadNode; w: number; x: number; z: number } | null = null, bd = max;
  for (const [a, b, w] of edges) {
    const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((to.x - a.x) * dx + (to.z - a.z) * dz) / (dx * dx + dz * dz || 1))), x = a.x + dx * t, z = a.z + dz * t, d = Math.hypot(x - to.x, z - to.z);
    if (d < bd) { bd = d; e = { a, b, w, x, z }; }
  }
  if (!e) return null;
  const cost = new Map<RoadNode, number>([[e.a, Math.hypot(e.a.x - e.x, e.a.z - e.z)], [e.b, Math.hypot(e.b.x - e.x, e.b.z - e.z)]]), next = new Map<RoadNode, RoadNode>(), done = new Set<RoadNode>();
  let start: RoadNode | null = null, reach = 0;
  while (done.size < 4000) {
    let n: RoadNode | null = null, c = Infinity;
    for (const [m, k] of cost) if (!done.has(m) && k < c) { c = k; n = m; }
    if (!n || c > 420) break;
    done.add(n);
    const d = Math.hypot(n.x - to.x, n.z - to.z);
    if (d <= 170 && d > reach) { reach = d; start = n; }
    if (reach > 110) break;
    for (const m of n.links) { const k = c + Math.hypot(m.x - n.x, m.z - n.z); if (k < (cost.get(m) ?? Infinity)) { cost.set(m, k); next.set(m, n); } }
  }
  if (!start || reach < 30) return null;
  const out: number[][] = [];
  for (let n: RoadNode | undefined = start; n; n = next.get(n)) { const m = next.get(n); out.push([n.x, n.z, (m ? n.roads[n.links.indexOf(m)]?.w : 0) || e.w]); }
  if (Math.hypot(out[out.length - 1][0] - e.x, out[out.length - 1][1] - e.z) > 1) out.push([e.x, e.z, e.w]);
  return out.length > 1 ? out : null;
}

let signMat: THREE.MeshBasicMaterial | null = null;
const signGeo = new THREE.BoxGeometry(0.62, 0.17, 0.2);
// la scritta solo davanti e dietro: le altre facce prendono il giallo del bordo
{ const uv = signGeo.attributes.uv; for (let i = 0; i < 16; i++) uv.setXY(i, 0.01, 0.98); }
export function taxiSign(car: Car) {
  if (!signMat) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 36; const g = c.getContext('2d')!;
    g.fillStyle = '#ffd23d'; g.fillRect(0, 0, 128, 36); g.fillStyle = '#17181c'; g.font = '900 28px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAXI', 64, 20);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    signMat = new THREE.MeshBasicMaterial({ map: t });
  }
  const b = carBody(car.model); b.computeBoundingBox();
  const m = new THREE.Mesh(signGeo, signMat); m.position.set(0, b.boundingBox!.max.y + 0.08, car.seat.z - 0.35); car.root.add(m);
}

export interface RideHost {
  vehicles: Vehicles; world: ChunkManager;
  /** dove sta Santiago (a piedi, all'aperto) */
  pos(): P2;
  people(): P2[];
  toast(t: string): void;
  /** messaggio sul telefono */
  text(w: 'nicolo' | 'taxi', t: string): void;
  /** arrivata l'auto portata da Nicolò: lui scende e se ne va */
  handOver(c: Car): void;
  /** posto libero su una strada qui vicino, se non c'è un percorso */
  spot(): { x: number; z: number; heading: number } | null;
  /** Santiago sale sul taxi, e scende */
  board(c: Car): void;
  leave(c: Car): void;
  /** paga (n negativo: rimborso); false se non bastano i soldi */
  pay(n: number, why: string): boolean;
  /** schermo nero mentre cambia zona */
  cut(change: () => void): void;
}
interface Call { kind: 'nicolo' | 'taxi'; /** crea (o prende dal garage) l'auto */ make: () => Car | null; t: number; car: Car | null; drv: Driver | null; there: boolean; tries: number; dest?: { x: number; z: number; label: string; price: number } }

export class Rides {
  private call: Call | null = null;
  /** corsa in taxi in corso */
  private trip: { car: Car; drv: Driver | null; label: string; cutting: boolean } | null = null;
  constructor(private h: RideHost) {}
  get busy() { return !!this.call || !!this.trip; }
  /** chi sta arrivando */
  get waiting() { return this.call ? { kind: this.call.kind, there: this.call.there } : null; }
  /** il taxi su cui sta viaggiando */
  get taxi() { return this.trip?.car ?? null; }
  /** auto in arrivo, per la minimappa */
  get coming() { return this.call?.car && !this.call.car.owned ? this.call.car : null; }

  /** Santiago sale su un'auto chiamata: Nicolò gliela lascia lì, il taxi parte. Vero se ci ha pensato questa classe */
  enter(c: Car) {
    const q = this.call;
    if (q?.car !== c) return false;
    if (q.kind === 'nicolo') { this.arrived(q); return false; }
    this.board(); return true;
  }
  bring(make: () => Car | null) { this.call = { kind: 'nicolo', make, t: 5, car: null, drv: null, there: false, tries: 0 }; }
  order(dest: Call['dest']) {
    this.call = { kind: 'taxi', t: 4, car: null, drv: null, there: false, tries: 0, dest, make: () => { const c = this.h.vehicles.add(new Car(TAXI, WHITE)); taxiSign(c); return c; } };
  }
  /** disdice il taxi in arrivo */
  cancel() {
    const c = this.call;
    if (c?.kind === 'taxi') { if (c.car) this.free(c.car); this.call = null; }
  }
  /** l'auto torna nel traffico */
  private free(c: Car) { c.controlled = false; this.h.vehicles.adopt(c); }

  /** «Sali» accanto al taxi fermo */
  get prompt() {
    const c = this.call, p = this.h.pos();
    return c?.kind === 'taxi' && c.there && c.car && Math.hypot(c.car.pos.x - p.x, c.car.pos.z - p.z) < 3.4 ? { label: 'Sali', run: () => this.board() } : null;
  }
  private board() {
    const { car, dest } = this.call!;
    if (!this.h.pay(dest!.price, 'Taxi')) { this.h.toast('Non hai abbastanza soldi per la corsa'); return; }
    this.call = null;
    const t = this.trip = { car: car!, drv: null as Driver | null, label: dest!.label, cutting: false };
    this.h.board(car!);
    void findDrive(car!.pos, dest!).catch(() => null).then((r) => {
      if (this.trip !== t) return;
      if (!r) { this.h.pay(-dest!.price, 'Taxi, rimborso'); this.h.toast('Il tassista non trova la strada: corsa rimborsata'); this.end(); return; }
      t.drv = new Driver(t.car, [{ x: t.car.pos.x, z: t.car.pos.z }, ...rightLane(r.p).slice(1)]);
    });
  }
  /** salta il viaggio: si riparte a pochi metri dall'arrivo */
  skip() {
    const t = this.trip;
    if (!t?.drv || t.cutting) return;
    t.cutting = true;
    this.h.cut(() => { if (this.trip === t) { t.cutting = false; t.drv!.jump(Math.max(t.drv!.s, t.drv!.length - 14)); } });
  }
  /** fine corsa: scende dove si trova */
  end(why = '') {
    const t = this.trip;
    if (!t) return;
    this.trip = null;
    this.h.leave(t.car); this.free(t.car);
    if (why) this.h.toast(why);
  }
  /** morto o arrestato: niente più autisti */
  reset() { const t = this.trip; this.trip = null; if (t) this.free(t.car); this.cancel(); }

  /** il taxi con Santiago dentro (al posto dei comandi di guida) */
  drive(dt: number, wanted: boolean) {
    const t = this.trip!;
    if (wanted && !t.cutting) { this.end('Il tassista ha visto la polizia e ti fa scendere'); return; }
    if (!t.drv || t.cutting) { t.car.glide(t.car.pos.x, t.car.pos.z, t.car.heading, 0, dt); return; }
    if (t.drv.step(dt, CRUISE.ride, this.h.vehicles.cars, this.h.people())) this.end(`Arrivati: ${t.label}`);
  }
  /** ogni fotogramma all'aperto; on: Santiago è a piedi e vivo */
  update(dt: number, wanted: boolean) {
    const c = this.call;
    if (!c) return;
    const p = this.h.pos();
    // con la polizia addosso il tassista se ne va
    if (wanted && c.kind === 'taxi') { this.h.text('taxi', 'Ho visto le sirene. Corsa annullata.'); this.cancel(); return; }
    if (!c.car) {
      if ((c.t -= dt) > 0) return;
      c.t = 1;
      // prima le strade del traffico; se sono lontane, anche stradine e vialetti
      const path = approach(this.h.vehicles.edges, p, 40)
        ?? approach(buildRoadGraph(this.h.world.chunks, (r) => TRAFFIC_ROADS.has(r.t ?? '') || LANES.has(r.t ?? '')).edges.map(([a, b, r]) => [a, b, r.w]), p, 90);
      if (!path && ++c.tries < 8) return; // la zona si sta ancora caricando
      const spot = path ? null : this.h.spot();
      if (!path && !spot) { this.h.text(c.kind, c.kind === 'taxi' ? 'Lì non ci arrivo, non c\'è una strada. Si sposti e mi richiami.' : 'Lì una strada non c\'è. Spostati e richiamami.'); if (c.kind === 'nicolo') this.h.pay(-BRING, 'Nicolò, rimborso'); this.call = null; return; }
      const car = c.make();
      if (!car) { this.call = null; return; }
      c.car = car; car.controlled = true;
      if (path) { c.drv = new Driver(car, rightLane(path)); c.drv.jump(0); } else { car.place(spot!.x, spot!.z, spot!.heading); this.arrived(c); }
      return;
    }
    if (!this.h.vehicles.cars.includes(c.car)) { this.call = null; return; }
    if (c.there) {
      // aspetta: poi se ne va
      c.car.glide(c.car.pos.x, c.car.pos.z, c.car.heading, 0, dt);
      const d = Math.hypot(c.car.pos.x - p.x, c.car.pos.z - p.z);
      if ((c.t -= dt) <= 0 || d > 150) { this.h.text('taxi', 'Non l\'ho vista arrivare. Sarà per un\'altra volta.'); this.cancel(); }
      return;
    }
    // arrivata, o ferma perché Santiago le sta davanti
    const met = c.drv!.still > 0.8 && Math.hypot(c.car.pos.x - p.x, c.car.pos.z - p.z) < 14;
    if (met || c.drv!.step(dt, CRUISE.arrive, this.h.vehicles.cars, [p, ...this.h.people()])) this.arrived(c);
  }
  private arrived(c: Call) {
    c.there = true; c.t = WAIT;
    if (c.kind === 'taxi') { this.h.toast('Il taxi è arrivato'); return; }
    this.call = null; c.car!.controlled = false;
    this.h.handOver(c.car!);
  }
}
/** quanto vuole Nicolò per riportare un'auto */
export const BRING = 150;
/** prezzo del taxi */
export const fare = (metres: number) => Math.round((15 + metres * 0.012) / 5) * 5;
