// Pezzi con cui si modellano i luoghi speciali (landmarks.ts): scatole, solidi di rotazione, timpani, tetti, finestre.
// Finiscono negli stessi tre disegni degli edifici del blocco (muri colorati, tetti in coppi, atlante delle facciate):
// un luogo in più non costa disegni, solo triangoli.
import * as THREE from 'three';
import type { GeoBuilder, V3 } from './geo';
import { TILE, tileUV, litUV } from './facade';
import { roofFace } from './buildings';

type UV4 = [number, number, number, number];
const UV = 3; // metri per ripetizione dell'intonaco
const rgb = new Map<number, [number, number, number]>();
/** aggiunto a un colore: muro di mattoni a vista (la trama la disegna il materiale dei muri, che lo riconosce dal colore sopra 2) */
export const BRICKS = 0x1000000;
const lin = (hex: number) => { let c = rgb.get(hex); if (!c) { const k = new THREE.Color(hex % BRICKS), o = hex >= BRICKS ? 2 : 0; rgb.set(hex, (c = [k.r + o, k.g + o, k.b + o])); } return c; };

/** una parte di una tessera dell'atlante (x, y da 0 a 1, y verso il basso) */
export function sub(id: number, x0: number, y0: number, x1: number, y1: number): UV4 {
  const [u0, v0, u1, v1] = tileUV(id);
  return [u0 + (u1 - u0) * x0, v1 + (v0 - v1) * y1, u0 + (u1 - u0) * x1, v1 + (v0 - v1) * y0];
}
/** luce di notte: 0 spenta, 1-3 accesa (vedi litUV) */
export const lit = (r: UV4, n: number): UV4 => [r[0] + n, r[1], r[2] + n, r[3]];

/** punti nell'ordine in cui `wall` guarda verso fuori */
function outward(p: [number, number][]) { let s = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }); return s > 0 ? p.slice().reverse() : p; }

export class Kit {
  private ox = 0; private oz = 0; private a = 0; private c = 1; private s = 0;
  /** `fine`: da vicino, con tutti i dettagli */
  constructor(private walls: GeoBuilder, private roofs: GeoBuilder, private fac: GeoBuilder, readonly fine: boolean) {}

  /** origine e verso: da qui in poi +z locale guarda in avanti (angolo come rotation.y), +x a destra di chi guarda la facciata */
  at(x: number, z: number, a = 0) { this.ox = x; this.oz = z; this.a = a; this.c = Math.cos(a); this.s = Math.sin(a); return this; }
  /** esegue `f` con l'origine spostata e girata rispetto a quella di adesso */
  sub(x: number, z: number, a: number, f: () => void) {
    const o = [this.ox, this.oz, this.a], p = this.p(x, 0, z);
    this.at(p[0], p[2], this.a + a); f(); this.at(o[0], o[1], o[2]);
  }
  p(x: number, y: number, z: number): V3 { return [this.ox + x * this.c + z * this.s, y, this.oz - x * this.s + z * this.c]; }
  private n(x: number, y: number, z: number): V3 { return [x * this.c + z * this.s, y, -x * this.s + z * this.c]; }

  /** rettangolo di muro: base da (x0, z0) a (x1, z1), da y0 a y1 */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, color: number) {
    const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.01) return;
    this.walls.color = lin(color);
    this.walls.quadUV(this.p(x0, y0, z0), this.p(x1, y0, z1), this.p(x1, y1, z1), this.p(x0, y1, z0), this.n(-(z1 - z0) / L, 0, (x1 - x0) / L), [0, y0 / UV, L / UV, y1 / UV]);
  }
  /** scatola: centro della base in (x, y, z) */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, o: { bottom?: boolean; top?: boolean } = {}) {
    const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2;
    this.wall(a, f, b, f, y, y + h, color); this.wall(b, e, a, e, y, y + h, color);
    this.wall(b, f, b, e, y, y + h, color); this.wall(a, e, a, f, y, y + h, color);
    const cap = (Y: number, ny: number) => this.walls.quadUV(this.p(a, Y, f), this.p(b, Y, f), this.p(b, Y, e), this.p(a, Y, e), [0, ny, 0], [0, 0, w / UV, d / UV]);
    if (o.top !== false) cap(y + h, 1);
    if (o.bottom) cap(y, -1);
  }
  /** superficie a terra (punti in ordine attorno al bordo) alla quota y; il colore compensa l'ombra che il materiale dei muri mette in basso */
  ground(pts: [number, number][], y: number, color: number) {
    const c = lin(color), g = y < 1.6 ? 1.75 : 1; this.walls.color = [Math.min(1.45, c[0] * g), Math.min(1.45, c[1] * g), Math.min(1.45, c[2] * g)];
    const p = pts.map((q) => this.p(q[0], y, q[1]));
    this.walls.poly(p, p.slice(2).flatMap((_, i) => [0, i + 1, i + 2]), [0, 1, 0], (q) => [q[0] / UV, q[2] / UV]);
  }
  flat(x: number, z: number, w: number, d: number, y: number, color: number) { this.ground([[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]], y, color); }
  /** telo sottile visto da tutti e due i lati (punti [x, y, z] attorno al bordo) */
  sheet(pts: V3[], n: V3, color: number) {
    this.walls.color = lin(color); const v = pts.map((q) => this.p(q[0], q[1], q[2])), t = v.slice(2).flatMap((_, i) => [0, i + 1, i + 2]);
    for (const s of [1, -1]) this.walls.poly(v, t, this.n(n[0] * s, n[1] * s, n[2] * s), (q) => [(q[0] + q[2]) / UV, q[1] / UV]);
  }
  /** fila di scatole uguali (pilastrini, gradini, mensole) */
  row(n: number, f: (i: number, t: number) => void) { for (let i = 0; i < n; i++) f(i, n > 1 ? i / (n - 1) : 0.5); }

  /** trave a sezione rettangolare tra due punti qualsiasi (w di larghezza, t di spessore) */
  beam(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w: number, t: number, color: number) {
    this.walls.color = lin(color);
    const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), d = [(x1 - x0) / L, (y1 - y0) / L, (z1 - z0) / L], h = Math.hypot(d[0], d[2]);
    const s = h > 1e-3 ? [d[2] / h, 0, -d[0] / h] : [1, 0, 0], u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
    const P = (e: number, a: number, b: number) => this.p((e ? x1 : x0) + (s[0] * a * w + u[0] * b * t) / 2, (e ? y1 : y0) + (s[1] * a * w + u[1] * b * t) / 2, (e ? z1 : z0) + (s[2] * a * w + u[2] * b * t) / 2);
    const side = (a0: number, b0: number, a1: number, b1: number, n: number[], k: number) => this.walls.quadUV(P(0, a0, b0), P(1, a0, b0), P(1, a1, b1), P(0, a1, b1), this.n(n[0] * k, n[1] * k, n[2] * k), [0, 0, L / UV, w / UV]);
    side(1, -1, 1, 1, s, 1); side(-1, -1, -1, 1, s, -1); side(-1, 1, 1, 1, u, 1); side(-1, -1, 1, -1, u, -1);
    for (const e of [0, 1]) this.walls.quadUV(P(e, -1, -1), P(e, 1, -1), P(e, 1, 1), P(e, -1, 1), this.n(d[0] * (e ? 1 : -1), d[1] * (e ? 1 : -1), d[2] * (e ? 1 : -1)), [0, 0, w / UV, t / UV]);
  }
  /** palla, schiacciata o allungata in altezza */
  ball(x: number, y: number, z: number, r: number, color: number, ry = r, n = 10) {
    const m = !this.fine ? 3 : r > 0.25 ? 5 : 4;
    this.lathe(x, y, z, Array.from({ length: m + 1 }, (_, i) => [r * Math.sin((i / m) * Math.PI), -ry * Math.cos((i / m) * Math.PI)] as [number, number]), n, color);
  }

  /** muri su una pianta qualsiasi (punti locali [x, z]); `top`: chiude sopra */
  prism(pts: [number, number][], y: number, h: number, color: number, top = true) {
    const r = outward(pts);
    r.forEach((p, i) => { const q = r[(i + 1) % r.length]; this.wall(p[0], p[1], q[0], q[1], y, y + h, color); });
    if (top) { const t = THREE.ShapeUtils.triangulateShape(r.map((p) => new THREE.Vector2(p[0], p[1])), []); this.walls.poly(r.map((p) => this.p(p[0], y + h, p[1])), t.flat(), [0, 1, 0], (p) => [p[0] / UV, p[2] / UV]); }
  }
  /** tetto in coppi a spicchi da una pianta qualsiasi a una punta in (x, z) */
  tent(pts: [number, number][], y: number, x: number, z: number, h: number, over = 0.6) {
    const r = outward(pts).map(([a, b]) => { const k = 1 + over / Math.hypot(a - x, b - z); return [x + (a - x) * k, z + (b - z) * k]; }), T = this.p(x, y + h, z);
    r.forEach((p, i) => { const q = r[(i + 1) % r.length], A = this.p(p[0], y, p[1]), B = this.p(q[0], y, q[1]); roofFace(this.roofs, [A, B, T], A, B); });
  }

  /** solido di rotazione: profilo [raggio, altezza] dal basso; normali morbide attorno */
  lathe(x: number, y: number, z: number, prof: [number, number][], n: number, color: number) {
    if (!this.fine) n = Math.max(5, Math.round(n * 0.6));
    this.walls.color = lin(color);
    for (let k = 0; k + 1 < prof.length; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], L = Math.hypot(r1 - r0, y1 - y0);
      if (L < 1e-4) continue;
      const ny = (r0 - r1) / L, nr = (y1 - y0) / L;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, s0 = Math.sin(a0), c0 = Math.cos(a0), s1 = Math.sin(a1), c1 = Math.cos(a1);
        const u0 = (i * Math.max(r0, r1) * 6.28) / n / UV, u1 = ((i + 1) * Math.max(r0, r1) * 6.28) / n / UV;
        this.walls.smooth(
          [this.p(x + s0 * r0, y + y0, z + c0 * r0), this.p(x + s1 * r0, y + y0, z + c1 * r0), this.p(x + s1 * r1, y + y1, z + c1 * r1), this.p(x + s0 * r1, y + y1, z + c0 * r1)],
          [this.n(s0 * nr, ny, c0 * nr), this.n(s1 * nr, ny, c1 * nr), this.n(s1 * nr, ny, c1 * nr), this.n(s0 * nr, ny, c0 * nr)],
          [[u0, y0 / UV], [u1, y0 / UV], [u1, y1 / UV], [u0, y1 / UV]]);
      }
    }
  }
  /** cilindro coricato da (x0, z0) a (x1, z1), asse alla quota y; `caps`: chiuso ai capi */
  pipe(x0: number, z0: number, x1: number, z1: number, y: number, r: number, n: number, color: number, caps = true) {
    if (!this.fine) n = Math.max(5, Math.round(n * 0.6));
    this.walls.color = lin(color);
    const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    const N = (t: number): [number, number, number] => [-dz * Math.sin(t), Math.cos(t), dx * Math.sin(t)], P = (e: number, t: number) => { const q = N(t); return this.p((e ? x1 : x0) + q[0] * r, y + q[1] * r, (e ? z1 : z0) + q[2] * r); };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, A = N(a), B = N(b), u0 = (i * r * 6.28) / n / UV, u1 = ((i + 1) * r * 6.28) / n / UV;
      this.walls.smooth([P(0, a), P(0, b), P(1, b), P(1, a)], [this.n(...A), this.n(...B), this.n(...B), this.n(...A)], [[u0, 0], [u1, 0], [u1, L / UV], [u0, L / UV]]);
    }
    if (caps) for (const e of [0, 1]) this.walls.poly(Array.from({ length: n }, (_, i) => P(e, (i / n) * Math.PI * 2)), Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]).flat(), this.n(e ? dx : -dx, 0, e ? dz : -dz), (p) => [(p[0] + p[2]) / UV, p[1] / UV]);
  }
  cyl(x: number, y: number, z: number, r: number, h: number, n: number, color: number, r1 = r) { this.lathe(x, y, z, r1 > 0.01 ? [[r, 0], [r1, h], [0, h]] : [[r, 0], [0, h]], n, color); }
  dome(x: number, y: number, z: number, r: number, h: number, n: number, color: number) {
    const m = this.fine ? 5 : 3;
    this.lathe(x, y, z, Array.from({ length: m + 1 }, (_, i) => [r * Math.cos((i / m) * Math.PI / 2), h * Math.sin((i / m) * Math.PI / 2)] as [number, number]), n, color);
  }
  /** prisma triangolare (timpano): base larga w in (x, y, z), profondo d */
  pediment(x: number, y: number, z: number, w: number, h: number, d: number, color: number, rim = 0) {
    this.walls.color = lin(color);
    const f = z + d / 2, b = z - d / 2, tri = (Z: number, s: number) => this.walls.poly([this.p(x - w / 2, y, Z), this.p(x + w / 2, y, Z), this.p(x, y + h, Z)], [0, 1, 2], this.n(0, 0, s), (p) => [(p[0] + p[2]) / UV, p[1] / UV]);
    tri(f, 1); tri(b, -1);
    const L = Math.hypot(w / 2, h), slab = (sx: number, zz0: number, zz1: number, lift: number, over: number) => {
      const X = x + sx * (w / 2 + over), Y = y - (over * h) / (w / 2) + lift;
      this.walls.quadUV(this.p(X, Y, zz1), this.p(X, Y, zz0), this.p(x, y + h + lift, zz0), this.p(x, y + h + lift, zz1), this.n((sx * h) / L, w / 2 / L, 0), [0, 0, (zz1 - zz0) / UV, L / UV]);
    };
    slab(1, b, f, 0, 0); slab(-1, b, f, 0, 0);
    // cornice in pietra sui due spioventi
    if (rim) for (const sx of [1, -1]) {
      this.walls.color = lin(0xe9e4d8);
      const X = x + sx * (w / 2 + 0.25), Y = y - (0.25 * h) / (w / 2), t = rim, e = 0.18;
      slab(sx, b - e, f + e, t, 0.25);
      for (const q of [1, -1]) {
        const z0 = q > 0 ? f : b, z1 = z0 + q * e;
        this.walls.quad(this.p(X, Y, z1), this.p(x, y + h, z1), this.p(x, y + h + t, z1), this.p(X, Y + t, z1), this.n(0, 0, q), [[0, 0], [1, 0], [1, 0.1], [0, 0.1]]);
        // sotto la sporgenza: senza, guardando da terra si vedrebbe il cielo
        this.walls.quad(this.p(X, Y, z1), this.p(x, y + h, z1), this.p(x, y + h, z0), this.p(X, Y, z0), this.n((-sx * h) / L, -(w / 2) / L, 0), [[0, 0], [1, 0], [1, 0.1], [0, 0.1]]);
      }
    }
  }

  /** tetto in coppi a due falde, colmo lungo z; timpani di muro */
  gable(x: number, y: number, z: number, w: number, d: number, h: number, color: number, over = 0.5) {
    this.walls.color = lin(color);
    for (const s of [1, -1]) this.walls.poly([this.p(x - w / 2, y, z + (s * d) / 2), this.p(x + w / 2, y, z + (s * d) / 2), this.p(x, y + h, z + (s * d) / 2)], [0, 1, 2], this.n(0, 0, s), (p) => [(p[0] + p[2]) / UV, p[1] / UV]);
    const X = w / 2 + over, Y = y - (over * h) / (w / 2) + 0.06, z0 = z - d / 2 - over * 0.5, z1 = z + d / 2 + over * 0.5;
    for (const s of [1, -1]) {
      const a = this.p(x + s * X, Y, z1), b = this.p(x + s * X, Y, z0);
      roofFace(this.roofs, [a, b, this.p(x, y + h + 0.06, z0), this.p(x, y + h + 0.06, z1)], a, b);
    }
  }
  /** falda lungo z con la quota che va da y0 (in x0) a y1 (in x1); davanti e dietro chiude il muro da `base`. Coppi, o colore `flat` */
  lean(x0: number, x1: number, y0: number, y1: number, z1: number, z0: number, color: number, base = Math.min(y0, y1), flat = 0) {
    this.walls.color = lin(color);
    for (const [z, n] of [[z1, 1], [z0, -1]]) {
      const v = [[x0, base], [x1, base], [x1, y1], [x0, y0]].filter((p, i) => i < 2 || p[1] > base + 0.01).map((p) => this.p(p[0], p[1], z));
      this.walls.poly(v, v.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2], this.n(0, 0, n), (p) => [(p[0] + p[2]) / UV, p[1] / UV]);
    }
    const up = y0 < y1, e = 0.2, A = this.p(up ? x0 : x1, Math.min(y0, y1) + 0.08, z1 + e), B = this.p(up ? x0 : x1, Math.min(y0, y1) + 0.08, z0 - e), C = this.p(up ? x1 : x0, Math.max(y0, y1) + 0.08, z0 - e), D = this.p(up ? x1 : x0, Math.max(y0, y1) + 0.08, z1 + e);
    if (!flat) { roofFace(this.roofs, [A, B, C, D], A, B); return; }
    this.walls.color = lin(flat); const L = Math.hypot(x1 - x0, y1 - y0), s = Math.sign(x1 - x0);
    this.walls.quadUV(A, B, C, D, this.n((-s * (y1 - y0)) / L, Math.abs(x1 - x0) / L, 0), [0, 0, (z1 - z0) / UV, L / UV]);
  }
  /** dente di sega: falda che dalla cima a z = 0 scende verso dietro, coi fianchi chiusi */
  shed(w: number, d: number, y: number, h: number, color: number) {
    this.walls.color = lin(color);
    const L = Math.hypot(d, h);
    this.walls.quadUV(this.p(-w / 2, y, -d), this.p(w / 2, y, -d), this.p(w / 2, y + h, 0), this.p(-w / 2, y + h, 0), this.n(0, d / L, -h / L), [0, 0, w / UV, L / UV]);
    for (const s of [-1, 1]) this.walls.poly([this.p((s * w) / 2, y, 0), this.p((s * w) / 2, y, -d), this.p((s * w) / 2, y + h, 0)], [0, 1, 2], this.n(s, 0, 0), (p) => [(p[0] + p[2]) / UV, p[1] / UV]);
  }
  /** tetto a padiglione (o piramide se w = d e `top` = 0); `top`: lunghezza del colmo lungo x */
  hip(x: number, y: number, z: number, w: number, d: number, h: number, top: number, over = 0.5) {
    const X = w / 2 + over, Z = d / 2 + over, A = this.p(x - X, y, z + Z), B = this.p(x + X, y, z + Z), C = this.p(x + X, y, z - Z), D = this.p(x - X, y, z - Z);
    const R = this.p(x + top / 2, y + h, z), L = this.p(x - top / 2, y + h, z);
    if (top > 0.01) { roofFace(this.roofs, [A, B, R, L], A, B); roofFace(this.roofs, [C, D, L, R], C, D); } else { roofFace(this.roofs, [A, B, R], A, B); roofFace(this.roofs, [C, D, R], C, D); }
    roofFace(this.roofs, [B, C, R], B, C); roofFace(this.roofs, [D, A, L], D, A);
  }
  /** piramide di muro (guglie in pietra o rame) */
  spire(x: number, y: number, z: number, w: number, h: number, color: number) {
    this.walls.color = lin(color);
    const r = w / 2, l = Math.hypot(h, r), top = this.p(x, y + h, z);
    const k: [number, number, number, number, number, number][] = [[-r, r, r, r, 0, 1], [r, r, r, -r, 1, 0], [r, -r, -r, -r, 0, -1], [-r, -r, -r, r, -1, 0]];
    for (const [ax, az, bx, bz, nx, nz] of k) this.walls.poly([this.p(x + ax, y, z + az), this.p(x + bx, y, z + bz), top], [0, 1, 2], this.n((nx * h) / l, r / l, (nz * h) / l), (p) => [(p[0] + p[2]) / UV, p[1] / UV]);
  }

  /** fiore a calice: punta in basso, aperto in alto, girato di `a` */
  tulip(x: number, y: number, z: number, r: number, h: number, a: number, color: number) {
    this.walls.color = lin(color);
    const tip = this.p(x, y, z), v = [0, 1, 2, 3].map((i) => this.p(x + Math.sin(a + i * 1.571) * r, y + h, z + Math.cos(a + i * 1.571) * r));
    for (let i = 0; i < 4; i++) { const b = a + (i + 0.5) * 1.571; this.walls.poly([tip, v[i], v[(i + 1) % 4]], [0, 1, 2], this.n(Math.sin(b) * 0.8, 0.6, Math.cos(b) * 0.8), () => [0.5, 0.5]); }
    this.walls.poly(v, [0, 1, 2, 0, 2, 3], [0, 1, 0], () => [0.5, 0.5]);
  }

  /** tessera dell'atlante su un piano verticale: centro della base (x, y, z), rivolta verso `ry` */
  face(tile: number | UV4, x: number, y: number, z: number, w: number, h: number, ry = 0) {
    const r = typeof tile === 'number' ? tileUV(tile) : tile, c = Math.cos(ry), s = Math.sin(ry), dx = (w / 2) * c, dz = (-w / 2) * s;
    this.fac.quadUV(this.p(x - dx, y, z - dz), this.p(x + dx, y, z + dz), this.p(x + dx, y + h, z + dz), this.p(x - dx, y + h, z - dz), this.n(s, 0, c), r);
  }
  /** tessera dell'atlante su un piano orizzontale, vista da sopra (o da sotto); `rise` alza il lato dietro */
  cap(r: UV4, x: number, y: number, z: number, w: number, d: number, down = false, rise = 0) {
    this.fac.quadUV(this.p(x - w / 2, y, z + d / 2), this.p(x + w / 2, y, z + d / 2), this.p(x + w / 2, y + rise, z - d / 2), this.p(x - w / 2, y + rise, z - d / 2), [0, down ? -1 : 1, 0], r);
  }
  /** specchio d'acqua tondo, ritagliato dalla tessera WATER */
  water(y: number, r: number) {
    const n = this.fine ? 22 : 10, [u0, v0, u1, v1] = tileUV(TILE.WATER), k = 0.46, o = this.p(0, y, 0);
    const v = Array.from({ length: n }, (_, i) => this.p(Math.sin((i / n) * Math.PI * 2) * r, y, Math.cos((i / n) * Math.PI * 2) * r));
    this.fac.poly([o, ...v], v.flatMap((_, i) => [0, i + 1, ((i + 1) % n) + 1]), [0, 1, 0], (p) => [(u0 + u1) / 2 + ((p[0] - o[0]) / r) * (u1 - u0) * k, (v0 + v1) / 2 + ((p[2] - o[2]) / r) * (v1 - v0) * k]);
  }
  /**
   * File di finestre su una parete lunga `len`, centrata in (x, z) e rivolta verso `ry`.
   * Alcune si accendono di notte, sempre le stesse. `skip` lascia libero un tratto al centro.
   */
  windows(x: number, z: number, ry: number, len: number, step: number, floors: { y: number; w: number; h: number; tile?: number; sill?: boolean }[], skip = 0) {
    const n = Math.max(1, Math.floor(len / step)), c = Math.cos(ry), s = Math.sin(ry);
    for (let i = 0; i < n; i++) {
      const t = (i - (n - 1) / 2) * (len / n);
      if (Math.abs(t) < skip / 2) continue;
      for (const f of floors) {
        const X = x + t * c + 0.04 * s, Z = z - t * s + 0.04 * c;
        this.face(litUV(tileUV(f.tile ?? TILE.TALL), this.p(X, f.y, Z)), X, f.y, Z, f.w, f.h, ry);
        if (this.fine && f.sill !== false) this.sub(X, Z, ry, () => this.box(0, f.y - 0.12, 0.08, f.w + 0.25, 0.12, 0.28, 0xe4dfd2, { bottom: true }));
      }
    }
  }

  /** parapetto a colonnine da (x0, z0) a (x1, z1) */
  railing(x0: number, z0: number, x1: number, z1: number, y: number, h: number, color = 0xe4dfd2) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    this.sub((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), () => {
      this.box(0, y + h - 0.12, 0, L + 0.15, 0.12, 0.24, color, { bottom: true });
      if (!this.fine) { this.box(0, y, 0, L, h - 0.12, 0.08, color, { top: false }); return; }
      const n = Math.max(2, Math.round(L / 0.5));
      this.row(n, (i, t) => this.box((t - 0.5) * L, y, 0, i % 6 ? 0.1 : 0.22, h - 0.12, i % 6 ? 0.1 : 0.22, color, { top: false }));
    });
  }
  /** asta con bandiera (striscia 0-3 della tessera FLAGS) */
  flag(x: number, y: number, z: number, h: number, i: number, ry = 0) {
    this.cyl(x, y, z, 0.04, h, 5, 0xd8d8d4, 0.03);
    const r = sub(TILE.FLAGS, 0.01, i / 4 + 0.01, 0.75, (i + 1) / 4 - 0.01), w = 1.5, c = Math.cos(ry), s = Math.sin(ry);
    this.face(r, x + (w / 2) * c, y + h - 1.1, z - (w / 2) * s, w, 1, ry);
    this.face([r[2], r[1], r[0], r[3]], x + (w / 2) * c, y + h - 1.1, z - (w / 2) * s, w, 1, ry + Math.PI);
  }
  /** figura in pietra alta `h` */
  statue(x: number, y: number, z: number, h: number, color = 0xd9d4c6) {
    const k = h / 1.8;
    if (this.fine) {
      // veste a pieghe, busto, un braccio piegato sul petto e uno lungo il fianco che regge il panneggio
      this.lathe(x, y, z, [[0.3 * k, 0], [0.26 * k, 0.12 * k], [0.21 * k, 0.6 * k], [0.15 * k, 1.02 * k], [0.21 * k, 1.36 * k], [0.06 * k, 1.5 * k]], 9, color);
      this.ball(x, y + 1.66 * k, z + 0.02 * k, 0.11 * k, color, 0.145 * k, 8);
      const b = (a: number[], c: number[], t: number) => this.beam(x + a[0] * k, y + a[1] * k, z + a[2] * k, x + c[0] * k, y + c[1] * k, z + c[2] * k, t * k, t * k, color);
      b([0.2, 1.4, 0], [0.3, 1.08, 0.06], 0.11); b([0.3, 1.1, 0.04], [0.06, 1.2, 0.24], 0.09);
      b([-0.2, 1.4, 0], [-0.31, 1.02, 0.02], 0.11); b([-0.31, 1.04, 0.02], [-0.27, 0.35, 0.14], 0.13); b([0.22, 1.36, 0.1], [-0.2, 0.75, 0.16], 0.1);
      return;
    }
    this.lathe(x, y, z, [[0.3 * k, 0], [0.24 * k, 0.5 * k], [0.19 * k, 0.95 * k], [0.27 * k, 1.35 * k], [0.09 * k, 1.5 * k], [0.13 * k, 1.64 * k], [0, 1.8 * k]], 8, color);
  }
}

// ---------- sistemi di riferimento: origine a metà della facciata, +z verso chi la guarda, +x alla sua destra ----------
/** (lx, lz) e (rx, rz): estremi sinistro e destro della facciata per chi la guarda */
export function frame(lx: number, lz: number, rx: number, rz: number) {
  const w = Math.hypot(rx - lx, rz - lz), dx = (rx - lx) / w, dz = (rz - lz) / w, x = (lx + rx) / 2, z = (lz + rz) / 2;
  return { x, z, w, a: Math.atan2(-dz, dx), p: (u: number, v: number): [number, number] => [x + u * dx - v * dz, z + u * dz + v * dx] };
}
export type Frame = ReturnType<typeof frame>;
export const go = (k: Kit, f: Frame) => k.at(f.x, f.z, f.a);
/** rettangolo d'ingombro in un sistema di riferimento */
export const solid = (f: Frame, u: number, v: number, w: number, d: number) => [...f.p(u - w / 2, v - d / 2), ...f.p(u + w / 2, v - d / 2), ...f.p(u + w / 2, v + d / 2), ...f.p(u - w / 2, v + d / 2)];
export const round = (x: number, z: number, r: number) => Array.from({ length: 8 }, (_, i) => [x + Math.sin((i * Math.PI) / 4) * r, z + Math.cos((i * Math.PI) / 4) * r]).flat();
