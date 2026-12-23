// Tachimetro: km/h con un arco che si riempie fino alla velocità massima dell'auto. Solo mentre Santiago guida.
import { carSpecs, type Car } from '../vehicle/car';

const ARC = 207; // lunghezza dell'arco (240° di un cerchio di raggio 49,4)

export class Speedo {
  private el = document.createElement('div');
  private num: HTMLElement;
  private arc: SVGElement;
  private car: Car | null = null;
  private top = 140;
  private last = -1;
  constructor(hud: HTMLElement) {
    this.el.className = 'speedo';
    const p = 'M17.2 84.7A49.4 49.4 0 1 1 102.8 84.7';
    this.el.innerHTML = `<svg viewBox="0 0 120 100"><path class="sp-bg" d="${p}"/><path class="sp-arc" d="${p}" stroke-dasharray="${ARC} 400" stroke-dashoffset="${ARC}"/></svg><b>0</b><small>km/h</small>`;
    this.num = this.el.querySelector('b')!; this.arc = this.el.querySelector('.sp-arc')!;
    hud.appendChild(this.el);
  }
  update(car: Car | null) {
    if (car !== this.car) {
      this.car = car; this.last = -1;
      this.el.classList.toggle('on', !!car);
      if (car) this.top = carSpecs(car.model).top;
    }
    if (!car) return;
    const v = Math.round(Math.abs(car.speed) * 3.6);
    if (v === this.last) return;
    this.last = v;
    this.num.textContent = String(v);
    const k = Math.min(1, v / this.top);
    this.arc.setAttribute('stroke-dashoffset', (ARC * (1 - k)).toFixed(1));
    this.el.classList.toggle('fast', k > 0.85);
  }
}
