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
/** scritte di tutta la città in un disegno solo: un rettangolo per insegna, con la sua scritta in uno strato di una texture */
export class SignPool {
  readonly mesh: THREE.InstancedMesh;
  private owners: (object | null)[] = [];
  private data = new Uint8Array(SW * SH * 4 * MAX_SIGNS);
  private tex: THREE.DataArrayTexture;
  private layer = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SIGNS), 1);
  private g: CanvasRenderingContext2D;
  constructor() {
    const t = this.tex = new THREE.DataArrayTexture(this.data, SW, SH, MAX_SIGNS);
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    const geo = new THREE.PlaneGeometry(1, SH / SW); geo.translate(0, SH / SW / 2, 0); geo.setAttribute('layer', this.layer);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uSigns = { value: t };
      sh.vertexShader = 'attribute float layer;\nvarying vec3 vSign;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSign = vec3(uv, layer);');
      sh.fragmentShader = 'uniform highp sampler2DArray uSigns;\nvarying vec3 vSign;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', 'vec3 sg = texture(uSigns, vSign).rgb;\ndiffuseColor.rgb = sg;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += sg * gtmSky[0].w * 0.9;'); // di notte sono accese
    };
    m.customProgramCacheKey = () => 'insegne';
    this.mesh = new THREE.InstancedMesh(geo, m, MAX_SIGNS);
    this.mesh.name = 'insegne'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false; this.mesh.count = 0;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const c = document.createElement('canvas'); c.width = SW; c.height = SH;
    this.g = c.getContext('2d', { willReadFrequently: true })!;
  }
  add(owner: object, s: { text: string; bg: string; fg: string; font?: string; x: number; y: number; z: number; a: number; w: number }) {
    let i = this.owners.indexOf(null);
    if (i < 0) i = this.owners.length;
    if (i >= MAX_SIGNS) return;
    this.owners[i] = owner;
    const g = this.g, font = s.font ?? '600 $px Georgia, serif', set = (n: number) => { g.font = font.replace('$', String(n)); };
    g.fillStyle = s.bg; g.fillRect(0, 0, SW, SH);
    g.fillStyle = s.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    set(50);
    const wide = g.measureText(s.text).width;
    if (wide > SW - 20) set(Math.max(14, Math.floor((50 * (SW - 20)) / wide)));
    g.fillText(s.text, SW / 2, SH / 2 + 2, SW - 12);
    // la texture va dal basso in alto, il canvas al contrario
    const px = g.getImageData(0, 0, SW, SH).data, at = i * SW * SH * 4;
    for (let y = 0; y < SH; y++) this.data.set(px.subarray(y * SW * 4, (y + 1) * SW * 4), at + (SH - 1 - y) * SW * 4);
    this.tex.addLayerUpdate(i); this.tex.needsUpdate = true;
    this.layer.setX(i, i); this.mesh.setMatrixAt(i, _m.makeRotationY(s.a).scale(_s.set(s.w, s.w, 1)).setPosition(s.x, s.y, s.z));
    this.refresh();
  }
  remove(owner: object) {
    let hit = false;
    this.owners.forEach((o, i) => { if (o === owner) { this.owners[i] = null; this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); hit = true; } });
    if (!hit) return;
    while (this.owners.length && !this.owners[this.owners.length - 1]) this.owners.pop();
    this.refresh();
  }
  get used() { return this.owners.length; }
  private refresh() { this.mesh.count = this.owners.length; this.mesh.instanceMatrix.needsUpdate = true; this.layer.needsUpdate = true; }
}
const SW = 384, SH = 72, MAX_SIGNS = 96, _s = new THREE.Vector3();
const MAX_GROUND = 256;
const _m = new THREE.Matrix4();
