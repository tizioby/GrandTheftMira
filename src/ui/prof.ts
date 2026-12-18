// Misura delle prestazioni, solo con ?prof nell'indirizzo: quanto costa ogni parte del gioco a ogni fotogramma.
// Mostra sullo schermo (anche su iPhone) fotogrammi al secondo, scatti, tempo del codice per parte e lavoro della scheda grafica.
import type * as THREE from 'three';

type Slot = { ms: number; max: number; n: number };

export class Profiler {
  readonly on = new URLSearchParams(location.search).has('prof');
  private slots = new Map<string, Slot>();
  private el = document.createElement('pre');
  private frames: number[] = [];
  private jsFrames: number[] = [];
  private last = 0;
  private t0 = 0;
  private shown = 0;
  /** ultimo resoconto (anche per i test e per window.__gtm.prof) */
  report = '';

  constructor(private renderer: THREE.WebGLRenderer) {
    if (!this.on) return;
    this.el.className = 'prof';
    document.body.appendChild(this.el);
  }

  /** misura un metodo di un oggetto con l'etichetta data */
  wrap<T extends object>(obj: T, method: keyof T & string, label: string = method) {
    if (!this.on) return;
    const f = (obj as Record<string, unknown>)[method] as (...a: unknown[]) => unknown;
    const slot: Slot = { ms: 0, max: 0, n: 0 };
    this.slots.set(label, slot);
    (obj as Record<string, unknown>)[method] = function (this: unknown, ...a: unknown[]) {
      const s = performance.now();
      const r = f.apply(this, a);
      const d = performance.now() - s;
      slot.ms += d; slot.n++; if (d > slot.max) slot.max = d;
      return r;
    };
  }

  /** da chiamare all'inizio e alla fine del giro del gioco */
  begin() { if (this.on) this.t0 = performance.now(); }
  end() {
    if (!this.on) return;
    const now = performance.now();
    this.jsFrames.push(now - this.t0);
    if (this.last) this.frames.push(now - this.last);
    this.last = now;
    if (now - this.shown > 1000) this.show(now);
  }

  private show(now: number) {
    const n = this.frames.length || 1;
    const avg = this.frames.reduce((a, b) => a + b, 0) / n;
    const sorted = [...this.frames].sort((a, b) => a - b);
    const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
    const max = sorted[sorted.length - 1] ?? 0;
    const hitches = this.frames.filter((f) => f > 50).length;
    const js = this.jsFrames.reduce((a, b) => a + b, 0) / (this.jsFrames.length || 1);
    const info = this.renderer.info;
    const lines = [
      `fps ${(1000 / avg).toFixed(0)}  frame ${avg.toFixed(1)} ms  p95 ${p95.toFixed(0)}  max ${max.toFixed(0)}  scatti>50ms ${hitches}`,
      `codice ${js.toFixed(1)} ms/frame  (resto = scheda grafica e browser)`,
      `draw ${info.render.calls}  tri ${(info.render.triangles / 1000).toFixed(0)}k  geo ${info.memory.geometries}  tex ${info.memory.textures}  px ${this.renderer.getPixelRatio().toFixed(2)}`,
    ];
    const rows: [string, Slot][] = [...this.slots].sort((a, b) => b[1].ms - a[1].ms);
    for (const [k, s] of rows) {
      const per = s.ms / (this.jsFrames.length || 1);
      lines.push(`${k.padEnd(14)} ${per.toFixed(2).padStart(6)} ms  max ${s.max.toFixed(1)}`);
      s.ms = 0; s.max = 0; s.n = 0;
    }
    this.report = lines.join('\n');
    this.el.textContent = this.report;
    this.frames.length = 0; this.jsFrames.length = 0;
    this.shown = now;
  }
}
