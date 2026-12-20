// Ponti: parapetti, travate e archi sui bordi (linee preparate da tools/bridges.ts). La strada resta piana.
// Si disegnano coi pezzi di kit.ts, negli stessi disegni degli edifici del blocco.
import { low } from './collide';
import { Kit, lit } from './kit';
import { TILE, tileUV } from './facade';
import type { GeoBuilder } from './geo';
import type { Props } from './props';

/**
 * p: linea sul bordo del ponte (esterno alla sinistra del verso). Stili semplici: r strada, a autostrada, t sterrate e
 * servizio, f passerelle, b ferrovia; modellati: G girevole, i ferro battuto, m mattoni, p pietra, l legno, A arco, T travata.
 */
export interface Fence { p: number[]; s: string }
export interface Cabin { x: number; z: number; a: number }

const STONE = 0xe9e4d8, BRICK = 0xa5604a, CONCRETE = 0xb4b3ad, STEEL = 0x9aa3a8, IRON = 0x24332e, GREEN = 0x3f5f55, WOOD = 0x7a5637, WHITE = 0xe8eaea, RUST = 0x6e4a3c, GIRDER = 0x5d6f6a;

/** posizione a `s` metri dall'inizio della linea, con la direzione (locale: x lungo il ponte, z verso fuori) */
function walk(p: number[]) {
  const cum = [0];
  for (let i = 2; i < p.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
  const L = cum[cum.length - 1];
  return { L, n: cum.length - 1, at(s: number) {
    let i = 0; while (i < cum.length - 2 && cum[i + 1] < s) i++;
    const l = cum[i + 1] - cum[i] || 1, t = (s - cum[i]) / l, dx = (p[2 * i + 2] - p[2 * i]) / l, dz = (p[2 * i + 3] - p[2 * i + 1]) / l;
    return { x: p[2 * i] + dx * l * t, z: p[2 * i + 1] + dz * l * t, a: Math.atan2(-dz, dx) };
  } };
}

/** lanterna: di notte i vetri si accendono */
function lantern(k: Kit, y: number) {
  k.cyl(0, y, 0, 0.05, 0.5, 5, IRON);
  k.box(0, y + 0.5, 0, 0.26, 0.05, 0.26, IRON, { bottom: true });
  const uv = lit(tileUV(TILE.TALL), 2);
  for (let i = 0; i < 4; i++) k.sub(0, 0, (i * Math.PI) / 2, () => k.face(uv, 0, y + 0.55, 0.11, 0.2, 0.32));
  k.spire(0, y + 0.87, 0, 0.32, 0.2, IRON);
}

function fence(k: Kit, f: Fence) {
  const w = walk(f.p), { L } = w, p = f.p, fine = k.fine;
  /** trave che segue la linea a quota y, spostata di `o` verso l'esterno */
  const rail = (y: number, wide: number, thick: number, color: number, o = 0) => {
    for (let i = 0; i + 3 < p.length; i += 2) {
      const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1, nx = (-(p[i + 3] - p[i + 1]) / l) * o, nz = ((p[i + 2] - p[i]) / l) * o;
      k.beam(p[i] + nx, y, p[i + 1] + nz, p[i + 2] + nx, y, p[i + 3] + nz, wide, thick, color);
    }
  };
  /** ripete `g` ogni `step` metri circa, capi compresi */
  const posts = (step: number, g: (i: number, n: number, s: number) => void, pad = 0.15) => {
    const n = Math.max(1, Math.round((L - 2 * pad) / step));
    for (let i = 0; i <= n; i++) { const s = pad + ((L - 2 * pad) * i) / n, q = w.at(s); k.sub(q.x, q.z, q.a, () => g(i, n, s)); }
    return n;
  };
  /** bordo dell'impalcato: cordolo sopra, fianco fino sotto l'acqua */
  const deck = (color: number, top = 0.14) => rail((top - 0.8) / 2, 0.34, top + 0.8, color);
  /** fra una stazione e la seguente: travi a quote qualsiasi */
  const span = (n: number, pad: number, g: (a: { x: number; z: number }, b: { x: number; z: number }, i: number, t0: number, t1: number) => void) => {
    const S = (i: number) => pad + ((L - 2 * pad) * i) / n;
    for (let i = 0; i < n; i++) g(w.at(S(i)), w.at(S(i + 1)), i, i / n, (i + 1) / n);
  };

  switch (f.s) {
    case 'r':
      deck(CONCRETE, 0.2);
      posts(fine ? 2 : 5, () => k.box(0, 0.2, 0, 0.09, 0.85, 0.12, STEEL, { top: false }));
      rail(1.08, 0.1, 0.08, STEEL); rail(0.65, 0.05, 0.06, STEEL); if (fine) rail(0.4, 0.05, 0.06, STEEL);
      break;
    case 'a':
      deck(CONCRETE, 0.16);
      posts(fine ? 2.5 : 8, () => k.box(0, 0.1, 0.05, 0.1, 0.72, 0.14, STEEL));
      rail(0.66, 0.08, 0.3, 0xb9c0c3, -0.06); if (fine) rail(0.98, 0.08, 0.08, STEEL);
      break;
    case 't':
      deck(CONCRETE, 0.12);
      posts(fine ? 2.2 : 4.5, () => k.box(0, 0.12, 0, 0.07, 0.88, 0.07, STEEL));
      rail(0.98, 0.06, 0.06, STEEL); rail(0.55, 0.05, 0.05, STEEL);
      break;
    case 'f':
      deck(0x8d8f8a, 0.08);
      posts(fine ? 1.5 : 4.5, () => k.box(0, 0.08, 0, 0.06, 0.94, 0.06, IRON));
      rail(1.05, 0.08, 0.06, IRON); rail(0.6, 0.03, 0.03, IRON); if (fine) { rail(0.82, 0.03, 0.03, IRON); rail(0.35, 0.03, 0.03, IRON); }
      break;
    case 'b':
      deck(CONCRETE, 0.1);
      rail(0.6, 0.06, 1, GIRDER); rail(1.12, 0.3, 0.06, GIRDER);
      if (fine) posts(2, () => k.box(0, 0.1, 0, 0.08, 1, 0.24, GIRDER, { top: false }));
      break;

    case 'm': { // spalletta di mattoni con copertina in pietra, pilastri e lanterne ai capi
      deck(STONE, 0.1);
      rail(0.5, 0.36, 0.82, BRICK); rail(0.96, 0.5, 0.12, STONE);
      posts(6, (i, n) => {
        const end = i === 0 || i === n, e = end ? 0.62 : 0.46, h = end ? 1.3 : 1.02;
        k.box(0, 0, 0, e, h, e, BRICK, { top: false }); k.box(0, h, 0, e + 0.16, 0.12, e + 0.16, STONE, { bottom: true });
        if (end) lantern(k, h + 0.12); else if (fine) k.ball(0, h + 0.28, 0, 0.17, STONE, 0.17, 8);
      }, 0.31);
      break;
    }
    case 'p': { // balaustra in pietra
      deck(STONE, 0.22); rail(1, 0.36, 0.14, STONE);
      const n = posts(3.2, (i, m) => {
        const end = i === 0 || i === m;
        k.box(0, 0.1, 0, 0.5, 1.05, 0.5, STONE, { top: false }); k.box(0, 1.15, 0, 0.62, 0.1, 0.62, STONE, { bottom: true });
        if (end) lantern(k, 1.25); else k.ball(0, 1.42, 0, 0.2, STONE, 0.2, 8);
      }, 0.25);
      const per = fine ? 7 : 3;
      span(n, 0.25, (a, b) => k.row(per, (_, t) => {
        const u = 0.14 + t * 0.72, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
        if (fine) k.lathe(x, 0.2, z, [[0.07, 0], [0.11, 0.2], [0.05, 0.5], [0.08, 0.74]], 6, STONE); else k.box(x, 0.2, z, 0.16, 0.74, 0.16, STONE, { top: false });
      }));
      break;
    }
    case 'i': { // ferro battuto: campi con la croce, lanterne ai capi
      deck(0x8d8f8a, 0.1); rail(1.1, 0.1, 0.07, GREEN); rail(0.2, 0.05, 0.05, GREEN); if (fine) rail(0.95, 0.04, 0.04, GREEN);
      const n = posts(1.5, (i, m) => {
        const end = i === 0 || i === m;
        k.box(0, 0.08, 0, end ? 0.2 : 0.07, end ? 1.3 : 1, end ? 0.2 : 0.07, GREEN); if (end) lantern(k, 1.38);
      }, 0.12);
      span(n, 0.12, (a, b, i) => {
        if (fine || i % 2 === 0) k.beam(a.x, 0.2, a.z, b.x, 0.95, b.z, 0.03, 0.035, GREEN);
        if (fine || i % 2) k.beam(a.x, 0.95, a.z, b.x, 0.2, b.z, 0.03, 0.035, GREEN);
        if (fine) k.sub((a.x + b.x) / 2, (a.z + b.z) / 2, 0, () => k.ball(0, 0.575, 0, 0.07, 0xb89a4e, 0.07, 6));
      });
      break;
    }
    case 'l': { // legno
      rail(-0.3, 0.3, 0.8, 0x5f432b); rail(1.06, 0.2, 0.07, WOOD); rail(0.78, 0.05, 0.16, WOOD); if (fine) rail(0.3, 0.05, 0.14, WOOD);
      const n = posts(1.9, (i, m) => k.box(0, 0, 0, 0.15, i === 0 || i === m ? 1.3 : 1.03, 0.15, WOOD), 0.1);
      if (fine) span(n, 0.1, (a, b, i) => i % 2 ? k.beam(a.x, 0.7, a.z, b.x, 0.35, b.z, 0.04, 0.1, WOOD) : k.beam(a.x, 0.35, a.z, b.x, 0.7, b.z, 0.04, 0.1, WOOD));
      break;
    }
    case 'G': case 'T': { // travata: G bassa dei ponti girevoli, T alta della ferrovia
      const rly = f.s === 'T', c = rly ? RUST : 0x4c6b7a, top = rly ? 4.6 : 1.9, m = rly ? 0.26 : 0.16;
      deck(rly ? CONCRETE : STEEL, 0.1);
      rail(0.28, m, 0.28, c); rail(1.08, 0.06, 0.06, c, -0.12);
      const n = Math.max(4, 2 * Math.round(L / (rly ? 7 : 4.4))), y = (t: number) => (t < 1e-6 || t > 1 - 1e-6 ? 0.3 : top);
      span(n, 0.2, (a, b, i, t0, t1) => {
        k.beam(a.x, y(t0), a.z, b.x, y(t1), b.z, m, m, c); // corrente superiore e montanti inclinati
        if (i) k.beam(a.x, 0.3, a.z, a.x, top, a.z, m * 0.7, m * 0.7, c);
        if (i && i < n - 1) { const up = i < n / 2; k.beam(a.x, up ? top : 0.3, a.z, b.x, up ? 0.3 : top, b.z, m * 0.5, m * 0.5, c); }
      });
      break;
    }
    case 'A': { // arco in acciaio coi tiranti
      deck(CONCRETE, 0.2);
      posts(fine ? 2 : 5, () => k.box(0, 0.2, 0, 0.08, 0.85, 0.1, STEEL, { top: false }));
      rail(1.08, 0.1, 0.08, STEEL); rail(0.65, 0.05, 0.06, STEEL);
      if (L < 12) break;
      const n = fine ? 14 : 8, H = Math.min(8, L * 0.2), y = (t: number) => 0.2 + H * 4 * t * (1 - t);
      const o = 0.3, out = (q: { x: number; z: number; a?: number }) => { const a = (q as { a: number }).a; return [q.x + Math.sin(a) * o, q.z + Math.cos(a) * o]; };
      span(n, 0.4, (a, b, i, t0, t1) => {
        const [ax, az] = out(a), [bx, bz] = out(b);
        k.beam(ax, y(t0), az, bx, y(t1), bz, 0.4, 0.5, WHITE);
        if (i && (fine || i % 2)) k.beam(ax, 0, az, ax, y(t0), az, 0.07, 0.07, WHITE);
      });
      break;
    }
  }
}

/** casello del guardiano: facciata verso la strada, con la sbarra alzata accanto */
function cabin(k: Kit) {
  k.box(0, 0, 0, 2.5, 0.25, 2.5, CONCRETE); k.box(0, 0.25, 0, 2.2, 2.4, 2.2, 0xd9b98a, { top: false });
  k.hip(0, 2.65, 0, 2.2, 2.2, 0.8, 0, 0.35);
  k.face(TILE.DOOR, 0.45, 0.25, 1.12, 0.85, 2);
  const uv = lit(tileUV(TILE.TALL), 2);
  k.face(uv, -0.55, 1.1, 1.12, 0.7, 1);
  for (const s of [1, -1]) k.face(uv, s * 1.12, 1.1, 0, 1, 1, (s * Math.PI) / 2);
}

export function* buildBridges(fences: Fence[], cabins: Cabin[], walls: GeoBuilder, roofs: GeoBuilder, fac: GeoBuilder, fine: boolean): Generator<void, void> {
  const k = new Kit(walls, roofs, fac, fine);
  k.at(0, 0, 0);
  for (const f of fences) { fence(k, f); yield; }
  for (const c of cabins) { k.sub(c.x, c.z, c.a, () => cabin(k)); yield; }
}

/** toglie le decorazioni a caso che finirebbero contro un parapetto (anche dei ponti del blocco accanto) */
export function clearBridges(P: Props, fences: Fence[]) {
  const hit = (x: number, z: number, pad: number) => fences.some(({ p }) => {
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(x - p[i] - t * ex, z - p[i + 1] - t * ez) < pad) return true;
    }
    return false;
  });
  const gone: [number, number][] = [];
  const drop = (a: number[], n: number, pad: number) => { for (let i = a.length - n; i >= 0; i -= n) if (hit(a[i], a[i + 1], pad)) { gone.push([a[i], a[i + 1]]); a.splice(i, n); } };
  drop(P.trees, 5, 1.6); drop(P.bushes, 4, 1.3); drop(P.lamps, 3, 0.35); drop(P.benches, 3, 0.8); drop(P.bins, 3, 0.5); drop(P.boats, 4, 3.6);
  if (gone.length) P.solids = P.solids.filter((q) => { let x = 0, z = 0; for (let i = 0; i < q.length; i += 2) { x += q[i]; z += q[i + 1]; } x /= q.length / 2; z /= q.length / 2; return !gone.some(([a, b]) => Math.abs(a - x) < 0.05 && Math.abs(b - z) < 0.05); });
}

/** ingombri dei parapetti (a tratti corti, come li cerca `obstaclesNear`) e dei caselli */
export function bridgeSolids(fences: Fence[], cabins: Cabin[]): number[][] {
  const out: number[][] = [];
  for (const { p, s } of fences) for (let i = 0; i + 3 < p.length; i += 2) {
    const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], L = Math.hypot(ex, ez), n = Math.ceil(L / 4);
    if (L < 0.01) continue;
    // più spessi verso fuori: un'auto veloce non li salta in un fotogramma
    const nx = -ez / L, nz = ex / L, a = s === 'm' || s === 'p' ? -0.2 : -0.1, b = 0.5;
    for (let k = 0; k < n; k++) {
      const x0 = p[i] + (ex * k) / n, z0 = p[i + 1] + (ez * k) / n, x1 = p[i] + (ex * (k + 1)) / n, z1 = p[i + 1] + (ez * (k + 1)) / n;
      const q = [x0 + nx * a, z0 + nz * a, x1 + nx * a, z1 + nz * a, x1 + nx * b, z1 + nz * b, x0 + nx * b, z0 + nz * b];
      out.push('GT'.includes(s) ? q : low(q, 1.15, s !== 'm'));
    }
  }
  for (const { x, z, a } of cabins) out.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([u, v]) => { const c = Math.cos(a) * 1.15, s = Math.sin(a) * 1.15; return [x + u * c + v * s, z - u * s + v * c]; }));
  return out;
}
