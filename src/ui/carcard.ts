// Scheda dell'auto: compare per qualche secondo quando si sale, con le statistiche del modello.
import { carSpecs } from '../vehicle/car';
import { MODELS, type CarModel } from '../vehicle/models';

// estremi tra tutti i modelli, per riempire le barre
const ALL = MODELS.map(carSpecs);
const span = (f: (s: ReturnType<typeof carSpecs>) => number) => { const v = ALL.map(f); return [Math.min(...v), Math.max(...v)]; };
const R = { top: span((s) => s.top), t100: span((s) => s.t100 ?? 30), stop: span((s) => s.stop), handling: span((s) => s.handling), mass: span((s) => s.mass) };
const bar = (v: number, [lo, hi]: number[], invert = false) => {
  const k = Math.min(1, Math.max(0, (v - lo) / (hi - lo || 1))); // i trattori sono fuori scala
  return 0.12 + 0.88 * (invert ? 1 - k : k);
};

/** barre con le statistiche del modello (scheda in auto e concessionaria) */
export function carBars(m: CarModel) {
  const s = carSpecs(m);
  const rows: [string, number, string][] = [
    ['Velocità', bar(s.top, R.top), `${s.top} km/h`],
    ['0-100', bar(s.t100 ?? 30, R.t100, true), s.t100 ? `${s.t100.toFixed(1).replace('.', ',')} s` : '—'],
    ['Tenuta', bar(s.handling, R.handling), ''],
    ['Frenata', bar(s.stop, R.stop, true), `${s.stop} m`],
    ['Peso', bar(s.mass, R.mass), `${s.mass.toLocaleString('it-IT')} kg`],
  ];
  return rows.map(([n, v, t]) => `<div class="bar"><span>${n}</span><i><u style="width:${Math.round(v * 100)}%"></u></i><em>${t}</em></div>`).join('');
}

export class CarCard {
  private el: HTMLElement;
  private timer = 0;
  constructor(hud: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'car-card';
    hud.appendChild(this.el);
  }
  show(m: CarModel) {
    this.el.innerHTML = `<b>${m.name}</b>` + carBars(m);
    this.el.classList.add('on');
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.el.classList.remove('on'), 4500);
  }
  hide() { clearTimeout(this.timer); this.el.classList.remove('on'); }
}
