// Pulsante di pausa e menu: Riprendi, Mappa, Impostazioni, Comandi.
import { settingsRows } from './hud';

export class PauseMenu {
  readonly button = document.createElement('button');
  readonly el = document.createElement('div');
  open = false;
  onChange: (open: boolean) => void = () => {};
  onMap: () => void = () => {};

  constructor(hud: HTMLElement, touch: boolean) {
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
          <button data-go="resume" class="p-item primary"><em>▶</em>Riprendi</button>
          <button data-go="map" class="p-item"><em>◈</em>Mappa</button>
          <button data-go="settings" class="p-item"><em>⚙</em>Impostazioni</button>
          <button data-go="controls" class="p-item"><em>⌨</em>Comandi</button>
        </nav>
        <div class="p-foot">© OpenStreetMap contributors</div>
      </div>
      <div class="p-panel" data-pane="settings" hidden><h2>Impostazioni <span>grafica</span></h2><div class="p-rows"></div></div>
      <div class="p-panel" data-pane="controls" hidden><h2>Comandi</h2>${touch ? `
        <dl>
          <dt>Pollice sinistro</dt><dd>joystick: cammina (spingi di più per correre piano)</dd>
          <dt>Pollice destro</dt><dd>trascina per girare la visuale</dd>
          <dt>Scatto</dt><dd>corsa veloce, consuma la stamina</dd>
          <dt>Entra / Esci</dt><dd>auto e negozi</dd>
          <dt>In auto</dt><dd>volante a sinistra, acceleratore e freno a destra (tieni il freno per la retro)</dd>
          <dt>Minimappa</dt><dd>toccala per aprire la mappa intera</dd>
        </dl>` : `
        <dl>
          <dt>W A S D / frecce</dt><dd>muoviti, guida</dd>
          <dt>Mouse</dt><dd>gira la visuale (clic per bloccare il puntatore)</dd>
          <dt>Shift</dt><dd>scatto (consuma la stamina)</dd>
          <dt>E / F / Invio</dt><dd>entra ed esci da auto e negozi</dd>
          <dt>Spazio</dt><dd>freno a mano</dd>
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
    this.el.querySelector('.p-bg')!.addEventListener('click', () => this.toggle(false));
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') this.toggle(!this.open);
    });
  }

  private pane(name: string | null) {
    this.el.querySelectorAll<HTMLElement>('.p-panel').forEach((p) => (p.hidden = p.dataset.pane !== name));
    this.el.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => b.classList.toggle('sel', b.dataset.go === name));
  }

  toggle(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    this.el.hidden = !open;
    if (open) { this.pane(null); if (document.pointerLockElement) document.exitPointerLock(); }
    this.onChange(open);
  }
}
