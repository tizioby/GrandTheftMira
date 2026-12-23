// Minigiochi a schermo, da pochi secondi: fili della centralina, taratura del trapano, trucioli da togliere, fili dell'accensione di un'auto, gratta e vinci.
// Il gioco dietro non si ferma (le guardie guardano lo stesso). Disegno su un canvas solo, che gira solo mentre è aperto.
import { icon } from './icons';

export type Kind = 'fili' | 'taratura' | 'trucioli' | 'accensione' | 'gratta';
interface Game { draw(g: CanvasRenderingContext2D, dt: number): void; down?(x: number, y: number): void; move?(x: number, y: number): void; up?(x: number, y: number): void; key?(): void }
export interface Play { done: () => void; /** errore (scintilla, colpo a vuoto) */ miss?: () => void; closed?: () => void; /** quanto è vicino chi sta arrivando (0..1), nella barra in basso */ danger?: () => number }

const W = 480, H = 270, PINK = '#ff2d95', LINE = 'rgba(255,255,255,.14)';
const TITLE: Record<Kind, [string, string]> = {
  fili: ['Centralina', 'Collega i fili dello stesso colore'], taratura: ['Trapano', 'Tocca quando la tacca è sul contatto'],
  trucioli: ['Trapano inceppato', 'Trascina via i trucioli dalla punta'], accensione: ['Accensione', 'Unisci i due fili rosa'], gratta: ['Gratta e vinci', 'Tre importi uguali e vinci'],
};
const WIRES: [string, string][] = [[PINK, '▲'], ['#35d0e0', '●'], ['#ffc02d', '■'], ['#54d66a', '✚']];
/** premi del gratta e vinci (costa SCRATCH): importo e probabilità; in media torna meno di quanto si spende */
export const SCRATCH = 5;
const PRIZES: [number, number][] = [[1000, 0.0008], [100, 0.012], [25, 0.035], [10, 0.07], [5, 0.12]];
export const drawPrize = (r = Math.random()) => { for (const [n, p] of PRIZES) { if (r < p) return n; r -= p; } return 0; };

/** fili già collegati, uno per colore: restano se si chiude e si riapre */
export const newWires = () => ({ ok: [false, false, false, false], order: [0, 1, 2, 3].sort(() => Math.random() - 0.5) });
export type Wires = ReturnType<typeof newWires>;

export class MiniGames {
  kind: Kind | null = null;
  private el = document.createElement('div');
  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private game: Game | null = null;
  private opts: Play | null = null;
  private last = 0;
  private over = false;

  constructor(touch: boolean) {
    this.el.className = 'mg';
    this.el.innerHTML = `<div class="mg-box"><div class="mg-head"><b></b><span></span><button aria-label="Chiudi">${touch ? '' : '<small>E</small>'}${icon('close')}</button></div><canvas></canvas></div>`;
    this.canvas = this.el.querySelector('canvas')!; this.g = this.canvas.getContext('2d')!;
    document.body.appendChild(this.el);
    const at = (e: PointerEvent): [number, number] => { const r = this.canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
    const eat = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    // niente passa al gioco sotto
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'click', 'mousedown', 'touchstart']) this.el.addEventListener(t, (e) => { if (t !== 'click') eat(e); else e.stopPropagation(); }, { passive: false });
    this.canvas.addEventListener('pointerdown', (e) => { try { this.canvas.setPointerCapture(e.pointerId); } catch { /* finto */ } if (!this.over) this.game?.down?.(...at(e)); });
    this.canvas.addEventListener('pointermove', (e) => { if (!this.over) this.game?.move?.(...at(e)); });
    for (const t of ['pointerup', 'pointercancel'] as const) this.canvas.addEventListener(t, (e) => { if (!this.over) this.game?.up?.(...at(e)); });
    this.el.querySelector('button')!.addEventListener('pointerdown', () => this.close());
    addEventListener('keydown', (e) => {
      if (!this.kind) return;
      if (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'Backspace') { if (!e.repeat) this.close(); }
      else if (e.code === 'Space' || e.code === 'Enter') { if (!e.repeat && !this.over) this.game?.key?.(); }
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
  }
  get open() { return this.kind !== null; }

  play(kind: Kind, opts: Play, state?: Wires | number) {
    this.kind = kind; this.opts = opts; this.over = false;
    const [t, s] = TITLE[kind];
    this.el.querySelector('b')!.textContent = t; this.el.querySelector('span')!.textContent = s;
    this.game = kind === 'fili' ? this.wires(state as Wires) : kind === 'taratura' ? this.dials() : kind === 'trucioli' ? this.chips() : kind === 'accensione' ? this.ignition() : this.scratch(state as number);
    const k = Math.min(2, devicePixelRatio || 1); this.canvas.width = W * k; this.canvas.height = H * k;
    this.el.classList.add('on'); document.body.classList.add('mg-open');
    if (document.pointerLockElement) document.exitPointerLock();
    this.last = performance.now();
    const loop = (now: number) => {
      if (this.opts !== opts) return;
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      this.g.setTransform(k, 0, 0, k, 0, 0); this.g.clearRect(0, 0, W, H);
      this.game!.draw(this.g, dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  close() {
    if (!this.kind) return;
    const o = this.opts; this.kind = this.game = this.opts = null;
    this.el.classList.remove('on'); document.body.classList.remove('mg-open');
    o?.closed?.();
  }
  /** riuscito: un attimo per vederlo, poi si chiude */
  private win() {
    if (this.over) return;
    this.over = true; const o = this.opts;
    setTimeout(() => { if (this.opts !== o) return; this.close(); o!.done(); }, 380);
  }

  // ---------- fili della centralina ----------
  private wires(s: Wires): Game {
    const y = (i: number) => 45 + i * 60, L = 62, R = W - 62;
    let from = -1, px = 0, py = 0, spark = 0, sx = 0, sy = 0;
    const cable = (g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, c: string) => {
      for (const [w, col] of [[13, 'rgba(0,0,0,.55)'], [9, c], [2, 'rgba(255,255,255,.4)']] as const) {
        g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0 - (w === 2 ? 2 : 0));
        const m = Math.max(40, Math.abs(x1 - x0) / 2); g.bezierCurveTo(x0 + m, y0, x1 - m, y1, x1, y1 - (w === 2 ? 2 : 0)); g.stroke();
      }
    };
    const plug = (g: CanvasRenderingContext2D, x: number, yy: number, i: number, side: number) => {
      const [c, m] = WIRES[i];
      g.fillStyle = '#191a20'; g.fillRect(side < 0 ? 0 : W - 44, yy - 20, 44, 40); g.fillStyle = c; g.fillRect(side < 0 ? 40 : x, yy - 9, Math.abs(x - (side < 0 ? 40 : W - 40)), 18);
      g.font = '700 20px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m, side < 0 ? 20 : W - 20, yy + 1);
      g.fillStyle = '#d9a45c'; g.beginPath(); g.arc(x, yy, 7, 0, 7); g.fill();
    };
    return {
      draw: (g, dt) => {
        g.strokeStyle = LINE; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(L, y(i)); g.lineTo(R, y(i)); g.stroke(); }
        for (let i = 0; i < 4; i++) { plug(g, L, y(i), i, -1); plug(g, R, y(i), s.order[i], 1); }
        for (let i = 0; i < 4; i++) if (s.ok[i]) cable(g, L, y(i), R, y(s.order.indexOf(i)), WIRES[i][0]);
        if (from >= 0) cable(g, L, y(from), px, py, WIRES[from][0]);
        for (let i = 0; i < 4; i++) { g.fillStyle = s.ok[i] ? '#54e07a' : '#5a1d28'; g.beginPath(); g.arc(W / 2 - 36 + i * 24, 12, 5, 0, 7); g.fill(); }
        if ((spark -= dt) > 0) { g.strokeStyle = '#fff2b0'; g.lineWidth = 2.5; for (let k = 0; k < 9; k++) { const a = Math.random() * 6.3, r = 10 + Math.random() * 26; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); g.stroke(); } }
      },
      down: (x, yy) => { from = -1; px = x; py = yy; for (let i = 0; i < 4; i++) if (!s.ok[i] && x < L + 60 && Math.abs(yy - y(i)) < 30) from = i; },
      move: (x, yy) => { px = x; py = yy; },
      up: (x, yy) => {
        if (from < 0) return;
        const i = from; from = -1;
        if (x < R - 60) return;
        const j = Math.round((yy - 45) / 60); if (j < 0 || j > 3) return;
        if (s.order[j] === i) { s.ok[i] = true; if (s.ok.every(Boolean)) this.win(); } else { spark = 0.3; sx = R; sy = y(j); this.opts?.miss?.(); }
      },
    };
  }

  // ---------- taratura: tre dischi da fermare col contatto a destra ----------
  private dials(): Game {
    const ang = [0, 1, 2].map(() => 1 + Math.random() * 4), v = [2.4, -3, 3.7], X = [92, W / 2, W - 92], R = 56, Y = 138;
    let k = 0, bad = 0, ok = 0;
    const press = () => {
      if (k > 2) return;
      const d = Math.atan2(Math.sin(ang[k]), Math.cos(ang[k]));
      if (Math.abs(d) < 0.36) { ang[k] = 0; ok = 0.25; if (++k > 2) this.win(); } else { bad = 0.35; if (k > 0) k--; this.opts?.miss?.(); }
    };
    return {
      down: press, key: press,
      draw: (g, dt) => {
        bad -= dt; ok -= dt;
        for (let i = 0; i < 3; i++) {
          const on = i === k, set = i < k; if (on) ang[i] += v[i] * dt;
          const c = set ? '#54e07a' : on ? (bad > 0 ? '#ff3b4e' : PINK) : '#5c5f6b';
          g.fillStyle = '#191a20'; g.beginPath(); g.arc(X[i], Y, R + 12, 0, 7); g.fill();
          g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.arc(X[i], Y, R, 0, 7); g.stroke();
          g.strokeStyle = LINE; g.lineWidth = 2; for (let a = 0; a < 12; a++) { g.beginPath(); g.moveTo(X[i] + Math.cos(a * 0.5236) * (R - 16), Y + Math.sin(a * 0.5236) * (R - 16)); g.lineTo(X[i] + Math.cos(a * 0.5236) * (R - 8), Y + Math.sin(a * 0.5236) * (R - 8)); g.stroke(); }
          // contatto fermo, a destra: la zona buona
          g.strokeStyle = set ? '#54e07a' : '#ffc02d'; g.lineWidth = 10; g.beginPath(); g.arc(X[i], Y, R + 7, -0.36, 0.36); g.stroke();
          g.save(); g.translate(X[i], Y); g.rotate(ang[i]); g.fillStyle = c; g.beginPath(); g.moveTo(R - 4, 0); g.lineTo(8, -11); g.lineTo(8, 11); g.fill(); g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); g.restore();
        }
      },
    };
  }

  // ---------- trucioli incastrati nella punta ----------
  private chips(): Game {
    const cx = W / 2, cy = H / 2, chips = Array.from({ length: 7 }, (_, i) => ({ x: cx - 70 + i * 23 + (Math.random() - 0.5) * 10, y: cy + (i % 2 ? 1 : -1) * (6 + Math.random() * 22), a: Math.random() * 6, r: 13 + Math.random() * 5, out: false }));
    let held: (typeof chips)[number] | null = null, dx = 0, dy = 0, turn = 0;
    const free = (c: { x: number; y: number }) => Math.abs(c.y - cy) > 78 || Math.abs(c.x - cx) > 165;
    return {
      down: (x, y) => { let d = 34; for (const c of chips) { const q = Math.hypot(c.x - x, c.y - y); if (!c.out && q < d) { d = q; held = c; dx = c.x - x; dy = c.y - y; } } },
      move: (x, y) => { if (held) { held.x = x + dx; held.y = y + dy; } },
      up: () => { if (!held) return; if (free(held)) held.out = true; held = null; if (chips.every((c) => c.out)) this.win(); },
      draw: (g, dt) => {
        const left = chips.filter((c) => !c.out).length; turn += dt * (left ? 0.6 + Math.sin(performance.now() / 40) : 14);
        g.setLineDash([6, 6]); g.strokeStyle = 'rgba(255,192,45,.5)'; g.lineWidth = 2; g.strokeRect(cx - 165, cy - 78, 330, 156); g.setLineDash([]);
        // corpo del trapano a sinistra, punta elicoidale verso destra
        g.fillStyle = '#c8791e'; g.fillRect(0, cy - 40, 96, 80); g.fillStyle = '#2a2c33'; g.fillRect(96, cy - 24, 34, 48);
        g.fillStyle = '#aeb4bd'; g.beginPath(); g.moveTo(130, cy - 15); g.lineTo(368, cy - 15); g.lineTo(398, cy); g.lineTo(368, cy + 15); g.lineTo(130, cy + 15); g.fill();
        g.save(); g.clip(); g.strokeStyle = '#6d747f'; g.lineWidth = 8; for (let x = 110 + ((turn * 12) % 34); x < 410; x += 34) { g.beginPath(); g.moveTo(x, cy + 18); g.lineTo(x + 24, cy - 18); g.stroke(); } g.restore();
        for (const c of chips) {
          if (c.out) { c.y += dt * 420; if (c.y > H + 30) continue; }
          g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.strokeStyle = '#20232a'; g.lineWidth = 8; const curl = () => { g.beginPath(); for (let t = 0; t < 7.5; t += 0.4) g.lineTo(Math.cos(t) * c.r * (0.35 + t * 0.09), Math.sin(t) * c.r * (0.35 + t * 0.09)); g.stroke(); };
          curl(); g.strokeStyle = held === c ? '#ffe08a' : '#e3b04e'; g.lineWidth = 4.5; curl(); g.restore();
        }
      },
    };
  }

  // ---------- accensione: i due fili della batteria insieme, poi quello del motorino sul nodo, lasciato al momento giusto ----------
  private ignition(): Game {
    const X = [70, 155, 240, 325, 410], TOP = 74, J = { x: W / 2, y: 178 }, GO = [0.62, 0.86];
    // 0 = batteria (due), 2 = motorino d'avviamento, gli altri non c'entrano; i due rosa mai vicini
    const [a, b] = [[0, 2], [0, 3], [0, 4], [1, 3], [1, 4], [2, 4]][Math.floor(Math.random() * 6)], rest = [2, 1, 3].sort(() => Math.random() - 0.5);
    const ws = X.map((x, i) => { const c = i === a || i === b ? 0 : rest.pop()!, y = 150 + Math.random() * 34; return { x0: x, c, hx: x, hy: y, x, y }; });
    let held: (typeof ws)[number] | null = null, joined = false, rev = 0, spark = 0, sx = 0, sy = 0, shake = 0;
    const hint = (t: string) => { this.el.querySelector('span')!.textContent = t; };
    const bad = (x: number, y: number) => { spark = 0.35; sx = x; sy = y; this.opts?.miss?.(); };
    const onJoint = () => joined && held?.c === 2 && Math.hypot(held.x - J.x, held.y - J.y) < 34;
    return {
      down: (x, y) => { let d = 42; held = null; for (const w of ws) { const q = Math.hypot(w.x - x, w.y - y); if (!(joined && !w.c) && q < d) { d = q; held = w; } } if (held) { held.x = x; held.y = y; } },
      move: (x, y) => { if (held) { held.x = x; held.y = Math.max(TOP + 20, y); } },
      up: () => {
        const h = held; held = null; if (!h) return;
        if (joined && h.c === 2 && Math.hypot(h.x - J.x, h.y - J.y) < 34) { if (rev >= GO[0] && rev <= GO[1]) { h.x = J.x; h.y = J.y; h.hx = J.x; h.hy = J.y; this.win(); } rev = 0; return; }
        rev = 0;
        if (joined) { if (Math.hypot(h.x - J.x, h.y - J.y) < 30) bad(h.x, h.y); return; }
        const o = ws.filter((w) => w !== h).sort((p, q) => Math.hypot(p.x - h.x, p.y - h.y) - Math.hypot(q.x - h.x, q.y - h.y))[0];
        if (Math.hypot(o.x - h.x, o.y - h.y) > 32) return;
        if (h.c || o.c) { bad(h.x, h.y); return; }
        joined = true; for (const w of [h, o]) { w.hx = J.x + (w.x0 < J.x ? -5 : 5); w.hy = J.y; } hint('Tieni il giallo sul nodo e lascia nel verde');
      },
      draw: (g, dt) => {
        const on = !this.over && onJoint(); spark -= dt;
        if (on) { rev += dt * (0.42 + rev * 0.35); shake += dt * 60; if (rev >= 1) { const h = held!; held = null; rev = 0; bad(J.x, J.y); h.x = h.hx; h.y = h.hy; } } else if (!this.over) rev = Math.max(0, rev - dt * 2);
        for (const w of ws) if (w !== held) { w.x += (w.hx - w.x) * Math.min(1, dt * 14); w.y += (w.hy - w.y) * Math.min(1, dt * 14); }
        // piantone aperto, col contagiri sopra: il dito non lo copre mai
        g.fillStyle = '#22242b'; g.fillRect(0, 0, W, TOP - 12); g.fillStyle = '#17181d'; g.fillRect(40, TOP - 22, W - 80, 16);
        g.fillStyle = '#0d0e11'; g.fillRect(40, 14, W - 80, 24); g.fillStyle = joined ? 'rgba(84,224,122,.55)' : 'rgba(255,255,255,.08)'; g.fillRect(40 + (W - 80) * GO[0], 14, (W - 80) * (GO[1] - GO[0]), 24);
        const k = this.over ? 0.74 : rev; g.fillStyle = k > GO[1] ? '#ff3b4e' : k >= GO[0] ? '#54e07a' : PINK; g.fillRect(40, 20, (W - 80) * k + (on ? Math.sin(shake) * 3 : 0), 12);
        if (joined && !this.over && !on) { g.strokeStyle = '#ffc02d'; g.lineWidth = 2; g.beginPath(); g.arc(J.x, J.y, 24 + Math.sin(performance.now() / 150) * 4, 0, 7); g.stroke(); }
        for (const w of [...ws].sort((p, q) => +(p === held) - +(q === held))) {
          const [c, m] = WIRES[w.c]; g.lineCap = 'round';
          for (const [lw, col] of [[13, 'rgba(0,0,0,.55)'], [9, c], [2, 'rgba(255,255,255,.4)']] as const) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(w.x0, TOP - 14); g.bezierCurveTo(w.x0, TOP + 50, w.x, w.y - 62, w.x, w.y - 9); g.stroke(); }
          g.strokeStyle = '#d9a45c'; g.lineWidth = 5; g.beginPath(); g.moveTo(w.x, w.y - 8); g.lineTo(w.x, w.y + 7); g.stroke();
          g.fillStyle = c; g.font = '700 16px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m, w.x0 + 18, TOP + 6);
        }
        if (joined) { g.fillStyle = '#d9a45c'; g.beginPath(); g.arc(J.x, J.y, 9, 0, 7); g.fill(); }
        if (spark > 0 || on) { const x = on ? J.x : sx, y = on ? J.y : sy; g.strokeStyle = '#fff2b0'; g.lineWidth = 2.5; for (let i = 0; i < (on ? 5 : 11); i++) { const q = Math.random() * 6.3, r = 10 + Math.random() * (on ? 16 : 30); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * r, y + Math.sin(q) * r); g.stroke(); } }
        const d = Math.min(1, this.opts?.danger?.() ?? 0);
        if (d > 0) { g.fillStyle = '#0d0e11'; g.fillRect(148, 246, W - 188, 10); g.fillStyle = d > 0.7 ? '#ff3b4e' : '#ffc02d'; g.fillRect(148, 246, (W - 188) * d, 10); g.fillStyle = '#c9ccd4'; g.font = '700 13px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('Proprietario', 40, 252); }
      },
    };
  }

  // ---------- gratta e vinci ----------
  private scratch(prize: number): Game {
    const all = [5, 10, 25, 100, 1000], cells: number[] = prize ? [prize, prize, prize] : [];
    for (const n of [...all, ...all].sort(() => Math.random() - 0.5)) if (cells.length < 9 && n !== prize && cells.filter((c) => c === n).length < 2) cells.push(n);
    cells.sort(() => Math.random() - 0.5);
    const cw = 88, ch = 58, x0 = 178, y0 = 40, cell = (i: number) => [x0 + (i % 3) * (cw + 8), y0 + Math.floor(i / 3) * (ch + 8)];
    const foil = document.createElement('canvas'); foil.width = W; foil.height = H; const f = foil.getContext('2d')!;
    for (let i = 0; i < 9; i++) { const [x, y] = cell(i), gr = f.createLinearGradient(x, y, x + cw, y + ch); gr.addColorStop(0, '#9aa0a8'); gr.addColorStop(0.5, '#d4d8dd'); gr.addColorStop(1, '#8b9199'); f.fillStyle = gr; f.fillRect(x, y, cw, ch); f.fillStyle = 'rgba(60,66,74,.45)'; f.font = '800 24px system-ui, sans-serif'; f.textAlign = 'center'; f.textBaseline = 'middle'; f.fillText('€', x + cw / 2, y + ch / 2 + 1); }
    f.globalCompositeOperation = 'destination-out'; f.lineCap = 'round'; f.lineWidth = 34;
    /** griglia di quadratini già grattati, per sapere quanto manca senza rileggere i pixel */
    const seen = new Set<string>(), tot = 9 * Math.ceil(cw / 12) * Math.ceil(ch / 12);
    let on = false, lx = 0, ly = 0, shown = false;
    const mark = (x: number, y: number) => { for (let a = -14; a <= 14; a += 7) for (let b = -14; b <= 14; b += 7) for (let i = 0; i < 9; i++) { const [u, v] = cell(i), p = x + a - u, q = y + b - v; if (p >= 0 && q >= 0 && p < cw && q < ch) seen.add(`${i}|${Math.floor(p / 12)}|${Math.floor(q / 12)}`); } };
    const rub = (x: number, y: number) => {
      f.beginPath(); f.moveTo(lx, ly); f.lineTo(x, y + 0.01); f.stroke();
      const n = Math.max(1, Math.ceil(Math.hypot(x - lx, y - ly) / 8)); for (let i = 0; i <= n; i++) mark(lx + ((x - lx) * i) / n, ly + ((y - ly) * i) / n);
      lx = x; ly = y;
      if (!shown && seen.size > tot * 0.7) { shown = true; f.clearRect(0, 0, W, H); f.fillStyle = '#000'; f.fillRect(0, 0, W, H); this.opts?.done(); }
    };
    return {
      down: (x, y) => { on = true; lx = x; ly = y; rub(x, y); }, move: (x, y) => { if (on) rub(x, y); }, up: () => { on = false; },
      draw: (g) => {
        const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#d61b74'); bg.addColorStop(1, '#ff8a3c'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(84, 130); g.arc(84, 130, 400, i * 0.5236, i * 0.5236 + 0.26); g.fill(); }
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = 'italic 900 34px system-ui, sans-serif'; g.fillText('RIVIERA', 88, 74); g.fillStyle = '#ffe45c'; g.fillText('D\'ORO', 88, 110);
        g.fillStyle = '#fff'; g.font = '700 13px system-ui, sans-serif'; g.fillText('Fino a € 1.000', 88, 146);
        for (let i = 0; i < 9; i++) { const [x, y] = cell(i), w = shown && prize > 0 && cells[i] === prize; g.fillStyle = w ? '#ffe45c' : '#fff8ec'; g.fillRect(x, y, cw, ch); g.fillStyle = '#26222c'; g.font = '800 20px system-ui, sans-serif'; g.fillText(`€ ${cells[i].toLocaleString('it-IT', { useGrouping: 'always' } as object)}`, x + cw / 2, y + ch / 2 + 1); }
        g.drawImage(foil, 0, 0, W, H);
        if (shown) { g.fillStyle = '#1b1c22'; g.fillRect(12, 178, 152, 62); g.fillStyle = prize ? '#54e07a' : '#fff'; g.font = '800 17px system-ui, sans-serif'; g.fillText(prize ? 'Hai vinto' : 'Niente,', 88, 198); g.fillText(prize ? `€ ${prize.toLocaleString('it-IT', { useGrouping: 'always' } as object)}` : 'ritenta', 88, 221); }
      },
    };
  }
}
