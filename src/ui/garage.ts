// Officina: l'auto entra nel capannone (scena a parte), la telecamera le gira attorno e un menu a sinistra
// elenca le modifiche con i prezzi. Scorrendo le scelte si vedono subito sull'auto; si paga con "Compra".
// Nell'officina di Nicolò si può anche registrare l'auto: diventa di Santiago e resta salvata.
import * as THREE from 'three';
import { Car, WheelPool } from '../vehicle/car';
import { SLOTS, NO_MODS, type Mods, type ModSlot } from '../vehicle/mods';
import { icon } from './icons';

const REGISTER_PRICE = (car: Car) => Math.round((300 + car.model.vmax * 250 + car.model.power * 150) / 10) * 10;

export class Garage {
  readonly scene = new THREE.Scene();
  open = false;
  /** il giocatore ha chiuso: main rimette l'auto in strada */
  onClose?: () => void;
  /** auto registrata (main la salva) */
  onRegister?: (car: Car) => void;
  /** modifiche comprate (main salva se l'auto è di Santiago) */
  onBuy?: (car: Car) => void;
  /** cosa succede registrando un'altra auto */
  registerNote: () => string = () => 'Diventa la tua auto: resta salvata e la ritrovi sempre';
  private car: Car | null = null;
  private canRegister = false;
  private title = 'Officina Cozzi';
  private signDraw: ((t: string) => void) | null = null;
  private bought: Mods = NO_MODS(0);
  private pool = new WheelPool();
  private el: HTMLElement;
  private list: HTMLElement;
  private head: HTMLElement;
  private info: HTMLElement;
  private rows: { label: string; sub?: string; price?: number; swatch?: number; act: () => void; hover?: () => void; owned?: boolean }[] = [];
  private sel = 0;
  private slot: ModSlot | null = null;
  private yaw = 0.8;
  private drag: { x: number; yaw: number } | null = null;
  private idle = 0;

  constructor(hud: HTMLElement, private wallet: { money: number; addMoney(n: number): void }, env: THREE.Texture | null) {
    this.scene.background = new THREE.Color(0x15171a);
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.5;
    this.scene.add(new THREE.HemisphereLight(0xf4f6ff, 0x3a3630, 1.2));
    for (const [x, z] of [[-2.5, -2], [2.5, 2], [0, 0]]) {
      const l = new THREE.PointLight(0xffffff, 14, 14, 1.5);
      l.position.set(x, 3.6, z);
      this.scene.add(l);
    }
    this.room();
    this.scene.add(this.pool.root);

    this.el = document.createElement('div');
    this.el.className = 'garage';
    this.el.innerHTML = `<div class="gm-panel"><div class="gm-head"></div><div class="gm-list"></div><div class="gm-info"></div>
      <div class="gm-keys"><button class="gm-back">${icon('left')} Indietro</button><button class="gm-ok">Scegli</button></div></div>`;
    hud.appendChild(this.el);
    this.head = this.el.querySelector('.gm-head')!;
    this.list = this.el.querySelector('.gm-list')!;
    this.info = this.el.querySelector('.gm-info')!;
    const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    this.el.querySelector('.gm-back')!.addEventListener('pointerdown', (e) => { stop(e); this.back(); });
    this.el.querySelector('.gm-ok')!.addEventListener('pointerdown', (e) => { stop(e); this.rows[this.sel]?.act(); });
    this.el.querySelector('.gm-panel')!.addEventListener('pointerdown', (e) => e.stopPropagation());
    addEventListener('keydown', (e) => {
      if (!this.open) return;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.move(1);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.move(-1);
      else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') this.rows[this.sel]?.act();
      else if (e.code === 'Escape' || e.code === 'Backspace') this.back();
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    // trascinando fuori dal menu si gira attorno all'auto
    addEventListener('pointerdown', (e) => { if (this.open) this.drag = { x: e.clientX, yaw: this.yaw }; });
    addEventListener('pointermove', (e) => { if (this.drag) { this.yaw = this.drag.yaw - (e.clientX - this.drag.x) * 0.008; this.idle = 0; } });
    addEventListener('pointerup', () => { this.drag = null; });
  }

  /** capannone: pavimento in cemento con le righe gialle, pareti in lamiera, banco da lavoro, gomme e pannello degli attrezzi */
  private room() {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d')!;
    g.fillStyle = '#6f6e6a'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.06})`; g.fillRect(Math.random() * 512, Math.random() * 512, 3, 3); }
    for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(20,15,10,.12)'; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 20 + Math.random() * 50, 10 + Math.random() * 30, Math.random() * 3, 0, 7); g.fill(); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
    floor.receiveShadow = true;
    this.scene.add(floor);
    const line = new THREE.MeshStandardMaterial({ color: 0xe8b81c, roughness: 0.6 });
    for (const x of [-1.6, 1.6]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 6).rotateX(-Math.PI / 2), line); l.position.set(x, 0.003, 0); this.scene.add(l); }
    const wall = new THREE.MeshStandardMaterial({ color: 0x8a9098, roughness: 0.5, metalness: 0.4 });
    for (const [x, z, ry] of [[0, -8, 0], [-8, 0, Math.PI / 2], [8, 0, -Math.PI / 2], [0, 8, Math.PI]] as const) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(16, 5), wall); w.position.set(x, 2.5, z); w.rotation.y = ry; this.scene.add(w);
    }
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, rough = 0.6, metal = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
      m.position.set(x, y + h / 2, z); this.scene.add(m); return m;
    };
    box(-3.5, 0, -7.55, 3, 0.9, 0.8, 0x7a2a22, 0.5, 0.3); // banco
    box(-3.5, 0.9, -7.55, 3.05, 0.05, 0.85, 0x3a3a3c, 0.4, 0.6);
    box(-3.5, 1.4, -7.95, 3, 1.4, 0.04, 0x4a4f55, 0.7); // pannello degli attrezzi
    for (let i = 0; i < 9; i++) box(-4.8 + i * 0.32, 1.6 + (i % 3) * 0.4, -7.9, 0.05, 0.28, 0.03, 0xb0b4b8, 0.3, 1);
    const tire = new THREE.TorusGeometry(0.3, 0.12, 8, 16).rotateX(Math.PI / 2);
    const tm = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
    for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(tire, tm); t.position.set(6.9, 0.12 + i * 0.24, -6.8); this.scene.add(t); }
    box(6.6, 0, 4.5, 0.9, 1.6, 0.5, 0xb11d1d, 0.4, 0.3); // carrello degli attrezzi
    // neon al soffitto
    for (const z of [-3, 0, 3]) { const n = box(0, 4.2, z, 2.4, 0.06, 0.18, 0xffffff); (n.material as THREE.MeshStandardMaterial).emissive.set(0xffffff); }
    // insegna
    const s = document.createElement('canvas'); s.width = 512; s.height = 96;
    const sg = s.getContext('2d')!;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.68), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(s) }));
    const map = (sign.material as THREE.MeshBasicMaterial).map!;
    map.colorSpace = THREE.SRGBColorSpace;
    this.signDraw = (t: string) => {
      sg.fillStyle = '#1d3f6e'; sg.fillRect(0, 0, 512, 96);
      let size = 54; sg.font = `bold ${size}px system-ui, sans-serif`;
      while (sg.measureText(t).width > 480 && size > 20) { size -= 2; sg.font = `bold ${size}px system-ui, sans-serif`; }
      sg.fillStyle = '#f2f2f2'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText(t, 256, 50);
      map.needsUpdate = true;
    };
    this.signDraw('OFFICINA COZZI');
    sign.position.set(1.8, 3.4, -7.98); this.scene.add(sign);
  }

  /** name: nome dell'officina; solo in quella di Nicolò si registra l'auto */
  show(car: Car, canRegister: boolean, name = 'Officina Cozzi') {
    this.car = car; this.canRegister = canRegister; this.open = true; this.title = name;
    this.signDraw?.(name.toUpperCase());
    // senza modifiche la vernice è quella originale (-1, fuori catalogo)
    this.bought = car.mods ? { ...car.mods } : NO_MODS(-1);
    this.scene.add(car.root);
    car.root.position.set(0, 0, 0); car.root.rotation.set(0, 0, 0);
    this.yaw = 0.8; this.idle = 0;
    this.slot = null; this.sel = 0;
    this.el.classList.add('open');
    this.menu();
  }
  hide() {
    if (!this.open) return;
    this.open = false;
    this.el.classList.remove('open');
    this.preview(null);
    this.onClose?.();
  }

  /** ogni frame: telecamera che gira piano attorno all'auto */
  frame(dt: number, camera: THREE.PerspectiveCamera) {
    const car = this.car!;
    this.idle += dt;
    if (this.idle > 2.5 && !this.drag) this.yaw += dt * 0.25;
    const r = Math.min(6.4, Math.max(5.2, car.model.L * 1.25));
    camera.position.set(Math.sin(this.yaw) * r - 1.2, 1.9, Math.cos(this.yaw) * r);
    camera.lookAt(-0.9, 0.6, 0);
    this.pool.begin(); car.drawWheels(this.pool); this.pool.end();
  }

  // ---------- menu ----------
  private move(d: number) {
    if (!this.rows.length) return;
    this.sel = (this.sel + d + this.rows.length) % this.rows.length;
    this.rows[this.sel].hover?.();
    this.draw();
  }
  private back() {
    if (this.slot) { const k = SLOTS.indexOf(this.slot); this.slot = null; this.preview(null); this.menu(); this.sel = k + (this.registerRow ? 1 : 0); this.draw(); }
    else this.hide();
  }
  /** sconto sui pezzi (missioni di Tullio): frazione da pagare */
  discount = () => 1;
  private get registerRow() { return this.canRegister && !this.car!.owned; }

  private menu() {
    const car = this.car!;
    this.rows = [];
    if (this.registerRow) {
      const price = REGISTER_PRICE(car);
      this.rows.push({ label: 'Registra veicolo', sub: this.registerNote(), price, act: () => {
        if (!this.pay(price)) return;
        car.owned = true;
        this.onRegister?.(car);
        this.flash('Veicolo registrato a nome di Santiago Donini');
        this.menu(); this.sel = 0; this.draw();
      } });
    }
    for (const s of SLOTS) {
      const cur = this.bought[s.key];
      this.rows.push({ label: s.name, sub: `${s.group} · ${s.choices[cur]?.n ?? 'Originale'}`, act: () => this.open_(s) });
    }
    this.draw();
  }
  private open_(s: ModSlot) {
    this.slot = s;
    this.rows = s.choices.map((c, i) => ({
      label: c.n, price: Math.round(c.price * this.discount()), swatch: c.swatch, owned: this.bought[s.key] === i,
      hover: () => this.preview({ ...this.bought, [s.key]: i }),
      act: () => {
        if (this.bought[s.key] === i) return;
        if (!this.pay(Math.round(c.price * this.discount()))) return;
        this.bought[s.key] = i;
        this.car!.applyMods(this.bought);
        this.onBuy?.(this.car!);
        this.flash(`${s.name}: ${c.n}`);
        this.rows.forEach((r, k) => (r.owned = k === i));
        this.draw();
      },
    }));
    this.sel = Math.max(0, this.bought[s.key]);
    this.rows[this.sel]?.hover?.();
    this.draw();
  }
  private preview(m: Mods | null) { this.car?.applyMods(m ?? this.bought); }
  private pay(price: number) {
    if (this.wallet.money < price) { this.flash('Non hai abbastanza soldi', true); return false; }
    this.wallet.addMoney(-price);
    return true;
  }
  private flash(t: string, bad = false) {
    this.info.textContent = t;
    this.info.classList.toggle('bad', bad);
    this.info.classList.remove('show'); void this.info.offsetWidth; this.info.classList.add('show');
    this.draw();
  }
  private draw() {
    const car = this.car!;
    this.head.innerHTML = `<b>${this.slot ? this.slot.name : this.title}</b><span>${car.model.name}${car.owned ? ' · tua' : ''}</span><em>€ ${this.wallet.money.toLocaleString('it-IT')}</em>`;
    this.list.innerHTML = this.rows.map((r, i) => `<div class="gm-row${i === this.sel ? ' on' : ''}${r.owned ? ' own' : ''}" data-i="${i}">
      ${r.swatch !== undefined ? `<i class="gm-sw" style="background:#${r.swatch.toString(16).padStart(6, '0')}"></i>` : ''}
      <span>${r.label}${r.sub ? `<small>${r.sub}</small>` : ''}</span>
      <b>${r.owned ? 'montato' : r.price === undefined ? '' : r.price === 0 ? 'gratis' : `€ ${r.price.toLocaleString('it-IT')}`}</b></div>`).join('');
    this.list.querySelectorAll<HTMLElement>('.gm-row').forEach((row) => row.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const i = Number(row.dataset.i);
      if (i === this.sel) this.rows[i].act();
      else { this.sel = i; this.rows[i].hover?.(); this.draw(); }
    }));
    this.list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
}
