// Mangiare al bar e al ristorante: ci si siede su uno sgabello o a un tavolino, si ordina e si consuma lì (niente finisce in tasca).
import * as THREE from 'three';
import type { Santiago } from './santiago';
import { GROCERY, itemById, type Items } from './items';
import type { StoreMenu, StoreRow } from '../ui/store';
import { icon } from '../ui/icons';
import { itemIcon } from '../ui/wheel';

/** posto a sedere: dove sta il bacino, verso dove guarda */
export interface Seat { x: number; z: number; h: number; y: number }
const _v = new THREE.Vector3();

export class Dining {
  private seat: Seat | null = null;
  private back = { x: 0, z: 0 };
  private eating = false;
  private name = '';
  private type = 'bar';
  constructor(private me: Santiago, private items: Items, private store: StoreMenu) {}
  get on() { return !!this.seat; }

  sit(s: Seat, name: string, type: string) {
    this.seat = s; this.name = name; this.type = type; this.back = { x: this.me.pos.x, z: this.me.pos.z };
    this.me.pos.set(s.x, 0, s.z); this.update(0); this.menu();
  }
  private menu() {
    const dishes = GROCERY[this.type].flatMap((p) => p.ids);
    this.store.show(this.name, 'Cosa prendi?', () => [...dishes.map((id): StoreRow => {
      const it = itemById(id);
      return { label: it.name, sub: it.desc, price: it.price, pic: `<span class="gm-ic">${icon(itemIcon(id))}</span>`, act: () => {
        if (!this.store.pay(it.price)) return;
        this.eating = true; this.store.hide();
        this.items.serve(id, () => { this.eating = false; if (this.seat) this.menu(); });
      } };
    }), { label: 'Alzati', act: () => this.store.back() }], false, () => { if (!this.eating) this.up(); });
  }
  /** in piedi, dov'era prima di sedersi */
  up() {
    if (!this.seat) return;
    const h = this.seat.h; this.seat = null; this.eating = false; this.items.drop();
    this.me.root.rotation.set(0, h, 0); this.me.place(this.back.x, this.back.z, h);
  }
  /** via senza rialzarsi (morte, arresto, uscita) */
  clear() { this.seat = null; this.eating = false; this.items.drop(); }
  /** al posto di santiago.update mentre è seduto */
  update(dt: number) {
    const s = this.seat; if (!s) return;
    this.me.sit(dt, _v.set(s.x, s.y, s.z), s.h); this.me.pose();
  }
}
