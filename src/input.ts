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
      if (e.code === 'KeyC') this.crouchPressed = true;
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
        const l = this.drivingMode ? 1 : Math.hypot(x, y) || 1;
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

  /** C o pulsante Giù: si accovaccia e si rialza */
  crouchPressed = false;
  consumeCrouch() { const c = this.crouchPressed; this.crouchPressed = false; return c; }
  /** tasto azione tenuto premuto */
  get actionHeld() { return this.actTouch || this.keys.has('KeyE') || this.keys.has('KeyF') || this.keys.has('Enter'); }
  private actTouch = false;
  private crouchButton?: HTMLElement;
  /** il pulsante resta acceso finché si sta giù */
  set crouched(on: boolean) { this.crouchButton?.classList.toggle('on', on); }

  // ---------- comandi touch ----------
  private runTouch = false;
  private brakeTouch = false;
  private gas = false;
  private pedalBrake = false;
  private handTouch = false;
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
    const crouch = el('tbtn b-crouch', `<span class="ic">${icon('crouch')}</span><span>Giù</span>`, 'button');
    crouch.style.pointerEvents = 'auto';
    crouch.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.crouchPressed = true; });
    this.crouchButton = crouch;
    this.footUi = [base, run, jump, crouch];
    // in auto: volante a sinistra, freno e acceleratore a destra
    const wheel = el('wheel', `<svg viewBox="0 0 200 200">
        <defs>
          <radialGradient id="w-rim" cx="50%" cy="35%" r="65%"><stop offset="0" stop-color="#3a3b42"/><stop offset=".7" stop-color="#1d1e23"/><stop offset="1" stop-color="#0e0e11"/></radialGradient>
          <linearGradient id="w-spoke" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34353c"/><stop offset="1" stop-color="#18191d"/></linearGradient>
          <radialGradient id="w-hub" cx="50%" cy="30%"><stop offset="0" stop-color="#2c2d33"/><stop offset="1" stop-color="#111114"/></radialGradient>
        </defs>
        <circle cx="100" cy="100" r="96" fill="rgba(14,14,17,.35)" stroke="rgba(255,45,149,.25)" stroke-width="1.5"/>
        <circle cx="100" cy="100" r="84" fill="none" stroke="url(#w-rim)" stroke-width="22"/>
        <circle cx="100" cy="100" r="84" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="22" stroke-dasharray="2 5"/>
        <circle cx="100" cy="100" r="95" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="1.2"/>
        <circle cx="100" cy="100" r="73" fill="none" stroke="rgba(0,0,0,.6)" stroke-width="1.2"/>
        <path d="M34 62 A84 84 0 0 1 62 34 M138 34 A84 84 0 0 1 166 62" fill="none" stroke="rgba(255,45,149,.35)" stroke-width="22" stroke-dasharray="1.5 4"/>
        <path d="M89 16.8 A84 84 0 0 1 111 16.8" fill="none" stroke="rgba(255,45,149,.35)" stroke-width="30"/>
        <path d="M91 16.5 A84 84 0 0 1 109 16.5" fill="none" stroke="#ff2d95" stroke-width="22"/>
        <path d="M19 104 C45 100 62 98 74 106 L86 132 L114 132 L126 106 C138 98 155 100 181 104 L181 114 C158 112 142 114 132 122 L118 150 L82 150 L68 122 C58 114 42 112 19 114 Z" fill="url(#w-spoke)" stroke="rgba(255,255,255,.12)" stroke-width="1.2"/>
        <path d="M88 150 L92 180 L108 180 L112 150 Z" fill="url(#w-spoke)" stroke="rgba(255,255,255,.1)" stroke-width="1"/>
        <circle cx="100" cy="112" r="30" fill="url(#w-hub)" stroke="rgba(255,45,149,.55)" stroke-width="2"/>
        <circle cx="100" cy="112" r="31" fill="none" stroke="rgba(255,45,149,.3)" stroke-width="6"/>
        <text x="100" y="118" text-anchor="middle" font-size="17" font-weight="900" font-style="italic" fill="#ff2d95" font-family="system-ui" letter-spacing="1">GTM</text>
      </svg>`);
    this.wheelEl = wheel.querySelector('svg')!;
    const pedal = (cls: string, label: string, w: number, h: number, holes: string) => el(`pedal ${cls}`, `<svg class="pd-plate" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="10" class="pd-face"/>
        <g class="pd-holes">${holes}</g>
        <rect x="6" y="${h - 26}" width="${w - 12}" height="3" rx="1.5" class="pd-bar"/>
      </svg><span>${label}</span>`);
    const brake = pedal('p-brake', 'Freno', 92, 92, '<circle cx="17" cy="20" r="3.4"/><circle cx="32" cy="20" r="3.4"/><circle cx="47" cy="20" r="3.4"/><circle cx="62" cy="20" r="3.4"/><circle cx="17" cy="35" r="3.4"/><circle cx="32" cy="35" r="3.4"/><circle cx="47" cy="35" r="3.4"/><circle cx="62" cy="35" r="3.4"/><circle cx="17" cy="50" r="3.4"/><circle cx="32" cy="50" r="3.4"/><circle cx="47" cy="50" r="3.4"/><circle cx="62" cy="50" r="3.4"/><circle cx="17" cy="65" r="3.4"/><circle cx="32" cy="65" r="3.4"/><circle cx="47" cy="65" r="3.4"/><circle cx="62" cy="65" r="3.4"/>');
    const gas = pedal('p-gas', 'Gas', 70, 140, '<circle cx="18" cy="22" r="3.4"/><circle cx="32" cy="22" r="3.4"/><circle cx="46" cy="22" r="3.4"/><circle cx="18" cy="37" r="3.4"/><circle cx="32" cy="37" r="3.4"/><circle cx="46" cy="37" r="3.4"/><circle cx="18" cy="52" r="3.4"/><circle cx="32" cy="52" r="3.4"/><circle cx="46" cy="52" r="3.4"/><circle cx="18" cy="67" r="3.4"/><circle cx="32" cy="67" r="3.4"/><circle cx="46" cy="67" r="3.4"/><circle cx="18" cy="82" r="3.4"/><circle cx="32" cy="82" r="3.4"/><circle cx="46" cy="82" r="3.4"/><circle cx="18" cy="97" r="3.4"/><circle cx="32" cy="97" r="3.4"/><circle cx="46" cy="97" r="3.4"/><circle cx="18" cy="112" r="3.4"/><circle cx="32" cy="112" r="3.4"/><circle cx="46" cy="112" r="3.4"/>');
    const hand = el('tbtn b-hand', `<span class="ic">${icon('handbrake')}</span><span>Freno a mano</span>`, 'button') as HTMLButtonElement;
    this.carUi = [wheel, brake, gas, hand];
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
    hold(hand, (v) => (this.handTouch = v));
    this.actionButton.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.actionPressed = this.actTouch = true; try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* puntatore non catturabile */ } });
    for (const n of ['pointerup', 'pointercancel'] as const) this.actionButton.addEventListener(n, () => (this.actTouch = false));

    // pollice sinistro: joystick a piedi, volante in auto; pollice destro: visuale
    let leftId = -1, cx = 0, cy = 0, lookId = -1, lx = 0, ly = 0, wheelLast = 0;
    const R = 55;
    const wheelCenter = () => { const r = wheel.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button, .cine, .mi-choice, .mi-card, .menu, .pedal, .minimap, .pause, .fullmap')) return;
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
    this.brake = this.handTouch;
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
      this.wheelAngle = 0; this.gas = this.pedalBrake = this.handTouch = false;
      this.move.x = this.move.y = 0;
    }
  }
}
