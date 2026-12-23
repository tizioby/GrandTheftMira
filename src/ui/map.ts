// Minimappa (in alto a sinistra, ruota con la telecamera) e mappa intera (si apre toccando la minimappa).
// Le immagini vengono da public/map/tiles (generate da tools/build-minimap.ts): tasselli da 1024 m a 1 px/m
// e una panoramica di tutta Mira per quando la mappa è rimpicciolita.

import { STYLES, styleOf } from '../player/catalog';
import { ICONS, drawIcon, icon, type IconName } from './icons';
import { ESTATES, type Estate } from '../world/estate';
import { HOME, GARAGE, STATION, VILLA, WAREHOUSE, MALL, HALL, NICOLO, CLINIC, FACTORY } from '../world/places';
import { findPath, Follow, type Path } from '../world/nav';

const BASE = import.meta.env.BASE_URL;

export interface Marker { kind: 'shop' | 'mission' | 'car' | 'player' | 'place' | 'waypoint' | 'sale' | 'side'; x: number; z: number; label?: string; sub?: string; icon?: string; estate?: boolean }

const SHOP_ICON: Record<string, [string, string]> = {
  bar: ['cup', 'Bar'], ristorante: ['fork', 'Ristorante'], alimentari: ['cart', 'Alimentari'],
  farmacia: ['cross', 'Farmacia'], tabacchi: ['smoke', 'Tabacchi'], negozio: ['bag', 'Negozio'],
  lavanderia: ['drop', 'Lavanderia'], vestiti: ['shirt', 'Abbigliamento'], parrucchiere: ['scissors', 'Parrucchiere'], armeria: ['target', 'Armeria'], officina: ['wrench', 'Officina'],
  banca: ['bank', 'Banca'], gioielleria: ['gem', 'Gioielleria'],
};
const KIND_COLOR: Record<Marker['kind'], string> = { side: '#4cc9f0', sale: '#49e58f', waypoint: '#ff2d95', place: '#ff8ac4', shop: '#dcdce2', mission: '#ffc23d', car: '#ff2d95', player: '#ffffff' };

/** icona di un immobile */
export const estateIcon = (e: Estate): IconName => (e.shop ? (SHOP_ICON[e.shop][0] as IconName) : e.spots ? 'car' : 'home');

/** immagini e punti d'interesse della mappa, condivisi da minimappa e mappa intera */
export class MapData {
  tile = 1024; nx = 0; nz = 0; ox = 0; oz = 0;
  overview: HTMLImageElement | null = null;
  /** larghezza e altezza della panoramica in metri */
  om: [number, number] = [1, 1];
  markers: Marker[] = [];
  /** elenco delle missioni (public/missions/index.json) */
  missions: { id: string; numero: number; titolo: string; inizio: { x: number; z: number; luogo: string } }[] = [];
  /** missioni secondarie disponibili */
  setSides(list: { titolo: string; luogo: string; x: number; z: number }[]) {
    this.markers = this.markers.filter((m) => m.kind !== 'side');
    for (const s of list) this.markers.push({ kind: 'side', x: s.x, z: s.z, label: s.titolo, sub: `Secondaria · ${s.luogo}`, icon: 'chat' });
  }
  /** immobili: comprati (dove si vive: Casa) e in vendita */
  setEstates(own: (id: string) => boolean, live: string) {
    this.markers = this.markers.filter((m) => !m.estate);
    const home = this.markers.find((m) => m.x === HOME.x && m.z === HOME.z);
    if (home) home.label = live ? 'Da Nicolò' : 'Casa';
    for (const e of ESTATES) this.markers.push({ estate: true, kind: own(e.id) ? 'place' : 'sale', x: e.x, z: e.z, label: live === e.id ? `Casa: ${e.n}` : e.n, sub: own(e.id) ? 'Tua' : `In vendita, € ${e.price.toLocaleString('it-IT')}`, icon: estateIcon(e) });
  }
  /** tutti i negozi di Mira */
  shops: { t: string; n: string; x: number; z: number }[] = [];
  private tiles = new Map<string, HTMLImageElement | null>();
  /** segnalino scelto dal giocatore (o dalla missione) e percorso fin lì */
  waypoint: { x: number; z: number; label: string } | null = null;
  path: Path | null = null;
  follow: Follow | null = null;
  /** si sta calcolando (dopo una svolta sbagliata resta la strada vecchia finché non c'è la nuova) */
  busy = false;
  onArrive: () => void = () => {};
  private last = 0; private lost = 0; private from = 0; private now = 0;
  /** ultima posizione nota: verso in cui guarda l'auto (null a piedi) e velocità */
  private who: { car: boolean; heading: number; speed: number } = { car: false, heading: 0, speed: 0 };
  /** tracciato fisso (gara): non si ricalcola */
  private fixed = false;

  /** mette il segnalino e calcola la strada da (px, pz) */
  async setWaypoint(x: number, z: number, label: string, px: number, pz: number) {
    this.clearWaypoint(); this.waypoint = { x, z, label };
    await this.reroute(px, pz);
  }
  /** segnalino col percorso già deciso, coppie x, z */
  setLine(x: number, z: number, label: string, p: number[]) {
    this.waypoint = { x, z, label }; this.fixed = true;
    const at = [0]; for (let i = 2; i < p.length; i += 2) at.push(at[at.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
    this.path = { p, at, turns: [], length: at[at.length - 1], streets: [], car: true }; this.follow = new Follow(this.path);
  }
  clearWaypoint() { this.waypoint = null; this.path = null; this.follow = null; this.fixed = false; this.lost = 0; }
  /** metri di percorso da fare (0 se non c'è) */
  get routeLeft() { return this.follow?.left ?? 0; }
  private async reroute(px: number, pz: number) {
    const w = this.waypoint;
    if (!w || this.busy) return;
    this.busy = true; this.last = this.now; const { car, heading, speed } = this.who;
    try {
      const r = await findPath({ x: px, z: pz }, w, car, car ? heading : null, Math.abs(speed) > 3 ? 22 : 7);
      if (this.waypoint !== w || this.fixed || (!r && this.path)) return;
      this.path = r; this.follow = r && new Follow(r); this.lost = 0; if (r) { this.follow!.step(px, pz); this.from = this.follow!.off; }
    } finally { this.busy = false; }
  }
  /** ogni fotogramma: avanza sul percorso, ricalcola appena si sbaglia strada o si sale e scende dall'auto, avvisa all'arrivo */
  track(dt: number, px: number, pz: number, car: { heading: number; speed: number } | null, heading = 0) {
    this.now += dt; this.who = { car: !!car, heading: car ? car.heading : heading, speed: car ? car.speed : 0 };
    const w = this.waypoint, f = this.follow;
    if (!w) return;
    if (Math.hypot(w.x - px, w.z - pz) < 14) { this.clearWaypoint(); this.onArrive(); return; }
    if (this.fixed) { f!.step(px, pz); return; }
    const wait = this.now - this.last;
    if (!f || !this.path) { if (wait > 3) void this.reroute(px, pz); return; }
    if (this.path.car !== !!car) { if (wait > 0.4) void this.reroute(px, pz); return; }
    f.step(px, pz);
    // chi parte lontano dalla strada ci si sta avvicinando: è perso solo se torna ad allontanarsi
    this.from = Math.min(this.from, f.off);
    const end = f.left < 6, off = !end && f.off > Math.max(car ? (Math.cos(car.heading - f.dir) < 0.6 ? 9 : 16) : 22, this.from + (car ? 6 : 12));
    // contromano rispetto al percorso: o si è girato apposta, o ha sbagliato
    const back = !!car && !end && Math.abs(car.speed) > 4 && Math.cos(car.heading + (car.speed < 0 ? Math.PI : 0) - f.dir) < -0.6 && f.off < 16;
    this.lost = off || back ? this.lost + dt : 0;
    if (this.lost > (back && !off ? 1.2 : 0.2) && wait > 0.8) void this.reroute(px, pz);
  }
  /** disegna il percorso (nello stesso sistema di drawWorld: centrato in cx, cz, s pixel per metro); me = dove si è */
  drawRoute(g: CanvasRenderingContext2D, cx: number, cz: number, s: number, w: number, me: { x: number; z: number }, arrows = false) {
    const r = this.path, f = this.follow, to = this.waypoint;
    if (!r || !f || !to) return;
    const X = (x: number) => (x - cx) * s, Y = (z: number) => (z - cz) * s, n = r.at.length, i0 = f.point, u = (f.s - r.at[i0 - 1]) / (r.at[i0] - r.at[i0 - 1] || 1) || 0;
    const sx = n > 1 ? r.p[i0 * 2 - 2] + (r.p[i0 * 2] - r.p[i0 * 2 - 2]) * u : r.p[0], sz = n > 1 ? r.p[i0 * 2 - 1] + (r.p[i0 * 2 + 1] - r.p[i0 * 2 - 1]) * u : r.p[1];
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
    // fuori strada: puntini fino al percorso e dal percorso al segnalino
    const dots = (ax: number, az: number, bx: number, bz: number) => { if (Math.hypot(ax - bx, az - bz) < 8) return; g.beginPath(); g.moveTo(X(ax), Y(az)); g.lineTo(X(bx), Y(bz)); g.setLineDash([0.1, w * 2.2]); g.strokeStyle = '#ff8ac4'; g.lineWidth = w; g.stroke(); g.setLineDash([]); };
    dots(me.x, me.z, sx, sz); if (!this.fixed) dots(r.p[n * 2 - 2], r.p[n * 2 - 1], to.x, to.z);
    if (n > 1) {
      const path = () => { g.beginPath(); g.moveTo(X(sx), Y(sz)); for (let i = i0; i < n; i++) g.lineTo(X(r.p[i * 2]), Y(r.p[i * 2 + 1])); };
      path(); g.strokeStyle = '#0e0e11'; g.lineWidth = w + 3; g.stroke();
      path(); g.strokeStyle = '#ff2d95'; g.lineWidth = w; g.stroke();
      if (arrows) {
        // prossima svolta: la freccia bianca sulla strada giusta
        const q = f.next(); if (q && q.t.kind !== 'end' && q.d < 400) this.arrow(g, r, q.t.at, X, Y, w);
      }
    }
    g.restore();
  }
  private arrow(g: CanvasRenderingContext2D, r: Path, at: number, X: (x: number) => number, Y: (z: number) => number, w: number) {
    const pt = (m: number) => { let i = 1; while (i < r.at.length - 1 && r.at[i] < m) i++; const l = r.at[i] - r.at[i - 1] || 1, u = Math.max(0, Math.min(1, (m - r.at[i - 1]) / l)); return [X(r.p[i * 2 - 2] + (r.p[i * 2] - r.p[i * 2 - 2]) * u), Y(r.p[i * 2 - 1] + (r.p[i * 2 + 1] - r.p[i * 2 - 1]) * u)]; };
    g.beginPath(); for (let k = -14; k <= 16; k += 3) { const [x, y] = pt(at + k); if (k === -14) g.moveTo(x, y); else g.lineTo(x, y); }
    g.strokeStyle = '#fff'; g.lineWidth = w * 0.75; g.stroke();
    const [x, y] = pt(at + 22), [a, b] = pt(at + 15), k = Math.atan2(y - b, x - a), z = w * 1.5;
    g.beginPath(); g.moveTo(x + Math.cos(k) * z * 0.6, y + Math.sin(k) * z * 0.6); g.lineTo(a + Math.cos(k + 1.9) * z, b + Math.sin(k + 1.9) * z); g.lineTo(a + Math.cos(k - 1.9) * z, b + Math.sin(k - 1.9) * z); g.closePath(); g.fillStyle = '#fff'; g.fill();
  }

  async load() {
    const [ti, pois, mis] = await Promise.all([
      fetch(`${BASE}map/tiles/index.json`).then((r) => r.json()),
      fetch(`${BASE}map/pois.json`).then((r) => r.json()).catch(() => ({ shops: [] })),
      fetch(`${BASE}missions/index.json`).then((r) => r.json()).catch(() => ({ missioni: [] })),
    ]);
    this.tile = ti.tile; this.nx = ti.nx; this.nz = ti.nz; [this.ox, this.oz] = ti.origin;
    this.om = ti.overview.m;
    const img = new Image(); img.src = `${BASE}map/tiles/overview.webp`; img.decoding = 'async';
    img.onload = () => (this.overview = img);
    this.shops = pois.shops;
    for (const s of pois.shops) {
      const [icon, k0] = SHOP_ICON[s.t] ?? SHOP_ICON.negozio, kind = s.t === 'vestiti' ? STYLES[styleOf(s)].title : k0;
      this.markers.push({ kind: 'shop', x: s.x, z: s.z, label: s.n || kind, sub: kind, icon });
    }
    this.markers.push({ kind: 'place', x: HOME.x, z: HOME.z, label: 'Casa', sub: 'Appartamento di Nicolò', icon: 'home' });
    this.markers.push({ kind: 'place', x: STATION.x, z: STATION.z, label: 'Polizia', sub: 'Caserma', icon: 'shield' });
    this.markers.push({ kind: 'place', x: GARAGE.x, z: GARAGE.z, label: 'Officina Cozzi', sub: 'Modifiche e registrazione', icon: 'wrench' });
    this.markers.push({ kind: 'place', x: VILLA.x, z: VILLA.z, label: VILLA.n, sub: 'Villa visitabile', icon: 'home' }, { kind: 'place', x: WAREHOUSE.x, z: WAREHOUSE.z, label: WAREHOUSE.n, sub: 'Capannone di Marghera', icon: 'home' }, { kind: 'place', x: MALL[0].x, z: MALL[0].z, label: MALL[0].n, sub: 'Centro commerciale', icon: 'home' });
    for (const [p, sub] of [[HALL, 'Uffici e sala del consiglio'], [NICOLO, 'Chiesa visitabile'], [CLINIC, 'Ambulatori'], [FACTORY, 'Fabbrica di detersivi']] as const) this.markers.push({ kind: 'place', x: p.x, z: p.z, label: p.n, sub, icon: 'home' });
    this.missions = mis.missioni;
    for (const m of mis.missioni) this.markers.push({ kind: 'mission', x: m.inizio.x, z: m.inizio.z, label: `${m.numero}. ${m.titolo}`, sub: m.inizio.luogo, icon: String(m.numero) });
  }

  /** tassello (tx, tz), caricato alla prima richiesta; null finché non è pronto */
  getTile(tx: number, tz: number) {
    if (tx < 0 || tz < 0 || tx >= this.nx || tz >= this.nz) return null;
    const k = `${tx}_${tz}`;
    if (!this.tiles.has(k)) {
      this.tiles.set(k, null);
      const img = new Image(); img.decoding = 'async';
      img.onload = () => this.tiles.set(k, img);
      img.src = `${BASE}map/tiles/t_${k}.webp`;
    }
    return this.tiles.get(k) ?? null;
  }

  /** disegna la zona attorno a (cx, cz): s = pixel per metro, già traslato al centro della vista */
  drawWorld(g: CanvasRenderingContext2D, cx: number, cz: number, s: number, radiusPx: number) {
    const R = radiusPx / s;
    // sotto: panoramica (sfocata ma sempre pronta), sopra i tasselli nitidi quando serve
    if (this.overview) g.drawImage(this.overview, (this.ox - cx) * s, (this.oz - cz) * s, this.om[0] * s, this.om[1] * s);
    if (s < 0.3) return;
    const t0x = Math.floor((cx - R - this.ox) / this.tile), t1x = Math.floor((cx + R - this.ox) / this.tile);
    const t0z = Math.floor((cz - R - this.oz) / this.tile), t1z = Math.floor((cz + R - this.oz) / this.tile);
    for (let tx = t0x; tx <= t1x; tx++) for (let tz = t0z; tz <= t1z; tz++) {
      const img = this.getTile(tx, tz);
      if (img) g.drawImage(img, (this.ox + tx * this.tile - cx) * s, (this.oz + tz * this.tile - cz) * s, this.tile * s + 0.5, this.tile * s + 0.5);
    }
  }
}

function glyph(g: CanvasRenderingContext2D, m: Marker, x: number, y: number, r: number) {
  const col = KIND_COLOR[m.kind];
  g.save();
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6;
  g.fillStyle = '#0e0e11';
  g.beginPath(); g.arc(x, y, r + 2, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0;
  g.fillStyle = col;
  if (m.kind === 'mission' || m.kind === 'side') {
    // rombo dorato col numero della missione
    g.beginPath(); g.moveTo(x, y - r - 1); g.lineTo(x + r + 1, y); g.lineTo(x, y + r + 1); g.lineTo(x - r - 1, y); g.closePath(); g.fill();
    g.fillStyle = '#1a1206';
  } else {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = m.kind === 'shop' || m.kind === 'sale' ? '#1a1b20' : m.kind === 'place' ? '#2a0f1f' : '#fff';
  }
  g.font = `700 ${Math.round(r * 1.15)}px system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (m.icon && m.icon in ICONS) drawIcon(g, m.icon as IconName, x, y, r * 1.3);
  else g.fillText(m.icon ?? '', x, y + r * 0.06);
  g.restore();
}

function playerArrow(g: CanvasRenderingContext2D, x: number, y: number, ang: number, size: number) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6;
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(0, -size); g.lineTo(size * 0.72, size * 0.75); g.lineTo(0, size * 0.38); g.lineTo(-size * 0.72, size * 0.75); g.closePath(); g.fill();
  g.shadowBlur = 0; g.strokeStyle = '#ff2d95'; g.lineWidth = 2; g.stroke();
  g.restore();
}

/** minimappa rotonda con anelli di vita e stamina attorno */
export class Minimap {
  readonly el = document.createElement('div');
  private cv = document.createElement('canvas');
  private g = this.cv.getContext('2d')!;
  private hp: SVGCircleElement; private st: SVGCircleElement;
  private zoom = 1.1; private low = 0;
  /** polizia: zona di ricerca (blink: non lo vedono) e agenti */
  police: { area: { x: number; z: number; r: number; hot: boolean } | null; blips: { x: number; z: number; car: boolean; /** inseguitore di una missione: arancione fisso, non è polizia */ foe?: boolean }[] } = { area: null, blips: [] };
  onOpen: () => void = () => {};

  constructor(hud: HTMLElement, private data: MapData) {
    this.el.className = 'minimap';
    const ring = `<svg class="mm-ring" viewBox="0 0 100 100">
      <circle class="mm-track" cx="50" cy="50" r="47"/>
      <circle class="mm-hp" cx="50" cy="50" r="47"/>
      <circle class="mm-st" cx="50" cy="50" r="47"/>
    </svg>`;
    this.el.innerHTML = ring + `<div class="mm-ico mm-ico-hp">${icon('heart')}</div><div class="mm-ico mm-ico-st">${icon('bolt')}</div>`;
    this.el.prepend(this.cv);
    this.hp = this.el.querySelector('.mm-hp')!; this.st = this.el.querySelector('.mm-st')!;
    hud.appendChild(this.el);
    this.el.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
    this.el.addEventListener('click', () => this.onOpen());
  }

  /** valori 0..1; la vita occupa l'arco sinistro, la stamina il destro */
  setStatus(health: number, stamina: number, tired: boolean) {
    // circonferenza 2πr = 295.3; ogni arco al massimo 40% del giro
    const C = 295.31, A = C * 0.4;
    this.hp.style.strokeDasharray = `${A * Math.max(0, health)} ${C}`;
    this.st.style.strokeDasharray = `${A * Math.max(0, stamina)} ${C}`;
    this.hp.classList.toggle('low', health < 0.3);
    this.st.classList.toggle('tired', tired);
  }

  update(dt: number, px: number, pz: number, viewYaw: number, heading: number, speed: number, cars: { x: number; z: number }[], driving = false) {
    const size = this.el.clientWidth, dpr = Math.min(2, devicePixelRatio);
    const W = Math.round(size * dpr);
    if (this.cv.width !== W) { this.cv.width = this.cv.height = W; }
    // in auto si allarga la vista con la velocità
    // e si torna a stringerla vicino alla svolta, per vedere bene dove si gira
    const f = this.data.follow, turn = f && driving ? f.next() : null;
    let want = 1.15 - Math.min(0.72, speed / 38);
    if (turn && turn.t.kind !== 'end') want = Math.max(want, 1.05 - Math.max(0, turn.d - 40) / 160);
    this.zoom += (want - this.zoom) * Math.min(1, dt * 2);
    // in auto conta quello che c'è davanti: il giocatore sta in basso
    this.low += ((driving ? 0.36 : 0) - this.low) * Math.min(1, dt * 3);
    const g = this.g, r = W / 2, s = this.zoom * dpr * 0.75, oy = r * this.low;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, W);
    g.save();
    g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#17181c'; g.fillRect(0, 0, W, W);
    g.translate(r, r + oy);
    // la direzione in cui guarda la telecamera è in alto
    const rot = -Math.PI / 2 - Math.atan2(Math.cos(viewYaw), Math.sin(viewYaw));
    g.rotate(rot);
    g.imageSmoothingQuality = 'high';
    this.data.drawWorld(g, px, pz, s, r * 1.8);
    this.data.drawRoute(g, px, pz, s, 4.5 * dpr, { x: px, z: pz }, true);
    const A = this.police.area, blink = performance.now() % 800 < 400;
    if (A) {
      g.beginPath(); g.arc((A.x - px) * s, (A.z - pz) * s, A.r * s, 0, Math.PI * 2);
      g.fillStyle = A.hot ? (blink ? 'rgba(255,45,70,.2)' : 'rgba(70,130,255,.2)') : 'rgba(70,130,255,.16)'; g.fill();
      g.strokeStyle = 'rgba(110,160,255,.7)'; g.lineWidth = 1.5 * dpr; g.stroke();
    }
    for (const b of this.police.blips) {
      g.beginPath(); g.arc((b.x - px) * s, (b.z - pz) * s, (b.car ? 4.5 : 3) * dpr, 0, Math.PI * 2);
      g.fillStyle = b.foe ? '#ff9f1c' : blink === b.car ? '#ff3b4e' : '#4d8dff'; g.fill(); g.strokeStyle = '#0e0e11'; g.lineWidth = dpr; g.stroke();
    }
    g.rotate(-rot);
    // segnalini: dentro il cerchio, le missioni restano sul bordo anche se lontane
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const all = [...this.data.markers.filter((m) => m.kind !== 'sale'), ...cars.map((c) => ({ kind: 'car', x: c.x, z: c.z, icon: 'car' }) as Marker)];
    if (this.data.waypoint) all.push({ kind: 'waypoint', x: this.data.waypoint.x, z: this.data.waypoint.z, icon: 'pin' });
    for (const m of all) {
      const dx = (m.x - px) * s, dz = (m.z - pz) * s;
      let x = dx * cos - dz * sin, y = dx * sin + dz * cos + oy;
      const d = Math.hypot(x, y), lim = r - 12 * dpr;
      if (d > lim) { if (m.kind !== 'mission' && m.kind !== 'waypoint') continue; x *= lim / d; y *= lim / d; }
      y -= oy;
      glyph(g, m, x, y, (m.kind === 'shop' ? 7 : 9) * dpr);
    }
    // giocatore
    playerArrow(g, 0, 0, rot + Math.atan2(Math.cos(heading), Math.sin(heading)) + Math.PI / 2, 9 * dpr);
    g.restore();
    // nord sul bordo
    const na = rot - Math.PI / 2;
    const nx = r + Math.cos(na) * (r - 11 * dpr), ny = r + Math.sin(na) * (r - 11 * dpr);
    g.fillStyle = 'rgba(18,19,23,.88)'; g.beginPath(); g.arc(nx, ny, 9 * dpr, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ff2d95'; g.font = `800 ${11 * dpr}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', nx, ny + dpr * 0.5);
  }
}

export const metres = (d: number) => (d < 1000 ? `${d < 100 ? Math.round(d / 5) * 5 : Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);

/** mappa intera: trascina per spostare, pizzica o rotella per lo zoom, tocca un segnalino per il nome */
export class FullMap {
  readonly el = document.createElement('div');
  private cv = document.createElement('canvas');
  private g = this.cv.getContext('2d')!;
  private cx = 0; private cz = 0; private s = 0.25;
  private player = { x: 0, z: 0, heading: 0 };
  private cars: { x: number; z: number }[] = [];
  private show = { shop: true, mission: true, car: true, place: true, sale: true, side: true };
  private selected: Marker | null = null;
  private tip = document.createElement('div');
  private raf = 0;
  open = false;
  onClose: () => void = () => {};

  constructor(private data: MapData) {
    this.el.className = 'fullmap';
    this.el.hidden = true;
    this.el.innerHTML = `
      <div class="fm-top">
        <div class="fm-title"><span>MAPPA</span><small>Mira · Riviera del Brenta</small></div>
        <div class="fm-chips">
          <button data-k="mission" class="chip on"><i style="background:${KIND_COLOR.mission}"></i>Missioni</button>
          <button data-k="side" class="chip on"><i style="background:${KIND_COLOR.side}"></i>Secondarie</button>
          <button data-k="shop" class="chip on"><i style="background:${KIND_COLOR.shop}"></i>Negozi</button>
          <button data-k="car" class="chip on"><i style="background:${KIND_COLOR.car}"></i>Auto</button>
          <button data-k="sale" class="chip on"><i style="background:${KIND_COLOR.sale}"></i>In vendita</button>
        </div>
        <button class="fm-close" aria-label="Chiudi">${icon('close')}</button>
      </div>
      <div class="fm-zoom"><button data-z="1.5">+</button><button data-z="0.67">−</button><button data-c="1" aria-label="Centra">${icon('center')}</button></div>`;
    this.el.prepend(this.cv);
    this.tip.className = 'fm-tip'; this.tip.hidden = true;
    this.el.appendChild(this.tip);
    document.body.appendChild(this.el);
    this.el.querySelector('.fm-close')!.addEventListener('click', () => this.close());
    this.el.querySelectorAll<HTMLButtonElement>('.chip').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k as keyof FullMap['show'];
      this.show[k] = !this.show[k]; b.classList.toggle('on', this.show[k]); this.selected = null; this.tip.hidden = true;
    }));
    this.el.querySelectorAll<HTMLButtonElement>('[data-z]').forEach((b) => b.addEventListener('click', () => this.zoomAt(Number(b.dataset.z), innerWidth / 2, innerHeight / 2)));
    this.el.querySelector('[data-c]')!.addEventListener('click', () => { this.cx = this.player.x; this.cz = this.player.z; });
    this.bindGestures();
    addEventListener('keydown', (e) => { if (this.open && (e.code === 'Escape' || e.code === 'KeyM')) { e.stopImmediatePropagation(); this.close(); } }, true);
  }

  show_(px: number, pz: number, heading: number, cars: { x: number; z: number }[]) {
    this.player = { x: px, z: pz, heading }; this.cars = cars;
    this.cx = px; this.cz = pz; this.s = 0.45;
    this.open = true; this.el.hidden = false; this.selected = null; this.tip.hidden = true;
    const loop = () => { if (!this.open) return; this.draw(); this.raf = requestAnimationFrame(loop); };
    loop();
  }
  close() {
    if (!this.open) return;
    this.open = false; this.el.hidden = true; cancelAnimationFrame(this.raf);
    this.onClose();
  }

  private zoomAt(f: number, sx: number, sy: number) {
    const ns = Math.min(3, Math.max(0.08, this.s * f));
    // il punto sotto il dito resta fermo
    const wx = this.cx + (sx - innerWidth / 2) / this.s, wz = this.cz + (sy - innerHeight / 2) / this.s;
    this.s = ns;
    this.cx = wx - (sx - innerWidth / 2) / this.s; this.cz = wz - (sy - innerHeight / 2) / this.s;
  }

  private visible() {
    const list = this.data.markers.filter((m) => this.show[m.kind as 'shop' | 'mission' | 'place' | 'sale' | 'side']);
    if (this.show.car) for (const c of this.cars) list.push({ kind: 'car', x: c.x, z: c.z, label: 'La tua auto', icon: 'car' });
    return list;
  }

  private bindGestures() {
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0;
    this.cv.addEventListener('pointerdown', (e) => { this.cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; });
    this.cv.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      if (pts.size === 1) {
        this.cx -= (e.clientX - p.x) / this.s; this.cz -= (e.clientY - p.y) / this.s;
        moved += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
      }
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) this.zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
        pinch = d; moved = 99;
      }
    });
    const up = (e: PointerEvent) => {
      if (pts.size === 1 && moved < 8) this.pick(e.clientX, e.clientY);
      pts.delete(e.pointerId); if (pts.size < 2) pinch = 0;
    };
    this.cv.addEventListener('pointerup', up); this.cv.addEventListener('pointercancel', up);
    this.cv.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomAt(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX, e.clientY); }, { passive: false });
  }

  private toScreen(x: number, z: number) { return [innerWidth / 2 + (x - this.cx) * this.s, innerHeight / 2 + (z - this.cz) * this.s]; }

  private pick(sx: number, sy: number) {
    let best: Marker | null = null, bd = 22;
    const w = this.data.waypoint;
    const list = w ? [...this.visible(), { kind: 'waypoint', x: w.x, z: w.z, label: w.label, icon: 'pin' } as Marker] : this.visible();
    for (const m of list) {
      const [x, y] = this.toScreen(m.x, m.z), d = Math.hypot(x - sx, y - sy);
      if (d < bd) { bd = d; best = m; }
    }
    // toccando il suolo si sceglie un punto qualunque
    this.selected = best ?? { kind: 'waypoint', x: this.cx + (sx - innerWidth / 2) / this.s, z: this.cz + (sy - innerHeight / 2) / this.s, label: 'Punto sulla mappa', icon: 'pin' };
    this.tipFor(this.selected);
  }

  private tipFor(m: Marker) {
    const w = this.data.waypoint, isWp = !!w && Math.hypot(m.x - w.x, m.z - w.z) < 1;
    const dist = Math.hypot(m.x - this.player.x, m.z - this.player.z);
    const road = isWp && this.data.routeLeft ? ` · strada ${metres(this.data.routeLeft)}` : '';
    this.tip.hidden = false;
    this.tip.innerHTML = `<b>${m.label ?? ''}</b><span>${m.sub ? m.sub + ' · ' : ''}${metres(dist)}${road}</span><button class="fm-go">${isWp ? 'Togli segnalino' : 'Segna e guidami'}</button>`;
    this.tip.querySelector('.fm-go')!.addEventListener('click', () => {
      if (isWp) { this.data.clearWaypoint(); this.tip.hidden = true; this.selected = null; return; }
      const label = m.label ?? 'Segnalino';
      this.tip.hidden = true;
      void this.data.setWaypoint(m.x, m.z, label, this.player.x, this.player.z).then(() => { if (this.selected === m && this.open) this.tipFor(m); });
    });
  }

  private draw() {
    const dpr = Math.min(2, devicePixelRatio), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#141519'; g.fillRect(0, 0, W, H);
    g.setTransform(dpr, 0, 0, dpr, innerWidth / 2 * dpr, innerHeight / 2 * dpr);
    g.imageSmoothingQuality = 'high';
    this.data.drawWorld(g, this.cx, this.cz, this.s, Math.hypot(innerWidth, innerHeight) / 2);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // vignettatura
    const vg = g.createRadialGradient(innerWidth / 2, innerHeight / 2, Math.min(innerWidth, innerHeight) * 0.35, innerWidth / 2, innerHeight / 2, Math.hypot(innerWidth, innerHeight) * 0.6);
    vg.addColorStop(0, 'rgba(14,14,17,0)'); vg.addColorStop(1, 'rgba(14,14,17,.75)');
    g.fillStyle = vg; g.fillRect(0, 0, innerWidth, innerHeight);
    const shopR = this.s < 0.2 ? 4 : this.s < 0.6 ? 8 : 11;
    for (const m of this.visible()) {
      const [x, y] = this.toScreen(m.x, m.z);
      if (x < -20 || y < -20 || x > innerWidth + 20 || y > innerHeight + 20) continue;
      if (m.kind === 'shop' && this.s < 0.2) { g.fillStyle = KIND_COLOR.shop; g.beginPath(); g.arc(x, y, 2.5, 0, Math.PI * 2); g.fill(); continue; }
      glyph(g, m, x, y, m.kind === 'shop' ? shopR : 13);
      if (m.kind === 'mission' || (m.kind === 'side' && this.s > 0.3) || (this.s > 1.2 && m.label)) {
        g.font = '700 12px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top';
        g.lineWidth = 3; g.strokeStyle = 'rgba(14,14,17,.9)'; g.strokeText(m.label ?? '', x, y + 16);
        g.fillStyle = '#fff'; g.fillText(m.label ?? '', x, y + 16);
      }
      if (m === this.selected) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 19, 0, Math.PI * 2); g.stroke(); }
    }
    // percorso e segnalino
    g.save(); g.translate(innerWidth / 2, innerHeight / 2);
    this.data.drawRoute(g, this.cx, this.cz, this.s, 5, this.player);
    g.restore();
    const wp = this.data.waypoint;
    if (wp) { const [x, y] = this.toScreen(wp.x, wp.z); glyph(g, { kind: 'waypoint', x: wp.x, z: wp.z, icon: 'pin' }, x, y, 13); }
    if (this.selected && !this.visible().includes(this.selected) && this.selected.kind === 'waypoint' && !(wp && Math.hypot(this.selected.x - wp.x, this.selected.z - wp.z) < 1)) {
      const [x, y] = this.toScreen(this.selected.x, this.selected.z);
      g.strokeStyle = '#ff2d95'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#ff2d95'; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
    }
    const [px, py] = this.toScreen(this.player.x, this.player.z);
    const pulse = 14 + 6 * Math.sin(performance.now() / 300);
    g.fillStyle = 'rgba(255,61,129,.25)'; g.beginPath(); g.arc(px, py, pulse, 0, Math.PI * 2); g.fill();
    playerArrow(g, px, py, Math.atan2(Math.cos(this.player.heading), Math.sin(this.player.heading)) + Math.PI / 2, 11);
    // scala
    const m100 = 100 * this.s, len = m100 > 140 ? 100 : m100 > 30 ? 500 : 1000, Lp = len * this.s;
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(24, innerHeight - 34, Lp, 3);
    g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'bottom';
    g.fillText(len >= 1000 ? `${len / 1000} km` : `${len} m`, 24, innerHeight - 40);
  }
}
