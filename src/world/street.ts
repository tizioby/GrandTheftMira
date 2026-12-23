// Cose da usare per strada: panchine (ci si siede e la vita torna piano), cestini da frugare, distributori automatici.
// I posti sono quelli delle decorazioni dei blocchi (props.ts); i distributori li sceglie `vendings` accanto alle vetrine.
import * as THREE from 'three';
import type { ChunkManager, ShopDoor } from './chunks';
import type { Santiago } from '../player/santiago';
import type { Play } from './play';
import { itemById, type Items } from '../player/items';
import type { Props } from './props';
import type { LineData } from './terrain';
import { low } from './collide';
import { pointInPoly } from './geo';

/** vita al secondo seduti in panchina; minuti prima che un cestino si riempia di nuovo */
const REST = 2.5, REFILL = 10;
const _v = new THREE.Vector3();

export class Street {
  prompt: { label: string; run: () => void } | null = null;
  private empty = new Map<string, number>();
  constructor(private world: ChunkManager, private me: Santiago, private play: Play, private items: Items, private h: { cash(n: number, why: string): void; toast(t: string): void; shop(): void }) {}

  /** ogni fotogramma in città, dopo play.update; free: a piedi e libero */
  update(free: boolean) {
    this.prompt = null;
    if (!free || this.play.riding || this.play.hands) return;
    const { x, z } = this.me.pos, c = this.world.chunkAt(x, z)?.props; if (!c) return;
    let best = 1.5;
    const near = (l: number[], reach: number, f: (x: number, z: number, r: number) => void) => { for (let i = 0; i < l.length; i += 3) { const d = Math.hypot(l[i] - x, l[i + 1] - z); if (d < Math.min(best, reach)) { best = d; f(l[i], l[i + 1], l[i + 2]); } } };
    near(c.benches, 1.5, (a, b, r) => { this.prompt = { label: 'Siediti', run: () => this.sit(a, b, r) }; });
    near(c.bins, 1.1, (a, b) => { this.prompt = { label: 'Fruga', run: () => this.rummage(a, b) }; });
    near(c.vending, 1.5, (a, b, r) => { if ((x - a) * Math.sin(r) + (z - b) * Math.cos(r) > 0.2) this.prompt = { label: 'Compra', run: () => { this.me.heading = r + Math.PI; this.h.shop(); } }; });
  }
  private sit(x: number, z: number, r: number) {
    const back: [number, number] = [x + Math.sin(r) * 0.75, z + Math.cos(r) * 0.75];
    // al centro o dal lato da cui si arriva
    const u = Math.max(-0.5, Math.min(0.5, (this.me.pos.x - x) * Math.cos(r) - (this.me.pos.z - z) * Math.sin(r)));
    const at = new THREE.Vector3(x + Math.cos(r) * u, 0.52, z - Math.sin(r) * u);
    this.play.carry({ stop: 'Alzati', out: () => back, view: () => r, step: (dt) => {
      this.me.sit(dt, _v.copy(at), r); this.me.pos.set(at.x, 0, at.z);
      this.me.health = Math.min(100, this.me.health + dt * REST); this.me.stamina = Math.min(100, this.me.stamina + dt * 12);
      return false;
    } });
  }
  private rummage(x: number, z: number) {
    const key = `${Math.round(x)},${Math.round(z)}`, t = this.empty.get(key) ?? 0, me = this.me;
    if (performance.now() < t) { this.h.toast('Già frugato: non c\'è altro'); return; }
    this.empty.set(key, performance.now() + REFILL * 60000);
    const h = Math.atan2(x - me.pos.x, z - me.pos.z), at: [number, number] = [x - Math.sin(h) * 0.75, z - Math.cos(h) * 0.75]; let s = 0;
    me.heading = h; me.pos.x = at[0]; me.pos.z = at[1];
    this.play.carry({ out: () => at, cancel: () => { me.reach = null; }, step: (dt) => {
      s += dt; me.carried(dt, 'Idle_Loop', Math.min(1, s * 4) * 0.22);
      me.reach = { p: new THREE.Vector3(x + Math.cos(s * 9) * 0.07, 0.86 + Math.sin(s * 13) * 0.05, z + Math.sin(s * 7) * 0.07), both: false, up: false };
      me.sport(dt);
      if (s < 1.6) return false;
      me.reach = null; this.found(); return true;
    } });
  }
  private found() {
    const r = Math.random();
    if (r < 0.4) { this.h.toast('Niente di buono'); return; }
    if (r < 0.75) { const n = r > 0.73 ? 20 + Math.floor(Math.random() * 31) : 1 + Math.floor(Math.random() * 8); this.h.cash(n, 'Trovati in un cestino'); this.h.toast(`Hai trovato € ${n}`); return; }
    const ids = ['mela', 'acqua', 'patatine', 'bibita', 'cioccolata', 'sigarette', 'cerotti'], id = ids[Math.floor(Math.random() * ids.length)], n = this.items.add(id, id === 'sigarette' ? 3 : 1);
    this.h.toast(n ? `Hai trovato: ${itemById(id).name}${n > 1 ? ` ×${n}` : ''}` : 'Niente di buono');
  }
}

/** negozi con un distributore accanto (1 = tutti, 2 = uno su due), se c'è posto contro il muro */
const HOSTS: Record<string, number> = { tabacchi: 1, bar: 1, lavanderia: 1, farmacia: 1, alimentari: 1, ristorante: 2, negozio: 2, parrucchiere: 2 };
const segD = (x: number, z: number, p: number[], i: number) => { const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
/** mette i distributori contro il muro, di fianco alle vetrine, dove c'è parete dietro e posto davanti */
export function vendings(P: Props, shops: ShopDoor[], polys: { p: number[] }[], roads: LineData[], inside: (x: number, z: number) => boolean) {
  const wall = (x: number, z: number) => polys.some((o) => Math.abs(o.p[0] - x) < 250 && Math.abs(o.p[1] - z) < 250 && pointInPoly(x, z, o.p));
  for (const d of shops) {
    const every = HOSTS[d.shop.t], seed = Math.abs(Math.round(d.x * 5 + d.z * 11)); if (!every || seed % every) continue;
    const rx = d.nz, rz = -d.nx, L = (d.shop.l ?? 0) * d.width + d.width / 2, R = (d.shop.r ?? 0) * d.width + d.width / 2;
    for (const u of [R + 0.7, -L - 0.7, R + 1.3, -L - 1.3, R + 2.2, -L - 2.2]) {
      const p = (a: number, v: number): [number, number] => [d.x + rx * (u + a) + d.nx * v, d.z + rz * (u + a) + d.nz * v], [x, z] = p(0, 0.5);
      if (!inside(x, z) || ![-0.6, 0, 0.6].every((a) => wall(...p(a, -0.25)) && !wall(...p(a, 0.15)) && !wall(...p(a, 1.6)))) continue;
      if (shops.some((o) => o !== d && Math.hypot(o.x - x, o.z - z) < 2.6 + (o.shop.l ?? 0) * o.width)) continue;
      if (roads.some((q) => { for (let i = 0; i + 3 < q.p.length; i += 2) if (segD(x, z, q.p, i) < q.w / 2 + 0.5) return true; return false; })) continue;
      if (P.solids.some((q) => { for (let i = 0; i < q.length; i += 2) if (Math.hypot(q[i] - x, q[i + 1] - z) < 1.1) return true; return pointInPoly(x, z, q); })) continue;
      const r = Math.atan2(d.nx, d.nz); P.vending.push(x, z, r);
      P.solids.push(low([[-0.48, 0.02], [0.48, 0.02], [0.48, 0.9], [-0.48, 0.9]].flatMap(([a, v]) => p(a, v)), 1.85, true));
      break;
    }
  }
}
