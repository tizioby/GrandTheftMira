// Stelle della polizia in alto a destra, chiamata del testimone, ricerca e arresto.
import { icon } from './icons';
import type { Police } from '../npc/police';

export class WantedHud {
  private el = document.createElement('div');
  private stars: HTMLElement[] = [];
  private note: HTMLElement;
  private bar: HTMLElement;
  private last = '';
  constructor(hud: HTMLElement) {
    this.el.className = 'wanted';
    this.el.innerHTML = `<div class="wt-stars">${`<i>${icon('star')}</i>`.repeat(5)}</div><div class="wt-note"><span></span><u><b></b></u></div>`;
    this.stars = [...this.el.querySelectorAll<HTMLElement>('.wt-stars i')];
    this.note = this.el.querySelector('.wt-note span')!; this.bar = this.el.querySelector('.wt-note b')!;
    hud.appendChild(this.el);
  }
  update(p: Police) {
    const calling = p.call, arrest = p.arresting > 0.05;
    const text = arrest ? 'Arresto: scappa' : calling ? (!calling.who ? 'Segnalano il crimine' : calling.shop ? 'Un ostaggio chiama la polizia' : 'Un testimone chiama la polizia') : p.stars && !p.seen ? 'Ti cercano: nasconditi' : '';
    const k = arrest ? p.arresting : calling ? 1 - Math.max(0, calling.t) / calling.max : p.hidden;
    const state = `${p.stars}|${p.seen}|${text}`;
    if (state !== this.last) {
      this.last = state;
      this.el.classList.toggle('on', p.stars > 0 || !!calling);
      this.el.classList.toggle('lost', p.stars > 0 && !p.seen);
      this.el.classList.toggle('arrest', arrest);
      this.stars.forEach((s, i) => s.classList.toggle('on', i < p.stars));
      this.note.textContent = text;
      (this.note.parentElement as HTMLElement).classList.toggle('on', !!text);
    }
    if (text) this.bar.style.width = `${Math.round(Math.min(1, k) * 100)}%`;
  }
}
