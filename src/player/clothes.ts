// Ricette dei capi: per ogni vestito i dettagli in rilievo che lo fanno sembrare un capo vero.
// Coordinate nello spazio del corpo in posa di riposo (metri, y in alto); ctx.front dice da che parte è il davanti.
import * as THREE from 'three';
import { Detail, hemTubes, metal, paint, second, tie, tint, under, type Col, type Ctx, type Hem, type Hit } from './garments';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const smooth = THREE.MathUtils.smoothstep;
const ok = (h: (Hit | null)[]) => h.filter((x): x is Hit => !!x);
const lift = (h: Hit, d: number): Hit => ({ p: h.p.clone().addScaledVector(h.n, d), n: h.n, vi: h.vi });

// ---------- appoggi sulla superficie ----------
/** davanti (o dietro) del busto, alla x e all'altezza date */
const onTorso = (c: Ctx, x: number, y: number, back = false) => { const o = c.torso(y); o.x = x; return c.cast(o, V(0, 0, back ? -c.front : c.front)); };
const torsoPath = (c: Ctx, pts: [number, number][], back = false) => ok(pts.map(([x, y]) => onTorso(c, x, y, back)));
/** giro completo attorno al busto: a = 0 davanti, poi verso +x */
const torsoAt = (c: Ctx, y: number, a: number) => c.cast(c.torso(y), V(Math.sin(a), 0, Math.cos(a) * c.front));
const torsoRing = (c: Ctx, y: number, n = 40) => ok(Array.from({ length: n }, (_, i) => torsoAt(c, y, (i / n) * Math.PI * 2)));
/** sul fianco di un arto: a = angolo attorno all'asse partendo dal lato esterno (verso fuori dal corpo), positivo verso il davanti */
function onLimb(c: Ctx, side: 'l' | 'r', kind: 'leg' | 'arm', s: number, a: number) {
  const p = c.limb(side, kind, s), axis = c.limb(side, kind, s + 0.05).sub(c.limb(side, kind, s - 0.05)).normalize();
  const out = V(Math.sign(p.x) || 1, 0, 0).addScaledVector(axis, -axis.x * (Math.sign(p.x) || 1)).normalize();
  const fwd = V(0, 0, c.front).addScaledVector(axis, -axis.z * c.front).normalize();
  return c.cast(p, out.multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a)).normalize());
}
const steps = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
const SIDES = ['l', 'r'] as const;

/** l'orlo più alto: lo scollo */
const neckHem = (c: Ctx) => c.hems.filter((h) => h.closed && h.y > c.ref.neck - 0.12).sort((a, b) => b.y - a.y)[0];
const otherHems = (c: Ctx, skip?: Hem) => c.hems.filter((h) => h !== skip);
/** angolo attorno al collo (0 davanti) e direzione orizzontale verso fuori */
function around(c: Ctx, p: THREE.Vector3) {
  const o = p.clone().sub(c.torso(p.y)).setY(0).normalize();
  return { o, a: Math.atan2(o.x, o.z * c.front) };
}

// ---------- pezzi ricorrenti ----------
/** colletto: fascia in piedi attorno allo scollo e risvolto che scende sulle spalle; aperto davanti */
function collar(d: Detail, c: Ctx, o: { h: number; fold: number; point: number; gap: number; col?: ReturnType<typeof tint>; rib?: number; stand?: boolean }) {
  const neck = neckHem(c);
  if (!neck) return;
  const pts = neck.pts.map((p, i) => ({ p, vi: neck.vi[i], ...around(c, p) }))
    .map((x) => ({ ...x, a2: x.a < 0 ? x.a + Math.PI * 2 : x.a }))
    .filter((x) => x.a2 > o.gap && x.a2 < Math.PI * 2 - o.gap)
    .sort((a, b) => a.a2 - b.a2);
  if (pts.length < 4) return;
  const col = o.col ?? tint(0.97);
  const r0: number[] = [], r1: number[] = [], r2: number[] = [], r1b: number[] = [];
  const edge: { p: THREE.Vector3; vi: number }[] = [];
  const q = V();
  for (const x of pts) {
    const base = x.p.clone().addScaledVector(x.o, -0.002);
    const top = x.p.clone().addScaledVector(UP, o.h).addScaledVector(x.o, 0.003);
    r0.push(d.vert(base, x.o, x.a2 * 0.05, 0, x.vi, col, o.rib));
    r1.push(d.vert(top, x.o, x.a2 * 0.05, o.h, x.vi, col, o.rib));
    if (o.stand) continue;
    // risvolto: dal bordo in alto giù fino sulla stoffa, più lungo verso le punte davanti
    const f = Math.cos(x.a);
    const drop = o.h + o.fold + o.point * smooth(f, 0.2, 0.97);
    const hit = c.cast(c.torso(top.y - drop), x.o.clone().setY(0.0).normalize().add(V(0, 0, 0)));
    const low = hit ? hit.p.clone().addScaledVector(hit.n, 0.004) : top.clone().addScaledVector(x.o, 0.02).addScaledVector(UP, -drop);
    const n = low.clone().sub(top).cross(V(-x.o.z, 0, x.o.x)).normalize();
    if (n.dot(x.o) < 0) n.negate();
    r1b.push(d.vert(q.copy(top).addScaledVector(x.o, 0.002), n, x.a2 * 0.05, 0, x.vi, col));
    r2.push(d.vert(low, n, x.a2 * 0.05, drop, hit?.vi ?? x.vi, col));
    edge.push({ p: low.clone().addScaledVector(n, 0.0008), vi: hit?.vi ?? x.vi });
  }
  // bordo del risvolto: un filo più scuro che lo stacca dalla maglia
  if (edge.length > 2) d.tube(edge, 0.0022, tint(0.8), { sides: 5 });
  for (let i = 0; i < pts.length - 1; i++) {
    d.quad(r0[i], r0[i + 1], r1[i + 1], r1[i]);
    if (!o.stand) d.quad(r1b[i], r1b[i + 1], r2[i + 1], r2[i]);
  }
}

/** cerniera al centro davanti, con il cursore in alto */
function zipper(d: Detail, c: Ctx, y0: number, y1: number, x = 0) {
  const path = torsoPath(c, steps(y0, y1, 16).map((y) => [x, y] as [number, number]));
  d.ribbon(path, 0.012, 0.0018, tint(0.88));
  d.ribbon(path, 0.0055, 0.0032, metal());
  const top = path[path.length - 3];
  if (!top) return;
  const side = V().crossVectors(UP, top.n).normalize();
  d.box(top.p.clone().addScaledVector(top.n, 0.006).addScaledVector(UP, -0.009), side.multiplyScalar(0.0045), UP.clone().multiplyScalar(0.011), top.n.clone().multiplyScalar(0.0016), top.vi, metal());
}

function belt(d: Detail, c: Ctx, color = '#2b1d14') {
  const y = c.ref.waist - 0.022;
  const ring = torsoRing(c, y);
  d.ribbon(ring, 0.032, 0.0035, paint(color), { closed: true });
  const f = torsoAt(c, y, 0);
  if (f) {
    const side = V().crossVectors(UP, f.n).normalize();
    d.box(f.p.clone().addScaledVector(f.n, 0.006), side.clone().multiplyScalar(0.022), UP.clone().multiplyScalar(0.019), f.n.clone().multiplyScalar(0.0025), f.vi, metal('#b7b2a6'));
    d.box(f.p.clone().addScaledVector(f.n, 0.0078), side.clone().multiplyScalar(0.015), UP.clone().multiplyScalar(0.012), f.n.clone().multiplyScalar(0.001), f.vi, paint(color));
  }
  // passanti
  for (const a of [0.5, -0.5, 1.35, -1.35, 2.5, -2.5, Math.PI]) {
    const loop = ok(steps(c.ref.waist - 0.048, c.ref.waist + 0.002, 3).map((yy) => torsoAt(c, yy, a)));
    d.ribbon(loop, 0.011, 0.0058, tint(0.93));
  }
}

function backPockets(d: Detail, c: Ctx, stitch: ReturnType<typeof paint>, top = c.ref.waist - 0.05, w = 0.068, h = 0.078) {
  for (const s of [-1, 1]) {
    const grid = steps(top, top - h, 5).map((y, i) => steps(-w / 2, w / 2, 5).map((x) => onTorso(c, s * 0.068 + x * (1 - (i === 4 ? 0.15 : 0)), y - (i === 4 ? 0.012 * (1 - Math.abs(x) / (w / 2)) : 0), true)));
    d.panel(grid, 0.0026, tint(0.97), stitch);
  }
}

function frontPocketSeams(d: Detail, c: Ctx, stitch: ReturnType<typeof paint>, rivets = false) {
  for (const s of [-1, 1]) {
    const path = torsoPath(c, steps(0, 1, 8).map((t) => [s * (0.055 + 0.07 * Math.pow(t, 0.7)), c.ref.waist - 0.004 - 0.07 * t * t] as [number, number]));
    d.ribbon(path, 0.0028, 0.0016, stitch);
    if (rivets && path.length) d.disc(path[path.length - 1], 0.0032, 0.0018, metal('#b08d57'));
  }
}

function fly(d: Detail, c: Ctx, stitch: ReturnType<typeof paint>) {
  const pts: [number, number][] = steps(0, 1, 10).map((t) => {
    const y = c.ref.waist - 0.01 - 0.095 * t;
    return [0.02 * (1 - smooth(t, 0.75, 1)), y];
  });
  d.ribbon(torsoPath(c, pts), 0.0028, 0.0016, stitch);
}

/** tasche laterali sulle cosce (cargo): pezza, patta e bottone */
function cargoPockets(d: Detail, c: Ctx, s0: number, s1: number) {
  for (const side of SIDES) {
    const grid = steps(s0, s1, 5).map((s) => steps(-0.5, 0.5, 4).map((a) => onLimb(c, side, 'leg', s, a)));
    d.panel(grid, 0.004, tint(0.97), tint(0.78));
    const flap = steps(s0 - 0.02, s0 + 0.07, 3).map((s) => steps(-0.56, 0.56, 4).map((a) => onLimb(c, side, 'leg', s, a)));
    d.panel(flap, 0.0075, tint(0.92), tint(0.78));
    const b = onLimb(c, side, 'leg', s0 + 0.055, 0);
    if (b) d.disc(lift(b, 0.0075), 0.0045, 0.0025, tint(0.7));
  }
}

/** suola: il contorno del piede preso dai vertici bassi della scarpa, allargato ed estruso */
function soles(d: Detail, c: Ctx, h: number, upper: string, lower: string, split = 0.45) {
  const all = c.covered();
  for (const side of SIDES) {
    const sx = Math.sign(c.bone(`foot_${side}`).x);
    const mine = all.filter((x) => Math.sign(x.p.x) === sx);
    if (!mine.length) continue;
    const minY = Math.min(...mine.map((x) => x.p.y));
    const low = mine.filter((x) => x.p.y < minY + 0.05);
    // inviluppo convesso in xz
    const pts = low.map((x) => x.p).sort((a, b) => a.x - b.x || a.z - b.z);
    const cross = (o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
    const lo: THREE.Vector3[] = [], hi: THREE.Vector3[] = [];
    for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of [...pts].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    const hull = [...lo.slice(0, -1), ...hi.slice(0, -1)];
    if (hull.length < 3) continue;
    const mid = hull.reduce((s, p) => s.add(p), V()).divideScalar(hull.length).setY(0);
    // contorno fitto e un po' più largo del piede
    const ring: THREE.Vector3[] = [];
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i], b = hull[(i + 1) % hull.length], k = Math.max(1, Math.ceil(a.distanceTo(b) / 0.012));
      for (let j = 0; j < k; j++) ring.push(a.clone().lerp(b, j / k).setY(0));
    }
    for (const p of ring) { const o = p.clone().sub(mid).normalize(); p.addScaledVector(o, 0.006); }
    const near = (p: THREE.Vector3) => low.reduce((best, x) => (x.p.distanceToSquared(p) < best.p.distanceToSquared(p) ? x : best), low[0]).vi;
    const g0 = c.ref.ground;
    const ys: [number, string][] = [[g0, lower], [g0 + h * split, lower], [g0 + h * split, upper], [g0 + h, upper]];
    const rows = ys.map(([y, col]) => ring.map((p) => {
      const q = p.clone().setY(y);
      return d.vert(q, p.clone().sub(mid).setY(0).normalize(), q.x * 3, y * 3, near(q), paint(col));
    }));
    const m = ring.length;
    for (const [a, b] of [[0, 1], [2, 3]]) for (let i = 0; i < m; i++) d.quad(rows[a][i], rows[a][(i + 1) % m], rows[b][(i + 1) % m], rows[b][i]);
    // sotto e sopra
    for (const [row, y, n, col] of [[rows[0], ys[0][0], -1, lower], [rows[3], ys[3][0], 1, upper]] as const) {
      const cv = d.vert(mid.clone().setY(y), V(0, n, 0), 0, 0, near(mid.clone().setY(y)), paint(col));
      const ring2 = row.map((_, i) => d.vert(ring[i].clone().setY(y), V(0, n, 0), 0, 0, near(ring[i].clone().setY(y)), paint(col)));
      for (let i = 0; i < m; i++) d.idx.push(cv, ring2[i], ring2[(i + 1) % m]);
    }
  }
}

/** lacci incrociati tra coppie di occhielli (sinistra, destra), dall'alto verso la punta */
function laces(d: Detail, pairs: [Hit, Hit][], col: ReturnType<typeof paint>, eyelets = false) {
  for (let i = 0; i < pairs.length; i++) {
    const [L, R] = pairs[i];
    if (eyelets) for (const h of [L, R]) d.disc(h, 0.0026, 0.0012, metal('#9aa0a6'), 8);
    if (i === pairs.length - 1) {
      // l'ultimo giro è dritto
      d.tube([{ p: lift(L, 0.0025).p, vi: L.vi }, { p: lift(R, 0.0025).p, vi: R.vi }], 0.0018, col, { sides: 5 });
      continue;
    }
    const [L2, R2] = pairs[i + 1];
    for (const [a, b] of [[L, R2], [R, L2]]) {
      const m = a.p.clone().lerp(b.p, 0.5).addScaledVector(a.n.clone().add(b.n).normalize(), 0.004);
      d.tube([{ p: lift(a, 0.0025).p, vi: a.vi }, { p: m, vi: a.vi }, { p: lift(b, 0.0025).p, vi: b.vi }], 0.0018, col, { sides: 5 });
    }
  }
}
/** coppie di occhielli sul collo del piede, da t0 a t1 lungo caviglia → pianta */
function footPairs(c: Ctx, side: 'l' | 'r', t0: number, t1: number, n: number, w = 0.013) {
  const f = c.bone(`foot_${side}`), b = c.bone(`ball_${side}`);
  const dir = b.clone().sub(f).setY(0).normalize(), sv = V().crossVectors(UP, dir).normalize();
  const out: [Hit, Hit][] = [];
  // verso l'alto e un po' in avanti: sul collo del piede, non fuori dall'apertura della caviglia
  const up = UP.clone().addScaledVector(dir, 0.7).normalize();
  for (const t of steps(t0, t1, n)) {
    const o = f.clone().lerp(b, t).add(V(0, -0.02, 0));
    const L = c.cast(o.clone().addScaledVector(sv, w * (1 - t * 0.3)), up), R = c.cast(o.clone().addScaledVector(sv, -w * (1 - t * 0.3)), up);
    if (L && R) out.push([L, R]);
  }
  return out;
}
/** coppie di occhielli sul davanti della caviglia (scarpe alte, stivaletti) */
function anklePairs(c: Ctx, side: 'l' | 'r', s0: number, s1: number, n: number, w = 0.014) {
  const out: [Hit, Hit][] = [];
  for (const s of steps(s0, s1, n)) {
    const a = Math.atan2(w, 0.05);
    const L = onLimb(c, side, 'leg', s, Math.PI / 2 - a), R = onLimb(c, side, 'leg', s, Math.PI / 2 + a);
    if (L && R) out.push([L, R]);
  }
  return out;
}

function sideStripe(d: Detail, c: Ctx, col: ReturnType<typeof tint>) {
  for (const side of SIDES) {
    const f = c.bone(`foot_${side}`), b = c.bone(`ball_${side}`);
    const dir = b.clone().sub(f).setY(0).normalize();
    const out = V().crossVectors(UP, dir).normalize();
    if (Math.sign(out.x) !== Math.sign(f.x)) out.negate();
    const path = ok(steps(0.05, 0.75, 9).map((t) => c.cast(f.clone().lerp(b, t).add(V(0, 0.012 - 0.03 * t, 0)), out.clone().add(V(0, 0.15, 0)).normalize())));
    d.ribbon(path, 0.011, 0.0015, col);
  }
}

function heelTab(d: Detail, c: Ctx, col: ReturnType<typeof tint>, s = 1.93) {
  for (const side of SIDES) {
    const h = onLimb(c, side, 'leg', s, -Math.PI / 2);
    if (!h) continue;
    const sv = V().crossVectors(UP, h.n).normalize();
    d.box(h.p.clone().addScaledVector(h.n, 0.003), sv.multiplyScalar(0.011), UP.clone().multiplyScalar(0.016), h.n.clone().multiplyScalar(0.003), h.vi, col);
  }
}

/** cappuccio abbassato: rotolo attorno al collo, grosso dietro e sottile davanti, più la stoffa sulla schiena */
function hood(d: Detail, c: Ctx, neck: Hem) {
  const m = neck.pts.length;
  const R = neck.pts.map((p) => 0.009 + 0.03 * smooth(-Math.cos(around(c, p).a), -0.55, 0.85));
  const path = neck.pts.map((p, i) => { const { o } = around(c, p); return { p: p.clone().addScaledVector(o, R[i] * 0.8).addScaledVector(UP, -R[i] * 0.3), vi: neck.vi[i] }; });
  d.tube(path, (t) => { const r = R[Math.round(t * (m - 1))]; return [r * 0.7, r]; }, tint(0.97), { closed: neck.closed, sides: 10 });
  const yTop = neck.y - 0.03;
  const back = steps(yTop, yTop - 0.17, 6).map((y, i) => steps(-1, 1, 7).map((u) => onTorso(c, u * (0.1 - i * 0.008), y, true)));
  d.panel(back, 0.012, tint(0.95), tint(0.82));
}
/** capi che hanno già la loro falda, o che entrano nei pantaloni (tute) */
export const SKIRTED = new Set(['blazer', 'tux', 'parka', 'raincoat', 'coat', 'trench', 'robe', 'gown', 'santa', 'bodysuit', 'jumpsuit', 'jumphood', 'space', 'diver', 'vest', 'skinsuit', 'dark', 'armor', 'clownsuit', 'hoodgown', 'ghostsuit']);
/** falda sotto la vita (cappotti, vestaglie, kilt): segue le cosce; gap = apertura davanti in radianti */
export function skirt(d: Detail, c: Ctx, o: { y1: number; flare: number; gap?: number; y0?: number; lift?: number; col?: Col; hem?: Col; pleats?: number; thick?: number; rib?: number }) {
  const y0 = o.y0 ?? c.ref.hem + 0.125, gap = o.gap ?? 0, n = o.pleats ? 96 : 44, R = Math.max(3, Math.round((y0 - o.y1) / 0.055)), z0 = c.torso(y0).z, col = o.col ?? tint(0.985), rows: number[][] = [];
  const A = Array.from({ length: n + 1 }, (_, i) => gap + ((Math.PI * 2 - gap * 2) * i) / n), top = A.map((a) => torsoAt(c, y0, a));
  const edge: { p: THREE.Vector3; vi: number; mix?: [number, number][] }[] = [], wide = A.map((_, i) => { const h = top[i] ?? top.find((x) => x)!; return Math.hypot(h.p.x, h.p.z - z0); });
  for (let r = 0; r <= R; r++) {
    const t = r / R, y = y0 + (o.y1 - y0) * t, row: number[] = [];
    // mai più stretta delle cosce, e non si restringe scendendo
    const need = A.map((a) => (y < c.ref.hem + 0.08 ? c.girth(y, a, z0) + 0.03 : 0)), R1 = A.map((_, i) => { let m = 0; for (let k = -2; k <= 2; k++) m = Math.max(m, need[(i + k + n) % n] - Math.abs(k) * 0.003); return m; });
    A.forEach((a, i) => {
      const h = top[i] ?? top.find((x) => x)!, out = V(Math.sin(a), 0, Math.cos(a) * c.front), wave = o.pleats ? 0.006 * (i % 2 ? 1 : -1) * Math.min(1, t * 4) : 0.005 * Math.sin(a * 9) * t;
      const on = r && y > c.ref.hem - 0.02 ? torsoAt(c, y, a) : null;
      if (r) wide[i] = Math.max(wide[i], R1[i], on ? Math.hypot(on.p.x, on.p.z - z0) : 0);
      const p = V(0, y, z0).addScaledVector(out, wide[i] + (o.lift ?? 0.0015) + 0.003 * Math.min(1, t * 2) + o.flare * t + wave);
      // in alto segue il bacino, in basso le gambe; al centro metà e metà, così camminando non si strappa
      const vi = h.vi, k = smooth(y0 - y, 0, y0 - c.ref.hem - 0.01) * 0.97, right = smooth(p.x, -0.06, 0.06), at = (s: number) => c.near(p.clone().setX(s * Math.max(0.05, s * p.x)), 'leg');
      const id = d.vert(p, out, a * 0.13, y, vi, r === R && o.hem ? o.hem : col); row.push(id);
      if (k > 0.01) d.mix.set(id, [[vi, 1 - k], ...(right > 0.01 ? [[at(1), k * right] as [number, number]] : []), ...(right < 0.99 ? [[at(-1), k * (1 - right)] as [number, number]] : [])]);
      if (r === R) edge.push({ p, vi, mix: d.mix.get(id) });
    });
    rows.push(row);
  }
  for (let r = 0; r < R; r++) for (let i = 0; i < n; i++) d.quad(rows[r][i], rows[r][i + 1], rows[r + 1][i + 1], rows[r + 1][i]);
  d.tube(edge, o.thick ?? 0.004, o.hem ?? tint(o.rib ? 0.86 : 0.93), { sides: 6, rib: o.rib ?? 0 });
}
/** risvolti della giacca, dal collo al bottone (y0), con la camicia di sotto */
function lapels(d: Detail, c: Ctx, y0: number, w: number, wide: number, col: Col, shirt = true) {
  const y1 = c.ref.neck - 0.035;
  for (const s of [-1, 1]) {
    const grid = steps(0, 1, 10).map((t) => { const y = y1 + (y0 - y1) * t, inner = w * (1 - t), out = wide * (t < 0.42 ? 0.55 + 0.45 * (t / 0.42) : 1 - (t - 0.42) / 0.62); return steps(0, 1, 4).map((u) => onTorso(c, s * (inner + out * u), y)); });
    d.panel(grid.filter((r) => r.every((h) => h)), 0.0065, col, tint(0.72));
  }
  if (shirt) collar(d, c, { h: 0.022, fold: 0.012, point: 0.03, gap: 0.14, col: under(0.97) });
}
/** collo della giacca, dietro e ai lati */
const jacketCollar = (d: Detail, c: Ctx, col: Col, fold = 0.03) => collar(d, c, { h: 0.016, fold, point: 0.012, gap: 0.75, col });
const cuffs = (d: Detail, c: Ctx, s: number, col: Col, r = 0.009) => { for (const side of SIDES) { const ring = ok(steps(0, 5.8, 12).map((a) => onLimb(c, side, 'arm', s, a))); if (ring.length > 3) d.tube(ring.map((h) => ({ p: h.p.clone().addScaledVector(h.n, -r * 0.3), vi: h.vi })), r, col, { closed: true, sides: 6 }); } };
const buttons = (d: Detail, c: Ctx, ys: number[], x: number, col: Col, r = 0.0062) => { for (const y of ys) { const h = onTorso(c, x, y); if (h) d.disc(lift(h, 0.002), r, 0.0028, col); } };
const flapPockets = (d: Detail, c: Ctx, y: number, x = 0.095, w = 0.062, h = 0.022, col = tint(0.92)) => { for (const s of [-1, 1]) d.panel(steps(y, y - h, 3).map((yy) => steps(-w / 2, w / 2, 4).map((q) => onTorso(c, s * x + q, yy))), 0.004, col, tint(0.7)); };
const ringBelt = (d: Detail, c: Ctx, y: number, w: number, col: Col, buckle?: Col, up = 0.005) => {
  d.ribbon(torsoRing(c, y), w, up, col, { closed: true }); const f = torsoAt(c, y, 0);
  if (f && buckle) { const sv = V().crossVectors(UP, f.n).normalize(); d.box(f.p.clone().addScaledVector(f.n, up + 0.003), sv.multiplyScalar(w * 0.62), UP.clone().multiplyScalar(w * 0.55), f.n.clone().multiplyScalar(0.003), f.vi, buckle); }
};
const neckLow = (c: Ctx, neck?: Hem) => (neck?.pts.reduce((m, p) => Math.min(m, p.y), 9) ?? c.ref.neck) - 0.004;
/** camicia: abbottonatura, colletto, bottoni */
function placket(d: Detail, c: Ctx, y1: number, o: { h: number; fold: number; point: number; gap: number }, btn = paint('#e9e5dc')) {
  const neck = neckHem(c); collar(d, c, o); hemTubes(d, otherHems(c, neck), 0.005, tint(0.95));
  const y0 = neckLow(c, neck), plk = torsoPath(c, steps(y0, y1, 16).map((y) => [0, y] as [number, number]));
  d.ribbon(plk, 0.026, 0.0018, tint(0.98)); for (let y = y0 - 0.025; y > y1 + 0.02; y -= 0.075) { const h = onTorso(c, 0, y); if (h) d.disc(lift(h, 0.0018), 0.0045, 0.002, btn); }
}
/** foglio che scende dalle spalle: mantelli */
function drape(d: Detail, c: Ctx, y1: number, w0: number, w1: number, out: number, col: Col, points = 0) {
  const n = 20, R = 14, yT = c.ref.neck - 0.045, rows: number[][] = [], back = [0.3, 0.5].map((k) => onTorso(c, 0, yT - k * 0.4, true)?.p.z ?? -0.14), zb = Math.min(...back.map((z) => z * c.front)) * c.front;
  for (let r = 0; r <= R; r++) {
    const t = r / R, row: number[] = [];
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1, w = w0 + (w1 - w0) * Math.pow(t, 0.7), drop = points ? Math.abs(Math.sin(((i / n) * points) * Math.PI)) * 0.09 * smooth(t, 0.8, 1) : 0;
      const p = V(u * w, yT - (yT - y1) * t + (1 - Math.abs(u) ** 2) * 0.02 * (1 - t) + drop, 0), curve = Math.abs(u) ** 3 * (0.17 * (1 - smooth(t, 0, 0.35)) + 0.04);
      p.z = zb - c.front * (0.022 + out * Math.pow(t, 0.8) + 0.012 * Math.sin(u * 9) * t) + c.front * curve;
      if (r === 0) p.z += c.front * 0.05 * (1 - Math.abs(u)); row.push(d.vert(p, V(u * 0.3, 0.1, -c.front), u, t, c.near(t < 0.45 ? p : V(p.x * 0.4, Math.max(0.95, p.y), p.z), 'torso'), col));
    }
    rows.push(row);
  }
  for (let r = 0; r < R; r++) for (let i = 0; i < n; i++) d.quad(rows[r][i], rows[r][i + 1], rows[r + 1][i + 1], rows[r + 1][i]);
}
/** scatola arrotondata sulla schiena (zaini) */
function pack(d: Detail, c: Ctx, y: number, hw: number, hh: number, hd: number, col: Col, z = 0) {
  const h = onTorso(c, 0, y, true); if (!h) return; const o = h.p.clone().add(V(0, 0, -c.front * (hd + z))), vi = c.near(V(0, y, h.p.z), 'torso'), n = 8, rows: number[][] = [];
  // superquadrica: spigoli morbidi
  const pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.45);
  for (let i = 0; i <= n; i++) { const f = -Math.PI / 2 + (Math.PI * i) / n, row: number[] = []; for (let j = 0; j <= 16; j++) { const a = (j / 16) * Math.PI * 2, q = V(pw(Math.cos(f)) * pw(Math.cos(a)) * hw, pw(Math.sin(f)) * hh, pw(Math.cos(f)) * pw(Math.sin(a)) * hd); row.push(d.vert(q.clone().add(o), q, j * 0.02, i * 0.03, vi, col)); } rows.push(row); }
  for (let i = 0; i < n; i++) for (let j = 0; j < 16; j++) d.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
}
const straps = (d: Detail, c: Ctx, w: number, col: Col, y1 = 1.12) => { for (const s of [-1, 1]) { const f = torsoPath(c, steps(c.ref.neck - 0.05, y1, 12).map((y, i) => [s * (0.085 + 0.035 * Math.max(0, i - 6) / 6), y] as [number, number])); d.ribbon(f, w, 0.004, col); } };
/** suola e fasce sul piede nudo */
function bareFoot(d: Detail, c: Ctx, h: number, up: string, low: string, bands: [number, number][]) {
  soles(d, c, h, up, low, 0.5);
  for (const side of SIDES) { const f = c.bone(`foot_${side}`), b = c.bone(`ball_${side}`), dir = b.clone().sub(f).setY(0).normalize(), sv = V().crossVectors(UP, dir).normalize();
    for (const [t, w] of bands) { const o = f.clone().lerp(b, t).add(V(0, t > 0.9 ? 0 : -0.02, 0)); d.ribbon(ok(steps(-1.5, 1.5, 13).map((a) => c.cast(o, sv.clone().multiplyScalar(Math.sin(a)).add(V(0, Math.cos(a), 0)).normalize()))), w, 0.006, tint(1.02)); } }
}

// ---------- i capi ----------
export const DETAILS: Record<string, (d: Detail, c: Ctx) => void> = {
  tshirt(d, c) {
    const neck = neckHem(c);
    if (neck) hemTubes(d, [neck], 0.0062, tint(0.93), 1);
    hemTubes(d, otherHems(c, neck), 0.0042, tint(0.96));
  },
  tank(d, c) { hemTubes(d, c.hems, 0.0036, tint(0.94), 1); },
  polo(d, c) {
    const neck = neckHem(c);
    collar(d, c, { h: 0.02, fold: 0.018, point: 0.025, gap: 0.16 });
    hemTubes(d, otherHems(c, neck), 0.0055, tint(0.92), 1);
    const y0 = (neck?.pts.reduce((m, p) => Math.min(m, p.y), 9) ?? c.ref.neck) - 0.005;
    const plk = torsoPath(c, steps(y0, y0 - 0.1, 8).map((y) => [0, y] as [number, number]));
    d.ribbon(plk, 0.024, 0.0018, tint(0.97));
    for (const y of [y0 - 0.025, y0 - 0.06, y0 - 0.092]) { const h = onTorso(c, 0, y); if (h) d.disc(lift(h, 0.0018), 0.0045, 0.0022, paint('#ecebe6')); }
  },
  shirt(d, c) {
    const neck = neckHem(c);
    collar(d, c, { h: 0.026, fold: 0.02, point: 0.04, gap: 0.12 });
    hemTubes(d, otherHems(c, neck), 0.0048, tint(0.95));
    const y0 = (neck?.pts.reduce((m, p) => Math.min(m, p.y), 9) ?? c.ref.neck) - 0.004;
    const plk = torsoPath(c, steps(y0, c.ref.waist - 0.01, 16).map((y) => [0, y] as [number, number]));
    d.ribbon(plk, 0.026, 0.0016, tint(0.98));
    d.ribbon(plk.map((h) => ({ ...h, p: h.p.clone().add(V(0.012, 0, 0)) })), 0.0018, 0.0022, tint(0.85));
    d.ribbon(plk.map((h) => ({ ...h, p: h.p.clone().add(V(-0.012, 0, 0)) })), 0.0018, 0.0022, tint(0.85));
    for (let y = y0 - 0.02; y > c.ref.waist + 0.01; y -= 0.075) { const h = onTorso(c, 0, y); if (h) d.disc(lift(h, 0.0016), 0.0042, 0.002, paint('#e9e5dc')); }
    // taschino
    const top = c.ref.neck - 0.13;
    const grid = steps(top, top - 0.075, 4).map((y, i) => steps(0.045, 0.11, 4).map((x) => onTorso(c, x * (c.front > 0 ? 1 : -1), y - (i === 3 ? 0.008 * (1 - Math.abs(x - 0.0775) / 0.0325) : 0))));
    d.panel(grid, 0.002, tint(0.98), tint(0.85));
  },
  hoodie(d, c) {
    const neck = neckHem(c);
    hemTubes(d, otherHems(c, neck), 0.0075, tint(0.86), 1);
    if (neck) {
      hood(d, c, neck);
      // cordini
      const yS = neck.pts.filter((p) => Math.cos(around(c, p).a) > 0.8).reduce((m, p) => Math.min(m, p.y), neck.y) - 0.004;
      for (const s of [-1, 1]) {
        const str = torsoPath(c, steps(0, 1, 9).map((t) => [s * (0.03 + 0.006 * t), yS - 0.13 * t] as [number, number])).map((h) => ({ p: lift(h, 0.005).p, vi: h.vi }));
        if (str.length < 3) continue;
        d.tube(str.slice(0, -1), 0.0023, paint('#e9e9e6'), { sides: 6 });
        d.tube(str.slice(-2), 0.0029, metal(), { sides: 6, cap: true });
      }
    }
    // tasca a marsupio
    const yb = c.ref.hem + 0.055, yt = yb + 0.12;
    const grid = steps(yt, yb, 5).map((y) => { const t = (y - yb) / (yt - yb); const w = 0.115 - 0.035 * t; return steps(-w, w, 7).map((x) => onTorso(c, x, y)); });
    d.panel(grid, 0.0042, tint(0.97), tint(0.82));
    for (const s of [-1, 1]) d.ribbon(torsoPath(c, steps(0, 1, 5).map((t) => [s * (0.112 - 0.034 * t), yb + 0.015 + (yt - yb - 0.015) * t] as [number, number])), 0.006, 0.0052, tint(0.78));
  },
  jacket(d, c) {
    const neck = neckHem(c);
    hemTubes(d, otherHems(c, neck), 0.0085, tint(0.82), 1);
    collar(d, c, { h: 0.032, fold: 0, point: 0, gap: 0.06, stand: true, col: tint(0.82), rib: 1 });
    zipper(d, c, c.ref.hem + 0.02, (neck?.y ?? c.ref.neck) + 0.02);
    // taschino con cerniera sul braccio sinistro
    const side = c.front > 0 ? 'l' : 'r';
    const grid = steps(0.28, 0.58, 5).map((s) => steps(-0.45, 0.45, 4).map((a) => onLimb(c, side, 'arm', s, a)));
    d.panel(grid, 0.0032, tint(0.95), tint(0.8));
    d.ribbon(ok(steps(-0.4, 0.4, 4).map((a) => onLimb(c, side, 'arm', 0.3, a))).map((h) => lift(h, 0.0032)), 0.004, 0.001, metal());
  },
  tracktop(d, c) {
    const neck = neckHem(c);
    hemTubes(d, otherHems(c, neck), 0.007, tint(0.86), 1);
    collar(d, c, { h: 0.035, fold: 0, point: 0, gap: 0.06, stand: true, col: tint(0.97) });
    zipper(d, c, c.ref.hem + 0.01, (neck?.y ?? c.ref.neck) + 0.03);
    for (const side of SIDES) for (const a of [0.55, 0.85]) {
      const path = ok(steps(-0.35, 1.82, 18).map((s) => onLimb(c, side, 'arm', s, a)));
      d.ribbon(path, 0.0065, 0.0016, paint('#f1f1f1'));
    }
  },
  leather(d, c) {
    const neck = neckHem(c);
    hemTubes(d, otherHems(c, neck), 0.0055, tint(0.85));
    collar(d, c, { h: 0.028, fold: 0.04, point: 0.06, gap: 0.42, col: tint(0.95) });
    // cerniera storta da chiodo: sale dritta a destra, poi taglia in diagonale verso la spalla
    const x0 = 0.045 * c.front, x1 = -0.08 * c.front, yKnee = c.ref.neck - 0.17;
    const pts: [number, number][] = steps(0, 1, 18).map((t) => {
      const y = c.ref.hem + 0.035 + (c.ref.neck - 0.045 - c.ref.hem - 0.035) * t;
      const k = smooth(y, yKnee - 0.02, c.ref.neck - 0.045);
      return [x0 + (x1 - x0) * k, y];
    });
    const path = torsoPath(c, pts);
    d.ribbon(path, 0.011, 0.0018, tint(0.8));
    d.ribbon(path, 0.0055, 0.0034, metal());
    // cintura in vita con fibbia sul fianco
    const yb = c.ref.hem + 0.035;
    d.ribbon(torsoRing(c, yb), 0.034, 0.004, tint(0.9), { closed: true });
    const fb = torsoAt(c, yb, 0.95);
    if (fb) { const sv = V().crossVectors(UP, fb.n).normalize(); d.box(fb.p.clone().addScaledVector(fb.n, 0.007), sv.multiplyScalar(0.02), UP.clone().multiplyScalar(0.02), fb.n.clone().multiplyScalar(0.0025), fb.vi, metal()); }
    // cerniere sui polsi e sul taschino
    for (const side of SIDES) d.ribbon(ok(steps(1.66, 1.88, 6).map((s) => onLimb(c, side, 'arm', s, -0.2))), 0.004, 0.0025, metal());
    d.ribbon(torsoPath(c, steps(0, 1, 5).map((t) => [(0.06 + 0.06 * t) * c.front, c.ref.neck - 0.12 + 0.02 * t] as [number, number])), 0.0045, 0.0025, metal());
  },
  jeans(d, c) {
    const stitch = paint('#c98a3a');
    for (const h of c.hems) hemTubes(d, [h], h.y > c.ref.waist - 0.06 ? 0.006 : 0.0095, h.y > c.ref.waist - 0.06 ? tint(0.95) : tint(1.25));
    belt(d, c);
    backPockets(d, c, stitch);
    frontPocketSeams(d, c, stitch, true);
    fly(d, c, stitch);
  },
  cargo(d, c) {
    for (const h of c.hems) hemTubes(d, [h], 0.0065, tint(0.94));
    belt(d, c, '#1d1d1b');
    backPockets(d, c, tint(0.78));
    frontPocketSeams(d, c, tint(0.78));
    cargoPockets(d, c, 0.42, 0.72);
  },
  chino(d, c) {
    for (const h of c.hems) hemTubes(d, [h], h.y > c.ref.waist - 0.06 ? 0.0055 : 0.0075, tint(1.04));
    belt(d, c, '#4a2f1c');
    frontPocketSeams(d, c, tint(0.8));
    for (const s of [-1, 1]) d.ribbon(torsoPath(c, steps(-0.03, 0.03, 4).map((x) => [s * 0.068 + x, c.ref.waist - 0.065] as [number, number]), true), 0.004, 0.0016, tint(0.72));
  },
  track(d, c) {
    for (const h of c.hems) hemTubes(d, [h], h.y > c.ref.waist - 0.06 ? 0.007 : 0.009, tint(0.85), 1);
    for (const s of [-1, 1]) {
      const str = torsoPath(c, steps(0, 1, 6).map((t) => [s * (0.012 + 0.004 * t), c.ref.waist - 0.012 - 0.075 * t] as [number, number])).map((h) => ({ p: lift(h, 0.004).p, vi: h.vi }));
      if (str.length < 3) continue;
      d.tube(str.slice(0, -1), 0.0022, paint('#ececea'), { sides: 6 });
      d.tube(str.slice(-2), 0.0028, metal(), { sides: 6, cap: true });
    }
  },
  shorts(d, c) {
    for (const h of c.hems) hemTubes(d, [h], h.y > c.ref.waist - 0.06 ? 0.006 : 0.008, tint(1.06));
    belt(d, c);
    backPockets(d, c, tint(0.8));
    cargoPockets(d, c, 0.3, 0.58);
  },
  // ---------- forme nuove ----------
  longtee(d, c) { const neck = neckHem(c); if (neck) hemTubes(d, [neck], 0.0062, tint(0.93), 1); hemTubes(d, otherHems(c, neck), 0.0045, tint(0.96)); },
  jersey(d, c) { const neck = neckHem(c); if (neck) hemTubes(d, [neck], 0.0075, second(), 1); hemTubes(d, otherHems(c, neck), 0.0055, second()); },
  bball(d, c) { hemTubes(d, c.hems, 0.0065, second(), 1); },
  sweater(d, c) { const neck = neckHem(c); if (neck) hemTubes(d, [neck], 0.0105, tint(0.9), 1); hemTubes(d, otherHems(c, neck), 0.0085, tint(0.88), 1); },
  turtle(d, c) { const neck = neckHem(c); if (neck) { hemTubes(d, [neck], 0.011, tint(0.95), 1); d.tube(neck.pts.map((p, i) => ({ p: p.clone().add(V(0, -0.022, 0)).addScaledVector(around(c, p).o, 0.004), vi: neck.vi[i] })), 0.011, tint(0.92), { closed: neck.closed, sides: 7, rib: 1 }); } hemTubes(d, otherHems(c, neck), 0.007, tint(0.88), 1); },
  cardigan(d, c) {
    const neck = neckHem(c); hemTubes(d, otherHems(c, neck), 0.0085, tint(0.88), 1); collar(d, c, { h: 0.02, fold: 0.012, point: 0.03, gap: 0.14, col: under(0.97) });
    for (const s of [-1, 1]) d.ribbon(torsoPath(c, steps(0, 1, 16).map((t) => [s * (t < 0.6 ? 0.064 * (1 - t / 0.6) + 0.004 : 0.004), c.ref.neck - 0.035 - (c.ref.neck - 0.06 - c.ref.hem) * t] as [number, number])), 0.02, 0.006, tint(0.86), { rib: 1 });
    buttons(d, c, [1.19, 1.12, 1.05, 0.98], 0, paint('#3a2a1c'), 0.007);
  },
  blazer(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck), 0.0058, tint(0.92)); jacketCollar(d, c, tint(0.94)); lapels(d, c, 1.17, 0.066, 0.052, tint(0.94)); skirt(d, c, { y1: c.ref.hem - 0.06, flare: 0.006, gap: 0.1 }); buttons(d, c, [1.155, 1.06], 0.006, paint('#1a1512'), 0.0075); flapPockets(d, c, 1.03); cuffs(d, c, 1.87, under(0.98), 0.0062);
    d.ribbon(torsoPath(c, [[0.075, 1.335], [0.1, 1.338], [0.125, 1.342]].map(([x, y]) => [x * c.front, y] as [number, number])), 0.013, 0.004, under(0.95)); d.ribbon(torsoPath(c, steps(1.155, c.ref.hem - 0.02, 8).map((y) => [0.004, y] as [number, number])), 0.0025, 0.003, tint(0.6)); },
  tux(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck), 0.0058, tint(0.92)); jacketCollar(d, c, second(0.95)); lapels(d, c, 1.12, 0.074, 0.05, second()); skirt(d, c, { y1: c.ref.hem - 0.06, flare: 0.006, gap: 0.1 }); buttons(d, c, [1.105], 0.006, second(0.8), 0.0085); cuffs(d, c, 1.87, under(0.98), 0.0062);
    // papillon
    const h = onTorso(c, 0, c.ref.neck - 0.04); if (h) for (const s of [-1, 1]) { const o = h.p.clone().add(V(s * 0.021, 0.004, c.front * 0.012)); d.box(o, V(0.018, 0, 0), V(0, 0.0125, 0), V(0, 0, 0.005), h.vi, tie()); d.box(h.p.clone().add(V(0, 0.004, c.front * 0.014)), V(0.006, 0, 0), V(0, 0.007, 0), V(0, 0, 0.006), h.vi, tie(0.8)); } },
  vest(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck).filter((h) => h.y < 1.2), 0.005, tint(0.9)); cuffs(d, c, 1.86, under(0.95), 0.0065); collar(d, c, { h: 0.024, fold: 0.016, point: 0.035, gap: 0.13, col: under(0.97) }); buttons(d, c, [1.235, 1.175, 1.115, 1.055, 1.0], 0, paint('#1b1613'), 0.006);
    for (const s of [-1, 1]) { d.ribbon(torsoPath(c, steps(0, 1, 9).map((t) => [s * 0.062 * (1 - t), c.ref.neck - 0.04 - (c.ref.neck - 0.04 - 1.25) * t] as [number, number])), 0.007, 0.004, tint(0.8)); d.ribbon(ok(steps(-0.6, 0.6, 7).map((a) => onLimb(c, s > 0 ? 'l' : 'r', 'arm', -0.06, a + 0.3))), 0.007, 0.004, tint(0.8)); d.panel(steps(1.06, 1.04, 2).map((y) => steps(0.055, 0.115, 4).map((x) => onTorso(c, s * x, y + (x - 0.055) * 0.12))), 0.003, tint(0.88), tint(0.65)); } },
  braces(d, c) { placket(d, c, c.ref.waist - 0.01, { h: 0.026, fold: 0.02, point: 0.035, gap: 0.12 });
    for (const s of [-1, 1]) { d.ribbon(torsoPath(c, steps(c.ref.neck - 0.045, c.ref.waist, 16).map((y) => [s * 0.088, y] as [number, number])), 0.026, 0.004, second()); d.ribbon(torsoPath(c, steps(0, 1, 16).map((t) => [s * (0.088 - 0.075 * Math.min(1, t * 1.6)), c.ref.neck - 0.045 - (c.ref.neck - 0.045 - c.ref.waist) * t] as [number, number]), true), 0.026, 0.004, second()); const h = onTorso(c, s * 0.088, c.ref.waist + 0.03); if (h) d.box(h.p.clone().addScaledVector(h.n, 0.006), V(0.016, 0, 0), V(0, 0.012, 0), h.n.clone().multiplyScalar(0.002), h.vi, metal()); } },
  bowling(d, c) { placket(d, c, c.ref.hem + 0.01, { h: 0.014, fold: 0.026, point: 0.05, gap: 0.24 }); d.panel(steps(1.36, 1.285, 4).map((y) => steps(0.05, 0.115, 4).map((x) => onTorso(c, x * c.front, y))), 0.0022, tint(0.985), tint(0.85)); },
  flannel(d, c) { placket(d, c, c.ref.hem + 0.01, { h: 0.024, fold: 0.022, point: 0.04, gap: 0.14 }); for (const s of [-1, 1]) { d.panel(steps(1.37, 1.29, 4).map((y) => steps(0.045, 0.115, 4).map((x) => onTorso(c, s * x, y))), 0.0024, tint(0.97), tint(0.8)); d.panel(steps(1.378, 1.352, 2).map((y) => steps(0.043, 0.117, 4).map((x) => onTorso(c, s * x, y))), 0.0045, tint(0.95), tint(0.8)); } },
  denimj(d, c) { const st = paint('#c98a3a'), neck = neckHem(c); hemTubes(d, otherHems(c, neck), 0.008, tint(1.06)); collar(d, c, { h: 0.024, fold: 0.03, point: 0.04, gap: 0.22, col: second() }); ringBelt(d, c, c.ref.hem + 0.055, 0.04, tint(1.04), undefined, 0.004);
    d.ribbon(torsoPath(c, steps(c.ref.neck - 0.05, c.ref.hem + 0.04, 16).map((y) => [0, y] as [number, number])), 0.032, 0.003, tint(1.03)); buttons(d, c, [1.42, 1.34, 1.26, 1.18, 1.1, 1.02], 0, metal('#b08d57'), 0.0065);
    for (const s of [-1, 1]) { d.panel(steps(1.36, 1.27, 4).map((y, i) => steps(0.045, 0.115, 5).map((x) => onTorso(c, s * x, y - (i === 3 ? 0.012 * (1 - Math.abs(x - 0.08) / 0.035) : 0)))), 0.0028, tint(0.98), st); d.panel(steps(1.368, 1.335, 3).map((y, i) => steps(0.043, 0.117, 5).map((x) => onTorso(c, s * x, y - (i === 2 ? 0.01 * (1 - Math.abs(x - 0.08) / 0.037) : 0)))), 0.0052, tint(1.04), st); const b = onTorso(c, s * 0.08, 1.338); if (b) d.disc(lift(b, 0.0055), 0.005, 0.002, metal('#b08d57')); for (const x of [0.05, 0.105]) d.ribbon(torsoPath(c, steps(1.26, 1.0, 8).map((y) => [s * (x - (1.26 - y) * 0.06), y] as [number, number])), 0.0026, 0.0018, st); } },
  puffer(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck), 0.011, tint(0.8)); collar(d, c, { h: 0.045, fold: 0, point: 0, gap: 0.07, stand: true, col: tint(0.95) }); zipper(d, c, c.ref.hem + 0.02, (neck?.y ?? c.ref.neck) + 0.01); flapPockets(d, c, 1.07, 0.11, 0.012, 0.09, tint(0.75)); },
  puffvest(d, c) { DETAILS.puffer(d, c); },
  racer(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck), 0.0065, second()); collar(d, c, { h: 0.024, fold: 0, point: 0, gap: 0.1, stand: true, col: second() }); zipper(d, c, c.ref.hem + 0.03, (neck?.y ?? c.ref.neck) + 0.005);
    for (const side of SIDES) { d.panel(steps(-0.12, 0.28, 4).map((s) => steps(-0.6, 0.6, 5).map((a) => onLimb(c, side, 'arm', s, a))), 0.012, second(0.96), tint(0.6)); d.panel(steps(0.85, 1.2, 4).map((s) => steps(-0.5, 0.5, 4).map((a) => onLimb(c, side, 'arm', s, a))), 0.009, second(0.92), tint(0.6)); }
    for (const s of [-1, 1]) d.ribbon(torsoPath(c, steps(c.ref.neck - 0.06, c.ref.hem + 0.03, 14).map((y) => [s * 0.085, y] as [number, number])), 0.022, 0.0025, second()); },
  windbreaker(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck), 0.0075, tint(0.85), 1); if (neck) hood(d, c, neck); zipper(d, c, c.ref.hem + 0.02, neckLow(c, neck)); flapPockets(d, c, 1.06, 0.1, 0.014, 0.085, tint(0.72)); },
  parka(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck).filter((h) => h.y > 1.2), 0.009, tint(0.85)); if (neck) { hood(d, c, neck); d.tube(neck.pts.map((p, i) => { const { o, a } = around(c, p); return { p: p.clone().addScaledVector(o, 0.022 + 0.03 * smooth(-Math.cos(a), -0.5, 0.9)).addScaledVector(UP, 0.014), vi: neck.vi[i] }; }), 0.017, second(), { closed: neck.closed, sides: 7 }); } skirt(d, c, { y1: 0.7, flare: 0.022, gap: 0.03 }); zipper(d, c, c.ref.hem + 0.04, neckLow(c, neck)); flapPockets(d, c, 1.03, 0.1, 0.085, 0.04); flapPockets(d, c, 1.36, 0.085, 0.07, 0.03); ringBelt(d, c, 1.1, 0.012, tint(0.7)); },
  raincoat(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck).filter((h) => h.y > 1.2), 0.008, tint(0.9)); if (neck) hood(d, c, neck); skirt(d, c, { y1: 0.55, flare: 0.05, gap: 0.02 }); d.ribbon(torsoPath(c, steps(neckLow(c, neck), c.ref.hem + 0.03, 14).map((y) => [0.012, y] as [number, number])), 0.03, 0.003, tint(0.95)); buttons(d, c, [1.4, 1.27, 1.14, 1.01], 0.012, metal(), 0.0075); flapPockets(d, c, 1.02, 0.11, 0.08, 0.035); },
  coat(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck).filter((h) => h.y > 1.2), 0.008, tint(0.9)); jacketCollar(d, c, tint(0.93), 0.045); lapels(d, c, 1.2, 0.062, 0.066, tint(0.93)); skirt(d, c, { y1: 0.47, flare: 0.045, gap: 0.05 }); for (const x of [-0.034, 0.034]) buttons(d, c, [1.17, 1.07, 0.98], x, paint('#17120e'), 0.0095); flapPockets(d, c, 1.02, 0.115, 0.075, 0.03); },
  trench(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck).filter((h) => h.y > 1.2), 0.007, tint(0.92)); collar(d, c, { h: 0.022, fold: 0.045, point: 0.05, gap: 0.3, col: tint(0.96) }); lapels(d, c, 1.24, 0.06, 0.07, tint(0.95), false); skirt(d, c, { y1: 0.45, flare: 0.06, gap: 0.03 }); ringBelt(d, c, 1.075, 0.042, tint(0.88), metal('#6a4a2a')); for (const x of [-0.045, 0.045]) buttons(d, c, [1.31, 1.2, 0.99], x, paint('#3a2616'), 0.0085); for (const side of SIDES) { const p = c.limb(side, 'arm', 0), sx = Math.sign(p.x); const g = steps(0.1, 0.19, 5).map((x) => c.cast(V(sx * x, 1.42, p.z), UP)); d.ribbon(ok(g), 0.03, 0.005, tint(0.9)); } cuffs(d, c, 1.7, tint(0.86), 0.007); },
  robe(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck).filter((h) => h.y > 1.2), 0.012, second(0.97)); for (const s of [-1, 1]) d.ribbon(torsoPath(c, steps(0, 1, 18).map((t) => [s * (0.072 * (1 - Math.min(1, t * 1.7)) + 0.01), c.ref.neck - 0.03 - (c.ref.neck - 0.03 - c.ref.hem - 0.03) * t] as [number, number])), 0.042, 0.009, second()); collar(d, c, { h: 0.018, fold: 0.03, point: 0.02, gap: 0.6, col: second() }); skirt(d, c, { y1: 0.46, flare: 0.04, gap: 0.07, hem: second() }); ringBelt(d, c, 1.06, 0.04, second(0.9)); const h = onTorso(c, 0.02, 1.06); if (h) { d.box(h.p.clone().addScaledVector(h.n, 0.012), V(0.018, 0, 0), V(0, 0.018, 0), V(0, 0, 0.012), h.vi, second(0.85)); for (const s of [-1, 1]) d.ribbon(torsoPath(c, steps(1.05, 0.94, 5).map((y) => [0.02 + s * (0.012 + (1.05 - y) * 0.12), y] as [number, number])), 0.024, 0.014, second(0.92)); } },
  bodysuit(d, c) { ringBelt(d, c, c.ref.waist - 0.012, 0.04, second(), second(0.8), 0.009); for (const a of [0.6, -0.6, 1.25, -1.25, 2.2, -2.2]) { const h = torsoAt(c, c.ref.waist - 0.012, a); if (h) { const sv = V().crossVectors(UP, h.n).normalize(); d.box(h.p.clone().addScaledVector(h.n, 0.016), sv.multiplyScalar(0.017), V(0, 0.021, 0), h.n.clone().multiplyScalar(0.009), h.vi, second(0.9)); } }
    // muscoli del busto cuciti
    for (const s of [-1, 1]) { d.ribbon(torsoPath(c, steps(0, 1, 12).map((t) => [s * (0.008 + 0.125 * t), 1.285 - 0.03 * Math.sin(t * 3.1) + 0.04 * t] as [number, number])), 0.005, 0.0025, tint(0.55)); for (const y of [1.2, 1.145, 1.09]) d.ribbon(torsoPath(c, steps(0.008, 0.07, 5).map((x) => [s * x, y] as [number, number])), 0.0035, 0.002, tint(0.6)); d.ribbon(torsoPath(c, steps(1.24, 1.05, 8).map((y) => [s * 0.074, y] as [number, number])), 0.0035, 0.002, tint(0.6)); for (const k of [1.35, 1.55, 1.75]) { const h = onLimb(c, s > 0 ? 'l' : 'r', 'arm', k, -0.5); if (h) d.box(h.p.clone().addScaledVector(h.n, 0.012), V(0.012, 0, 0), h.n.clone().multiplyScalar(0.02), V(0, 0.002, 0.002), h.vi, tint(0.8)); } }
    d.ribbon(torsoPath(c, steps(1.45, 1.05, 14).map((y) => [0, y] as [number, number])), 0.0035, 0.002, tint(0.6)); },
  jumpsuit(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck).filter((h) => h.y > 1.2), 0.007, tint(0.9)); collar(d, c, { h: 0.022, fold: 0.022, point: 0.03, gap: 0.16 }); zipper(d, c, c.ref.hem + 0.02, neckLow(c, neck)); ringBelt(d, c, 1.03, 0.034, tint(0.8), metal()); for (const s of [-1, 1]) d.panel(steps(1.37, 1.29, 4).map((y) => steps(0.05, 0.115, 4).map((x) => onTorso(c, s * x, y))), 0.0028, tint(0.96), tint(0.75)); },
  jumphood(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck).filter((h) => h.y > 1.2), 0.0085, tint(0.88), 1); if (neck) hood(d, c, neck); zipper(d, c, c.ref.hem + 0.02, neckLow(c, neck)); ringBelt(d, c, 1.03, 0.03, tint(0.82)); },
  gown(d, c) { const neck = neckHem(c); collar(d, c, { h: 0.035, fold: 0, point: 0, gap: 0, stand: true, col: tint(0.9) }); void neck; skirt(d, c, { y1: 0.12, flare: 0.13, gap: 0 }); buttons(d, c, steps(1.42, 1.0, 9), 0, metal('#a88a4a'), 0.0065); ringBelt(d, c, 1.04, 0.045, paint('#2a1a10'), metal('#a88a4a')); cuffs(d, c, 1.72, tint(0.8), 0.012);
    // mantellina sulle spalle
    const n = 40, rows = steps(0, 1, 6).map((t) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2, o = V(Math.sin(a), 0, Math.cos(a) * c.front), rx = 0.075 + 0.16 * Math.sqrt(t), rz = 0.075 + 0.085 * Math.sqrt(t), p = V(o.x * rx, c.ref.neck - 0.005 - 0.2 * t * t - 0.02 * t, -0.02 + o.z * rz); return d.vert(p, o.clone().add(V(0, 0.6, 0)), a, t, c.near(p.clone().setX(p.x * 0.8), 'torso'), tint(0.93)); }));
    for (let r = 0; r < 5; r++) for (let i = 0; i < n; i++) d.quad(rows[r][i], rows[r][i + 1], rows[r + 1][i + 1], rows[r + 1][i]); },
  santa(d, c) { const neck = neckHem(c), fur = paint('#f4f1ea'); collar(d, c, { h: 0.02, fold: 0.045, point: 0.01, gap: 0.02, col: fur }); cuffs(d, c, 1.8, fur, 0.017); void neck; skirt(d, c, { y1: 0.74, flare: 0.03, gap: 0.02, hem: fur }); const low: { p: THREE.Vector3; vi: number }[] = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2, h = torsoAt(c, c.ref.hem + 0.035, a) ?? torsoAt(c, 1.03, a), o = V(Math.sin(a), 0, Math.cos(a) * c.front), p = (h?.p.clone() ?? V(o.x * 0.21, 0, o.z * 0.17)).setY(0.745).addScaledVector(o, 0.045); return { p, vi: c.near(p, 'leg') }; }); d.tube(low, 0.02, fur, { closed: true, sides: 7 }); d.ribbon(torsoPath(c, steps(c.ref.neck - 0.07, c.ref.hem + 0.05, 14).map((y) => [0, y] as [number, number])), 0.055, 0.01, fur); ringBelt(d, c, 1.05, 0.055, paint('#15110e'), metal('#d9b24a'), 0.012); },
  space(d, c) { const neck = neckHem(c), g = paint('#9aa2aa'); void neck; const ring = (y: number, r: number, col: Col) => { const path = Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * Math.PI * 2; return { p: V(Math.sin(a) * 0.128, y, -0.012 + Math.cos(a) * 0.128), vi: c.near(V(Math.sin(a) * 0.1, y, Math.cos(a) * 0.1), 'torso') }; }); d.tube(path, r, col, { closed: true, sides: 8 }); }; ring(c.ref.neck + 0.03, 0.016, metal('#c2c8ce')); ring(c.ref.neck + 0.004, 0.012, paint('#d8541c')); cuffs(d, c, 1.82, metal('#c2c8ce'), 0.016); cuffs(d, c, 0.45, paint('#d8541c'), 0.008); ringBelt(d, c, 1.03, 0.03, g, metal());
    const h = onTorso(c, 0, 1.27); if (h) { d.box(h.p.clone().add(V(0, 0, c.front * 0.02)), V(0.075, 0, 0), V(0, 0.05, 0), V(0, 0, 0.022), h.vi, paint('#d9dde0')); for (const [x, col] of [[-0.045, '#d8321c'], [-0.015, '#2f6fd0'], [0.015, '#e8b23a']] as const) d.disc({ p: h.p.clone().add(V(x, 0.022, c.front * 0.042)), n: V(0, 0, c.front), vi: h.vi }, 0.008, 0.006, paint(col)); d.box(h.p.clone().add(V(0.005, -0.018, c.front * 0.043)), V(0.052, 0, 0), V(0, 0.013, 0), V(0, 0, 0.001), h.vi, paint('#1b2a2a')); for (const s of [-1, 1]) d.tube(steps(0, 1, 8).map((t) => { const p = V(s * (0.075 + 0.05 * Math.sin(t * 3.1)), 1.25 - 0.12 * t, h.p.z + c.front * (0.025 + 0.02 * Math.sin(t * 3.1))); return { p, vi: h.vi }; }), 0.009, paint(s > 0 ? '#3a6ab0' : '#b0392a'), { sides: 7 }); } },
  diver(d, c) { const cop = metal('#b87333'), path = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return { p: V(Math.sin(a) * 0.17, 1.46 - 0.018 * Math.abs(Math.cos(a)) , -0.02 + Math.cos(a) * 0.135), vi: c.near(V(Math.sin(a) * 0.14, 1.45, Math.cos(a) * 0.1), 'torso') }; }); d.tube(path, 0.02, cop, { closed: true, sides: 8 }); for (let i = 0; i < 8; i++) { const q = path[i * 5]; d.disc({ p: q.p.clone().add(V(0, 0.017, 0)), n: UP, vi: q.vi }, 0.011, 0.01, metal('#8a5524')); }
    for (const [y, w] of [[1.485, 0.14], [1.51, 0.115]]) d.tube(Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return { p: V(Math.sin(a) * w, y, -0.015 + Math.cos(a) * w * 0.9), vi: path[Math.floor(i * 1.25)].vi }; }), 0.02, cop, { closed: true, sides: 7 }); ringBelt(d, c, 1.02, 0.05, paint('#3a2616'), undefined, 0.006); for (const a of [0.35, -0.35, 1.1, -1.1, 2.4, -2.4]) { const h = torsoAt(c, 1.02, a); if (h) { const sv = V().crossVectors(UP, h.n).normalize(); d.box(h.p.clone().addScaledVector(h.n, 0.018), sv.multiplyScalar(0.03), V(0, 0.034, 0), h.n.clone().multiplyScalar(0.013), h.vi, paint('#5d6166')); } } cuffs(d, c, 1.8, paint('#7a2a1c'), 0.013); },
  slim(d, c) { DETAILS.jeans(d, c); }, flare(d, c) { DETAILS.jeans(d, c); }, baggy(d, c) { DETAILS.jeans(d, c); },
  jshorts(d, c) { DETAILS.jeans(d, c); },
  skinnyl(d, c) { DETAILS.chino(d, c); for (const side of SIDES) d.ribbon(ok(steps(0.15, 1.85, 16).map((s) => onLimb(c, side, 'leg', s, 0))), 0.004, 0.0018, tint(0.6)); },
  boxer(d, c) { // guantoni: un guscio grosso sulla mano, il pollice e il polsino bianco
    for (const side of SIDES) {
      const at = (s: number) => { const h = onLimb(c, side, 'arm', s, 0) ?? onLimb(c, side, 'arm', s, 1.5); return h ? { p: c.limb(side, 'arm', s), vi: h.vi } : null; }, path = [1.72, 1.9, 2.05, 2.25, 2.5, 2.75, 3.0, 3.2].map(at).filter((x): x is { p: THREE.Vector3; vi: number } => !!x);
      const n = path.length - 1, R = [0.045, 0.05, 0.058, 0.074, 0.084, 0.082, 0.066, 0.03]; if (n < 4) continue;
      d.tube(path, (t) => R[Math.min(7, Math.round(t * n))], tint(1), { sides: 14, cap: true });
      d.tube(path.slice(0, 3), 0.0585, paint('#f4f1ea'), { sides: 14 });
      const m = path[4]; d.tube([{ p: path[2].p.clone().add(V(0, 0.01, c.front * 0.05)), vi: m.vi }, { p: m.p.clone().add(V(0, 0.02, c.front * 0.085)), vi: m.vi }, { p: path[5].p.clone().add(V(0, 0.01, c.front * 0.07)), vi: m.vi }], 0.028, tint(0.94), { sides: 9, cap: true });
    }
  },
  bib(d, c) { const neck = neckHem(c); if (neck) hemTubes(d, [neck], 0.006, tint(0.93), 1); cuffs(d, c, 1.86, tint(0.92));
    d.panel(steps(1.02, 1.29, 8).map((y) => steps(-0.105, 0.105, 8).map((x) => onTorso(c, x, y))), 0.008, second(), second(0.75)); d.panel(steps(1.17, 1.24, 3).map((y) => steps(-0.055, 0.055, 4).map((x) => onTorso(c, x, y))), 0.013, second(0.93), second(0.7));
    for (const s of [-1, 1]) { for (const back of [false, true]) d.ribbon(torsoPath(c, steps(back ? 1.03 : 1.27, c.ref.neck - 0.012, 12).map((y, i, a) => [s * (back ? 0.03 + 0.07 * (i / (a.length - 1)) : 0.088 + 0.012 * (i / (a.length - 1))), y] as [number, number]), back), 0.036, 0.0075, second(0.96)); const h = onTorso(c, s * 0.088, 1.268); if (h) d.disc(lift(h, 0.009), 0.0145, 0.006, metal('#e8c04a')); } },
  ghostsuit(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck).filter((h) => h.y > 1.2), 0.0085, tint(0.9), 1); collar(d, c, { h: 0.02, fold: 0.035, point: 0.045, gap: 0.12, col: tint(0.95) }); zipper(d, c, c.ref.hem + 0.02, neckLow(c, neck)); flapPockets(d, c, 1.3, 0.095, 0.07, 0.03, tint(0.93)); ringBelt(d, c, 1.03, 0.045, paint('#2b2d31'), metal(), 0.007);
    for (const a of [0.8, -0.8, 1.6]) { const h = torsoAt(c, 1.03, a); if (h) { const sv = V().crossVectors(UP, h.n).normalize(); d.box(h.p.clone().addScaledVector(h.n, 0.028), sv.multiplyScalar(0.03), V(0, 0.04, 0), h.n.clone().multiplyScalar(0.018), h.vi, paint('#1b1c1f')); d.box(h.p.clone().addScaledVector(h.n, 0.048).add(V(0, 0.018, 0)), V().crossVectors(UP, h.n).normalize().multiplyScalar(0.01), V(0, 0.006, 0), h.n.clone().multiplyScalar(0.003), h.vi, paint('#d8301c')); } } },
  trainer(d, c) { const neck = neckHem(c); hemTubes(d, otherHems(c, neck).filter((h) => h.y > 1.2), 0.008, second(0.95)); collar(d, c, { h: 0.024, fold: 0.03, point: 0.03, gap: 0.12, col: second() }); zipper(d, c, c.ref.hem + 0.02, neckLow(c, neck)); for (const s of [-1, 1]) d.panel(steps(1.05, 1.13, 4).map((y) => steps(-0.035, 0.035, 4).map((q) => onTorso(c, s * 0.09 + q, y))), 0.005, second(0.95), second(0.7)); },
  dark(d, c) { ringBelt(d, c, c.ref.waist - 0.004, 0.05, paint('#17181b'), metal('#aab0b8'), 0.01);
    for (const a of [0.62, -0.62]) { const h = torsoAt(c, c.ref.waist - 0.004, a); if (h) { const sv = V().crossVectors(UP, h.n).normalize(); d.box(h.p.clone().addScaledVector(h.n, 0.022), sv.multiplyScalar(0.032), V(0, 0.027, 0), h.n.clone().multiplyScalar(0.013), h.vi, paint('#2a2c31')); } }
    const f = onTorso(c, 0, 1.24); if (f) { const n = V(0, 0, c.front), z = f.p.clone().addScaledVector(n, 0.02); d.box(z, V(0.078, 0, 0), V(0, 0.05, 0), n.clone().multiplyScalar(0.022), f.vi, paint('#23252a')); const L = ['#d8301c', '#3a8ad8', '#d8301c', '#e8e4da']; for (let i = 0; i < 4; i++) d.box(z.clone().add(V(-0.05 + i * 0.033, 0.022, c.front * 0.024)), V(0.011, 0, 0), V(0, 0.009, 0), V(0, 0, 0.004), f.vi, paint(L[i])); for (const y of [-0.004, -0.02, -0.034]) d.box(z.clone().add(V(0.012, y, c.front * 0.023)), V(0.045, 0, 0), V(0, 0.004, 0), V(0, 0, 0.003), f.vi, metal()); d.box(z.clone().add(V(-0.056, -0.018, c.front * 0.023)), V(0.012, 0, 0), V(0, 0.018, 0), V(0, 0, 0.003), f.vi, paint('#3a8ad8')); }
    for (const s of [-1, 1]) for (const x of [0.07, 0.1, 0.13, 0.16]) d.ribbon(torsoPath(c, steps(1.31, 1.44, 6).map((y) => [s * x, y] as [number, number])), 0.012, 0.006, paint('#2c2e33')); for (const y of [1.33, 1.42]) d.ribbon(torsoPath(c, steps(-0.17, 0.17, 14).map((x) => [x, y] as [number, number])), 0.01, 0.009, paint('#6a6f78')); },
  armor(d, c) { ringBelt(d, c, c.ref.waist - 0.004, 0.035, second(0.9), undefined, 0.008); cuffs(d, c, 1.84, tint(0.8), 0.012); cuffs(d, c, 1.02, second(0.8), 0.01);
    const f = onTorso(c, 0, 1.31); if (f) { d.disc(lift(f, 0.002), 0.036, 0.006, metal('#8a9098'), 20); d.disc(lift(f, 0.007), 0.027, 0.005, paint('#d8f6ff'), 20); }
    for (const s of [-1, 1]) { d.panel(steps(1.24, 1.42, 7).map((y) => steps(0.045, 0.165, 7).map((x) => onTorso(c, s * x, y))), 0.011, tint(1), tint(0.5)); for (const q of [0, 1, 2]) d.panel([1.075 + q * 0.03, 1.098 + q * 0.03].map((y) => steps(0.012, 0.1, 5).map((x) => onTorso(c, s * x, y))), 0.007, second(1), second(0.6)); } },
  armorp(d, c) { for (const side of SIDES) { d.panel(steps(0.86, 1.14, 4).map((s) => steps(-0.6, 0.6, 5).map((a) => onLimb(c, side, 'leg', s, Math.PI / 2 + a))), 0.012, tint(1), tint(0.5)); d.panel(steps(0.3, 0.72, 5).map((s) => steps(-0.7, 0.7, 5).map((a) => onLimb(c, side, 'leg', s, Math.PI / 2 + a))), 0.008, second(1), second(0.6)); } hemTubes(d, c.hems.filter((h) => h.y < 0.6), 0.008, tint(0.7)); },
  clownsuit(d, c) { const neck = neckHem(c), y = neck?.y ?? c.ref.neck, o = c.torso(y - 0.03); cuffs(d, c, 1.8, tint(0.95), 0.02);
    // gorgiera a pieghe
    for (const [r0, r1, dy] of [[0.06, 0.175, 0], [0.06, 0.14, 0.024]]) { const rows = [0, 1].map((k) => Array.from({ length: 73 }, (_, i) => { const a = (i / 72) * Math.PI * 2, r = k ? r1 : r0, w = k ? 0.013 * (i % 2 ? 1 : -1) : 0, p = V(Math.sin(a) * r, y + 0.034 + dy + w - (k ? 0.008 : 0), o.z + Math.cos(a) * r); return d.vert(p, V(0, 1, 0), 0, 0, c.near(p, 'torso'), tint(k ? 1.03 : 0.86)); })); for (let i = 0; i < 72; i++) { d.quad(rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]); d.quad(rows[0][i + 1], rows[0][i], rows[1][i], rows[1][i + 1]); } }
    for (const yy of [1.36, 1.24, 1.12]) { const h = onTorso(c, 0, yy); if (h) for (const [r, k] of [[0.026, 0], [0.021, 0.011], [0.013, 0.021]]) d.disc(lift(h, 0.002 + k), r, 0.012, second(1 - k * 3), 12); }
    skirt(d, c, { y1: c.ref.hem - 0.045, flare: 0.03, pleats: 1, col: tint(0.98) }); },
  hoodgown(d, c) { cuffs(d, c, 1.9, tint(0.85), 0.012); skirt(d, c, { y1: 0.13, flare: 0.11 }); d.ribbon(torsoRing(c, 1.05), 0.022, 0.006, tint(0.7), { closed: true }); },
  protonpack(d, c) { pack(d, c, 1.2, 0.135, 0.2, 0.045, paint('#1d1f23')); pack(d, c, 1.31, 0.07, 0.07, 0.03, paint('#3a3d44'), 0.085); straps(d, c, 0.04, paint('#23252a'));
    const b = onTorso(c, 0, 1.12, true); if (!b) return; const z = b.p.z - c.front * 0.105, vi = c.near(V(0, 1.2, b.p.z), 'torso'), ring = (y: number, r: number, t: number, col: Col, dz = 0) => d.tube(Array.from({ length: 24 }, (_, i) => ({ p: V(Math.sin((i / 24) * 6.2832) * r, y + Math.cos((i / 24) * 6.2832) * r, z - c.front * dz), vi })), t, col, { closed: true, sides: 7 });
    ring(1.1, 0.075, 0.02, paint('#2b2d33')); ring(1.1, 0.05, 0.008, metal('#8a9098'), 0.012); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, p = V(Math.sin(a) * 0.075, 1.1 + Math.cos(a) * 0.075, z - c.front * 0.022); d.tube([{ p, vi }, { p: p.clone().add(V(0, 0, -c.front * 0.008)), vi }], 0.014, paint('#ff3a1c'), { sides: 9, cap: true }); }
    d.tube([[-0.1, 1.36, 0], [-0.13, 1.25, 0.03], [-0.12, 1.08, 0.03], [-0.07, 0.99, 0.01]].map(([x, y, q]) => ({ p: V(x, y, z - c.front * q), vi })), 0.011, paint('#e8c04a'), { sides: 7 }); d.tube([[0.1, 1.38, 0], [0.14, 1.2, 0.02], [0.18, 1.0, 0], [0.2, 0.96, 0.02]].map(([x, y, q]) => ({ p: V(x, y, z - c.front * q), vi })), 0.012, paint('#15161a'), { sides: 7 }); d.tube([{ p: V(0.165, 1.02, z), vi }, { p: V(0.185, 1.45, z), vi }], 0.017, metal('#6a6f78'), { sides: 9, cap: true }); d.tube([{ p: V(0.185, 1.45, z), vi }, { p: V(0.189, 1.52, z), vi }], 0.01, paint('#ff7a1c'), { sides: 8, cap: true });
    for (let i = 0; i < 4; i++) { const p = V(-0.045 + i * 0.03, 1.355, z - c.front * 0.012); d.tube([{ p, vi }, { p: p.clone().add(V(0, 0, -c.front * 0.006)), vi }], 0.0075, paint('#3aa8ff'), { sides: 7, cap: true }); } },
  swords(d, c) { const h = onTorso(c, 0, 1.25, true); if (!h) return; const vi = c.near(V(0, 1.25, h.p.z), 'torso');
    for (const s of [-1, 1]) { const z = h.p.z - c.front * (0.02 + (s > 0 ? 0.022 : 0)), at = (t: number) => ({ p: V(s * (0.2 - 0.42 * t), 1.6 - 0.66 * t, z), vi }); d.tube([at(0.2), at(1)], 0.0145, paint('#17181b'), { sides: 6, cap: true }); d.tube([at(0.2), at(0.215)], 0.032, metal('#8a9098'), { sides: 10, cap: true }); d.tube([at(-0.08), at(0.2)], 0.0125, paint('#2a2c31'), { sides: 8, cap: true }); for (const t of [-0.05, 0.02, 0.09, 0.16]) d.tube([at(t), at(t + 0.02)], 0.0142, tint(1), { sides: 8 }); d.ribbon(torsoPath(c, steps(0, 1, 14).map((t) => [s * (0.13 - 0.24 * t), 1.44 - 0.34 * t] as [number, number])), 0.026, 0.004, paint('#1b1c1f')); } },
  scarf(d, c) { const y = c.ref.neck + 0.004, o = c.torso(y), n = 40, path = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, p = V(Math.sin(a) * 0.092, y + 0.012 * Math.cos(a) * -c.front, o.z + Math.cos(a) * 0.098); return { p, vi: c.near(p, 'torso') }; });
    for (let i = 0; i < n; i += 4) d.tube([0, 1, 2, 3, 4].map((k) => path[(i + k) % n]), () => [0.032, 0.027], (i / 4) % 2 ? second() : tint(1), { sides: 9 });
    for (const [x, len] of [[0.05, 0.4], [0.085, 0.3]]) for (let k = 0; k < len / 0.05; k++) { const g = [k * 0.05, k * 0.05 + 0.05].map((v) => steps(-0.034, 0.034, 4).map((u) => onTorso(c, c.front * (x + v * 0.12) + u, y - 0.025 - v))); d.panel(g, 0.012 - (x > 0.06 ? 0.004 : 0), k % 2 ? second() : tint(1)); } },
  gloves(d, c) { hemTubes(d, c.hems, 0.0045, tint(0.85)); }, glove1(d, c) { hemTubes(d, c.hems, 0.0045, tint(0.85)); },
  leggings(d, c) { hemTubes(d, c.hems.filter((h) => h.y > 0.8), 0.004, tint(0.8)); },
  jogger(d, c) { for (const h of c.hems) hemTubes(d, [h], h.y > c.ref.waist - 0.06 ? 0.007 : 0.012, tint(0.85), 1); flapPockets(d, c, c.ref.waist - 0.04, 0.115, 0.01, 0.08, tint(0.7)); },
  suitp(d, c) { for (const h of c.hems) hemTubes(d, [h], 0.0055, tint(0.96)); belt(d, c, '#16110e'); for (const side of SIDES) for (const b of [Math.PI / 2, -Math.PI / 2]) d.ribbon(ok(steps(0.22, 1.9, 18).map((s) => onLimb(c, side, 'leg', s, b))), 0.0022, 0.0022, tint(1.18)); },
  cordp(d, c) { DETAILS.chino(d, c); },
  workp(d, c) { for (const h of c.hems) hemTubes(d, [h], 0.0075, tint(0.9)); belt(d, c, '#2a2a2a'); backPockets(d, c, tint(0.7)); cargoPockets(d, c, 0.4, 0.74); for (const side of SIDES) d.panel(steps(0.88, 1.18, 5).map((s) => steps(-0.6, 0.6, 5).map((a) => onLimb(c, side, 'leg', s, Math.PI / 2 + a))), 0.007, second(), tint(0.6)); },
  gymshorts(d, c) { for (const h of c.hems) hemTubes(d, [h], h.y > c.ref.waist - 0.06 ? 0.008 : 0.0065, second(), 1); },
  swim(d, c) { for (const h of c.hems) hemTubes(d, [h], h.y > c.ref.waist - 0.06 ? 0.007 : 0.005, tint(0.92)); for (const s of [-1, 1]) { const q = torsoPath(c, steps(0, 1, 5).map((t) => [s * (0.008 + 0.018 * t), c.ref.waist - 0.014 - 0.06 * t] as [number, number])).map((h) => ({ p: lift(h, 0.004).p, vi: h.vi })); if (q.length > 2) d.tube(q, 0.0024, paint('#f2f0ea'), { sides: 5 }); } },
  jumpp(d, c) { for (const h of c.hems) hemTubes(d, [h], 0.007, tint(0.9)); for (const side of SIDES) d.panel(steps(0.88, 1.16, 4).map((s) => steps(-0.55, 0.55, 4).map((a) => onLimb(c, side, 'leg', s, Math.PI / 2 + a))), 0.004, tint(0.95), tint(0.72)); },
  pajamap(d, c) { for (const h of c.hems) hemTubes(d, [h], 0.0065, tint(0.94)); },
  kilt(d, c) { belt(d, c, '#1c1512'); skirt(d, c, { y0: c.ref.waist - 0.045, y1: 0.56, flare: 0.055, lift: 0.002, pleats: 1, col: tint(0.99) }); const h = onTorso(c, 0, 0.93); if (h) { d.box(h.p.clone().add(V(0, -0.09, c.front * 0.055)), V(0.05, 0, 0), V(0, 0.055, 0), V(0, 0, 0.016), h.vi, paint('#3a2616')); d.box(h.p.clone().add(V(0, -0.055, c.front * 0.073)), V(0.045, 0, 0), V(0, 0.014, 0), V(0, 0, 0.002), h.vi, metal()); } },
  spacep(d, c) { hemTubes(d, c.hems, 0.012, paint('#9aa2aa')); for (const side of SIDES) { const r = ok(steps(0, 5.8, 14).map((a) => onLimb(c, side, 'leg', 0.55, a))); if (r.length > 4) d.tube(r.map((h) => ({ p: h.p, vi: h.vi })), 0.008, paint('#d8541c'), { closed: true, sides: 6 }); d.panel(steps(0.86, 1.16, 4).map((s) => steps(-0.55, 0.55, 4).map((a) => onLimb(c, side, 'leg', s, Math.PI / 2 + a))), 0.008, tint(0.9), tint(0.7)); } },
  diverp(d, c) { hemTubes(d, c.hems, 0.01, paint('#7a2a1c')); for (const side of SIDES) d.panel(steps(0.86, 1.18, 4).map((s) => steps(-0.6, 0.6, 4).map((a) => onLimb(c, side, 'leg', s, Math.PI / 2 + a))), 0.008, tint(0.8), tint(0.6)); },
  runner(d, c) { hemTubes(d, c.hems, 0.007, second()); soles(d, c, 0.04, '#f6f5f0', '#2a2c30', 0.28); for (const side of SIDES) laces(d, footPairs(c, side, 0.12, 0.62, 5), paint('#f5f5f3')); sideStripe(d, c, second()); heelTab(d, c, second()); },
  loafer(d, c) { hemTubes(d, c.hems, 0.0042, tint(0.8)); soles(d, c, 0.018, '#2a1a10', '#140f0c', 0.5); for (const side of SIDES) { const f = c.bone(`foot_${side}`), b = c.bone(`ball_${side}`), dir = b.clone().sub(f).setY(0).normalize(), sv = V().crossVectors(UP, dir).normalize(); const o = f.clone().lerp(b, 0.52); d.ribbon(ok(steps(-1.1, 1.1, 9).map((a) => c.cast(o, sv.clone().multiplyScalar(Math.sin(a)).add(V(0, Math.cos(a), 0)).normalize()))), 0.02, 0.003, tint(0.75)); const h = c.cast(o, UP); if (h) d.box(h.p.clone().addScaledVector(h.n, 0.005), sv.multiplyScalar(0.014), dir.clone().multiplyScalar(0.004), h.n.clone().multiplyScalar(0.0016), h.vi, metal('#c9a24a')); } },
  espadrille(d, c) { hemTubes(d, c.hems, 0.0045, tint(0.9)); soles(d, c, 0.024, '#c9a56c', '#8a6a3e', 0.3); },
  rubber(d, c) { hemTubes(d, c.hems, 0.007, tint(0.9)); soles(d, c, 0.03, '#d8d2c2', '#2a2a28', 0.4); for (const side of SIDES) { const r = ok(steps(0, 5.8, 14).map((a) => onLimb(c, side, 'leg', 1.36, a))); if (r.length > 4) d.ribbon(r, 0.012, 0.002, tint(0.75), { closed: true }); } },
  combat(d, c) { hemTubes(d, c.hems, 0.007, tint(0.85)); soles(d, c, 0.038, '#1b1b1b', '#0f0f0f', 0.55); for (const side of SIDES) laces(d, [...anklePairs(c, side, 1.47, 1.92, 7), ...footPairs(c, side, 0.12, 0.5, 3)], paint('#1a1a1a'), true); },
  cowboy(d, c) { hemTubes(d, c.hems, 0.006, tint(0.8)); soles(d, c, 0.022, '#3a2416', '#1e130c', 0.5); for (const side of SIDES) { const f = c.bone(`foot_${side}`); const h = c.cast(f.clone().add(V(0, -0.05, 0)), V(0, 0, -c.front)); d.box(V(f.x, c.ref.ground - 0.004, f.z - c.front * 0.015), V(0.03, 0, 0), V(0, 0.022, 0), V(0, 0, 0.032), h?.vi ?? c.near(f, 'leg'), paint('#1e130c')); for (const a0 of [0, Math.PI]) for (const w of [0.25, 0.5, 0.75]) d.ribbon(ok(steps(1.4, 1.72, 8).map((s, i) => onLimb(c, side, 'leg', s, a0 + w * Math.sin((i / 7) * Math.PI)))), 0.003, 0.0018, second()); } },
  moon(d, c) { hemTubes(d, c.hems, 0.012, paint('#9aa2aa')); soles(d, c, 0.045, '#c9ced2', '#4a4e52', 0.5); },
  slipper(d, c) { bareFoot(d, c, 0.022, '#e9e2d4', '#6a5a48', [[0.72, 0.075], [0.9, 0.06]]); },
  flipflop(d, c) { bareFoot(d, c, 0.016, '#2a2a2e', '#1a1a1c', []); for (const side of SIDES) { const f = c.bone(`foot_${side}`), b = c.bone(`ball_${side}`), dir = b.clone().sub(f).setY(0).normalize(), sv = V().crossVectors(UP, dir).normalize(), toe = c.cast(b.clone().addScaledVector(dir, 0.02), UP); for (const s of [-1, 1]) { const p = ok(steps(0, 1, 7).map((t) => c.cast(b.clone().addScaledVector(dir, 0.02 - 0.09 * t), UP.clone().addScaledVector(sv, s * 2.2 * t).normalize()))); if (toe && p.length > 2) d.tube(p.map((h) => ({ p: lift(h, 0.004).p, vi: h.vi })), 0.0055, tint(1), { sides: 6 }); } } },
  sandal(d, c) { bareFoot(d, c, 0.022, '#8a6238', '#3a2616', [[0.5, 0.022], [0.92, 0.026]]); for (const side of SIDES) d.ribbon(ok(steps(-0.3, 3.44, 12).map((a) => onLimb(c, side, 'leg', 1.95, a - Math.PI / 2 + 1.57))), 0.018, 0.005, tint(0.95)); },
  cape(d, c) { drape(d, c, 0.2, 0.17, 0.4, 0.17, tint(0.99), 5); for (const s of [-1, 1]) d.tube(steps(0, 1, 9).map((t) => { const p = c.cast(V(s * (0.165 - 0.11 * t), 1.4, -0.02), V(s * 0.12, 1, c.front * (t * 1.4 - 0.5)).normalize()); return p ? { p: lift(p, 0.006).p, vi: p.vi } : null; }).filter((x): x is { p: THREE.Vector3; vi: number } => !!x), 0.016, tint(0.95), { sides: 7 }); },
  shortcape(d, c) { drape(d, c, 0.75, 0.17, 0.3, 0.08, tint(0.99)); },
  backpack(d, c) { pack(d, c, 1.27, 0.125, 0.18, 0.062, tint(0.99)); pack(d, c, 1.2, 0.095, 0.085, 0.028, tint(0.9), 0.115); straps(d, c, 0.034, tint(0.8)); },
  trekpack(d, c) { pack(d, c, 1.3, 0.14, 0.27, 0.085, tint(0.99)); pack(d, c, 1.24, 0.1, 0.1, 0.03, tint(0.88), 0.16); pack(d, c, 1.6, 0.17, 0.05, 0.05, second(), 0.03); straps(d, c, 0.04, tint(0.7)); ringBelt(d, c, 1.06, 0.03, tint(0.7), paint('#1a1a1a')); },
  satchel(d, c) { for (const back of [false, true]) d.ribbon(torsoPath(c, steps(0, 1, 16).map((t) => [c.front * (0.09 - 0.22 * t) , c.ref.neck - 0.045 - 0.42 * t] as [number, number]), back), 0.024, 0.005, tint(0.85)); const h = c.cast(c.torso(1.0), V(-1, 0, 0)); if (h) { const vi = h.vi; d.box(h.p.clone().add(V(-0.045, -0.04, 0)), V(0.032, 0, 0), V(0, 0.085, 0), V(0, 0, 0.12), vi, tint(0.98)); d.box(h.p.clone().add(V(-0.079, -0.01, 0)), V(0.004, 0, 0), V(0, 0.058, 0), V(0, 0, 0.122), vi, tint(0.85)); d.box(h.p.clone().add(V(-0.085, -0.055, 0)), V(0.003, 0, 0), V(0, 0.012, 0), V(0, 0, 0.012), vi, metal('#c9a24a')); } },
  cane(d, c) { const h = onTorso(c, 0, 1.25, true); if (!h) return; const z = h.p.z - c.front * 0.022, vi = c.near(V(0, 1.25, h.p.z), 'torso'); d.tube([{ p: V(-0.24, 1.6, z), vi }, { p: V(0, 1.24, z), vi }, { p: V(0.26, 0.86, z), vi }], 0.0095, tint(1), { sides: 8, cap: true }); d.tube([{ p: V(-0.24, 1.6, z), vi }, { p: V(-0.258, 1.627, z), vi }, { p: V(-0.268, 1.642, z), vi }], 0.019, metal(), { sides: 10, cap: true }); d.ribbon(ok(steps(0, 1, 12).map((t) => onTorso(c, 0.1 - 0.2 * t, 1.44 - 0.3 * t, true))), 0.012, 0.004, paint('#1a1512')); },
  lifesupport(d, c) { pack(d, c, 1.28, 0.15, 0.24, 0.085, tint(0.99)); pack(d, c, 1.42, 0.06, 0.05, 0.03, paint('#d8541c'), 0.16); for (const s of [-1, 1]) pack(d, c, 1.18, 0.022, 0.06, 0.02, metal('#c2c8ce'), 0.165 + s * 0.0001); straps(d, c, 0.04, tint(0.75)); },
  sneakers(d, c) {
    hemTubes(d, c.hems, 0.006, tint(0.92));
    soles(d, c, 0.03, '#f3f1ec', '#c9c4ba');
    for (const side of SIDES) laces(d, footPairs(c, side, 0.12, 0.62, 5), paint('#f5f5f3'));
    sideStripe(d, c, tint(0.62));
    heelTab(d, c, tint(0.7));
  },
  hightop(d, c) {
    hemTubes(d, c.hems, 0.007, tint(0.9));
    soles(d, c, 0.03, '#f3f1ec', '#c9c4ba');
    for (const side of SIDES) laces(d, [...anklePairs(c, side, 1.74, 1.93, 3), ...footPairs(c, side, 0.12, 0.6, 4)], paint('#f5f5f3'), true);
    sideStripe(d, c, tint(0.62));
    heelTab(d, c, tint(0.7), 1.78);
  },
  boots(d, c) {
    hemTubes(d, c.hems, 0.006, tint(0.85));
    soles(d, c, 0.034, '#3a2c22', '#1e1a17', 0.55);
    for (const side of SIDES) laces(d, [...anklePairs(c, side, 1.66, 1.92, 4), ...footPairs(c, side, 0.12, 0.5, 3)], paint('#6b4a2c'), true);
    for (const side of SIDES) {
      const h = onLimb(c, side, 'leg', 1.65, -Math.PI / 2);
      if (!h) continue;
      d.tube([lift(h, 0.002), { ...h, p: h.p.clone().addScaledVector(h.n, 0.007).addScaledVector(UP, 0.016) }, { ...h, p: h.p.clone().addScaledVector(h.n, 0.002).addScaledVector(UP, 0.028) }].map((x) => ({ p: x.p, vi: x.vi })), 0.0022, tint(0.8), { sides: 5 });
    }
  },
  dress(d, c) {
    hemTubes(d, c.hems, 0.0042, tint(0.8));
    soles(d, c, 0.016, '#1e1712', '#141010', 0.5);
    for (const side of SIDES) {
      laces(d, footPairs(c, side, 0.18, 0.42, 3, 0.011), tint(0.35));
      // cucitura della punta
      const f = c.bone(`foot_${side}`), b = c.bone(`ball_${side}`), o = f.clone().lerp(b, 0.78);
      const dir = b.clone().sub(f).setY(0).normalize(), sv = V().crossVectors(UP, dir).normalize();
      d.ribbon(ok(steps(-1.2, 1.2, 9).map((a) => c.cast(o, sv.clone().multiplyScalar(Math.sin(a)).add(V(0, Math.cos(a), 0)).normalize()))), 0.0022, 0.0012, tint(0.6));
    }
  },
};
