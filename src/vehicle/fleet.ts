// Le auto di Santiago: una in strada, le altre nei garage comprati (estate.ts). Salvate in `gtm-auto`.
import { Car } from './car';
import { modelById, type CarModel } from './models';
import type { Mods } from './mods';
import type { Vehicles } from './traffic';
import { estateById, type Estates } from '../world/estate';

/** auto salvata: in strada (x, z, h) o in un garage (g, posto s) */
export interface Saved { id: string; paint: number; mods: Mods | null; x: number; z: number; h: number; g?: string; s?: number }
const KEY = 'gtm-auto', OLD = 'gtm-mycar';

export class Fleet {
  /** in strada, l'ultima usata in fondo */
  street: Car[] = [];
  parked: Saved[] = [];
  constructor(private vehicles: Vehicles, private estates: Estates) {
    let list: Saved[] = [];
    try {
      const old = localStorage.getItem(OLD), d = JSON.parse(localStorage.getItem(KEY) || (old ? `[${old}]` : '[]'));
      if (Array.isArray(d)) list = d.filter((c) => c && modelById(c.id));
    } catch { /* salvataggio rovinato: si ignora */ }
    for (const d of list) {
      if (d.g && estates.has(d.g)) this.parked.push(d);
      else this.out(d, d.x, d.z, d.h);
    }
    if (localStorage.getItem(OLD)) { localStorage.removeItem(OLD); this.save(); }
  }
  save() {
    const s = this.street.map((c): Saved => ({ id: c.model.id, paint: c.basePaint, mods: c.mods, x: c.pos.x, z: c.pos.z, h: c.heading }));
    localStorage.setItem(KEY, JSON.stringify([...s, ...this.parked]));
  }
  get size() { return this.street.length + this.parked.length; }
  /** una in strada più i posti nei garage */
  get capacity() { return 1 + this.estates.garages.reduce((n, g) => n + g.spots, 0); }
  /** l'ultima auto usata fra quelle in strada */
  get last(): Car | null { return this.street[this.street.length - 1] ?? null; }
  /** auto che resta senza posto se ne arriva un'altra (null: c'è posto) */
  get outgoing(): Car | null { return this.size < this.capacity ? null : this.street[0] ?? null; }
  /** primo posto libero in un garage (-1: pieno) */
  free(g: string) {
    const n = estateById(g)?.spots ?? 0;
    for (let s = 0; s < n; s++) if (!this.parked.some((c) => c.g === g && c.s === s)) return s;
    return -1;
  }
  /** un'auto vera diventa di Santiago; se non c'è posto, quella più vecchia in strada non lo è più */
  adopt(c: Car) {
    const o = this.outgoing;
    if (o) { o.owned = false; this.street = this.street.filter((q) => q !== o); }
    c.owned = true; this.street.push(c); this.save();
  }
  /** usata adesso: diventa l'ultima */
  touch(c: Car) { if (c.owned && this.street.includes(c)) this.street = [...this.street.filter((q) => q !== c), c]; this.save(); }
  private out(d: Saved, x: number, z: number, h: number) {
    const c = this.vehicles.add(new Car(modelById(d.id)!, d.paint));
    c.owned = true; if (d.mods) c.applyMods(d.mods); c.place(x, z, h); this.street.push(c);
    return c;
  }
  /** nuova, messa in strada */
  buyStreet(m: CarModel, paint: number, x: number, z: number, h: number) { const c = this.vehicles.add(new Car(m, paint)); c.place(x, z, h); this.adopt(c); return c; }
  /** nuova, consegnata in garage */
  buyParked(m: CarModel, paint: number, g: string) { this.parked.push({ id: m.id, paint, mods: null, x: 0, z: 0, h: 0, g, s: this.free(g) }); this.save(); }
  /** dalla strada al garage */
  park(c: Car, g: string) {
    const s = this.free(g);
    if (s < 0) return false;
    this.parked.push({ id: c.model.id, paint: c.basePaint, mods: c.mods, x: 0, z: 0, h: 0, g, s });
    this.street = this.street.filter((q) => q !== c); this.vehicles.remove(c); this.save();
    return true;
  }
  /** dal garage alla strada */
  take(g: string, s: number, x: number, z: number, h: number) {
    const d = this.parked.find((c) => c.g === g && c.s === s);
    if (!d) return null;
    this.parked = this.parked.filter((c) => c !== d);
    const c = this.out(d, x, z, h); this.save();
    return c;
  }
  /** copie da mostrare dentro il garage */
  show(g: string) { return this.parked.filter((c) => c.g === g).map((d) => { const car = new Car(modelById(d.id)!, d.paint); if (d.mods) car.applyMods(d.mods); return { car, slot: d.s! }; }); }
}
