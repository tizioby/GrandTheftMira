// Chi sta di guardia nelle missioni: gira fra i suoi punti, si volta verso ciò che nota e, se vede Santiago abbastanza a lungo, lo scopre.
import type { Collider } from '../world/collide';
import { noticing, type Sneak } from './sight';
import type { Person } from './people';

export class Watch {
  /** 0..1: quanto l'hanno notato */
  level = 0;
  private units: { p: Person; path: { x: number; z: number }[]; i: number; wait: number; t: number; look: number }[];
  constructor(list: { p: Person; path: { x: number; z: number }[] }[], private range: number) {
    this.units = list.map((u, i) => ({ ...u, i: 0, wait: 0, t: i * 3, look: u.p.heading }));
  }
  get people() { return this.units.map((u) => u.p); }
  update(dt: number, w: Collider, me: { x: number; z: number }, s: Sneak) {
    let k = 0;
    for (const u of this.units) {
      const p = u.p; if (!p.alive) continue;
      const n = noticing(w, p.pos.x, p.pos.z, p.heading, me.x, me.z, s, this.range, 3); u.t += dt;
      if (n) { k = Math.max(k, n); p.goal = { x: p.pos.x, z: p.pos.z, v: 0, h: Math.atan2(me.x - p.pos.x, me.z - p.pos.z) }; u.wait = 1.6; continue; }
      if (u.wait > 0) { u.wait -= dt; if (p.goal) p.goal.h = u.look + Math.sin(u.t * 0.7) * 0.9; continue; }
      if (u.path.length < 2) { p.goal = { x: u.path[0].x, z: u.path[0].z, v: 1.2, h: u.look + Math.sin(u.t * 0.45) * 0.8 }; continue; }
      const q = u.path[u.i]; p.goal = { x: q.x, z: q.z, v: 1.25 };
      if (Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 0.9) { u.i = (u.i + 1) % u.path.length; u.wait = 2.4; u.look = p.heading; p.goal = { x: p.pos.x, z: p.pos.z, v: 0, h: p.heading }; }
    }
    this.level = Math.max(0, Math.min(1, this.level + (k ? k * 0.72 : -0.3) * dt));
    return this.level >= 1;
  }
}
