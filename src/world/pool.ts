// Pezzi di città di tanti blocchi in un disegno solo per materiale. Sull'iPhone ogni disegno costa CPU anche se ha pochi
// triangoli: strade, acqua ed edifici lontani erano un centinaio di disegni per poche migliaia di triangoli.
import * as THREE from 'three';

/** pezzi liberi di un array: si prende il primo che basta, quelli vicini si riuniscono */
class Free {
  private list: [number, number][] = []; // inizio, lunghezza
  end = 0;
  take(n: number) {
    for (let i = 0; i < this.list.length; i++) {
      const f = this.list[i];
      if (f[1] < n) continue;
      const at = f[0];
      f[0] += n; f[1] -= n;
      if (!f[1]) this.list.splice(i, 1);
      return at;
    }
    const at = this.end;
    this.end += n;
    return at;
  }
  give(at: number, n: number) {
    let i = this.list.findIndex((f) => f[0] > at);
    if (i < 0) i = this.list.length;
    this.list.splice(i, 0, [at, n]);
    const a = this.list[i], b = this.list[i + 1], p = this.list[i - 1];
    if (b && a[0] + a[1] === b[0]) { a[1] += b[1]; this.list.splice(i + 1, 1); }
    if (p && p[0] + p[1] === a[0]) { p[1] += a[1]; this.list.splice(i, 1); }
    const l = this.list[this.list.length - 1];
    if (l && l[0] + l[1] === this.end) { this.end = l[0]; this.list.pop(); }
  }
}

export interface Piece { v: number; nv: number; i: number; ni: number }

/** un disegno solo per tutte le geometrie aggiunte (stesso materiale, coordinate del mondo) */
export class Pool {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.BufferGeometry();
  private vs = new Free();
  private is = new Free();
  private capV = 0;
  private capI = 0;

  constructor(mat: THREE.Material, private withColor = false, receive = true, capV = 8192) {
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.receiveShadow = receive;
    this.mesh.frustumCulled = false; // attorno al giocatore: scartano i triangoli fuori campo la scheda grafica
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.grow(capV, capV * 2);
  }

  private grow(v: number, i: number) {
    const old = this.geo.attributes, oldI = this.geo.index;
    this.geo.dispose();
    this.capV = v; this.capI = i;
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ...(this.withColor ? [['color', 3]] : [])] as [string, number][]) {
      const a = new Float32Array(v * size);
      if (old[name]) a.set(old[name].array);
      this.geo.setAttribute(name, new THREE.BufferAttribute(a, size));
    }
    const ix = new Uint32Array(i);
    if (oldI) ix.set(oldI.array);
    this.geo.setIndex(new THREE.BufferAttribute(ix, 1));
  }

  add(g: THREE.BufferGeometry | null): Piece | null {
    if (!g) return null;
    const src = g.index!.array, nv = g.getAttribute('position').count, ni = src.length;
    const p: Piece = { v: this.vs.take(nv), nv, i: this.is.take(ni), ni };
    if (this.vs.end > this.capV || this.is.end > this.capI) this.grow(Math.max(this.capV, this.vs.end > this.capV ? this.vs.end * 2 : 0), Math.max(this.capI, this.is.end > this.capI ? this.is.end * 2 : 0));
    for (const [name, a] of Object.entries(this.geo.attributes) as [string, THREE.BufferAttribute][]) {
      const s = a.itemSize;
      a.array.set(g.getAttribute(name).array, p.v * s);
      a.addUpdateRange(p.v * s, nv * s); a.needsUpdate = true;
    }
    const ix = this.geo.index!, dst = ix.array;
    for (let k = 0; k < ni; k++) dst[p.i + k] = src[k] + p.v;
    this.touch(p);
    return p;
  }

  remove(p: Piece | null) {
    if (!p) return;
    // triangoli schiacciati in un punto: non si disegnano
    this.geo.index!.array.fill(0, p.i, p.i + p.ni);
    this.vs.give(p.v, p.nv); this.is.give(p.i, p.ni);
    this.touch(p);
  }
  private touch(p: Piece) {
    const ix = this.geo.index!;
    ix.addUpdateRange(p.i, p.ni); ix.needsUpdate = true;
    this.geo.setDrawRange(0, this.is.end);
    this.mesh.visible = this.is.end > 0;
  }
  /** vertici e indici in uso e disponibili (misure) */
  get size() { return [this.vs.end, this.capV, this.is.end, this.capI]; }
}

/**
 * Suolo di tutti i blocchi in un disegno solo: un quadrato per blocco, con la sua mappa (prato, lastricato, acqua...)
 * in uno strato di una texture a strati.
 */
export class GroundPool {
  readonly mesh: THREE.InstancedMesh;
  private slots: (object | null)[] = [];
  private tex: THREE.DataArrayTexture;
  private attr: THREE.InstancedBufferAttribute;

  constructor(make: (uniform: { value: THREE.Texture }) => THREE.Material, private res: number, size: number, private max = 64) {
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateX(-Math.PI / 2);
    this.attr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_GROUND * 3), 3);
    g.setAttribute('slot', this.attr); // angolo del blocco (x, z) e strato
    this.tex = this.texture(max);
    this.uniform = { value: this.tex };
    this.mesh = new THREE.InstancedMesh(g, make(this.uniform), MAX_GROUND);
    this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  }
  private uniform: { value: THREE.Texture };

  private texture(layers: number) {
    const t = new THREE.DataArrayTexture(new Uint8Array(this.res * this.res * 4 * layers), this.res, this.res, layers);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  /** owner: il blocco (serve per toglierlo); px: mappa del suolo RGBA; (x0, z0) angolo e (cx, cz) centro */
  add(owner: object, px: Uint8ClampedArray, x0: number, z0: number, cx: number, cz: number) {
    let s = this.slots.indexOf(null);
    if (s < 0) { if (this.slots.length >= MAX_GROUND) return; s = this.slots.length; }
    this.slots[s] = owner;
    if (s >= this.max) {
      // più blocchi del previsto (distanza visuale alta): texture più grande
      this.max = Math.min(MAX_GROUND, this.max * 2);
      const bigger = this.texture(this.max);
      (bigger.image.data as Uint8Array).set(this.tex.image.data as Uint8Array);
      this.tex.dispose(); this.tex = bigger; this.uniform.value = bigger;
      (this.tex.image.data as Uint8Array).set(px, s * px.length);
    } else {
      (this.tex.image.data as Uint8Array).set(px, s * px.length);
      this.tex.addLayerUpdate(s);
    }
    this.tex.needsUpdate = true;
    this.mesh.setMatrixAt(s, _m.makeTranslation(cx, 0, cz));
    this.attr.setXYZ(s, x0, z0, s);
    this.refresh();
  }
  remove(owner: object) {
    const s = this.slots.indexOf(owner);
    if (s < 0) return;
    this.slots[s] = null;
    while (this.slots.length && !this.slots[this.slots.length - 1]) this.slots.pop();
    if (s < this.slots.length) this.mesh.setMatrixAt(s, _m.makeScale(0, 0, 0));
    this.refresh();
  }
  private refresh() { this.mesh.count = this.slots.length; this.mesh.instanceMatrix.needsUpdate = true; this.attr.needsUpdate = true; }
}
const MAX_GROUND = 256;
const _m = new THREE.Matrix4();
