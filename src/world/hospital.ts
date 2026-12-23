// Dopo la morte: Santiago si risveglia su un letto dell'infermeria della Casa della salute, si alza, percorre il corridoio
// ed esce in strada dalla porta a vetri; lì si ricomincia a giocare. Si salta con un tocco o con E.
import * as THREE from 'three';
import type { Santiago } from '../player/santiago';
import type { ShopDoor } from './chunks';

type Phase = 'letto' | 'seduto' | 'alzato' | 'corridoio' | 'fuori';
/** letto di mezzo dell'infermeria (`salute` in rooms2.ts): centro e altezza del materasso */
const BED = { x: -7.2, y: 0.66, z: -5.15 };
const _v = new THREE.Vector3();
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

export class Discharge {
  on = false;
  /** dalla stanza alla strada: main cambia scena a schermo nero e chiama outside() */
  onOut?: () => void;
  /** finita: si torna a giocare davanti all'ingresso */
  onEnd?: () => void;
  private phase: Phase = 'letto';
  private t = 0;
  private up = 1;
  private skip = false;
  private waiting = false;
  private el = document.createElement('div');
  private cap: HTMLElement;
  private camAt = new THREE.Vector3();
  private camTo = new THREE.Vector3();

  constructor(private me: Santiago, private door: ShopDoor, touch: boolean) {
    this.el.className = 'cine';
    this.el.innerHTML = `<b></b><span>${touch ? 'Tocca per saltare' : 'E: salta'}</span>`;
    this.cap = this.el.querySelector('b')!;
    this.el.addEventListener('pointerdown', () => this.hurry());
    document.body.appendChild(this.el);
  }
  hurry() { if (this.on && this.t > 0.4) this.skip = true; }
  private go(p: Phase) { this.phase = p; this.t = 0; }
  private caption(s: string) { if (this.cap.textContent !== s) this.cap.textContent = s; this.el.classList.toggle('txt', !!s); }
  private look(cam: THREE.PerspectiveCamera, x: number, y: number, z: number, tx: number, ty: number, tz: number) { cam.position.copy(this.camAt.set(x, y, z)); cam.lookAt(this.camTo.set(tx, ty, tz)); }

  /** infermeria pronta */
  start() { this.on = true; this.skip = this.waiting = false; this.el.classList.add('on'); this.go('letto'); }
  /** strada pronta: esce dalla porta */
  outside() {
    const d = this.door; this.waiting = this.skip = false; this.caption('');
    this.me.place(d.x + d.nx * 0.5, d.z + d.nz * 0.5, Math.atan2(d.nx, d.nz)); this.me.root.rotation.set(0, this.me.heading, 0);
    this.go('fuori');
  }

  /** ogni fotogramma, dopo passanti e animazioni e prima del disegno */
  update(dt: number, cam: THREE.PerspectiveCamera) {
    if (!this.on) return;
    this.t += dt;
    const m = this.me, t = this.t, d = this.door;
    // mentre si fa buio l'inquadratura resta dov'era
    if (this.waiting) { cam.position.copy(this.camAt); cam.lookAt(this.camTo); return; }
    if (this.skip) {
      if (this.phase !== 'fuori') { this.waiting = true; this.onOut?.(); return; }
      this.end(); return;
    }
    switch (this.phase) {
      case 'letto':
        m.lie(dt, BED.x, BED.y, BED.z + 0.85, 0);
        this.look(cam, BED.x + 1.5 - t * 0.08, 1.95, BED.z + 2.3, BED.x + 0.1, 0.75, BED.z - 0.3);
        this.caption(t < 3 ? 'Casa della salute' : '');
        if (t > 3.8) this.go('seduto');
        break;
      case 'seduto':
        m.sit(dt, _v.set(BED.x + 0.3, BED.y + 0.08, BED.z + 0.55), Math.PI / 2);
        this.look(cam, BED.x + 2.6, 1.4, BED.z + 1.9, BED.x + 0.2, 0.95, BED.z + 0.45);
        if (t > 1.6) { this.go('alzato'); this.up = m.stand(BED.x + 0.72, BED.z + 0.55, Math.PI / 2); }
        break;
      case 'alzato': {
        const k = smooth(t / this.up);
        m.animate(dt);
        this.look(cam, BED.x + 2.6, 1.4 + k * 0.2, BED.z + 1.9, BED.x + 0.2 + k * 0.4, 0.95 + k * 0.3, BED.z + 0.45);
        if (t >= this.up) { this.go('corridoio'); m.place(0, -3.4, 0); m.root.rotation.set(0, 0, 0); }
        break;
      }
      case 'corridoio':
        // dal corridoio degli ambulatori alla sala d'attesa, verso l'uscita
        m.stroll(dt, 1.5);
        this.look(cam, 0.95, 1.65, 6.6 + t * 0.12, m.pos.x, 1.25, m.pos.z);
        if (t > 4.6) { this.waiting = true; this.onOut?.(); }
        break;
      case 'fuori': {
        m.stroll(dt, t < 5.2 ? 1.5 : 0);
        // da fuori: la facciata con la croce, e lui che viene avanti
        const s = 4.6 - t * 0.25, f = 13.5 - t * 0.2;
        this.look(cam, d.x + d.nx * f + d.nz * s, 1.7 + t * 0.04, d.z + d.nz * f - d.nx * s, m.pos.x, 1.9 - smooth(t / 4) * 0.55, m.pos.z);
        if (t > 6.2) this.end();
        break;
      }
    }
  }
  private end() {
    this.on = this.skip = false; this.el.classList.remove('on'); this.caption('');
    this.me.root.rotation.set(0, this.me.heading, 0);
    this.onEnd?.();
  }
}
