// Pulsante di pausa e menu: Riprendi, Mappa, Impostazioni, Comandi e (provvisorio) Guardaroba per provare capelli e vestiti.
import { settingsRows } from './hud';
import { icon } from './icons';
import { HAIRS, TOPS, LEGS, SHOES, COLORS, type Look, type Wardrobe } from '../player/outfit';

/** trucco: tasto singolo; on() dice se è acceso (per quelli che si accendono e spengono) */
export interface Cheat { label: string; sub?: string; run: () => void; on?: () => boolean }

export class PauseMenu {
  readonly button = document.createElement('button');
  readonly el = document.createElement('div');
  open = false;
  /** guardaroba aperto: il gioco mostra Santiago da vicino */
  dressing = false;
  onChange: (open: boolean) => void = () => {};
  onMap: () => void = () => {};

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
          <button data-go="settings" class="p-item"><em>${icon('gear')}</em>Impostazioni</button>
          <button data-go="controls" class="p-item"><em>${icon('keys')}</em>Comandi</button>
          <button data-go="cheat" class="p-item test"><em>${icon('bolt')}</em>Cheat <small>prova</small></button>
          <button data-go="wardrobe" class="p-item test"><em>${icon('scissors')}</em>Guardaroba <small>prova</small></button>
        </nav>
        <div class="p-foot">© OpenStreetMap contributors</div>
      </div>
      <div class="p-panel" data-pane="settings" hidden><h2>Impostazioni <span>grafica</span></h2><div class="p-rows"></div></div>
      <div class="p-panel" data-pane="cheat" hidden><h2>Cheat <span>prova</span></h2><div class="c-rows"></div></div>
      <div class="p-panel wardrobe" data-pane="wardrobe" hidden><h2><button class="w-back" aria-label="Indietro">‹</button>Guardaroba <span>prova</span></h2><div class="w-rows"></div></div>
      <div class="p-panel" data-pane="controls" hidden><h2>Comandi</h2>${touch ? `
        <dl>
          <dt>Pollice sinistro</dt><dd>joystick: cammina (spingi di più per correre piano)</dd>
          <dt>Pollice destro</dt><dd>trascina per girare la visuale</dd>
          <dt>Scatto</dt><dd>corsa veloce, consuma la stamina</dd>
          <dt>Entra / Esci</dt><dd>auto e negozi</dd>
          <dt>In auto</dt><dd>volante a sinistra, acceleratore e freno a destra (tieni il freno per la retro)</dd>
          <dt>Arma in alto a destra</dt><dd>apre la ruota: tocca o trascina su armi e oggetti</dd>
          <dt>Usa</dt><dd>mangia, bevi o fuma l'oggetto in mano</dd>
          <dt>Minimappa</dt><dd>toccala per aprire la mappa intera</dd>
        </dl>` : `
        <dl>
          <dt>W A S D / frecce</dt><dd>muoviti, guida</dd>
          <dt>Mouse</dt><dd>gira la visuale (clic per bloccare il puntatore)</dd>
          <dt>Shift</dt><dd>scatto (consuma la stamina)</dd>
          <dt>E / F / Invio</dt><dd>entra ed esci da auto e negozi</dd>
          <dt>Spazio</dt><dd>freno a mano</dd>
          <dt>Tab (tieni premuto)</dt><dd>ruota di armi e oggetti: mouse per scegliere, rotella per cambiare</dd>
          <dt>Clic sinistro</dt><dd>spara, o usa l'oggetto in mano</dd>
          <dt>M</dt><dd>mappa intera</dd>
          <dt>Esc / P</dt><dd>pausa</dd>
        </dl>`}</div>`;
    document.body.appendChild(this.el);
    settingsRows(this.el.querySelector('.p-rows')!);
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => b.addEventListener('click', () => {
      const go = b.dataset.go!;
      if (go === 'resume') this.toggle(false);
      else if (go === 'map') { this.toggle(false); this.onMap(); }
      else this.pane(go);
    }));
    this.el.querySelector('.p-bg')!.addEventListener('click', () => { if (!this.dressing) this.toggle(false); });
    this.el.querySelector('.w-back')!.addEventListener('click', () => this.pane(null));
    this.wardrobeRows(this.el.querySelector('.w-rows')!);
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') this.toggle(!this.open);
    });
  }

  /** riempie il menu dei trucchi */
  setCheats(list: Cheat[]) {
    const box = this.el.querySelector<HTMLElement>('.c-rows')!;
    box.innerHTML = '';
    const paint = () => box.querySelectorAll<HTMLButtonElement>('button').forEach((b, i) => b.classList.toggle('on', !!list[i].on?.()));
    for (const c of list) {
      const b = document.createElement('button'); b.className = 'c-btn';
      b.innerHTML = `<b>${c.label}</b>${c.sub ? `<small>${c.sub}</small>` : ''}${c.on ? '<i></i>' : ''}`;
      b.addEventListener('click', () => { c.run(); paint(); });
      box.appendChild(b);
    }
    paint();
  }

  private wardrobeRows(panel: HTMLElement) {
    const w = this.wardrobe;
    const row = (label: string, render: (g: HTMLElement) => void) => {
      const r = document.createElement('div'); r.className = 'mrow';
      r.innerHTML = `<div class="mlabel"><b>${label}</b></div>`;
      const g = document.createElement('div');
      r.appendChild(g); panel.appendChild(r);
      render(g);
    };
    const choice = (label: string, items: { id: string; name: string }[], key: 'hair' | 'top' | 'legs' | 'shoes') => row(label, (g) => {
      g.className = 'seg wrap';
      const paint = () => g.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', items[i].id === w.look[key]));
      for (const it of items) {
        const b = document.createElement('button'); b.textContent = it.name;
        b.addEventListener('click', () => { w.set({ [key]: it.id } as Partial<Look>); paint(); });
        g.appendChild(b);
      }
      paint();
    });
    const colors = (label: string, list: string[], key: 'hairColor' | 'topColor' | 'legsColor' | 'shoesColor') => row(label, (g) => {
      g.className = 'swatches';
      const paint = () => g.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', list[i] === w.look[key]));
      for (const c of list) {
        const b = document.createElement('button'); b.style.background = c; b.setAttribute('aria-label', c);
        b.addEventListener('click', () => { w.set({ [key]: c } as Partial<Look>); paint(); });
        g.appendChild(b);
      }
      paint();
    });
    choice('Capelli', HAIRS, 'hair');
    colors('Colore capelli', COLORS.hair, 'hairColor');
    row('Barba', (g) => {
      g.className = 'seg';
      const opts: [boolean, string][] = [[false, 'No'], [true, 'Sì']];
      const paint = () => g.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', opts[i][0] === w.look.beard));
      for (const [v, t] of opts) { const b = document.createElement('button'); b.textContent = t; b.addEventListener('click', () => { w.set({ beard: v }); paint(); }); g.appendChild(b); }
      paint();
    });
    choice('Sopra', TOPS, 'top');
    colors('Colore', COLORS.top, 'topColor');
    choice('Pantaloni', LEGS, 'legs');
    colors('Colore', COLORS.legs, 'legsColor');
    choice('Scarpe', SHOES, 'shoes');
    colors('Colore', COLORS.shoes, 'shoesColor');
  }

  private pane(name: string | null) {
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
    if (open) { this.pane(null); if (document.pointerLockElement) document.exitPointerLock(); }
    this.onChange(open);
  }
}
