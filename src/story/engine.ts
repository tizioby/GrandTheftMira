// Motore delle missioni: legge public/missions/<id>.json e fa un passo alla volta (scene, guida, inseguimenti, gare, scelte).
// Parla col gioco solo tramite `MissionHost` (in main.ts). Missioni finite in `gtm-storia` (progress.ts).
import { REST_MIN } from './progress';
import * as THREE from 'three';
import { Car } from '../vehicle/car';
import { modelById } from '../vehicle/models';
import { Hunt } from '../npc/hunt';
import { Geese } from '../npc/geese';
import { Watch } from '../npc/watch';
import { hidden } from '../npc/sight';
import { Lens } from '../ui/lens';
import { Bales, thing, type Prop } from './things';
import { Chaser, Line, Racer, smooth, type P2 } from '../vehicle/racer';
import { taxiSign } from '../npc/rides';
import { findDrive } from '../world/route';
import { MissionUi, eur, readTime } from '../ui/mission';
import { local, type Act, type Chase, type Entry, type LineOf, type Mission, type Pic, type Point, type Shot, type Step, type Stop } from './mission';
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
  give(model: string, paint: number, at: Stop, mine: Car | null): boolean;
  /** Nicolò la tiene da parte, o non più */
  hold(model: string, paint: number): void; drop(model: string): void;
  /** comincia o finisce una scena: interfaccia spenta, armi via */
  cine(on: boolean): void;
  /** gira la visuale verso (x, z) */
  lookAt(x: number, z: number): void;
  /** direzione della visuale */
  view(): { yaw: number; pitch: number };
  /** copia (ridotta) del prossimo fotogramma disegnato */
  shoot(done: (img: string) => void): void;
  /** pugno preso da Santiago */
  hurt(n: number): void;
}
const BASE = import.meta.env.BASE_URL, ME = 'santiago', CLEAR = 7;
type Drive = Extract<Step, { t: 'drive' }>;
type Of<K extends Step['t']> = Extract<Step, { t: K }>;
/** passi a piedi con la scena pronta attorno */
type OnFoot = Of<'photo' | 'spy' | 'take' | 'brawl'>;
const staged = (s?: Step): s is OnFoot => !!s && 'stage' in s;
/** foto da prima pagina, scattata dal giocatore */
const FRONT = 'gtm-prima';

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
  get blips() {
    const o = this.hunt?.units.map((u) => ({ x: u.car.pos.x, z: u.car.pos.z, car: true, foe: true })) ?? [];
    if (this.tail) o.push({ x: this.tail.car.pos.x, z: this.tail.car.pos.z, car: true, foe: true });
    if (this.m && !this.sc) for (const p of [...(this.watch?.people ?? []), ...this.thugs.map((t) => t.p)]) if (p.alive && !p.beaten) o.push({ x: p.pos.x, z: p.pos.z, car: false, foe: true });
    return o;
  }
  /** oggetto da trovare, oche e balle del passo in corso */
  private clue: THREE.Mesh | null = null;
  private geese: Geese | null = null;
  private bales: Bales | null = null;
  /** zona da frugare, sulla minimappa */
  get area() { const s = this.m?.steps[this.i]; return s?.t === 'find' && !this.sc ? { x: s.zone[0], z: s.zone[1], r: s.zone[2], hot: false } : null; }
  // ---- foto, guardie, oggetti, rissa, pedinamento
  private lens: Lens;
  private watch: Watch | null = null;
  private props = new Map<string, THREE.Mesh>();
  private busta: THREE.Mesh | null = null;
  private pack: { k: Prop; mesh: THREE.Mesh } | null = null;
  private pic = 0; private shot = -1; private ear = 0; private lineT = 0;
  private thugs: { p: Person; hp: number; cool: number; t: number }[] = [];
  private tail: { car: Car; racer: Racer | null; line: Line; lost: number } | null = null;
  private cover = 100;
  /** quanto le guardie hanno notato Santiago (0..1) */
  get notice() { return this.watch?.level ?? 0; }
  /** occhio nel mirino: la visuale gira più piano */
  get zooming() { return this.lens.open; }
  /** a pugni con qualcuno della missione: la polizia non si mette in mezzo */
  get brawling() { return !!this.thugs.length; }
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
    this.lens = new Lens(touch); this.lens.onShoot = () => this.shootPic(); this.lens.onClose = () => this.lower();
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
  /** disponibili adesso: la prima non finita di ogni personaggio, 10 minuti dopo la sua ultima */
  get open() { return this.list.filter((e) => !this.h.story.has(e.id) && this.h.story.has(e.dopo) && this.h.story.rested(e.da)); }
  private shown = '';
  private marks() { const o = this.m ? [] : this.open; this.shown = o.map((e) => e.id).join(); this.h.map.setSides(o); }
  private fetch(id: string) { let p = this.data.get(id); if (!p) this.data.set(id, (p = fetch(`${BASE}missions/${id}.json`).then((r) => r.json() as Promise<Mission>))); p.catch(() => this.data.delete(id)); return p; }
  private wait(px: number, pz: number) {
    const g = this.giver;
    if (g) {
      const d = Math.hypot(g.e.x - px, g.e.z - pz);
      if (d > 130 || (d > 60 && this.open.some((e) => e !== this.quiet && Math.hypot(e.x - px, e.z - pz) < d - 25))) { this.dropGiver(true); return; }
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
    const s = this.m?.steps[this.i];
    if (staged(s) && !this.hold && !this.sc && !this.h.car()) {
      if (s.t === 'photo') {
        if (this.lens.open) return { label: 'Scatta', run: () => this.shootPic() };
        const o = this.shot < 0 ? this.spotOf(s.pics[this.pic]?.who[0]) : null;
        if (o && Math.hypot(o.x - p.x, o.z - p.z) < 70 && !this.h.vehicles.nearestCar(p.x, p.z, 2.2)) return { label: 'Fotocamera', run: () => { this.h.lookAt(o.x, o.z); this.lens.show(true); this.h.me.root.visible = false; } };
      }
      const k = s.t === 'take' ? this.props.get(s.prop) : null;
      if (k && Math.hypot(k.position.x - p.x, k.position.z - p.z) < 2) return { label: s.t === 'take' ? s.label : '', run: () => this.advance() };
    }
    if (this.m || !g?.p || g.hurt || Math.hypot(g.p.pos.x - p.x, g.p.pos.z - p.z) > 2.8) return null;
    return { label: 'Parla', run: () => { if (this.h.police.stars) this.h.toast('Prima semina la polizia'); else void this.start(g.e.id); } };
  }
  /** auto della missione: su rivali e inseguitori non si sale */
  refuses(c: Car) { return this.foes.includes(c) || c === this.tail?.car; }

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
    for (const car of this.foes) { car.boost = 1; if (car.owned) car.controlled = car.keep = false; else if (gone) this.h.vehicles.remove(car); else { car.controlled = false; car.keep = false; this.h.vehicles.adopt(car); } }
    this.rivals = []; this.chasers = []; this.hunt = null; this.bales?.dispose(); this.bales = null; this.chaseOn = false; this.line = null;
  }
  private clearThings() { this.clue?.removeFromParent(); this.clue = null; this.geese?.dispose(); this.geese = null; }
  /** mette giù la macchina fotografica */
  private lower() { if (this.lens.open) { this.lens.show(false); this.h.me.root.visible = true; } }
  private clearStage() { this.lower(); this.watch = null; this.thugs = []; this.busta?.removeFromParent(); this.busta = null; for (const p of this.cast.values()) { p.offer = 0; p.fists = false; } }
  private clearProps() { for (const p of this.props.values()) p.removeFromParent(); this.props.clear(); this.pack?.mesh.removeFromParent(); this.pack = null; }
  /** l'auto pedinata resta fra quelle della missione, ferma */
  private endTail() { const t = this.tail; if (!t) return; this.tail = null; t.car.controlled = false; t.car.vel.set(0, 0); }
  private clearPen() { this.pens?.dispose(); this.pens = null; }
  private stop(gone: boolean) {
    this.run++; this.hold = false; this.endScene(); this.clearFoes(gone); this.clearThings(); this.clearPen(); this.clearStage(); this.clearProps(); this.endTail();
    for (const k of [...this.cast.keys()]) this.offActor(k, gone || this.riders.has(k));
    for (const c of this.cars.values()) if (c !== this.h.car() && gone && !c.owned) this.h.vehicles.remove(c); else c.keep = false;
    this.cars.clear(); this.riders.clear(); this.m = null; this.talk = null; this.clock = null; this.wheel = ''; this.clearOnly();
    this.beacon.at(null); this.h.map.clearWaypoint(); this.ui.clear(); this.marks();
  }
  private leave() { this.quiet = this.list.find((e) => e.id === this.m?.id) ?? null; this.stop(false); }
  abort() { if (this.m) { this.leave(); this.h.toast('Missione abbandonata'); } }
  /** le auto esclusive delle missioni non restano in giro: o sono di Santiago, o spariscono */
  private clearOnly() {
    for (const c of [...this.h.vehicles.cars]) if (c.model.only && !c.owned) {
      if (c === this.h.car()) { const p = c.exitPoint(1); this.h.onFoot(p.x, p.z, c.heading); }
      this.h.vehicles.remove(c);
    }
  }
  private async finish() {
    const m = this.m!, P = m.pay, rows: [string, string][] = [];
    let n = P.base; for (const [k, v] of Object.entries(P.if ?? {})) if (this.flags.has(k)) n += v;
    if (P.byMeter) n += Math.round((P.byMeter * this.meter) / 1000) * 10;
    if (P.perfect && this.meter >= 99.5) { n += P.perfect; rows.push(['Senza un graffio', eur(P.perfect)]); }
    if (this.wager) { n += this.wager * m.steps.reduce((k, s) => k + (s.t === 'race' ? s.rivals.length : 0), 0); rows.push(['Puntata', eur(this.wager)]); }
    if (n) { this.h.cash(n, m.titolo); rows.push(['Guadagno', eur(n)]); }
    const g = m.gift;
    if (g?.k === 'nota') rows.push(['In più', g.text]);
    let ask = false;
    if (g?.k === 'auto' && (!g.if || this.flags.has(g.if))) {
      const mine = this.h.vehicles.cars.find((c) => c.model.id === g.model && !c.owned) ?? null;
      const last = mine ?? this.cars.get(this.wheel), s = last ? { x: last.pos.x, z: last.pos.z, h: last.heading } : Object.values(m.stops)[0];
      if (this.h.give(g.model, g.paint, s, mine)) rows.push(['Regalo', g.text]);
      // senza posto: intanto la prende Nicolò (così non si perde nemmeno chiudendo il gioco), poi si sceglie
      else { ask = true; this.h.hold(g.model, g.paint); }
    }
    const end = Object.entries(m.end).find(([k]) => this.flags.has(k))?.[1] ?? m.end.sempre;
    this.h.story.finish(m.id, m.da); this.stop(false);
    if (this.list.some((e) => e.da === m.da && !this.h.story.has(e.id))) rows.push(['Prossimo lavoro', `${m.cast[m.da].n}, fra ${REST_MIN} minuti`]);
    if (ask && g?.k === 'auto') {
      const run = this.run, o = await this.ui.choose(`${g.text}: non hai posto dove metterla`, [{ label: 'Falla tenere a Nicolò', sub: 'non la usi finché non compri un garage: poi la trovi lì', set: 'tieni' }, { label: 'Vendila', sub: eur(g.cash), set: 'vendi' }], Infinity);
      if (o.set === 'vendi') { this.h.drop(g.model); this.h.cash(g.cash, 'Regalo venduto'); rows.push(['Regalo venduto', eur(g.cash)]); } else rows.push(['Da Nicolò', g.text]);
      if (run !== this.run) return;
    }
    this.ui.title(end ?? 'Missione compiuta', m.titolo, rows.length ? rows : [['Guadagno', 'niente']], 7);
  }
  /** persa: si riprende dall'ultimo punto, o si lascia */
  fail(why: string) {
    const m = this.m; if (!m || this.failing) return;
    this.failing = true; this.hold = true; this.talk = null; this.lower(); this.watch = null; this.endScene(); this.ui.clear(); this.h.map.clearWaypoint(); this.beacon.at(null);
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
    this.hold = true; this.clearFoes(true); this.clearThings(); this.clearPen(); this.clearStage(); this.clearProps(); this.endTail();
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
    let s = m.steps[k]; if (!s || s.t === 'scene' || staged(s)) return;
    const walk = s.t === 'enter'; if (walk) s = m.steps[k + 1];
    const cp = s?.cp; if (!cp?.car || !this.cars.has(cp.car)) return;
    if (!walk && this.h.car() !== this.cars.get(cp.car)) { this.wheel = cp.car; this.h.drive(this.cars.get(cp.car)!); }
    for (const [r, w] of cp.riders ?? []) if (!this.riders.has(r)) this.seat(r, cp.car, w);
  }
  private advance() {
    const m = this.m!; this.i++;
    while (this.i < m.steps.length && !this.ok(m.steps[this.i])) this.i++;
    if (this.i >= m.steps.length) { void this.finish(); return; }
    this.enter();
  }
  private enter() {
    const m = this.m!, s = m.steps[this.i], c = this.h.car();
    this.stepT = this.gone = this.pinned = this.away = 0; this.trail = []; this.hits = c?.hits ?? 0; if (c) this.vel.copy(c.vel);
    if (s.cp) this.meterCp = Math.max(m.meter?.k === 'calma' ? 60 : 0, this.meter);
    // le scene fermano l'orologio senza azzerarlo
    if (s.t !== 'scene' && !(s.t === 'drive' && s.sameTime)) this.clock = (s.t === 'drive' || s.t === 'geese') && s.time ? s.time : null;
    this.clearThings(); this.clearStage(); this.endTail(); this.carry(s);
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
    if (staged(s)) this.beginStage(s);
    if (s.t === 'tail') void this.beginTail(s);
    if (s.t === 'geese') { const [x, z, h] = s.pen; this.geese = new Geese(s.at, { x, z }, h); this.root.add(this.geese.root); this.beacon.at({ x, z }, 4.4, 3.4); this.h.map.waypoint = { x, z, label: 'Recinto' }; }
  }
  private goal(q: Stop) { const p = (this.h.car() ?? this.h.me).pos; this.beacon.at(q, 3, 2.6); void this.h.map.setWaypoint(q.x, q.z, 'Missione', p.x, p.z); }

  /** ogni fotogramma, prima che si muovano auto e passanti */
  update(dt: number, inside: boolean) {
    this.ui.tick(dt); this.beacon.tick(dt);
    const here = (this.h.car() ?? this.h.me).pos;
    if (!this.m) { if (this.open.map((e) => e.id).join() !== this.shown) this.marks(); if (!inside && this.h.free()) this.wait(here.x, here.z); if (this.giver?.p && !this.giver.hurt && this.giver.p.alive) this.beacon.at(this.giver.p.pos, 0.8, 2.3); else this.beacon.at(null); return; }
    if (this.m.steps[this.i]?.t === 'geese') this.h.vehicles.maxTraffic = 7;
    if (this.m.steps[this.i]?.t === 'race') this.h.vehicles.maxTraffic = 2; // strada quasi vuota (police.ts lo rimette a posto da solo)
    this.lens.tick(dt); this.pens?.update(dt, null, []); this.bales?.update(dt, this.h.vehicles.cars);
    for (const [k] of this.riders) this.cast.get(k)?.ride(dt);
    if (this.sc) { this.scene(dt); return; }
    if (this.hold) return;
    if (this.h.dead()) { this.fail(this.h.me.health <= 0 ? 'Ci hai lasciato la pelle.' : 'Ti hanno arrestato.'); return; }
    // chi è rimasto indietro sparisce quando non lo si vede più
    const now = this.m.steps[this.i];
    for (const [k, p] of this.cast) if (!this.riders.has(k) && Math.hypot(p.pos.x - here.x, p.pos.z - here.z) > (staged(now) ? 320 : 110)) this.offActor(k);
    for (const [k, p] of this.cast) if (!p.alive || (p.hp < 100 && !p.fists && !p.beaten)) {
      if (now.t === 'brawl') { this.fail('Bastavano i pugni.'); return; }
      if (staged(now)) { this.fail('Dovevi passare inosservato.'); return; }
      this.fail(`Così ${this.name(k)} non arriva da nessuna parte.`); return; }
    const s = this.m.steps[this.i]; this.stepT += dt;
    this.speak(dt);
    // finché bisogna seminare qualcuno per forza, il tempo non corre
    if (this.clock !== null) { if (!(this.chaseOn && s.t === 'drive' && s.chase?.must)) this.clock -= dt; this.ui.time(this.clock); if (this.clock <= 0) { this.fail((s.t === 'drive' || s.t === 'geese') && s.late ? s.late : 'Tempo scaduto.'); return; } } else this.ui.time(null);
    if (s.t === 'enter') { this.entering(s); return; }
    if (s.t === 'find') { if (!inside) this.seek(s, here); return; }
    if (s.t === 'geese') { this.herd(dt, s, here); return; }
    if (staged(s)) { if (!inside) this.onFoot(dt, s); return; }
    if (inside || !this.driving(dt, s)) return;
    if (!this.measure(dt)) return;
    const c = this.h.car()!;
    if (s.t === 'drive') this.driveStep(dt, s, c);
    else if (s.t === 'pull') { if (Math.abs(c.speed) < 0.8 && this.stepT > 1) this.advance(); }
    else if (s.t === 'lose') { if (this.chase(dt, s.chase, c)) this.advance(); }
    else if (s.t === 'race') this.race(dt, c, s);
    else if (s.t === 'tail') this.follows(dt, s, c);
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
    if (!M || (M.who && !this.riders.has(M.who)) || (M.car && M.car !== this.wheel) || (M.cargo && !this.pack)) { this.ui.meter(null); return true; }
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

  // ---------- foto, ascolto, furti e risse, a piedi ----------
  /** oggetto portato: in braccio a piedi, sul tetto in auto; nelle scene lo mette la scena */
  private carry(s: Step) {
    this.pack?.mesh.removeFromParent(); this.pack = null; if (!s.cargo || s.t === 'scene') return;
    const mesh = thing(s.cargo), c = s.t === 'enter' ? null : this.car; this.pack = { k: s.cargo, mesh };
    for (const [k, p] of this.props) if (p.name === s.cargo) { p.removeFromParent(); this.props.delete(k); }
    if (c) { c.root.add(mesh); mesh.rotation.set(-Math.PI / 2, 0, 0); mesh.position.set(0, c.model.spec.H + 0.24, c.model.L / 2 - (c.model.roof[0] + c.model.roof[1]) / 2 + 0.6); }
    else { this.h.me.root.add(mesh); mesh.rotation.set(0, 0, Math.PI / 2); mesh.position.set(0.6, 1.1, 0.42); }
  }
  private beginStage(s: OnFoot) {
    const S = this.m!.stops[s.at];
    for (const a of s.stage) this.act(a, S);
    this.pic = 0; this.shot = -1; this.ear = 0; this.lineT = 0;
    const g = (s.guards ?? []).flatMap((q) => { const p = this.actor(q.who); return p ? [{ p, path: q.path.map(([a, f]) => local(S, a, f)) }] : []; });
    if (g.length) this.watch = new Watch(g, s.sight ?? 20);
    if (s.t === 'brawl') this.thugs = s.who.flatMap((k, i) => { const p = this.actor(k); if (p) p.fists = true; return p ? [{ p, hp: p.hp, cool: 1 + i * 0.7, t: -1 }] : []; });
    if (s.t === 'photo') for (const k of new Set(s.pics.flatMap((q) => q.who))) { const p = this.cast.get(k); if (p) p.pose = 'Idle_Talking_Loop'; }
    this.goal({ x: S.x, z: S.z, h: 0 }); this.beacon.at(null);
  }
  private onFoot(dt: number, s: OnFoot) {
    const me = this.h.me, c = this.h.car(), here = (c ?? me).pos;
    if (c) this.lower();
    if (this.shot < 0 && this.watch?.update(dt, this.h.world, here, { low: !c && me.crouching, speed: c ? 6 : me.speed })) { this.fail(s.seen ?? 'Ti hanno visto.'); return; }
    if (s.t === 'photo') this.photo(dt, s);
    else if (s.t === 'spy') this.listen(dt, s, here);
    else if (s.t === 'take') { const k = this.props.get(s.prop); if (k) this.beacon.at(k.position, 0.7, 2.1); }
    else this.brawl(dt, s);
  }
  /** centro di una cosa da fotografare */
  private spotOf(k?: string) {
    if (!k) return null; const p = this.cast.get(k), c = this.cars.get(k), o = this.props.get(k);
    return p ? { x: p.pos.x, y: 1.25, z: p.pos.z, skip: undefined } : c ? { x: c.pos.x, y: 0.8, z: c.pos.z, skip: c.rect } : o ? { x: o.position.x, y: 0.5, z: o.position.z, skip: undefined } : null;
  }
  private eyeCam: THREE.PerspectiveCamera | null = null;
  private ndc = new THREE.Vector3();
  /** che cosa manca alla foto (vuoto: va bene) */
  private judge(q: Pic) {
    const cam = this.eyeCam, p = this.h.me.pos; if (!cam) return 'Un attimo';
    for (const k of q.who) {
      const o = this.spotOf(k); if (!o) return 'Non c\'è nessuno';
      this.ndc.set(o.x, o.y, o.z).project(cam); if (this.ndc.z > 1 || Math.abs(this.ndc.x) > 0.62 || Math.abs(this.ndc.y) > 0.72) return q.text;
      if (Math.hypot(o.x - p.x, o.z - p.z) > q.near) return 'Troppo lontano';
      if (hidden(this.h.world, p.x, p.z, o.x, o.z, 0, false, o.skip) || this.h.world.leafy(p.x, cam.position.y, p.z, o.x, o.y, o.z)) return 'C\'è qualcosa in mezzo';
    }
    const f = q.face ? this.cast.get(q.face) : null;
    if (f && (Math.sin(f.heading) * (p.x - f.pos.x) + Math.cos(f.heading) * (p.z - f.pos.z)) / (Math.hypot(p.x - f.pos.x, p.z - f.pos.z) || 1) < 0.1) return 'Di spalle non lo riconosce nessuno';
    if (q.swap && !this.busta) return 'Aspetta il momento giusto';
    return '';
  }
  private photo(dt: number, s: Of<'photo'>) {
    if (this.shot >= 0) { // la foto è venuta: un attimo per guardarla
      if ((this.shot += dt) < 1.5) return;
      this.shot = -1; if (++this.pic >= s.pics.length) { this.advance(); return; }
    }
    const q = s.pics[this.pic], w = q.swap;
    this.ui.objective(s.pics.length > 1 ? `${q.text} (${this.pic + 1}/${s.pics.length})` : q.text);
    if (w) {
      const p = this.cast.get(w.da), on = this.stepT % w.every > w.every - w.hold;
      if (p) {
        p.offer += ((on ? 1 : 0) - p.offer) * Math.min(1, dt * 7);
        if (on && p.offer > 0.8 && !this.busta) this.root.add((this.busta = thing('busta')));
        if (!on && this.busta) { this.busta.removeFromParent(); this.busta = null; }
        if (this.busta) { p.hand.getWorldPosition(this.busta.position); this.busta.position.x += Math.sin(p.heading) * 0.12; this.busta.position.z += Math.cos(p.heading) * 0.12; this.busta.rotation.y = p.heading + Math.PI / 2; }
      }
    }
    if (this.lens.open) { const no = this.judge(q); this.lens.hint(no || 'Adesso!', !no); }
  }
  private shootPic() {
    const s = this.m?.steps[this.i]; if (s?.t !== 'photo' || !this.lens.open || this.shot >= 0 || this.hold) return;
    const q = s.pics[this.pic]; this.lens.flash(); if (this.judge(q)) return;
    this.shot = 0; this.h.shoot((img) => { this.lens.print(img, q.label); if (q.save) try { localStorage.setItem(FRONT, img); } catch { /* memoria piena */ } });
  }
  /** visuale dal mirino */
  private through(cam: THREE.PerspectiveCamera) {
    const { yaw, pitch } = this.h.view(), p = this.h.me.pos, y = (this.h.me.crouching ? 1.05 : 1.62), k = Math.cos(pitch);
    cam.position.set(p.x, y, p.z); cam.lookAt(p.x - Math.sin(yaw) * k, y - Math.sin(pitch), p.z - Math.cos(yaw) * k);
    cam.fov = 26; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.eyeCam = cam;
  }
  private listen(dt: number, s: Of<'spy'>, p: P2) {
    const o = this.cast.get(s.who); if (!o) return;
    const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z), ok = d < s.near;
    this.ui.objective(ok ? 'Resta qui e ascolta' : s.text); this.ui.place(ok || d > 60 ? '' : `<small>${Math.round(d)} m: non si sente${d < s.near * 2 ? ' bene' : ''}</small>`);
    if (!ok) { if (this.lineT > 0) { this.lineT = 0; this.ear = Math.max(0, this.ear - 1); this.ui.say('', ''); } return; }
    this.talk = null; if ((this.lineT -= dt) > 0) return;
    const l = s.lines[this.ear++]; if (!l) { this.ui.place(''); this.advance(); return; }
    for (const [k, q] of this.cast) q.pose = k === l[0] ? 'Idle_Talking_Loop' : null;
    this.ui.say(this.name(l[0]), l[1]); this.lineT = readTime(l[1]) + 0.4;
  }
  private brawl(dt: number, s: Of<'brawl'>) {
    const me = this.h.me, up = this.thugs.filter((t) => !t.p.beaten);
    this.ui.place(`${this.thugs.length - up.length}<small> / ${this.thugs.length}</small>`);
    if (!up.length) { this.ui.place(''); this.thugs = []; this.advance(); return; }
    if (this.h.car()) { this.ui.objective('Scendi: a mani nude'); return; }
    this.ui.objective(s.text);
    up.forEach((t, i) => {
      const p = t.p, dx = me.pos.x - p.pos.x, dz = me.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 0.01, h = Math.atan2(dx, dz);
      if (p.hp < t.hp) { t.hp = p.hp; t.cool = Math.max(t.cool, 0.7); t.t = -1; }
      t.cool -= dt;
      // ognuno arriva da un lato suo, così non si pestano i piedi
      const a = h + Math.PI + (i % 2 ? 0.75 : -0.75) * Math.min(1, d / 4) * (up.length > 1 ? 1 : 0), q = { x: me.pos.x + Math.sin(a) * 0.95, z: me.pos.z + Math.cos(a) * 0.95 };
      p.goal = d > 1.25 ? { ...q, v: d > 5 ? 4 : 2.6 } : { x: p.pos.x, z: p.pos.z, v: 0, h };
      if (t.t >= 0) { t.t += dt; if (t.t > 0.2) { t.t = -1; if (d < 1.6) this.h.hurt(7); } }
      else if (d < 1.35 && t.cool <= 0) { p.jab = 0.4; t.t = 0; t.cool = 1.3 + Math.random() * 0.9; }
    });
  }

  // ---------- pedinamento ----------
  private async beginTail(s: Of<'tail'>) {
    const m = this.m!, run = this.run, S = m.stops[s.from[0]], q = local(S, s.from[1], s.from[2]), to = m.stops[s.to]; this.hold = true; this.cover = 100;
    let c = this.cars.get(s.car); if (!c) this.cars.set(s.car, (c = this.spawnCar(m, s.car, q.x, q.z, S.h))); else c.place(q.x, q.z, S.h);
    const r = await findDrive(q, to).catch(() => null);
    if (run !== this.run) return;
    this.hold = false; if (!r) { this.fail('Il percorso non si carica: riprova con la rete.'); return; }
    const p = r.p.map(([x, z]) => ({ x, z })), a = Math.sin(S.h), b = Math.cos(S.h);
    while (p.length > 2 && (p[0].x - q.x) * a + (p[0].z - q.z) * b < 12) p.shift();
    if (s.path) while (p.length > 2 && Math.hypot(p[p.length - 1].x - s.path[0][0], p[p.length - 1].z - s.path[0][1]) < 8) p.pop();
    const line = new Line(smooth([{ x: q.x, z: q.z }, { x: q.x + a * 8, z: q.z + b * 8 }, ...p, ...(s.path ?? []).map(([x, z]) => ({ x, z }))]));
    c.controlled = c.keep = true; this.tail = { car: c, line, racer: new Racer(c, line, 1.7), lost: 0 }; this.stepT = 0;
  }
  private follows(dt: number, s: Of<'tail'>, me: Car) {
    const T = this.tail; if (!T) return;
    const c = T.car, d = Math.hypot(c.pos.x - me.pos.x, c.pos.z - me.pos.z), r = T.racer!, left = T.line.length - r.s;
    // se Santiago resta indietro se la prende comoda; l'ultimo tratto (fuori strada) piano
    r.step(dt, this.h.vehicles, this.stepT < 2 ? 0 : Math.min(s.max * (d > s.far * 0.65 ? 0.6 : 1), left < 45 ? 6 : 99), false);
    const hit = d < (c.model.L + me.model.L) / 2 + 0.6;
    this.cover = Math.max(0, Math.min(100, this.cover + (hit ? -90 : this.stepT < 6 ? 4 : d < s.near ? -14 - (s.near - d) * 1.6 : 7) * dt));
    this.ui.meter('Copertura', this.cover);
    T.lost = d > s.far ? T.lost + dt : 0;
    this.ui.place(`${Math.round(d)}<small> m${d < s.near && this.stepT > 6 ? ': troppo vicino' : d > s.far * 0.75 ? ': lo stai perdendo' : ''}</small>`);
    if (!this.cover) { this.fail(s.seen); return; }
    if (T.lost > 5) { this.fail(s.lost); return; }
    if (r.done && Math.abs(c.speed) < 1) { this.ui.place(''); this.ui.meter(null); this.advance(); }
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
    if (q.cops) this.hunt = new Hunt(this.h.world, this.h.vehicles, cops, me, q.stars);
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
    // chi assiste alla partenza sta sul marciapiede, non davanti alle auto
    for (const [k, p] of this.cast) if (!this.riders.has(k)) {
      const dx = p.pos.x - at.x, dz = p.pos.z - at.z, f = dx * a + dz * b, side = dz * a - dx * b;
      if (f > -3 && f < 45 && side > -7 && side < 2.6) { const q = local(at, 3.4, f); p.place(q.x, q.z, at.h - Math.PI / 2); p.goal = null; }
    }
    // griglia sgombra: via le auto parcheggiate davanti
    for (let f = 4; f <= 28; f += 6) for (const side of [0, -4.2]) { const q = local(at, side, f), V = this.h.vehicles; for (let k; (k = V.nearestParked(q.x, q.z, 3)); ) V.remove(V.takeParked(k.props, k.i)); }
    this.go = 4; this.showGate(); this.hold = false; this.stepT = 0;
    this.h.map.setLine(to.x, to.z, 'Traguardo', this.line.p.flatMap((q) => [q.x, q.z]));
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
      this.clearStage(); this.endTail(); this.carry(s);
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
  private act(a: Act, S: Stop = this.sc!.at) {
    const me = this.h.me;
    if (a[0] === 'prop') { const q = local(S, a[3], a[4]), m = thing(a[2]); this.props.get(a[1])?.removeFromParent(); m.position.set(q.x, 0, q.z); m.rotation.y = S.h + a[5]; this.props.set(a[1], m); this.root.add(m); return; }
    if (a[0] === 'off') { this.offActor(a[1]); return; }
    if (a[0] === 'sit') { this.seat(a[1], a[2], a[3]); return; }
    if (a[0] === 'uncar') { const c = this.cars.get(a[1]); if (c) { this.cars.delete(a[1]); this.h.vehicles.remove(c); } return; }
    if (a[0] === 'car') {
      const q = local(S, a[2], a[3]), c = this.cars.get(a[1]);
      // già lì vicino (arrivata da sola): non salta di posto
      if (c) { if (this.sc || Math.hypot(c.pos.x - q.x, c.pos.z - q.z) > 14) c.place(q.x, q.z, S.h + a[4]); } else this.cars.set(a[1], this.spawnCar(this.m!, a[1], q.x, q.z, S.h + a[4]));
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
    this.ui.big(sh.big ?? null); this.ui.page(sh.page ? { ...sh.page, img: localStorage.getItem(FRONT) ?? `${BASE}missions/prima.jpg` } : null); this.nextLine();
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
    if (this.lens.open) this.through(cam);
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
