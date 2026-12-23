// Telefono di Santiago: messaggi, chiamate, lavori, concessionaria, immobili e banca. Il gioco non si ferma, ma si può solo camminare.
// T su PC (frecce, Invio, Esc), icona accanto alla minimappa su iPhone. Salvataggio in `gtm-telefono`.
import { icon, drawIcon, type IconName } from './icons';
import type { MapData } from './map';
import { carBars } from './carcard';
import { EXCLUSIVE, PARKED, TRACTOR, modelById, type CarModel } from '../vehicle/models';
import { PRICES, shownPaint } from '../vehicle/prices';
import type { Fleet } from '../vehicle/fleet';
import { ESTATES, estateById, type Estate, type Estates } from '../world/estate';
import { DEBT, type Bank } from '../story/bank';
import { BEATS, CONTACTS, WHO, debtText, type Beat, type Who } from '../story/phonebook';
import { TIP_BONUS, type Story } from '../story/progress';
import type { Income } from '../story/income';
import type { Records } from '../story/records';
import { BRING, fare } from '../npc/rides';
import { estateIcon } from './map';
import { HOME, GARAGE } from '../world/places';

export interface PhoneHost {
  touch: boolean;
  bank: Bank; estates: Estates; fleet: Fleet; map: MapData; story: Story; income: Income; records: Records;
  money(): number;
  pay(n: number, why: string): void;
  hour(): number;
  pos(): { x: number; z: number };
  /** si può usare adesso? (false: è morto, dentro un menu, in corsa...) */
  ready(): boolean;
  /** toccato quando non si può: dice perché */
  denied(): void;
  openMap(): void;
  /** foto di un'auto col colore scelto, disegnata nel canvas */
  photo(m: CarModel, paint: number, out: HTMLCanvasElement): void;
  /** mette in strada vicino a Santiago un'auto comprata: dice perché non si può, o null */
  deliver(m: CarModel, paint: number): string | null;
  /** chiama Nicolò con un'auto (indice fra quelle in strada, o dei garage) o il taxi: dice perché no, o null */
  bring(from: 'street' | 'parked', i: number): string | null;
  taxi(dest: { x: number; z: number; label: string; price: number }): string | null;
  /** chi sta arrivando adesso */
  waiting(): { kind: 'nicolo' | 'taxi'; there: boolean } | null;
  cancelTaxi(): void;
  stars(): number;
  /** una stella in meno */
  soften(): void;
  /** nuova soffiata (null: niente di buono in giro) */
  askTip(): { n: string; x: number; z: number } | null;
  /** immobile comprato o casa cambiata: segnalini */
  moved(): void;
}
interface Msg { w: Who; t: string; h: number; job?: string }
interface Call { id: string; h: number; missed: boolean }
interface State { msgs: Msg[]; calls: Call[]; done: string[]; unread: Who[]; jobs: string[]; job: string | null }
type Screen = { s: 'home' | 'msgs' | 'chat' | 'calls' | 'jobs' | 'cars' | 'car' | 'mine' | 'estates' | 'estate' | 'bank' | 'call' | 'people' | 'bring' | 'taxi' | 'lawyer' | 'tips' | 'records'; a?: string };

const BASE = import.meta.env.BASE_URL;
const eur = (n: number) => `€ ${Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' } as object)}`;
const time = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
/** ritaglio di un foglio di foto: colonne, righe, numero */
const cut = (sheet: string, cols: number, rows: number, i: number) => `background-image:url(${BASE}assets/tex/${sheet}.webp);background-size:${cols * 100}% ${rows * 100}%;background-position:${((i % cols) / (cols - 1)) * 100}% ${(Math.floor(i / cols) / (rows - 1)) * 100}%`;
const PICS = [...PARKED, ...EXCLUSIVE];
const carPic = (m: CarModel) => cut('telefono-auto', 4, 9, PICS.indexOf(m));
const homePic = (e: Estate) => cut('telefono-case', 3, 5, ESTATES.indexOf(e));
const TYPES = [['casa', 'Case'], ['dimora', 'Ville'], ['garage', 'Garage'], ['attivita', 'Attività']] as const;
const LAWYER = 1000, SHIELD = 400, LAWYER_WAIT = 2, TIP = 500;
const km = (m: number) => `${(m / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} km`;
const span = (s: number) => (s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`);
const hours = (h: number) => (h < 1 ? 'meno di un\'ora' : `${Math.ceil(h)} ore`);
const dash = (n: number | undefined, f: (n: number) => string) => (n ? f(n) : '-');
const LINE = 3.6; // secondi per battuta

export class Phone {
  open = false;
  /** in una telefonata: il telefono sta all'orecchio */
  get talking() { return this.live !== null; }
  private el = document.createElement('div');
  private btn = document.createElement('button');
  private note = document.createElement('div');
  private body!: HTMLElement;
  private stack: Screen[] = [{ s: 'home' }];
  private acts: (() => void)[] = [];
  private sel = -1;
  /** acquisto da confermare col secondo tocco */
  private armed = '';
  private paint = new Map<string, number>();
  private kind: Estate['t'] = 'casa';
  private pick: string | null = null;
  private info = '';
  private st: State = { msgs: [], calls: [], done: [], unread: [], jobs: [], job: null };
  private calm = 0;
  private later: { t: number; w: Who; text: string }[] = [];
  private noteT = 0;
  /** telefonata che squilla, e quella in corso */
  private ring: { b: Beat; t: number } | null = null;
  private live: { b: Beat; i: number; t: number } | null = null;
  private clock = '';

  constructor(hud: HTMLElement, private host: PhoneHost) {
    try { Object.assign(this.st, JSON.parse(localStorage.getItem('gtm-telefono') || '{}')); } catch { /* salvataggio rovinato: telefono nuovo */ }
    this.btn.className = 'ph-btn'; this.btn.setAttribute('aria-label', 'Telefono');
    this.btn.innerHTML = `${icon('phone')}<i></i>${host.touch ? '' : '<kbd>T</kbd>'}`;
    this.btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.key(); });
    this.note.className = 'ph-note';
    this.note.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if ((e.target as HTMLElement).closest('.no')) this.refuse(); else this.key();
    });
    this.el.className = 'phone';
    this.el.innerHTML = '<div class="ph-top"><span></span><b></b></div><div class="ph-body"></div><div class="ph-foot"><button class="ph-home" aria-label="Schermata iniziale"></button></div>';
    this.body = this.el.querySelector('.ph-body')!;
    for (const n of ['pointerdown', 'mousemove', 'mousedown'] as const) this.el.addEventListener(n, (e) => e.stopPropagation());
    this.el.querySelector('.ph-home')!.addEventListener('click', () => { if (this.live) this.hangUp(); else if (this.stack.length > 1) this.go({ s: 'home' }); else this.close(); });
    this.body.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (b) this.acts[Number(b.dataset.a)]?.(); });
    hud.append(this.btn, this.note, this.el);
    addEventListener('keydown', (e) => {
      if (e.repeat && !this.open) return;
      if (!this.open) { if (e.code === 'KeyT') this.key(); return; }
      if (e.code === 'KeyT') this.close();
      else if (e.code === 'Escape' || e.code === 'Backspace') this.back();
      else if (e.code === 'ArrowDown' || e.code === 'ArrowRight') this.move(1);
      else if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') this.move(-1);
      else if (e.code === 'Enter') this.items[this.sel]?.click();
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    this.badge();
  }
  private save() { localStorage.setItem('gtm-telefono', JSON.stringify(this.st)); }

  // ---------- aprire e chiudere ----------
  /** tasto T, icona o notifica: risponde, apre o chiude */
  key() {
    if (this.open) { this.close(); return; }
    if (!this.host.ready()) { this.host.denied(); return; }
    if (this.ring) { this.answer(); return; }
    this.show(this.note.dataset.who ? { s: 'chat', a: this.note.dataset.who } : { s: 'home' });
  }
  private show(s: Screen) {
    this.open = true; this.stack = s.s === 'home' ? [s] : [{ s: 'home' }, s]; this.armed = this.info = ''; this.sel = -1;
    this.hideNote();
    document.exitPointerLock?.();
    document.body.classList.add('phone-open'); this.el.classList.add('on');
    this.draw();
  }
  close() {
    if (!this.open) return;
    if (this.live) { this.live = null; }
    this.open = false; this.el.classList.remove('on'); document.body.classList.remove('phone-open');
  }
  private go(s: Screen) {
    this.armed = this.info = ''; this.sel = -1;
    if (s.s === 'home') this.stack = [s]; else this.stack.push(s);
    this.draw();
  }
  private back() {
    if (this.live) { this.hangUp(); return; }
    if (this.stack.length < 2) { this.close(); return; }
    this.stack.pop(); this.armed = this.info = ''; this.sel = -1; this.draw();
  }

  // ---------- messaggi e chiamate ----------
  message(w: Who, t: string, job?: string) {
    this.st.msgs.push({ w, t, h: this.host.hour(), ...(job ? { job } : {}) });
    if (this.st.msgs.length > 60) this.st.msgs.shift();
    if (job && !this.st.jobs.includes(job)) this.st.jobs.push(job);
    const here = this.open && this.top.s === 'chat' && this.top.a === w;
    if (!here && !this.st.unread.includes(w)) this.st.unread.push(w);
    this.save(); this.badge();
    if (this.open) this.draw();
    if (!here) this.notify(w, t);
  }
  /** messaggio fra poco (conferme di acquisti e rate) */
  private soon(w: Who, text: string) { this.later.push({ t: 4, w, text }); }
  private notify(w: Who, t: string) {
    this.note.className = 'ph-note on'; this.note.dataset.who = w; this.noteT = 7;
    this.note.innerHTML = `<em style="background:${WHO[w].c}">${WHO[w].n[0]}</em><span><b>${WHO[w].n}</b><small>${t}</small></span>`;
  }
  private hideNote() { this.note.className = 'ph-note'; delete this.note.dataset.who; this.noteT = 0; }
  private startRing(b: Beat) {
    this.ring = { b, t: 14 }; delete this.note.dataset.who;
    this.note.className = 'ph-note ring on';
    this.note.innerHTML = `<em style="background:${WHO[b.who].c}">${icon('call')}</em><span><b>${WHO[b.who].n}</b><small>ti chiama</small></span><button class="yes">${this.host.touch ? 'Rispondi' : 'T'}</button><button class="no" aria-label="Rifiuta">${icon('close')}</button>`;
  }
  private refuse() {
    if (!this.ring) return;
    this.st.calls.unshift({ id: this.ring.b.id, h: this.host.hour(), missed: true });
    this.ring = null; this.hideNote(); this.save(); this.badge(); if (this.open) this.draw();
  }
  private answer(b = this.ring?.b) {
    if (!b) return;
    this.ring = null;
    this.st.calls = [{ id: b.id, h: this.host.hour(), missed: false }, ...this.st.calls.filter((c) => c.id !== b.id)];
    this.save(); this.badge();
    this.live = { b, i: 0, t: 0 };
    if (!this.open) this.show({ s: 'call' }); else this.go({ s: 'call' });
  }
  private hangUp() { this.live = null; if (this.top.s === 'call') this.stack.pop(); this.draw(); }
  private badge() {
    const n = this.st.unread.length + this.st.calls.filter((c) => c.missed).length, i = this.btn.querySelector('i')!;
    i.textContent = n ? String(n) : ''; i.classList.toggle('on', n > 0);
  }

  /** ogni fotogramma di gioco; quiet: nessuno lo cerca e non sta facendo altro */
  update(dt: number, quiet: boolean) {
    if (this.open && !this.host.ready()) this.close();
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.hideNote();
    if (this.ring && (this.ring.t -= dt) <= 0) this.refuse();
    if (this.live) {
      const l = this.live; l.t += dt;
      if (l.t > LINE) { l.t = 0; if (++l.i >= l.b.call!.length) this.hangUp(); else this.draw(); }
    }
    for (const q of [...this.later]) if ((q.t -= dt) <= 0) { this.later = this.later.filter((o) => o !== q); this.message(q.w, q.text); }
    if (quiet && !this.open && !this.ring) {
      const b = BEATS.find((q) => !this.st.done.includes(q.id));
      if (b && (this.calm += dt) > b.after && (!b.call || this.host.ready())) {
        this.calm = 0; this.st.done.push(b.id); this.save();
        if (b.call) this.startRing(b); else this.message(b.who, b.text!, b.job);
      }
      // contatto appena sbloccato dalla storia: si presenta
      const c = CONTACTS.find((q) => q.after && this.host.story.has(q.after) && !this.st.done.includes(q.who));
      if (c && this.later.length === 0) { this.st.done.push(c.who); this.message(c.who, c.hello!); }
    }
    // lavoro in corso: arrivati al punto di partenza
    const m = this.job(this.st.job), p = this.host.pos();
    if (m && Math.hypot(m.inizio.x - p.x, m.inizio.z - p.z) < 25) {
      this.st.job = null; this.save();
      this.host.map.clearWaypoint();
      this.info = ''; this.onJob(m.id);
      if (this.open) this.draw();
    }
    if (this.open) { const t = time(this.host.hour()); if (t !== this.clock) for (const e of this.el.querySelectorAll('.ph-top span, .ph-clock b')) e.textContent = this.clock = t; }
  }
  /** arrivato dove comincia la missione (il motore delle missioni si attacca qui) */
  onJob: (id: string) => void = () => {};
  private job(id: string | null) { return this.host.map.missions.find((m) => m.id === id) ?? null; }

  // ---------- schermate ----------
  private get top() { return this.stack[this.stack.length - 1]; }
  private get items() { return [...this.body.querySelectorAll<HTMLElement>('[data-a]')]; }
  private move(d: number) {
    const l = this.items;
    if (!l.length) return;
    this.sel = this.sel < 0 ? (d > 0 ? 0 : l.length - 1) : (this.sel + d + l.length) % l.length;
    l.forEach((b, i) => b.classList.toggle('sel', i === this.sel));
    l[this.sel].scrollIntoView({ block: 'nearest' });
  }
  private a(f: () => void) { return `data-a="${this.acts.push(f) - 1}"`; }
  private btnHtml(label: string, f: () => void, cls = '') { return `<button class="ph-go ${cls}" ${this.a(f)}>${label}</button>`; }
  /** compra con conferma: il primo tocco mostra il prezzo, il secondo paga */
  private buy(key: string, label: string, price: number, f: () => void) {
    const ok = this.host.money() >= price;
    if (!ok) return `<button class="ph-go off" disabled>Ti mancano ${eur(price - this.host.money())}</button>`;
    return this.armed === key ? this.btnHtml(`Conferma: paghi ${eur(price)}`, () => { this.armed = ''; f(); }, 'hot') : this.btnHtml(label, () => { this.armed = key; this.redraw(); });
  }
  private row(o: { pic?: string; ic?: IconName; dot?: string; t: string; s?: string; r?: string; cls?: string }, f?: () => void) {
    return `<div class="ph-row ${o.cls ?? ''}" ${f ? this.a(f) : ''}>${o.pic ? `<i class="ph-pic" style="${o.pic}"></i>` : o.ic ? `<em style="background:${o.dot ?? '#3a3b42'}">${icon(o.ic)}</em>` : o.dot ? `<em style="background:${o.dot}">${o.t[0]}</em>` : ''}<span><b>${o.t}</b>${o.s ? `<small>${o.s}</small>` : ''}</span>${o.r ? `<u>${o.r}</u>` : ''}</div>`;
  }
  /** ridisegna restando nello stesso punto dell'elenco */
  private redraw() { const y = this.body.scrollTop, s = this.sel; this.draw(); this.body.scrollTop = y; if (s >= 0) { this.sel = Math.min(s, this.items.length - 1); this.items[this.sel]?.classList.add('sel'); } }
  private draw() {
    if (!this.open) return;
    this.acts = [];
    const { s, a } = this.top, TITLE: Record<Screen['s'], string> = { home: '', msgs: 'Messaggi', chat: a ? WHO[a as Who]?.n : '', calls: 'Chiamate', jobs: 'Lavori', cars: 'Concessionaria', car: modelById(a ?? '')?.name ?? '', mine: 'Le tue auto', estates: 'Immobiliare', estate: estateById(a)?.n ?? '', bank: 'Banca', call: '', people: 'Contatti', bring: WHO.nicolo.n, taxi: WHO.taxi.n, lawyer: WHO.avvocato.n, tips: WHO.merlo.n, records: 'Record' };
    this.el.querySelector('.ph-top b')!.textContent = eur(this.host.money());
    this.el.querySelector('.ph-top span')!.textContent = this.clock = time(this.host.hour());
    const head = TITLE[s] ? `<div class="ph-head"><button ${this.a(() => this.back())} aria-label="Indietro">${icon('left')}</button><b>${TITLE[s]}</b></div>` : '';
    this.body.className = `ph-body p-${s}`;
    this.body.innerHTML = head + this[s](a ?? '') + (this.info ? `<p class="ph-info">${this.info}</p>` : '');
    this.body.scrollTop = 0;
    if (s === 'chat') this.body.scrollTop = 1e5;
    if (s === 'car') this.host.photo(modelById(a!)!, this.paintOf(modelById(a!)!), this.body.querySelector('canvas')!);
    if (s === 'estates') this.drawMap();
  }

  private home() {
    const un = this.st.unread.length, miss = this.st.calls.filter((c) => c.missed).length;
    const app = (ic: IconName, n: string, c: string, f: () => void, k = 0) => `<button ${this.a(f)}><em style="background:${c}">${icon(ic)}${k ? `<i>${k}</i>` : ''}</em>${n}</button>`;
    return `<div class="ph-clock"><b>${time(this.host.hour())}</b><small>Debito ${eur(this.host.bank.debt)}</small></div><div class="ph-apps">
      ${app('chat', 'Messaggi', '#2fae6a', () => this.go({ s: 'msgs' }), un)}${app('call', 'Chiamate', '#2f8fae', () => this.go({ s: 'calls' }), miss)}${app('star', 'Lavori', '#b8812a', () => this.go({ s: 'jobs' }))}
      ${app('car', 'Auto', '#c8166f', () => this.go({ s: 'cars' }))}${app('home', 'Case', '#7a4ab8', () => this.go({ s: 'estates' }))}${app('bank', 'Banca', '#3d6a50', () => this.go({ s: 'bank' }))}
      ${app('user', 'Contatti', '#a8543a', () => this.go({ s: 'people' }))}${app('trophy', 'Record', '#9a7a1c', () => this.go({ s: 'records' }))}${app('map', 'Mappa', '#4a5668', () => { this.close(); this.host.openMap(); })}</div>`;
  }
  private msgs() {
    const who = [...new Set([...this.st.msgs].reverse().map((m) => m.w))];
    if (!who.length) return '<p class="ph-empty">Nessun messaggio.</p>';
    return who.map((w) => { const l = this.st.msgs.filter((m) => m.w === w), m = l[l.length - 1]; return this.row({ dot: WHO[w].c, t: WHO[w].n, s: m.t, r: time(m.h), cls: this.st.unread.includes(w) ? 'new' : '' }, () => this.go({ s: 'chat', a: w })); }).join('');
  }
  private chat(w: string) {
    this.st.unread = this.st.unread.filter((q) => q !== w); this.save(); this.badge();
    return `<div class="ph-chat">${this.st.msgs.filter((m) => m.w === w).map((m) => `<div class="ph-msg">${m.t}<small>${time(m.h)}</small></div>${m.job && this.job(m.job) ? this.row({ ic: 'star', dot: '#b8812a', t: this.job(m.job)!.titolo, s: this.job(m.job)!.inizio.luogo, cls: 'card' }, () => this.go({ s: 'jobs' })) : ''}`).join('')}</div>`;
  }
  private calls() {
    if (!this.st.calls.length) return '<p class="ph-empty">Nessuna chiamata.</p>';
    const h = this.st.calls.map((c) => { const b = BEATS.find((q) => q.id === c.id); return b ? this.row({ ic: 'call', dot: c.missed ? '#a8323e' : '#2f8fae', t: WHO[b.who].n, s: c.missed ? 'Persa: tocca per richiamare' : 'Tocca per riascoltare', r: time(c.h) }, () => this.answer(b)) : ''; }).join('');
    return h;
  }
  private call() {
    const l = this.live;
    if (!l) return '';
    const w = WHO[l.b.who];
    return `<div class="ph-call"><em style="background:${w.c}">${w.n[0]}</em><b>${w.n}</b><p>${l.b.call![l.i]}</p><button class="ph-go" ${this.a(() => { l.t = LINE; })}>Avanti</button><button class="ph-go red" ${this.a(() => this.hangUp())}>Riaggancia</button></div>`;
  }
  private jobs() {
    const B = this.host.bank, k = 1 - B.debt / DEBT, cur = this.job(this.st.job);
    const debt = `<div class="ph-card"><small>Debito col Guapo</small><b>${B.debt ? eur(B.debt) : 'Saldato'}</b><div class="ph-bar"><i style="width:${Math.round(k * 100)}%"></i></div><small>Pagati ${eur(DEBT - B.debt)} su ${eur(DEBT)}</small></div>`;
    const now = cur ? `<h4>In corso</h4><div class="ph-card"><small>Missione ${cur.numero}</small><b>${cur.titolo}</b><p>${icon('pin')} Raggiungi: ${cur.inizio.luogo}</p></div>${this.btnHtml('Segna sulla mappa', () => { this.markJob(cur.id); })}${this.btnHtml('Lascia perdere', () => { this.st.job = null; this.host.map.clearWaypoint(); this.save(); this.draw(); }, 'dim')}` : '';
    const list = this.st.jobs.map((id) => this.job(id)).filter((m) => m && m !== cur);
    return debt + now + `<h4>Disponibili</h4>` + (list.length ? list.map((m) => this.row({ ic: 'star', dot: '#b8812a', t: m!.titolo, s: m!.inizio.luogo, r: 'Accetta' }, () => { this.st.job = m!.id; this.save(); this.markJob(m!.id); })).join('') : `<p class="ph-empty">${cur ? 'Niente altro, per ora.' : 'Nessun lavoro: aspetta un messaggio.'}</p>`);
  }
  private markJob(id: string) { const m = this.job(id)!; this.mark(m.inizio.x, m.inizio.z, m.titolo); }
  private mark(x: number, z: number, label: string) {
    const p = this.host.pos(); void this.host.map.setWaypoint(x, z, label, p.x, p.z);
    this.info = 'Segnato: segui la linea rosa.'; this.redraw();
  }

  // ---------- concessionaria ----------
  private paintOf(m: CarModel) { return this.paint.get(m.id) ?? shownPaint(m); }
  private cars() {
    const F = this.host.fleet, sorted = [...PARKED].sort((a, b) => PRICES[a.id] - PRICES[b.id]);
    return this.row({ ic: 'car', dot: '#c8166f', t: 'Le tue auto', s: `${F.size} su ${F.capacity} ${F.capacity === 1 ? 'posto' : 'posti'}${F.held.length ? `, ${F.held.length} da Nicolò` : ''}` }, () => this.go({ s: 'mine' }))
      + sorted.map((m) => this.row({ pic: carPic(m), t: m.name, r: eur(PRICES[m.id]) }, () => this.go({ s: 'car', a: m.id }))).join('');
  }
  private car(id: string) {
    const m = modelById(id)!, F = this.host.fleet, price = PRICES[id], paint = this.paintOf(m);
    const colors = m.paints.map((c) => `<button class="${c === paint ? 'on' : ''}" style="background:${hex(c)}" aria-label="Colore ${hex(c)}" ${this.a(() => { this.paint.set(id, c); this.redraw(); })}></button>`).join('');
    const out = F.outgoing, where: string[] = [];
    const done = (t: string) => { this.host.pay(price, m.name); this.soon('auto', t); this.info = 'Comprata.'; this.redraw(); };
    if (out) where.push(`<p class="ph-warn">Non hai posti liberi: ${out.model.only ? `${out.model.name} la terrà Nicolò finché non compri un garage` : `questa prende il posto della ${out.model.name}. Con un garage le tieni tutte e due`}.</p>`);
    where.push(this.buy('street', 'Consegna qui in strada', price, () => {
      const no = this.host.deliver(m, paint);
      if (no) { this.info = no; this.redraw(); return; }
      done(`La sua ${m.name} è lì vicino, l'abbiamo segnata sulla mappa. Buona strada.`);
    }));
    for (const g of this.host.estates.garages) if (F.free(g.id) >= 0 && !out) where.push(this.buy(g.id, `Consegna in garage: ${g.n}`, price, () => { F.buyParked(m, paint, g.id); done(`La sua ${m.name} è già parcheggiata: ${g.n}.`); }));
    return `<canvas width="480" height="270"></canvas><div class="ph-price">${eur(price)}</div><div class="ph-sw">${colors}</div><div class="ph-bars">${carBars(m)}</div>${m === TRACTOR ? '<p class="ph-warn">In officina i trattori non li prendono.</p>' : ''}${where.join('')}`;
  }
  private mine() {
    const F = this.host.fleet;
    const h = [...F.street].reverse().map((c) => this.row({ pic: carPic(c.model), t: c.model.name, s: 'In strada: tocca per segnarla' }, () => this.mark(c.pos.x, c.pos.z, c.model.name)))
      .concat(F.parked.map((c) => { const g = estateById(c.g)!, m = modelById(c.id)!; return this.row({ pic: carPic(m), t: m.name, s: g.n }, () => this.mark(g.x, g.z, g.n)); }))
      .concat(F.held.map((c) => { const m = modelById(c.id)!; return this.row({ pic: carPic(m), t: m.name, s: 'Da Nicolò: te la porta appena compri un garage' }, () => { F.settle(); this.redraw(); }); }));
    return h.join('') || '<p class="ph-empty">Nessuna auto tua. Comprane una qui, o rubala e registrala da Nicolò.</p>';
  }

  // ---------- immobili ----------
  private estates() {
    const E = this.host.estates, list = ESTATES.filter((e) => e.t === this.kind);
    if (!list.some((e) => e.id === this.pick)) this.pick = null;
    return `<div class="ph-tabs">${TYPES.map(([k, n]) => `<button class="${k === this.kind ? 'on' : ''}" ${this.a(() => { this.kind = k; this.redraw(); })}>${n}</button>`).join('')}</div>
      <canvas class="ph-map"></canvas>` + list.map((e) => this.row({ pic: homePic(e), t: e.n, s: e.day ? `Rende ${eur(e.day)} al giorno` : e.spots ? `${e.where} · ${e.spots} posti` : e.where, r: E.has(e.id) ? 'Tua' : eur(e.price), cls: (E.has(e.id) ? 'own ' : '') + (this.pick === e.id ? 'pick' : '') }, () => this.go({ s: 'estate', a: e.id }))).join('');
  }
  private drawMap() {
    const cv = this.body.querySelector<HTMLCanvasElement>('.ph-map')!, dpr = Math.min(2, devicePixelRatio), W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const list = ESTATES.filter((e) => e.t === this.kind), me = this.host.pos(), all = [...list];
    const x0 = Math.min(...all.map((p) => p.x)), x1 = Math.max(...all.map((p) => p.x)), z0 = Math.min(...all.map((p) => p.z)), z1 = Math.max(...all.map((p) => p.z));
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, s = Math.min((W - 44) / (x1 - x0 || 1), (H - 40) / (z1 - z0 || 1));
    const g = cv.getContext('2d')!, at = (x: number, z: number) => [W / 2 + (x - cx) * s, H / 2 + (z - cz) * s];
    g.setTransform(dpr, 0, 0, dpr, (W / 2) * dpr, (H / 2) * dpr);
    g.fillStyle = '#17181c'; g.fillRect(-W / 2, -H / 2, W, H);
    this.host.map.drawWorld(g, cx, cz, s, Math.hypot(W, H) / 2);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pins = list.map((e) => ({ e, p: at(e.x, e.z) }));
    for (const { e, p: [x, y] } of pins) {
      const mine = this.host.estates.has(e.id);
      g.fillStyle = '#0e0e11'; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill();
      g.fillStyle = mine ? '#49e58f' : '#ffc23d'; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill();
      if (e.id === this.pick) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 14, 0, 7); g.stroke(); }
      g.fillStyle = '#17181c'; drawIcon(g, estateIcon(e), x, y, 13);
    }
    const [px, py] = at(me.x, me.z);
    if (px > 0 && px < W && py > 0 && py < H) { g.fillStyle = '#ff2d95'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 4.5, 0, 7); g.fill(); g.stroke(); }
    cv.onclick = (ev) => {
      const r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      const b = pins.map((q) => ({ q, d: Math.hypot(q.p[0] - x, q.p[1] - y) })).sort((i, j) => i.d - j.d)[0];
      if (b.d > 26) return;
      if (this.pick === b.q.e.id) { this.go({ s: 'estate', a: b.q.e.id }); return; }
      this.pick = b.q.e.id; this.redraw();
      this.body.querySelector('.ph-row.pick')?.scrollIntoView({ block: 'nearest' });
    };
  }
  private estate(id: string) {
    const e = estateById(id)!, E = this.host.estates, F = this.host.fleet, own = E.has(id);
    const does = e.day ? [`Rende ${eur(e.day)} ogni giorno di gioco`, 'L\'incasso arriva da solo sul conto', 'Resta aperta a tutti, e la cassa non si rapina'] : e.spots ? [`${e.spots} posti auto`, 'Le auto dentro restano salvate', 'Si entra in auto o a piedi'] : ['Dormi e recuperi le forze', 'Armadio e frigo', 'Ci torni quando muori, se la scegli'];
    let h = `<i class="ph-photo" style="${homePic(e)}"></i><div class="ph-price">${own ? 'Tua' : eur(e.price)}</div><p class="ph-where">${e.where}</p><ul>${does.map((d) => `<li>${d}</li>`).join('')}</ul>`;
    if (!own) h += this.buy('buy', 'Compra', e.price, () => {
      this.host.pay(e.price, e.n); E.add(id); this.host.moved();
      const got = e.spots ? F.settle() : [];
      this.soon('case', `${e.n} è sua. ${e.day ? 'Il primo incasso arriva fra un giorno, dallo Studio Contarin.' : e.spots ? 'Si fermi davanti alla serranda con l\'auto e può parcheggiare.' : 'La porta è aperta: buona permanenza.'}`);
      this.info = got.length ? `Comprato: Nicolò ci ha già portato ${got.map((g) => g.name).join(' e ')}.` : 'Comprata: è tua.'; this.redraw();
    });
    else if (e.day) h += `<p class="ph-where">Prossimo incasso: ${eur(e.day)} fra ${hours(this.host.income.left(id, this.host.story.now))}</p>`;
    else if (e.spots) h += `<p class="ph-where">${F.parked.filter((c) => c.g === id).length} posti occupati su ${e.spots}</p>`;
    else if (E.live !== id) h += this.btnHtml('Vai a vivere qui', () => { E.moveIn(id); this.host.moved(); this.redraw(); });
    else h += '<p class="ph-where">Vivi qui</p>' + this.btnHtml('Torna a vivere da Nicolò', () => { E.moveIn(''); this.host.moved(); this.redraw(); }, 'dim');
    return h + this.btnHtml('Segna sulla mappa', () => this.mark(e.x, e.z, e.n), 'dim');
  }

  // ---------- contatti ----------
  private people() {
    return CONTACTS.map((c) => {
      const w = WHO[c.who];
      return this.host.story.has(c.after) ? this.row({ dot: w.c, t: w.n, s: c.does }, () => this.go({ s: c.s })) : this.row({ ic: 'lock', t: 'Contatto bloccato', s: 'Si sblocca andando avanti con la storia', cls: 'shut' });
    }).join('');
  }
  /** chiama qualcuno: o parte, o dice perché no */
  private ask(no: string | null, ok: string) { this.info = no ?? ok; this.redraw(); }
  private bring() {
    const F = this.host.fleet, wait = this.host.waiting();
    if (wait) return `<p class="ph-empty">${wait.kind === 'nicolo' ? 'Sta arrivando con la tua auto.' : 'Hai già chiamato un taxi.'}</p>`;
    if (!F.size) return '<p class="ph-empty">Non hai auto tue. Comprane una, o rubala e registrala in officina.</p>';
    const one = (key: string, pic: CarModel, s: string, from: 'street' | 'parked', i: number) => this.row({ pic: carPic(pic), t: pic.name, s, cls: this.armed === key ? 'pick' : '' }, () => { this.armed = key; this.redraw(); }) + (this.armed === key
      ? this.buy(key, '', BRING, () => this.ask(this.host.bring(from, i), `Arriva con la ${pic.name}. Aspettalo in strada.`)) : '');
    const me = this.host.pos();
    return `<p class="ph-where">Te la porta dove sei per ${eur(BRING)}. Quale?</p>` + F.street.map((c, i) => one('s' + i, c.model, `In strada, a ${km(Math.hypot(c.pos.x - me.x, c.pos.z - me.z))}`, 'street', i)).join('')
      + F.parked.map((c, i) => one('p' + i, modelById(c.id)!, estateById(c.g)!.n, 'parked', i)).join('');
  }
  private taxi() {
    const wait = this.host.waiting(), me = this.host.pos(), way = this.host.map.waypoint, live = estateById(this.host.estates.live);
    if (wait) return `<p class="ph-empty">${wait.kind === 'nicolo' ? 'Aspetta prima Nicolò con la tua auto.' : wait.there ? 'Il taxi ti aspetta: sali.' : 'Il taxi sta arrivando.'}</p>` + (wait.kind === 'taxi' ? this.btnHtml('Disdici', () => { this.host.cancelTaxi(); this.ask(null, 'Corsa disdetta.'); }, 'dim') : '');
    const list: { x: number; z: number; label: string; ic: IconName }[] = [
      ...(way ? [{ x: way.x, z: way.z, label: way.label || 'Segnalino', ic: 'pin' as const }] : []),
      ...(live ? [{ x: live.x, z: live.z, label: live.n, ic: 'home' as const }] : []),
      { x: HOME.x, z: HOME.z, label: 'Casa di Nicolò', ic: 'home' }, { x: GARAGE.x, z: GARAGE.z, label: 'Officina Cozzi', ic: 'wrench' }, { x: 0, z: 0, label: 'Piazza di Mira', ic: 'pin' },
    ];
    const far = list.filter((d) => Math.hypot(d.x - me.x, d.z - me.z) > 120);
    return (way ? '' : '<p class="ph-where">Per andare altrove, tocca prima un punto sulla mappa.</p>') + far.map((d, i) => {
      const m = Math.hypot(d.x - me.x, d.z - me.z) * 1.3, price = this.host.story.has('s02') ? 0 : fare(m), key = 't' + i;
      return this.row({ ic: d.ic, dot: '#8a7a1c', t: d.label, s: km(m), r: price ? eur(price) : 'gratis', cls: this.armed === key ? 'pick' : '' }, () => { this.armed = key; this.redraw(); }) + (this.armed === key ? this.buy(key, '', price, () => this.ask(this.host.taxi({ x: d.x, z: d.z, label: d.label, price }), 'Arriva fra poco. Si paga salendo.')) : '');
    }).join('') + this.btnHtml('Apri la mappa', () => { this.close(); this.host.openMap(); }, 'dim');
  }
  private lawyer() {
    const S = this.host.story, n = this.host.stars(), wait = S.lawyerAt + LAWYER_WAIT - S.now;
    const star = !n ? '<p class="ph-empty">Adesso non la cerca nessuno.</p>' : wait > 0 ? `<p class="ph-empty">Ha appena usato i suoi favori: riprova fra ${hours(wait)}.</p>`
      : this.buy('star', `Togli una stella: ${eur(LAWYER * n)}`, LAWYER * n, () => { this.host.pay(LAWYER * n, WHO.avvocato.n); S.lawyerAt = S.now; S.save(); this.host.soften(); this.ask(null, n > 1 ? 'Una stella in meno.' : 'Non la cercano più.'); });
    const fine = S.shield ? '<p class="ph-where">Tutela già pagata: vale per il prossimo arresto.</p>'
      : this.buy('fine', `Tutela: ${eur(SHIELD)}`, SHIELD, () => { this.host.pay(SHIELD, WHO.avvocato.n); S.shield = true; S.save(); this.ask(null, 'Alla prossima multa ne paga un quarto.'); });
    return `<h4>Ricercato</h4><p class="ph-where">Stelle adesso: ${n || 'nessuna'}</p>${star}<h4>Multe</h4><p class="ph-where">Al prossimo arresto la multa scende a un quarto.</p>${fine}`;
  }
  private tips() {
    const S = this.host.story, t = S.tip;
    if (t) return `<div class="ph-card"><small>Soffiata valida ancora ${hours(t.until - S.now)}</small><b>${t.n}</b><small>Bottino più alto del ${Math.round((TIP_BONUS - 1) * 100)}%</small></div>${this.btnHtml('Segna sulla mappa', () => this.mark(t.x, t.z, t.n))}`;
    return `<p class="ph-where">Ti dice dove c'è più contante del solito: per un giorno, lì il bottino sale del ${Math.round((TIP_BONUS - 1) * 100)}%.</p>` + this.buy('tip', `Chiedi una soffiata: ${eur(TIP)}`, TIP, () => {
      const q = this.host.askTip();
      if (!q) { this.ask('Oggi non si muove niente. Riprova più tardi.', ''); return; }
      this.host.pay(TIP, WHO.merlo.n); this.mark(q.x, q.z, q.n);
    });
  }

  // ---------- record ----------
  private records() {
    const R = this.host.records.s, sport = JSON.parse(localStorage.getItem('gtm-sport') || '{}') as Record<string, number>, num = (n: number) => Math.floor(n).toLocaleString('it-IT');
    const sec = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`;
    const list = (t: string, rows: [string, string][]) => `<h4>${t}</h4>` + rows.map(([a, b]) => `<div class="ph-row"><span><b>${a}</b></span><u>${b}</u></div>`).join('');
    return list('Colpi riusciti', [['Negozi', num(R.shops)], ['Banche', num(R.banks)], ['Gioiellerie', num(R.jewels)], ['Colpo migliore', eur(R.best)], ['Bottino in tutto', eur(R.loot)]])
      + list('Sport', [['400 metri', dash(sport['400'], sec)], ['50 metri a nuoto', dash(sport['50'], sec)], ['Gol in una partita', dash(sport.gol, num)], ['Canestri di fila', dash(sport.basket, num)], ['Trick in skate', dash(sport.skate, (n) => `${num(n)} punti`)]])
      + list('Polizia', [['Stelle, massimo', num(R.stars)], ['Fughe riuscite', num(R.escapes)], ['Arresti', num(R.arrests)]])
      + list('In giro', [['Tempo di gioco', span(R.time)], ['A piedi', km(R.walk)], ['Alla guida', km(R.drive)], ['Velocità massima', `${num(R.top)} km/h`], ['Auto rubate', num(R.stolen)], ['Corse in taxi', num(R.rides)], ['Morti', num(R.deaths)]]);
  }

  // ---------- banca ----------
  private bank() {
    const B = this.host.bank, M = this.host.money();
    const pay = (n: number, label: string) => {
      this.host.pay(n, 'Rata al Guapo'); B.payDebt(n); this.soon('furio', debtText(n, B.debt)); this.info = `Pagati ${label}.`; this.redraw();
    };
    const parts = [1000, 5000, 10000].filter((n) => n < B.debt), all = Math.min(B.debt, M);
    const btns = B.debt ? parts.filter((n) => n <= M).map((n) => (this.armed === 'r' + n ? this.btnHtml(`Conferma ${eur(n)}`, () => { this.armed = ''; pay(n, eur(n)); }, 'hot') : this.btnHtml(eur(n), () => { this.armed = 'r' + n; this.redraw(); }))).join('')
      + (all > 0 ? (this.armed === 'all' ? this.btnHtml(`Conferma ${eur(all)}`, () => { this.armed = ''; pay(all, eur(all)); }, 'hot') : this.btnHtml(all === B.debt ? `Salda ${eur(all)}` : `Tutto: ${eur(all)}`, () => { this.armed = 'all'; this.redraw(); })) : '<p class="ph-empty">Non hai soldi per una rata.</p>') : '';
    return `<div class="ph-card"><small>Saldo</small><b>${eur(M)}</b></div><div class="ph-card red"><small>Debito col Guapo</small><b>${B.debt ? eur(B.debt) : 'Saldato'}</b></div>${B.debt ? `<h4>Paga una rata</h4><div class="ph-two">${btns}</div>` : ''}
      <h4>Movimenti</h4>` + (B.moves.length ? B.moves.map((m) => `<div class="ph-row"><span><b>${m.w}</b><small>${time(m.h)}</small></span><u class="${m.n > 0 ? 'in' : 'out'}">${m.n > 0 ? '+' : '−'} ${eur(Math.abs(m.n))}</u></div>`).join('') : '<p class="ph-empty">Nessun movimento.</p>');
  }
}
