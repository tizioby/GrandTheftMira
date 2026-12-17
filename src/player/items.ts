// Oggetti in tasca: cibo, bevande e sigarette. Si scelgono dalla ruota (insieme alle armi) e si usano col tasto Spara/Usa:
// Santiago porta la mano alla bocca (mangia, beve) o fuma con il fumo e la brace accesa. Le scorte restano salvate.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface Item {
  id: string; name: string; desc: string;
  kind: 'eat' | 'drink' | 'smoke';
  /** vita e stamina che ridà */
  heal: number; stamina: number;
  /** secondi di stamina che non cala */
  boost?: number;
  /** quanti se ne possono portare */
  max: number;
}
export const ITEMS: Item[] = [
  { id: 'panino', name: 'Panino', desc: 'Prosciutto e formaggio. Ridà 35 di vita.', kind: 'eat', heal: 35, stamina: 0, max: 5 },
  { id: 'pizza', name: 'Pizza al taglio', desc: 'Margherita. Ridà 50 di vita.', kind: 'eat', heal: 50, stamina: 0, max: 3 },
  { id: 'mela', name: 'Mela', desc: 'Ridà 15 di vita.', kind: 'eat', heal: 15, stamina: 10, max: 6 },
  { id: 'acqua', name: 'Acqua', desc: 'Stamina piena.', kind: 'drink', heal: 0, stamina: 100, max: 5 },
  { id: 'caffe', name: 'Caffè', desc: 'Stamina piena e scatto senza fatica per 30 secondi.', kind: 'drink', heal: 0, stamina: 100, boost: 30, max: 4 },
  { id: 'birra', name: 'Birra', desc: 'Ridà 10 di vita e 30 di stamina.', kind: 'drink', heal: 10, stamina: 30, max: 6 },
  { id: 'sigarette', name: 'Sigarette', desc: 'Una sigaretta e un momento di calma.', kind: 'smoke', heal: 0, stamina: 0, max: 20 },
];
export const itemById = (id: string) => ITEMS.find((i) => i.id === id)!;

// ---------- modelli in mano (origine nel palmo) ----------
function col(g: THREE.BufferGeometry, hex: number) {
  const geo = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex), n = geo.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  geo.deleteAttribute('uv');
  return geo;
}
const MODELS: Record<string, () => THREE.BufferGeometry> = {
  panino: () => mergeGeometries([
    col(new THREE.CylinderGeometry(0.045, 0.05, 0.03, 12).scale(1.6, 1, 1).translate(0, 0.03, 0), 0xd9a35c),
    col(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 12).scale(1.6, 1, 1).translate(0, 0.009, 0), 0xc4505a),
    col(new THREE.CylinderGeometry(0.05, 0.045, 0.02, 12).scale(1.6, 1, 1), 0xd9a35c),
  ])!,
  pizza: () => col(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 3, 1, false, 0, 1).rotateY(-0.5), 0xd9572f),
  mela: () => mergeGeometries([col(new THREE.SphereGeometry(0.04, 12, 8), 0xb3261e), col(new THREE.CylinderGeometry(0.003, 0.003, 0.02).translate(0, 0.045, 0), 0x4a3020)])!,
  acqua: () => mergeGeometries([col(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 12).translate(0, 0.06, 0), 0x9ccbe6), col(new THREE.CylinderGeometry(0.015, 0.015, 0.03, 8).translate(0, 0.175, 0), 0x2a62c9)])!,
  caffe: () => mergeGeometries([col(new THREE.CylinderGeometry(0.03, 0.025, 0.05, 12).translate(0, 0.025, 0), 0xf4f1ea), col(new THREE.TorusGeometry(0.014, 0.004, 6, 10).rotateY(Math.PI / 2).translate(0, 0.028, 0.033), 0xf4f1ea)])!,
  birra: () => mergeGeometries([col(new THREE.CylinderGeometry(0.03, 0.032, 0.17, 12).translate(0, 0.05, 0), 0x3f6b2a), col(new THREE.CylinderGeometry(0.011, 0.02, 0.06, 10).translate(0, 0.165, 0), 0x3f6b2a)])!,
  sigarette: () => mergeGeometries([col(new THREE.CylinderGeometry(0.0045, 0.0045, 0.06, 6).rotateZ(Math.PI / 2).translate(0.03, 0, 0), 0xf3f0e8), col(new THREE.CylinderGeometry(0.0047, 0.0047, 0.022, 6).rotateZ(Math.PI / 2).translate(-0.007, 0, 0), 0xd08a3c)])!,
};

const TIME = { eat: 1.8, drink: 1.8, smoke: 9 };

export class Items {
  readonly counts = new Map<string, number>();
  /** oggetto in mano (null = niente) */
  current: string | null = null;
  readonly fx = new THREE.Group();
  /** quanto la mano è alla bocca (0..1), per la posa di Santiago */
  arm = 0;
  /** stamina che non cala ancora per questi secondi (caffè) */
  boost = 0;
  private use: { item: Item; t: number } | null = null;
  private meshes = new Map<string, THREE.Mesh>();
  private ember: THREE.Sprite;
  private smoke: THREE.Points;
  private sPos = new Float32Array(60 * 3);
  private sVel = new Float32Array(60 * 3);
  private sLife = new Float32Array(60);
  private sNext = 0;
  /** chiamata quando cambiano le scorte o l'oggetto in mano */
  onChange?: () => void;

  constructor() {
    const saved = JSON.parse(localStorage.getItem('gtm-items') || 'null') as Record<string, number> | null;
    for (const it of ITEMS) this.counts.set(it.id, saved?.[it.id] ?? (it.id === 'sigarette' ? 10 : it.id === 'panino' ? 1 : 0));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    for (const it of ITEMS) {
      const m = new THREE.Mesh(MODELS[it.id](), mat);
      m.visible = false; m.frustumCulled = false;
      this.meshes.set(it.id, m); this.fx.add(m);
    }
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d')!, gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,200,120,1)'); gr.addColorStop(0.4, 'rgba(255,90,20,.8)'); gr.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    this.ember = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false }));
    this.ember.scale.setScalar(0.025); this.ember.visible = false;
    this.fx.add(this.ember);
    this.sPos.fill(-1000);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3));
    const pc = document.createElement('canvas'); pc.width = pc.height = 32;
    const pg = pc.getContext('2d')!, pgr = pg.createRadialGradient(16, 16, 0, 16, 16, 16);
    pgr.addColorStop(0, 'rgba(255,255,255,.9)'); pgr.addColorStop(1, 'rgba(255,255,255,0)');
    pg.fillStyle = pgr; pg.fillRect(0, 0, 32, 32);
    this.smoke = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xd8dce0, map: new THREE.CanvasTexture(pc), size: 0.14, transparent: true, opacity: 0.3, depthWrite: false }));
    this.smoke.frustumCulled = false;
    this.fx.add(this.smoke);
  }

  count(id: string) { return this.counts.get(id) ?? 0; }
  /** aggiunge (o toglie) scorte; ritorna quante ne ha preso davvero */
  add(id: string, n = 1) {
    const it = itemById(id), now = this.count(id);
    const next = Math.max(0, Math.min(it.max, now + n));
    this.counts.set(id, next);
    localStorage.setItem('gtm-items', JSON.stringify(Object.fromEntries(this.counts)));
    if (this.current === id && next === 0) this.current = null;
    this.onChange?.();
    return next - now;
  }
  /** oggetti che ci sono in tasca */
  get owned() { return ITEMS.filter((i) => this.count(i.id) > 0); }
  equip(id: string | null) { if (this.use) return; this.current = id && this.count(id) > 0 ? id : null; this.onChange?.(); }
  get busy() { return !!this.use; }

  /** comincia a usare l'oggetto in mano */
  start() {
    if (this.use || !this.current || this.count(this.current) <= 0) return false;
    this.use = { item: itemById(this.current), t: 0 };
    return true;
  }

  /**
   * Ogni frame. hand/head: ossa di Santiago; apply: effetti sulla vita e la stamina alla fine (o durante il fumo).
   * Mentre si usa qualcosa l'oggetto è in mano; finito, si consuma.
   */
  update(dt: number, visible: boolean, hand: THREE.Object3D, head: THREE.Object3D, heading: number, apply: (heal: number, stamina: number, boost: number) => void) {
    this.boost = Math.max(0, this.boost - dt);
    for (const [id, m] of this.meshes) m.visible = visible && (id === this.use?.item.id || (!this.use && id === this.current));
    this.ember.visible = false;
    // fumo
    for (let i = 0; i < 60; i++) {
      if (this.sLife[i] <= 0) continue;
      this.sLife[i] -= dt;
      const j = i * 3;
      this.sPos[j] += this.sVel[j] * dt; this.sPos[j + 1] += this.sVel[j + 1] * dt; this.sPos[j + 2] += this.sVel[j + 2] * dt;
      this.sVel[j] *= 0.97; this.sVel[j + 2] *= 0.97;
      if (this.sLife[i] <= 0) this.sPos[j + 1] = -1000;
    }
    this.smoke.geometry.attributes.position.needsUpdate = true;
    const id = this.use?.item.id ?? this.current;
    let target = 0;
    if (this.use) {
      const u = this.use, it = u.item, T = TIME[it.kind];
      u.t += dt;
      if (it.kind === 'smoke') {
        // tre boccate: la mano va alla bocca, poi giù col fumo che sale
        const k = u.t / T, puff = Math.floor(k * 3), f = k * 3 - puff;
        target = f > 0.15 && f < 0.55 ? 1 : 0;
        if (f > 0.55 && f < 0.62) this.puff(head, heading, 2);
        if (Math.random() < dt * 8) this.puff(null, heading, 1);
      } else target = u.t > 0.2 && u.t < T - 0.3 ? 1 : 0;
      if (u.t >= T) {
        this.use = null;
        apply(it.heal, it.stamina, it.boost ?? 0);
        if (it.boost) this.boost = it.boost;
        this.add(it.id, -1);
      }
    }
    this.arm += (target - this.arm) * Math.min(1, dt * 7);
    if (!id || !visible) return;
    const m = this.meshes.get(id)!;
    hand.getWorldPosition(m.position);
    hand.getWorldQuaternion(m.quaternion);
    m.translateY(0.06); m.translateZ(0.03);
    if (id === 'sigarette' && this.use) {
      this.ember.visible = true;
      this.ember.position.copy(m.localToWorld(new THREE.Vector3(0.06, 0, 0)));
      this.lastTip.copy(this.ember.position);
      (this.ember.material as THREE.SpriteMaterial).opacity = 0.6 + this.arm * 0.4;
    }
  }
  private lastTip = new THREE.Vector3();
  /** fumo dalla brace (head null) o dalla bocca */
  private puff(head: THREE.Object3D | null, heading: number, n: number) {
    const from = head ? head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(Math.sin(heading) * 0.12, 0.05, Math.cos(heading) * 0.12)) : this.lastTip;
    for (let k = 0; k < n * 3; k++) {
      const i = this.sNext; this.sNext = (this.sNext + 1) % 60;
      this.sPos.set([from.x, from.y, from.z], i * 3);
      const out = head ? 0.5 : 0.05;
      this.sVel.set([Math.sin(heading) * out + (Math.random() - 0.5) * 0.1, 0.18 + Math.random() * 0.12, Math.cos(heading) * out + (Math.random() - 0.5) * 0.1], i * 3);
      this.sLife[i] = 1.2 + Math.random();
    }
  }
}
