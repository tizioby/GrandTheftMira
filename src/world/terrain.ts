// Suolo, strade (nastri con raccordi tra blocchi), binari, acqua con argini.
import * as THREE from 'three';
import { GeoBuilder, type V3, type P2, toPts, ccw } from './geo';

export interface LineData { p: number[]; g: [number, number]; w: number; t?: string; sw?: number; b?: number; line?: number }
export interface PolyData { o: number[]; h: number[][]; t?: string }

export const WATER_Y = -0.65;
export const ROAD_Y = 0.05;

/** nastro lungo una polilinea; i punti fantasma ai capi servono solo per i raccordi */
export function ribbon(g: GeoBuilder, l: LineData, width: number, y: number, uvScale: number, opts: { banks?: GeoBuilder } = {}) {
  const pts = toPts(l.p);
  const n = pts.length;
  if (n < 2) return;
  const hw = width / 2;
  const off: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(n - 1, i + 1)];
    let d1x = b[0] - a[0], d1z = b[1] - a[1], d2x = c[0] - b[0], d2z = c[1] - b[1];
    const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
    d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    if (i === 0) { d1x = d2x; d1z = d2z; }
    if (i === n - 1) { d2x = d1x; d2z = d1z; }
    // normale a sinistra (-dz, dx), raccordo a mitra limitato
    let nx = -(d1z + d2z), nz = d1x + d2x;
    const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const k = Math.min(2, 1 / Math.max(0.3, nx * -d1z + nz * d1x));
    off.push([nx * hw * k, nz * hw * k]);
  }
  const s = l.g[0] ? 1 : 0, e = n - 1 - (l.g[1] ? 1 : 0);
  let along = 0;
  for (let i = s; i < e; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const v0 = along / uvScale, v1 = (along + len) / uvScale;
    const u = width / uvScale;
    const L0: V3 = [a[0] + off[i][0], y, a[1] + off[i][1]], R0: V3 = [a[0] - off[i][0], y, a[1] - off[i][1]];
    const L1: V3 = [b[0] + off[i + 1][0], y, b[1] + off[i + 1][1]], R1: V3 = [b[0] - off[i + 1][0], y, b[1] - off[i + 1][1]];
    g.quad(R0, L0, L1, R1, [0, 1, 0], [[0, v0], [u, v0], [u, v1], [0, v1]]);
    if (opts.banks) {
      for (const [p, q] of [[L0, L1], [R1, R0]] as [V3, V3][]) {
        const bx = q[0] - p[0], bz = q[2] - p[2], bl = Math.hypot(bx, bz) || 1;
        opts.banks.quad([p[0], -1.6, p[2]], [q[0], -1.6, q[2]], [q[0], 0, q[2]], [p[0], 0, p[2]], [bz / bl, 0, -bx / bl], [[0, 0], [len / 3, 0], [len / 3, 0.5], [0, 0.5]]);
      }
    }
    along += len;
  }
}

/** superficie d'acqua di un poligono e argini sui lati che non coincidono col bordo del blocco */
export function waterPoly(surf: GeoBuilder, banks: GeoBuilder, w: PolyData, box: [number, number, number, number]) {
  const outer = ccw(toPts(w.o));
  const holes = w.h.map((h) => ccw(toPts(h)).reverse());
  const tris = THREE.ShapeUtils.triangulateShape(outer.map(v2), holes.map((h) => h.map(v2)));
  const all = outer.concat(...holes);
  surf.poly(all.map((p) => [p[0], WATER_Y, p[1]] as V3), tris.flat(), [0, 1, 0], (p) => [p[0] / 8, p[2] / 8]);
  const onBorder = (a: P2, b: P2) => {
    const eps = 0.05;
    return (Math.abs(a[0] - b[0]) < eps && (Math.abs(a[0] - box[0]) < eps || Math.abs(a[0] - box[2]) < eps)) ||
      (Math.abs(a[1] - b[1]) < eps && (Math.abs(a[1] - box[1]) < eps || Math.abs(a[1] - box[3]) < eps));
  };
  for (const ring of [outer, ...holes]) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      if (onBorder(a, b)) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.01) continue;
      // normale verso l'acqua (interno dell'anello antiorario = sinistra)
      const n: V3 = [-(b[1] - a[1]) / len, 0, (b[0] - a[0]) / len];
      banks.quad([a[0], -1.6, a[1]], [b[0], -1.6, b[1]], [b[0], 0, b[1]], [a[0], 0, a[1]], n, [[0, 0], [len / 3, 0], [len / 3, 0.53], [0, 0.53]]);
    }
  }
}
const v2 = (p: P2) => new THREE.Vector2(p[0], p[1]);

/** maschera dell'acqua per bucare il suolo (alphaMap); null se il blocco non ha acqua */
export function waterMask(water: (PolyData | LineData)[], x0: number, z0: number, size: number): THREE.CanvasTexture | null {
  if (!water.length) return null;
  const R = 512, c = document.createElement('canvas');
  c.width = c.height = R;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, R, R);
  g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineJoin = 'round'; g.lineCap = 'butt';
  const X = (x: number) => ((x - x0) / size) * R, Z = (z: number) => ((z - z0) / size) * R;
  for (const w of water) {
    if ('o' in w) {
      g.beginPath();
      for (const ring of [w.o, ...w.h]) { for (let i = 0; i < ring.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, X(ring[i]), Z(ring[i + 1])); g.closePath(); }
      g.fill('evenodd');
    } else {
      g.lineWidth = (w.w / size) * R;
      g.beginPath();
      for (let i = 0; i < w.p.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, X(w.p[i]), Z(w.p[i + 1]));
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.channel = 1;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

/** normal map procedurale per l'acqua (onde leggere) */
export function makeWaterNormals() {
  const R = 256, c = document.createElement('canvas');
  c.width = c.height = R;
  const g = c.getContext('2d')!;
  const img = g.createImageData(R, R);
  const h = (x: number, y: number) => {
    const a = (2 * Math.PI) / R;
    return Math.sin(x * a * 3 + Math.sin(y * a * 2) * 2) + Math.sin(y * a * 5 + x * a * 2) * 0.6 + Math.sin((x + y) * a * 7) * 0.3;
  };
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1);
    let nx = -dx * 0.6, ny = -dy * 0.6, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * R + x) * 4;
    img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (ny * 0.5 + 0.5) * 255; img.data[i + 2] = (nz * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
