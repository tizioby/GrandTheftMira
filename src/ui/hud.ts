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

/** righe delle impostazioni grafiche (ombre, risoluzione, distanza visuale) dentro un contenitore */
export function settingsRows(panel: HTMLElement) {
  const row = <T extends string | number>(label: string, hint: string, options: [T, string][], get: () => T, set: (v: T) => void) => {
    const r = document.createElement('div'); r.className = 'mrow';
    r.innerHTML = `<div class="mlabel"><b>${label}</b><small>${hint}</small></div>`;
    const g = document.createElement('div'); g.className = 'seg';
    const render = () => g.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', options[i][0] === get()));
    for (const [v, text] of options) {
      const b = document.createElement('button'); b.textContent = text;
      b.addEventListener('click', () => { set(v); render(); });
      g.appendChild(b);
    }
    render();
    r.appendChild(g);
    panel.appendChild(r);
  };
  row<Shadows>('Ombre', 'Più alte = più belle ma più pesanti', [['off', 'No'], ['low', 'Basse'], ['high', 'Alte']], () => settings.shadows, (v) => saveSettings({ shadows: v }));
  row<number>('Risoluzione', 'Nitidezza dell\'immagine', [[0.5, '50%'], [0.75, '75%'], [1, '100%']], () => settings.resolution, (v) => saveSettings({ resolution: v }));
  row<number>('Distanza visuale', 'Quanto lontano si vede la città', [[100, '100 m'], [200, '200 m'], [300, '300 m']], () => settings.viewDistance, (v) => saveSettings({ viewDistance: v }));
}
