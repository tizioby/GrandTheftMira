// Impianti sportivi che si usano davvero: pallone e tiri in porta col portiere, basket, partita di tennis, giro di pista
// e vasca a tempo, skateboard, scivoli, altalena, giostrina, bilico e cavallucci. Il disegno dei luoghi è in sports.ts.
// Un impianto alla volta: quello in cui si trova Santiago. Le misure sono nel sistema locale dell'impianto (x sul lato lungo).
import * as THREE from 'three';
import { Kit } from './kit';
import { GeoBuilder } from './geo';
import { resolveCircle } from './collide';
import { fieldMaterial } from './night';
import { skyData } from './sky';
import type { ChunkManager } from './chunks';
import { PLAY_SITE } from './landmarks';
import { PITCH, SLIDES, TRACK, carousel, seesaw, skateHeight, springer, swing, type Sport } from './sports';
import type { Santiago } from '../player/santiago';
import type { People, Person } from '../npc/people';

type Site = Sport & { key: string };
export interface Stick { move: { x: number; y: number }; run: boolean }
interface Prompt { label: string; run: () => void }
/** Santiago portato da qualcosa (altalena, scivolo, skateboard): vero quando ha finito */
export interface Ride { step: (dt: number, i: Stick, yaw: number) => boolean; out?: () => [number, number] | null; stop?: string; jump?: () => void; view?: () => number; cancel?: () => void }
interface BallKind { r: number; bounce: number; drag: number }
const KINDS: Record<string, BallKind> = { calcio: { r: 0.13, bounce: 0.55, drag: 0.9 }, basket: { r: 0.122, bounce: 0.74, drag: 0.5 }, tennis: { r: 0.05, bounce: 0.75, drag: 0 } };
const LIT = new Set(['stadio', 'calcio', 'calcetto', 'coperto', 'tennis', 'piscina']);
const G = 9.81, WATER_HEADING = Math.PI / 2;
const clamp = THREE.MathUtils.clamp, rnd = (a: number, b: number) => a + Math.random() * (b - a), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const time = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

export class Play {
  readonly root = new THREE.Group();
  site: Site | null = null;
  private sites: Site[] = []; private version = -1;
  private ride: Ride | null = null;
  /** azione possibile qui (tasto E o pulsante) */
  prompt: Prompt | null = null;
  private ball: THREE.Mesh; private skins: Record<string, THREE.Material>;
  readonly pos = new THREE.Vector3(); readonly vel = new THREE.Vector3(); private kind = KINDS.calcio;
  private cool = 0; private lost = 0;
  private board: THREE.Mesh; private rackets: THREE.Mesh[]; private ring: THREE.Mesh; private parts: THREE.Group; private moving: THREE.Object3D[] = [];
  private npcs: (Person | null)[] = []; private npcWait = 0;
  private panel = document.createElement('div'); private shown = ''; private best: Record<string, number> = JSON.parse(localStorage.getItem('gtm-sport') || '{}');
  /** campi illuminati di notte */
  private floods = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), fieldMaterial(), 48);
  private tmp: number[][] = []; private a = new THREE.Vector3(); private prev = new THREE.Vector3();
  constructor(hud: HTMLElement, private world: ChunkManager, private me: Santiago, private people: People, wall: THREE.Material, private touch: boolean, private toast: (t: string) => void) {
    this.root.name = 'sport';
    const mesh = (f: (k: Kit) => void) => { const w = new GeoBuilder(); f(new Kit(w, new GeoBuilder(), new GeoBuilder(), true)); const m = new THREE.Mesh(w.build(true)!, wall); m.castShadow = m.receiveShadow = true; return m; };
    this.skins = { calcio: skin('calcio'), basket: skin('basket'), tennis: new THREE.MeshStandardMaterial({ color: 0xd4ea3a, roughness: 0.9, emissive: 0x3a4208 }) };
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), this.skins.calcio); this.ball.castShadow = true;
    this.board = mesh((k) => {
      k.box(0, 0.1, 0, 0.21, 0.025, 0.56, 0x2a2a2c, { bottom: true }); k.beam(0, 0.112, 0.27, 0, 0.17, 0.4, 0.2, 0.025, 0x2a2a2c); k.beam(0, 0.112, -0.27, 0, 0.17, -0.4, 0.2, 0.025, 0x2a2a2c); k.box(0, 0.095, 0, 0.2, 0.008, 0.5, 0xff2d95, { bottom: true });
      for (const z of [-0.2, 0.2]) for (const x of [-0.08, 0.08]) k.ball(x, 0.032, z, 0.032, 0xf2efe6, 0.032, 8);
    });
    this.rackets = [0xd0413a, 0x2f78bd].map((c) => mesh((k) => {
      k.beam(0, 0, 0, 0, 0.28, 0, 0.035, 0.035, 0x202224); const p = (i: number) => [Math.sin((i / 12) * 6.283) * 0.13, 0.45 - Math.cos((i / 12) * 6.283) * 0.17];
      for (let i = 0; i < 12; i++) { const [x0, y0] = p(i), [x1, y1] = p(i + 1); k.beam(x0, y0, 0, x1, y1, 0, 0.022, 0.022, c); }
      for (let i = -2; i <= 2; i++) { k.beam(i * 0.045, 0.31, 0, i * 0.045, 0.59, 0, 0.004, 0.004, 0xffffff); k.beam(-0.11, 0.45 + i * 0.055, 0, 0.11, 0.45 + i * 0.055, 0, 0.004, 0.004, 0xffffff); }
    }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2d95, transparent: true, opacity: 0.8, depthWrite: false }));
    // parti che si muovono del parco giochi più vicino
    this.parts = new THREE.Group();
    const add = (x: number, y: number, z: number, f: (k: Kit) => void, a = 0) => { const m = mesh(f), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = a; g.add(m); this.parts.add(g); this.moving.push(m); };
    for (const x of [-7, -5]) add(x, 2.45, -3, swing);
    add(1.6, 0, 4, carousel); add(-5.2, 0.58, 3.6, seesaw);
    add(6.2, 0, 3.4, (k) => springer(k, 0xd0413a), 0.6); add(8, 0, 4.7, (k) => springer(k, 0x2f78bd), -0.5);
    this.root.add(this.ball, this.board, this.ring, this.parts, this.floods);
    this.floods.frustumCulled = false; for (const o of this.root.children) o.visible = false;
    this.panel.className = touch ? 'sport touch' : 'sport'; this.panel.innerHTML = '<b></b><span></span><i><u></u><s></s></i>'; hud.appendChild(this.panel);
  }

  get riding() { return !!this.ride; }
  /** mani occupate (pallone da basket, racchetta): niente armi */
  get canFire() { return !!this.prompt && /Tira|Servi|Colpisci/.test(this.prompt.label); }
  get hands() { return this.holding || !!this.match; }
  /** direzione da tenere alle spalle della telecamera mentre si è portati */
  get view() { return this.ride?.view?.() ?? this.me.heading; }
  jump() { this.ride?.jump?.(); }
  /** panchine e cestini (street.ts) */
  carry(r: Ride) { this.ride = r; }
  /** clic o pulsante del pugno: vero se qui serve a giocare */
  fire() { if (!this.canFire) return false; this.prompt!.run(); return true; }

  // ---------- sistema locale ----------
  private local(x: number, z: number, s: Sport = this.site!): [number, number] { const c = Math.cos(s.a), q = Math.sin(s.a), dx = x - s.x, dz = z - s.z; return [dx * c - dz * q, dx * q + dz * c]; }
  private out(u: number, v: number, s: Sport = this.site!): [number, number] { const c = Math.cos(s.a), q = Math.sin(s.a); return [s.x + u * c + v * q, s.z - u * q + v * c]; }
  /** direzione del mondo (angolo) di un vettore locale */
  private head(u: number, v: number) { return Math.atan2(u, v) + this.site!.a; }
  private mine() { return this.local(this.me.pos.x, this.me.pos.z); }
  private setBall(u: number, y: number, v: number) { const [x, z] = this.out(u, v); this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.lost = 0; }
  private setVel(u: number, y: number, v: number) { const [x, z] = this.out(u, v); this.vel.set(x - this.site!.x, y, z - this.site!.z); }
  private record(k: string, v: number, low = false) { const b = this.best[k]; if (b !== undefined && (low ? v >= b : v <= b)) return false; this.best[k] = v; localStorage.setItem('gtm-sport', JSON.stringify(this.best)); return true; }

  /** si ferma tutto (auto, morte, arresto, spostamenti) */
  stop() {
    if (this.ride) { const r = this.ride; this.ride = null; r.cancel?.(); this.land(null); }
    this.holding = false; this.meter = -1; this.match = null; this.race = null; this.swim = null; this.me.reach = null;
    this.rackets[0].removeFromParent(); this.ring.visible = false; this.board.visible = false;
  }
  private land(at: [number, number] | null) { const r = this.me.root; r.rotation.set(0, this.me.heading, 0); if (at) { this.me.pos.x = at[0]; this.me.pos.z = at[1]; } this.me.pos.y = 0; this.me.speed = 0; this.me.sync(); }

  /** a ogni fotogramma in città; `free`: Santiago è a piedi e può giocare */
  update(dt: number, free: boolean, stick: Stick, yaw: number) {
    if (this.world.version !== this.version) {
      this.version = this.world.version; this.sites = [];
      for (const c of this.world.chunks) for (const s of [...(c.data.sp ?? []), ...[PLAY_SITE, SLIDES].filter((q) => `${Math.round(q.x / 100)}_${Math.round(q.z / 100)}` === c.key)]) this.sites.push({ ...s, key: c.key });
      // due passate una sull'altra: ognuna al massimo raddoppia la luce
      const m = new THREE.Matrix4(); let n = 0;
      for (const s of this.sites) if (LIT.has(s.t)) for (let i = 0; i < 2 && n < 48; i++) this.floods.setMatrixAt(n++, m.makeRotationY(s.a).scale(this.a.set(s.w * 1.12, 1, s.d * 1.12)).setPosition(s.x, 0.1 + i * 0.004, s.z));
      this.floods.count = n; this.floods.instanceMatrix.needsUpdate = true;
    }
    this.floods.visible = skyData[3] > 0 && this.floods.count > 0;
    const p = this.me.pos;
    const gap = (s: Site) => { const [u, v] = this.local(p.x, p.z, s); return Math.max(Math.abs(u) - s.w / 2, Math.abs(v) - s.d / 2); };
    let near: Site | null = null, d = 30;
    for (const s of this.sites) { const g = gap(s); if (g < d) { d = g; near = s; } }
    if (near?.x !== this.site?.x || near?.z !== this.site?.z) this.enter(near); else if (near) this.site = near;
    if (!free && (this.ride || this.hands || this.race || this.swim)) this.stop();
    this.prompt = null; this.cool = Math.max(0, this.cool - dt);
    let title = '', text = '', bar = false;
    const s = this.site;
    if (this.ride) {
      if (this.ride.stop) this.prompt = { label: this.ride.stop, run: () => this.getOff() };
      if (this.ride.step(dt, stick, yaw)) this.getOff();
    }
    if (s) {
      const inside = d < 1.5;
      if (s.t === 'giochi') this.playground(dt, free);
      if (free) {
        if (PITCH[s.t]) { this.football(dt, s); if (inside && !this.race) { title = 'Calcio'; text = `Gol ${this.goals} · Record ${this.best.gol ?? 0}`; } }
        if (s.t === 'stadio') { const r = this.running(dt); if (r) { title = '400 metri'; text = r; } }
        if (s.t === 'basket') { this.basket(dt); if (inside) { title = 'Basket'; text = `${this.points} punti · Serie ${this.streak} · Record ${this.best.basket ?? 0}`; bar = this.meter >= 0; } }
        if (s.t === 'tennis') { this.tennis(dt); if (this.match) { title = 'Tennis'; text = this.scoreText(); } }
        if (s.t === 'piscina') { const r = this.pool(dt); if (r) { title = '50 metri stile libero'; text = r; } }
        if (s.t === 'skate') { if (this.trick) { title = 'Skatepark'; text = this.trick; } else if (inside && !this.ride) this.offer('Skate', () => this.skate()); }
        if (s.t === 'scivoli' && !this.ride) { const [u, v] = this.mine(); if (Math.hypot(u + 4.9, v) < 1.6) this.offer('Scivola', () => this.slideRide(this.chute = !this.chute)); }
      }
      this.drawBall(dt);
      // sul PC non c'è il tasto a schermo: lo dice il riquadro
      if (free && !this.touch && this.prompt) { text = `E: ${(this.prompt as Prompt).label}${text ? ` · ${text}` : ''}`; title ||= { giochi: 'Parco giochi', skate: 'Skatepark', tennis: 'Tennis', piscina: 'Piscina', scivoli: 'Scivoli d\'acqua' }[s.t] ?? 'Sport'; }
    }
    const html = title + '|' + text + bar;
    if (html !== this.shown) { this.shown = html; this.panel.classList.toggle('on', !!title); this.panel.classList.toggle('mira', bar); this.panel.children[0].textContent = title; this.panel.children[1].textContent = text; }
    if (bar) { const i = this.panel.children[2], z = this.zone; (i.children[0] as HTMLElement).style.cssText = `left:${(0.7 - z / 2) * 100}%;width:${z * 100}%`; (i.children[1] as HTMLElement).style.left = `${this.meter * 100}%`; }
  }
  private offer(label: string, run: () => void) { if (!this.prompt) this.prompt = { label, run }; }
  private getOff() { const r = this.ride; if (!r) return; this.ride = null; const o = r.out?.() ?? null; this.land(o); r.cancel?.(); this.board.visible = false; }

  private enter(s: Site | null) {
    this.stop();
    for (const n of this.npcs) if (n?.state === 'go') this.people.dropCop(n);
    this.npcs = []; this.npcWait = 0; this.site = s; this.goals = this.points = this.streak = 0; this.trick = '';
    this.ball.visible = false; this.parts.visible = false;
    if (!s) return;
    const k = PITCH[s.t] ? 'calcio' : s.t;
    if (KINDS[k]) { this.kind = KINDS[k]; this.ball.material = this.skins[k]; this.ball.scale.setScalar(this.kind.r); this.ball.visible = k !== 'tennis'; this.setBall(0, this.kind.r + 0.05, k === 'basket' ? 1 : 0); }
    if (s.t === 'giochi') { this.parts.position.set(s.x, 0, s.z); this.parts.rotation.y = s.a; }
  }
  /** un compagno di gioco (portiere, avversario): un passante fermo dove dice il gioco; se scappa o muore ne arriva un altro dopo un po' */
  private npc(i: number, u: number, v: number, h: number): Person | null {
    const q = this.npcs[i];
    if (q) { if (q.state === 'go' && this.people.street.includes(q)) return q; this.npcs[i] = null; this.npcWait = 40; }
    if (this.npcWait > 0) return null;
    const [x, z] = this.out(u, v);
    return (this.npcs[i] = this.people.addPlayer(x, z, h));
  }
  private send(p: Person, u: number, v: number, speed: number, h: number) { const [x, z] = this.out(u, v); p.goal = { x, z, v: speed, h }; }

  // ---------- pallone ----------
  private drawBall(dt: number) {
    if (!this.ball.visible) return;
    this.ball.position.copy(this.pos);
    const v = Math.hypot(this.vel.x, this.vel.z); if (v > 0.05) this.ball.rotateOnWorldAxis(this.a.set(this.vel.z / v, 0, -this.vel.x / v), (v / this.kind.r) * dt * 0.8);
  }
  /** volo, rimbalzo, rotolamento e urti con recinti, pali ed edifici (sotto l'altezza `wall`) */
  private fly(dt: number, wall: number) {
    const k = this.kind, p = this.pos, v = this.vel, n = Math.max(1, Math.ceil((dt * Math.max(8, v.length())) / 0.12)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.prev.copy(p); v.y -= G * h; p.addScaledVector(v, h);
      if (p.y < k.r + 0.07) { p.y = k.r + 0.07; if (v.y < -0.9) { v.y *= -k.bounce; v.x *= 0.86; v.z *= 0.86; } else { v.y = 0; const f = Math.exp(-k.drag * h); v.x *= f; v.z *= f; if (Math.hypot(v.x, v.z) < 0.12) v.x = v.z = 0; } }
      if (p.y < wall && (v.x || v.z)) {
        const r = resolveCircle(p.x, p.z, k.r, this.world.obstaclesNear(p.x, p.z, 1, this.tmp));
        if (r.hit) { const d = v.x * r.nx + v.z * r.nz; if (d < 0) { v.x -= 1.4 * d * r.nx; v.z -= 1.4 * d * r.nz; } p.x = r.x; p.z = r.z; }
      }
      if (this.step?.()) break;
    }
  }
  /** controllo in più a ogni passo del volo (porta, canestro, rete) */
  private step: (() => boolean | void) | null = null;

  // ---------- calcio ----------
  private goals = 0; private saved = false; private shooting = false;
  private football(dt: number, s: Site) {
    const F = s.t === 'calcio' ? { ...PITCH.calcio, w: s.w - 5, d: s.d - 5 } : PITCH[s.t], X = F.w / 2, Z = F.d / 2, m = this.me, p = this.pos, v = this.vel;
    this.npcWait -= dt;
    // conduzione: il pallone resta davanti ai piedi
    const dx = p.x - m.pos.x, dz = p.z - m.pos.z, d = Math.hypot(dx, dz), fx = Math.sin(m.heading), fz = Math.cos(m.heading);
    if (!this.ride && this.cool <= 0 && d < 0.95 && p.y < 0.7 && m.speed > 0.4) {
      const tx = m.pos.x + fx * 0.7 - p.x, tz = m.pos.z + fz * 0.7 - p.z; v.x = fx * m.speed * 1.02 + tx * 6; v.z = fz * m.speed * 1.02 + tz * 6; this.shooting = false;
    }
    this.step = () => {
      const [u, w] = this.local(p.x, p.z), [u0] = this.local(this.prev.x, this.prev.z), q = Math.sign(u);
      if (Math.abs(u0) <= X && Math.abs(u) > X && Math.abs(w) < F.gw / 2 + 0.1) {
        if (p.y < F.gh - 0.08 && Math.abs(w) < F.gw / 2 - 0.05) this.scored();
        else if (p.y < F.gh + 0.18) { const [a, b] = this.local(v.x + s.x, v.z + s.z); this.setVel(-a * 0.5, v.y * 0.6 + 1, b); p.copy(this.prev); this.toast(p.y > F.gh - 0.3 ? 'Traversa!' : 'Palo!'); this.shooting = false; }
      }
      // nei campi recintati il pallone non esce
      if (F.cage && (Math.abs(u) > s.w / 2 - 0.2 || Math.abs(w) > s.d / 2 - 0.2)) { const [a, b] = this.local(v.x + s.x, v.z + s.z), y = p.y; const [x, z] = this.out(clamp(u, -s.w / 2 + 0.2, s.w / 2 - 0.2), clamp(w, -s.d / 2 + 0.2, s.d / 2 - 0.2)); p.set(x, y, z); this.setVel(Math.abs(u) > s.w / 2 - 0.2 ? -a * 0.5 : a, v.y, Math.abs(w) > s.d / 2 - 0.2 ? -b * 0.5 : b); }
      if (Math.abs(u) > X && Math.abs(u) < X + F.gp && Math.abs(w) < F.gw / 2 && p.y < F.gh && q) { v.x *= 0.9; v.z *= 0.9; } // la rete lo ferma
    };
    this.fly(dt, F.gh);
    const [u, w] = this.local(p.x, p.z);
    // fuori dal campo o in rete: torna in gioco
    if (Math.abs(u) > X + 0.1 || Math.abs(w) > Z + 0.6 || this.world.isWater(p.x, p.z)) { if ((this.lost += dt) > (this.won ? 1.6 : 2.2) && d > 0.9) { const g = this.won; this.won = false; if (g) this.setBall(0, 0.3, 0); else this.setBall(clamp(u, -X + 2, X - 2), 0.3, clamp(w, -Z + 1, Z - 1)); } } else this.lost = 0;
    // portieri
    const toward = this.local(v.x + s.x, v.z + s.z);
    for (const [i, q] of [[0, 1], [1, -1]]) {
      const k = this.npc(i, q * (X - 0.7), 0, this.head(-q, 0)); if (!k) continue;
      const coming = this.shooting && toward[0] * q > 4 && u * q < X, t = coming ? (X - 0.7 - u * q) / (toward[0] * q) : 0, half = F.gw / 2 - 0.35;
      this.send(k, q * (X - 0.7), clamp(coming ? w + toward[1] * t : (w * F.gw) / (2 * Z), -half, half), coming ? 4.2 : 1.6, this.head(-q, 0));
      const kd = Math.hypot(k.pos.x - p.x, k.pos.z - p.z);
      if (coming && !this.saved && kd < F.save && p.y < 2.2) { this.saved = true; if (Math.random() < 0.8) { this.setVel(-toward[0] * 0.3, 2, toward[1] * 0.4 + rnd(-4, 4)); this.shooting = false; this.streak = 0; this.toast('Parata!'); } }
      else if (!coming && kd < 1 && p.y < 1 && d > 2 && Math.abs(u) < X) { this.setVel(-q * rnd(8, 13), 4.5, rnd(-4, 4)); this.cool = 0.3; } // rinvio
    }
    if (!this.ride && d < 1.5 && p.y < 1.3 && Math.abs(u) < X + 0.1) this.offer('Tira', () => this.kick(F));
  }
  private won = false;
  private scored() {
    if (this.won) return; this.won = true; this.lost = 0; this.shooting = false; this.goals++;
    this.toast(this.record('gol', this.goals) && this.goals > 1 ? `Gol! Record: ${this.goals}` : 'Gol!');
  }
  private kick(F: (typeof PITCH)[string]) {
    const [u, w] = this.local(this.pos.x, this.pos.z), m = this.me, X = F.w / 2;
    const [a, b] = this.local(Math.sin(m.heading) + this.site!.x, Math.cos(m.heading) + this.site!.z), q = Math.sign(a) || 1, power = F.cage ? 15 : 22;
    m.kick(); this.cool = 0.7; this.saved = false;
    // verso la porta: tira dove guarda Santiago, con un po' di aiuto se la mira è quasi giusta
    const dist = X - u * q, z = w + (b / Math.max(0.15, Math.abs(a))) * dist, half = F.gw / 2;
    if (Math.abs(a) > 0.4 && Math.abs(z) < half + 2 + dist * 0.12 && dist > 0.3 && dist < 45) {
      const tz = clamp(z, -half + 0.35, half - 0.35) + rnd(-1, 1) * (0.12 + dist * 0.025), L = Math.hypot(dist, tz - w), t = L / (power * 0.95), y = rnd(0.3, F.gh - 0.35) + rnd(0, dist * 0.012);
      this.setVel((q * dist) / t, (y - this.pos.y) / t + (G * t) / 2, (tz - w) / t); this.shooting = true;
    } else { const k = power * 0.75; this.vel.set(Math.sin(m.heading) * k, 4.2, Math.cos(m.heading) * k); this.shooting = false; }
  }

  // ---------- basket ----------
  private holding = false; private meter = -1; private meterT = 0; private zone = 0.2; private points = 0; private streak = 0; private worth = 2; private air = false; private bounceT = 0;
  private hoop(): [number, number] { const [u] = this.mine(); return [Math.abs(u) > 13.3 ? Math.sign(u) : (Math.abs(wrap(this.me.heading - this.head(1, 0))) < Math.PI / 2 ? 1 : -1), 0]; }
  private basket(dt: number) {
    const m = this.me, p = this.pos, v = this.vel, [u, w] = this.mine(), s = this.site!;
    if (this.holding) {
      const q = this.hoop()[0], hx = q * 12.82, dist = Math.hypot(hx - u, w), fx = Math.sin(m.heading), fz = Math.cos(m.heading), rx = -fz, rz = fx;
      if (Math.abs(u) > s.w / 2 + 1 || Math.abs(w) > s.d / 2 + 1 || m.airborne && this.meter < 0 && m.pos.y > 2) { this.holding = false; this.meter = -1; m.reach = null; this.vel.set(0, 0, 0); this.setBall(0, 1, 0); return; }
      if (this.meter >= 0) {
        // barra che va avanti e indietro: si tira quando è nella zona rosa
        this.meterT += dt; const c = (this.meterT / 0.95) % 2; this.meter = c < 1 ? c : 2 - c; this.zone = clamp(0.36 - dist * 0.02, 0.09, 0.32);
        m.heading += wrap(this.head(hx - u, -w) - m.heading) * Math.min(1, dt * 12);
        p.set(m.pos.x + fx * 0.28, m.pos.y + 1.72, m.pos.z + fz * 0.28);
      } else if (m.speed > 0.4) {
        // palleggio
        this.bounceT += dt * 2.1; const y = Math.abs(Math.cos(this.bounceT * Math.PI));
        p.set(m.pos.x + fx * (0.32 + m.speed * 0.03) + rx * 0.3, m.pos.y + 0.19 + y * 0.72, m.pos.z + fz * (0.32 + m.speed * 0.03) + rz * 0.3);
      } else p.set(m.pos.x + fx * 0.34, m.pos.y + 1.08, m.pos.z + fz * 0.34);
      m.reach = { p, both: m.speed <= 0.4 || this.meter >= 0, up: this.meter >= 0 };
      v.set(0, 0, 0);
      this.offer('Tira', () => { if (this.meter < 0) { this.meter = 0; this.meterT = 0; } else this.shoot(q, dist); });
      return;
    }
    this.step = () => {
      const [a, b] = this.local(p.x, p.z), [va, vb] = this.local(v.x + s.x, v.z + s.z), q = Math.sign(a), hx = q * 12.82, r = this.kind.r;
      // tabellone
      if (Math.abs(b) < 0.95 && p.y > 2.8 && p.y < 4.05 && q * a > 13.1 - r && q * a < 13.4 && va * q > 0) { const [x, z] = this.out(q * (13.1 - r), b); p.x = x; p.z = z; this.setVel(-va * 0.6, v.y * 0.9, vb * 0.8); return; }
      const du = a - hx, d = Math.hypot(du, b), y0 = this.prev.y;
      if (this.air && y0 > 3.05 && p.y <= 3.05 && d < 0.2) { this.air = false; this.points += this.worth; this.streak++; this.setVel(0, -2.2, 0); this.toast(this.record('basket', this.streak) && this.streak > 1 ? `Serie record: ${this.streak}` : this.worth === 3 ? 'Tripla!' : 'Canestro!'); return; }
      // ferro
      if (d > 1e-3) { const ru = (du / d) * 0.24, rv = (b / d) * 0.24, e = [du - ru, p.y - 3.05, b - rv], l = Math.hypot(...e); if (l < r + 0.02 && l > 1e-4) { const n = e.map((c) => c / l), dot = va * n[0] + v.y * n[1] + vb * n[2]; if (dot < 0) this.setVel(va - 1.6 * dot * n[0], v.y - 1.6 * dot * n[1], vb - 1.6 * dot * n[2]); } }
    };
    this.fly(dt, 2.6);
    if (this.air && p.y < 1) { this.air = false; this.streak = 0; }
    const d = Math.hypot(p.x - m.pos.x, p.z - m.pos.z), [a, b] = this.local(p.x, p.z);
    if (Math.abs(a) > s.w / 2 + 2 || Math.abs(b) > s.d / 2 + 2 || this.world.isWater(p.x, p.z)) { if ((this.lost += dt) > 2) this.setBall(clamp(a, -12, 12), 1, clamp(b, -6, 6)); } else this.lost = 0;
    if (this.cool <= 0 && d < 1 && p.y < 2 && !m.airborne) { this.holding = true; this.bounceT = 0; }
  }
  private shoot(q: number, dist: number) {
    const e = this.meter - 0.7, miss = Math.abs(e) < this.zone / 2 ? 0 : e - Math.sign(e) * this.zone * 0.35;
    this.worth = dist > 6.75 ? 3 : 2; this.holding = false; this.meter = -1; this.me.reach = null; this.cool = 0.9; this.air = true;
    this.me.jump(); this.me.throwT = 0;
    // parabola esatta verso il canestro, più l'errore della barra
    const [a, b] = this.local(this.pos.x, this.pos.z), k = 1 + miss * 0.55, tu = q * 12.82 - a, tv = -b + (miss ? rnd(-0.25, 0.25) : 0), L = Math.hypot(tu, tv), t = 0.62 + L * 0.085; this.pos.y += 0.25;
    this.setVel((tu * k) / t, (3.12 - this.pos.y) / t + (G * t) / 2, (tv * k) / t);
  }

  // ---------- tennis ----------
  private match: { q: number; pts: [number, number]; games: [number, number]; server: 0 | 1; phase: 'serve' | 'rally' | 'over'; t: number; hitter: 0 | 1; bounces: number; rally: number; landing: [number, number]; msg: string; aiMiss: boolean } | null = null;
  private tennis(dt: number) {
    const [u, w] = this.mine(), s = this.site!, m = this.me, M = this.match; this.npcWait -= dt;
    const q = M?.q ?? (Math.sign(u) || 1), inside = Math.abs(u) < s.w / 2 && Math.abs(w) < s.d / 2;
    const foe = this.npc(0, -q * 11.5, 1.5, this.head(q, 0));
    if (foe) { if (this.rackets[1].parent !== foe.hand) this.hold(this.rackets[1], foe.hand); }
    if (!M) {
      if (foe) this.send(foe, -q * 11.5, 1.5, 3, this.head(q, 0));
      if (inside && foe && Math.abs(u) > 1) this.offer('Gioca', () => { this.match = { q: Math.sign(u), pts: [0, 0], games: [0, 0], server: 0, phase: 'serve', t: 0, hitter: 0, bounces: 0, rally: 0, landing: [0, 0], msg: 'Vince chi fa 2 giochi', aiMiss: false }; this.hold(this.rackets[0], m.hand); this.ball.visible = true; });
      return;
    }
    if (!foe || !inside) { this.endMatch(!foe ? 'Partita finita' : 'Hai lasciato il campo'); return; }
    const p = this.pos, v = this.vel; M.t += dt;
    if (M.phase === 'over') { this.send(foe, -q * 11.5, 1.5, 3, this.head(q, 0)); if (M.t > 2.2) { if (Math.max(...M.games) >= 2) { this.endMatch(M.games[0] > M.games[1] ? 'Partita vinta!' : 'Partita persa'); return; } M.phase = 'serve'; M.t = 0; } this.fly(dt, 3); return; }
    if (M.phase === 'serve') {
      this.ring.visible = false; const who = M.server ? foe.pos : m.pos, h = M.server ? this.head(q, 0) : m.heading;
      p.set(who.x + Math.sin(h) * 0.35 + Math.cos(h) * 0.25, 1.1, who.z + Math.cos(h) * 0.35 - Math.sin(h) * 0.25); v.set(0, 0, 0);
      this.send(foe, -q * 11.5, 1, 3.5, this.head(q, 0));
      if (M.server) { if (M.t > 1.6) { foe.swing = 0.45; this.strike(1, q * rnd(5, 6.2), rnd(-2.6, 2.6), 1.15); } }
      else if (u * q > 6.4) this.offer('Servi', () => { m.swingT = 0; this.strike(0, -q * rnd(5, 6.2), rnd(-2.6, 2.6), 1.1); }); else M.msg = 'Vai a fondo campo e servi';
      return;
    }
    // scambio
    const side = M.hitter ? q : -q; // metà campo di chi riceve
    this.step = () => {
      if (M.phase !== 'rally') return true;
      const [a, b] = this.local(p.x, p.z), [a0] = this.local(this.prev.x, this.prev.z);
      if (a0 * a <= 0 && a0 !== a && p.y < 0.95 && Math.abs(b) < 6.2) { this.setVel(0, 0, 0); this.point(M.hitter ? 0 : 1, 'Rete'); return true; }
      if (this.prev.y > p.y && p.y <= this.kind.r + 0.071 && v.y >= 0) {
        M.bounces++;
        if (M.bounces === 1 && (a * side < 0 || Math.abs(a) > 11.97 || Math.abs(b) > 4.2)) { this.point(M.hitter ? 0 : 1, 'Fuori'); return true; }
        if (M.bounces === 2) { this.point(M.hitter, M.hitter ? 'Doppio rimbalzo' : 'Punto!'); return true; }
      }
    };
    this.fly(dt, Math.abs(this.local(p.x, p.z)[0]) < 2.5 ? 0 : 3); // la rete la controlla `step`, sopra si passa
    if (M.phase !== 'rally') return;
    const [bu, bw] = this.local(p.x, p.z), [va, vb] = this.local(v.x + s.x, v.z + s.z);
    this.ring.visible = M.hitter === 1 && !M.bounces; if (this.ring.visible) { const [x, z] = this.out(...M.landing); this.ring.position.set(x, 0.09, z); }
    if (M.hitter === 1) {
      const d = Math.hypot(p.x - m.pos.x, p.z - m.pos.z);
      if (bu * q > 0.3 && d < 2.3 && p.y < 2.6) this.offer('Colpisci', () => {
        m.swingT = 0; const [, hz] = this.local(Math.sin(m.heading) + s.x, Math.cos(m.heading) + s.z), bad = Math.max(0, d - 1.5) * 1.4;
        this.strike(0, -q * (rnd(7, 9.8) + rnd(0, bad * 2)), clamp(hz * 3.4, -3.3, 3.3) + rnd(-0.5 - bad, 0.5 + bad), 1.2);
      });
    } else {
      // l'avversario corre dove il pallone arriva dopo il rimbalzo
      const t = M.bounces ? 0.35 : 0.5, tx = M.bounces ? bu + va * t : M.landing[0] + va * 0.8 * t, tz = M.bounces ? bw + vb * t : M.landing[1] + vb * 0.8 * t;
      this.send(foe, -q * clamp(Math.abs(tx), 2, 14), tz, 5.2, this.head(q, 0));
      const d = Math.hypot(p.x - foe.pos.x, p.z - foe.pos.z);
      if (M.bounces === 1 && d < 1.5 && p.y < 2 && p.y > 0.4 && !M.aiMiss) {
        foe.swing = 0.45;
        if (Math.random() < 0.07 + M.rally * 0.025) { M.aiMiss = true; if (Math.random() < 0.5) return; this.strike(1, q * rnd(12.6, 14), rnd(-4, 4), 1.2); }
        else this.strike(1, q * rnd(5.5, 9.5), clamp(rnd(-3.4, 3.4), -3.4, 3.4), rnd(1.15, 1.35));
      }
    }
  }
  private hold(r: THREE.Mesh, hand: THREE.Object3D) { hand.add(r); r.position.set(0, 0.07, 0.03); r.rotation.set(Math.PI / 2, 0, 0); const s = hand.getWorldScale(this.a); r.scale.setScalar(1 / s.x); }
  private strike(who: 0 | 1, u: number, v: number, t: number) {
    const M = this.match!, [a, b] = this.local(this.pos.x, this.pos.z); this.pos.y = clamp(this.pos.y, 0.5, 2.3);
    // abbastanza alta da passare la rete anche da lontano
    const need = -a / (u - a || 1), y = this.pos.y; for (; t < 1.8; t += 0.05) { const vy = (G * t) / 2 - y / t, n = need * t; if (y + vy * n - (G * n * n) / 2 > 1.25) break; }
    this.setVel((u - a) / t, (G * t) / 2 - (y - 0.12) / t, (v - b) / t);
    M.phase = 'rally'; M.hitter = who; M.bounces = 0; M.rally++; M.landing = [u, v]; M.aiMiss = false; M.t = 0; M.msg = '';
  }
  private point(to: 0 | 1, why: string) {
    const M = this.match!; if (M.phase !== 'rally') return; M.phase = 'over'; M.t = 0; M.rally = 0; this.ring.visible = false; M.pts[to]++; M.msg = why;
    const o = to ? 0 : 1; if (M.pts[to] >= 4 && M.pts[to] - M.pts[o] >= 2) { M.games[to]++; M.pts = [0, 0]; M.server = M.server ? 0 : 1; M.msg = to ? 'Gioco avversario' : 'Gioco tuo!'; }
    this.toast(M.msg);
  }
  private scoreText() {
    const M = this.match!, [a, b] = M.pts, T = ['0', '15', '30', '40'];
    const g = a >= 3 && b >= 3 ? (a === b ? 'Parità' : a > b ? 'Vantaggio tuo' : 'Vantaggio suo') : `${T[a]} - ${T[b]}`;
    return `Tu ${M.games[0]} - ${M.games[1]} Lui · ${g}${M.msg ? ` · ${M.msg}` : ''}`.replace('Lui', 'Avversario');
  }
  private endMatch(t: string) { this.match = null; this.rackets[0].removeFromParent(); this.ring.visible = false; this.ball.visible = false; this.toast(t); }

  // ---------- pista ----------
  private race: { t: number; wait: number; prog: number; off: boolean } | null = null;
  private along(u: number, v: number) { const { S, r } = TRACK; return Math.abs(u) <= S ? (v > 0 ? u + S : 2 * S + Math.PI * r + S - u) : u > S ? 2 * S + r * Math.atan2(u - S, v) : 4 * S + Math.PI * r + r * Math.atan2(-(u + S), -v); }
  private offTrack(u: number, v: number) { const { S, r, half } = TRACK; return Math.abs(Math.hypot(Math.max(0, Math.abs(u) - S), v) - r) > half + 0.8; }
  private running(dt: number): string {
    const [u, v] = this.mine(), L = 4 * TRACK.S + 2 * Math.PI * TRACK.r, R = this.race;
    if (!R) {
      if (Math.abs(u - 30) < 2 && !this.offTrack(u, v) && v > 0) this.offer('Corri', () => {
        this.race = { t: 0, wait: 3, prog: 0, off: false }; const h = this.head(1, 0), [x, z] = this.out(30, v); this.me.pos.x = x; this.me.pos.z = z;
        this.ride = { step: (d) => { this.me.heading = h; this.me.carried(d, 'Idle_Loop'); return (this.race!.wait -= d) <= 0; } };
      });
      return '';
    }
    if (R.wait > 0) return `Pronti… ${Math.ceil(R.wait)}`;
    R.t += dt; R.off = this.offTrack(u, v);
    let d = this.along(u, v) - this.along(30, TRACK.r) - R.prog; d -= Math.round(d / L) * L;
    if (!R.off && Math.abs(d) < 8) R.prog = Math.max(R.prog, R.prog + d);
    if (R.prog >= L) { this.race = null; const rec = this.record('400', R.t, true); this.toast(`${rec ? 'Record: ' : 'Tempo: '}${time(R.t)}`); return ''; }
    if (R.t > 240) { this.race = null; this.toast('Tempo scaduto'); return ''; }
    return `${time(R.t)} · ${Math.floor((R.prog / L) * 400)} m · ${R.off || Math.abs(d) >= 8 ? 'Torna in pista dove sei uscito' : `Record ${this.best['400'] ? time(this.best['400']) : '-'}`}`;
  }

  // ---------- piscina ----------
  private swim: { t: number; back: boolean; dry: number } | null = null;
  private pool(dt: number): string {
    const [u, v] = this.mine(), S = this.swim;
    if (!S) {
      if (!this.ride && Math.abs(u + 18.3) < 1.6 && Math.abs(v) < 6.6) this.offer('Tuffati', () => {
        const z = (Math.round(v / 2.5) || 0) * 2.5, h = this.head(1, 0); let t = 0;
        this.ride = { step: (d) => { t += d; const k = Math.min(1, t / 0.75), [x, q] = this.out(-18.3 + k * 4, clamp(z, -5, 5)); this.me.pos.set(x, 0.6 + Math.sin(k * Math.PI * 0.75) * 0.8 - k * 2, q); this.me.heading = h; this.me.carried(d, 'Jump_Loop', k * 1.5); return k >= 1; }, cancel: () => { this.swim = { t: 0, back: false, dry: 0 }; } };
      });
      return '';
    }
    S.t += dt; S.dry = this.world.isWater(this.me.pos.x, this.me.pos.z) ? 0 : S.dry + dt;
    if (S.dry > 1.2 || S.t > 120) { this.swim = null; this.toast('Nuotata interrotta'); return ''; }
    if (u > 6.2) S.back = true;
    if (S.back && u < -16.2) { this.swim = null; this.toast(`${this.record('50', S.t, true) ? 'Record: ' : 'Tempo: '}${time(S.t)}`); return ''; }
    return `${time(S.t)} · ${S.back ? 'Torna ai blocchi' : 'Tocca il bordo in fondo'} · Record ${this.best['50'] ? time(this.best['50']) : '-'}`;
  }

  // ---------- scivoli ----------
  private chute = false;
  /** percorso a tappe: [x, y, z, secondi, seduto] */
  private path(P: [number, number, number, number, boolean][], out: [number, number]) {
    let i = 0, t = 0; const [u0, v0] = this.mine(), pts = [[u0, 0, v0, 0, false] as (typeof P)[number], ...P], q = new THREE.Vector3();
    this.ride = { out: () => this.out(...out), step: (dt) => {
      t += dt; while (i < P.length && t >= P[i][3]) { t -= P[i][3]; i++; }
      if (i >= P.length) return true;
      const a = pts[i], b = pts[i + 1], k = t / b[3], u = a[0] + (b[0] - a[0]) * k, v = a[2] + (b[2] - a[2]) * k, y = a[1] + (b[1] - a[1]) * k, [x, z] = this.out(u, v);
      if (Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.05) this.me.heading = this.head(b[0] - a[0], b[2] - a[2]);
      if (b[4]) this.me.seated(dt, q.set(x, y + 0.16, z), clamp(Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])) * -0.6, -0.5, 0.5));
      else { this.me.pos.set(x, y, z); this.me.carried(dt, 'Walk_Loop'); }
      return false;
    } };
  }
  private slideRide(second: boolean) {
    const end: [number, number, number][] = second ? [[1.2, 4.1, 0.6], [4.5, 2.5, 2.2], [8, 1, 4], [11.5, 0.5, 5.9]] : [[1.3, 4.1, -0.6], [5, 2.6, -0.3], [9, 1, 0.1], [12.4, 0.5, 0.5]];
    this.path([[-4.7, 0, 0, 0.4, false], [-1.2, 4.2, 0, 2.4, false], [0.4, 4.2, end[0][2], 0.6, false], ...end.map(([x, y, z], i): [number, number, number, number, boolean] => [x, y, z, [0.5, 0.75, 0.6, 0.5][i], true])], [end[3][0] + 1.3, end[3][2] + (second ? 0.7 : 0.1)]);
  }

  // ---------- parco giochi ----------
  private sw = [0, 0]; private swV = [0, 0]; private spin = 0; private spinV = 0; private rock = [0, 0, 0]; private rockT = 0; private on = '';
  private playground(dt: number, free: boolean) {
    const chunk = [...this.world.chunks].find((c) => c.key === this.site!.key);
    this.parts.visible = chunk?.lod === 0; // da lontano le parti mobili sono già nel disegno del blocco
    if (!this.ride) this.on = '';
    // ombra solo a quello che si sta usando: sono sei disegni in meno
    ['a0', 'a1', 'g', 'r0', 'r1', 'r2'].forEach((k, i) => { this.moving[i].castShadow = this.on === k; });
    // altalene e giostrina si fermano da sole
    for (const i of [0, 1]) { if (this.on !== `a${i}`) { this.swV[i] += (-5.2 * Math.sin(this.sw[i]) - this.swV[i] * 0.5) * dt; this.sw[i] += this.swV[i] * dt; } this.moving[i].rotation.x = -this.sw[i]; }
    if (this.on !== 'g') this.spinV *= Math.exp(-dt * 0.5); this.spin += this.spinV * dt; this.moving[2].rotation.y = this.spin;
    this.rockT += dt;
    for (const i of [0, 1, 2]) { const on = this.on === `r${i}`; this.rock[i] += ((on ? 1 : 0) - this.rock[i]) * Math.min(1, dt * 2); const a = Math.sin(this.rockT * (i ? 5 : 2.3)) * this.rock[i]; if (i) this.moving[3 + i].rotation.x = a * 0.28; else this.moving[3].rotation.z = 0.155 * (1 - this.rock[0]) + a * 0.155; }
    if (!free || this.ride) return;
    const [u, v] = this.mine(), near = (x: number, z: number, r: number) => Math.hypot(u - x, v - z) < r, q = new THREE.Vector3(), seat = (x: number, y: number, z: number) => { const [X, Z] = this.out(x, z); return q.set(X, y, Z); };
    for (const i of [0, 1]) if (near([-7, -5][i], -3, 1.1)) this.offer('Altalena', () => {
      this.on = `a${i}`; this.swV[i] += 0.6; const x = [-7, -5][i];
      this.ride = { stop: 'Scendi', out: () => this.out(x, -1.4), view: () => this.head(0, 1), step: (d, s) => {
        const push = s.move.y > 0.2 ? 1.5 : 0.75, max = s.move.y > 0.2 ? 0.85 : 0.5; // avanti: più forte
        this.swV[i] += (-5.2 * Math.sin(this.sw[i]) + (Math.abs(this.sw[i]) < max ? Math.sign(this.swV[i] || 1) * push : -this.swV[i] * 0.6)) * d; this.sw[i] += this.swV[i] * d;
        this.me.heading = this.head(0, 1); this.me.seated(d, seat(x, 2.45 - Math.cos(this.sw[i]) * 1.82, -3 + Math.sin(this.sw[i]) * 1.82), -this.sw[i] * 0.8); return false;
      } };
    });
    if (near(0, -3, 0.95)) this.offer('Scivolo', () => this.path([[0.1, 0, -3, 0.3, false], [1.25, 1.5, -3, 1.5, false], [2, 1.5, -2.8, 0.5, false], [2, 1.5, -2.15, 0.4, true], [2, 0.45, 0, 0.8, true], [2, 0.32, 0.7, 0.35, true]], [2, 1.5]));
    if (near(1.6, 4, 2.1)) this.offer('Giostra', () => {
      this.on = 'g'; const a0 = Math.atan2(u - 1.6, v - 4) - this.spin; if (Math.abs(this.spinV) < 0.8) this.spinV = 0.8;
      const a = () => a0 + this.spin;
      this.ride = { stop: 'Scendi', out: () => this.out(1.6 + Math.sin(a0 + this.spin) * 1.75, 4 + Math.cos(a0 + this.spin) * 1.75), view: () => this.head(0, -1), step: (d, s) => {
        this.spinV += ((s.move.y > 0.2 ? 4 : s.move.y < -0.2 ? 0.3 : 1.8) - this.spinV) * d * 0.6; this.me.heading = this.head(-Math.sin(a()), -Math.cos(a())); this.me.seated(d, seat(1.6 + Math.sin(a()) * 1.05, 0.36, 4 + Math.cos(a()) * 1.05), 0); return false;
      } };
    });
    if (near(-6.8, 3.6, 1.3)) this.offer('Bilico', () => {
      this.on = 'r0'; this.rockT = 0;
      this.ride = { stop: 'Scendi', out: () => this.out(-6.8, 4.7), view: () => this.head(1, 0), step: (d) => { const a = this.moving[3].rotation.z; this.me.heading = this.head(1, 0); this.me.seated(d, seat(-5.2 - 1.6 * Math.cos(a), 0.74 - 1.6 * Math.sin(a), 3.6), -a); return false; } };
    });
    for (const [i, x, z, r] of [[1, 6.2, 3.4, 0.6], [2, 8, 4.7, -0.5]]) if (near(x, z, 1.35)) this.offer('Cavallo', () => {
      this.on = `r${i}`; this.rockT = 0;
      this.ride = { stop: 'Scendi', out: () => this.out(x, z - 1.1), step: (d) => { const a = this.moving[3 + i].rotation.x, h = 0.86, b = -0.05 * Math.cos(a) + h * Math.sin(a); this.me.heading = this.site!.a + r; this.me.seated(d, seat(x + Math.sin(r) * b, h * Math.cos(a), z + Math.cos(r) * b), a); return false; } };
    });
  }

  // ---------- skateboard ----------
  private trick = '';
  private skate() {
    const s = this.site!, m = this.me, H = (u: number, v: number, y: number) => skateHeight(u, v, y);
    let [u, v] = this.mine(); u = clamp(u, -9.5, 9.5); v = clamp(v, -8.4, 8.4);
    if (H(u, v, 0) > 0.05) { u = -8; v = 0; }
    let h = wrap(m.heading - s.a), look = h, sp = 1.5, y = 0, vy = 0, vu = 0, vv = 0, air = false, spun = 0, score = 0, grind = 0, top = 0, jump = false, airT = 0, msg = 'Salta e gira in aria', from = 0;
    const say = (t: string, n: number) => { score += n; msg = `${t} +${n}`; this.record('skate', score); };
    this.board.visible = true; this.cool = 0.4;
    this.ride = {
      stop: 'Scendi', jump: () => { jump = true; }, view: () => h + s.a, cancel: () => { this.trick = ''; this.board.visible = false; },
      out: () => { // dalla piattaforma o da una rampa si torna sul piano
        return H(u, v, 0) > 0.05 ? this.out(Math.abs(u) > 9.8 ? Math.sign(u) * 9.6 : u, Math.abs(u) > 9.8 ? v : clamp(v + (v < 0 ? -3 : 3), -8.6, 8.6)) : this.out(u, v);
      },
      step: (dt, i, yaw) => {
        const mag = Math.min(1, Math.hypot(i.move.x, i.move.y)), n = Math.ceil(dt / 0.008), d = dt / n;
        // direzione voluta, rispetto alla telecamera
        const want = wrap(Math.atan2(Math.cos(yaw) * i.move.x - Math.sin(yaw) * i.move.y, -Math.sin(yaw) * i.move.x - Math.cos(yaw) * i.move.y) - s.a);
        for (let q = 0; q < n; q++) {
          const g0 = H(u, v, y);
          if (!air) {
            const fu = Math.sin(h), fv = Math.cos(h), e = 0.08, slope = clamp((H(u + fu * e, v + fv * e, y) - H(u - fu * e, v - fv * e, y)) / (2 * e), -3, 3), c = 1 / Math.hypot(1, slope);
            if (mag > 0.1) { const off = wrap(want - h); if (Math.abs(off) < 2.2) { h = wrap(h + clamp(off, -1, 1) * Math.min(1, d * 4)); if (sp < (i.run ? 8.5 : 7) && Math.abs(slope) < 0.4) sp += d * 5 * mag; } else { sp -= d * 7; if (sp < 0.3 && Math.abs(slope) < 0.1) { h = wrap(h + clamp(off, -1, 1) * d * 4); sp = 0.3; } } }
            sp -= G * slope * c * d + Math.sign(sp) * 0.25 * d;
            if (sp < 0) { h = wrap(h + Math.PI); sp = -sp; } // torna giù all'indietro
            if (jump) { jump = false; air = true; vu = fu * sp * c; vv = fv * sp * c; vy = Math.max(0, slope * c * sp) + 4.3; spun = 0; airT = 0; top = y; from = 0; grind = 0; continue; }
            const nu = u + fu * sp * c * d, nv = v + fv * sp * c * d, g1 = H(nu, nv, y + 0.02);
            if (g1 - y > 0.22) { sp *= 0.4; h = wrap(h + Math.PI); continue; } // muretto
            if (Math.abs(nu) > 14.8 || Math.abs(nv) > 8.8) { sp = Math.min(sp, 0.8); h = wrap(h + Math.PI); continue; }
            const lip = Math.abs(u) < 12.9 && Math.abs(nu) >= 12.88 && Math.abs(v) < 6.5 && slope > 0.9;
            if (lip || y + slope * c * sp * d - g1 > 0.04) { // stacco dal bordo
              air = true; spun = 0; airT = 0; top = y; vy = slope * c * sp; from = lip ? 1 : 0; vu = fu * sp * c; vv = fv * sp * c;
              if (from) { vu = -Math.sign(u) * 0.55; vv *= 0.6; u = Math.sign(u) * 12.75; } else { u = nu; v = nv; }
              continue;
            }
            const rail = Math.abs(H(u, v, 0) - g0) > 0.3 && g0 > 0.4;
            if (rail) { if (!grind) msg = 'Grind!'; grind += d; } else if (grind) { if (grind > 0.15) say('Grind', Math.round(grind * 10) * 20); grind = 0; }
            u = nu; v = nv; y = g1;
          } else {
            airT += d; vy -= G * d; y += vy * d; u = clamp(u + vu * d, -14.7, 14.7); v = clamp(v + vv * d, -8.7, 8.7); top = Math.max(top, y);
            const r = mag > 0.1 && !from ? clamp(wrap(want - h), -1, 1) * 6.5 : 0; h = wrap(h + r * d); spun += r * d;
            const g = H(u, v, y);
            if (y <= g) {
              if (g - y > 0.35) { u -= vu * d * 2; v -= vv * d * 2; vu *= -0.3; vv *= -0.3; continue; } // contro un fianco
              y = g; air = false; const flat = Math.hypot(vu, vv);
              if (from) { h = Math.atan2(-Math.sign(u), vv * 0.4); sp = Math.abs(vy) * 0.95; if (top > 1.8) say(`Volo di ${(top - 1.7).toFixed(1)} m`, Math.round((top - 1.7) * 200)); }
              else {
                const off = flat > 0.6 ? Math.abs(wrap(h - Math.atan2(vu, vv))) : 0, half = Math.round(Math.abs(spun) / Math.PI) * 180;
                if (off > 1 && off < 2.14) { msg = 'Caduta!'; sp = 0; this.trick = `${score} punti · ${msg}`; const [x, z] = this.out(clamp(u, -9.5, 9.5), v); this.ride = null; this.land([x, z]); this.board.visible = false; this.trick = ''; m.bail(x, z, Math.sin(h + s.a) * 2.5, Math.cos(h + s.a) * 2.5); this.toast('Caduta!'); return false; }
                sp = flat; if (airT > 0.25) { if (half) say(`${half}°`, half === 180 ? 150 : half * 1.2); else if (top - g > 0.5) say('Ollie', 50); }
              }
            }
          }
        }
        jump = false;
        const [x, z] = this.out(u, v), e = 0.15, fu = Math.sin(h), fv = Math.cos(h), pitch = air ? clamp(vy * 0.08, -0.4, 0.4) : Math.atan2(H(u + fu * e, v + fv * e, y + 0.1) - H(u - fu * e, v - fv * e, y + 0.1), 2 * e);
        look += wrap(h - look) * Math.min(1, dt * 14);
        this.board.position.set(x, y + 0.06, z); this.board.rotation.set(-clamp(pitch, -1.1, 1.1), look + s.a, 0, 'YXZ');
        // di fianco sulla tavola, inclinato con la rampa
        m.heading = look + s.a + WATER_HEADING; m.pos.set(x, y + 0.19, z); m.carried(dt, 'Idle_Loop', 0, clamp(pitch, -1, 1) * -0.75, air ? 0.55 : 0.3); m.speed = air ? 2 : sp;
        this.trick = `${score} punti · ${msg} · Record ${this.best.skate ?? 0}`; return false;
      },
    };
  }
}

/** palloni disegnati su una tela: pentagoni neri, o spicchi del basket */
function skin(t: 'calcio' | 'basket') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d')!;
  g.fillStyle = t === 'calcio' ? '#f4f4f0' : '#d2691e'; g.fillRect(0, 0, 256, 128);
  if (t === 'calcio') { g.fillStyle = '#17181a'; for (const [y, o] of [[10, 0], [46, 0], [82, 25], [118, 0]]) for (let i = 0; i < 5; i++) { const x = 26 + i * 51 + o; g.beginPath(); for (let q = 0; q < 5; q++) g.lineTo(x + Math.sin(q * 1.257) * 11, y - Math.cos(q * 1.257) * 11); g.fill(); } }
  else { g.strokeStyle = '#1c1410'; g.lineWidth = 3; for (const x of [0, 64, 128, 192, 256]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); } g.beginPath(); g.moveTo(0, 64); g.lineTo(256, 64); g.stroke(); }
  const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: m, roughness: 0.6 });
}
