// Telecamera in terza persona: orbita attorno a Santiago o all'auto, si riallinea dietro
// quando ci si muove e si accorcia se un edificio si mette in mezzo.
import * as THREE from 'three';
import type { Collider } from './world/collide';
import { segmentHitsPoly } from './world/collide';

export class FollowCamera {
  yaw = 0;
  pitch = 0.32;
  dist = 4.6;
  height = 1.55;
  private curDist = 4.6;
  private target = new THREE.Vector3();
  private idle = 0;
  private near: number[][] = [];
  /** quota massima passando sotto una porta (poi risale piano) */
  private cap = Infinity;

  private snapNext = false;
  /** in mira: telecamera vicina, sopra la spalla destra (0..1 per la transizione) */
  aim = false;
  /** sensibilità in mira (più bassa col cannocchiale) */
  aimSens = 0.55;
  private aimT = 0;
  private wasAim = false;
  /** Santiago accovacciato: si abbassa anche la telecamera */
  low = false;
  private lowT = 0;
  constructor(public camera: THREE.PerspectiveCamera) {}

  /** al prossimo aggiornamento salta subito sul soggetto (dopo un cambio di scena) */
  snap() { this.snapNext = true; this.curDist = 1.5; this.idle = 0; }

  /** cambia inquadratura (a piedi / in auto) */
  setMode(driving: boolean) {
    this.dist = driving ? 7.5 : 4.6;
    this.height = driving ? 1.7 : 1.55;
  }

  /**
   * @param focus punto seguito
   * @param heading direzione del soggetto (per il riallineamento automatico)
   * @param moving velocità del soggetto
   */
  update(dt: number, focus: THREE.Vector3, heading: number, moving: number, look: { x: number; y: number }, world: Collider) {
    if (look.x || look.y) {
      const k = this.aim ? this.aimSens : 1; // in mira la visuale gira più piano, per prendere la mira
      this.yaw -= look.x * 0.004 * k;
      this.pitch = THREE.MathUtils.clamp(this.pitch + look.y * 0.003 * k, this.aim ? -0.6 : -0.15, 1.1);
      this.idle = 0;
    } else this.idle += dt;
    // dopo un attimo senza toccare la visuale, si rimette dietro al soggetto in movimento
    // entrando in mira la visuale si raddrizza (a piedi guarda dall'alto)
    if (this.aim && !this.wasAim) this.pitch = Math.min(this.pitch, 0.06);
    this.wasAim = this.aim;
    this.aimT += ((this.aim ? 1 : 0) - this.aimT) * Math.min(1, dt * 10);
    if (this.idle > 1.2 && moving > 0.5 && !this.aim) {
      const behind = heading + Math.PI;
      let d = behind - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * Math.min(3, moving * 0.35));
    }
    this.target.lerp(focus, 1 - Math.exp(-dt * 12));
    if (this.snapNext || this.target.distanceToSquared(focus) > 100) { this.target.copy(focus); this.snapNext = false; this.cap = Infinity; }
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dx = Math.sin(this.yaw) * cp, dz = Math.cos(this.yaw) * cp;
    // spalla: spostamento a destra della visuale
    const sh = 0.6 * this.aimT, rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
    this.lowT += ((this.low ? 1 : 0) - this.lowT) * Math.min(1, dt * 8);
    const tx = this.target.x - rx * sh, ty = this.target.y + this.height + 0.1 * this.aimT - 0.45 * this.lowT, tz = this.target.z - rz * sh;
    const dist = this.dist + (1.9 - this.dist) * this.aimT;

    // accorcia se un edificio sta tra il soggetto e la telecamera
    let want = dist;
    const ex = tx + dx * dist, ez = tz + dz * dist;
    for (const p of world.buildingsNear((tx + ex) / 2, (tz + ez) / 2, dist, this.near, focus.y)) {
      if ((world.topOf?.(p) ?? Infinity) < 1.45) continue;
      const t = segmentHitsPoly(tx, tz, ex, ez, p);
      if (t < 1) want = Math.min(want, Math.max(0.8, t * dist - 0.3));
    }
    this.curDist = want < this.curDist ? want : this.curDist + (want - this.curDist) * Math.min(1, dt * 3);
    const y = Math.min(Math.max(ty + sp * this.curDist, (world.groundAt ? focus.y : 0) + 0.4), world.ceilingAt ? world.ceilingAt(tx + dx * this.curDist, tz + dz * this.curDist, focus.y) : world.ceiling ?? Infinity);
    // fra il soggetto e la telecamera c'è una porta: si abbassa per guardarci sotto
    let cap = Infinity;
    for (const [p, base] of world.lintels ?? []) {
      if (base < focus.y + 1.8 || base > focus.y + 3.6) continue;
      const t = segmentHitsPoly(tx, tz, tx + dx * this.curDist, tz + dz * this.curDist, p);
      if (t < 1) cap = Math.min(cap, ty + (base - 0.2 - ty) / Math.max(t, 0.05));
    }
    this.cap = Math.min(cap, Math.max(this.cap, focus.y + 1.8) + dt * 2.5);
    this.camera.position.set(tx + dx * this.curDist, Math.min(y, this.cap), tz + dz * this.curDist);
    this.camera.lookAt(tx, ty, tz);
  }
}
