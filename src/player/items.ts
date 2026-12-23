// Oggetti in tasca: cibo, bevande e sigarette. Si scelgono dalla ruota (insieme alle armi) e si usano col tasto Spara/Usa:
// Santiago porta la mano alla bocca (mangia, beve) o fuma con il fumo e la brace accesa. Le scorte restano salvate.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface Item {
  id: string; name: string; desc: string;
  kind: 'eat' | 'drink' | 'smoke' | 'vape' | 'cure';
  /** vita e stamina che ridà */
  heal: number; stamina: number;
  /** secondi di stamina che non cala */
  boost?: number;
  /** quanti se ne possono portare */
  max: number;
  /** nei negozi: prezzo, e quanti ce n'è in una confezione */
  price: number; pack?: number;
  /** colore della puff e del suo vapore */
  tint?: number;
}
/** puff del tabaccaio: gusto, colore, com'è */
const PUFFS: [string, string, number, string][] = [
  ['fragola', 'Fragola ghiacciata', 0xe8455a, 'Dolce e gelata'], ['mango', 'Mango', 0xf5a623, 'Mango maturo'], ['anguria', 'Anguria', 0x3fae6a, 'Fresca, da agosto'],
  ['mirtillo', 'Mirtillo', 0x3f55c8, 'Mirtillo di bosco'], ['menta', 'Menta glaciale', 0x7fe0d0, 'Pizzica il naso'], ['cola', 'Cola frizzante', 0x6a2a1c, 'Come la caramella'],
  ['pesca', 'Pesca', 0xffb38a, 'Pesca gialla'], ['uva', 'Uva fragola', 0x7a3aa8, 'Sa di vendemmia'], ['limone', 'Limone', 0xf2e03a, 'Aspra al punto giusto'], ['ananas', 'Ananas e cocco', 0xffe9a0, 'Mare in tasca'],
  ['zucchero', 'Zucchero filato', 0xff9fd6, 'Sagra di paese'], ['vaniglia', 'Vaniglia', 0xf3e3b8, 'Morbida'], ['spritz', 'Spritz', 0xff6a1a, 'Arancia amara, da Riviera'], ['tiramisu', 'Tiramisù', 0x9a6b45, 'Caffè e mascarpone'],
];
export const ITEMS: Item[] = [
  { id: 'panino', name: 'Panino', desc: 'Prosciutto e formaggio. Ridà 35 di vita.', kind: 'eat', heal: 35, stamina: 0, max: 5, price: 5 },
  { id: 'pizza', name: 'Pizza al taglio', desc: 'Margherita. Ridà 50 di vita.', kind: 'eat', heal: 50, stamina: 0, max: 3, price: 4 },
  { id: 'mela', name: 'Mela', desc: 'Ridà 15 di vita.', kind: 'eat', heal: 15, stamina: 10, max: 6, price: 1 },
  { id: 'acqua', name: 'Acqua', desc: 'Stamina piena.', kind: 'drink', heal: 0, stamina: 100, max: 5, price: 1 },
  { id: 'caffe', name: 'Caffè', desc: 'Stamina piena e scatto senza fatica per 30 secondi.', kind: 'drink', heal: 0, stamina: 100, boost: 30, max: 4, price: 1 },
  { id: 'birra', name: 'Birra', desc: 'Ridà 10 di vita e 30 di stamina.', kind: 'drink', heal: 10, stamina: 30, max: 6, price: 4 },
  { id: 'sigarette', name: 'Sigarette', desc: 'Una sigaretta e un momento di calma.', kind: 'smoke', heal: 0, stamina: 0, max: 40, price: 6, pack: 20 },
  { id: 'cornetto', name: 'Cornetto', desc: 'Alla crema. Ridà 20 di vita.', kind: 'eat', heal: 20, stamina: 10, max: 5, price: 2 },
  { id: 'tramezzino', name: 'Tramezzino', desc: 'Tonno e uova. Ridà 25 di vita.', kind: 'eat', heal: 25, stamina: 0, max: 5, price: 3 },
  { id: 'cicchetto', name: 'Cicchetto', desc: 'Baccalà mantecato. Ridà 20 di vita e 10 di stamina.', kind: 'eat', heal: 20, stamina: 10, max: 6, price: 3 },
  { id: 'bigoli', name: 'Bigoli in salsa', desc: 'Cipolla e acciughe. Ridà 80 di vita.', kind: 'eat', heal: 80, stamina: 20, max: 2, price: 12 },
  { id: 'tiramisu', name: 'Tiramisù', desc: 'Ridà 40 di vita e 40 di stamina.', kind: 'eat', heal: 40, stamina: 40, max: 3, price: 6 },
  { id: 'banana', name: 'Banana', desc: 'Ridà 15 di vita e 20 di stamina.', kind: 'eat', heal: 15, stamina: 20, max: 6, price: 1 },
  { id: 'gelato', name: 'Gelato', desc: 'Fragola. Ridà 20 di vita e 20 di stamina.', kind: 'eat', heal: 20, stamina: 20, max: 3, price: 3 },
  { id: 'patatine', name: 'Patatine', desc: 'Ridà 15 di vita.', kind: 'eat', heal: 15, stamina: 0, max: 6, price: 2 },
  { id: 'cioccolata', name: 'Barretta di cioccolata', desc: 'Ridà 10 di vita e 40 di stamina.', kind: 'eat', heal: 10, stamina: 40, max: 6, price: 2 },
  { id: 'bibita', name: 'Chinotto', desc: 'In lattina. Ridà 60 di stamina.', kind: 'drink', heal: 0, stamina: 60, max: 6, price: 2 },
  { id: 'energetica', name: 'Bibita energetica', desc: 'Stamina piena e scatto senza fatica per 60 secondi.', kind: 'drink', heal: 0, stamina: 100, boost: 60, max: 4, price: 4 },
  { id: 'spritz', name: 'Spritz', desc: 'Con l\'oliva. Ridà 15 di vita e 40 di stamina.', kind: 'drink', heal: 15, stamina: 40, max: 4, price: 5 },
  { id: 'cerotti', name: 'Cerotti', desc: 'Ridà 30 di vita.', kind: 'cure', heal: 30, stamina: 0, max: 6, price: 6 },
  { id: 'medikit', name: 'Kit di pronto soccorso', desc: 'Vita piena.', kind: 'cure', heal: 100, stamina: 0, max: 3, price: 35 },
  { id: 'vitamine', name: 'Integratore', desc: 'Stamina piena e scatto senza fatica per 90 secondi.', kind: 'drink', heal: 0, stamina: 100, boost: 90, max: 4, price: 12 },
  { id: 'sigaro', name: 'Sigaro', desc: 'Lungo e puzzolente.', kind: 'smoke', heal: 0, stamina: 0, max: 5, price: 5 },
  ...PUFFS.map(([id, n, tint, d]): Item => ({ id: 'puff-' + id, name: `Puff ${n}`, desc: `${d}.`, kind: 'vape', heal: 0, stamina: 0, max: 40, price: 8, pack: 20, tint })),
];
/** cosa si compra in ogni tipo di negozio, in reparti */
const DRINKS = ['acqua', 'bibita', 'energetica'], SNACKS = ['patatine', 'cioccolata'];
export const GROCERY: Record<string, { n: string; ids: string[] }[]> = {
  bar: [{ n: 'Da mangiare', ids: ['cornetto', 'tramezzino', 'panino', ...SNACKS] }, { n: 'Da bere', ids: ['caffe', 'spritz', 'birra', 'acqua', 'bibita'] }],
  ristorante: [{ n: 'Da mangiare', ids: ['cicchetto', 'pizza', 'bigoli', 'tiramisu'] }, { n: 'Da bere', ids: ['acqua', 'birra', 'spritz', 'caffe'] }],
  alimentari: [{ n: 'Da mangiare', ids: ['mela', 'banana', 'panino', 'gelato', ...SNACKS] }, { n: 'Da bere', ids: [...DRINKS, 'birra'] }, { n: 'Pronto soccorso', ids: ['cerotti'] }],
  farmacia: [{ n: 'Cura e integratori', ids: ['cerotti', 'medikit', 'vitamine', 'acqua'] }],
  tabacchi: [{ n: 'Puff', ids: PUFFS.map(([id]) => 'puff-' + id) }, { n: 'Sigarette e sigari', ids: ['sigarette', 'sigaro'] }, { n: 'Bibite e merende', ids: [...DRINKS, ...SNACKS] }],
  distributore: [{ n: 'Bibite e merende', ids: [...DRINKS, ...SNACKS] }],
  negozio: [{ n: 'Bibite e merende', ids: [...DRINKS, ...SNACKS] }],
};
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

const cyl = (r0: number, r1: number, h: number, y: number, c: number, n = 12) => col(new THREE.CylinderGeometry(r0, r1, h, n).translate(0, y, 0), c);
const bx = (w: number, h: number, d: number, y: number, c: number, x = 0, z = 0) => col(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
const ball = (r: number, y: number, c: number, x = 0, z = 0) => col(new THREE.SphereGeometry(r, 10, 7).translate(x, y, z), c);
Object.assign(MODELS, {
  cornetto: () => mergeGeometries([-2, -1, 0, 1, 2].map((i) => col(new THREE.SphereGeometry(0.03 - Math.abs(i) * 0.006, 10, 7).translate(i * 0.027, -Math.abs(i) * 0.008, 0), i % 2 ? 0xd08a3a : 0xe0a050)))!,
  tramezzino: () => mergeGeometries([0, 1, 2].map((i) => col(new THREE.CylinderGeometry(0.075, 0.075, i === 1 ? 0.022 : 0.013, 3).translate(0, i * 0.018, 0), i === 1 ? 0xe8a0a0 : 0xf6efdc)))!,
  cicchetto: () => mergeGeometries([bx(0.075, 0.014, 0.045, 0, 0xc98a48), ball(0.022, 0.018, 0xf4efe2, -0.012), ball(0.02, 0.018, 0xf4efe2, 0.014), cyl(0.002, 0.002, 0.06, 0.04, 0xd8b070, 5)])!,
  bigoli: () => mergeGeometries([cyl(0.06, 0.045, 0.06, 0.03, 0xf2f0ea, 16), cyl(0.056, 0.056, 0.01, 0.06, 0xd9a860, 16), ball(0.02, 0.066, 0x8a4a2a, 0.01, 0.01), cyl(0.003, 0.003, 0.12, 0.1, 0xb8bcc2, 5)])!,
  tiramisu: () => mergeGeometries([bx(0.07, 0.02, 0.055, 0, 0x8a5a34), bx(0.07, 0.014, 0.055, 0.017, 0xf4ead2), bx(0.07, 0.016, 0.055, 0.032, 0x8a5a34), bx(0.07, 0.012, 0.055, 0.046, 0xf4ead2), bx(0.072, 0.004, 0.057, 0.054, 0x4a2a18)])!,
  banana: () => mergeGeometries([col(new THREE.TorusGeometry(0.07, 0.016, 8, 12, 1.9).rotateZ(-2.5).translate(0, 0.06, 0), 0xf2cf30), ball(0.008, 0.02, 0x4a3018, -0.056)])!,
  gelato: () => mergeGeometries([cyl(0.028, 0.004, 0.09, 0, 0xd9a35c), ball(0.034, 0.06, 0xf08aa8), ball(0.026, 0.098, 0xf7ecd2)])!,
  patatine: () => mergeGeometries([bx(0.1, 0.13, 0.028, 0.04, 0xe0a81c), bx(0.102, 0.045, 0.03, 0.04, 0xc8301c), bx(0.104, 0.008, 0.012, 0.108, 0xd9dce0), bx(0.104, 0.008, 0.012, -0.028, 0xd9dce0)])!,
  cioccolata: () => mergeGeometries([bx(0.03, 0.09, 0.012, 0.01, 0xb01c30), bx(0.026, 0.04, 0.01, 0.07, 0x4a2814), bx(0.031, 0.006, 0.013, 0.054, 0xd9dce0)])!,
  bibita: () => mergeGeometries([cyl(0.031, 0.031, 0.1, 0.04, 0x3a1a10, 14), cyl(0.0315, 0.0315, 0.035, 0.04, 0xf0b52a, 14), cyl(0.026, 0.031, 0.01, 0.095, 0xc8ccd0, 14)])!,
  energetica: () => mergeGeometries([cyl(0.026, 0.026, 0.13, 0.05, 0x12161c, 14), cyl(0.0265, 0.0265, 0.05, 0.05, 0x3ddc5a, 14), cyl(0.022, 0.026, 0.01, 0.12, 0xc8ccd0, 14)])!,
  spritz: () => mergeGeometries([cyl(0.042, 0.03, 0.07, 0.1, 0xff6a1a, 14), cyl(0.0435, 0.042, 0.02, 0.145, 0xf6d8c0, 14), cyl(0.004, 0.004, 0.06, 0.035, 0xe6eef2, 6), cyl(0.032, 0.032, 0.005, 0.004, 0xe6eef2, 14), ball(0.011, 0.155, 0x6a8a2a, 0.012), cyl(0.0035, 0.0035, 0.12, 0.17, 0xd01c4a, 5)])!,
  cerotti: () => mergeGeometries([bx(0.085, 0.055, 0.02, 0.02, 0xf4f4f0), bx(0.05, 0.016, 0.022, 0.02, 0xe0a878), bx(0.016, 0.016, 0.024, 0.02, 0xf2d8c0)])!,
  medikit: () => mergeGeometries([bx(0.17, 0.12, 0.06, 0.02, 0xc8201c), bx(0.06, 0.02, 0.063, 0.02, 0xffffff), bx(0.02, 0.06, 0.063, 0.02, 0xffffff), bx(0.06, 0.015, 0.02, 0.09, 0x2a2c30)])!,
  vitamine: () => mergeGeometries([cyl(0.028, 0.028, 0.075, 0.03, 0xf08a1c, 14), cyl(0.0285, 0.0285, 0.035, 0.03, 0xffffff, 14), cyl(0.03, 0.03, 0.02, 0.077, 0xf4f4f0, 14)])!,
  sigaro: () => mergeGeometries([col(new THREE.CylinderGeometry(0.0075, 0.009, 0.1, 8).rotateZ(Math.PI / 2).translate(0.03, 0, 0), 0x5a3218), col(new THREE.CylinderGeometry(0.0095, 0.0095, 0.01, 8).rotateZ(Math.PI / 2).translate(0, 0, 0), 0xd0a030)])!,
  // puff: corpo del colore del gusto che sfuma in chiaro, spia e bocchino
  ...Object.fromEntries(PUFFS.map(([id, , c]) => ['puff-' + id, () => {
    const k = new THREE.Color(c), pale = k.clone().lerp(new THREE.Color(0xffffff), 0.45).getHex(), mid = k.clone().lerp(new THREE.Color(0xffffff), 0.2).getHex();
    const pill = (y: number, h: number, q: number, w = 1) => col(new THREE.CylinderGeometry(0.0155 * w, 0.0155 * w, h, 16).scale(1, 1, 0.62).translate(0, y, 0), q);
    return mergeGeometries([pill(0.0, 0.03, c), pill(0.028, 0.026, mid), pill(0.053, 0.024, pale), pill(0.067, 0.004, 0x1a1b1f, 1.02), col(new THREE.CylinderGeometry(0.006, 0.0105, 0.022, 12).scale(1, 1, 0.6).translate(0, 0.08, 0), 0x1a1b1f), pill(-0.017, 0.004, 0x1a1b1f, 1.02)])!;
  }])),
} satisfies typeof MODELS);

const TIME = { eat: 1.8, drink: 1.8, smoke: 9, vape: 4.2, cure: 2.4 };

const POOL = 150, GREY = 0xd8dce0;
export class Items {
  readonly counts = new Map<string, number>();
  /** oggetto in mano (null = niente) */
  current: string | null = null;
  readonly fx = new THREE.Group();
  /** quanto la mano è alla bocca (0..1), per la posa di Santiago */
  arm = 0;
  /** stamina che non cala ancora per questi secondi (caffè) */
  boost = 0;
  private use: { item: Item; t: number; done?: () => void } | null = null;
  private meshes = new Map<string, THREE.Mesh>();
  private ember: THREE.Sprite;
  private smoke: THREE.Points;
  private sPos = new Float32Array(POOL * 3);
  private sVel = new Float32Array(POOL * 3);
  private sLife = new Float32Array(POOL);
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

  /** consumato al bar: non viene dalle tasche */
  serve(id: string, done: () => void) { this.current = null; this.use = { item: itemById(id), t: 0, done }; }
  /** lascia quello che ha in mano */
  drop() { if (this.use?.done) this.use = null; }

  /** comincia a usare l'oggetto in mano */
  start() {
    if (this.use || !this.current || this.count(this.current) <= 0) return false;
    this.use = { item: itemById(this.current), t: 0 };
    const it = this.use.item; (this.smoke.material as THREE.PointsMaterial).color.set(GREY); if (it.tint) (this.smoke.material as THREE.PointsMaterial).color.lerp(new THREE.Color(it.tint), 0.22);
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
    for (let i = 0; i < POOL; i++) {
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
      } else if (it.kind === 'vape') {
        // un tiro lungo, poi una nuvola che esce dalla bocca
        const k = u.t / T; target = k > 0.08 && k < 0.5 ? 1 : 0;
        if (k > 0.56 && k < 0.8) this.puff(head, heading, 1);
      } else if (it.kind === 'cure') target = 0.35;
      else target = u.t > 0.2 && u.t < T - 0.3 ? 1 : 0;
      if (u.t >= T) {
        const done = u.done; this.use = null;
        apply(it.heal, it.stamina, it.boost ?? 0);
        if (it.boost) this.boost = it.boost;
        if (done) done(); else this.add(it.id, -1);
      }
    }
    this.arm += (target - this.arm) * Math.min(1, dt * 7);
    if (!id || !visible) return;
    const m = this.meshes.get(id)!;
    hand.getWorldPosition(m.position);
    hand.getWorldQuaternion(m.quaternion);
    m.translateY(0.06); m.translateZ(0.03);
    if (itemById(id).kind === 'smoke' && this.use) {
      this.ember.visible = true;
      this.ember.position.copy(m.localToWorld(new THREE.Vector3(id === 'sigaro' ? 0.08 : 0.06, 0, 0)));
      this.lastTip.copy(this.ember.position);
      (this.ember.material as THREE.SpriteMaterial).opacity = 0.6 + this.arm * 0.4;
    }
  }
  private lastTip = new THREE.Vector3();
  /** fumo dalla brace (head null) o dalla bocca */
  private puff(head: THREE.Object3D | null, heading: number, n: number) {
    const from = head ? head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(Math.sin(heading) * 0.12, 0.05, Math.cos(heading) * 0.12)) : this.lastTip;
    for (let k = 0; k < n * 3; k++) {
      const i = this.sNext; this.sNext = (this.sNext + 1) % POOL;
      this.sPos.set([from.x, from.y, from.z], i * 3);
      const out = head ? 0.5 : 0.05;
      this.sVel.set([Math.sin(heading) * out + (Math.random() - 0.5) * 0.1, 0.18 + Math.random() * 0.12, Math.cos(heading) * out + (Math.random() - 0.5) * 0.1], i * 3);
      this.sLife[i] = 1.2 + Math.random();
    }
  }
}
