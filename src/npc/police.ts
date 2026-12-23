// Polizia: reati, testimoni che chiamano, stelle (1-5), pattuglie che inseguono sulle strade, agenti a piedi, arresto,
// posti di blocco. C'è sempre, anche fuori dalle missioni.
// Gli agenti sono Person (people.ts) con `cop`: si colpiscono, si investono e si frugano come tutti gli altri.
// Chi non è visto da nessun agente per un po' (meglio se fuori dalla zona di ricerca) perde le stelle.
import * as THREE from 'three';
import type { ChunkManager } from '../world/chunks';
import { hidden, noticing } from './sight';
import { resolveCircle, type Collider } from '../world/collide';
import { Interior } from '../world/interior';
import type { RoadNode } from '../world/roadgraph';
import { Car } from '../vehicle/car';
import { Pilot, bump, clearRun, wrap } from '../vehicle/pilot';
import { POLICE_CAR, POLICE_VAN } from '../vehicle/models';
import { flashLights } from '../vehicle/livery';
import type { Vehicles } from '../vehicle/traffic';
import type { People, Person } from './people';

export type Crime = 'aggressione' | 'furto' | 'rapina' | 'spari' | 'omicidio' | 'agente' | 'agente ucciso';
/** stelle di ogni reato, ed entro quanti metri lo si nota (gli spari si sentono anche senza vedere) */
const CRIMES: Record<Crime, { stars: number; r: number; loud?: boolean }> = {
  aggressione: { stars: 1, r: 25 }, furto: { stars: 1, r: 25 }, rapina: { stars: 2, r: 25 }, spari: { stars: 2, r: 55, loud: true },
  omicidio: { stars: 3, r: 30 }, agente: { stars: 2, r: 60, loud: true }, 'agente ucciso': { stars: 4, r: 60, loud: true },
};
/** secondi che un testimone impiega a chiamare */
const CALL_TIME = 4;
/** rapina: probabilità che un ostaggio telefoni, dopo quanti secondi (da, a), quanto dura la chiamata (il tempo di accorgersene) */
const PHONES = 0.4, PHONE_AFTER = [4, 14], PHONE_TIME = 7;
/** per numero di stelle: pattuglie, secondi tra un arrivo e l'altro, raggio della ricerca, secondi nascosto per far perdere le tracce */
const UNITS = [0, 1, 2, 2, 3, 3], EVERY = [0, 8, 7, 6, 5, 4], SEARCH = [0, 80, 110, 140, 175, 210], HIDE = [0, 18, 26, 36, 48, 60];
/** dove compaiono le pattuglie (metri da Santiago, mai in vista), e oltre quanti metri una rimasta indietro cede il posto a una più vicina */
const NEAR = 55, FAR = 130, LEFT = 150;
/** secondi di caccia prima che comincino a calmarsi, per numero di stelle, e quanti ne servono per calmarsi del tutto */
const CALM = [0, 20, 35, 50, 70, 90], CALMING = 20;
/** tamponamenti per numero di stelle: forza massima, secondi fra un colpo e l'altro, quanto arrivano più veloci di lui (m/s) */
const RAM = [0, 2, 2.4, 3, 3.6, 4.2], RAM_EVERY = [0, 9, 7.5, 6, 5, 4], RAM_V = [0, 2, 2.5, 3.5, 4.5, 5.5];
/** pattuglie di ronda fuori dal cerchio quando lo cercano (da due stelle): quante, fin dove riconoscono Santiago, secondi per riconoscerlo, velocità */
const ROAM = [0, 0, 1, 2, 3, 3], ROAM_SEE = 35, ROAM_TIME = 1, ROAM_V = 8.5;
/** agenti a piedi tutti insieme (vincolo dell'iPhone), secondi addosso per l'arresto */
const MAX_OUT = matchMedia('(pointer: coarse)').matches ? 4 : 6, ARREST = 3;
const PISTOL = { id: 'vespa', dmg: 5, rps: 1.4 }, SMG = { id: 'sciame', dmg: 3, rps: 4 }, RIFLE = { id: 'carabina', dmg: 6, rps: 2.6 };

/** cosa fa Santiago in questo momento (lo riempie main) */
export interface Suspect {
  pos: THREE.Vector3; speed: number; car: Car | null; inside: Interior | null;
  /** non si può prendere né colpire: morto, in una dissolvenza, già arrestato */
  off: boolean; armed: boolean; swimming: boolean; outfit: string; camera: THREE.Camera; /** accovacciato */ low: boolean;
}
interface Unit {
  car: Car; van: boolean; crew: number; out: Person[]; block: boolean; age: number;
  path: { x: number; z: number }[]; pathT: number; goal: { x: number; z: number } | null;
  /** di ronda fuori dal cerchio: non sa dov'è Santiago; quanto l'ha notato (0..1) */ roam: boolean; spot: number;
  pilot: Pilot; /** punto della scia di Santiago che sta seguendo (-1: nessuno) */ trail: number; ram: number; /** tra l'auto e Santiago non c'è niente in mezzo, nemmeno acqua */ direct: boolean; lost: number; wait: number; sees: boolean; seeT: number;
}
interface Call { stars: number; t: number; /** secondi di tutta la chiamata */ max: number; /** nessuno: lo segnalano dopo che è uscito dal negozio */ who: Person | null; others: Person[]; x: number; z: number; shop: boolean; /** porta del negozio, se Santiago esce prima della chiamata */ door: { x: number; z: number } | null }

const near: number[][] = [];
/** linea libera tra due punti (muri degli edifici; banconi e tavoli coprono solo chi sta accovacciato) */
const clearLine = (w: Collider, ax: number, az: number, bx: number, bz: number, y = 0, low = false, skip?: number[]) => !hidden(w, ax, az, bx, bz, y, low, skip);

export class Police {
  stars = 0;
  /** un agente lo vede in questo momento */
  seen = false;
  /** ultimo posto in cui l'hanno visto: lì cercano */
  readonly last = new THREE.Vector2();
  /** piano dell'ultimo avvistamento (interni) */
  private lastY = 0;
  /** 0..1: quanto manca a far perdere le tracce, e all'arresto */
  get hidden() { return this.stars ? Math.min(1, this.hideT / this.need) : 0; }
  /** secondi nascosto per far perdere le tracce: da calmi ne bastano meno della metà */
  private get need() { return HIDE[this.stars] * (1 - 0.55 * this.calm); }
  /** secondi di caccia dall'ultima stella guadagnata */
  private heat = 0;
  /** 0: caccia piena, 1: si sono calmati (meno pattuglie, più lente, vedono meno lontano, non tamponano) */
  get calm() { return this.stars ? THREE.MathUtils.clamp((this.heat - CALM[this.stars]) / CALMING, 0, 1) : 0; }
  /** gara clandestina: nessuno chiama e nessuno insegue */
  truce = false;
  get arresting() { return this.arrestT / ARREST; }
  get radius() { return SEARCH[this.stars]; }
  /** 0..1: quanto chi lo cerca lo ha notato */
  notice = 0;
  private roamT = 0;
  /** testimone al telefono (si può fermare) */
  call: Call | null = null;
  onBusted?: () => void;
  onClear?: () => void;
  readonly units: Unit[] = [];
  /** agenti entrati in un negozio */
  private squad: Person[] = [];
  private hideT = 0;
  private unseenT = 99;
  private arrestT = 0;
  private spawnT = 0;
  private blockT = 12;
  private enterT = 0;
  private time = 0;
  private kills = 0;
  private copKills = 0;
  /** Santiago ha sparato o minacciato da poco: gli agenti sparano */
  private hot = 0;
  /** scia di Santiago in auto finché sanno dov'è: chi gli sta dietro passa dove è passato lui, anche fuori strada */
  private trail: { x: number; z: number }[] = [];
  /** urti dell'auto di Santiago fino al fotogramma scorso */
  private bumps = 0;
  private s!: Suspect;
  private outfit = '';
  private lastCar: Car | null = null;
  private wasInside = false;
  /** reati nel negozio che fuori non si sanno ancora: li segnala un ostaggio al telefono, se no all'uscita (0 = niente) */
  private pending = 0;
  /** secondi alla telefonata dell'ostaggio (Infinity = nessuno chiama) */
  private phoneT = Infinity;
  private phoned = false;
  private door: { x: number; z: number } | null = null;
  /** dentro un posto con l'allarme che suona */
  private alarmed = false;
  private chased = false;
  private mark: THREE.Sprite;

  constructor(private world: ChunkManager, private vehicles: Vehicles, private people: People) {
    // modelli costruiti durante il caricamento: farlo alla prima pattuglia era uno scatto di 15 ms sul PC
    for (const m of [POLICE_CAR, POLICE_VAN]) new Car(m, m.paints[0]).dispose();
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = '#ff2d95'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(new Path2D('M24 14h16v36H24zM30 44h4'));
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
    this.mark.scale.setScalar(0.34); this.mark.visible = false; this.mark.renderOrder = 5;
    people.fx.add(this.mark);
  }

  // ---------- reati ----------
  /** c'è stato un reato in (x, z): lo vede un agente (subito) o un testimone (che chiama); senza testimoni non succede niente */
  crime(kind: Crime, x: number, z: number, victim: Person | null = null) {
    if (this.truce) return;
    const C = CRIMES[kind];
    let stars = C.stars;
    if (kind === 'omicidio' && this.kills + 1 >= 5) stars = 5; // strage
    if (kind === 'omicidio') this.kills++;
    if (kind === 'agente ucciso' && ++this.copKills >= 3) stars = 5;
    if (kind === 'spari' || kind === 'agente' || kind === 'agente ucciso') this.hot = 12;
    const inside = this.s?.inside ?? null, w: Collider = inside ?? this.world, list = inside ? this.people.shop : this.people.street;
    // da accovacciati i testimoni lo notano da più vicino
    const k = this.s?.low && !C.loud ? 0.6 : 1;
    const notices = (px: number, pz: number, r: number) => Math.hypot(px - x, pz - z) < r * k && (C.loud || clearLine(w, px, pz, x, z));
    if (kind === 'agente' || kind === 'agente ucciso') return this.raise(stars, x, z);
    if (list.some((p) => p.cop && p.alive && notices(p.pos.x, p.pos.z, Math.max(45, C.r)))) return this.raise(stars, x, z);
    if (!inside && this.vehicles.cars.some((c) => c.model.police && c !== this.s?.car && (this.vehicles.isTraffic(c) || this.units.some((u) => u.car === c && u.crew)) && notices(c.pos.x, c.pos.z, Math.max(50, C.r)))) return this.raise(stars, x, z);
    // allarme già collegato con la centrale: niente telefonate
    if (inside && this.alarmed) return this.raise(stars, x, z);
    // in un negozio: ostaggi in ginocchio. A volte uno telefona (si decide una volta sola), se no si sa solo quando è uscito
    if (inside) {
      if (!this.pending && !this.phoned) { this.phoned = true; this.phoneT = Math.random() < PHONES ? PHONE_AFTER[0] + Math.random() * (PHONE_AFTER[1] - PHONE_AFTER[0]) : Infinity; }
      this.pending = Math.max(this.pending, stars);
      if (this.call?.shop) this.call.stars = this.pending;
      return;
    }
    // testimoni: i più vicini per primi; la vittima, se è viva, è il primo
    const who = list.filter((p) => p.alive && !p.cop && p.state !== 'armed' && (p === victim || notices(p.pos.x, p.pos.z, C.r)))
      .sort((a, b) => (a === victim ? -1 : b === victim ? 1 : Math.hypot(a.pos.x - x, a.pos.z - z) - Math.hypot(b.pos.x - x, b.pos.z - z)));
    if (this.call) {
      this.call.stars = Math.max(this.call.stars, stars);
      for (const p of who) if (p !== this.call.who && !this.call.others.includes(p)) this.call.others.push(p);
      return;
    }
    if (!who.length || stars <= this.stars && this.seen) return;
    this.call = { stars, t: CALL_TIME, max: CALL_TIME, who: who[0], others: who.slice(1), x, z, shop: false, door: null };
  }
  /** Santiago sale su una pattuglia in servizio: chi era dentro viene buttato fuori */
  stolen(car: Car) {
    const u = this.units.find((q) => q.car === car);
    car.controlled = false;
    if (u) for (let i = 0; u.crew > 0 && this.onFoot() < MAX_OUT; i++, u.crew--) { const p = car.exitPoint(i % 2 ? -1 : 1); u.out.push(this.people.addCop(p.x, p.z, car.heading, u.van)); }
    this.crime('agente', car.pos.x, car.pos.z);
  }
  /** allarme di una banca o gioielleria: stelle subito, e gli agenti entrano dopo tot secondi */
  alarm(stars: number, delay: number) {
    this.raise(stars, this.s.pos.x, this.s.pos.z);
    this.chased = this.alarmed = true; this.enterT = delay;
    this.endCall(); this.pending = 0;
  }
  private endCall() { if (this.call?.who) this.call.who.phoning = false; this.call = null; this.mark.visible = false; }
  /** dentro: passa il tempo e un ostaggio prende il telefono */
  private hostages(dt: number, room: Interior) {
    if (!this.pending || this.call || this.stars || this.phoneT === Infinity) return;
    this.phoneT -= dt;
    if (this.phoneT > 0) return;
    const list = this.people.kneeling(), who = list[Math.floor(Math.random() * list.length)];
    if (!who) return; // aspetta che qualcuno sia in ginocchio
    this.phoneT = Infinity;
    who.phoning = true;
    this.call = { stars: this.pending, t: PHONE_TIME, max: PHONE_TIME, who, others: [], x: who.pos.x, z: who.pos.z, shop: true, door: room.shop };
  }
  /** stelle subito (allarme, agente presente) */
  raise(stars: number, x: number, z: number) {
    if (!this.stars) { this.spawnT = Math.min(3, EVERY[stars]); this.enterT = 9; this.blockT = 12; }
    // una stella in più riaccende la caccia; un altro reato la allunga soltanto
    this.heat = stars > this.stars ? 0 : Math.max(0, this.heat - 8);
    this.stars = Math.min(5, Math.max(this.stars, stars));
    this.last.set(x, z); this.lastY = this.s.inside ? this.s.pos.y : 0;
    this.hideT = 0;
    this.unseenT = 0;
  }
  private updateCall(dt: number) {
    const c = this.call, m = this.mark;
    m.visible = false;
    if (!c) return;
    const list = c.shop ? this.people.shop : this.people.street, who = c.who, here = !!who && list.includes(who);
    if (here && !who.alive) {
      // fermato: se c'è un altro testimone vivo chiama lui
      const next = c.others.find((p) => p.alive && list.includes(p));
      if (!next) { this.call = null; return; }
      c.others.splice(c.others.indexOf(next), 1);
      c.who = next; c.t = Math.max(c.t, 2.5);
    }
    if (here && (who.state === 'hands' || who.giveT > 0)) return; // sotto tiro, o mentre dà i soldi, non telefona
    c.t -= dt;
    if (here && c.shop === !!this.s.inside && who.root.visible) { who.headPos(m.position).y += 0.42; m.visible = true; }
    if (c.t <= 0) { const at = c.shop && !this.s.inside && c.door ? c.door : !c.shop && this.s.inside ? this.s.pos : c; this.endCall(); if (c.shop) this.pending = 0; this.raise(c.stars, at.x, at.z); }
  }

  // ---------- ogni fotogramma ----------
  update(dt: number, s: Suspect) {
    this.s = s;
    this.time += dt; this.hot = Math.max(0, this.hot - dt);
    flashLights(this.time);
    if (this.truce && (this.stars || this.call)) this.clear();
    if (this.stars) this.heat += dt;
    this.updateCall(dt);
    this.notice = 0;
    this.vehicles.maxTraffic = this.stars >= 3 ? 7 : 14;
    this.people.maxStreet = this.stars >= 3 ? 4 : 8;
    if (s.inside) this.indoor(dt, s.inside); else {
      // appena uscito: lo cercano davanti alla porta (dentro valevano le misure della stanza)
      if (this.wasInside) {
        this.last.set(s.pos.x, s.pos.z);
        // uscito: adesso lo segnalano
        this.report();
      }
      this.wasInside = this.alarmed = false;
      this.outdoor(dt);
    }
    if (!this.stars) return;
    // visto da chi?
    const cops = (s.inside ? this.squad : this.units.flatMap((u) => u.out)).filter((p) => p.alive);
    for (const p of cops) this.notice = Math.max(this.notice, p.sees ? 0 : p.spot);
    this.seen = !s.off && (cops.some((p) => p.sees) || (!s.inside && this.units.some((u) => u.sees)));
    if (this.seen) { this.unseenT = 0; this.hideT = 0; this.last.set(s.pos.x, s.pos.z); this.lastY = s.pos.y; }
    else {
      this.unseenT += dt;
      // per un paio di secondi la radio dice ancora dove sta andando
      if (!s.inside && this.unseenT < 2.5) this.last.set(s.pos.x, s.pos.z);
      const out = s.inside ? 0.6 : Math.hypot(s.pos.x - this.last.x, s.pos.z - this.last.y) > this.radius ? 1 : 0.4;
      this.hideT += dt * out;
      // cambiarsi o cambiare auto senza farsi vedere aiuta
      if (s.outfit !== this.outfit && this.outfit) this.hideT += HIDE[this.stars] * 0.5;
      if (s.car && s.car !== this.lastCar && this.lastCar) this.hideT += HIDE[this.stars] * 0.35;
      if (this.alarmed) this.hideT = 0; // finché è dentro con l'allarme che suona sanno dov'è
      if (this.hideT >= this.need) { this.clear(); this.onClear?.(); }
    }
    this.outfit = s.outfit; if (s.car) this.lastCar = s.car;
    // arresto: un agente addosso e Santiago fermo (con tre stelle o più sparano e basta)
    const still = s.car ? Math.abs(s.speed) < 1.5 : s.speed < 1.2 && !s.swimming;
    const grab = s.car ? s.car.model.W / 2 + 1.7 : 1.9;
    const held = !s.off && !this.lethal && still && cops.some((p) => Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z) < grab && Math.abs(p.pos.y - s.pos.y) < 1.5);
    this.arrestT = held ? this.arrestT + dt : Math.max(0, this.arrestT - dt * 1.5);
    if (this.arrestT >= ARREST) { this.arrestT = 0; this.onBusted?.(); }
  }
  /** gli agenti sparano: da tre stelle, o da due se Santiago è armato e ha appena sparato */
  get lethal() { return this.stars >= 3 || (this.stars === 2 && (this.hot > 0 || !!this.s?.armed)); }

  /** stelle a zero: gli agenti tornano in auto e le pattuglie si mescolano al traffico */
  clear() {
    this.alarmed = false; this.stars = 0; this.hideT = this.arrestT = 0; this.seen = false; this.kills = this.copKills = 0; this.hot = this.heat = 0; this.pending = 0; this.endCall();
  }
  /** una stella in meno (l'avvocato); all'ultima non lo cercano più */
  soften() { if (this.stars > 1) { this.stars--; this.hideT = this.arrestT = 0; } else this.clear(); }
  /** via tutto subito (morte, arresto) */
  reset() {
    this.clear();
    for (const u of this.units) { for (const p of u.out) this.people.dropCop(p); if (u.car !== this.s?.car && u.car.controlled) this.vehicles.remove(u.car); }
    this.units.length = 0; this.squad.length = 0;
  }
  /** segni sulla minimappa */
  blips() {
    const out: { x: number; z: number; car: boolean }[] = [];
    if (this.stars) for (const u of this.units) { if (u.crew) out.push({ x: u.car.pos.x, z: u.car.pos.z, car: true }); for (const p of u.out) if (p.alive) out.push({ x: p.pos.x, z: p.pos.z, car: false }); }
    return out;
  }

  // ---------- nei negozi ----------
  /** uscito dal negozio: chi è rimasto dentro lo segnala */
  private report() {
    if (this.pending && this.door) { const stars = Math.max(this.pending, this.call?.stars ?? 0); this.endCall(); this.call = { stars, t: CALL_TIME, max: CALL_TIME, who: null, others: [], x: this.door.x, z: this.door.z, shop: false, door: null }; }
    this.pending = 0;
  }
  private indoor(dt: number, room: Interior) {
    if (!this.wasInside || this.door !== room.shop) {
      // da un negozio della galleria si torna nella galleria
      if (this.wasInside) { this.report(); this.alarmed = false; this.last.set(this.s.pos.x, this.s.pos.z); }
      this.wasInside = true; this.squad = []; this.chased = this.stars > 0 && this.unseenT < 3;
      this.enterT = 8;
      this.pending = 0; this.phoneT = Infinity; this.phoned = false; this.door = room.shop;
    }
    this.hostages(dt, room);
    this.squad = this.squad.filter((p) => this.people.shop.includes(p));
    // entrano se l'hanno visto entrare o se la chiamata viene da qui; a casa no
    if (this.stars && room.kind === 'shop') {
      if (!this.chased && this.unseenT < 1) { this.chased = true; this.enterT = Math.max(this.enterT, 8); }
      if (this.chased && this.squad.filter((p) => p.alive).length < Math.min(4, this.stars + 1)) {
        this.enterT -= dt;
        if (this.enterT <= 0) {
          const p = this.people.addCop(room.door.x + (Math.random() - 0.5) * 0.8, room.door.z, Math.PI, this.stars >= 5, room);
          this.squad.push(p);
          this.enterT = this.squad.length % 2 ? 0.9 : 11;
        }
      }
    }
    for (const p of this.squad) if (p.alive) this.act(p, dt, room);
  }

  // ---------- agenti a piedi ----------
  private act(p: Person, dt: number, w: Collider) {
    const s = this.s, d = Math.hypot(s.pos.x - p.pos.x, s.pos.z - p.pos.z);
    p.lookT -= dt;
    if (p.lookT <= 0) { p.lookT = 0.2 + Math.random() * 0.1; p.sees = this.look(p, w, d); }
    this.spread(p, w);
    if (!this.stars || s.off) { if (p.state === 'armed') p.holster(); p.goal = null; return; }
    const tx = p.sees ? s.pos.x : this.last.x, tz = p.sees ? s.pos.z : this.last.y;
    if (this.lethal && (p.sees || p.state === 'armed')) {
      if (p.state !== 'armed') p.draw(this.stars >= 5 ? RIFLE : this.stars >= 4 ? SMG : PISTOL, this.people.fx);
      const shot = p.fight(dt, _t.set(tx, s.car ? 1.05 : s.pos.y + (s.low ? 0.75 : 1.25), tz), s.speed, p.sees && (!s.car || this.stars >= 3), w, s.low && !s.car);
      if (shot) this.people.onShot?.(shot);
      return;
    }
    if (p.state === 'armed') p.holster();
    // di corsa verso Santiago, o a cercarlo dove l'hanno visto l'ultima volta
    if (p.sees) { const stop = s.car ? s.car.model.W / 2 + 0.9 : 1.1; p.goal = d > stop || Math.abs(s.pos.y - p.pos.y) > 1.5 && !s.car ? { x: tx, z: tz, y: s.pos.y, v: Math.min(5.3, s.speed + 0.6 + (d - stop) * 2.5) } : { x: tx, z: tz, v: 0 }; }
    else if (w instanceof Interior && w.somewhere(0)) { // prima dove l'hanno visto, poi in giro per le stanze, su tutti i piani
      const g = p.goal, there = !!g && Math.hypot(g.x - p.pos.x, g.z - p.pos.z) < 1.2 && Math.abs((g.y ?? p.pos.y) - p.pos.y) < 0.6;
      if (!g) p.goal = { x: tx, z: tz, y: this.lastY, v: 3.6 };
      else if (there || Math.random() < dt * 0.03) { const q = w.somewhere(this.lastY); if (q) p.goal = { ...q, v: 3 }; }
    } else if (!p.goal || Math.hypot(p.goal.x - p.pos.x, p.goal.z - p.pos.z) < 2 || Math.random() < dt * 0.12) {
      const a = Math.random() * 6.28, r = Math.random() * 18;
      p.goal = { x: this.last.x + Math.cos(a) * r, z: this.last.y + Math.sin(a) * r, v: 3 };
    }
  }

  /** l'agente lo vede? Chi è già inseguito si vede da ogni parte; accovacciato di nascosto serve averlo davanti, vicino, per un attimo */
  private look(p: Person, w: Collider, d: number) {
    const s = this.s;
    if (s.off || !this.stars) { p.spot = 0; return false; }
    const track = p.sees || this.unseenT < 0.6;
    if (!s.low || track) { p.spot = 0; return d < (s.low ? 28 : 45) && clearLine(w, p.pos.x, p.pos.z, s.pos.x, s.pos.z, p.pos.y, s.low); }
    const k = Math.abs(p.pos.y - s.pos.y) > 1.8 ? 0 : noticing(w, p.pos.x, p.pos.z, p.heading, s.pos.x, s.pos.z, s, 40, 3, p.pos.y);
    p.spot = k > 0 ? p.spot + 0.25 * k : Math.max(0, p.spot - 0.12);
    if (p.spot < 1) return false;
    p.spot = 0; return true;
  }

  /** non sta addosso a Santiago né ai colleghi */
  private spread(p: Person, w: Collider) {
    const s = this.s;
    let x = p.pos.x, z = p.pos.z;
    const away = (ox: number, oz: number, r: number) => { const dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz); if (d < r) { const k = d > 0.01 ? (r - d) / d : 0; x += d > 0.01 ? dx * k : r; z += dz * k; } };
    for (const q of s.inside ? this.people.shop : this.people.street) if (q !== p && q.cop && q.alive) away(q.pos.x, q.pos.z, 0.75);
    if (!s.car) away(s.pos.x, s.pos.z, 0.8);
    if (x === p.pos.x && z === p.pos.z) return;
    const r = resolveCircle(x, z, 0.3, w.obstaclesNear(x, z, 1.5, near, p.pos.y));
    if (!w.isWater(r.x, r.z)) { p.pos.x = r.x; p.pos.z = r.z; }
  }

  // ---------- pattuglie ----------
  private outdoor(dt: number) {
    const s = this.s;
    this.push();
    const end = this.trail[this.trail.length - 1];
    if (!this.stars) this.trail.length = 0;
    else if (this.unseenT < 2.5 && (!end || Math.hypot(end.x - s.pos.x, end.z - s.pos.z) > 3.5)) {
      this.trail.push({ x: s.pos.x, z: s.pos.z });
      if (this.trail.length > 90) { this.trail.shift(); for (const u of this.units) u.trail = Math.max(-1, u.trail - 1); }
    }
    for (let i = this.units.length - 1; i >= 0; i--) if (!this.drive(this.units[i], dt)) this.units.splice(i, 1);
    if (!this.stars || s.off) return;
    this.patrols(dt);
    const active = this.units.filter((u) => !u.block && !u.roam && u.crew + u.out.filter((p) => p.alive).length > 0).length;
    this.spawnT -= dt;
    if (active < Math.max(1, UNITS[this.stars] - Math.round(this.calm)) && this.spawnT <= 0) this.spawnT = this.deploy() ? EVERY[this.stars] * (1 + 2 * this.calm) : 0.2;
    this.blockT -= dt;
    if (this.stars >= 4 && s.car && s.speed > 10 && this.blockT <= 0 && !this.units.some((u) => u.block)) this.blockT = this.roadblock() ? 25 : 1.5;
  }
  /** mentre lo cercano, da due stelle, qualche pattuglia gira anche fuori dal cerchio: non sa dov'è, ma se lo incrocia lo riconosce */
  private patrols(dt: number) {
    this.roamT -= dt;
    if (this.seen || this.unseenT < 5 || this.roamT > 0 || this.units.filter((u) => u.roam).length >= ROAM[this.stars]) return;
    this.roamT = this.deployRoam() ? 7 : 0.7;
  }
  private deployRoam() {
    const s = this.s, L = this.last, E = this.vehicles.edges, view = s.camera.getWorldDirection(new THREE.Vector3());
    for (let k = 0; k < 14 && E.length; k++) {
      const [a, b, w] = E[Math.floor(Math.random() * E.length)], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, dL = Math.hypot(x - L.x, z - L.y), d = Math.hypot(x - s.pos.x, z - s.pos.z);
      if (w < 5 || dL < this.radius + 10 || dL > this.radius + 160 || d < 90 || d > 230 || this.world.isWater(x, z)) continue;
      if (((x - s.camera.position.x) * view.x + (z - s.camera.position.z) * view.z) / d > 0.4 && d < 140) continue;
      if (this.vehicles.cars.some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 10)) continue;
      const goal = this.beat(), path = goal && this.route({ x, z }, goal);
      if (!path || path.length < 2) continue;
      const car = this.vehicles.add(new Car(POLICE_CAR, POLICE_CAR.paints[0])), p = path.find((q) => Math.hypot(q.x - x, q.z - z) > 6) ?? path[path.length - 1], h = Math.atan2(p.x - x, p.z - z);
      car.place(x, z, h); car.vel.set(Math.sin(h) * 6, Math.cos(h) * 6);
      const u = this.unit(car, false, 2); u.roam = true; u.path = path; u.goal = goal; u.pathT = 8;
      return true;
    }
    return false;
  }
  /** una strada a caso fuori dal cerchio, non troppo lontana dal gioco */
  private beat() {
    const E = this.vehicles.edges, s = this.s;
    for (let k = 0; k < 30 && E.length; k++) {
      const [a, , w] = E[Math.floor(Math.random() * E.length)], dL = Math.hypot(a.x - this.last.x, a.z - this.last.y);
      if (w >= 5 && dL > this.radius + 5 && dL < this.radius + 170 && Math.hypot(a.x - s.pos.x, a.z - s.pos.z) < 230) return { x: a.x, z: a.z };
    }
    return null;
  }
  /** Santiago urta una pattuglia: la botta la sposta (così si sfondano i posti di blocco e non si resta chiusi) */
  private push() {
    const me = this.s.car;
    if (!me) return;
    const hit = me === this.lastCar ? me.hits - this.bumps : 0;
    this.bumps = me.hits;
    if (hit < 1.5) return;
    const fx = Math.sin(me.heading), fz = Math.cos(me.heading);
    let best: Car | null = null, bd = 6.5;
    for (const { car } of this.units) if (car !== me && car.controlled) { const d = Math.hypot(car.pos.x - me.pos.x, car.pos.z - me.pos.z); if (d < bd) { bd = d; best = car; } }
    if (!best) return;
    const dx = (best.pos.x - me.pos.x) / (bd || 1), dz = (best.pos.z - me.pos.z) / (bd || 1), k = Math.min(9, hit * 0.75 + 1) * Math.min(1.3, me.model.mass / best.model.mass);
    best.shove(dx * k, dz * k, (dx * fz - dz * fx > 0 ? 1 : -1) * Math.min(1.6, k * 0.25));
  }
  private unit(car: Car, van: boolean, crew: number, block = false): Unit {
    car.controlled = true;
    if (car.kit) car.kit.on = true;
    const u: Unit = { car, van, crew, out: [], block, age: 0, path: [], pathT: 0, goal: null, pilot: new Pilot(), trail: -1, ram: 0.5 + Math.random(), direct: false, lost: 0, wait: 0, roam: false, spot: 0, sees: false, seeT: Math.random() * 0.3 };
    this.units.push(u);
    return u;
  }
  /** manda una pattuglia: se ce n'è già una nel traffico vicino si muove lei, altrimenti arriva da fuori vista */
  private deploy() {
    const s = this.s, L = this.last;
    const cruising = this.vehicles.cars.find((c) => c.model === POLICE_CAR && this.vehicles.isTraffic(c) && Math.hypot(c.pos.x - L.x, c.pos.z - L.y) < FAR);
    if (cruising) { this.vehicles.release(cruising); this.unit(cruising, false, 2); return true; }
    const E = this.vehicles.edges;
    if (!E.length) return false;
    const van = this.stars >= 5 && !this.units.some((u) => u.van), hunt = this.unseenT < 4 && this.calm < 0.5, v = s.car?.vel;
    // posti possibili: strade attorno a lui, dove non guarda; meglio vicini, e davanti se sta scappando
    const spots: { x: number; z: number; q: number }[] = [];
    for (const [a, b, w] of E) {
      if (w < 5) continue;
      const L2 = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(L2 / 25));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, d = Math.hypot(x - s.pos.x, z - s.pos.z);
        // mentre lo cercano senza vederlo arrivano nella zona, non addosso a lui
        if (d < (hunt ? NEAR : 75) || (hunt ? d > FAR : Math.hypot(x - L.x, z - L.y) > 190)) continue;
        const ahead = v && s.speed > 6 ? ((x - s.pos.x) * v.x + (z - s.pos.z) * v.y) / (d * s.speed) : 0;
        spots.push({ x, z, q: d - ahead * 25 + Math.random() * 30 });
      }
    }
    spots.sort((p, q) => p.q - q.q);
    let tries = 0;
    for (const { x, z } of spots.slice(0, 24)) {
      if (this.world.isWater(x, z) || !this.unseen(x, z)) continue;
      if (this.vehicles.cars.some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 9)) continue;
      // pochi percorsi per volta, poi si riprova fra un attimo (il caso cambia l'ordine)
      if (++tries > 8) return false;
      const path = this.route({ x, z }, { x: L.x, z: L.y });
      if (!path) continue;
      // vicina anche per strada: non sull'altra sponda del Naviglio
      let len = 0, px = x, pz = z;
      for (const q of path) { len += Math.hypot(q.x - px, q.z - pz); px = q.x; pz = q.z; }
      if (hunt && len > Math.hypot(x - L.x, z - L.y) * 1.5 + 25) continue;
      const p = path.find((q) => Math.hypot(q.x - x, q.z - z) > 6) ?? { x: s.pos.x, z: s.pos.z }, h = Math.atan2(p.x - x, p.z - z);
      // spazio per l'auto
      this.world.obstaclesNear(x, z, 5, near);
      if (clearRun(near, this.world, x - Math.sin(h) * 2.6, z - Math.cos(h) * 2.6, Math.sin(h), Math.cos(h), 7, 1.15) < 6.9) continue;
      const mo = van ? POLICE_VAN : POLICE_CAR, car = this.vehicles.add(new Car(mo, mo.paints[0]));
      car.place(x, z, h); car.vel.set(Math.sin(h) * 14, Math.cos(h) * 14);
      this.unit(car, van, van ? 4 : 2).path = path;
      return true;
    }
    return false;
  }
  /** Santiago non può vedere quel punto: alle spalle della telecamera, lontanissimo o dietro un edificio */
  private unseen(x: number, z: number) {
    const c = this.s.camera, view = c.getWorldDirection(_t), dx = x - c.position.x, dz = z - c.position.z, d = Math.hypot(dx, dz) || 1, l = Math.hypot(view.x, view.z) || 1;
    if ((dx * view.x + dz * view.z) / (d * l) < 0.35 || d > 230) return true;
    // coperti anche i fianchi dell'auto, non solo il centro
    const sx = (-dz / d) * 2.4, sz = (dx / d) * 2.4;
    return [-1, 0, 1].every((k) => !clearLine(this.world, c.position.x, c.position.z, x + sx * k, z + sz * k));
  }
  /** due auto di traverso sulla strada davanti a Santiago, meglio se su un ponte */
  private roadblock() {
    const s = this.s, v = s.car!.vel, l = v.length();
    if (l < 8) return false;
    let best: [RoadNode, RoadNode, number] | null = null, score = -1;
    for (const [a, b, w, r] of this.vehicles.edges) {
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, dx = x - s.pos.x, dz = z - s.pos.z, d = Math.hypot(dx, dz);
      if (d < 110 || d > 210 || w < 5) continue;
      const along = (dx * v.x + dz * v.y) / (d * l), L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      if (along < 0.85) continue;
      // conta anche che la strada vada nella sua direzione
      const q = along + (r.b ? 0.5 : 0) + Math.abs(((b.x - a.x) * v.x + (b.z - a.z) * v.y) / (L * l)) * 0.4 + Math.random() * 0.1;
      if (q > score) { score = q; best = [a, b, w]; }
    }
    if (!best) return false;
    const [a, b, w] = best, L = Math.hypot(b.x - a.x, b.z - a.z) || 1, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
    let ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
    if (ux * v.x + uz * v.y < 0) { ux = -ux; uz = -uz; }
    if (this.vehicles.cars.some((c) => c !== s.car && Math.hypot(c.pos.x - x, c.pos.z - z) < 7)) return false;
    const n = w >= 7.5 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const off = n === 1 ? 0 : (i ? 1 : -1) * 2.45, car = this.vehicles.add(new Car(POLICE_CAR, POLICE_CAR.paints[0]));
      car.place(x - uz * off, z + ux * off, Math.atan2(-uz, ux) + (i ? 0.18 : -0.18));
      const u = this.unit(car, false, 0, true);
      if (this.onFoot() < MAX_OUT) {
        // gli agenti stanno dietro l'auto
        const p = this.people.addCop(x - uz * off * 0.8 + ux * 2.2, z + ux * off * 0.8 + uz * 2.2, Math.atan2(-ux, -uz), false);
        u.out.push(p);
      }
    }
    return true;
  }
  private onFoot() { return this.units.reduce((n, u) => n + u.out.filter((p) => p.alive).length, 0); }

  /** vero finché la pattuglia esiste */
  private drive(u: Unit, dt: number): boolean {
    const s = this.s, c = u.car;
    u.age += dt;
    u.out = u.out.filter((p) => this.people.street.includes(p));
    for (const p of u.out) if (p.alive) this.act(p, dt, this.world);
    const alive = u.out.filter((p) => p.alive), mine = c.controlled && c !== s.car;
    const d = Math.hypot(c.pos.x - s.pos.x, c.pos.z - s.pos.z);
    // rubata o rimasta senza nessuno: l'auto torna un'auto qualsiasi
    if (!mine) { if (c.kit) c.kit.on = c === s.car && this.stars > 0; u.crew = 0; u.sees = false; return alive.length > 0; }
    if (!u.crew && !alive.length) { c.controlled = false; if (c.kit) c.kit.on = false; return false; }
    // rimasta indietro mentre scappa: ne compare un'altra più vicina
    u.lost = this.stars && !u.roam && !u.block && !u.sees && this.unseenT < 4 && d > LEFT && this.unseen(c.pos.x, c.pos.z) ? u.lost + dt : 0;
    // troppo lontana da dove cercano: la sostituisce un'altra più vicina
    const far = Math.hypot(c.pos.x - this.last.x, c.pos.z - this.last.y);
    if (d > 260 || (this.stars && far > (u.roam ? this.radius + 200 : 240)) || (u.block && u.age > 40 && d > 90) || (u.pilot.back.fails > 3 && d > 45 && this.unseen(c.pos.x, c.pos.z)) || u.lost > 2.5) {
      if (alive.some((p) => Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z) < 55)) return this.park(u, dt);
      for (const p of u.out) this.people.dropCop(p);
      this.vehicles.remove(c);
      return false;
    }
    // finito tutto: gli agenti risalgono e l'auto va nel traffico
    if (!this.stars) {
      u.sees = false;
      if (c.kit) c.kit.on = false;
      this.board(u, alive, dt);
      if (!alive.length || u.wait > 12) {
        for (const p of alive) this.people.releaseCop(p);
        u.out = [];
        c.controlled = false;
        if (u.crew) this.vehicles.adopt(c);
        return false;
      }
      c.update(dt, null, this.world);
      return true;
    }
    if (u.block) { c.update(dt, null, this.world); return true; }
    // vista dall'auto
    u.seeT -= dt;
    if (u.seeT <= 0) {
      u.seeT = 0.25; this.watch(u, d);
      if ((u.direct = u.sees && d < 70)) {
        this.world.obstaclesNear((c.pos.x + s.pos.x) / 2, (c.pos.z + s.pos.z) / 2, d / 2 + 2, near);
        for (const o of this.vehicles.cars) { const i = near.indexOf(o.rect); if (i >= 0) near.splice(i, 1); }
        u.direct = clearRun(near, this.world, c.pos.x, c.pos.z, (s.pos.x - c.pos.x) / (d || 1), (s.pos.z - c.pos.z) / (d || 1), d, c.model.W / 2, 1.5) > d - 3;
      }
    }
    this.notice = Math.max(this.notice, u.sees ? 0 : u.spot);
    if (u.roam) {
      if (!u.sees) { this.chase(u, dt, d, false); return true; }
      // l'ha riconosciuto: via radio il cerchio si sposta lì, e se le pattuglie non bastano insegue anche lei
      if (this.units.filter((q) => !q.roam && !q.block && q.crew).length <= UNITS[this.stars]) { u.roam = false; u.path = []; u.pathT = 0; }
      else { this.chase(u, dt, d, false); return true; }
    }
    const fleeing = !!s.car && Math.abs(s.speed) > 4;
    // agenti fuori: se Santiago riparte in auto, o si allontana, risalgono
    if (alive.length) {
      if ((fleeing && d > 14) || d > 48) this.board(u, alive, dt); else { u.wait = 0; return this.park(u, dt); }
      if (u.out.some((p) => p.alive) && !(u.crew && u.wait > 5)) return this.park(u, dt);
      if (u.out.length) { u.out = u.out.filter((p) => p.alive && !p.goal); }
    }
    u.wait = 0;
    // arrivata (o la strada è chiusa a pochi metri): si ferma e scendono
    const close = !fleeing && u.sees && d < (u.pilot.back.fails >= 2 ? 28 : s.car ? 9 : 15);
    if (close) {
      c.update(dt, { throttle: 0, steer: 0, handbrake: true }, this.world);
      if (Math.abs(c.speed) < 2) while (u.crew > 0 && this.onFoot() < MAX_OUT) {
        const p = c.exitPoint(u.crew % 2 ? 1 : -1), back = u.crew > 2 ? 1.2 : 0;
        u.out.push(this.people.addCop(p.x - Math.sin(c.heading) * back, p.z - Math.cos(c.heading) * back, c.heading, u.van));
        u.crew--;
      }
      return true;
    }
    this.chase(u, dt, d, fleeing);
    return true;
  }
  /** cosa vedono dall'auto: chi è già inseguito da ogni parte, chi si nasconde solo davanti e dopo un attimo */
  private watch(u: Unit, d: number) {
    const s = this.s, c = u.car, low = s.low && !s.car;
    if (!u.crew || s.off) { u.sees = false; u.spot = 0; return; }
    if (!u.roam && (!low || u.sees || this.unseenT < 0.6)) { u.spot = 0; u.sees = d < (low ? 35 : 70) * (1 - 0.4 * this.calm) && clearLine(this.world, c.pos.x, c.pos.z, s.pos.x, s.pos.z, 0, low, c.rect); return; }
    const k = noticing(this.world, c.pos.x, c.pos.z, c.heading, s.pos.x, s.pos.z, { low, speed: 0 }, u.roam ? ROAM_SEE : 50, 0, 0, c.rect);
    u.spot = k > 0 ? u.spot + (0.25 * k) / ROAM_TIME : Math.max(0, u.spot - 0.1);
    u.sees = u.spot >= 1;
    if (u.sees) u.spot = 0;
  }
  private park(u: Unit, dt: number) { u.car.update(dt, { throttle: 0, steer: 0, handbrake: true }, this.world); return true; }
  /** gli agenti corrono all'auto e salgono */
  private board(u: Unit, alive: Person[], dt: number) {
    u.wait += dt;
    for (const p of alive) {
      if (p.state === 'armed') p.holster();
      const c = u.car, e = c.exitPoint(Math.cos(c.heading) * (p.pos.x - c.pos.x) - Math.sin(c.heading) * (p.pos.z - c.pos.z) > 0 ? 1 : -1);
      p.goal = { x: e.x, z: e.z, v: 5.3 };
      if (Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z) < 2.3) { u.crew++; u.out.splice(u.out.indexOf(p), 1); alive.splice(alive.indexOf(p), 1); this.people.dropCop(p); break; }
    }
  }

  /** guida verso Santiago: dritto quando lo vede (anche fuori strada), altrimenti sulla sua scia, altrimenti sulle strade */
  private chase(u: Unit, dt: number, d: number, fleeing: boolean) {
    const s = this.s, c = u.car, v = c.speed, T = this.trail, me = Math.abs(s.speed);
    let tx: number, tz: number, want: number, prey: Car | null = null;
    const fresh = this.unseenT < 4 && !u.roam;
    u.ram -= dt;
    // rimasta indietro spinge di più, da vicino guida come tutti
    const calm = u.roam ? 0 : this.calm;
    c.boost = fleeing && fresh ? THREE.MathUtils.clamp(1 + (d - 20) / 160, 1, 1.2) - 0.25 * calm : 1;
    // la scia: il punto più vicino, senza tornare indietro
    if (!u.roam && this.unseenT < 6 * (1 - calm) + 1 && (fleeing || !fresh) && T.length > 1) {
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
        const rank = this.units.filter((q) => q !== u && !q.roam && !q.block && q.sees && q.crew && Math.hypot(q.car.pos.x - s.pos.x, q.car.pos.z - s.pos.z) < d).length;
        const fx = vx / me, fz = vz / me, along = (c.pos.x - s.pos.x) * fx + (c.pos.z - s.pos.z) * fz, side = (c.pos.x - s.pos.x) * -fz + (c.pos.z - s.pos.z) * fx;
        if (rank && d < 20) {
          const k = side >= 0 ? 1 : -1, off = along > 1 && u.ram < 0 ? 0 : 2.5; // superato: gli va addosso
          tx = s.pos.x + fx * (along + 9 + v * 0.25) - fz * off * k; tz = s.pos.z + fz * (along + 9 + v * 0.25) + fx * off * k;
        }
        // fra un colpo e l'altro resta a distanza; da calma segue e basta, sempre più indietro
        const keep = 11 + 22 * calm;
        want = me + (along > 5 ? -3 : u.ram < 0.4 && calm < 0.3 ? RAM_V[this.stars] + Math.max(0, d - 14) * 0.25 : THREE.MathUtils.clamp((d - keep) * 0.35, -4, 7 - 5 * calm));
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
        if (fresh) { const e = fleeing ? Math.min(3, d / 30) : 0; u.goal = { x: this.last.x + (s.car?.vel.x ?? 0) * e, z: this.last.y + (s.car?.vel.y ?? 0) * e }; }
        else if (u.roam) { if (!u.goal || Math.hypot(u.goal.x - c.pos.x, u.goal.z - c.pos.z) < 20 || !u.path.length) u.goal = this.beat() ?? { x: c.pos.x, z: c.pos.z }; }
        else if (!u.goal || Math.hypot(u.goal.x - c.pos.x, u.goal.z - c.pos.z) < 18 || !u.path.length) {
          // perso di vista: gira per la zona
          const a = Math.random() * 6.28, r = Math.random() * this.radius * 0.8;
          u.goal = { x: this.last.x + Math.cos(a) * r, z: this.last.y + Math.sin(a) * r };
        }
        u.path = this.route({ x: c.pos.x + Math.sin(c.heading) * 5, z: c.pos.z + Math.cos(c.heading) * 5 }, u.goal!) ?? [];
        u.pathT = fresh ? 1.1 + Math.random() * 0.4 : 6;
      }
      const P = u.path;
      while (P.length > 1 && (Math.hypot(P[0].x - c.pos.x, P[0].z - c.pos.z) < 6 || (P[1].x - P[0].x) * (c.pos.x - P[0].x) + (P[1].z - P[0].z) * (c.pos.z - P[0].z) > 0)) P.shift();
      // strade finite ma sanno dov'è: tagliano dritto
      if (!P.length && fresh) { tx = this.last.x; tz = this.last.y; want = 14; }
      else if (!P.length) { c.update(dt, { throttle: 0, steer: 0, handbrake: true }, this.world); u.goal = null; u.pathT = Math.min(u.pathT, 0.5); return; }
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
    u.pilot.go(dt, c, u.pilot.back.fails >= 2 ? this.vehicles.soft : this.world, this.vehicles.cars, tx, tz, want, prey);
    // tamponamento
    if (s.car && !s.off && fleeing && calm < 0.3 && u.ram <= 0 && bump(c, s.car, RAM[this.stars])) u.ram = RAM_EVERY[this.stars] * (0.8 + Math.random() * 0.5);
  }

  /** percorso sul grafo del traffico (A*), coppie di punti senza la partenza; null se non c'è strada */
  private route(from: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number }[] | null {
    const nodes = this.vehicles.graph;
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
}
const _t = new THREE.Vector3();
