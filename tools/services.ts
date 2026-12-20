// Servizi: nomi inventati delle catene, scatoloni commerciali, chioschi dei benzinai, posti auto dei parcheggi e ingressi delle scuole.
// Il disegno è in src/world/services.ts, i dati scritti a mano in src/world/servicesdata.ts.
import { BRANDS, BOXES, STATIONS, LOTS, AISLES, STALLS } from '../src/world/servicesdata.ts';
interface Chunk { buildings: any[]; roads: any[]; water: any[]; areas: any[]; rails: any[]; clear?: number[][]; sp?: any[]; pk?: number[]; sch?: any[] }
type P2 = [number, number];

const SEG = (x: number, z: number, a: number, b: number, c: number, d: number) => { const ex = c - a, ez = d - b, t = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - a - t * ex, z - b - t * ez); };
const pip = (x: number, z: number, p: number[]) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const r1 = (v: number) => Math.round(v * 10) / 10, r3 = (v: number) => Math.round(v * 1000) / 1000;
const hash = (x: number, z: number) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

/** porte messe a mano: cortile chiuso, angolo cieco, portico sulla strada */
const DOORS: Record<string, P2> = { 'Cassa della Riviera': [-7, 42.5], 'Farmacia Alla Madonna': [2139, 1605.5], 'Spesa Mirasole': [488.2, -443] };

export function buildServices(chunks: Map<string, Chunk>, size: number, pave: (ring: P2[], t: string) => void) {
  const key = (x: number, z: number) => `${Math.floor((x + size / 2) / size)}_${Math.floor((z + size / 2) / size)}`;
  const all = [...chunks.values()].flatMap((c) => c.buildings);
  const find = (x: number, z: number) => { const wide = (q: any) => Math.max(...q.p.filter((_: number, i: number) => i % 2 === 0)) - Math.min(...q.p.filter((_: number, i: number) => i % 2 === 0)); /* due edifici possono partire dallo stesso punto: il più largo */ const b = all.filter((q) => Math.hypot(q.p[0] - x, q.p[1] - z) < 0.6).sort((p, q) => wide(q) - wide(p))[0]; if (!b) console.warn(`servizi: manca l'edificio ${x}, ${z}`); return b; };
  const around = (x: number, z: number, r: number) => { const out: Chunk[] = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = chunks.get(key(x + a * r, z + b * r)); if (c && !out.includes(c)) out.push(c); } return out; };
  const drop = (x: number, z: number) => { const b = find(x, z); if (!b) return; for (const c of chunks.values()) { const i = c.buildings.indexOf(b); if (i >= 0) c.buildings.splice(i, 1); } const i = all.indexOf(b); all.splice(i, 1); };
  let renamed = 0;
  for (const b of all) for (const s of [b.s, ...(b.ss ?? [])]) if (s && BRANDS[s.n]) { s.n = BRANDS[s.n]; renamed++; }
  BOXES.forEach((q, i) => { const b = find(...q.v); if (b) { b.st = 'box'; b.bx = i; b.h = q.h; b.l = 1; b.r = 'flat'; delete b.n; } });
  const iper = find(6970.6, -3636.1); if (iper) iper.s = { t: 'alimentari', n: 'Iper Laguna', x: 7097.5, z: -3664 };
  for (const s of STATIONS) {
    for (const [x, z] of s.out) drop(x, z);
    const b = find(s.shop[0], s.shop[1]); if (b) { b.k = 'res'; b.h = Math.max(3.5, b.h); b.s = { t: 'bar', n: `Bar ${s.n[0]}${s.n.slice(1).toLowerCase()}`, x: s.shop[2], z: s.shop[3] }; }
  }

  // ---------- porte chiuse da un edificio appoggiato davanti: si spostano sul punto libero più vicino ----------
  let moved = 0;
  drop(3006.7, -1425.9); // capanno davanti al Ristorante Eden
  for (const b of all) {
    const shops = [b.s, ...(b.ss ?? [])].filter(Boolean); if (!shops.length) continue;
    const p = b.p as number[], n = p.length / 2; let area = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; x0 = Math.min(x0, p[2 * i]); x1 = Math.max(x1, p[2 * i]); z0 = Math.min(z0, p[2 * i + 1]); z1 = Math.max(z1, p[2 * i + 1]); }
    const s = area > 0 ? 1 : -1, by = all.filter((o) => o !== b && o.st !== 'via' && (() => { let a = Infinity, c = -Infinity, d = Infinity, e = -Infinity; for (let i = 0; i < o.p.length; i += 2) { a = Math.min(a, o.p[i]); c = Math.max(c, o.p[i]); d = Math.min(d, o.p[i + 1]); e = Math.max(e, o.p[i + 1]); } return c > x0 - 4 && a < x1 + 4 && e > z0 - 4 && d < z1 + 4; })());
    if (!by.length) continue;
    const spots: { x: number; z: number; ok: boolean }[] = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = p[2 * i], az = p[2 * i + 1], L = Math.hypot(p[2 * j] - ax, p[2 * j + 1] - az); if (L < 2.2) continue;
      const ex = (p[2 * j] - ax) / L, ez = (p[2 * j + 1] - az) / L, nx = ez * s, nz = -ex * s, bays = Math.max(1, Math.round(L / (b.k === 'ind' ? 5 : 3.1)));
      for (let k = 0; k < bays; k++) { const t = ((k + 0.5) * L) / bays, x = ax + ex * t, z = az + ez * t; spots.push({ x, z, ok: ![0.3, 0.8, 1.4, 2.2].some((d) => [-0.5, 0, 0.5].some((u) => { const X = x + nx * d + ex * u, Z = z + nz * d + ez * u; return pip(X, Z, p) || by.some((o) => pip(X, Z, o.p)); })) }); }
    }
    const near = (q: { x: number; z: number }) => (a: { x: number; z: number }, c: { x: number; z: number }) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(c.x - q.x, c.z - q.z);
    for (const q of shops) {
      if (DOORS[q.n]) { [q.x, q.z] = DOORS[q.n]; continue; }
      const now = [...spots].sort(near(q))[0]; if (!now || now.ok) continue;
      const to = spots.filter((c) => c.ok && !shops.some((o) => o !== q && Math.hypot(o.x - c.x, o.z - c.z) < 4)).sort(near(q))[0];
      if (to) { q.x = r1(to.x); q.z = r1(to.z); moved++; } else console.warn(`servizi: porta chiusa senza alternative, ${q.t} ${q.n} ${q.x}, ${q.z}`);
    }
  }

  // ---------- posti auto ----------
  const taken: [number, number][] = []; let cars = 0;
  /** rettangolo 2,4 x 4,8 (più un margine) libero da strade, edifici, acqua e altri posti? */
  const fits = (x: number, z: number, a: number) => {
    if (taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < 2.35)) return false;
    const cs = around(x, z, 30), c = Math.cos(a), n = Math.sin(a);
    for (const u of [-1.2, 0, 1.2]) for (const v of [-2.4, -0.8, 0.8, 2.4]) {
      const X = x + u * c + v * n, Z = z - u * n + v * c;
      for (const q of cs) {
        if (q.buildings.some((b) => Math.hypot(b.p[0] - X, b.p[1] - Z) < 500 && pip(X, Z, b.p))) return false;
        for (const r of q.roads) for (let i = 0; i + 3 < r.p.length; i += 2) if (SEG(X, Z, r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]) < r.w / 2 - 0.15) return false;
        if (q.water.some((w) => w.o && pip(X, Z, w.o))) return false;
      }
    }
    return true;
  };
  const stall = (x: number, z: number, a: number) => {
    if (!fits(x, z, a)) return;
    const c = chunks.get(key(x, z)); if (!c) return;
    taken.push([x, z]); (c.pk ??= []).push(r1(x), r1(z), r3(a), 0);
  };
  for (const l of LOTS) {
    const [lx, lz, rx, rz] = l.f, W = Math.hypot(rx - lx, rz - lz), dx = (rx - lx) / W, dz = (rz - lz) / W, P = (u: number, v: number): P2 => [lx + dx * u - dz * v, lz + dz * u + dx * v];
    const ring = [P(-1, -1), P(W + 1, -1), P(W + 1, l.d), P(-1, l.d)]; pave([...ring, ring[0]], 'ind');
    const flat = ring.flat().map(r1), done = new Set<Chunk>();
    for (let u = 0; u <= W; u += 10) for (let v = 0; v <= l.d; v += 5) { const c = chunks.get(key(...P(u, v))); if (c && !done.has(c)) { done.add(c); (c.clear ??= []).push(flat); } }
    for (const v of l.rows) for (let u = 2; u < W - 1; u += 2.6) stall(...P(u, v), Math.atan2(-dz, dx));
  }
  for (const [x0, z0, x1, z1] of AISLES) for (const c of chunks.values()) for (const r of c.roads) {
    if (r.t !== 'service') continue;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], ex = r.p[i + 2] - ax, ez = r.p[i + 3] - az, L = Math.hypot(ex, ez);
      if (L < 9 || ax < x0 || ax > x1 || az < z0 || az > z1) continue;
      for (let u = 4; u < L - 3; u += 2.6) for (const s of [1, -1]) { const nx = (-ez / L) * s, nz = (ex / L) * s, o = r.w / 2 + 2.5; stall(ax + (ex / L) * u + nx * o, az + (ez / L) * u + nz * o, Math.atan2(nx, nz)); }
    }
  }

  /** rettangolo libero da alberi e lampioni davanti a un ingresso */
  const free = (x: number, z: number, a: number, w: number, d: number) => { const P = (u: number, v: number) => [r1(x + u * Math.cos(a) + v * Math.sin(a)), r1(z - u * Math.sin(a) + v * Math.cos(a))], q = [P(-w / 2, 0), P(w / 2, 0), P(w / 2, d), P(-w / 2, d)].flat(); for (const c of around(x, z, 15)) (c.clear ??= []).push(q); };
  free(365.8, -236.2, Math.atan2(-0.055, 1), 20, 15);
  free(152.7, -510.6, Math.PI, 6, 4); // La Dispensa: la porta è al confine fra due blocchi

  // al massimo 9 auto per blocco: ognuna pesa migliaia di triangoli e da un parcheggio se ne vedono cinque o sei blocchi
  for (const c of chunks.values()) {
    const p = c.pk; if (!p) continue;
    const is = p.flatMap((_, i) => (i % 4 ? [] : [i])).sort((a, b) => hash(p[a], p[a + 1]) - hash(p[b], p[b + 1])), n = Math.min(9, Math.round(is.length * 0.35));
    for (const i of is.slice(0, n)) p[i + 3] = 1;
    cars += n;
  }

  // ---------- mercato: lastricato, niente alberi fra i banchi ----------
  { const e = [0.96, -0.281], U = STALLS.map((s) => s[0] * e[0] + s[1] * e[1]), V = STALLS.map((s) => -s[0] * e[1] + s[1] * e[0]), u0 = Math.min(...U) - 3, u1 = Math.max(...U) + 3, v0 = Math.min(...V) - 2.6, v1 = Math.max(...V) + 2.6, P = (u: number, v: number): P2 => [u * e[0] - v * e[1], u * e[1] + v * e[0]]; pave([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), P(u0, v0)], 'piazza'); }
  { const xs = STALLS.map((s) => s[0]), zs = STALLS.map((s) => s[1]), q = [Math.min(...xs) - 3, Math.min(...zs) - 3, Math.max(...xs) + 3, Math.min(...zs) - 3, Math.max(...xs) + 3, Math.max(...zs) + 3, Math.min(...xs) - 3, Math.max(...zs) + 3].map(r1); for (const c of around(3060, -1462, 20)) (c.clear ??= []).push(q); }
  for (const s of STATIONS) { const q = [-1, -1, 1, -1, 1, 1, -1, 1].map((v, i) => r1(i % 2 ? s.z + v * 13 : s.x + v * 13)); for (const c of around(s.x, s.z, 14)) (c.clear ??= []).push(q); }

  // ---------- scuole: un ingresso per ogni gruppo di edifici, sul lato verso la strada ----------
  const roads = [...chunks.values()].flatMap((c) => c.roads).filter((r) => r.w >= 4 && r.t !== 'track');
  const roadD = (x: number, z: number) => { let d = Infinity; for (const r of roads) { if (Math.abs(r.p[0] - x) > 200 || Math.abs(r.p[1] - z) > 200) continue; for (let i = 0; i + 3 < r.p.length; i += 2) d = Math.min(d, SEG(x, z, r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]) - r.w / 2); } return d; };
  const schools = all.filter((b) => b.k === 'school'), groups: any[][] = [];
  for (const b of schools) { const g = groups.find((q) => q.some((o) => Math.hypot(o.p[0] - b.p[0], o.p[1] - b.p[1]) < 90)); if (g) g.push(b); else groups.push([b]); }
  const NAMES = ['SCUOLA PRIMARIA', 'SCUOLA MEDIA', "SCUOLA DELL'INFANZIA"], log: string[] = [];
  groups.forEach((g, gi) => {
    let best: { s: number; x: number; z: number; a: number; w: number; l: number } | null = null;
    for (const b of g) {
      const p = b.p as number[], n = p.length / 2; let area = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; }
      if (Math.abs(area) < 260) continue;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ex = p[2 * j] - p[2 * i], ez = p[2 * j + 1] - p[2 * i + 1], L = Math.hypot(ex, ez); if (L < 10) continue;
        const s = area > 0 ? 1 : -1, nx = (ez / L) * s, nz = (-ex / L) * s, mx = (p[2 * i] + p[2 * j]) / 2, mz = (p[2 * i + 1] + p[2 * j + 1]) / 2;
        if (all.some((o) => Math.hypot(o.p[0] - mx, o.p[1] - mz) < 200 && [1, 3.5].some((d) => [-3, 0, 3].some((t) => pip(mx + nx * d - nz * t, mz + nz * d + nx * t, o.p))))) continue;
        const d = roadD(mx, mz); if (d < 3.6 || roadD(mx + nx * 3, mz + nz * 3) > d - 0.5) continue;
        const v = d - Math.min(20, L) * 0.4; if (!best || v < best.s) best = { s: v, x: mx, z: mz, a: Math.atan2(nx, nz), w: L, l: b.l ?? 3 };
      }
    }
    if (!best) return;
    const n = Math.hypot(best.x + 3040, best.z - 360) < 150 ? 'LICEO' : best.l < 3 ? NAMES[2] : NAMES[gi % 2], c = chunks.get(key(best.x, best.z)); if (!c) return;
    free(best.x, best.z, best.a, 11, 10);
    (c.sch ??= []).push({ x: r1(best.x), z: r1(best.z), a: r3(best.a), w: r1(best.w), n }); log.push(`${n} ${r1(best.x)},${r1(best.z)}`);
  });
  console.log(`servizi: ${renamed} insegne rinominate, ${moved} porte spostate, ${taken.length} posti auto (${cars} occupati), ${log.length} scuole:\n  ${log.join('\n  ')}`);
}
