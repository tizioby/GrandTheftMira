// Ruota delle armi e degli oggetti: otto spicchi (corpo a corpo, sei categorie di armi, oggetti) attorno a un centro
// con nome, colpi o scorte e statistiche. Mentre è aperta il gioco va al rallentatore.
// PC: tieni premuto Tab, muovi il mouse verso uno spicchio, rotella per cambiare arma nello spicchio, rilascia per prenderla.
// Telefono: tocca l'arma in alto a destra, poi tocca o trascina su uno spicchio; le frecce ai lati della ruota cambiano arma nello spicchio.
import { WEAPONS, CATEGORIES, weaponBars, gunSvg, type Weapons } from '../player/weapons';
import { ITEMS, itemById, type Item, type Items } from '../player/items';
import { icon, type IconName } from './icons';

type Entry = { w: number } | { item: string };
const SLOTS = [...CATEGORIES.map((c) => ({ id: c.id, name: c.name })), { id: 'oggetti', name: 'Oggetti' }];
const KIND_ICON: Record<Item['kind'], IconName> = { eat: 'food', drink: 'cup', smoke: 'smoke', vape: 'smoke', cure: 'cross' };
export const itemIcon = (id: string) => KIND_ICON[itemById(id).kind];
const N = SLOTS.length, R0 = 88, R1 = 196, RC = 142;

export class Wheel {
  open = false;
  private hl = 0;
  private pick: Record<string, number> = {};
  private el: HTMLElement;
  private ring: HTMLElement;
  private segs: SVGPathElement[] = [];
  private slots: HTMLElement[] = [];
  private center: HTMLElement;
  private arrows: HTMLElement[] = [];
  private cursor = { x: 0, y: 0 };
  private dragging = false;

  constructor(hud: HTMLElement, private weapons: Weapons, private items: Items, private canvas: HTMLCanvasElement) {
    this.el = document.createElement('div');
    this.el.className = 'wsel';
    const seg = (i: number) => {
      const a0 = ((i - 0.5) / N) * Math.PI * 2 - Math.PI / 2 + 0.012, a1 = ((i + 0.5) / N) * Math.PI * 2 - Math.PI / 2 - 0.012;
      const p = (r: number, a: number) => `${(200 + Math.cos(a) * r).toFixed(1)} ${(200 + Math.sin(a) * r).toFixed(1)}`;
      return `M${p(R1, a0)} A${R1} ${R1} 0 0 1 ${p(R1, a1)} L${p(R0, a1)} A${R0} ${R0} 0 0 0 ${p(R0, a0)}Z`;
    };
    this.el.innerHTML = `<button class="wh-arrow l" aria-label="Arma precedente">${icon('left')}</button><div class="wh-ring"><svg viewBox="0 0 400 400">${SLOTS.map((_, i) => `<path class="wh-seg" d="${seg(i)}"/>`).join('')}</svg><div class="wh-center"></div></div><button class="wh-arrow r" aria-label="Arma successiva">${icon('right')}</button>`;
    hud.appendChild(this.el);
    this.ring = this.el.querySelector('.wh-ring')!;
    this.center = this.el.querySelector('.wh-center')!;
    this.arrows = [...this.el.querySelectorAll('.wh-arrow')] as HTMLElement[];
    this.arrows.forEach((b, i) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.cycle(i ? 1 : -1); }));
    this.segs = [...this.el.querySelectorAll('.wh-seg')] as SVGPathElement[];
    SLOTS.forEach((s, i) => {
      const a = (i / N) * Math.PI * 2 - Math.PI / 2;
      const d = document.createElement('div');
      d.className = 'wh-slot';
      d.style.left = `${((200 + Math.cos(a) * RC) / 4).toFixed(2)}%`;
      d.style.top = `${((200 + Math.sin(a) * RC) / 4).toFixed(2)}%`;
      d.dataset.name = s.name;
      this.ring.appendChild(d);
      this.slots.push(d);
    });

    // tocco e mouse sopra la ruota
    const pointAt = (e: PointerEvent) => {
      const r = this.ring.getBoundingClientRect();
      const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
      return { x: (x / r.width) * 400, y: (y / r.height) * 400 };
    };
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if ((e.target as HTMLElement).closest('.wh-arrow')) return;
      const p = pointAt(e), d = Math.hypot(p.x, p.y);
      if (d > R1 + 30) { this.hide(false); return; }
      this.dragging = true;
      if (d > R0 * 0.7) this.highlight(p.x, p.y);
    });
    this.el.addEventListener('pointermove', (e) => {
      if (document.pointerLockElement === this.canvas) return;
      const p = pointAt(e), d = Math.hypot(p.x, p.y);
      // fuori dalla ruota (verso le frecce) lo spicchio scelto non cambia
      if ((this.dragging || e.pointerType === 'mouse') && d > R0 * 0.7 && d < R1 + 30) this.highlight(p.x, p.y);
    });
    this.el.addEventListener('pointerup', (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      const p = pointAt(e);
      if (Math.hypot(p.x, p.y) > R0 * 0.7 && Math.hypot(p.x, p.y) < R1 + 30) this.hide(true);
    });
    // PC: Tab tenuto premuto apre la ruota, rilasciato prende l'arma
    addEventListener('keydown', (e) => {
      if (e.code !== 'Tab') return;
      e.preventDefault();
      if (!e.repeat && !this.open && this.enabled) this.show();
    });
    addEventListener('keyup', (e) => { if (e.code === 'Tab' && this.open) { e.preventDefault(); this.hide(true); } });
    addEventListener('mousemove', (e) => {
      if (!this.open || document.pointerLockElement !== this.canvas) return;
      this.cursor.x += e.movementX; this.cursor.y += e.movementY;
      const l = Math.hypot(this.cursor.x, this.cursor.y);
      if (l > 160) { this.cursor.x *= 160 / l; this.cursor.y *= 160 / l; }
      if (l > 40) this.highlight(this.cursor.x, this.cursor.y);
    });
    addEventListener('wheel', (e) => { if (this.open) { e.preventDefault(); this.cycle(e.deltaY > 0 ? 1 : -1); } }, { passive: false });
  }

  /** in auto, nei menu e nei negozi niente ruota */
  enabled = true;

  private entries(slot: number): Entry[] {
    const id = SLOTS[slot].id;
    if (id === 'oggetti') return this.items.owned.map((i) => ({ item: i.id }));
    return WEAPONS.map((w, i) => ({ w, i })).filter(({ w }) => w.cat === id && this.weapons.owned.has(w.id)).map(({ i }) => ({ w: i }));
  }
  private chosen(slot: number): Entry | null {
    const list = this.entries(slot);
    if (!list.length) return null;
    const k = Math.min(list.length - 1, this.pick[SLOTS[slot].id] ?? 0);
    return list[k];
  }
  /** spicchio dell'arma o dell'oggetto in mano */
  private currentSlot() {
    if (this.items.current) return N - 1;
    return Math.max(0, SLOTS.findIndex((s) => s.id === this.weapons.weapon.cat));
  }

  show() {
    if (this.open) return;
    this.open = true;
    this.cursor.x = this.cursor.y = 0;
    // ogni spicchio parte dall'arma che si ha in mano in quella categoria
    if (this.items.current) { const k = this.items.owned.findIndex((i) => i.id === this.items.current); if (k >= 0) this.pick.oggetti = k; }
    else { const cat = this.weapons.weapon.cat, k = this.entries(this.currentSlot()).findIndex((e) => 'w' in e && e.w === this.weapons.index); if (k >= 0) this.pick[cat] = k; }
    this.hl = this.currentSlot();
    this.el.classList.add('open');
    document.body.classList.add('wheel-open');
    this.render();
  }
  hide(equip: boolean) {
    if (!this.open) return;
    this.open = false;
    this.dragging = false;
    this.el.classList.remove('open');
    document.body.classList.remove('wheel-open');
    if (!equip) return;
    const e = this.chosen(this.hl);
    if (!e) return;
    if ('w' in e) { this.items.equip(null); this.weapons.select(e.w); }
    else { this.weapons.select(0); this.items.equip(e.item); }
  }

  private highlight(x: number, y: number) {
    let a = Math.atan2(y, x) + Math.PI / 2;
    if (a < 0) a += Math.PI * 2;
    const i = Math.round((a / (Math.PI * 2)) * N) % N;
    if (i !== this.hl) { this.hl = i; this.render(); }
  }
  private cycle(dir: number) {
    const list = this.entries(this.hl), id = SLOTS[this.hl].id;
    if (list.length < 2) return;
    this.pick[id] = ((this.pick[id] ?? 0) + dir + list.length) % list.length;
    this.render();
  }

  private render() {
    this.segs.forEach((s, i) => s.classList.toggle('on', i === this.hl));
    const cur = this.currentSlot();
    this.slots.forEach((d, i) => {
      const e = this.chosen(i), list = this.entries(i);
      let pic = '<span class="wh-empty">vuoto</span>';
      if (e && 'w' in e) pic = e.w === 0 ? `<span class="wh-ic">${icon('fist')}</span>` : gunSvg(WEAPONS[e.w].id);
      else if (e) pic = `<span class="wh-ic">${icon(itemIcon(e.item))}</span><em>${this.items.count(e.item)}</em>`;
      d.innerHTML = `${pic}${list.length > 1 ? `<small>${Math.min(list.length, (this.pick[SLOTS[i].id] ?? 0) + 1)}/${list.length}</small>` : ''}`;
      d.classList.toggle('on', i === this.hl);
      d.classList.toggle('cur', i === cur);
    });
    // centro: cosa c'è nello spicchio scelto
    const e = this.chosen(this.hl), many = this.entries(this.hl).length > 1;
    for (const b of this.arrows) b.classList.toggle('off', !many);
    let body = `<b>${SLOTS[this.hl].name}</b><small>vuoto</small>`;
    if (e && 'w' in e) {
      const w = WEAPONS[e.w];
      body = `<small>${SLOTS[this.hl].name}</small><b>${w.name}</b>`;
      if (e.w > 0) body += (w.melee ? '' : `<em>${this.weapons.ammoOf(w.id)} / ${w.mag}</em>`) + weaponBars(w).slice(0, 4).map(([n, v, t]) => `<div class="bar"><span>${n}</span><i><u style="width:${Math.round(v * 100)}%"></u></i><em>${t}</em></div>`).join('');
      else body += `<p>${w.desc}</p>`;
    } else if (e) {
      const it = ITEMS.find((i) => i.id === e.item)!;
      body = `<small>Oggetti</small><b>${it.name}</b><em>× ${this.items.count(it.id)}</em><p>${it.desc}</p>`;
    }
    this.center.innerHTML = body;
  }
}
