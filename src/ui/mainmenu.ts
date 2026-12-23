// Menu principale: si apre dopo il caricamento sopra la città che gira lenta sullo sfondo.
// Gioca / Continua, Nuova partita (con conferma), Impostazioni, Comandi, Crediti. Grigio scuro e rosa neon.
import { settingsRows } from './hud';
import { controlsHtml } from './pause';
import { icon } from './icons';
import { newsHtml, newsRead, newsUnread } from './news';

/** chiavi del salvataggio cancellate da Nuova partita (le impostazioni restano) */
const SAVE_KEYS = ['gtm-trapano', 'gtm-disturbatore', 'gtm-money', 'gtm-items', 'gtm-armi', 'gtm-mycar', 'gtm-auto', 'gtm-ultima', 'gtm-case', 'gtm-banca', 'gtm-telefono', 'gtm-storia', 'gtm-attivita', 'gtm-record', 'gtm-rapine', 'gtm-look', 'gtm-vestiti'];

export interface SaveInfo { money: number; weapons: number; car: string | null }

export class MainMenu {
  readonly el = document.createElement('div');
  open = false;
  onPlay: () => void = () => {};
  private items: HTMLButtonElement[] = [];
  private sel = 0;
  private panel: string | null = null;

  constructor(touch: boolean, private info: () => SaveInfo) {
    this.el.className = 'mm';
    this.el.hidden = true;
    const hasSave = SAVE_KEYS.some((k) => localStorage.getItem(k) !== null);
    this.el.innerHTML = `
      <div class="mm-shade"></div>
      <div class="mm-lines"></div>
      <div class="mm-side">
        <img class="mm-logo" src="${import.meta.env.BASE_URL}logo-dark.webp" alt="Grand Theft Mira" />
        <div class="mm-sub"><span>Brenta Nera</span><i></i><small>Riviera del Brenta · VE</small></div>
        <nav class="mm-nav">
          <button data-go="play" class="mm-item primary"><em>${icon('play')}</em><b>${hasSave ? 'Continua' : 'Gioca'}</b><small class="mm-save"></small></button>
          <button data-go="new" class="mm-item"><em>${icon('bolt')}</em><b>Nuova partita</b></button>
          <button data-go="settings" class="mm-item"><em>${icon('gear')}</em><b>Impostazioni</b></button>
          <button data-go="controls" class="mm-item"><em>${icon('keys')}</em><b>Comandi</b></button>
          <button data-go="credits" class="mm-item"><em>${icon('map')}</em><b>Crediti</b></button>
        </nav>
        <div class="mm-foot"><b>DEMO</b><span>Versione dimostrativa: il gioco è incompleto e ancora in sviluppo.</span></div>
      </div>
      <section class="mm-panel" data-pane="settings" hidden><h2><button class="mm-back" aria-label="Indietro">${icon('left')}</button>Impostazioni <span>grafica</span></h2><div class="mm-rows"></div></section>
      <section class="mm-panel" data-pane="controls" hidden><h2><button class="mm-back" aria-label="Indietro">${icon('left')}</button>Comandi <span>${touch ? 'telefono' : 'PC'}</span></h2>${controlsHtml(touch)}</section>
      <section class="mm-panel" data-pane="credits" hidden><h2><button class="mm-back" aria-label="Indietro">${icon('left')}</button>Crediti</h2>
        <dl>
          <dt>Mappa</dt><dd>dati © OpenStreetMap contributors (ODbL): strade, edifici, acqua e negozi veri di Mira</dd>
          <dt>Personaggi</dt><dd>Quaternius: Universal Base Characters e Universal Animation Library (CC0)</dd>
          <dt>Mobili</dt><dd>Kenney: Furniture Kit (CC0)</dd>
          <dt>Texture</dt><dd>ambientCG (CC0)</dd>
          <dt>Auto e armi</dt><dd>modelli costruiti dal codice, marche e nomi inventati</dd>
          <dt>Motore</dt><dd>three.js</dd>
        </dl>
      </section>
      <section class="mm-panel mm-news" data-pane="news" hidden><h2>Novità <span>aggiornamento</span></h2><div class="mm-news-list">${newsHtml()}</div><button class="mm-ok">Ho capito</button></section>
      <section class="mm-panel mm-confirm" data-pane="new" hidden>
        <h2>Nuova partita?</h2>
        <p>Si ricomincia da capo: soldi, armi, oggetti, vestiti e auto registrata vengono cancellati. Le impostazioni restano.</p>
        <div class="mm-btns"><button class="mm-cancel">Annulla</button><button class="mm-reset">Ricomincia</button></div>
      </section>`;
    document.body.appendChild(this.el);
    settingsRows(this.el.querySelector('.mm-rows')!);
    this.items = [...this.el.querySelectorAll<HTMLButtonElement>('.mm-item')];
    this.items.forEach((b, i) => {
      b.addEventListener('click', () => this.go(b.dataset.go!));
      b.addEventListener('pointerenter', () => this.focus(i));
    });
    this.el.querySelectorAll('.mm-back, .mm-cancel, .mm-ok').forEach((b) => b.addEventListener('click', () => this.pane(null)));
    this.el.querySelector('.mm-reset')!.addEventListener('click', () => {
      for (const k of [...SAVE_KEYS, 'gtm-ora']) localStorage.removeItem(k);
      sessionStorage.setItem('gtm-gioca', '1'); // dopo il riavvio si entra subito in gioco
      location.reload();
    });
    // il menu non lascia passare tocchi e tasti al gioco
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    addEventListener('keydown', (e) => {
      if (!this.open) return;
      e.stopImmediatePropagation();
      if (e.code === 'Escape' || e.code === 'Backspace' || (this.panel === 'news' && (e.code === 'Enter' || e.code === 'Space'))) { e.preventDefault(); if (this.panel) this.pane(null); return; }
      if (this.panel) return;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.focus((this.sel + 1) % this.items.length);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.focus((this.sel + this.items.length - 1) % this.items.length);
      else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') this.go(this.items[this.sel].dataset.go!);
    }, true);
    this.focus(0);
  }

  show() {
    this.open = true; this.el.hidden = false;
    document.body.classList.add('menu-open');
    this.pane(newsUnread() ? 'news' : null); this.focus(0);
    const s = this.info();
    const parts = [`€ ${s.money.toLocaleString('it-IT')}`, `${s.weapons} ${s.weapons === 1 ? 'arma' : 'armi'}`];
    if (s.car) parts.push(s.car);
    this.el.querySelector('.mm-save')!.textContent = parts.join(' · ');
    requestAnimationFrame(() => this.el.classList.add('in'));
  }
  hide() {
    this.open = false;
    this.el.classList.remove('in');
    document.body.classList.remove('menu-open');
    setTimeout(() => { if (!this.open) this.el.hidden = true; }, 350);
  }

  private focus(i: number) {
    this.sel = i;
    this.items.forEach((b, k) => b.classList.toggle('sel', k === i));
  }
  private go(what: string) {
    if (what === 'play') { this.pane(null); this.hide(); this.onPlay(); }
    else this.pane(what);
  }
  private pane(name: string | null) {
    if (this.panel === 'news' && name !== 'news') newsRead();
    this.panel = name;
    this.el.classList.toggle('has-panel', !!name);
    this.el.querySelectorAll<HTMLElement>('.mm-panel').forEach((p) => (p.hidden = p.dataset.pane !== name));
  }
}
