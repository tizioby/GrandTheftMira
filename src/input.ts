// Ingressi unificati: tastiera + mouse su PC, joystick virtuale e pulsanti su iPhone.
import { isMobile } from './settings';

export class Input {
  /** direzione di movimento: x = destra, y = avanti, lunghezza 0..1 */
  move = { x: 0, y: 0 };
  run = false;
  brake = false;
  /** spostamento della visuale accumulato (pixel), azzerato da consumeLook */
  private look = { x: 0, y: 0 };
  private actionPressed = false;
  private keys = new Set<string>();
  readonly touch = isMobile || 'ontouchstart' in window;

  constructor(private hud: HTMLElement, canvas: HTMLCanvasElement) {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter') this.actionPressed = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    // mouse: trascinamento o pointer lock per girare la visuale
    canvas.addEventListener('mousedown', () => {
      if (this.touch || !canvas.requestPointerLock) return;
      // alcuni browser (o pagine incorporate) non permettono il blocco del puntatore: si gira trascinando
      try { Promise.resolve(canvas.requestPointerLock()).catch(() => {}); } catch { /* ignorato */ }
    });
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas || e.buttons) { this.look.x += e.movementX; this.look.y += e.movementY; }
    });

    if (this.touch) this.buildTouch();
  }

  /** chiamato una volta per frame: legge la tastiera */
  update() {
    if (!this.touch || this.keys.size) {
      const k = (c: string) => this.keys.has(c);
      const x = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
      const y = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
      if (x || y || !this.touch) {
        const l = Math.hypot(x, y) || 1;
        this.move.x = x / l; this.move.y = y / l;
      }
      this.run = k('ShiftLeft') || k('ShiftRight') || this.runTouch;
      this.brake = k('Space') || this.brakeTouch;
    }
  }

  consumeLook() { const l = { ...this.look }; this.look.x = this.look.y = 0; return l; }
  consumeAction() { const a = this.actionPressed; this.actionPressed = false; return a; }

  // ---------- comandi touch ----------
  private runTouch = false;
  private brakeTouch = false;
  actionButton?: HTMLButtonElement;

  private buildTouch() {
    const base = document.createElement('div');
    base.className = 'joy-base';
    const knob = document.createElement('div');
    knob.className = 'joy-knob';
    base.appendChild(knob);
    this.hud.appendChild(base);

    const btn = (label: string, cls: string) => {
      const b = document.createElement('button');
      b.className = `tbtn ${cls}`; b.textContent = label;
      this.hud.appendChild(b);
      return b;
    };
    const run = btn('Corri', 'b-run');
    this.actionButton = btn('Entra', 'b-act');
    const brake = btn('Freno', 'b-brake');
    brake.style.display = 'none';
    const hold = (b: HTMLElement, set: (v: boolean) => void) => {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); b.classList.add('on'); });
      const up = () => { set(false); b.classList.remove('on'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    };
    hold(run, (v) => (this.runTouch = v));
    hold(brake, (v) => (this.brakeTouch = v));
    this.actionButton.addEventListener('pointerdown', (e) => { e.preventDefault(); this.actionPressed = true; });
    this.brakeButton = brake;

    // joystick: compare dove si appoggia il pollice nella metà sinistra
    let joyId = -1, cx = 0, cy = 0, lookId = -1, lx = 0, ly = 0;
    const R = 55;
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button, .menu')) return;
      if (e.clientX < innerWidth * 0.45 && joyId < 0) {
        joyId = e.pointerId; cx = e.clientX; cy = e.clientY;
        base.style.left = `${cx - 70}px`; base.style.top = `${cy - 70}px`; base.classList.add('on');
      } else if (lookId < 0) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
    });
    addEventListener('pointermove', (e) => {
      if (e.pointerId === joyId) {
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.move.x = dx / R; this.move.y = -dy / R;
      } else if (e.pointerId === lookId) {
        this.look.x += (e.clientX - lx) * 1.6; this.look.y += (e.clientY - ly) * 1.6;
        lx = e.clientX; ly = e.clientY;
      }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === joyId) { joyId = -1; this.move.x = this.move.y = 0; knob.style.transform = ''; base.classList.remove('on'); base.style.left = base.style.top = ''; }
      if (e.pointerId === lookId) lookId = -1;
    };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  brakeButton?: HTMLButtonElement;

  /** aggiorna le etichette dei pulsanti touch secondo il contesto */
  setContext(driving: boolean, canAct: boolean, actLabel: string) {
    if (!this.actionButton) return;
    this.actionButton.textContent = actLabel;
    this.actionButton.style.opacity = canAct ? '1' : '0.35';
    if (this.brakeButton) this.brakeButton.style.display = driving ? '' : 'none';
  }
}
