// Motore delle missioni: legge public/missions/<id>.json e fa un passo alla volta (scene, guida, inseguimenti, gare, scelte).
// Parla col gioco solo tramite `MissionHost` (in main.ts). Missioni finite in `gtm-storia` (progress.ts).
import * as THREE from 'three';
import { Car } from '../vehicle/car';
import { modelById } from '../vehicle/models';
import { Hunt } from '../npc/hunt';
import { Geese } from '../npc/geese';
import { Bales, thing } from './things';
import { Chaser, Line, Racer, smooth, type P2 } from '../vehicle/racer';
import { taxiSign } from '../npc/rides';
import { findDrive } from '../world/route';
import { MissionUi, eur, readTime } from '../ui/mission';
import { local, type Act, type Chase, type Entry, type LineOf, type Mission, type Point, type Shot, type Step, type Stop } from './mission';
import type { Vehicles } from '../vehicle/traffic';
import type { People, Person } from '../npc/people';
import type { ChunkManager } from '../world/chunks';
import type { Santiago } from '../player/santiago';
import type { Environment } from '../world/sky';
import type { MapData } from '../ui/map';
import type { Story } from './progress';
import type { Police } from '../npc/police';
import { segmentHitsPoly } from '../world/collide';

export interface MissionHost {
  world: ChunkManager; vehicles: Vehicles; people: People; me: Santiago; env: Environment; map: MapData; story: Story; police: Police;
  /** auto guidata, e l'ultima guidata */
  car(): Car | null; last(): Car | null;
  /** fuori da negozi e auto, a piedi in (x, z) */
  onFoot(x: number, z: number, h: number): void;
  /** al volante di questa auto */
  drive(c: Car): void;
  /** all'aperto, vivo, senza cambi di scena in corso */
  free(): boolean; dead(): boolean;
  /** schermo nero mentre le cose cambiano; aspetta che la città sia costruita */
  veil(change: () => void): Promise<void>;
  cash(n: number, why: string): void;
  toast(t: string): void;
  /** regala un'auto a Santiago accanto a (x, z); falso se non ha posto */
  give(model: string, paint: number, at: Stop): boolean;
  /** comincia o finisce una scena: interfaccia spenta, armi via */
  cine(on: boolean): void;
}
const BASE = import.meta.env.BASE_URL, ME = 'santiago', CLEAR = 7;
type Drive = Extract<Step, { t: 'drive' }>;

/** colonna di luce sul punto da raggiungere */
class Beacon {
  readonly root = new THREE.Group();
  private mat: THREE.MeshBasicMaterial; private t = 0;
  constructor() {
    const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.8)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    this.mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x4cc9f0, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0), this.mat); m.renderOrder = 3; this.root.add(m); this.root.visible = false;
  }
  at(p: P2 | null, r = 2.2, h = 2.4) { this.root.visible = !!p; if (p) { this.root.position.set(p.x, 0.06, p.z); this.root.scale.set(r, h, r); } }
  tick(dt: number) { this.t += dt; this.mat.opacity = 0.62 + Math.sin(this.t * 3.5) * 0.22; }
}

export class Missions {
  readonly root = new THREE.Group();
  readonly ui: MissionUi;
  list: Entry[] = [];
  /** missione in corso */
  m: Mission | null = null;
  private i = 0;
  /** cambio di passo o di scena in corso: niente conta */
  private hold = false;
  private run = 0;
  private flags = new Set<string>();
  private cast = new Map<string, Person>();
  private riders = new Map<string, Car>();
  private cars = new Map<string, Car>();
  private rivals: Racer[] = [];
  private chasers: Chaser[] = [];
  private hunt: Hunt | null = null;
  /** auto di chi insegue o gareggia */
  private get foes() { return [...this.rivals.map((r) => r.car), ...this.chasers.map((r) => r.car), ...(this.hunt?.units.map((r) => r.car) ?? [])]; }
  /** inseguitori sulla minimappa */
  get blips() { return this.hunt?.units.map((u) => ({ x: u.car.pos.x, z: u.car.pos.z, car: true, foe: true })) ?? []; }
  /** oggetto da trovare, oche e balle del passo in corso */
  private clue: THREE.Mesh | null = null;
  private geese: Geese | null = null;
  private bales: Bales | null = null;
  /** zona da frugare, sulla minimappa */
  get area() { const s = this.m?.steps[this.i]; return s?.t === 'find' && !this.sc ? { x: s.zone[0], z: s.zone[1], r: s.zone[2], hot: false } : null; }
  private trail: P2[] = [];
  private clock: number | null = null;
  private meter = 100;
  /** barra al punto di ripresa */
  private meterCp = 100;
  private clockCp: number | null = null;
  private away = 0;
  private hits = 0; private bump = 0; private vel = new THREE.Vector2();
  private talk: { list: LineOf[]; i: number; t: number } | null = null;
  private stepT = 0; private gone = 0; private pinned = 0; private chaseOn = false;
  private line: Line | null = null; private gate = 0; private myS = 0; private won = 0;
  private wager = 0;
  private beacon = new Beacon();
  private data = new Map<string, Promise<Mission>>();
  private giver: { e: Entry; m: Mission; p: Person | null; car: Car | null; hurt: boolean } | null = null;
  private loading = '';
  /** appena lasciata: chi la dà ricompare solo dopo che ci si è allontanati */
  private quiet: Entry | null = null;

  constructor(hud: HTMLElement, touch: boolean, private h: MissionHost) {
    this.root.name = 'missioni'; this.root.add(this.beacon.root);
    this.ui = new MissionUi(hud, touch);
    this.ui.onNext = () => this.next(); this.ui.onSkip = () => this.skipAll();
  }
  async load() {
    const d = await fetch(`${BASE}missions/index.json`).then((r) => r.json()).catch(() => ({}));
    this.list = d.secondarie ?? []; this.marks();
  }
  get active() { return !!this.m; }
  /** scena in corso: comandi spenti, telecamera del motore */
  get cine() { return !!this.sc; }
  get modal() { return this.ui.modal; }
  private get car() { return this.cars.get(this.wheel) ?? null; }
  /** auto che Santiago deve guidare adesso */
  private wheel = '';
  private name(k: string) { return k === ME ? 'Santiago' : this.m?.cast[k]?.n ?? k; }

  // ---------- chi dà le missioni, in giro per Mira ----------
  /** disponibili adesso: la prima non finita di ogni personaggio */
  get open() { return this.list.filter((e) => !this.h.story.has(e.id) && this.h.story.has(e.dopo)); }
  private marks() { this.h.map.setSides(this.m ? [] : this.open); }
  private fetch(id: string) { let p = this.data.get(id); if (!p) this.data.set(id, (p = fetch(`${BASE}missions/${id}.json`).then((r) => r.json() as Promise<Mission>))); p.catch(() => this.data.delete(id)); return p; }
  private wait(px: number, pz: number) {
    const g = this.giver;
    if (g) {
      const d = Math.hypot(g.e.x - px, g.e.z - pz);
      if (d > 130) { this.dropGiver(true); return; }
      if (!g.p) { if (d < 90 && !this.h.world.pending) this.placeGiver(); return; }
      if (!g.hurt && (!g.p.alive || g.p.hp < 100)) { g.hurt = true; if (g.p.alive) { g.p.actor = false; g.p.flee(px, pz, 14); } }
      if (!g.hurt && d < 14) g.p.heading += Math.atan2(Math.sin(Math.atan2(px - g.p.pos.x, pz - g.p.pos.z) - g.p.heading), Math.cos(Math.atan2(px - g.p.pos.x, pz - g.p.pos.z) - g.p.heading)) * 0.06;
      return;
    }
    if (this.quiet && Math.hypot(this.quiet.x - px, this.quiet.z - pz) > 60) this.quiet = null;
    if (this.loading) return;
    for (const e of this.open) if (e !== this.quiet && Math.hypot(e.x - px, e.z - pz) < 90) {
      this.loading = e.id;
      void this.fetch(e.id).then((m) => { if (!this.m) this.giver = { e, m, p: null, car: null, hurt: false }; }, () => {}).finally(() => (this.loading = ''));
      return;
    }
  }
  private placeGiver() {
    const { m } = this.giver!, s = m.stops[m.start.at], mine = this.h.car();
    if (mine && Math.hypot(mine.pos.x - s.x, mine.pos.z - s.z) < CLEAR) return; // il posto è occupato dalla sua auto
    const [a, f, h] = m.start.put, q = local(s, a, f), c = m.cast[m.da];
    const p = this.h.people.addActor(c.look, c.f, c.skin, q.x, q.z, s.h + h, c.k);
    if (!p) return; // vestiti ancora in preparazione
    p.pose = 'Idle_Talking_Loop'; this.giver!.p = p;
    if (m.start.car) this.giver!.car = this.spawnCar(m, m.start.car, s.x, s.z, s.h);
  }
  private dropGiver(gone: boolean) {
    const g = this.giver; if (!g) return;
    this.giver = null; if (g.p) this.h.people.dropActor(g.p, gone);
    if (g.car) { if (g.car !== this.h.car()) this.h.vehicles.remove(g.car); else g.car.keep = false; }
  }
  /** «Parla» accanto a chi dà la missione */
  get prompt() {
    const g = this.giver, p = this.h.me.pos, k = this.clue;
    if (k && !this.hold && !this.sc && Math.hypot(k.position.x - p.x, k.position.z - p.z) < (k.name === 'telo' ? 3.6 : 2.4)) return { label: 'Guarda', run: () => this.foundIt() };
    if (this.m || !g?.p || g.hurt || Math.hypot(g.p.pos.x - p.x, g.p.pos.z - p.z) > 2.8) return null;
    return { label: 'Parla', run: () => { if (this.h.police.stars) this.h.toast('Prima semina la polizia'); else void this.start(g.e.id); } };
  }
  /** auto della missione: su rivali e inseguitori non si sale */
  refuses(c: Car) { return this.foes.includes(c); }

  // ---------- inizio e fine ----------
  /** comincia una missione (teleport: portando Santiago dove parte) */
  async start(id: string) {
    if (this.hold) return;
    if (this.m) this.stop(true);
    this.hold = true;
    let m: Mission;
    try { m = await this.fetch(id); } catch { this.hold = false; this.h.toast('Missione non disponibile: serve la rete'); return; }
    this.dropGiver(true);
    const run = ++this.run; this.m = m; this.i = 0; this.flags.clear(); this.clock = this.clockCp = null; this.meter = this.meterCp = 100; this.wager = 0; this.marks();
    const s = m.stops[m.start.at], [a, f] = m.start.put, q = local(s, a + 1.6, f);
    await this.h.veil(() => { this.h.police.clear(); this.h.onFoot(q.x, q.z, s.h + Math.PI / 2); });
    if (run !== this.run) return;
    if (!(await this.dress(m, run))) return;
    this.hold = false; this.enter();
  }
  /** aspetta i vestiti di tutti gli attori */
  private async dress(m: Mission, run: number) {
    for (const c of Object.values(m.cast)) for (let n = 0; n < 100; n++) {
      const p = this.h.people.addActor(c.look, c.f, c.skin, 0, -9999, 0, c.k);
      if (p) { this.h.people.dropActor(p, true); break; }
      await new Promise((r) => setTimeout(r, 120)); if (run !== this.run) return false;
    }
    return true;
  }
  private spawnCar(m: Mission, id: string, x: number, z: number, h: number) {
    const d = m.cars[id], c = new Car(modelById(d.model)!, d.paint);
    this.sweep(x, z); c.keep = true; if (d.taxi) taxiSign(c); c.place(x, z, h); return this.h.vehicles.add(c);
  }
  /** toglie le auto che stanno dove serve posto */
  private sweep(x: number, z: number, r = CLEAR) {
    for (const o of [...this.h.vehicles.cars]) if (!o.keep && !o.controlled && o !== this.h.car() && Math.hypot(o.pos.x - x, o.pos.z - z) < r) {
      if (o.owned) { const q = this.h.world.findRoadSpot(x, z, 16); if (q) o.place(q.x, q.z, q.heading); } else this.h.vehicles.remove(o);
    }
  }
  private foundIt() {
    const s = this.m!.steps[this.i]; if (s.t !== 'find') return;
    this.advance(); if (s.found && this.m && !this.sc && !this.hold) this.talk = { list: s.found, i: -1, t: 0 };
  }
  private actor(k: string) {
    let p = this.cast.get(k);
    if (!p) { const c = this.m!.cast[k]; p = this.h.people.addActor(c.look, c.f, c.skin, 0, 0, 0, c.k) ?? undefined; if (p) { this.cast.set(k, p); if (c.bag) { const b = thing('borsa'); b.position.set(-0.36, 0.62, 0.06); p.root.add(b); } } }
    return p ?? null;
  }
  private carOf(k: string) { return this.cars.get(k) ?? null; }
  private offActor(k: string, gone = true) { const p = this.cast.get(k); if (!p) return; this.cast.delete(k); if (this.riders.delete(k)) p.root.removeFromParent(); this.h.people.dropActor(p, gone); }
  private seat(k: string, car: string, where: 'davanti' | 'dietro') {
    const p = this.actor(k), c = this.carOf(car); if (!p || !c) return;
    this.h.people.board(p, c.root, new THREE.Vector3(-c.seat.x, c.seat.y, c.seat.z - (where === 'dietro' ? 0.92 : 0))); this.riders.set(k, c);
  }
  private clearFoes(gone: boolean) {
    for (const car of this.foes) { car.boost = 1; if (gone) this.h.vehicles.remove(car); else { car.controlled = false; car.keep = false; this.h.vehicles.adopt(car); } }
    this.rivals = []; this.chasers = []; this.hunt = null; this.bales?.dispose(); this.bales = null; this.chaseOn = false; this.line = null;
  }
  private clearThings() { this.clue?.removeFromParent(); this.clue = null; this.geese?.dispose(); this.geese = null; }
  private clearPen() { this.pens?.dispose(); this.pens = null; }
  private stop(gone: boolean) {
    this.run++; this.hold = false; this.endScene(); this.clearFoes(gone); this.clearThings(); this.clearPen();
    for (const k of [...this.cast.keys()]) this.offActor(k, gone || this.riders.has(k));
    for (const c of this.cars.values()) if (c !== this.h.car() && gone && !c.owned) this.h.vehicles.remove(c); else c.keep = false;
    this.cars.clear(); this.riders.clear(); this.m = null; this.talk = null; this.clock = null; this.wheel = '';
    this.beacon.at(null); this.h.map.clearWaypoint(); this.ui.clear(); this.marks();
  }
  private leave() { this.quiet = this.list.find((e) => e.id === this.m?.id) ?? null; this.stop(false); }
  abort() { if (this.m) { this.leave(); this.h.toast('Missione abbandonata'); } }
  private finish() {
    const m = this.m!, P = m.pay, rows: [string, string][] = [];
    let n = P.base; for (const [k, v] of Object.entries(P.if ?? {})) if (this.flags.has(k)) n += v;
    if (P.byMeter) n += Math.round((P.byMeter * this.meter) / 1000) * 10;
    if (P.perfect && this.meter >= 99.5) { n += P.perfect; rows.push(['Senza un graffio', eur(P.perfect)]); }
    if (this.wager) { n += this.wager * m.steps.reduce((k, s) => k + (s.t === 'race' ? s.rivals.length : 0), 0); rows.push(['Puntata', eur(this.wager)]); }
    if (n) { this.h.cash(n, m.titolo); rows.push(['Guadagno', eur(n)]); }
    const g = m.gift;
    if (g?.k === 'nota') rows.push(['In più', g.text]);
    if (g?.k === 'auto' && (!g.if || this.flags.has(g.if))) {
      const last = this.cars.get(this.wheel), s = last ? { x: last.pos.x, z: last.pos.z, h: last.heading } : Object.values(m.stops)[0];
      if (this.h.give(g.model, g.paint, s)) rows.push(['Regalo', g.text]); else { this.h.cash(g.cash, 'Regalo venduto'); rows.push(['Regalo venduto (non hai posto)', eur(g.cash)]); }
    }
    const end = Object.entries(m.end).find(([k]) => this.flags.has(k))?.[1] ?? m.end.sempre;
    this.h.story.finish(m.id); this.stop(false);
    this.ui.title(end ?? 'Missione compiuta', m.titolo, rows.length ? rows : [['Guadagno', 'niente']], 7);
  }
  /** persa: si riprende dall'ultimo punto, o si lascia */
  fail(why: string) {
    const m = this.m; if (!m || this.failing) return;
    this.failing = true; this.hold = true; this.talk = null; this.endScene(); this.ui.clear(); this.h.map.clearWaypoint(); this.beacon.at(null);
    const run = this.run;
    void (async () => {
      // morto o arrestato: prima finisce la sua scena
      while (this.h.dead() && run === this.run) await new Promise((r) => setTimeout(r, 300));
      if (run !== this.run) { this.failing = false; return; }
      const again = await this.ui.failed(m.titolo, why);
      this.failing = false;
      if (run !== this.run) return;
      if (!again) { this.leave(); return; }
      let k = this.i; while (k > 0 && (!m.steps[k].cp || !this.ok(m.steps[k]))) k--;
      if (!m.steps[k].cp) { const id = m.id; this.stop(true); void this.start(id); return; }
      await this.restore(k, m.steps[k].cp!);
    })();
  }
  private failing = false;
  private async restore(k: number, cp: Point) {
    const run = this.run, m = this.m!, s = m.stops[cp.at];
    this.hold = true; this.clearFoes(true); this.clearThings(); this.clearPen();
    await this.h.veil(() => {
      this.h.police.clear(); this.h.onFoot(s.x, s.z, s.h);
      for (const id of [...this.cast.keys()]) this.offActor(id);
      for (const [id, c] of [...this.cars]) if (!c.owned) { this.h.vehicles.remove(c); this.cars.delete(id); }
      if (cp.hour !== undefined) this.h.env.hour = cp.hour;
    });
    if (run !== this.run) return;
    if (cp.car) {
      const c = this.cars.get(cp.car) ?? this.spawnCar(m, cp.car, s.x, s.z, s.h);
      this.sweep(s.x, s.z); c.place(s.x, s.z, s.h); this.cars.set(cp.car, c); this.wheel = cp.car; this.h.drive(c);
      for (const [r, w] of cp.riders ?? []) this.seat(r, cp.car, w);
    }
    this.meter = this.meterCp; this.clock = this.clockCp; this.i = k; this.hold = false; this.enter();
  }
  private ok(s: Step) { return !s.if || (s.if[0] === '!' ? !this.flags.has(s.if.slice(1)) : this.flags.has(s.if)); }

  // ---------- passi ----------
  /** a schermo nero, finita una scena: tutti di nuovo in auto, come vuole il passo dopo */
  private aboard() {
    const m = this.m!; let k = this.i + 1; while (k < m.steps.length && !this.ok(m.steps[k])) k++;
    let s = m.steps[k]; if (!s || s.t === 'scene') return;
    const walk = s.t === 'enter'; if (walk) s = m.steps[k + 1];
    const cp = s?.cp; if (!cp?.car || !this.cars.has(cp.car)) return;
    if (!walk && this.h.car() !== this.cars.get(cp.car)) { this.wheel = cp.car; this.h.drive(this.cars.get(cp.car)!); }
    for (const [r, w] of cp.riders ?? []) if (!this.riders.has(r)) this.seat(r, cp.car, w);
  }
  private advance() {
    const m = this.m!; this.i++;
    while (this.i < m.steps.length && !this.ok(m.steps[this.i])) this.i++;
    if (this.i >= m.steps.length) { this.finish(); return; }
    this.enter();
  }
  private enter() {
    const m = this.m!, s = m.steps[this.i], c = this.h.car();
    this.stepT = this.gone = this.pinned = this.away = 0; this.trail = []; this.hits = c?.hits ?? 0; if (c) this.vel.copy(c.vel);
    if (s.cp) this.meterCp = Math.max(m.meter?.k === 'calma' ? 60 : 0, this.meter);
    // le scene fermano l'orologio senza azzerarlo
    if (s.t !== 'scene' && !(s.t === 'drive' && s.sameTime)) this.clock = (s.t === 'drive' || s.t === 'geese') && s.time ? s.time : null;
    this.clearThings();
    if (s.cp) this.clockCp = this.clock;
    this.beacon.at(null); this.h.map.clearWaypoint(); this.ui.place(''); this.talk = null; this.ui.say('', '');
    if (s.t === 'scene') { void this.beginScene(s); return; }
    this.ui.objective(s.text);
    if ('say' in s && s.say) this.talk = { list: s.say, i: -1, t: 1.2 };
    if (s.t === 'enter') {
      this.wheel = s.car;
      // ripresa dopo un fallimento: l'auto da prendere torna al suo posto
      if (!this.car && s.cp) { const q = m.stops[s.cp.at], a = local(q, 2.6, 0); if (!this.h.car()) this.h.onFoot(a.x, a.z, q.h); this.cars.set(s.car, this.spawnCar(m, s.car, q.x, q.z, q.h)); }
      const k = this.car; if (k) this.beacon.at(k.pos, 2.6, 1.6); }
    if (s.t === 'drive') { const q = m.stops[s.to]; this.goal(q); if (s.chase && !s.chase.after) this.startChase(s.chase); }
    if (s.t === 'lose') this.startChase(s.chase);
    if (s.t === 'cops') this.h.police.alarm(s.stars, 0);
    if (s.t === 'race') void this.beginRace(s);
    if (s.t === 'find') { const [x, z, h] = s.at; this.clue = thing(s.thing); this.clue.position.set(x, 0, z); this.clue.rotation.y = h; this.root.add(this.clue); const p = (c ?? this.h.me).pos; void this.h.map.setWaypoint(s.zone[0], s.zone[1], 'Zona', p.x, p.z); }
    if (s.t === 'geese') { const [x, z, h] = s.pen; this.geese = new Geese(s.at, { x, z }, h); this.root.add(this.geese.root); this.beacon.at({ x, z }, 4.4, 3.4); this.h.map.waypoint = { x, z, label: 'Recinto' }; }
  }
  private goal(q: Stop) { const p = (this.h.car() ?? this.h.me).pos; this.beacon.at(q, 3, 2.6); void this.h.map.setWaypoint(q.x, q.z, 'Missione', p.x, p.z); }

  /** ogni fotogramma, prima che si muovano auto e passanti */
  update(dt: number, inside: boolean) {
    this.ui.tick(dt); this.beacon.tick(dt);
    const here = (this.h.car() ?? this.h.me).pos;
    if (!this.m) { if (!inside && this.h.free()) this.wait(here.x, here.z); if (this.giver?.p && !this.giver.hurt && this.giver.p.alive) this.beacon.at(this.giver.p.pos, 0.8, 2.3); else this.beacon.at(null); return; }
    if (this.m.steps[this.i]?.t === 'geese') this.h.vehicles.maxTraffic = 7;
    if (this.m.steps[this.i]?.t === 'race') this.h.vehicles.maxTraffic = 2; // strada quasi vuota (police.ts lo rimette a posto da solo)
    this.pens?.update(dt, null, []); this.bales?.update(dt, this.h.vehicles.cars);
    for (const [k] of this.riders) this.cast.get(k)?.ride(dt);
    if (this.sc) { this.scene(dt); return; }
    if (this.hold) return;
    if (this.h.dead()) { this.fail(this.h.me.health <= 0 ? 'Ci hai lasciato la pelle.' : 'Ti hanno arrestato.'); return; }
    // chi è rimasto indietro sparisce quando non lo si vede più
    for (const [k, p] of this.cast) if (!this.riders.has(k) && Math.hypot(p.pos.x - here.x, p.pos.z - here.z) > 110) this.offActor(k);
    for (const [k, p] of this.cast) if (!p.alive || p.hp < 100) { this.fail(`Così ${this.name(k)} non arriva da nessuna parte.`); return; }
    const s = this.m.steps[this.i]; this.stepT += dt;
    this.speak(dt);
    if (this.clock !== null) { this.clock -= dt; this.ui.time(this.clock); if (this.clock <= 0) { this.fail((s.t === 'drive' || s.t === 'geese') && s.late ? s.late : 'Tempo scaduto.'); return; } } else this.ui.time(null);
    if (s.t === 'enter') { this.entering(s); return; }
    if (s.t === 'find') { if (!inside) this.seek(s, here); return; }
    if (s.t === 'geese') { this.herd(dt, s, here); return; }
    if (inside || !this.driving(dt, s)) return;
    if (!this.measure(dt)) return;
    const c = this.h.car()!;
    if (s.t === 'drive') this.driveStep(dt, s, c);
    else if (s.t === 'pull') { if (Math.abs(c.speed) < 0.8 && this.stepT > 1) this.advance(); }
    else if (s.t === 'lose') { if (this.chase(dt, s.chase, c)) this.advance(); }
    else if (s.t === 'race') this.race(dt, c, s);
    else if (s.t === 'cops' && this.stepT > 2 && !this.h.police.stars) this.advance();
  }
  private entering(s: Extract<Step, { t: 'enter' }>) {
    const c = this.h.car(), k = this.car;
    if (c && c === k) { this.advance(); return; }
    // va bene anche la sua, se è di qui
    if (c && s.own && !c.model.tractor && !c.model.police && k) { this.cars.delete(this.wheel); k.keep = false; this.h.vehicles.remove(k); c.keep = true; this.cars.set(this.wheel, c); this.advance(); return; }
    if (k) this.beacon.at(k.pos, 2.6, 1.6);
  }
  /** fuochino: più vicino all'oggetto, più caldo; a pochi passi si illumina */
  private seek(s: Extract<Step, { t: 'find' }>, p: P2) {
    const d = Math.hypot(p.x - s.at[0], p.z - s.at[1]);
    this.beacon.at(d < 15 ? { x: s.at[0], z: s.at[1] } : null, s.thing === 'telo' ? 2.8 : 0.6, 1.9);
    this.ui.place(Math.hypot(p.x - s.zone[0], p.z - s.zone[1]) > s.zone[2] + 15 ? '' : `<small>${d < 15 ? (this.h.car() ? 'È qui: scendi' : 'È qui') : d < 28 ? 'Fuoco!' : d < 45 ? 'Fuochino' : 'Acqua'}</small>`);
  }
  private herd(dt: number, s: Extract<Step, { t: 'geese' }>, p: P2) {
    const G = this.geese!, lost = G.lost, c = this.h.car(); G.update(dt, p, this.h.vehicles.cars);
    // con l'auto le si spaventa e basta: si scende
    this.ui.objective(c ? 'Scendi: con l\'auto le spaventi' : s.text);
    if (G.lost > lost) this.h.toast(G.lost > s.spare ? 'Un\'altra oca se n\'è volata via' : 'Un\'oca è volata via!');
    this.ui.place(`${G.home}<small> / ${G.list.length} oche</small>`);
    if (G.lost > s.spare) { this.fail('Troppe oche volate via. Bepi non ti rivolge più la parola.'); return; }
    if (G.home + G.lost === G.list.length) { this.flags.add(G.lost ? 'qualcuna' : 'tutte'); this.ui.place(''); this.pens = G; this.geese = null; this.advance(); }
  }
  /** recinto pieno: resta lì fino alla fine della missione */
  private pens: Geese | null = null;
  /** Santiago è al volante giusto? Se no lo richiama, e dopo un po' fallisce */
  private driving(dt: number, s: Step) {
    const c = this.car; if (!c) return false;
    if (this.h.car() === c) { if (this.away) { this.away = 0; this.enterText(s); } return true; }
    this.away += dt; this.ui.objective('Torna in auto'); this.beacon.at(c.pos, 2.6, 1.6);
    if (this.away > 35 || Math.hypot(c.pos.x - this.h.me.pos.x, c.pos.z - this.h.me.pos.z) > 90) this.fail('Hai lasciato l\'auto.');
    return false;
  }
  private enterText(s: Step) { if (s.t === 'scene') return; this.ui.objective(s.text); if (s.t === 'drive') this.beacon.at(this.m!.stops[s.to], 3, 2.6); else if (s.t === 'race') this.showGate(); else this.beacon.at(null); }
  private speak(dt: number) {
    const q = this.talk; if (!q || (q.t -= dt) > 0) return;
    q.i++; const l = q.list[q.i];
    if (!l) { this.talk = null; this.ui.say('', ''); return; }
    this.ui.say(this.name(l[0]), l[1]); q.t = readTime(l[1]) + 0.5;
  }
  /** calma della passeggera o carrozzeria */
  private measure(dt: number) {
    const M = this.m!.meter, c = this.h.car()!;
    // strisciare contro un muro è una botta sola, non una al fotogramma
    let hit = Math.max(0, c.hits - this.hits); this.hits = c.hits; this.bump -= dt; if (hit > 0.7) { if (this.bump > 0) hit = 0; else this.bump = 0.7; }
    const ax = Math.hypot(c.vel.x - this.vel.x, c.vel.y - this.vel.y) / Math.max(dt, 0.004); this.vel.copy(c.vel);
    if (!M || (M.who && !this.riders.has(M.who)) || (M.car && M.car !== this.wheel)) { this.ui.meter(null); return true; }
    if (M.k === 'calma') {
      const v = Math.abs(c.speed);
      if (hit > 0.8) this.meter -= Math.min(22, 4 + hit * 2);
      if (v > 15) this.meter -= Math.min(14, (v - 14) * 1.3) * dt; else if (ax > 11) this.meter -= 5 * dt; else this.meter = Math.min(100, this.meter + 2.6 * dt);
    } else if (hit > 0.7) this.meter -= Math.min(22, 2 + hit);
    this.ui.meter(M.n, this.meter);
    if (this.meter <= 0) { this.meter = 0; this.fail(M.fail); return false; }
    return true;
  }
  private driveStep(dt: number, s: Drive, c: Car) {
    const q = this.m!.stops[s.to];
    if (s.chase) {
      if (!this.chaseOn && this.gone >= 0) { this.follow(c); if (this.trail.length * 3 > (s.chase.after ?? 0)) this.startChase(s.chase); }
      if (this.chaseOn && this.chase(dt, s.chase, c)) { this.gone = -1; this.ui.objective(s.text); if (s.chase.lost) this.talk = { list: s.chase.lost, i: -1, t: 0.3 }; }
      if (!this.m || this.hold) return;
    }
    if (s.until) { this.follow(c); if (this.trail.length * 3 > s.until) { this.advance(); return; } }
    const d = Math.hypot(c.pos.x - q.x, c.pos.z - q.z);
    if (d > 10 || Math.abs(c.speed) > 1.2) return;
    if (this.h.police.stars) { this.ui.objective('Prima semina la polizia'); return; }
    if (s.chase?.must && this.chaseOn) { this.ui.objective('Prima seminali'); return; }
    this.advance();
  }

  /** Santiago ha investito qualcuno: la passeggera non la prende bene */
  shock() {
    const M = this.m?.meter; if (M?.k !== 'calma' || !M.who || !this.riders.has(M.who) || this.sc || this.hold) return;
    this.meter -= 45; this.talk = { list: [[M.who, 'Ma che fa?! C\'era una persona!']], i: -1, t: 0 };
  }

  // ---------- inseguimenti ----------
  private follow(c: Car) { const l = this.trail[this.trail.length - 1]; if (!l || Math.hypot(l.x - c.pos.x, l.z - c.pos.z) > 3) this.trail.push({ x: c.pos.x, z: c.pos.z }); }
  private startChase(q: Chase) {
    this.chaseOn = true; this.stepT = 0; this.gone = 0; this.pinned = 0; this.ui.objective(q.text);
    const me = this.h.car()!, n = this.trail.length;
    const cops: Car[] = [];
    q.cars.forEach((d, i) => {
      const c = new Car(modelById(d.model)!, d.paint); let x: number, z: number, h: number;
      if (q.from) { const s = this.m!.stops[q.from.at], [a, f, k] = q.from.put[i], p = local(s, a, f); x = p.x; z = p.z; h = s.h + k; }
      else { const k = Math.max(0, n - 14 - i * 4), a = this.trail[k], b = this.trail[Math.min(n - 1, k + 1)]; x = a.x; z = a.z; h = Math.atan2(b.x - a.x, b.z - a.z); }
      this.sweep(x, z, 5); c.controlled = c.keep = true; c.place(x, z, h); if (!q.from) c.vel.copy(me.vel).multiplyScalar(0.8);
      this.h.vehicles.add(c); if (q.cops) cops.push(c); else this.chasers.push(new Chaser(c, this.trail));
    });
    if (q.cops) this.hunt = new Hunt(this.h.world, this.h.vehicles, cops, me);
  }
  /** inseguitori come la polizia: vero quando li ha seminati */
  private hunted(dt: number, q: Chase, me: Car, H: Hunt) {
    if (this.stepT < 1.2 && q.from) return false;
    H.step(dt);
    const near = Math.min(...H.units.map((u) => Math.hypot(u.car.pos.x - me.pos.x, u.car.pos.z - me.pos.z)));
    this.pinned = q.caught && this.stepT > 6 && near < 8 && Math.abs(me.speed) < 2 ? this.pinned + dt : 0;
    if (this.pinned > 3.5) { this.fail(q.caught!); return false; }
    this.ui.place(H.unseenT > 1 ? `<small>Non ti vedono: resta nascosto ${Math.round(H.hidden * 100)}%</small>` : '');
    if (H.hidden < 1) return false;
    for (const u of H.units) this.h.vehicles.remove(u.car);
    this.hunt = null; this.chaseOn = false; this.ui.place(''); return true;
  }
  /** vero quando li ha seminati tutti */
  private chase(dt: number, q: Chase, me: Car) {
    if (this.hunt) return this.hunted(dt, q, me, this.hunt);
    this.follow(me);
    let near = Infinity;
    for (const r of this.chasers) {
      // nei primi secondi stanno attaccati, poi mollano un po' alla volta
      const far = Math.hypot(r.car.pos.x - me.pos.x, r.car.pos.z - me.pos.z), k = this.stepT < 20 ? (far > 35 ? 1.55 : 1.1) : far > 60 ? 0.8 : this.stepT < 45 ? 0.97 : this.stepT < 70 ? 0.8 : 0.6;
      const f = this.stepT < 1.2 && q.from ? 0 : r.step(dt, this.h.vehicles, me, q.max * k, q.ram ? 5 : 0);
      if (f && this.m!.meter?.k === 'auto') this.meter -= f * 1.6;
      near = Math.min(near, Math.hypot(r.car.pos.x - me.pos.x, r.car.pos.z - me.pos.z));
    }
    this.pinned = q.caught && this.stepT > 6 && near < 8 && Math.abs(me.speed) < 2 ? this.pinned + dt : 0;
    if (this.pinned > 3.5) { this.fail(q.caught!); return false; }
    this.ui.place(near < 85 ? '' : '<small>Li stai seminando…</small>');
    if (this.stepT < 14 || !this.chasers.every((r) => r.lostT > 3)) return false;
    for (const r of this.chasers) this.h.vehicles.remove(r.car);
    this.chasers = []; this.chaseOn = false; this.ui.place(''); return true;
  }

  // ---------- gara ----------
  private async beginRace(s: Extract<Step, { t: 'race' }>) {
    const m = this.m!, run = this.run, c = this.h.car()!, at = m.stops[s.cp!.at], to = m.stops[s.to]; this.hold = true; this.won = 0; this.go = 4;
    const r = s.path ? { p: Array.from({ length: s.laps ?? 1 }, () => s.path!).flat() } : await findDrive(at, to).catch(() => null);
    if (run !== this.run) return;
    if (!r) { this.hold = false; this.fail('Il percorso non si carica: riprova con la rete.'); return; }
    const p = r.p.map(([x, z]) => ({ x, z })), a = Math.sin(at.h), b = Math.cos(at.h);
    // la linea comincia dietro la griglia, al centro della strada
    while (!s.path && p.length > 2 && (p[0].x - at.x) * a + (p[0].z - at.z) * b < 26) p.shift();
    this.line = new Line(smooth([local(at, -3.1, -12), local(at, -3.1, 22), ...p])); this.myS = 0; this.gate = 1; this.gap = s.gap ?? 380;
    if (s.bales) { this.bales = new Bales(s.bales); this.root.add(this.bales.mesh); }
    for (const o of s.rivals) if (o.who) this.offActor(o.who);
    const others = s.rivals; let row = 0;
    for (const o of others) {
      const q = local(at, o.side, s.path ? 0 : [13, 13, 1][row++]), k = this.cars.get(o.id) ?? new Car(modelById(o.model)!, o.paint);
      this.cars.delete(o.id); if (!this.h.vehicles.cars.includes(k)) this.h.vehicles.add(k);
      k.controlled = k.keep = true; k.place(q.x, q.z, at.h); this.rivals.push(new Racer(k, this.line, o.side < -2 ? -1.6 : 1.6));
    }
    this.sweep(at.x, at.z, 5); c.place(at.x, at.z, at.h);
    // griglia sgombra: via le auto parcheggiate davanti
    for (let f = 4; f <= 28; f += 6) for (const side of [0, -4.2]) { const q = local(at, side, f), V = this.h.vehicles; for (let k; (k = V.nearestParked(q.x, q.z, 3)); ) V.remove(V.takeParked(k.props, k.i)); }
    this.go = 4; this.showGate(); this.hold = false; this.stepT = 0;
    this.h.map.waypoint = { x: to.x, z: to.z, label: 'Traguardo' }; this.h.map.route = this.line.p.flatMap((q) => [q.x, q.z]);
  }
  /** conto alla rovescia */
  private go = 0;
  /** partenza bloccata: gas e sterzo non rispondono */
  get locked() { return !!this.m && (this.m.steps[this.i]?.t === 'race' && (this.hold || this.go > 0)); }
  /** fra la griglia e il traguardo: la polizia non si mette in mezzo */
  get racing() { return !!this.m && this.m.steps[this.i]?.t === 'race'; }
  private gap = 380;
  private get gates() { return Math.max(2, Math.round(this.line!.length / this.gap)); }
  private gateAt(k: number) { return this.line!.point((this.line!.length * k) / this.gates - (k >= this.gates ? 4 : 0)); }
  private showGate() { if (this.line) this.beacon.at(this.gateAt(this.gate), 4.6, this.gate >= this.gates ? 9 : 5); }
  private race(dt: number, c: Car, s: Extract<Step, { t: 'race' }>) {
    if (this.go > 0) {
      const was = Math.ceil(this.go - 1); this.go -= dt; const n = Math.ceil(this.go - 1);
      if (n !== was || this.stepT < 0.1) this.ui.title('', n > 0 ? String(n) : 'Via!', [], n > 0 ? 1 : 0.9);
      if (this.go <= 1) this.go = 0;
      return;
    }
    const L = this.line!; this.myS = Math.max(this.myS - 40, L.project(c.pos.x, c.pos.z, this.myS, 60, 120).s);
    this.rivals.forEach((r, i) => {
      // restano nel vivo della gara: chi è indietro spinge forte, chi scappa alza il piede; ognuno punta a una distanza diversa,
      // che va e viene (così ci si sorpassa più volte). Nell'ultimo tratto chi guida bene può staccarli
      const gap = r.s - this.myS, end = this.myS / L.length, aim = Math.sin(this.stepT / (7 + i * 2.6) + i * 2.1) * 17 - i * 5 + (end > 0.75 ? (0.75 - end) * 150 : 4), off = aim - gap;
      const k = THREE.MathUtils.clamp(1 + off / 90, 0.5, 1.4), was = r.done;
      r.car.boost = THREE.MathUtils.clamp(k, 0.85, 1.4);
      r.step(dt, this.h.vehicles, s.rivals[i].max * k, Math.abs(gap) > 90, this.stepT > 5 ? { car: c, s: this.myS } : null); if (r.done && !was) this.won++;
    });
    const pos = this.won + 1 + this.rivals.filter((r) => !r.done && r.s > this.myS).length;
    this.ui.place(`${pos}°<small> / ${this.rivals.length + 1}</small>`);
    const g = this.gateAt(this.gate);
    if (Math.hypot(g.x - c.pos.x, g.z - c.pos.z) < 13) {
      if (this.gate >= this.gates) {
        if (this.won) { if (this.wager) this.h.cash(-this.wager, 'Gara persa'); this.fail(`Sei arrivato ${this.won + 1}°.${this.wager ? ` Hai perso ${eur(this.wager)}.` : ''}${s.lost ? ` ${s.lost}` : ''}`); }
        else { this.ui.title('Traguardo', 'Primo!', [], 2.5); this.clearFoes(false); this.ui.place(''); this.advance(); }
        return;
      }
      this.gate++; this.showGate();
    } else if (this.myS > (L.length * this.gate) / this.gates + 45) this.ui.objective('Hai saltato una colonna: torna indietro');
    else this.ui.objective(s.text);
    // tutti arrivati da un pezzo
    if (this.won >= this.rivals.length && (this.pinned += dt) > 12) { if (this.wager) this.h.cash(-this.wager, 'Gara persa'); this.fail('Sei arrivato ultimo.'); }
  }

  // ---------- scene ----------
  private sc: { s: Extract<Step, { t: 'scene' }>; at: Stop; k: number; t: number; line: number; len: number; asking: boolean; pan: number; side: number } | null = null;
  private async beginScene(s: Extract<Step, { t: 'scene' }>) {
    const run = this.run, me = this.h.car(); this.hold = true;
    await this.h.veil(() => {
      if (run !== this.run) return;
      if (this.chasers.length || this.hunt) this.clearFoes(true); // arrivati con loro alle spalle: vale lo stesso
      if (s.hour !== undefined) this.h.env.hour = s.hour;
      let at: Stop;
      if (s.at === 'auto') at = { x: me!.pos.x, z: me!.pos.z, h: me!.heading };
      else { at = this.m!.stops[s.at]; if (me && me === this.car) { this.sweep(at.x, at.z); me.place(at.x, at.z, at.h); } }
      if (me) me.vel.set(0, 0);
      this.h.cine(true); this.ui.clear(); this.ui.scene(true);
      this.sc = { s, at, k: -1, t: 0, line: 0, len: 0, asking: false, pan: 0, side: 1 };
      if (s.at === 'auto') this.sc.side = this.clearSide(at);
      this.nextShot();
    });
    if (run === this.run) this.hold = false;
  }
  /** lato da cui l'auto si vede senza muri in mezzo */
  private clearSide(at: Stop) {
    const hit = (k: number) => { const q = local(at, 4 * k, 3); return Math.min(1, ...this.h.world.buildingsNear(at.x, at.z, 6).map((p) => segmentHitsPoly(at.x, at.z, q.x, q.z, p))); };
    return hit(1) >= hit(-1) ? 1 : -1;
  }
  private act(a: Act) {
    const S = this.sc!.at, me = this.h.me;
    if (a[0] === 'off') { this.offActor(a[1]); return; }
    if (a[0] === 'sit') { this.seat(a[1], a[2], a[3]); return; }
    if (a[0] === 'uncar') { const c = this.cars.get(a[1]); if (c) { this.cars.delete(a[1]); this.h.vehicles.remove(c); } return; }
    if (a[0] === 'car') {
      const q = local(S, a[2], a[3]), c = this.cars.get(a[1]);
      if (c) c.place(q.x, q.z, S.h + a[4]); else this.cars.set(a[1], this.spawnCar(this.m!, a[1], q.x, q.z, S.h + a[4]));
      return;
    }
    if (a[1] === ME) {
      if (a[0] === 'put') { const q = local(S, a[2], a[3]); if (this.h.car()) this.h.onFoot(q.x, q.z, S.h + a[4]); else me.place(q.x, q.z, S.h + a[4]); this.myWalk = null; }
      else if (a[0] === 'walk') { const q = local(S, a[2], a[3]); this.myWalk = { ...q, v: a[4], h: a[5] === undefined ? null : S.h + a[5] }; }
      else { const o = this.cast.get(a[2]); if (o) me.heading = Math.atan2(o.pos.x - me.pos.x, o.pos.z - me.pos.z); }
      return;
    }
    const p = this.actor(a[1]); if (!p) return;
    if (a[0] === 'put') {
      const q = local(S, a[2], a[3]);
      if (this.riders.delete(a[1])) this.h.people.alight(p, q.x, q.z, S.h + a[4]); else p.place(q.x, q.z, S.h + a[4]);
      p.goal = null; p.speed = 0;
    } else if (a[0] === 'walk') { const q = local(S, a[2], a[3]); p.goal = { x: q.x, z: q.z, v: a[4], h: a[5] === undefined ? undefined : S.h + a[5] }; }
    else { const o = a[2] === ME ? me : this.cast.get(a[2]); if (o) p.goal = { x: p.pos.x, z: p.pos.z, v: 0, h: Math.atan2(o.pos.x - p.pos.x, o.pos.z - p.pos.z) }; }
  }
  private myWalk: { x: number; z: number; v: number; h: number | null } | null = null;
  private nextShot() {
    const q = this.sc!; q.k++;
    const sh = q.s.shots[q.k];
    if (!sh) { void this.closeScene(); return; }
    q.t = 0; q.line = -1; q.pan = 0; q.len = sh.lines?.length ? 0 : sh.s ?? 2.5;
    for (const a of sh.do ?? []) this.act(a);
    this.ui.big(sh.big ?? null); this.nextLine();
  }
  private nextLine() {
    const q = this.sc!, sh = q.s.shots[q.k]; q.line++;
    if (!sh.lines?.length) { this.ui.say('', ''); return; }
    const l = sh.lines[q.line];
    for (const [k, p] of this.cast) p.pose = l && l[0] === k ? 'Idle_Talking_Loop' : null;
    if (l) { this.ui.say(this.name(l[0]), l[1]); q.len = q.t + readTime(l[1]) + 0.35; return; }
    if (q.t < (sh.s ?? 0)) { q.len = sh.s!; this.ui.say('', ''); return; }
    this.nextShot();
  }
  private next() { const q = this.sc; if (q && !q.asking && !this.hold && q.t > 0.25) this.nextLineOrShot(); }
  private nextLineOrShot() { const q = this.sc!, sh = q.s.shots[q.k]; if (sh.lines && q.line < sh.lines.length) this.nextLine(); else this.nextShot(); }
  /** salta tutta la scena: le cose che dovevano succedere succedono lo stesso */
  private skipAll() {
    const q = this.sc; if (!q || q.asking || this.hold) return;
    while (q.k + 1 < q.s.shots.length) { q.k++; for (const a of q.s.shots[q.k].do ?? []) this.act(a); }
    for (const p of this.cast.values()) if (p.goal && p.goal.v) { p.pos.x = p.goal.x; p.pos.z = p.goal.z; }
    void this.closeScene();
  }
  private async closeScene() {
    const q = this.sc!, run = this.run; if (q.asking) return;
    q.asking = true; this.ui.say('', ''); this.ui.big(null);
    if (q.s.choice) {
      const o = await this.ui.choose(q.s.choice.ask, q.s.choice.options, this.h.me.money);
      if (run !== this.run) return;
      this.flags.add(o.set); if (o.pay) this.h.cash(-o.pay, q.s.choice.ask.length < 40 ? q.s.choice.ask : this.m!.titolo); if (/^punta/.test(o.set)) this.wager = o.min ?? 0;
    }
    this.hold = true;
    await this.h.veil(() => { if (run === this.run) { this.endScene(); this.aboard(); } });
    if (run !== this.run) return;
    this.hold = false; this.advance();
  }
  private endScene() {
    if (!this.sc) return;
    this.sc = null; this.myWalk = null; this.ui.scene(false); this.ui.say('', '');
    for (const p of this.cast.values()) { p.pose = null; }
    this.h.cine(false);
  }
  private scene(dt: number) {
    const q = this.sc!, me = this.h.me; q.t += dt; q.pan += dt;
    if (!this.h.car()) {
      const w = this.myWalk; let v = 0;
      if (w) { const d = Math.hypot(w.x - me.pos.x, w.z - me.pos.z); if (d > 0.25) { v = w.v; const a = Math.atan2(w.x - me.pos.x, w.z - me.pos.z) - me.heading; me.heading += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 8); } else { if (w.h !== null) me.heading = w.h; this.myWalk = null; } }
      me.stroll(dt, v);
    }
    if (!q.asking && !this.hold && q.t > q.len) this.nextLineOrShot();
  }
  private to = new THREE.Vector3(); private cam = new THREE.Vector3();
  /** dopo la telecamera normale: durante una scena decide l'inquadratura */
  camera(cam: THREE.PerspectiveCamera) {
    const q = this.sc; if (!q) return;
    const sh: Shot = q.s.shots[Math.max(0, Math.min(q.k, q.s.shots.length - 1))], k = sh.c2 ? 1 - Math.exp(-q.pan * 0.35) : 0, S = q.at, e = sh.c2 ?? sh.c;
    const v = (i: 0 | 1 | 2) => sh.c[i] + (e[i] - sh.c[i]) * k, p = local(S, v(0) * q.side, v(2));
    this.cam.set(p.x, v(1), p.z);
    if (typeof sh.l === 'string') {
      const o = sh.l === ME ? this.h.me.pos : this.cars.get(sh.l)?.pos ?? this.cast.get(sh.l)?.pos;
      if (o) this.to.set(o.x, this.cars.has(sh.l) ? 0.7 : 1.42, o.z);
    } else { const l = local(S, sh.l[0] * q.side, sh.l[2]); this.to.set(l.x, sh.l[1], l.z); }
    cam.position.copy(this.cam); cam.lookAt(this.to);
  }
}
