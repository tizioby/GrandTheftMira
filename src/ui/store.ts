// Menu dei negozi (armeria, vestiti, parrucchiere): pannello a sinistra come in officina, con pagine una dentro l'altra.
// Ogni riga ha un prezzo; scorrendo si vede l'anteprima (vestiti, capelli), con "Scegli" si compra.
import { icon } from './icons';

export interface StoreRow {
  label: string; sub?: string; price?: number;
  /** già comprato / addosso */
  owned?: boolean;
  /** quadratino di colore */
  swatch?: string;
  /** immagine a sinistra (sagoma dell'arma) */
  pic?: string;
  act: () => void;
  hover?: () => void;
}
interface Page { title: string; rows: () => StoreRow[]; leave?: () => void }

export class StoreMenu {
  open = false;
  /** vestiti e parrucchiere: la telecamera guarda Santiago da davanti */
  dressing = false;
  onClose?: () => void;
  private stack: Page[] = [];
  private sel = 0;
  private rows: StoreRow[] = [];
  private el: HTMLElement;
  private list: HTMLElement;
  private head: HTMLElement;
  private info: HTMLElement;
  private name = '';

  constructor(hud: HTMLElement, private wallet: { money: number; addMoney(n: number): void }) {
    this.el = document.createElement('div');
    this.el.className = 'garage store';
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
  }

  /** apre il negozio con la sua prima pagina */
  show(name: string, title: string, rows: () => StoreRow[], dressing: boolean, leave?: () => void) {
    this.name = name; this.dressing = dressing; this.open = true;
    this.stack = []; this.info.textContent = '';
    this.el.classList.add('open');
    document.body.classList.add('garage-open');
    if (document.pointerLockElement) document.exitPointerLock();
    this.push(title, rows, leave);
  }
  /** pagina dentro la pagina (Indietro torna su) */
  push(title: string, rows: () => StoreRow[], leave?: () => void) {
    this.stack.push({ title, rows, leave });
    this.sel = 0;
    this.draw();
    this.sel = Math.max(0, this.rows.findIndex((r) => r.owned));
    this.rows[this.sel]?.hover?.();
    this.draw();
  }
  back() {
    const p = this.stack.pop();
    p?.leave?.();
    if (!this.stack.length) { this.hide(); return; }
    this.sel = 0; this.draw();
  }
  hide() {
    if (!this.open) return;
    while (this.stack.length) this.stack.pop()!.leave?.();
    this.open = false; this.dressing = false;
    this.el.classList.remove('open');
    document.body.classList.remove('garage-open');
    this.onClose?.();
  }
  /** paga se ci sono i soldi */
  pay(price: number) {
    if (this.wallet.money < price) { this.flash('Non hai abbastanza soldi', true); return false; }
    this.wallet.addMoney(-price);
    return true;
  }
  flash(t: string, bad = false) {
    this.info.textContent = t;
    this.info.classList.toggle('bad', bad);
    this.info.classList.remove('show'); void this.info.offsetWidth; this.info.classList.add('show');
    this.draw();
  }
  private move(d: number) {
    if (!this.rows.length) return;
    this.sel = (this.sel + d + this.rows.length) % this.rows.length;
    this.rows[this.sel].hover?.();
    this.draw();
  }
  draw() {
    const page = this.stack[this.stack.length - 1];
    if (!page) return;
    this.rows = page.rows();
    this.sel = Math.min(this.sel, Math.max(0, this.rows.length - 1));
    this.head.innerHTML = `<b>${page.title}</b><span>${this.name}</span><em>€ ${this.wallet.money.toLocaleString('it-IT')}</em>`;
    this.list.innerHTML = this.rows.map((r, i) => `<div class="gm-row${i === this.sel ? ' on' : ''}${r.owned ? ' own' : ''}" data-i="${i}">
      ${r.pic ? `<i class="gm-pic">${r.pic}</i>` : ''}${r.swatch ? `<i class="gm-sw" style="background:${r.swatch}"></i>` : ''}
      <span>${r.label}${r.sub ? `<small>${r.sub}</small>` : ''}</span>
      <b>${r.owned ? 'tuo' : r.price === undefined ? '' : r.price === 0 ? 'gratis' : `€ ${r.price.toLocaleString('it-IT')}`}</b></div>`).join('');
    this.list.querySelectorAll<HTMLElement>('.gm-row').forEach((row) => row.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const i = Number(row.dataset.i);
      if (i === this.sel) this.rows[i].act();
      else { this.sel = i; this.rows[i].hover?.(); this.draw(); }
    }));
    this.list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
}
