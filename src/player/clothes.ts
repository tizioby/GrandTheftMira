// Ricette dei capi: per ogni vestito i dettagli in rilievo che lo fanno sembrare un capo vero.
// Coordinate nello spazio del corpo in posa di riposo (metri, y in alto); ctx.front dice da che parte è il davanti.
import * as THREE from 'three';
import { Detail, hemTubes, metal, paint, tint, type Ctx, type Hem, type Hit } from './garments';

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
      // cappuccio abbassato: rotolo attorno al collo, grosso dietro e sottile davanti, più la stoffa sulla schiena
      const m = neck.pts.length;
      const R = neck.pts.map((p) => 0.009 + 0.03 * smooth(-Math.cos(around(c, p).a), -0.55, 0.85));
      const path = neck.pts.map((p, i) => { const { o } = around(c, p); return { p: p.clone().addScaledVector(o, R[i] * 0.8).addScaledVector(UP, -R[i] * 0.3), vi: neck.vi[i] }; });
      d.tube(path, (t) => { const r = R[Math.round(t * (m - 1))]; return [r * 0.7, r]; }, tint(0.97), { closed: neck.closed, sides: 10 });
      const yTop = neck.y - 0.03;
      const back = steps(yTop, yTop - 0.17, 6).map((y, i) => steps(-1, 1, 7).map((u) => onTorso(c, u * (0.1 - i * 0.008), y, true)));
      d.panel(back, 0.012, tint(0.95), tint(0.82));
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
