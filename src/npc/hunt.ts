// Inseguitori di una missione con le regole della polizia a tre stelle: stessa guida (pursuit.ts), stessi colpi, stessa vista;
// chi resta indietro ricompare più vicino, col tempo si calmano, e si seminano restando nascosti.
import * as THREE from 'three';
import type { Car } from '../vehicle/car';
import type { Vehicles } from '../vehicle/traffic';
import { Pilot } from '../vehicle/pilot';
import type { ChunkManager } from '../world/chunks';
import { CALM, CALMING, HIDE, SEARCH } from './police';
import { pursue, straight, track, type Pack, type Pursuer } from './pursuit';
import { hidden } from './sight';

interface Hunter extends Pursuer { seeT: number; lost: number }

export class Hunt implements Pack {
  readonly units: Hunter[];
  readonly trail: { x: number; z: number }[] = [];
  readonly last = new THREE.Vector2();
  readonly s: { pos: THREE.Vector3; speed: number; car: Car; off: boolean };
  unseenT = 0;
  private hideT = 0;
  private heat = 0;
  get calm() { return THREE.MathUtils.clamp((this.heat - CALM[this.stars]) / CALMING, 0, 1); }
  get radius() { return SEARCH[this.stars]; }
  /** 0..1: quanto manca a seminarli */
  get hidden() { return Math.min(1, this.hideT / (HIDE[this.stars] * (1 - 0.55 * this.calm))); }

  constructor(readonly world: ChunkManager, readonly vehicles: Vehicles, cars: Car[], prey: Car, /** quanto insistono, in stelle della polizia */ readonly stars = 3) {
    this.s = { pos: prey.pos, speed: 0, car: prey, off: false };
    this.last.set(prey.pos.x, prey.pos.z);
    this.units = cars.map((car, i) => ({ car, pilot: new Pilot(), path: [], pathT: 0, goal: null, roam: false, block: false, trail: -1, ram: 2 + i, sees: true, direct: true, seeT: i * 0.12, lost: 0,
      // SUV e familiari al passo di una pattuglia
      base: Math.max(1, 1.08 / car.model.vmax) * 1.08 }));
  }
  /** restituisce la forza dei colpi dati a Santiago in questo fotogramma */
  step(dt: number) {
    const s = this.s, p = s.pos; let hit = 0;
    s.speed = Math.abs(s.car.speed); this.heat += dt;
    const fleeing = s.speed > 4;
    track(this);
    for (const u of this.units) {
      const c = u.car, d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z);
      // da calmi tengono 34 m: sotto le tre stelle non vedono fin lì, così chi continua a correre li semina anche su un rettilineo
      if ((u.seeT -= dt) <= 0) { u.seeT = 0.25; u.sees = d < 70 * (1 - (this.stars < 3 ? 0.62 : 0.4) * this.calm) && !hidden(this.world, c.pos.x, c.pos.z, p.x, p.z, 0, false, c.rect); u.direct = straight(this, u, d); }
      hit += pursue(this, u, dt, d, fleeing);
      u.lost = !u.sees && d > 75 && this.unseenT < 5 && this.calm < 0.5 ? u.lost + dt : Math.max(0, u.lost - dt);
      if (u.lost > 0.7) this.rejoin(u);
    }
    if (this.units.some((u) => u.sees)) { this.unseenT = this.hideT = 0; this.last.set(p.x, p.z); }
    else {
      this.unseenT += dt;
      if (this.unseenT < 2.5) this.last.set(p.x, p.z);
      this.hideT += dt * (Math.hypot(p.x - this.last.x, p.z - this.last.y) > this.radius ? 1 : 0.6);
    }
    return hit;
  }
  /** rimasto indietro: ricompare sulla scia, alle spalle di Santiago e fuori dalla vista */
  private rejoin(u: Hunter) {
    const T = this.trail, p = this.s.pos, eye = this.vehicles.eye;
    for (let i = T.length - 2; i > 0; i--) {
      const q = T[i], d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < 55) continue;
      if (d > 130) return;
      if (eye) { const e = eye.matrixWorld.elements, x = q.x - eye.position.x, z = q.z - eye.position.z; if (x * -e[8] + z * -e[10] > 0.3 * Math.hypot(x, z)) continue; }
      if (this.vehicles.cars.some((c) => c !== u.car && Math.hypot(c.pos.x - q.x, c.pos.z - q.z) < 8)) continue;
      const h = Math.atan2(T[i + 1].x - q.x, T[i + 1].z - q.z);
      u.car.place(q.x, q.z, h); u.car.vel.set(Math.sin(h) * 14, Math.cos(h) * 14);
      u.trail = i; u.lost = -6; u.path = [];
      return;
    }
  }
}
