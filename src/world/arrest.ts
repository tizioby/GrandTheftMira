// Arresto: scena animata (mani in alto, manette, ingresso in caserma, corridoio delle celle, la porta che si chiude)
// e risveglio sulla branda otto ore dopo. Poi un agente apre la cella e si esce coi propri piedi. Si salta con un tocco o con E.
import * as THREE from 'three';
import type { Santiago } from '../player/santiago';
import type { Interior } from './interior';
import type { People, Person } from '../npc/people';
import { segmentHitsPoly, type Collider } from './collide';

type Phase = 'fermo' | 'atrio' | 'corridoio' | 'cella' | 'branda' | 'seduto' | 'alzato';
const WALKIN: [number, number][] = [[0, 8], [0.2, 6], [1.2, 3.4], [1.2, 1.7]];
const _v = new THREE.Vector3();
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

export class Arrest {
  on = false;
  /** pronto per il cambio di scena: main costruisce la caserma e chiama jail() o wake() */
  onJail?: () => void;
  onWake?: () => void;
  onFree?: () => void;
  private phase: Phase = 'fermo';
  private t = 0;
  private path: [number, number][] = [];
  private leg = 0;
  private cop: Person | null = null;
  private copFrom = new THREE.Vector3();
  private angle = 0;
  private skip = false;
  private waiting = false;
  private el = document.createElement('div');
  private cap: HTMLElement;

  constructor(private me: Santiago, private people: People, private room: Interior, touch: boolean) {
    this.el.className = 'cine';
    this.el.innerHTML = `<b></b><span>${touch ? 'Tocca per saltare' : 'E: salta'}</span>`;
    this.cap = this.el.querySelector('b')!;
    this.el.addEventListener('pointerdown', () => this.hurry());
    document.body.appendChild(this.el);
  }
  hurry() { if (this.on && this.t > 0.4) this.skip = true; }
  private go(p: Phase) { this.phase = p; this.t = 0; this.leg = 0; this.waiting = false; }
  private caption(s: string) { this.cap.textContent = s; this.el.classList.toggle('txt', !!s); }

  /** fermato: list = chi c'è attorno (strada o negozio) */
  start(list: Person[], world: Collider) {
    this.on = true; this.skip = false; this.go('fermo');
    this.el.classList.add('on'); this.caption('and nothing');
    const p = this.me.pos;
    this.cop = null;
    let bd = 12;
    for (const q of list) if (q.alive && (q.cop || q.officer)) { const d = Math.hypot(q.pos.x - p.x, q.pos.z - p.z); if (d < bd) { bd = d; this.cop = q; } }
    if (this.cop) this.copFrom.copy(this.cop.pos);
    // da dove si vede meglio: il lato senza muri in mezzo
    let best = -1;
    for (let i = 0; i < 8; i++) {
      const a = this.me.heading + 0.5 + (i * Math.PI) / 4, x = p.x + Math.sin(a) * 4, z = p.z + Math.cos(a) * 4;
      let k = 1;
      for (const q of world.buildingsNear((p.x + x) / 2, (p.z + z) / 2, 4, [], world.groundAt ? p.y : undefined)) k = Math.min(k, segmentHitsPoly(p.x, p.z, x, z, q));
      if (k - i * 0.01 > best) { best = k - i * 0.01; this.angle = a; this.reach = Math.max(1.2, 3.6 * k - 0.3); }
    }
  }
  private reach = 3;

  /** caserma pronta: si entra */
  jail() { this.caption(''); this.me.root.rotation.set(0, 0, 0); this.pickCop(); this.go('atrio'); this.put(WALKIN, 0); }
  /** otto ore dopo */
  wake() {
    this.pickCop();
    if (this.cop) { this.cop.state = 'go'; this.cop.goal = { x: -0.9, z: -5.2, v: 1.3, h: -Math.PI / 2 }; }
    this.room.setCell(false); this.go('branda');
  }
  private pickCop() { this.cop = this.people.shop.find((p) => p.officer && p.pos.x < -10) ?? null; if (this.cop) this.cop.home = null; }
  private put(path: [number, number][], behind: number) {
    this.path = path; this.leg = 1;
    const [a, b] = path;
    this.me.place(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1]));
    if (this.cop) { const h = this.me.heading; this.cop.place(a[0] - Math.sin(h) * 0.9 + Math.cos(h) * 0.35, a[1] - Math.cos(h) * 0.9 - Math.sin(h) * 0.35 + behind, h); this.cop.state = 'go'; }
  }
  /** ammanettato lungo il percorso; vero quando è arrivato */
  private walk(dt: number) {
    const m = this.me, to = this.path[this.leg];
    if (!to) { m.stroll(dt, 0); m.gesture('manette'); return true; }
    const dx = to[0] - m.pos.x, dz = to[1] - m.pos.z, d = Math.atan2(Math.sin(Math.atan2(dx, dz) - m.heading), Math.cos(Math.atan2(dx, dz) - m.heading));
    m.heading += d * Math.min(1, dt * 7);
    m.stroll(dt, 1.45 * Math.max(0.35, Math.cos(d))); m.gesture('manette');
    if (Math.hypot(dx, dz) < 0.18) this.leg++;
    return false;
  }
  private escort(stay = false) {
    const c = this.cop, m = this.me;
    if (!c || stay) return;
    const x = m.pos.x - Math.sin(m.heading) * 0.95, z = m.pos.z - Math.cos(m.heading) * 0.95, d = Math.hypot(x - c.pos.x, z - c.pos.z);
    c.state = 'go'; c.goal = { x: x + Math.sin(m.heading) * 0.7, z: z + Math.cos(m.heading) * 0.7, v: d > 0.35 ? 1.55 : 1.2 };
  }
  private camAt = new THREE.Vector3();
  private camTo = new THREE.Vector3();
  private look(cam: THREE.PerspectiveCamera, x: number, y: number, z: number, tx: number, ty: number, tz: number) { cam.position.copy(this.camAt.set(x, y, z)); cam.lookAt(this.camTo.set(tx, ty, tz)); }

  /** ogni fotogramma, dopo passanti e animazioni e prima del disegno */
  update(dt: number, cam: THREE.PerspectiveCamera) {
    if (!this.on) return;
    this.t += dt;
    const m = this.me, t = this.t, P = m.pos, c = this.cop;
    // mentre si fa buio l'inquadratura resta dov'era
    if (this.waiting) { if (this.phase === 'fermo') this.street(cam); else { m.gesture('manette'); cam.position.copy(this.camAt); cam.lookAt(this.camTo); } return; }
    if (this.phase === 'fermo') {
      this.street(cam);
      if (t > 4 || this.skip) { this.waiting = true; if (this.skip) { this.skip = false; this.onWake?.(); } else this.onJail?.(); }
      return;
    }
    if (this.skip && this.phase !== 'branda' && this.phase !== 'seduto' && this.phase !== 'alzato') { this.skip = false; this.waiting = true; this.onWake?.(); return; }
    switch (this.phase) {
      case 'atrio': {
        this.escort();
        const end = this.walk(dt);
        this.look(cam, -2.6 + t * 0.12, 1.75, 2.9, P.x, 1.25, P.z);
        if (end || t > 6) { this.go('corridoio'); this.put([[1.2, -3.6], [1.2, -5.1], [-2.5, -5.2], [-2.5, -5.6]], 0); }
        break;
      }
      case 'corridoio': {
        this.escort();
        const end = this.walk(dt);
        this.look(cam, -5.9, 1.6, -5.45, P.x * 0.6 + 0.2, 1.2, -5.2 + (P.z + 5.2) * 0.4);
        if (end || t > 7) { this.go('cella'); this.put([[-2.5, -5.3], [-2.6, -7.3]], 0); if (c) c.place(-2.2, -4.9, Math.PI); }
        break;
      }
      case 'cella': {
        // visto da dentro: entra, la porta scorre, si gira
        this.walk(dt);
        if (c) c.goal = { x: -2.2, z: -5.2, v: 0.8, h: Math.PI };
        if (t > 1.9) this.room.setCell(false);
        if (t > 2.2) m.heading += (Math.PI * 2 - m.heading > Math.PI ? 0 - m.heading : Math.PI * 2 - m.heading) * Math.min(1, dt * 2.5);
        this.look(cam, -4.2, 1.95 - t * 0.04, -8.5, -2.4, 1.15, -5.9);
        if (t > 4.6) { this.waiting = true; this.onWake?.(); }
        break;
      }
      case 'branda': {
        const b = this.room.cell!.bed;
        m.lie(dt, b.x, b.y, b.z + 0.05, 0);
        this.look(cam, b.x + 1.9 - t * 0.1, 2.1, -6.6, b.x + 0.1, 0.6, -8.1);
        this.caption(t < 3 ? 'Otto ore dopo' : '');
        if (t > 4 || this.skip) { if (this.skip) this.t = 9; this.phase = 'seduto'; if (!this.skip) this.t = 0; }
        break;
      }
      case 'seduto': {
        const b = this.room.cell!.bed;
        m.sit(dt, _v.set(b.x + 0.3, b.y + 0.06, b.z - 0.75), Math.PI / 2);
        this.look(cam, b.x + 2.5, 1.35, -6.75, b.x + 0.2, 0.85, -7.8);
        if (t > 1.8 || this.skip) { this.phase = 'alzato'; this.t = 0; this.up = m.stand(b.x + 0.62, b.z - 0.75, Math.PI / 2); }
        break;
      }
      case 'alzato': {
        const b = this.room.cell!.bed;
        m.animate(dt);
        this.look(cam, b.x + 2.5, 1.35 + smooth(t / this.up) * 0.25, -6.75, b.x + 0.4, 0.85 + smooth(t / this.up) * 0.4, -7.8);
        if (t >= this.up || this.skip) this.finish();
        break;
      }
    }
  }
  private up = 1;
  private street(cam: THREE.PerspectiveCamera) {
    const m = this.me, P = m.pos, t = this.t, c = this.cop;
    m.gesture('su', smooth(t / 0.5) * (1 - smooth((t - 1.7) / 0.6)));
    m.gesture('manette', smooth((t - 1.8) / 0.6));
    if (c) {
      const x = P.x - Math.sin(m.heading) * 0.62, z = P.z - Math.cos(m.heading) * 0.62, k = smooth(t / 1.5);
      c.goal = null; c.speed = 0;
      c.place(this.copFrom.x + (x - this.copFrom.x) * k, this.copFrom.z + (z - this.copFrom.z) * k, m.heading, P.y);
      if (t > 1.4) c.reachOut(smooth((t - 1.4) / 0.4));
    }
    const a = this.angle + t * 0.1, r = this.reach;
    this.look(cam, P.x + Math.sin(a) * r, P.y + 1.75, P.z + Math.cos(a) * r, P.x, P.y + 1.15, P.z);
  }
  private finish() {
    this.on = this.skip = false; this.el.classList.remove('on'); this.caption('');
    this.me.root.rotation.set(0, this.me.heading, 0);
    this.onFree?.();
  }
  /** l'agente apre la cella e resta lì accanto */
  open() {
    this.room.setCell(true);
    if (this.cop) { this.cop.home = { x: -0.9, z: -5.2, heading: -Math.PI / 2 }; this.cop.state = 'stand'; this.cop.goal = null; }
  }
}
