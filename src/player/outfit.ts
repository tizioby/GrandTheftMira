// Guardaroba di Santiago: capelli e barba (hair.glb, appesi all'osso Head) e vestiti.
// I vestiti sono gusci ricavati dal corpo: gli stessi vertici spinti in fuori lungo la normale, con gli stessi pesi
// dello scheletro (quindi seguono le animazioni). Ogni capo dice quali zone copre; l'orlo è una linea morbida
// (attributo "cover" tagliato a 0.5 nello shader). Il corpo sotto i vestiti non si disegna.
// Sopra il guscio, i dettagli in rilievo di ogni capo (clothes.ts: orli spessi, colletti, cappuccio, cerniere, tasche,
// cinture, lacci, suole) finiscono nella stessa geometria: una draw call per capo.
import * as THREE from 'three';
import { addLod, useLod } from '../world/lod';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SPECS, buildShell, shellSteps, type BodyData, type Fabric, type Part, type Ref, type ShellData, type Spec, type V } from './shellcore';
import { garment, shapeOf, type Garment } from './catalog';
import { patternShader } from './pattern';
import { hairUnder, headgear } from './headgear';

export interface Look {
  hair: string; hairColor: string; beard: boolean;
  top: string; topColor: string; legs: string; legsColor: string; shoes: string; shoesColor: string;
  /** cappello, viso (occhiali o maschera), schiena: solo Santiago */
  hat?: string; hatColor?: string; face?: string; faceColor?: string; back?: string; backColor?: string;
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


// ---------- stoffe disegnate al volo (grigi, il colore lo dà il materiale) ----------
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
    if (kind === 'knit') v = 0.74 + 0.22 * Math.abs(Math.sin(x * Math.PI / 8)) - (((y + (x % 8 < 4 ? x % 4 : 3 - (x % 4))) % 6) < 2 ? 0.1 : 0) + (n - 0.5) * 0.06;
    if (kind === 'corduroy') v = 0.72 + 0.26 * Math.abs(Math.sin(x * Math.PI / 8)) + (n - 0.5) * 0.08;
    if (kind === 'silk') v = 0.97 + (n - 0.5) * 0.02;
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

function garmentMaterial(spec: Spec, color: string, it?: Garment) {
  const m = new THREE.MeshStandardMaterial({ color, map: fabricTex(it?.fabric ?? spec.fabric), roughness: it?.rough ?? spec.rough, metalness: 0 });
  // falde e mantelli si vedono anche da dentro
  if (spec.bare || /coat|trench|robe|parka|gown|santa|kilt|blazer|tux/.test(it?.base ?? '')) m.side = THREE.DoubleSide;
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
        // FANTASIA
        // dettagli: dcol.w 0 = colore del capo per un fattore, 1 = colore proprio, 2 = metallo
        if (vDcol.w < 0.5) diffuseColor.rgb *= vDcol.rgb;
        else if (vDcol.w < 1.5) diffuseColor.rgb = vDcol.rgb * (0.9 + 0.12 * sampledDiffuseColor.r);
        else diffuseColor.rgb = vDcol.rgb;
        // COLORI`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vDcol.w > 1.5 && vDcol.w < 2.5) roughnessFactor = 0.3;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vDcol.w > 1.5 && vDcol.w < 2.5) metalnessFactor = 1.0;');
    if (it) patternShader(sh, it);
  };
  m.customProgramCacheKey = () => (it ? 'garment-fantasia' : 'garment');
  return m;
}

// ---------- il guardaroba ----------
/**
 * spazio che una maglia lascia ai pantaloni sotto: due misure sole (i pantaloni differiscono di pochi millimetri),
 * così i gusci da calcolare sono meno della metà
 */
const legRoom = (look: Look) => { const o = SPECS[shapeOf('legs', look.legs)]?.offset ?? 0; return o === 0 ? 0 : o <= 0.016 ? 0.016 : 0.019; };

/** maglie che coprono già le mani */
const HANDS = new Set(['bodysuit', 'skinsuit', 'gown', 'space', 'diver', 'dark', 'armor', 'clownsuit', 'boxer']);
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
    this.fix();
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
    // sfere di ingombro una volta per tutte, larghe abbastanza per ogni animazione: i cloni le copiano
    body.computeBoundingSphere();
    body.boundingSphere!.radius *= 1.5;
    model.traverse((o) => {
      const s = o as THREE.SkinnedMesh;
      if (s.isSkinnedMesh && s !== body) s.boundingSphere = body.boundingSphere!.clone().applyMatrix4(toBody.clone().invert()).applyMatrix4(s.matrixWorld.clone().invert());
    });
    // dati del corpo per calcolare i gusci (qui o nel worker)
    const uvA = geo.getAttribute('uv'), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { uv[i * 2] = uvA.getX(i); uv[i * 2 + 1] = uvA.getY(i); }
    const bonesRest: Record<string, [number, number, number]> = {};
    for (const [k, p] of this.bonePos) bonesRest[k] = [p.x, p.y, p.z];
    this.data = {
      verts: this.verts, ref: this.ref, rest: this.rest, normals: this.normals, weld: this.weld, nbr: this.nbr,
      full: this.fullIndex.array as Uint16Array | Uint32Array, bones: bonesRest, front: this.front,
      skinIndex: si.array as Uint16Array, skinWeight: sw.array as Float32Array, weightsNormalized: sw.normalized, uv,
    };
    this.register();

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
  /** un look salvato con un capo che non c'è più torna a quello di partenza */
  private fix() { for (const s of ['top', 'legs', 'shoes'] as const) if (this.look[s] !== 'none' && !garment(s, this.look[s]) && !SPECS[this.look[s]]) { this.look[s] = DEFAULT_LOOK[s]; this.look[`${s}Color`] = DEFAULT_LOOK[`${s}Color`]; } for (const s of ['hat', 'face', 'back'] as const) if (!garment(s, this.look[s])) delete this.look[s]; }

  set(change: Partial<Look>) {
    Object.assign(this.look, change);
    if (this.persist) localStorage.setItem('gtm-look', JSON.stringify(this.look));
    this.wear();
  }

  /** prova un capo senza salvarlo (anteprima nei negozi) */
  preview(change: Partial<Look>) { Object.assign(this.look, change); this.wear(); }
  private turn = 0;
  /** veste appena i gusci sono pronti: li calcola il worker, così scorrere il catalogo non ferma il gioco */
  private wear() {
    const n = ++this.turn, miss = this.need().filter((s) => !this.shells.has(s.k)), w = miss.length ? Wardrobe.worker() : null;
    if (!w) { this.apply(); return; }
    for (const s of miss) if (!this.pending.has(s.k)) { this.pending.add(s.k); w.postMessage({ id: this.wid, k: s.k, item: s.id, under: s.under }); }
    void this.whenReady().then(() => { if (n === this.turn) this.apply(); });
  }
  /** gusci del look di Santiago */
  private need() {
    return (['legs', 'top', 'shoes', 'back'] as const).flatMap((slot) => {
      const id = shapeOf(slot, this.look[slot] ?? 'none'), spec = SPECS[id]; if (!spec) return [];
      const under = slot === 'top' && !spec.tucked ? SPECS[shapeOf('legs', this.look.legs)]?.offset ?? 0 : 0; return [{ k: `${id}|${under}`, id, spec, under, slot }, ...(slot === 'top' && garment('top', this.look.top)?.gloves && !HANDS.has(id) ? [{ k: garment('top', this.look.top)!.oneGlove ? 'glove1|0' : 'gloves|0', id: garment('top', this.look.top)!.oneGlove ? 'glove1' : 'gloves', spec: SPECS[garment('top', this.look.top)!.oneGlove ? 'glove1' : 'gloves'], under: 0, slot: 'hands' as const }] : [])];
    });
  }
  /** in memoria restano solo gli ultimi capi provati (un guscio pesa quasi 1 MB) */
  private trim() { const on = new Set(this.need().map((s) => s.k)); for (const [k, s] of this.shells) { if (this.shells.size <= 16) break; if (!on.has(k)) { s.geo.dispose(); this.shells.delete(k); } } }

  // ---------- altri personaggi con lo stesso corpo (passanti) ----------
  /** corpo senza le parti coperte, per combinazione di vestiti: condiviso da tutti i passanti vestiti uguale */
  private bodyGeos = new Map<string, THREE.BufferGeometry>();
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
    const sphere = b.boundingSphere;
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
      const under = slot === 'top' && !spec.tucked ? legRoom(look) : 0;
      const sh = this.shellGeo(spec, look[slot], under);
      for (let i = 0; i < covered.length; i++) covered[i] |= sh.covered[i];
      const mk = `${look[slot]}|${look[`${slot}Color`]}`;
      let mat = this.matCache.get(mk);
      if (!mat) this.matCache.set(mk, (mat = garmentMaterial(spec, look[`${slot}Color`])));
      const g = new THREE.SkinnedMesh(sh.geo, mat);
      g.bind(skeleton, this.bindMatrix);
      g.position.copy(b.position); g.quaternion.copy(b.quaternion); g.scale.copy(b.scale);
      // sfera già pronta: senza, three.js la calcola passando tutti i vertici sulla CPU al primo disegno (uno scatto a ogni passante)
      if (sphere) g.boundingSphere = sphere.clone();
      b.parent!.add(g);
    }
    let geo = this.bodyGeos.get(key);
    if (!geo) {
      const full = this.fullIndex.array, idx: number[] = [];
      for (let t = 0; t < full.length; t += 3) if (!(covered[full[t]] && covered[full[t + 1]] && covered[full[t + 2]])) idx.push(full[t], full[t + 1], full[t + 2]);
      geo = new THREE.BufferGeometry();
      for (const [n, a] of Object.entries(this.body.geometry.attributes)) geo.setAttribute(n, a);
      geo.setIndex(idx);
      this.bodyGeos.set(key, addLod(geo));
    }
    b.geometry = geo;
    let sm = this.skinMats.get(skin);
    if (!sm) {
      const m = (this.body.material as THREE.MeshStandardMaterial).clone();
      // «=colore»: tono della pelle finito (la texture di partenza è già marrone: si divide per la sua media)
      if (skin[0] === '=') { m.color.set(skin.slice(1)); m.color.r /= 0.39; m.color.g /= 0.19; m.color.b /= 0.093; } else m.color.set(skin);
      this.skinMats.set(skin, (sm = m));
    }
    b.material = sm;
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
    const wig = garment('hat', this.look.hat)?.base === 'parrucca'; // capelli veri di un altro colore
    const hairColor = new THREE.Color(wig ? this.look.hatColor : this.look.hairColor);
    // sotto un cappello i capelli lunghi bucherebbero la stoffa: restano rasati, o spariscono nei caschi
    const gear = (['hat', 'face'] as const).map((s) => garment(s, this.look[s])).filter((x): x is Garment => !!x), low = Math.max(0, ...gear.map((x) => hairUnder(x.base)));
    const hair = wig ? 'Hair_SimpleParted' : this.look.hair === 'none' || low === 2 ? 'none' : low && this.look.hair !== 'Hair_BuzzedFemale' ? 'Hair_Buzzed' : this.look.hair;
    for (const it of gear) for (const part of headgear(it, this.look[`${it.slot as 'hat' | 'face'}Color`] ?? it.colors[0], this.data)) {
      part.matrix.copy(this.headRestInv); part.matrixAutoUpdate = false; part.castShadow = true; part.frustumCulled = false; this.head.add(part); this.hairWorn.push(part);
    }
    for (const id of [hair, this.look.beard && low < 2 && this.look.face !== 'z-natale' ? 'Hair_Beard' : '']) {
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
    this.trim();
    for (const { slot, id: base, spec, under } of this.need()) {
      const it = slot === 'hands' ? undefined : garment(slot, this.look[slot]), color = slot === 'hands' ? garment('top', this.look.top)!.gloves! : this.look[`${slot}Color`] ?? it?.colors[0] ?? '#ffffff';
      const sh = this.shellGeo(spec, base, under);
      for (let i = 0; i < covered.length; i++) covered[i] |= sh.covered[i];
      const g = new THREE.SkinnedMesh(sh.geo, garmentMaterial(spec, color, it));
      g.bind(this.skeleton, this.bindMatrix);
      g.position.copy(this.body.position); g.quaternion.copy(this.body.quaternion); g.scale.copy(this.body.scale);
      g.castShadow = true; g.frustumCulled = false; g.name = 'capo';
      g.boundingSphere = this.body.boundingSphere!.clone();
      this.body.parent!.add(g);
      this.worn.set(slot, g);
    }
    // corpo: via i triangoli tutti nascosti sotto i vestiti
    const full = this.fullIndex.array, keep: number[] = [];
    for (let t = 0; t < full.length; t += 3) if (!(covered[full[t]] && covered[full[t + 1]] && covered[full[t + 2]])) keep.push(full[t], full[t + 1], full[t + 2]);
    this.body.geometry.setIndex(keep);
    addLod(this.body.geometry);
    for (const m of [this.body, ...this.worn.values()]) useLod(m, 14);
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
  /** gusci richiesti e non ancora pronti (nel worker o in coda qui) */
  private pending = new Set<string>();
  private waiters: (() => void)[] = [];
  /** solo senza worker: coda da fare qui a pezzi, e quello in corso */
  private queue: { k: string; spec: Spec; id: string; under: number }[] = [];
  private work: { k: string; steps: Generator<void, ShellData> } | null = null;
  private data!: BodyData;
  private wid = -1;
  /** tempo di calcolo nel worker dell'ultimo guscio (misure) */
  static lastMs = 0;
  /** chiavi dei gusci che servono a vestire `look` */
  private shellKeys(look: Look) {
    const out: { k: string; spec: Spec; id: string; under: number }[] = [];
    for (const slot of ['legs', 'top', 'shoes'] as const) {
      const spec = SPECS[look[slot]];
      if (!spec) continue;
      const under = slot === 'top' && !spec.tucked ? legRoom(look) : 0;
      out.push({ k: `${look[slot]}|${under}`, spec, id: look[slot], under });
    }
    return out;
  }
  /** vero se i vestiti di `look` sono già pronti (vestire costa allora meno di un millisecondo) */
  ready(look: Look) { return this.shellKeys(look).every((s) => this.shells.has(s.k)); }
  /** chiede i gusci che mancano per `look`: al worker se c'è, altrimenti in coda per warm() */
  prepare(look: Look) {
    for (const s of this.shellKeys(look)) {
      if (this.shells.has(s.k) || this.pending.has(s.k)) continue;
      this.pending.add(s.k);
      const w = Wardrobe.worker();
      if (w) w.postMessage({ id: this.wid, k: s.k, item: s.id, under: s.under });
      else this.queue.push(s);
    }
  }
  /** si risolve quando tutti i gusci chiesti finora sono pronti */
  whenReady(): Promise<void> {
    if (!this.pending.size) return Promise.resolve();
    return new Promise((r) => this.waiters.push(r));
  }
  /** senza worker: lavora sulla coda per al massimo `budget` millisecondi */
  warm(budget: number) {
    const end = performance.now() + budget;
    while (performance.now() < end) {
      if (!this.work) {
        const q = this.queue.shift();
        if (!q) return;
        if (this.shells.has(q.k)) continue;
        this.work = { k: q.k, steps: shellSteps(this.data, q.spec, q.id, q.under) };
      }
      const r = this.work.steps.next();
      if (r.done) { const k = this.work.k; this.work = null; this.done(k, r.value); }
    }
  }
  get warming() { return this.queue.length > 0 || this.work !== null; }
  private done(k: string, sh: ShellData) {
    this.shells.set(k, { geo: this.toGeo(sh), covered: sh.covered });
    this.pending.delete(k);
    if (!this.pending.size) { const w = this.waiters; this.waiters = []; for (const f of w) f(); }
  }
  /** guscio del capo con i suoi dettagli (in cache: il colore lo dà il materiale); se manca si calcola subito, qui */
  private shellGeo(spec: Spec, id: string, under: number) {
    const k = `${id}|${under}`;
    let sh = this.shells.get(k);
    if (!sh) {
      const d = buildShell(this.data, spec, id, under);
      this.shells.set(k, (sh = { geo: this.toGeo(d), covered: d.covered }));
    }
    return sh;
  }
  private toGeo(s: ShellData) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(s.P, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(s.N, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(s.UV, 2));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(s.SI, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(s.SW, 4, this.data.weightsNormalized));
    geo.setAttribute('garb', new THREE.BufferAttribute(s.G, 4));
    geo.setAttribute('dcol', new THREE.BufferAttribute(s.D, 4));
    geo.setIndex(new THREE.BufferAttribute(s.idx, 1));
    return addLod(geo);
  }

  // ---------- worker condiviso da tutti i guardaroba ----------
  private static w: Worker | null | undefined;
  private static owners: Wardrobe[] = [];
  /** avvia il worker subito (mentre si scaricano i modelli), così è pronto quando servono i primi vestiti */
  static startWorker() { Wardrobe.worker(); }
  private static worker() {
    if (Wardrobe.w !== undefined) return Wardrobe.w;
    try {
      const w = new Worker(new URL('./shell.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ id: number; k: string; shell: ShellData; ms: number }>) => {
        Wardrobe.lastMs = e.data.ms;
        Wardrobe.owners[e.data.id]?.done(e.data.k, e.data.shell);
      };
      // se il worker non parte (browser vecchio), si torna al calcolo qui a pezzi
      w.onerror = () => {
        Wardrobe.w = null;
        for (const o of Wardrobe.owners) for (const k of o.pending) { const [id, u] = k.split('|'); o.queue.push({ k, spec: SPECS[id], id, under: Number(u) }); }
      };
      Wardrobe.w = w;
    } catch { Wardrobe.w = null; }
    return Wardrobe.w;
  }
  /** manda al worker i dati del corpo (una volta per guardaroba) */
  private register() {
    this.wid = Wardrobe.owners.push(this) - 1;
    Wardrobe.worker()?.postMessage({ id: this.wid, body: this.data });
  }
}
