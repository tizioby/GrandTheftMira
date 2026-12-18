// Guardaroba di Santiago: capelli e barba (hair.glb, appesi all'osso Head) e vestiti.
// I vestiti sono gusci ricavati dal corpo: gli stessi vertici spinti in fuori lungo la normale, con gli stessi pesi
// dello scheletro (quindi seguono le animazioni). Ogni capo dice quali zone copre; l'orlo è una linea morbida
// (attributo "cover" tagliato a 0.5 nello shader). Il corpo sotto i vestiti non si disegna.
// Sopra il guscio, i dettagli in rilievo di ogni capo (clothes.ts: orli spessi, colletti, cappuccio, cerniere, tasche,
// cinture, lacci, suole) finiscono nella stessa geometria: una draw call per capo.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Detail, hemLines, type Ctx, type Hit } from './garments';
import { DETAILS } from './clothes';

export interface Look {
  hair: string; hairColor: string; beard: boolean;
  top: string; topColor: string; legs: string; legsColor: string; shoes: string; shoesColor: string;
}
type Item = { id: string; name: string };
export const HAIRS: Item[] = [
  { id: 'Hair_SimpleParted', name: 'Riga di lato' }, { id: 'Hair_Buzzed', name: 'Rasati' }, { id: 'Hair_BuzzedFemale', name: 'Cortissimi' },
  { id: 'Hair_Long', name: 'Lunghi' }, { id: 'Hair_Buns', name: 'Codini' }, { id: 'none', name: 'Calvo' },
];
export const TOPS: Item[] = [
  { id: 'tshirt', name: 'Maglietta' }, { id: 'polo', name: 'Polo' }, { id: 'shirt', name: 'Camicia' }, { id: 'tank', name: 'Canottiera' },
  { id: 'hoodie', name: 'Felpa' }, { id: 'tracktop', name: 'Giacca tuta' }, { id: 'jacket', name: 'Bomber' }, { id: 'leather', name: 'Chiodo' },
  { id: 'none', name: 'Nudo' },
];
export const LEGS: Item[] = [
  { id: 'jeans', name: 'Jeans' }, { id: 'cargo', name: 'Cargo' }, { id: 'chino', name: 'Chino' }, { id: 'track', name: 'Tuta' },
  { id: 'shorts', name: 'Bermuda' }, { id: 'none', name: 'Boxer' },
];
export const SHOES: Item[] = [
  { id: 'sneakers', name: 'Ginnastica' }, { id: 'hightop', name: 'Alte' }, { id: 'boots', name: 'Stivaletti' }, { id: 'dress', name: 'Eleganti' },
  { id: 'none', name: 'Scalzo' },
];
export const COLORS = {
  hair: ['#2a1d14', '#4a3222', '#7a5434', '#c9a46a', '#1a1a1a', '#8c2f22', '#d7d7d7'],
  top: ['#f2f2f2', '#1e1f23', '#7d8794', '#1f3a5f', '#7a1f2b', '#2f4b2f', '#d9a441', '#ff3d81', '#c8b28a', '#5a3a2a'],
  legs: ['#2d4766', '#1d2a3c', '#1b1b1d', '#6b6f75', '#b9a27f', '#3c4a30', '#8a6b4a', '#e8e4da'],
  shoes: ['#f4f4f4', '#151515', '#7b4a2a', '#c8102e', '#2563eb', '#4a2e1c', '#7d8794'],
};
export const DEFAULT_LOOK: Look = {
  hair: 'Hair_SimpleParted', hairColor: '#4a3222', beard: false,
  top: 'hoodie', topColor: '#1e1f23', legs: 'jeans', legsColor: '#2d4766', shoes: 'sneakers', shoesColor: '#f4f4f4',
};

// ---------- capi: zone coperte ----------
type Part = 'torso' | 'neck' | 'head' | 'arm' | 'leg';
interface V { y: number; x: number; part: Part; s: number } // s: lungo l'arto (braccio: spalla 0, gomito 1, polso 2; gamba: anca 0, ginocchio 1, caviglia 2)
interface Spec {
  slot: 'top' | 'legs' | 'shoes'; offset: number; fabric: Fabric; rough: number;
  /** margine dentro al capo, in metri: > 0 coperto, < 0 scoperto */
  inside(v: V, r: Ref): number;
  band?: number; // altezza della costina sugli orli (felpa, tuta)
  stripe?: boolean;
  /** maglia infilata nei pantaloni (la camicia): non passa sopra la vita */
  tucked?: boolean;
  /** passate di ammorbidimento: la stoffa non ricalca i muscoli */
  smooth: number;
}
interface Ref { hem: number; waist: number; neck: number; arm: number; leg: number; ground: number }
const ARM_UNIT = 0.26, LEG_UNIT = 0.43;
// busto tra orlo e collo; sulle gambe solo la parte alta delle anche, mai tra le cosce
const torsoBand = (v: V, r: Ref, hem: number, neckUp: number) => Math.min(v.y - hem, r.neck + neckUp - v.y, v.part === 'leg' ? -1 : 1);
const SPECS: Record<string, Spec> = {
  tshirt: { slot: 'top', smooth: 4, offset: 0.019, fabric: 'jersey', rough: 0.9, inside: (v, r) => {
    if (v.part === 'head' || v.part === 'neck') return -1;
    if (v.part === 'arm') return (0.42 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem + 0.02, -0.012);
  } },
  tank: { slot: 'top', smooth: 4, offset: 0.019, fabric: 'jersey', rough: 0.9, inside: (v, r) => {
    if (v.part === 'head' || v.part === 'neck') return -1;
    const strap = 0.15 - Math.abs(v.x);
    if (v.part === 'arm') return Math.min((-0.45 - v.s) * ARM_UNIT, strap);
    return Math.min(torsoBand(v, r, r.hem + 0.02, -0.05), v.y > r.neck - 0.17 ? strap : 1);
  } },
  polo: { slot: 'top', smooth: 4, offset: 0.019, fabric: 'jersey', rough: 0.85, inside: (v, r) => {
    if (v.part === 'head' || v.part === 'neck') return -1;
    if (v.part === 'arm') return (0.4 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem + 0.02, -0.008);
  } },
  shirt: { slot: 'top', smooth: 6, offset: 0.013, fabric: 'twill', rough: 0.8, tucked: true, inside: (v, r) => {
    if (v.part === 'head') return -1;
    if (v.part === 'arm') return (1.9 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.waist - 0.006, -0.004);
  } },
  tracktop: { slot: 'top', smooth: 7, offset: 0.022, fabric: 'nylon', rough: 0.6, inside: (v, r) => {
    if (v.part === 'head') return -1;
    if (v.part === 'arm') return (1.92 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem, 0.045);
  } },
  leather: { slot: 'top', smooth: 9, offset: 0.03, fabric: 'leather', rough: 0.38, inside: (v, r) => {
    if (v.part === 'head') return -1;
    if (v.part === 'arm') return (1.9 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem + 0.02, 0.035);
  } },
  hoodie: { slot: 'top', smooth: 8, offset: 0.024, fabric: 'fleece', rough: 0.95, band: 0.05, inside: (v, r) => {
    if (v.part === 'head') return -1;
    if (v.part === 'arm') return (1.94 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem - 0.005, 0.035);
  } },
  jacket: { slot: 'top', smooth: 9, offset: 0.032, fabric: 'nylon', rough: 0.55, band: 0.035, inside: (v, r) => {
    if (v.part === 'head') return -1;
    if (v.part === 'arm') return (1.9 - v.s) * ARM_UNIT;
    return torsoBand(v, r, r.hem + 0.01, 0.05);
  } },
  jeans: { slot: 'legs', smooth: 7, offset: 0.015, fabric: 'denim', rough: 0.95, inside: (v, r) => {
    if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
    const top = r.waist - v.y;
    return v.part === 'leg' ? Math.min(top, (1.93 - v.s) * LEG_UNIT) : top;
  } },
  track: { slot: 'legs', smooth: 8, offset: 0.018, fabric: 'fleece', rough: 0.9, band: 0.05, stripe: true, inside: (v, r) => {
    if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
    const top = r.waist + 0.01 - v.y;
    return v.part === 'leg' ? Math.min(top, (1.95 - v.s) * LEG_UNIT) : top;
  } },
  cargo: { slot: 'legs', smooth: 8, offset: 0.019, fabric: 'twill', rough: 0.92, inside: (v, r) => {
    if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
    const top = r.waist - v.y;
    return v.part === 'leg' ? Math.min(top, (1.9 - v.s) * LEG_UNIT) : top;
  } },
  chino: { slot: 'legs', smooth: 7, offset: 0.014, fabric: 'twill', rough: 0.9, inside: (v, r) => {
    if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
    const top = r.waist - v.y;
    return v.part === 'leg' ? Math.min(top, (1.9 - v.s) * LEG_UNIT) : top;
  } },
  shorts: { slot: 'legs', smooth: 7, offset: 0.016, fabric: 'twill', rough: 0.9, inside: (v, r) => {
    if (v.part === 'arm' || v.part === 'head' || v.part === 'neck') return -1;
    const top = r.waist - v.y;
    return v.part === 'leg' ? Math.min(top, (0.78 - v.s) * LEG_UNIT) : top;
  } },
  sneakers: { slot: 'shoes', smooth: 3, offset: 0.02, fabric: 'mesh', rough: 0.7, inside: (v) => v.part === 'leg' ? (v.s - 1.9) * LEG_UNIT : -1 },
  hightop: { slot: 'shoes', smooth: 3, offset: 0.021, fabric: 'twill', rough: 0.8, inside: (v) => v.part === 'leg' ? (v.s - 1.7) * LEG_UNIT : -1 },
  boots: { slot: 'shoes', smooth: 3, offset: 0.022, fabric: 'leather', rough: 0.45, inside: (v) => v.part === 'leg' ? (v.s - 1.62) * LEG_UNIT : -1 },
  dress: { slot: 'shoes', smooth: 3, offset: 0.012, fabric: 'leather', rough: 0.28, inside: (v) => v.part === 'leg' ? (v.s - 1.91) * LEG_UNIT : -1 },
};
const SOFT = 0.012; // larghezza della sfumatura dell'orlo in metri

// ---------- stoffe disegnate al volo (grigi, il colore lo dà il materiale) ----------
type Fabric = 'jersey' | 'fleece' | 'nylon' | 'denim' | 'twill' | 'mesh' | 'leather';
const fabricCache = new Map<Fabric, THREE.CanvasTexture>();
function fabricTex(kind: Fabric) {
  const hit = fabricCache.get(kind);
  if (hit) return hit;
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  let seed = kind.length * 977;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const n = rnd();
    let v = 0.92 + (n - 0.5) * 0.08;
    if (kind === 'jersey') v += Math.sin(x * Math.PI * 0.5) * 0.04;
    if (kind === 'fleece') v += (n - 0.5) * 0.1;
    if (kind === 'denim') v = 0.78 + (((x + y) % 4) < 2 ? 0.16 : 0) + (n - 0.5) * 0.18 + (rnd() < 0.02 ? 0.15 : 0);
    if (kind === 'twill') v = 0.86 + (((x + y) % 6) < 3 ? 0.08 : 0) + (n - 0.5) * 0.06;
    if (kind === 'mesh') v = 0.85 + ((x % 4 < 2) !== (y % 4 < 2) ? 0.12 : 0) + (n - 0.5) * 0.04;
    if (kind === 'leather') v = 0.85 + (n - 0.5) * 0.2 * (rnd() < 0.3 ? 1 : 0.3);
    if (kind === 'nylon') v = 0.95 + (y % 16 === 0 ? -0.12 : 0) + (n - 0.5) * 0.03;
    const b = Math.max(0, Math.min(255, v * 255));
    const i = (y * N + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = b;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  fabricCache.set(kind, t);
  return t;
}

function garmentMaterial(spec: Spec, color: string) {
  const m = new THREE.MeshStandardMaterial({ color, map: fabricTex(spec.fabric), roughness: spec.rough, metalness: 0 });
  m.map!.repeat.set(26, 26);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 garb;\nattribute vec4 dcol;\nvarying vec4 vGarb;\nvarying vec4 vDcol;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvGarb = garb;\nvDcol = dcol;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vGarb;\nvarying vec4 vDcol;')
      // garb: x copertura, y costina sull'orlo, z striscia laterale, w suola
      .replace('#include <map_fragment>', `
        if (vGarb.x < 0.5) discard;
        #include <map_fragment>
        float rib = step(0.5, fract(vMapUv.x * 3.0));
        diffuseColor.rgb *= mix(1.0, 0.8 + 0.12 * rib, vGarb.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92), vGarb.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.89, 0.86), vGarb.w);
        // dettagli: dcol.w 0 = colore del capo per un fattore, 1 = colore proprio, 2 = metallo
        if (vDcol.w < 0.5) diffuseColor.rgb *= vDcol.rgb;
        else if (vDcol.w < 1.5) diffuseColor.rgb = vDcol.rgb * (0.9 + 0.12 * sampledDiffuseColor.r);
        else diffuseColor.rgb = vDcol.rgb;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vDcol.w > 1.5) roughnessFactor = 0.3;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vDcol.w > 1.5) metalnessFactor = 1.0;');
  };
  m.customProgramCacheKey = () => 'garment';
  return m;
}

// ---------- il guardaroba ----------
export class Wardrobe {
  look: Look = { ...DEFAULT_LOOK };
  private body!: THREE.SkinnedMesh;
  private fullIndex!: THREE.BufferAttribute;
  private rest!: Float32Array; // posizioni di riposo (spazio del corpo)
  private normals!: Float32Array; // normali saldate sulle cuciture delle UV
  private weld!: Int32Array; // vertice → rappresentante della stessa posizione
  private nbr: number[][] = []; // vicini (sui rappresentanti)
  private verts: V[] = [];
  private ref!: Ref;
  private bonePos = new Map<string, THREE.Vector3>(); // ossa nella posa di riposo (spazio del corpo)
  private front = 1; // verso dove guarda Santiago lungo z
  private skeleton!: THREE.Skeleton;
  private bindMatrix = new THREE.Matrix4(); // del corpo nella posa di riposo (spazio del modello)
  private head!: THREE.Bone;
  private headRestInv = new THREE.Matrix4();
  private hairModels = new Map<string, THREE.Mesh>();
  private worn = new Map<string, THREE.SkinnedMesh>();
  private hairWorn: THREE.Object3D[] = [];
  private hairMats = new Map<THREE.Material, THREE.MeshStandardMaterial>();

  /** persist: look salvato (Santiago); hairOffset: spostamento dei capelli (fatti per la testa di Santiago) */
  async init(model: THREE.Object3D, hairUrl: string, opts: { persist?: boolean; hairOffset?: THREE.Vector3; hemLift?: number } = {}) {
    this.persist = opts.persist ?? true;
    if (this.persist) try { Object.assign(this.look, JSON.parse(localStorage.getItem('gtm-look') ?? '{}')); } catch { /* look salvato rovinato */ }
    model.updateMatrixWorld(true);
    model.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh && (!this.body || s.geometry.getAttribute('position').count > this.body.geometry.getAttribute('position').count)) this.body = s; });
    const body = this.body, geo = body.geometry;
    this.fullIndex = geo.getIndex()!.clone();
    const bones = body.skeleton.bones;
    const bone = (n: string) => bones.find((b) => b.name === n)!;
    this.head = bone('Head');
    // posa di riposo: è quella del file finché non parte un'animazione
    const toBody = body.matrixWorld.clone().invert();
    const bp = (n: string) => new THREE.Vector3().setFromMatrixPosition(bone(n).matrixWorld).applyMatrix4(toBody);
    this.headRestInv.copy(model.matrixWorld).invert().multiply(this.head.matrixWorld).invert();
    // scheletro dei gusci: inverse calcolate ora, sulla posa di riposo, nello spazio del corpo
    this.skeleton = new THREE.Skeleton(bones);
    this.skeleton.calculateInverses();
    this.bindMatrix.copy(body.matrixWorld);

    const pos = geo.getAttribute('position'), n = pos.count;
    const si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight');
    this.rest = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { body.getVertexPosition(i, v); v.toArray(this.rest, i * 3); }
    // normali saldate: stessa posizione → stessa normale, così il guscio non si apre sulle cuciture
    const idx = this.fullIndex.array;
    const key = (i: number) => `${Math.round(this.rest[i * 3] * 2000)},${Math.round(this.rest[i * 3 + 1] * 2000)},${Math.round(this.rest[i * 3 + 2] * 2000)}`;
    const acc = new Map<string, THREE.Vector3>();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let t = 0; t < idx.length; t += 3) {
      a.fromArray(this.rest, idx[t] * 3); b.fromArray(this.rest, idx[t + 1] * 3); c.fromArray(this.rest, idx[t + 2] * 3);
      const fn = b.sub(a).cross(c.sub(a));
      for (let k = 0; k < 3; k++) { const kk = key(idx[t + k]); (acc.get(kk) ?? acc.set(kk, new THREE.Vector3()).get(kk)!).add(fn); }
    }
    this.normals = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) acc.get(key(i))!.clone().normalize().toArray(this.normals, i * 3);
    // vertici saldati e vicini, per ammorbidire i gusci
    const rep = new Map<string, number>();
    this.weld = new Int32Array(n);
    for (let i = 0; i < n; i++) { const kk = key(i); if (!rep.has(kk)) rep.set(kk, i); this.weld[i] = rep.get(kk)!; }
    const sets = new Map<number, Set<number>>();
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
      const p = this.weld[idx[t + k]];
      const set = sets.get(p) ?? sets.set(p, new Set()).get(p)!;
      set.add(this.weld[idx[t + (k + 1) % 3]]); set.add(this.weld[idx[t + (k + 2) % 3]]);
    }
    for (let i = 0; i < n; i++) this.nbr[i] = this.weld[i] === i ? [...(sets.get(i) ?? [])] : [];

    // per ogni vertice: zona del corpo e posizione lungo l'arto
    const chain = (names: string[]) => names.map(bp);
    const arms = { l: chain(['clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'middle_01_l', 'middle_04_leaf_l']), r: chain(['clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'middle_01_r', 'middle_04_leaf_r']) };
    const legs = { l: chain(['thigh_l', 'calf_l', 'foot_l', 'ball_l', 'ball_leaf_l']), r: chain(['thigh_r', 'calf_r', 'foot_r', 'ball_r', 'ball_leaf_r']) };
    const along = (p: THREE.Vector3, pts: THREE.Vector3[], first: number) => {
      let best = Infinity, s = 0;
      const seg = new THREE.Line3(), q = new THREE.Vector3();
      for (let k = 0; k < pts.length - 1; k++) {
        seg.set(pts[k], pts[k + 1]);
        const t = seg.closestPointToPointParameter(p, true);
        const d = seg.at(t, q).distanceTo(p);
        if (d < best) { best = d; s = first + k + t; }
      }
      return s;
    };
    for (let i = 0; i < n; i++) {
      let top = 0, w = -1;
      for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > w) { w = sw.getComponent(i, k); top = si.getComponent(i, k); }
      const name = bones[top].name;
      v.fromArray(this.rest, i * 3);
      const side = name.endsWith('_l') ? 'l' : 'r';
      let part: Part = 'torso', s = 0;
      if (name === 'Head') part = 'head';
      else if (name === 'neck_01') part = 'neck';
      else if (/clavicle|arm|hand|index|middle|pinky|ring|thumb/.test(name)) { part = 'arm'; s = along(v, arms[side], -1); }
      else if (/thigh|calf|foot|ball/.test(name)) { part = 'leg'; s = along(v, legs[side], 0); }
      this.verts.push({ y: v.y, x: v.x, part, s });
    }
    for (const b of bones) this.bonePos.set(b.name, bp(b.name));
    this.front = Math.sign(bp('ball_l').z - bp('foot_l').z) || 1;
    const pelvis = bp('pelvis'), neck = bp('neck_01');
    let ground = Infinity;
    for (let i = 0; i < n; i++) ground = Math.min(ground, this.rest[i * 3 + 1]);
    this.ref = { hem: pelvis.y - 0.03 + (opts.hemLift ?? 0), waist: pelvis.y + 0.07, neck: neck.y, arm: 0, leg: 0, ground };

    // capelli
    const hair = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(hairUrl);
    hair.scene.updateMatrixWorld(true);
    hair.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // il nome del modello sta sul nodo genitore se GLTFLoader ha separato le primitive
      const id = /^(Hair|Eyebrows)_/.test(m.name) ? m.name : m.parent!.name;
      m.matrix.multiplyMatrices(this.headRestInv, m.matrixWorld);
      if (opts.hairOffset) m.matrix.premultiply(new THREE.Matrix4().makeTranslation(opts.hairOffset.clone().applyMatrix4(new THREE.Matrix4().extractRotation(this.headRestInv))));
      m.matrixAutoUpdate = false;
      m.castShadow = true;
      m.frustumCulled = false;
      this.hairModels.set(id, m);
    });
    if (this.persist) this.apply();
  }
  private persist = true;

  set(change: Partial<Look>) {
    Object.assign(this.look, change);
    if (this.persist) localStorage.setItem('gtm-look', JSON.stringify(this.look));
    this.apply();
  }

  // ---------- altri personaggi con lo stesso corpo (passanti) ----------
  private bodyIndexCache = new Map<string, number[]>();
  private bodyIndexAttr = new Map<string, THREE.BufferAttribute>();
  private matCache = new Map<string, THREE.Material>();
  private skinMats = new Map<string, THREE.Material>();
  /**
   * Veste un clone del modello (SkeletonUtils.clone): capelli, vestiti, pelle del colore dato.
   * Geometrie e materiali sono condivisi tra tutti i passanti con lo stesso capo o colore.
   */
  dress(model: THREE.Object3D, look: Look, skin: string) {
    let body: THREE.SkinnedMesh | null = null;
    model.traverse((o) => { const sm = o as THREE.SkinnedMesh; if (sm.isSkinnedMesh && (!body || sm.geometry.getAttribute('position').count > body.geometry.getAttribute('position').count)) body = sm; });
    const b = body as unknown as THREE.SkinnedMesh;
    const bones = b.skeleton.bones;
    const skeleton = new THREE.Skeleton(bones, this.skeleton.boneInverses);
    const head = bones.find((x) => x.name === 'Head')!;
    // sopracciglia del modello: del colore dei capelli
    model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.name === 'Eyebrows') m.material = this.tintedHair(m.material as THREE.MeshStandardMaterial, look.hairColor); });
    // capelli
    for (const id of [look.hair, look.beard ? 'Hair_Beard' : '']) {
      const src = this.hairModels.get(id);
      if (!src) continue;
      const m = new THREE.Mesh(src.geometry, this.tintedHair(src.material as THREE.MeshStandardMaterial, look.hairColor));
      m.matrix.copy(src.matrix); m.matrixAutoUpdate = false; m.frustumCulled = false;
      head.add(m);
    }
    // vestiti
    const key = `${look.top}|${look.legs}|${look.shoes}`;
    const covered = new Uint8Array(this.verts.length);
    for (const slot of ['legs', 'top', 'shoes'] as const) {
      const spec = SPECS[look[slot]];
      if (!spec) continue;
      const under = slot === 'top' && !spec.tucked ? SPECS[look.legs]?.offset ?? 0 : 0;
      const sh = this.shellGeo(spec, look[slot], under);
      for (let i = 0; i < covered.length; i++) covered[i] |= sh.covered[i];
      const mk = `${look[slot]}|${look[`${slot}Color`]}`;
      let mat = this.matCache.get(mk);
      if (!mat) this.matCache.set(mk, (mat = garmentMaterial(spec, look[`${slot}Color`])));
      const g = new THREE.SkinnedMesh(sh.geo, mat);
      g.bind(skeleton, this.bindMatrix);
      g.position.copy(b.position); g.quaternion.copy(b.quaternion); g.scale.copy(b.scale);
      g.frustumCulled = false;
      b.parent!.add(g);
    }
    let idx = this.bodyIndexCache.get(key);
    let idxAttr = this.bodyIndexAttr.get(key);
    if (!idx) {
      const full = this.fullIndex.array;
      idx = [];
      for (let t = 0; t < full.length; t += 3) if (!(covered[full[t]] && covered[full[t + 1]] && covered[full[t + 2]])) idx.push(full[t], full[t + 1], full[t + 2]);
      this.bodyIndexCache.set(key, idx);
    }
    const geo = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(this.body.geometry.attributes)) geo.setAttribute(n, a);
    // l'indice del corpo (senza le parti coperte) è condiviso da chi ha gli stessi vestiti: niente buffer nuovi a ogni passante
    if (!idxAttr) { idxAttr = this.verts.length > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1); this.bodyIndexAttr.set(key, idxAttr); }
    geo.setIndex(idxAttr);
    b.geometry = geo;
    let sm = this.skinMats.get(skin);
    if (!sm) {
      const m = (this.body.material as THREE.MeshStandardMaterial).clone();
      m.color.set(skin);
      this.skinMats.set(skin, (sm = m));
    }
    b.material = sm;
    b.frustumCulled = false;
  }
  private tintedHair(src: THREE.MeshStandardMaterial, color: string) {
    const k = `${src.uuid}|${color}`;
    let m = this.matCache.get(k);
    if (!m) {
      const h = src.clone();
      h.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.rgb = diffuse * (0.35 + 1.3 * dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11)));`);
      };
      h.customProgramCacheKey = () => 'hair-tint';
      h.side = THREE.DoubleSide;
      h.color.set(color);
      this.matCache.set(k, (m = h));
    }
    return m;
  }

  private apply() {
    // capelli e barba
    for (const h of this.hairWorn) h.removeFromParent();
    this.hairWorn = [];
    const hairColor = new THREE.Color(this.look.hairColor);
    for (const id of [this.look.hair, this.look.beard ? 'Hair_Beard' : '']) {
      const m = this.hairModels.get(id);
      if (!m) continue;
      m.userData.orig ??= m.material;
      m.material = this.hairMaterial(m.userData.orig, hairColor);
      this.head.add(m);
      this.hairWorn.push(m);
    }
    // vestiti
    for (const g of this.worn.values()) { g.removeFromParent(); (g.material as THREE.Material).dispose(); }
    this.worn.clear();
    const covered = new Uint8Array(this.verts.length);
    for (const slot of ['legs', 'top', 'shoes'] as const) {
      const spec = SPECS[this.look[slot]];
      if (!spec) continue;
      // la maglia passa sopra i pantaloni dove si sovrappongono
      const under = slot === 'top' && !spec.tucked ? SPECS[this.look.legs]?.offset ?? 0 : 0;
      const sh = this.shellGeo(spec, this.look[slot], under);
      for (let i = 0; i < covered.length; i++) covered[i] |= sh.covered[i];
      const g = new THREE.SkinnedMesh(sh.geo, garmentMaterial(spec, this.look[`${slot}Color`]));
      g.bind(this.skeleton, this.bindMatrix);
      g.position.copy(this.body.position); g.quaternion.copy(this.body.quaternion); g.scale.copy(this.body.scale);
      g.castShadow = true; g.frustumCulled = false; g.name = 'capo';
      this.body.parent!.add(g);
      this.worn.set(slot, g);
    }
    // corpo: via i triangoli tutti nascosti sotto i vestiti
    const full = this.fullIndex.array, keep: number[] = [];
    for (let t = 0; t < full.length; t += 3) if (!(covered[full[t]] && covered[full[t + 1]] && covered[full[t + 2]])) keep.push(full[t], full[t + 1], full[t + 2]);
    this.body.geometry.setIndex(keep);
  }

  /** contesto per le ricette dei dettagli: superficie del capo nella posa di riposo */
  private ctx(pos: Float32Array, nrm: Float32Array, idx: number[], cover: Float32Array): Ctx {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx.slice());
    geo.computeBoundingSphere();
    const probe = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const ray = new THREE.Raycaster();
    const tri = new THREE.Triangle(), bc = new THREE.Vector3();
    const bone = (name: string) => (this.bonePos.get(name) ?? new THREE.Vector3()).clone();
    const torsoBones = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'].map(bone).sort((a, b) => a.y - b.y);
    const chains = { leg: ['thigh', 'calf', 'foot', 'ball', 'ball_leaf'], arm: ['upperarm', 'lowerarm', 'hand', 'middle_01'] };
    const hems = hemLines(cover, pos, nrm, this.weld, idx);
    return {
      front: this.front,
      ref: this.ref,
      bone,
      hems,
      torso: (y) => {
        const t = torsoBones;
        if (y <= t[0].y) return t[0].clone().setY(y);
        for (let i = 0; i < t.length - 1; i++) if (y <= t[i + 1].y) return t[i].clone().lerp(t[i + 1], (y - t[i].y) / (t[i + 1].y - t[i].y));
        return t[t.length - 1].clone().setY(y);
      },
      limb: (side, kind, s) => {
        const pts = chains[kind].map((b) => bone(`${b}_${side}`));
        const k = THREE.MathUtils.clamp(Math.floor(s), 0, pts.length - 2);
        return pts[k].clone().lerp(pts[k + 1], s - k);
      },
      cast: (origin, dir): Hit | null => {
        ray.set(origin, dir.clone().normalize());
        ray.far = 0.6;
        const h = ray.intersectObject(probe, false)[0];
        if (!h?.face) return null;
        const { a, b, c } = h.face;
        tri.setFromAttributeAndIndices(geo.getAttribute('position') as THREE.BufferAttribute, a, b, c);
        tri.getBarycoord(h.point, bc);
        const n = new THREE.Vector3();
        for (const [v, w] of [[a, bc.x], [b, bc.y], [c, bc.z]]) n.x += nrm[v * 3] * w, n.y += nrm[v * 3 + 1] * w, n.z += nrm[v * 3 + 2] * w;
        n.normalize();
        if (n.dot(ray.ray.direction) < 0) n.negate();
        const vi = bc.x >= bc.y && bc.x >= bc.z ? a : bc.y >= bc.z ? b : c;
        return { p: h.point.clone(), n, vi };
      },
      covered: () => {
        const out: { p: THREE.Vector3; vi: number }[] = [];
        for (let i = 0; i < cover.length; i++) if (cover[i] >= 0.5 && this.weld[i] === i) out.push({ p: new THREE.Vector3().fromArray(pos, i * 3), vi: i });
        return out;
      },
    };
  }

  private hairMaterial(src: THREE.MeshStandardMaterial, color: THREE.Color) {
    let m = this.hairMats.get(src);
    if (!m) {
      m = src.clone();
      // la texture dà le ciocche, il colore lo sceglie il giocatore
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.rgb = diffuse * (0.35 + 1.3 * dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11)));`);
      };
      m.customProgramCacheKey = () => 'hair-tint';
      m.side = THREE.DoubleSide;
      this.hairMats.set(src, m);
    }
    m.color.copy(color);
    return m;
  }

  private shells = new Map<string, { geo: THREE.BufferGeometry; covered: Uint8Array }>();
  /** gusci da preparare in sottofondo, e quello in corso */
  private queue: { k: string; spec: Spec; id: string; under: number }[] = [];
  private work: { k: string; covered: Uint8Array; steps: Generator<void, THREE.BufferGeometry> } | null = null;
  /** chiavi dei gusci che servono a vestire `look` */
  private shellKeys(look: Look) {
    const out: { k: string; spec: Spec; id: string; under: number }[] = [];
    for (const slot of ['legs', 'top', 'shoes'] as const) {
      const spec = SPECS[look[slot]];
      if (!spec) continue;
      const under = slot === 'top' && !spec.tucked ? SPECS[look.legs]?.offset ?? 0 : 0;
      out.push({ k: `${look[slot]}|${under}`, spec, id: look[slot], under });
    }
    return out;
  }
  /** vero se i vestiti di `look` sono già pronti (vestire costa allora meno di un millisecondo) */
  ready(look: Look) { return this.shellKeys(look).every((s) => this.shells.has(s.k)); }
  /** mette in coda i gusci che mancano per `look` */
  prepare(look: Look) {
    for (const s of this.shellKeys(look)) if (!this.shells.has(s.k) && !this.queue.some((q) => q.k === s.k) && this.work?.k !== s.k) this.queue.push(s);
  }
  /** lavora sulla coda per al massimo `budget` millisecondi */
  warm(budget: number) {
    const end = performance.now() + budget;
    while (performance.now() < end) {
      if (!this.work) {
        const q = this.queue.shift();
        if (!q) return;
        if (this.shells.has(q.k)) continue;
        const covered = new Uint8Array(this.verts.length);
        this.work = { k: q.k, covered, steps: this.shellSteps(q.spec, q.id, covered, q.under) };
      }
      const r = this.work.steps.next();
      if (r.done) { this.shells.set(this.work.k, { geo: r.value, covered: this.work.covered }); this.work = null; }
    }
  }
  get warming() { return this.queue.length > 0 || this.work !== null; }
  /** guscio del capo con i suoi dettagli (in cache: il colore lo dà il materiale) */
  private shellGeo(spec: Spec, id: string, under: number) {
    const k = `${id}|${under}`;
    let sh = this.shells.get(k);
    if (!sh) {
      const covered = new Uint8Array(this.verts.length);
      this.shells.set(k, (sh = { geo: this.shell(spec, id, covered, under), covered }));
    }
    return sh;
  }

  private shell(spec: Spec, id: string, covered: Uint8Array, under: number) {
    const g = this.shellSteps(spec, id, covered, under);
    for (;;) { const r = g.next(); if (r.done) return r.value; }
  }

  /**
   * Il calcolo del guscio a pezzi: si ferma ogni tanto (yield) così si può fare in sottofondo
   * un po' a ogni fotogramma, senza scatti (prima un passante con vestiti nuovi bloccava il gioco per 20-60 ms).
   */
  private *shellSteps(spec: Spec, id: string, covered: Uint8Array, under: number): Generator<void, THREE.BufferGeometry> {
    const src = this.body.geometry, n = this.verts.length;
    const pos = new Float32Array(n * 3), garb = new Float32Array(n * 4), cover = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = this.verts[i];
      const m = spec.inside(v, this.ref);
      cover[i] = THREE.MathUtils.clamp(0.5 + m / (2 * SOFT), 0, 1);
      if (m > 0.025) covered[i] = 1;
      const nx = this.normals[i * 3], ny = this.normals[i * 3 + 1], nz = this.normals[i * 3 + 2];
      const off = spec.offset + under * (1 - THREE.MathUtils.smoothstep(v.y, this.ref.waist, this.ref.waist + 0.08));
      pos[i * 3] = this.rest[i * 3] + nx * off;
      pos[i * 3 + 1] = this.rest[i * 3 + 1] + ny * off;
      pos[i * 3 + 2] = this.rest[i * 3 + 2] + nz * off;
      garb[i * 4] = cover[i];
      garb[i * 4 + 1] = spec.band ? 1 - THREE.MathUtils.smoothstep(m, spec.band * 0.9, spec.band) : 0;
      // striscia della tuta sul fianco esterno della gamba
      garb[i * 4 + 2] = spec.stripe && v.part === 'leg' && v.s < 1.85 ? THREE.MathUtils.smoothstep(nx * Math.sign(v.x), 0.9, 0.95) : 0;
      if ((i & 1023) === 1023) yield;
    }
    // Taubin: passate alterne che lisciano senza far rimpicciolire il guscio
    const p0 = new Float32Array(pos), tmp = new Float32Array(pos.length);
    for (let it = 0; it < spec.smooth * 2; it++) {
      const f = it % 2 ? -0.53 : 0.5;
      tmp.set(p0);
      for (let i = 0; i < n; i++) {
        const nb = this.nbr[i];
        if (!nb.length) continue;
        for (let c = 0; c < 3; c++) {
          let m = 0;
          for (const j of nb) m += tmp[j * 3 + c];
          p0[i * 3 + c] = tmp[i * 3 + c] + f * (m / nb.length - tmp[i * 3 + c]);
        }
        if ((i & 1023) === 1023) yield;
      }
    }
    for (let i = 0; i < n; i++) { const r = this.weld[i]; pos[i * 3] = p0[r * 3]; pos[i * 3 + 1] = p0[r * 3 + 1]; pos[i * 3 + 2] = p0[r * 3 + 2]; }
    // le scarpe non scendono sotto il piano del piede: lì c'è la suola
    if (spec.slot === 'shoes') for (let i = 0; i < n; i++) pos[i * 3 + 1] = Math.max(pos[i * 3 + 1], this.ref.ground + 0.006);
    const full = this.fullIndex.array, idx: number[] = [];
    for (let t = 0; t < full.length; t += 3) if (cover[full[t]] >= 0.5 || cover[full[t + 1]] >= 0.5 || cover[full[t + 2]] >= 0.5) idx.push(full[t], full[t + 1], full[t + 2]);
    // normali saldate (niente linee di luce sulle cuciture)
    const nrm = new Float32Array(n * 3), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    for (let t = 0; t < full.length; t += 3) {
      va.fromArray(pos, full[t] * 3); vb.fromArray(pos, full[t + 1] * 3); vc.fromArray(pos, full[t + 2] * 3);
      const fn = vb.sub(va).cross(vc.sub(va));
      for (let k = 0; k < 3; k++) { const r = this.weld[full[t + k]] * 3; nrm[r] += fn.x; nrm[r + 1] += fn.y; nrm[r + 2] += fn.z; }
      if ((t & 4095) === 4095 - 2) yield;
    }
    yield;
    for (let i = 0; i < n; i++) { const r = this.weld[i] * 3; va.set(nrm[r], nrm[r + 1], nrm[r + 2]).normalize().toArray(nrm, i * 3); }

    // dettagli in rilievo del capo
    const d = new Detail();
    const recipe = DETAILS[id];
    if (recipe) recipe(d, this.ctx(pos, nrm, idx, cover));
    yield;
    const dn = d.count, tot = n + dn;
    const P = new Float32Array(tot * 3), N = new Float32Array(tot * 3), UV = new Float32Array(tot * 2), G = new Float32Array(tot * 4), D = new Float32Array(tot * 4);
    const sIdx = src.getAttribute('skinIndex'), sWgt = src.getAttribute('skinWeight'), sUv = src.getAttribute('uv');
    const SI = new (sIdx.array.constructor as Uint16ArrayConstructor)(tot * 4), SW = new (sWgt.array.constructor as Float32ArrayConstructor)(tot * 4);
    P.set(pos); N.set(nrm); G.set(garb); SI.set(sIdx.array as ArrayLike<number>); SW.set(sWgt.array as ArrayLike<number>);
    for (let i = 0; i < n; i++) { UV[i * 2] = sUv.getX(i); UV[i * 2 + 1] = sUv.getY(i); D.set([1, 1, 1, 0], i * 4); }
    if (dn) {
      const dN = d.normals();
      P.set(d.pos, n * 3); N.set(dN, n * 3); UV.set(d.uv, n * 2); D.set(d.col, n * 4);
      for (let i = 0; i < dn; i++) {
        const k = n + i, vi = d.vi[i];
        G[k * 4] = 1; G[k * 4 + 1] = d.rib[i];
        // valori grezzi: i pesi possono essere interi normalizzati
        for (let c = 0; c < 4; c++) { SI[k * 4 + c] = (sIdx.array as ArrayLike<number>)[vi * 4 + c]; SW[k * 4 + c] = (sWgt.array as ArrayLike<number>)[vi * 4 + c]; }
      }
      for (const t of d.idx) idx.push(t + n);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4, sWgt.normalized));
    geo.setAttribute('garb', new THREE.BufferAttribute(G, 4));
    geo.setAttribute('dcol', new THREE.BufferAttribute(D, 4));
    geo.setIndex(idx);
    return geo;
  }
}
