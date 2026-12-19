// Calcolo dei gusci dei vestiti: gli stessi vertici del corpo spinti in fuori, lisciati, con i dettagli in rilievo.
// Solo numeri e three.js, niente pagina: gira anche nel worker (shell.worker.ts), così i passanti si vestono
// senza fermare il gioco (sull'iPhone un guscio costava 170-575 ms sulla linea del gioco).
import * as THREE from 'three';
import { Detail, hemLines, type Ctx, type Hit } from './garments';
import { DETAILS } from './clothes';

export type Fabric = 'jersey' | 'fleece' | 'nylon' | 'denim' | 'twill' | 'mesh' | 'leather';

// ---------- capi: zone coperte ----------
export type Part = 'torso' | 'neck' | 'head' | 'arm' | 'leg';
export interface V { y: number; x: number; part: Part; s: number } // s: lungo l'arto (braccio: spalla 0, gomito 1, polso 2; gamba: anca 0, ginocchio 1, caviglia 2)
export interface Spec {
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
export interface Ref { hem: number; waist: number; neck: number; arm: number; leg: number; ground: number }
const ARM_UNIT = 0.26, LEG_UNIT = 0.43;
// busto tra orlo e collo; sulle gambe solo la parte alta delle anche, mai tra le cosce
const torsoBand = (v: V, r: Ref, hem: number, neckUp: number) => Math.min(v.y - hem, r.neck + neckUp - v.y, v.part === 'leg' ? -1 : 1);
export const SPECS: Record<string, Spec> = {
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

/** tutto quello che serve del corpo per vestirlo (copiabile nel worker) */
export interface BodyData {
  verts: V[];
  ref: Ref;
  rest: Float32Array; // posizioni di riposo (spazio del corpo)
  normals: Float32Array; // normali saldate sulle cuciture delle UV
  weld: Int32Array; // vertice → rappresentante della stessa posizione
  nbr: number[][]; // vicini (sui rappresentanti)
  full: Uint16Array | Uint32Array; // indice completo del corpo
  bones: Record<string, [number, number, number]>; // ossa nella posa di riposo
  front: number;
  skinIndex: Uint8Array | Uint16Array;
  skinWeight: Float32Array | Uint8Array | Uint16Array;
  weightsNormalized: boolean;
  uv: Float32Array;
}
/** il guscio pronto: array da mettere in una BufferGeometry */
export interface ShellData {
  P: Float32Array; N: Float32Array; UV: Float32Array; G: Float32Array; D: Float32Array;
  SI: Uint8Array | Uint16Array; SW: Float32Array | Uint8Array | Uint16Array; idx: Uint32Array;
  covered: Uint8Array;
}
export const shellBuffers = (s: ShellData) => [s.P, s.N, s.UV, s.G, s.D, s.SI, s.SW, s.idx, s.covered].map((a) => a.buffer as ArrayBuffer);

export function buildShell(b: BodyData, spec: Spec, id: string, under: number): ShellData {
  const g = shellSteps(b, spec, id, under);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}

/**
 * Raggio contro i triangoli del capo, numeri soltanto: il Raycaster di three.js qui costava fino a 1 s a capo sull'iPhone.
 * Restituisce il triangolo più vicino (posizione nell'indice) e la distanza.
 */
function caster(pos: Float32Array, idx: number[]) {
  const n = idx.length / 3, T = new Float64Array(n * 9), S = new Float64Array(n * 4);
  for (let t = 0; t < n; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    let r = 0;
    for (let k = 0; k < 3; k++) {
      const A = pos[a + k], m = (S[t * 4 + k] = (A + pos[b + k] + pos[c + k]) / 3);
      T[t * 9 + k] = A; T[t * 9 + 3 + k] = pos[b + k] - A; T[t * 9 + 6 + k] = pos[c + k] - A;
      r += Math.max((A - m) ** 2, (pos[b + k] - m) ** 2, (pos[c + k] - m) ** 2);
    }
    S[t * 4 + 3] = r + 1e-9; // sfera attorno al triangolo (raggio al quadrato, per eccesso)
  }
  return (o: THREE.Vector3, d: THREE.Vector3, far: number) => {
    let best = -1, bd = far;
    for (let t = 0; t < n; t++) {
      const sx = S[t * 4] - o.x, sy = S[t * 4 + 1] - o.y, sz = S[t * 4 + 2] - o.z, along = sx * d.x + sy * d.y + sz * d.z;
      if (sx * sx + sy * sy + sz * sz - along * along > S[t * 4 + 3]) continue;
      const i = t * 9, ax = T[i + 3], ay = T[i + 4], az = T[i + 5], bx = T[i + 6], by = T[i + 7], bz = T[i + 8];
      const px = d.y * bz - d.z * by, py = d.z * bx - d.x * bz, pz = d.x * by - d.y * bx, det = ax * px + ay * py + az * pz;
      if (det === 0) continue;
      const wx = o.x - T[i], wy = o.y - T[i + 1], wz = o.z - T[i + 2], u = (wx * px + wy * py + wz * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = wy * az - wz * ay, qy = wz * ax - wx * az, qz = wx * ay - wy * ax, v = (d.x * qx + d.y * qy + d.z * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const l = (bx * qx + by * qy + bz * qz) / det;
      if (l >= 0 && l < bd) { bd = l; best = t * 3; }
    }
    return best < 0 ? null : { t: best, d: bd };
  };
}

/** contesto per le ricette dei dettagli: superficie del capo nella posa di riposo */
function ctx(b: BodyData, pos: Float32Array, nrm: Float32Array, idx: number[], cover: Float32Array): Ctx {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const hitTri = caster(pos, idx);
  const tri = new THREE.Triangle(), bc = new THREE.Vector3();
  const bone = (name: string) => { const p = b.bones[name]; return p ? new THREE.Vector3(p[0], p[1], p[2]) : new THREE.Vector3(); };
  const torsoBones = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'].map(bone).sort((x, y) => x.y - y.y);
  const chains = { leg: ['thigh', 'calf', 'foot', 'ball', 'ball_leaf'], arm: ['upperarm', 'lowerarm', 'hand', 'middle_01'] };
  const hems = hemLines(cover, pos, nrm, b.weld, idx);
  return {
    front: b.front,
    ref: b.ref,
    bone,
    hems,
    torso: (y) => {
      const t = torsoBones;
      if (y <= t[0].y) return t[0].clone().setY(y);
      for (let i = 0; i < t.length - 1; i++) if (y <= t[i + 1].y) return t[i].clone().lerp(t[i + 1], (y - t[i].y) / (t[i + 1].y - t[i].y));
      return t[t.length - 1].clone().setY(y);
    },
    limb: (side, kind, s) => {
      const pts = chains[kind].map((n) => bone(`${n}_${side}`));
      const k = THREE.MathUtils.clamp(Math.floor(s), 0, pts.length - 2);
      return pts[k].clone().lerp(pts[k + 1], s - k);
    },
    cast: (origin, dir): Hit | null => {
      const rd = dir.clone().normalize(), h = hitTri(origin, rd, 0.6);
      if (!h) return null;
      const a = idx[h.t], bb = idx[h.t + 1], c = idx[h.t + 2], point = origin.clone().addScaledVector(rd, h.d);
      tri.setFromAttributeAndIndices(geo.getAttribute('position') as THREE.BufferAttribute, a, bb, c);
      tri.getBarycoord(point, bc);
      const n = new THREE.Vector3();
      for (const [v, w] of [[a, bc.x], [bb, bc.y], [c, bc.z]]) n.x += nrm[v * 3] * w, n.y += nrm[v * 3 + 1] * w, n.z += nrm[v * 3 + 2] * w;
      n.normalize();
      if (n.dot(rd) < 0) n.negate();
      const vi = bc.x >= bc.y && bc.x >= bc.z ? a : bc.y >= bc.z ? bb : c;
      return { p: point, n, vi };
    },
    covered: () => {
      const out: { p: THREE.Vector3; vi: number }[] = [];
      for (let i = 0; i < cover.length; i++) if (cover[i] >= 0.5 && b.weld[i] === i) out.push({ p: new THREE.Vector3().fromArray(pos, i * 3), vi: i });
      return out;
    },
  };
}

/**
 * Il calcolo del guscio a pezzi: si ferma ogni tanto (yield) così, dove non c'è il worker,
 * si può fare in sottofondo un po' a ogni fotogramma.
 */
export function* shellSteps(b: BodyData, spec: Spec, id: string, under: number): Generator<void, ShellData> {
  const n = b.verts.length, covered = new Uint8Array(n);
  const pos = new Float32Array(n * 3), garb = new Float32Array(n * 4), cover = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = b.verts[i];
    const m = spec.inside(v, b.ref);
    cover[i] = THREE.MathUtils.clamp(0.5 + m / (2 * SOFT), 0, 1);
    if (m > 0.025) covered[i] = 1;
    const nx = b.normals[i * 3], ny = b.normals[i * 3 + 1], nz = b.normals[i * 3 + 2];
    const off = spec.offset + under * (1 - THREE.MathUtils.smoothstep(v.y, b.ref.waist, b.ref.waist + 0.08));
    pos[i * 3] = b.rest[i * 3] + nx * off;
    pos[i * 3 + 1] = b.rest[i * 3 + 1] + ny * off;
    pos[i * 3 + 2] = b.rest[i * 3 + 2] + nz * off;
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
      const nb = b.nbr[i];
      if (!nb.length) continue;
      for (let c = 0; c < 3; c++) {
        let m = 0;
        for (const j of nb) m += tmp[j * 3 + c];
        p0[i * 3 + c] = tmp[i * 3 + c] + f * (m / nb.length - tmp[i * 3 + c]);
      }
      if ((i & 1023) === 1023) yield;
    }
  }
  for (let i = 0; i < n; i++) { const r = b.weld[i]; pos[i * 3] = p0[r * 3]; pos[i * 3 + 1] = p0[r * 3 + 1]; pos[i * 3 + 2] = p0[r * 3 + 2]; }
  // le scarpe non scendono sotto il piano del piede: lì c'è la suola
  if (spec.slot === 'shoes') for (let i = 0; i < n; i++) pos[i * 3 + 1] = Math.max(pos[i * 3 + 1], b.ref.ground + 0.006);
  const full = b.full, idx: number[] = [];
  for (let t = 0; t < full.length; t += 3) if (cover[full[t]] >= 0.5 || cover[full[t + 1]] >= 0.5 || cover[full[t + 2]] >= 0.5) idx.push(full[t], full[t + 1], full[t + 2]);
  // normali saldate (niente linee di luce sulle cuciture)
  const nrm = new Float32Array(n * 3), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  for (let t = 0; t < full.length; t += 3) {
    va.fromArray(pos, full[t] * 3); vb.fromArray(pos, full[t + 1] * 3); vc.fromArray(pos, full[t + 2] * 3);
    const fn = vb.sub(va).cross(vc.sub(va));
    for (let k = 0; k < 3; k++) { const r = b.weld[full[t + k]] * 3; nrm[r] += fn.x; nrm[r + 1] += fn.y; nrm[r + 2] += fn.z; }
    if ((t & 4095) === 4095 - 2) yield;
  }
  yield;
  for (let i = 0; i < n; i++) { const r = b.weld[i] * 3; va.set(nrm[r], nrm[r + 1], nrm[r + 2]).normalize().toArray(nrm, i * 3); }

  // dettagli in rilievo del capo
  const d = new Detail();
  const recipe = DETAILS[id];
  if (recipe) recipe(d, ctx(b, pos, nrm, idx, cover));
  yield;
  const dn = d.count, tot = n + dn;
  const P = new Float32Array(tot * 3), N = new Float32Array(tot * 3), UV = new Float32Array(tot * 2), G = new Float32Array(tot * 4), D = new Float32Array(tot * 4);
  const SI = new (b.skinIndex.constructor as Uint16ArrayConstructor)(tot * 4), SW = new (b.skinWeight.constructor as Float32ArrayConstructor)(tot * 4);
  P.set(pos); N.set(nrm); G.set(garb); SI.set(b.skinIndex); SW.set(b.skinWeight); UV.set(b.uv);
  for (let i = 0; i < n; i++) D.set([1, 1, 1, 0], i * 4);
  if (dn) {
    const dN = d.normals();
    P.set(d.pos, n * 3); N.set(dN, n * 3); UV.set(d.uv, n * 2); D.set(d.col, n * 4);
    for (let i = 0; i < dn; i++) {
      const k = n + i, vi = d.vi[i];
      G[k * 4] = 1; G[k * 4 + 1] = d.rib[i];
      // valori grezzi: i pesi possono essere interi normalizzati
      for (let c = 0; c < 4; c++) { SI[k * 4 + c] = b.skinIndex[vi * 4 + c]; SW[k * 4 + c] = b.skinWeight[vi * 4 + c]; }
    }
    for (const t of d.idx) idx.push(t + n);
  }
  return { P, N, UV, G, D, SI, SW, idx: new Uint32Array(idx), covered };
}
