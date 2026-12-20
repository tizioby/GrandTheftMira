// Costruttore di geometrie: accumula quad e triangoli e produce una BufferGeometry unica (pochi draw call).
import * as THREE from 'three';

export type V3 = [number, number, number];

export class GeoBuilder {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = [];
  color: [number, number, number] = [1, 1, 1];

  get count() { return this.pos.length / 3; }

  private vert(p: V3, n: V3, u: number, v: number) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(u, v);
    this.col.push(this.color[0], this.color[1], this.color[2]);
  }

  /** quad p0-p1-p2-p3 (in ordine attorno al bordo) con normale n; l'ordine dei vertici viene corretto per guardare verso n */
  quad(p0: V3, p1: V3, p2: V3, p3: V3, n: V3, uv: [number, number][]) {
    const b = this.count;
    this.vert(p0, n, uv[0][0], uv[0][1]); this.vert(p1, n, uv[1][0], uv[1][1]);
    this.vert(p2, n, uv[2][0], uv[2][1]); this.vert(p3, n, uv[3][0], uv[3][1]);
    if (facing(p0, p1, p2, n)) this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    else this.idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }

  /** quad con UV rettangolari [u0,v0,u1,v1]; p0 basso-sx, p1 basso-dx, p2 alto-dx, p3 alto-sx */
  quadUV(p0: V3, p1: V3, p2: V3, p3: V3, n: V3, r: [number, number, number, number]) {
    this.quad(p0, p1, p2, p3, n, [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]);
  }

  /** quad con una normale per vertice (superfici curve) */
  smooth(p: V3[], n: V3[], uv: [number, number][]) {
    const b = this.count;
    for (let i = 0; i < 4; i++) this.vert(p[i], n[i], uv[i][0], uv[i][1]);
    const m: V3 = [n[0][0] + n[2][0], n[0][1] + n[2][1], n[0][2] + n[2][2]];
    // un lato può essere un punto solo (cime): si tiene il triangolo buono
    const tri = (i: number, j: number, k: number) => { if (p[i].some((v, q) => Math.abs(v - p[j][q]) > 1e-5) && p[j].some((v, q) => Math.abs(v - p[k][q]) > 1e-5) && p[k].some((v, q) => Math.abs(v - p[i][q]) > 1e-5)) { if (facing(p[i], p[j], p[k], m)) this.idx.push(b + i, b + j, b + k); else this.idx.push(b + i, b + k, b + j); } };
    tri(0, 1, 2); tri(0, 2, 3);
  }

  /** poligono già triangolato: verts e indici locali, normale unica */
  poly(verts: V3[], tris: number[], n: V3, uvf: (p: V3) => [number, number]) {
    const b = this.count;
    for (const p of verts) { const [u, v] = uvf(p); this.vert(p, n, u, v); }
    for (let i = 0; i < tris.length; i += 3) {
      const a = verts[tris[i]], bb = verts[tris[i + 1]], c = verts[tris[i + 2]];
      if (facing(a, bb, c, n)) this.idx.push(b + tris[i], b + tris[i + 1], b + tris[i + 2]);
      else this.idx.push(b + tris[i], b + tris[i + 2], b + tris[i + 1]);
    }
  }

  build(withColor = false): THREE.BufferGeometry | null {
    const s = this.buildSteps(withColor);
    for (;;) { const r = s.next(); if (r.done) return r.value; }
  }
  /** come build, un attributo alla volta (per la costruzione a pezzi) */
  *buildSteps(withColor = false): Generator<void, THREE.BufferGeometry | null> {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); yield;
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); yield;
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); yield;
    if (withColor) { g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); yield; }
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1)); yield;
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

function facing(a: V3, b: V3, c: V3, n: V3) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  return cx * n[0] + cy * n[1] + cz * n[2] >= 0;
}

// ---------- utilità 2D (x, z) ----------
export type P2 = [number, number];
export const toPts = (f: number[]): P2[] => { const r: P2[] = []; for (let i = 0; i < f.length; i += 2) r.push([f[i], f[i + 1]]); return r; };
/** area con segno nel piano matematico (x, z): >0 = antiorario */
export function signedArea(r: P2[]) { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
/** normalizza in senso antiorario (normale esterna di un lato = (dz, -dx)) */
export const ccw = (r: P2[]) => (signedArea(r) < 0 ? r.slice().reverse() : r);
export function pointInPoly(x: number, z: number, r: number[]) {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i], zi = r[i + 1], xj = r[j], zj = r[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
