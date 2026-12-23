// Pulsante di pausa e menu: Riprendi, Mappa, Impostazioni, Comandi e (provvisorio) Guardaroba per provare capelli e vestiti.
import { settingsRows } from './hud';
import { icon } from './icons';
import { HAIRS, TOPS, LEGS, SHOES, COLORS, type Wardrobe } from '../player/outfit';
import { COSTUMES, garment, type Slot } from '../player/catalog';
import { closet } from '../player/closet';

/** trucco: tasto singolo; on() dice se è acceso (per quelli che si accendono e spengono) */
/** elenco dei comandi (menu pausa e menu principale) */
export function controlsHtml(touch: boolean) {
  const rows: [string, string][] = touch ? [
    ['Pollice sinistro', 'joystick: cammina (spingi di più per correre piano)'],
    ['Pollice destro', 'trascina per girare la visuale'],
    ['Scatto', 'corsa veloce, consuma la stamina'],
    ['Salta', 'salto, a piedi; davanti a un muretto o a un bancone lo scavalchi'],
    ['Giù', 'ti accovacci: ti vedono a metà distanza, quasi mai da dietro, e muretti e auto ti nascondono; l\'occhio si riempie quando qualcuno ti nota'],
    ['Entra / Esci', 'auto, negozi, officine e le cose di casa'],
    ['Spara / Pugno / Usa', 'spara con l\'arma, colpisci col coltello, tira pugni a mani nude, mangia, bevi o fuma l\'oggetto in mano'],
    ['Mira', 'tieni premuto per mirare; punta un negoziante per rapinarlo'],
    ['Arma in alto a destra', 'apre la ruota: tocca o trascina su armi e oggetti, le frecce ai lati cambiano arma'],
    ['In auto', 'volante a sinistra, acceleratore e freno a destra (tieni il freno per la retro), freno a mano per derapare; Esci in corsa per buttarti fuori'],
    ['Telefono', 'l\'icona accanto alla minimappa: messaggi, lavori, auto, case e banca; mentre lo usi puoi camminare'],
    ['Minimappa', 'toccala per la mappa intera; tocca un punto per il segnalino'],
  ] : [
    ['W A S D / frecce', 'muoviti, guida'],
    ['Mouse', 'gira la visuale (clic per bloccare il puntatore)'],
    ['Shift', 'scatto (consuma la stamina)'],
    ['Spazio', 'salto a piedi (davanti a un muretto o a un bancone lo scavalchi), freno a mano in auto'],
    ['C', 'ti accovacci e ti rialzi: ti vedono a metà distanza, quasi mai da dietro, e muretti e auto ti nascondono; l\'occhio si riempie quando qualcuno ti nota'],
    ['E / F / Invio', 'entra ed esci da auto (in corsa ti butti fuori), negozi e officine; usa l\'oggetto in mano'],
    ['Clic sinistro', 'spara, o pugno a mani nude'],
    ['Clic destro', 'mira; punta un negoziante per rapinarlo'],
    ['1-6 / 0 / Q, R', 'armi (0 mani nude e coltello), ricarica'],
    ['Tab (tieni premuto)', 'ruota di armi e oggetti: mouse per scegliere, rotella per cambiare'],
    ['T', 'telefono: messaggi, lavori, auto, case e banca (frecce, Invio, Esc, o col mouse); mentre lo usi puoi camminare'],
    ['M', 'mappa intera; clic su un punto per il segnalino'],
    ['Esc / P', 'pausa'],
  ];
  return `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}

export interface Cheat { label: string; sub?: string; run: () => void; on?: () => boolean; /** si apre in un elenco invece di fare qualcosa */ list?: () => Cheat[] }

export class PauseMenu {
  readonly button = document.createElement('button');
  readonly el = document.createElement('div');
  open = false;
  /** guardaroba aperto: il gioco mostra Santiago da vicino */
  dressing = false;
  onChange: (open: boolean) => void = () => {};
  onMap: () => void = () => {};
  onMenu: () => void = () => {};
  /** c'è una missione da poter abbandonare? */
  inMission: () => boolean = () => false;
  onQuit: () => void = () => {};

  constructor(hud: HTMLElement, touch: boolean, private wardrobe: Wardrobe) {
    this.button.className = 'pause-btn';
    this.button.setAttribute('aria-label', 'Pausa');
    this.button.innerHTML = '<i></i><i></i>';
    hud.appendChild(this.button);
    this.button.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.button.addEventListener('click', () => this.toggle(true));

    this.el.className = 'pause';
    this.el.hidden = true;
    this.el.innerHTML = `
      <div class="p-bg"></div>
      <div class="p-side">
        <div class="p-logo"><span>GRAND THEFT</span><b>MIRA</b><small>Brenta Nera</small></div>
        <nav>
          <button data-go="resume" class="p-item primary"><em>${icon('play')}</em>Riprendi</button>
          <button data-go="map" class="p-item"><em>${icon('map')}</em>Mappa</button>
          <button data-go="quit" class="p-item" hidden><em>${icon('close')}</em>Abbandona missione</button>
          <button data-go="settings" class="p-item"><em>${icon('gear')}</em>Impostazioni</button>
          <button data-go="controls" class="p-item"><em>${icon('keys')}</em>Comandi</button>
          <button data-go="menu" class="p-item"><em>${icon('left')}</em>Menu principale</button>
          <button data-go="cheat" class="p-item test"><em>${icon('bolt')}</em>Cheat <small>prova</small></button>
          <button data-go="wardrobe" class="p-item test"><em>${icon('scissors')}</em>Guardaroba <small>prova</small></button>
        </nav>
        <div class="p-foot">© OpenStreetMap contributors</div>
      </div>
      <div class="p-panel" data-pane="settings" hidden><h2>Impostazioni <span>grafica</span></h2><div class="p-rows"></div></div>
      <div class="p-panel" data-pane="cheat" hidden><h2>Cheat <span>prova</span></h2><div class="c-rows"></div></div>
      <div class="p-panel wardrobe" data-pane="wardrobe" hidden><h2><button class="w-back" aria-label="Indietro">‹</button>Guardaroba <span>prova</span></h2><div class="w-rows"></div></div>
      <div class="p-panel" data-pane="controls" hidden><h2>Comandi</h2>${controlsHtml(touch)}</div>`;
    document.body.appendChild(this.el);
    settingsRows(this.el.querySelector('.p-rows')!);
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => b.addEventListener('click', () => {
      const go = b.dataset.go!;
      if (go === 'resume') this.toggle(false);
      else if (go === 'map') { this.toggle(false); this.onMap(); }
      else if (go === 'menu') this.onMenu();
      else if (go === 'quit') { this.toggle(false); this.onQuit(); }
      else this.pane(go);
    }));
    this.el.querySelector('.p-bg')!.addEventListener('click', () => { if (!this.dressing) this.toggle(false); });
    this.el.querySelector('.w-back')!.addEventListener('click', () => this.pane(null));
    addEventListener('keydown', (e) => {
      if (document.body.classList.contains('garage-open')) return; // in officina Esc torna indietro
      if (e.code === 'Escape' || e.code === 'KeyP') this.toggle(!this.open);
    });
  }

  /** riempie il menu dei trucchi */
  setCheats(list: Cheat[]) {
    const box = this.el.querySelector<HTMLElement>('.c-rows')!;
    box.innerHTML = '';
    const paint = () => box.querySelectorAll<HTMLButtonElement>(':scope > button').forEach((b, i) => b.classList.toggle('on', !!list[i].on?.()));
    for (const c of list) {
      const b = document.createElement('button'); b.className = 'c-btn';
      b.innerHTML = `<b>${c.label}</b>${c.sub ? `<small>${c.sub}</small>` : ''}${c.on ? '<i></i>' : ''}`;
      box.appendChild(b);
      if (c.list) {
        b.innerHTML += '<em>▾</em>';
        const sub = document.createElement('div'); sub.className = 'c-sub'; sub.hidden = true; box.appendChild(sub);
        b.addEventListener('click', () => {
          sub.hidden = !sub.hidden; sub.innerHTML = '';
          for (const q of c.list!()) { const s = document.createElement('button'); s.className = 'c-btn'; s.innerHTML = `<b>${q.label}</b>${q.sub ? `<small>${q.sub}</small>` : ''}`; s.addEventListener('click', () => q.run()); sub.appendChild(s); }
        });
      } else b.addEventListener('click', () => { c.run(); paint(); });
    }
    paint();
  }

  private wardrobeRows(panel: HTMLElement) {
    const w = this.wardrobe, top = panel.scrollTop, redo = () => this.wardrobeRows(panel);
    panel.innerHTML = '';
    const row = (label: string, cls: string) => { const r = document.createElement('div'); r.className = 'mrow'; r.innerHTML = `<div class="mlabel"><b>${label}</b></div>`; const g = document.createElement('div'); g.className = cls; r.appendChild(g); panel.appendChild(r); return g; };
    const btn = (g: HTMLElement, text: string, on: boolean, run: () => void) => { const b = document.createElement('button'); b.textContent = text; b.classList.toggle('on', on); b.addEventListener('click', () => { run(); redo(); }); g.appendChild(b); };
    const colors = (label: string, list: string[], key: 'hairColor' | `${Slot}Color`) => { if (list.length < 2) return; const g = row(label, 'swatches'); for (const c of list) { const b = document.createElement('button'); b.style.background = c; b.setAttribute('aria-label', c); b.classList.toggle('on', c === w.look[key]); b.addEventListener('click', () => { w.set({ [key]: c }); redo(); }); g.appendChild(b); } };
    // costumi: quelli trovati si mettono interi, degli altri c'è solo l'indizio
    const on = closet.worn(w.look), cg = row(`Costumi ${closet.count} su ${COSTUMES.length}`, 'seg wrap');
    for (const c of COSTUMES) if (closet.found(c.id)) btn(cg, c.name, c.id === on, () => (c.id === on ? closet.undress(w) : closet.wear(w, c.id)));
    if (on) btn(cg, 'Togli il costume', false, () => closet.undress(w));
    if (closet.count < COSTUMES.length) { const d = document.createElement('details'); d.className = 'w-hints'; d.innerHTML = `<summary>Dove sono gli altri</summary>${COSTUMES.filter((c) => !closet.found(c.id)).map((c) => `<p>${c.hint}</p>`).join('')}`; cg.after(d); }
    if (!closet.count) cg.remove();
    const hair = row('Capelli', 'seg wrap'); for (const h of HAIRS) btn(hair, h.name, h.id === w.look.hair, () => w.set({ hair: h.id }));
    colors('Colore capelli', COLORS.hair, 'hairColor');
    const beard = row('Barba', 'seg'); btn(beard, 'No', !w.look.beard, () => w.set({ beard: false })); btn(beard, 'Sì', w.look.beard, () => w.set({ beard: true }));
    // capi: quelli di partenza e quelli comprati
    const BASE: Partial<Record<Slot, { id: string; name: string }[]>> = { top: TOPS, legs: LEGS, shoes: SHOES };
    for (const [slot, label] of [['top', 'Sopra'], ['legs', 'Pantaloni'], ['shoes', 'Scarpe'], ['hat', 'Cappello'], ['face', 'Viso'], ['back', 'Schiena']] as [Slot, string][]) {
      const base = BASE[slot], mine = closet.items(slot), col = `${slot}Color` as const, now = w.look[slot];
      if (!base && !mine.length) continue;
      const g = row(label, 'seg wrap');
      if (!base) btn(g, 'Niente', !now, () => w.set({ [slot]: undefined }));
      for (const it of base ?? []) btn(g, it.name, it.id === now, () => w.set({ [slot]: it.id }));
      for (const it of mine) btn(g, it.name, it.id === now, () => w.set({ [slot]: it.id, [col]: it.colors[0] }));
      const it = garment(slot, now); if (now && now !== 'none' && !it?.costume) colors('Colore', it?.colors ?? COLORS[slot as 'top' | 'legs' | 'shoes'], col);
    }
    panel.scrollTop = top;
  }

  private pane(name: string | null) {
    if (name === 'wardrobe') this.wardrobeRows(this.el.querySelector('.w-rows')!);
    this.dressing = name === 'wardrobe';
    this.el.classList.toggle('dressing', this.dressing);
    this.el.querySelectorAll<HTMLElement>('.p-panel').forEach((p) => (p.hidden = p.dataset.pane !== name));
    this.el.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => b.classList.toggle('sel', b.dataset.go === name));
  }

  /** apre direttamente il guardaroba (dall'armadio di casa) */
  openWardrobe() { this.toggle(true); this.pane('wardrobe'); }

  toggle(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    this.el.hidden = !open;
    if (open) { this.pane(null); this.el.querySelector<HTMLElement>('[data-go=quit]')!.hidden = !this.inMission(); if (document.pointerLockElement) document.exitPointerLock(); }
    this.onChange(open);
  }
}
