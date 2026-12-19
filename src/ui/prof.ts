// Misura delle prestazioni, solo con ?prof nell'indirizzo: quanto costa ogni parte del gioco a ogni fotogramma.
// Mostra sullo schermo (anche su iPhone) fotogrammi al secondo, scatti, tempo del codice per parte e lavoro della scheda grafica.
// Col server di sviluppo manda anche i numeri al PC (POST /__prof, salvati in .prof/log.jsonl): così si leggono quelli del telefono vero.
import type * as THREE from 'three';

type Slot = { ms: number; max: number; n: number; cur: number };
/** un fotogramma lento: quanto è durato, quanto codice, e cosa ha speso di più */
type Spike = { t: number; frame: number; js: number; parts: Record<string, number>; nuovi?: Record<string, number> };

export class Profiler {
  /** riquadro sullo schermo: solo con ?prof */
  readonly overlay = new URLSearchParams(location.search).has('prof');
  /**
   * misura attiva: con ?prof, e sempre col server di sviluppo aperto da un altro dispositivo (il telefono in rete locale),
   * così i numeri dell'iPhone arrivano al PC senza indirizzi speciali
   */
  readonly on = this.overlay || (import.meta.env.DEV && !['localhost', '127.0.0.1'].includes(location.hostname));
  private slots = new Map<string, Slot>();
  private el = document.createElement('pre');
  private frames: number[] = [];
  private jsFrames: number[] = [];
  private spikes: Spike[] = [];
  private last = 0;
  private t0 = 0;
  private shown = 0;
  private lastJs = 0;
  /** versione del codice sul server di sviluppo */
  private rev = '';
  /** programmi, geometrie e texture della scheda grafica al giro prima: se crescono, il fotogramma lento li ha preparati */
  private gpu = [0, 0, 0];
  /** ultimo resoconto (anche per i test e per window.__gtm.prof) */
  report = '';
  /** stato del gioco da allegare ai numeri (a piedi o in auto, posizione…) */
  state: () => Record<string, unknown> = () => ({});

  constructor(private renderer: THREE.WebGLRenderer) {
    if (!this.overlay) return;
    this.el.className = 'prof';
    document.body.appendChild(this.el);
  }

  /** misura un metodo di un oggetto con l'etichetta data */
  wrap<T extends object>(obj: T, method: keyof T & string, label: string = method) {
    if (!this.on) return;
    const f = (obj as Record<string, unknown>)[method] as (...a: unknown[]) => unknown;
    const slot: Slot = { ms: 0, max: 0, n: 0, cur: 0 };
    this.slots.set(label, slot);
    (obj as Record<string, unknown>)[method] = function (this: unknown, ...a: unknown[]) {
      const s = performance.now();
      const r = f.apply(this, a);
      const d = performance.now() - s;
      slot.ms += d; slot.n++; slot.cur += d; if (d > slot.max) slot.max = d;
      return r;
    };
  }

  /** da chiamare all'inizio e alla fine del giro del gioco */
  begin() {
    if (!this.on) return;
    this.t0 = performance.now();
    // l'intervallo da un giro all'altro: se è lungo, il fotogramma precedente è stato lento
    const info = this.renderer.info;
    const gpu = [info.programs?.length ?? 0, info.memory.geometries, info.memory.textures];
    if (this.last) {
      const frame = this.t0 - this.last;
      this.frames.push(frame);
      if (frame > 40 && this.spikes.length < 30) {
        const parts: Record<string, number> = {};
        for (const [k, s] of this.slots) if (s.cur > 0.5) parts[k] = Math.round(s.cur * 10) / 10;
        const spike: Spike = { t: Math.round(this.t0), frame: Math.round(frame), js: Math.round(this.lastJs * 10) / 10, parts };
        // shader compilati, geometrie e texture caricate in quel fotogramma
        const [dp, dg, dt] = gpu.map((v, i) => v - this.gpu[i]);
        if (dp || dg || dt) spike.nuovi = { shader: dp, geometrie: dg, texture: dt };
        this.spikes.push(spike);
      }
    }
    this.gpu = gpu;
    for (const s of this.slots.values()) s.cur = 0;
    this.last = this.t0;
  }
  end() {
    if (!this.on) return;
    const now = performance.now();
    this.lastJs = now - this.t0;
    this.jsFrames.push(this.lastJs);
    if (now - this.shown > 2000) this.show(now);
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
    const parts: Record<string, [number, number]> = {};
    const rows: [string, Slot][] = [...this.slots].sort((a, b) => b[1].ms - a[1].ms);
    for (const [k, s] of rows) {
      const per = s.ms / (this.jsFrames.length || 1);
      parts[k] = [Math.round(per * 100) / 100, Math.round(s.max * 10) / 10];
      lines.push(`${k.padEnd(14)} ${per.toFixed(2).padStart(6)} ms  max ${s.max.toFixed(1)}`);
      s.ms = 0; s.max = 0; s.n = 0;
    }
    this.report = lines.join('\n');
    this.el.textContent = this.report;
    if (import.meta.env.DEV) {
      const body = JSON.stringify({
        fps: Math.round(1000 / avg), avg: +avg.toFixed(1), p95: Math.round(p95), max: Math.round(max), hitches, js: +js.toFixed(1),
        calls: info.render.calls, tris: info.render.triangles, px: this.renderer.getPixelRatio(), w: innerWidth, h: innerHeight,
        state: this.state(), parts, spikes: this.spikes, ua: navigator.userAgent,
      });
      fetch(import.meta.env.BASE_URL + '__prof', { method: 'POST', body, keepalive: true }).then((r) => r.text()).then((rev) => {
        // il codice sul PC è cambiato: Safari può tenere viva una pagina vecchia senza più collegamento, quindi si ricarica qui
        if (this.rev && rev !== this.rev) location.reload();
        this.rev = rev;
      }).catch(() => {});
    }
    this.frames.length = 0; this.jsFrames.length = 0; this.spikes.length = 0;
    this.shown = now;
  }
}
