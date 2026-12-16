// Contatore FPS e menu Grafica (ombre, risoluzione, distanza visuale).
import { settings, saveSettings, type Shadows } from '../settings';

export class FpsCounter {
  private el = document.createElement('div');
  private frames = 0;
  private last = performance.now();
  value = 0;
  constructor(hud: HTMLElement) {
    this.el.className = 'fps';
    hud.appendChild(this.el);
  }
  tick() {
    this.frames++;
    const now = performance.now();
    if (now - this.last >= 500) {
      this.value = Math.round((this.frames * 1000) / (now - this.last));
      this.el.textContent = `${this.value} FPS`;
      this.el.style.color = this.value >= 55 ? '#9fe29f' : this.value >= 30 ? '#f2d16b' : '#ff8a7a';
      this.frames = 0; this.last = now;
    }
  }
}

export function graphicsMenu(hud: HTMLElement) {
  const btn = document.createElement('button');
  btn.className = 'gear'; btn.setAttribute('aria-label', 'Grafica'); btn.textContent = '⚙';
  const panel = document.createElement('div');
  panel.className = 'menu'; panel.hidden = true;
  hud.append(btn, panel);

  const row = <T extends string | number>(label: string, options: [T, string][], get: () => T, set: (v: T) => void) => {
    const r = document.createElement('div'); r.className = 'mrow';
    const l = document.createElement('span'); l.textContent = label;
    const g = document.createElement('div'); g.className = 'seg';
    const render = () => g.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', options[i][0] === get()));
    for (const [v, text] of options) {
      const b = document.createElement('button'); b.textContent = text;
      b.addEventListener('click', () => { set(v); render(); });
      g.appendChild(b);
    }
    render();
    r.append(l, g);
    panel.appendChild(r);
  };
  const title = document.createElement('h3'); title.textContent = 'Grafica';
  panel.appendChild(title);
  row<Shadows>('Ombre', [['off', 'No'], ['low', 'Basse'], ['high', 'Alte']], () => settings.shadows, (v) => saveSettings({ shadows: v }));
  row<number>('Risoluzione', [[0.5, '50%'], [0.75, '75%'], [1, '100%']], () => settings.resolution, (v) => saveSettings({ resolution: v }));
  row<number>('Distanza visuale', [[100, '100 m'], [200, '200 m'], [300, '300 m']], () => settings.viewDistance, (v) => saveSettings({ viewDistance: v }));
  const close = document.createElement('button'); close.className = 'mclose'; close.textContent = 'Chiudi';
  close.addEventListener('click', () => (panel.hidden = true));
  panel.appendChild(close);
  btn.addEventListener('click', () => (panel.hidden = !panel.hidden));
  // i tocchi sul menu non devono muovere la visuale
  for (const el of [btn, panel]) el.addEventListener('pointerdown', (e) => e.stopPropagation());
}
