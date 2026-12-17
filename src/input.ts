// Ingressi unificati: tastiera + mouse su PC, joystick virtuale e pulsanti su iPhone.
import { isMobile } from './settings';
import { icon } from './ui/icons';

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
      if (e.code === 'KeyM') this.mapPressed = true;
      if (e.code === 'Space') this.jumpPressed = true;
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
    const k = (c: string) => this.keys.has(c);
    // pulsanti touch e tasti valgono sempre (prima Scatto si leggeva solo con la tastiera)
    this.run = k('ShiftLeft') || k('ShiftRight') || this.runTouch;
    this.brake = k('Space') || this.brakeTouch;
    if (!this.touch || this.keys.size) {
      const x = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
      const y = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
      if (x || y || !this.touch) {
        const l = Math.hypot(x, y) || 1;
        this.move.x = x / l; this.move.y = y / l;
      }
    }
  }

  consumeLook() { const l = { ...this.look }; this.look.x = this.look.y = 0; return l; }
  mapPressed = false;
  consumeAction() { const a = this.actionPressed; this.actionPressed = false; return a; }
  /** Spazio o pulsante Salta (a piedi) */
  jumpPressed = false;
  consumeJump() { const j = this.jumpPressed; this.jumpPressed = false; return j; }

  // ---------- comandi touch ----------
  private runTouch = false;
  private brakeTouch = false;
  private gas = false;
  private pedalBrake = false;
  private wheelHeld = false;
  /** rotazione del volante in gradi (positivo = destra) */
  private wheelAngle = 0;
  private drivingMode = false;
  actionButton?: HTMLButtonElement;
  private footUi: HTMLElement[] = [];
  private carUi: HTMLElement[] = [];
  private wheelEl?: SVGElement;

  private buildTouch() {
    const el = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; this.hud.appendChild(e); return e; };
    // a piedi: joystick dinamico, Scatto, Azione
    const base = el('joy-base', '<div class="joy-ring"></div><div class="joy-knob"></div>');
    const knob = base.querySelector<HTMLElement>('.joy-knob')!;
    const run = el('tbtn b-run', `<span class="ic">${icon('run')}</span><span>Scatto</span>`, 'button') as HTMLButtonElement;
    this.actionButton = el('tbtn b-act', 'Entra', 'button') as HTMLButtonElement;
    const jump = el('tbtn b-jump', `<span class="ic">${icon('jump')}</span><span>Salta</span>`, 'button') as HTMLButtonElement;
    jump.style.pointerEvents = 'auto';
    jump.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.jumpPressed = true; });
    this.footUi = [base, run, jump];
    // in auto: volante a sinistra, freno e acceleratore a destra
    const wheel = el('wheel', `<svg viewBox="0 0 200 200">
        <defs><radialGradient id="wg" cx="50%" cy="40%"><stop offset="0" stop-color="#3a4250"/><stop offset="1" stop-color="#141920"/></radialGradient></defs>
        <circle cx="100" cy="100" r="88" fill="none" stroke="url(#wg)" stroke-width="20"/>
        <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="2"/>
        <path d="M100 12 a88 88 0 0 1 28 4.6" stroke="#ff3d81" stroke-width="20" fill="none"/>
        <path d="M20 108 L72 104 L86 130 L114 130 L128 104 L180 108" stroke="#1c222b" stroke-width="16" fill="none" stroke-linejoin="round"/>
        <circle cx="100" cy="108" r="26" fill="#1c222b" stroke="rgba(255,255,255,.2)" stroke-width="2"/>
        <text x="100" y="114" text-anchor="middle" font-size="16" font-weight="800" fill="#ff3d81" font-family="system-ui">GTM</text>
      </svg>`);
    this.wheelEl = wheel.querySelector('svg')!;
    const brake = el('pedal p-brake', '<div class="pd-grip"></div><span>Freno</span>');
    const gas = el('pedal p-gas', '<div class="pd-grip"></div><span>Gas</span>');
    this.carUi = [wheel, brake, gas];
    for (const e of this.carUi) e.style.display = 'none';

    const hold = (b: HTMLElement, set: (v: boolean) => void) => {
      b.style.pointerEvents = 'auto';
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch { /* puntatore non catturabile */ } set(true); b.classList.add('on'); });
      const up = () => { set(false); b.classList.remove('on'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    };
    hold(run, (v) => (this.runTouch = v));
    hold(gas, (v) => (this.gas = v));
    hold(brake, (v) => (this.pedalBrake = v));
    this.actionButton.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.actionPressed = true; });

    // pollice sinistro: joystick a piedi, volante in auto; pollice destro: visuale
    let leftId = -1, cx = 0, cy = 0, lookId = -1, lx = 0, ly = 0, wheelLast = 0;
    const R = 55;
    const wheelCenter = () => { const r = wheel.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button, .menu, .pedal, .minimap, .pause, .fullmap')) return;
      if (e.clientX < innerWidth * 0.45 && leftId < 0) {
        leftId = e.pointerId; cx = e.clientX; cy = e.clientY;
        if (this.drivingMode) {
          const [wx, wy] = wheelCenter();
          wheelLast = Math.atan2(e.clientY - wy, e.clientX - wx);
          this.wheelHeld = true; wheel.classList.add('on');
        } else {
          base.style.left = `${cx - 70}px`; base.style.top = `${cy - 70}px`; base.classList.add('on');
        }
      } else if (lookId < 0) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
    });
    addEventListener('pointermove', (e) => {
      if (e.pointerId === leftId) {
        if (this.drivingMode) {
          const [wx, wy] = wheelCenter();
          const a = Math.atan2(e.clientY - wy, e.clientX - wx);
          let d = a - wheelLast; d = Math.atan2(Math.sin(d), Math.cos(d));
          wheelLast = a;
          this.wheelAngle = Math.max(-140, Math.min(140, this.wheelAngle + (d * 180) / Math.PI));
        } else {
          let dx = e.clientX - cx, dy = e.clientY - cy;
          const l = Math.hypot(dx, dy);
          if (l > R) { dx *= R / l; dy *= R / l; }
          knob.style.transform = `translate(${dx}px, ${dy}px)`;
          this.move.x = dx / R; this.move.y = -dy / R;
        }
      } else if (e.pointerId === lookId) {
        this.look.x += (e.clientX - lx) * 1.6; this.look.y += (e.clientY - ly) * 1.6;
        lx = e.clientX; ly = e.clientY;
      }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === leftId) {
        leftId = -1; this.wheelHeld = false; wheel.classList.remove('on');
        if (!this.drivingMode) this.move.x = this.move.y = 0;
        knob.style.transform = ''; base.classList.remove('on'); base.style.left = base.style.top = '';
      }
      if (e.pointerId === lookId) lookId = -1;
    };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  /** volante e pedali: da chiamare ogni frame in auto (dopo update) */
  driveTouch(dt: number) {
    if (!this.touch || !this.drivingMode) return;
    if (!this.wheelHeld) this.wheelAngle *= Math.max(0, 1 - dt * 7); // il volante torna dritto
    if (this.wheelEl) this.wheelEl.style.transform = `rotate(${this.wheelAngle}deg)`;
    if (this.keys.size) return;
    this.move.x = Math.max(-1, Math.min(1, this.wheelAngle / 110));
    this.move.y = this.gas ? 1 : this.pedalBrake ? -1 : 0;
    this.brake = false;
  }

  /** aggiorna i comandi touch secondo il contesto */
  setContext(driving: boolean, canAct: boolean, actLabel: string) {
    if (!this.actionButton) return;
    if (this.actionButton.textContent !== actLabel) this.actionButton.textContent = actLabel;
    this.actionButton.classList.toggle('ready', canAct);
    this.actionButton.classList.toggle('in-car', driving);
    if (driving !== this.drivingMode) {
      this.drivingMode = driving;
      for (const e of this.footUi) e.style.display = driving ? 'none' : '';
      for (const e of this.carUi) e.style.display = driving ? '' : 'none';
      this.wheelAngle = 0; this.gas = this.pedalBrake = false;
      this.move.x = this.move.y = 0;
    }
  }
}
