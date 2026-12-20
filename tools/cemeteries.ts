// Cimiteri: muro di cinta dove non ci sono già edifici, cancello verso la strada, vialetti, file di tombe e cipressi.
// Il disegno è in src/world/churches.ts. Quello di Mira è fatto a mano (landmarks.ts).
export interface Cemetery { a: number; t: number[]; w: number[]; g?: number[]; v?: number[]; c?: number[]; f?: number[] }
interface Building { p: number[]; h: number; l: number; k: string; r: string; st?: string }
interface Chunk { buildings: Building[]; roads: any[]; water: any[]; rails: any[]; cem?: Cemetery; clear?: number[][] }
type P2 = [number, number];

const SEG = (x: number, z: number, p: number[], i: number) => { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - p[i] - t * ex, z - p[i + 1] - t * ez); };
const pip = (x: number, z: number, p: number[]) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const edge = (x: number, z: number, p: number[]) => { const q = [...p, p[0], p[1]]; let d = Infinity; for (let i = 0; i + 3 < q.length; i += 2) d = Math.min(d, SEG(x, z, q, i)); return d; };
const r1 = (v: number) => Math.round(v * 10) / 10, r3 = (v: number) => Math.round(v * 1000) / 1000;
/** tombe al massimo per blocco: di più pesano sul telefono */
const MAX = 110;

/** riquadro orientato più piccolo: asse u, estremi lungo u (a, b) e di traverso (c, d) */
function orient(q: number[]) {
  let box = { ar: Infinity, u: [1, 0], a: 0, b: 0, c: 0, d: 0 };
  for (let i = 0; i < q.length; i += 2) {
    const j = (i + 2) % q.length, ex = q[j] - q[i], ez = q[j + 1] - q[i + 1], l = Math.hypot(ex, ez); if (l < 1) continue;
    const u = [ex / l, ez / l]; let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let k = 0; k < q.length; k += 2) { const s = q[k] * u[0] + q[k + 1] * u[1], t = -q[k] * u[1] + q[k + 1] * u[0]; a = Math.min(a, s); b = Math.max(b, s); c = Math.min(c, t); d = Math.max(d, t); }
    if ((b - a) * (d - c) < box.ar - 0.01) box = { ar: (b - a) * (d - c), u, a, b, c, d };
  }
  return box;
}

export function buildCemeteries(rings: P2[][], chunks: Map<string, Chunk>, size: number, bounds: number[]) {
  const key = (x: number, z: number) => `${Math.floor((x + size / 2) / size)}_${Math.floor((z + size / 2) / size)}`;
  const out: string[] = [];
  for (const ring of rings) {
    const p = ring.flat(), xs = ring.map((q) => q[0]), zs = ring.map((q) => q[1]);
    const cs: Chunk[] = []; for (let x = Math.min(...xs) - size; x <= Math.max(...xs) + size; x += size) for (let z = Math.min(...zs) - size; z <= Math.max(...zs) + size; z += size) { const c = chunks.get(key(x, z)); if (c) cs.push(c); }
    const bs = cs.flatMap((c) => c.buildings).filter((b) => b.p.some((_, i) => i % 2 === 0 && (pip(b.p[i], b.p[i + 1], p) || edge(b.p[i], b.p[i + 1], p) < 6)));
    // Lughetto è tutto chiuso dai loculi: una fila più corta lascia il posto per il cancello
    const shut = bs.find((b) => b.p[0] === 144.5 && b.p[1] === 5631.5); if (shut) shut.p = [144.5, 5631.5, 146.4, 5643.3, 142.2, 5643.9, 140.2, 5632, 143.1, 5631.6];
    const inB = (x: number, z: number, pad: number) => bs.some((b) => pip(x, z, b.p) || edge(x, z, b.p) < pad);
    const inMap = (x: number, z: number) => x > bounds[0] + 2 && z > bounds[1] + 2 && x < bounds[2] - 2 && z < bounds[3] - 2;
    const roads = cs.flatMap((c) => c.roads), water = cs.flatMap((c) => c.water);
    const roadD = (x: number, z: number, small = true) => { let d = 200; for (const r of roads) if (small || !/foot|path|steps|track|cycle/.test(r.t)) for (let i = 0; i + 3 < r.p.length; i += 2) d = Math.min(d, SEG(x, z, r.p, i) - r.w / 2); return d; };
    const wet = (x: number, z: number) => water.some((w) => { if (w.o) return pip(x, z, w.o); for (let i = 0; i + 3 < w.p.length; i += 2) if (SEG(x, z, w.p, i) < w.w / 2 + 0.5) return true; return false; });

    // cancello: il punto libero del recinto più vicino a una strada, con spazio davanti e dietro
    let gate: { x: number; z: number; a: number; d: number } | null = null;
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 9) continue;
      for (let s = 3.2; s <= L - 3.2; s += 0.5) {
        const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L; let nx = (bz - az) / L, nz = -(bx - ax) / L;
        if (pip(x + nx, z + nz, p)) { nx = -nx; nz = -nz; }
        if (!inMap(x, z) || inB(x, z, 3.1) || roadD(x, z) < 0.8) continue;
        if ([1.5, 3, 5, 8].some((q) => inB(x - nx * q, z - nz * q, 1.6) || !pip(x - nx * q, z - nz * q, p)) || [1.5, 3].some((q) => inB(x + nx * q, z + nz * q, 1.5) || wet(x + nx * q, z + nz * q))) continue;
        const d = roadD(x + nx * 2, z + nz * 2, false) + Math.abs(s - L / 2) * 0.05;
        if (!gate || d < gate.d) gate = { x: r1(x), z: r1(z), a: r3(Math.atan2(nx, nz)), d };
      }
    }
    if (!gate) { console.warn(`cimitero a ${ring[0]}: nessun posto per il cancello`); continue; }
    const G = gate, ca = Math.cos(G.a), sa = Math.sin(G.a);
    /** u lungo il muro d'ingresso, v verso l'interno */
    const P = (u: number, v: number): P2 => [G.x + u * ca - v * sa, G.z - u * sa - v * ca];
    const at = (x: number, z: number) => { const c = chunks.get(key(x, z)); return c && (c.cem ??= { a: G.a, t: [], w: [] }); };
    at(G.x, G.z)!.g = [G.x, G.z, G.a];

    // muro a pezzi corti (gli ostacoli piccoli si cercano dal primo vertice)
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2); let from = -1;
      const pt = (e: number): P2 => [r1(ax + ((bx - ax) * e) / n), r1(az + ((bz - az) * e) / n)];
      const ok = (j: number) => { const [x, z] = pt(j + 0.5); return inMap(x, z) && !inB(x, z, 0.5) && roadD(x, z) > 0.5 && !wet(x, z) && Math.hypot(x - G.x, z - G.z) > 2.7; };
      for (let j = 0; j <= n; j++) {
        const good = j < n && ok(j);
        if (from >= 0 && (!good || j - from >= 4)) { const a = pt(from), b = pt(j); at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)?.w.push(...a, ...b); from = -1; }
        if (good && from < 0) from = j;
      }
    }

    // vialetti: dritto dal cancello, e uno o due traversi
    const free = (u: number, v: number, pad: number) => { const [x, z] = P(u, v); return inMap(x, z) && pip(x, z, p) && edge(x, z, p) > pad && !inB(x, z, pad) && roadD(x, z) > 1.2 && !wet(x, z); };
    let deep = 2; while (deep < 220 && free(0, deep + 1, 1.6)) deep++;
    const lanes: [number, number, number, number][] = [[0, 0.5, 0, deep]];
    for (const v of deep > 50 ? [Math.round(deep * 0.33), Math.round(deep * 0.72)] : [Math.round(deep * 0.5)]) { let l = 0, r = 0; while (l > -160 && free(l - 1, v, 1.6)) l--; while (r < 160 && free(r + 1, v, 1.6)) r++; if (r - l > 8) lanes.push([l, v, r, v]); }
    for (const [u0, v0, u1, v1] of lanes) {
      const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 20);
      for (let i = 0; i < n; i++) { const a = P(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * i) / n), b = P(u0 + ((u1 - u0) * (i + 1)) / n, v0 + ((v1 - v0) * (i + 1)) / n), c = at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (c) (c.v ??= []).push(...[...a, ...b].map(r1)); }
    }
    const lane = (u: number, v: number) => Math.min(...lanes.map((l) => SEG(u, v, l, 0)));

    // edifici dentro: file di loculi, o cappelle di famiglia se piccoli e raccolti
    let chapels = 0, rows = 0;
    for (const b of bs) {
      if (b.k === 'church' || b.st) continue;
      const q = b.p; let cx = 0, cz = 0, area = 0;
      for (let i = 0; i < q.length; i += 2) { const j = (i + 2) % q.length; cx += q[i] / (q.length / 2); cz += q[i + 1] / (q.length / 2); area += (q[i] * q[j + 1] - q[j] * q[i + 1]) / 2; }
      area = Math.abs(area); if (!pip(cx, cz, p) && edge(cx, cz, p) > 2.5) continue;
      const box = orient(q), W = box.b - box.a, D = box.d - box.c;
      if (area > 100 || Math.max(W, D) / Math.min(W, D) > 2) { b.st = 'loculi'; b.k = 'res'; b.r = 'flat'; b.l = b.h > 9 ? 2 : 1; b.h = b.h > 9 ? 7 : 3.9; rows++; continue; }
      // facciata sul lato con più spazio davanti
      const [ux, uz] = box.u, m = (s: number, t: number): P2 => [s * ux - t * uz, s * uz + t * ux], ms = (box.a + box.b) / 2, mt = (box.c + box.d) / 2;
      const sides = [{ m: m(ms, box.d), n: [-uz, ux], w: W, d: D }, { m: m(ms, box.c), n: [uz, -ux], w: W, d: D }, { m: m(box.b, mt), n: [ux, uz], w: D, d: W }, { m: m(box.a, mt), n: [-ux, -uz], w: D, d: W }];
      const score = (s: (typeof sides)[0]) => { let f = 0; while (f < 8) { const x = s.m[0] + s.n[0] * (f + 1), z = s.m[1] + s.n[1] * (f + 1); if (bs.some((o) => o !== b && pip(x, z, o.p)) || !pip(x, z, p)) break; f++; } return f + (s.n[0] * sa + s.n[1] * ca) * 1.5; };
      const s = sides.sort((x, y) => score(y) - score(x))[0], c = at(s.m[0], s.m[1]); if (!c) continue;
      b.st = 'no'; (c.f ??= []).push(r1(s.m[0]), r1(s.m[1]), r3(Math.atan2(s.n[0], s.n[1])), r1(s.w), r1(s.d)); chapels++;
    }

    // cipressi lungo il viale, poi tombe a file; una su sette manca, e nei blocchi affollati se ne tiene una parte
    const R = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)), trees: P2[] = [], spots: P2[] = [];
    for (let v = 5; v < deep - 2; v += 10) for (const s of [-1, 1]) if (trees.length < 12 && free(s * 2.8, v, 1.4) && lanes.slice(1).every((l) => Math.abs(l[1] - v) > 2.6)) trees.push([s * 2.8, v]);
    for (let v = 4; v < R; v += 5) for (let u = -Math.ceil(R / 2.3) * 2.3 + 1.1; u < R; u += 2.3) if (lane(u, v) > 2.9 && free(u, v, 2.4) && trees.every((t) => Math.hypot(t[0] - u, t[1] - v) > 1.5)) spots.push([u, v]);
    const per = new Map<string, number>(); for (const s of spots) { const k = key(...P(...s)); per.set(k, (per.get(k) ?? 0) + 1); }
    let n = 0;
    for (const [u, v] of spots) {
      const [x, z] = P(u, v); if (Math.abs(Math.sin(u * 12.9898 + v * 78.233) * 43758.5453) % 1 > Math.min(0.86, MAX / per.get(key(x, z))!)) continue;
      const c = at(x, z); if (c) { c.t.push(r1(x), r1(z)); n++; }
    }
    for (const t of trees) { const [x, z] = P(...t), c = at(x, z); if (c) (c.c ??= []).push(r1(x), r1(z)); }
    // dentro, e davanti al cancello, niente decorazioni a caso
    const clear = [p.map(r1), [...P(-3, 0), ...P(3, 0), ...P(3, -4), ...P(-3, -4)].map(r1)];
    for (const c of cs) (c.clear ??= []).push(...clear);
    out.push(`cancello ${G.x},${G.z} verso ${G.a}: ${n} tombe, ${rows} file di loculi, ${chapels} cappelle, ${trees.length} cipressi`);
  }
  console.log(`cimiteri:\n  ${out.join('\n  ')}`);
}
