// Riquadro del navigatore sotto la minimappa: freccia e metri alla prossima svolta, via da prendere, strada che manca.
import type { MapData } from './map';
import { metres } from './map';
import type { Turn } from '../world/nav';

const svg = (d: string, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/>${extra}</svg>`;
const flip = (s: string) => s.replace('<svg ', '<svg style="transform:scaleX(-1)" ');
const right = svg('M7 21V12a4 4 0 0 1 4-4h8M14 3l5 5-5 5'), slight = svg('M9 21v-7a5 5 0 0 1 1.6-3.6L17 4M10.5 4H17v6.5'), sharp = svg('M6 21V7a3 3 0 0 1 5.2-2L18 15M18 8v7h-7');
const ICON: Record<Turn['kind'] | 'straight', string> = {
  right, left: flip(right), 'slight-right': slight, 'slight-left': flip(slight), 'sharp-right': sharp, 'sharp-left': flip(sharp), exit: slight,
  uturn: svg('M17 21V9a5 5 0 0 0-10 0v7M3 12l4 5 4-5'), round: svg('M12 22v-5M12 7V2M8.5 5L12 1.5 15.5 5', '<circle cx="12" cy="12" r="5"/>'),
  straight: svg('M12 21V3M6 9l6-6 6 6'), end: svg('M6 21V4h12l-3 4 3 4H6'),
};

export class NavCard {
  private el = document.createElement('div');
  private ico: HTMLElement; private m: HTMLElement; private t: HTMLElement; private s: HTMLElement; private key = '';
  constructor(hud: HTMLElement) {
    this.el.className = 'nav-card';
    this.el.innerHTML = '<i></i><div><b></b><span></span><small></small></div>';
    this.ico = this.el.querySelector('i')!; this.m = this.el.querySelector('b')!; this.t = this.el.querySelector('span')!; this.s = this.el.querySelector('small')!;
    hud.appendChild(this.el);
  }
  update(map: MapData, show: boolean, car: boolean) {
    const f = map.follow, next = show && f && f.path.car === car ? f.next() : null;
    this.el.classList.toggle('on', !!next); if (!next || !f) { this.key = ''; return; }
    const { t, d } = next, far = t.kind !== 'end' && d > (car ? 900 : 300), kind = far || (t.kind === 'end' && d > 120) ? 'straight' : t.kind;
    const what = kind === 'straight' ? 'Sempre dritto' : t.kind === 'end' ? 'Arrivo' : t.text + (t.name ? ` in ${t.name}` : '');
    const rest = `${metres(f.left)}${f.street ? ` · ${f.street}` : ''}`, near = kind !== 'straight' && kind !== 'end' && d < (car ? 90 : 25), key = `${kind}${what}${metres(d)}${rest}${near}`;
    if (key === this.key) return;
    if (!this.key.startsWith(kind)) this.ico.innerHTML = ICON[kind];
    this.key = key; this.m.textContent = metres(d); this.t.textContent = what; this.s.textContent = rest; this.el.classList.toggle('near', near);
  }
}
