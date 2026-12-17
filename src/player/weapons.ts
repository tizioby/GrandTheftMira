// Armi di Santiago: nessuna, pistola, mitraglietta, fucile a pompa (modelli fatti dal codice).
// Comandi: selettore delle armi in alto a destra (anche tasti 1-4 e Q su PC), Mira e Spara (pulsanti su telefono,
// tasto destro e sinistro del mouse su PC). In mira la telecamera va sopra la spalla e compare il mirino.
// Lo sparo è un raggio dal centro dello schermo: colpisce passanti, auto, edifici o il suolo; si vedono lampo e traccia.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { segmentHitsPoly } from '../world/collide';
import type { Collider } from '../world/collide';

export interface Weapon { id: string; name: string; icon: string; rate: number; auto: boolean; pellets: number; spread: number; range: number; muzzle: number }
export const WEAPONS: Weapon[] = [
  { id: 'none', name: 'Nessuna', icon: '✋', rate: 0, auto: false, pellets: 0, spread: 0, range: 0, muzzle: 0 },
  { id: 'pistol', name: 'Pistola', icon: '🔫', rate: 0.28, auto: false, pellets: 1, spread: 0.008, range: 70, muzzle: 0.2 },
  { id: 'smg', name: 'Mitraglietta', icon: '⚡', rate: 0.085, auto: true, pellets: 1, spread: 0.025, range: 60, muzzle: 0.36 },
  { id: 'shotgun', name: 'Fucile a pompa', icon: '💥', rate: 0.9, auto: false, pellets: 7, spread: 0.07, range: 30, muzzle: 0.62 },
];

// ---------- modelli (canna verso +z, impugnatura in basso, origine nell'impugnatura) ----------
function part(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(color), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const C = (r: number, l: number) => new THREE.CylinderGeometry(r, r, l, 10).rotateX(Math.PI / 2);
const STEEL = 0x2a2c30, DARK = 0x151618, WOOD = 0x6b4426;
function gunGeometry(id: string) {
  const p: THREE.BufferGeometry[] = [];
  if (id === 'pistol') {
    p.push(part(B(0.032, 0.034, 0.19), STEEL, 0, 0.055, 0.05), part(B(0.028, 0.022, 0.16), DARK, 0, 0.03, 0.045));
    p.push(part(B(0.03, 0.11, 0.045), DARK, 0, -0.01, -0.005, 0.25), part(B(0.006, 0.03, 0.04), DARK, 0, 0.005, 0.045));
  } else if (id === 'smg') {
    p.push(part(B(0.045, 0.07, 0.28), STEEL, 0, 0.05, 0.08), part(C(0.012, 0.14), DARK, 0, 0.06, 0.28));
    p.push(part(B(0.03, 0.1, 0.04), DARK, 0, -0.01, 0, 0.2), part(B(0.026, 0.17, 0.035), DARK, 0, -0.03, 0.13));
    p.push(part(B(0.03, 0.03, 0.16), DARK, 0, 0.06, -0.12));
  } else if (id === 'shotgun') {
    p.push(part(C(0.014, 0.6), STEEL, 0, 0.07, 0.38), part(C(0.011, 0.5), STEEL, 0, 0.045, 0.33), part(C(0.024, 0.17), WOOD, 0, 0.045, 0.32));
    p.push(part(B(0.045, 0.065, 0.2), STEEL, 0, 0.055, 0.0), part(B(0.035, 0.09, 0.05), WOOD, 0, -0.005, -0.06, 0.3));
    p.push(part(B(0.04, 0.09, 0.3), WOOD, 0, 0.02, -0.25, -0.12));
  }
  return mergeGeometries(p, false)!;
}

export interface Shot { from: THREE.Vector3; to: THREE.Vector3; dir: THREE.Vector3 }

export class Weapons {
  index = 0;
  aiming = false;
  /** sparo richiesto in questo frame (da main: chi viene colpito) */
  readonly shots: Shot[] = [];
  private cooldown = 0;
  private fireHeld = false;
  private firePressed = false;
  private aimHeld = false;
  private aimToggle = false;
  private guns = new Map<string, THREE.Mesh>();
  readonly fx = new THREE.Group();
  private flash: THREE.Sprite;
  private flashT = 0;
  private tracers: { line: THREE.Line; t: number }[] = [];
  private ui: { sel: HTMLElement; list: HTMLElement; aim?: HTMLElement; fire?: HTMLElement; cross: HTMLElement; money: HTMLElement; gain: HTMLElement };

  /** distanza del primo passante lungo un raggio (la imposta main): il mirino punta lì */
  personAt: (o: THREE.Vector3, d: THREE.Vector3, max: number) => number | null = () => null;

  get weapon() { return WEAPONS[this.index]; }
  get armed() { return this.index > 0; }

  constructor(hud: HTMLElement, canvas: HTMLCanvasElement, touch: boolean) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.4 });
    for (const w of WEAPONS.slice(1)) {
      const m = new THREE.Mesh(gunGeometry(w.id), mat);
      m.castShadow = true; m.visible = false; m.frustumCulled = false;
      this.guns.set(w.id, m); this.fx.add(m);
    }
    // lampo dello sparo
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.35, 'rgba(255,190,80,.9)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.scale.setScalar(0.35); this.flash.visible = false;
    this.fx.add(this.flash);

    // ---------- interfaccia ----------
    const el = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; hud.appendChild(e); return e; };
    const money = el('money', '€ 0');
    const gain = el('money-gain', '');
    const sel = el('weapon-sel', '', 'button');
    const list = el('weapon-list');
    WEAPONS.forEach((w, i) => {
      const b = document.createElement('button');
      b.innerHTML = `<span class="ic">${w.icon}</span><span>${w.name}</span><small>${i + 1}</small>`;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.select(i); list.classList.remove('open'); });
      list.appendChild(b);
    });
    sel.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); list.classList.toggle('open'); });
    const cross = el('crosshair');
    this.ui = { sel, list, cross, money, gain };
    if (touch) {
      const aim = el('tbtn b-aim', '<span class="ic">◎</span><span>Mira</span>', 'button');
      const fire = el('tbtn b-fire', '<span class="ic">✸</span><span>Spara</span>', 'button');
      aim.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.aimToggle = !this.aimToggle; });
      fire.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { fire.setPointerCapture(e.pointerId); } catch { /* */ } this.fireHeld = true; this.firePressed = true; fire.classList.add('on'); });
      const up = () => { this.fireHeld = false; fire.classList.remove('on'); };
      fire.addEventListener('pointerup', up); fire.addEventListener('pointercancel', up);
      this.ui.aim = aim; this.ui.fire = fire;
    }
    // PC: 1-4 e Q per scegliere, destro per mirare, sinistro per sparare (con il puntatore bloccato o in mira)
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const n = Number(e.key);
      if (n >= 1 && n <= WEAPONS.length) this.select(n - 1);
      if (e.code === 'KeyQ') this.select((this.index + 1) % WEAPONS.length);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 2) this.aimHeld = true;
      if (e.button === 0 && (document.pointerLockElement === canvas || this.aimHeld)) { this.fireHeld = true; this.firePressed = true; }
    });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.aimHeld = false; if (e.button === 0) this.fireHeld = false; });
    this.select(0);
  }

  select(i: number) {
    this.index = i;
    const w = this.weapon;
    this.ui.sel.innerHTML = `<span class="ic">${w.icon}</span><span>${w.name}</span>`;
    this.ui.list.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === i));
    if (!this.armed) this.aimToggle = false;
    this.refresh(true);
  }

  /** mostra/nasconde i comandi (in auto e nei menu non si spara) */
  private enabled = true;
  refresh(enabled = this.enabled) {
    this.enabled = enabled;
    const show = enabled && this.armed;
    for (const b of [this.ui.aim, this.ui.fire]) if (b) b.style.display = show ? '' : 'none';
    this.ui.sel.style.display = this.ui.list.style.display = enabled ? '' : 'none';
    if (!enabled) this.ui.list.classList.remove('open');
  }

  setMoney(n: number, gained = 0) {
    this.ui.money.textContent = `€ ${n.toLocaleString('it-IT')}`;
    if (gained) {
      this.ui.gain.textContent = `+ € ${gained}`;
      this.ui.gain.classList.remove('on'); void this.ui.gain.offsetWidth; this.ui.gain.classList.add('on');
    }
  }

  /**
   * Ogni frame a piedi. hand: mano destra di Santiago; heading: dove guarda; camera: per il raggio di mira.
   * Riempie this.shots con i colpi sparati (punto d'arrivo contro edifici, auto e suolo; i passanti li controlla main).
   */
  update(dt: number, enabled: boolean, hand: THREE.Object3D, heading: number, camera: THREE.Camera, world: Collider, carRects: number[][]) {
    this.shots.length = 0;
    if (enabled !== this.enabled) this.refresh(enabled);
    this.aiming = enabled && this.armed && (this.aimHeld || this.aimToggle);
    this.ui.cross.classList.toggle('on', this.aiming);
    this.ui.aim?.classList.toggle('on', this.aiming);
    this.cooldown -= dt;
    for (const [id, m] of this.guns) m.visible = enabled && id === this.weapon.id;
    // effetti che svaniscono
    this.flashT -= dt; this.flash.visible = this.flashT > 0;
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i]; t.t -= dt;
      (t.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, t.t / 0.08);
      if (t.t <= 0) { this.fx.remove(t.line); t.line.geometry.dispose(); (t.line.material as THREE.Material).dispose(); this.tracers.splice(i, 1); }
    }
    const pressed = this.firePressed;
    this.firePressed = false;
    if (!enabled || !this.armed) return;

    // l'arma in mano: in mira punta al centro dello schermo, altrimenti verso il basso davanti
    const gun = this.guns.get(this.weapon.id)!;
    const handPos = hand.getWorldPosition(new THREE.Vector3());
    const camDir = camera.getWorldDirection(new THREE.Vector3());
    const aimPoint = this.rayEnd(camera.position, camDir, 80, world, carRects);
    const pt = this.personAt(camera.position, camDir, aimPoint.distanceTo(camera.position));
    if (pt !== null) aimPoint.copy(camera.position).addScaledVector(camDir, pt + 0.2);
    const fwd = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const dir = this.aiming ? aimPoint.clone().sub(handPos).normalize() : fwd.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, -0.85, 0)).normalize();
    gun.position.copy(handPos).addScaledVector(dir, 0.04);
    gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, new THREE.Vector3(0, 1, 0)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));

    const w = this.weapon;
    const want = w.auto ? this.fireHeld : pressed;
    if (!want || this.cooldown > 0) return;
    this.cooldown = w.rate;
    // senza mirare si spara dritto davanti a sé, all'altezza del petto
    const muzzle = gun.localToWorld(new THREE.Vector3(0, 0.06, w.muzzle));
    const baseDir = this.aiming ? aimPoint.clone().sub(muzzle).normalize() : fwd.clone();
    for (let k = 0; k < w.pellets; k++) {
      const d = baseDir.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2).multiplyScalar(w.spread)).normalize();
      const to = this.rayEnd(muzzle, d, w.range, world, carRects);
      this.shots.push({ from: muzzle.clone(), to, dir: d });
      this.tracer(muzzle, to);
    }
    this.flash.position.copy(muzzle); this.flash.material.rotation = Math.random() * 6; this.flashT = 0.05;
  }

  /** fin dove arriva un raggio: edifici, auto, suolo o portata massima */
  rayEnd(o: THREE.Vector3, d: THREE.Vector3, range: number, world: Collider, carRects: number[][]) {
    let t = range;
    if (d.y < -1e-3) t = Math.min(t, -o.y / d.y);
    const ex = o.x + d.x * range, ez = o.z + d.z * range;
    const polys = [...world.buildingsNear((o.x + ex) / 2, (o.z + ez) / 2, range / 2 + 1), ...carRects];
    for (const p of polys) {
      const f = segmentHitsPoly(o.x, o.z, ex, ez, p);
      if (f >= 1) continue;
      const tt = f * range;
      // le auto sono alte circa 1,5 m: sopra il tetto si passa
      if (carRects.includes(p) && o.y + d.y * tt > 1.5) continue;
      t = Math.min(t, tt);
    }
    return o.clone().addScaledVector(d, t);
  }

  private tracer(a: THREE.Vector3, b: THREE.Vector3) {
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 1 }));
    line.frustumCulled = false;
    this.fx.add(line);
    this.tracers.push({ line, t: 0.08 });
  }
}
