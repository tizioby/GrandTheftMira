// L'occhio: compare quando Santiago è accovacciato o quando qualcuno lo sta notando, e si riempie finché non lo riconoscono.
export class Eye {
  private el = document.createElement('div');
  private lid: SVGElement;
  private fill: SVGElement;
  private shown = 0;
  private last = '';
  constructor(hud: HTMLElement) {
    this.el.className = 'eye';
    this.el.innerHTML = `<svg viewBox="0 0 48 30"><defs><clipPath id="eye-in"><path d="M3 15C10 5 17 2 24 2s14 3 21 13c-7 10-14 13-21 13S10 25 3 15z"/></clipPath></defs>
      <g class="ey-lid"><g clip-path="url(#eye-in)"><rect width="48" height="30" class="ey-bg"/><rect width="48" height="30" y="30" class="ey-fill"/><circle cx="24" cy="15" r="7" class="ey-iris"/></g>
      <path d="M3 15C10 5 17 2 24 2s14 3 21 13c-7 10-14 13-21 13S10 25 3 15z" class="ey-line"/></g></svg>`;
    this.lid = this.el.querySelector('.ey-lid')!; this.fill = this.el.querySelector('.ey-fill')!;
    hud.appendChild(this.el);
  }
  /** level 0..1: quanto l'hanno notato; spotted: l'hanno riconosciuto e lo vedono */
  update(dt: number, sneaking: boolean, level: number, spotted: boolean) {
    const want = spotted ? 1 : level;
    this.shown += (want - this.shown) * Math.min(1, dt * 12);
    const on = sneaking || level > 0.04, open = 0.16 + 0.84 * Math.min(1, this.shown * 2.5);
    const state = `${on}|${spotted}|${open.toFixed(2)}|${this.shown.toFixed(2)}`;
    if (state === this.last) return;
    this.last = state;
    this.el.classList.toggle('on', on); this.el.classList.toggle('hot', spotted);
    this.lid.setAttribute('transform', `translate(0 ${(15 * (1 - open)).toFixed(2)}) scale(1 ${open.toFixed(3)})`);
    this.fill.setAttribute('y', (30 * (1 - this.shown)).toFixed(1));
  }
}
