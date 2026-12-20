// Impianti sportivi e parchi giochi: nei dati OSM di Mira ci sono le tribune ma quasi nessun campo, quindi qui si sceglie il posto,
// cercando in parchi e scuole un rettangolo libero da edifici, strade, sentieri, acqua e giardini. Il disegno è in src/world/sports.ts.
/** tipo, centro, angolo (x locale lungo il lato lungo), misure, variante di colore */
export interface Sport { t: string; x: number; z: number; a: number; w: number; d: number; v: number }
type P2 = [number, number];
interface Chunk { buildings: any[]; roads: any[]; water: any[]; areas: any[]; rails: any[]; clear?: number[][]; cem?: unknown; sp?: Sport[] }

const SEG = (x: number, z: number, p: number[], i: number) => { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - p[i] - t * ex, z - p[i + 1] - t * ez); };
const pip = (x: number, z: number, p: number[]) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const r1 = (v: number) => Math.round(v * 10) / 10, r3 = (v: number) => Math.round(v * 1000) / 1000;

const SIZE: Record<string, [number, number]> = { stadio: [166, 88], calcio: [94, 58], calcetto: [44, 24], basket: [31, 18], tennis: [36, 18], giochi: [20, 14], skate: [32, 18], piscina: [46, 30] };
const FIXED: Sport[] = [
  // dentro le tribune segnate sulla mappa: curva a sud, quindi con la pista attorno al campo
  { t: 'stadio', x: 1898.6, z: -632.5, a: r3(Math.atan2(-0.99, 0.138)), w: 166, d: 88, v: 0 },
  { t: 'calcio', x: 412.3, z: -861, a: r3(Math.atan2(-0.997, -0.0723)), w: 96, d: 60, v: 1 },
  { t: 'coperto', x: 1573.4, z: 435.76, a: 0.446, w: 34.6, d: 33.9, v: 0 }, // il pallone bianco segnato sulla mappa
];
/** tipo, punto vicino a cui cercare, raggio */
const WANT: [string, number, number, number][] = [
  ['piscina', 485, -815, 70],
  ['calcio', 3295, 4912, 200], ['calcio', 7182, -3958, 160], 
  ['calcetto', 4315, -2528, 110], ['calcetto', -2275, 2120, 110], ['calcetto', 1820, 3566, 90], ['calcetto', 5730, -78, 90], ['calcetto', 2340, -2520, 110],
  ['basket', -3010, 370, 130], ['basket', 4190, -2010, 110], ['basket', -2250, 2370, 110], ['basket', 2280, 1430, 110], ['basket', 385, -690, 110], ['basket', 3400, -1926, 110], ['basket', -641, -3500, 110], ['basket', 7554, -3068, 110],
  ['tennis', 1950, -480, 130], ['tennis', 7424, -3790, 120], ['tennis', 4242, -2055, 90],
  ['skate', 1941, -104, 120],
  ['giochi', -3356, 1687, 60], ['giochi', -1845, 2489, 60], ['giochi', 7654, -3407, 70], ['giochi', 4075, -2001, 70], ['giochi', 4219, -2428, 60], ['giochi', 1701, -789, 80], ['giochi', 1472, 60, 50], ['giochi', 20, -365, 50],
  ['giochi', -1836, 5358, 60], ['giochi', 505, 5500, 60], ['giochi', 7493, -3163, 50], ['giochi', 5990, -170, 70], ['giochi', 1820, 3580, 60], ['giochi', -2964, 800, 90], ['giochi', 1706, 1714, 50], ['giochi', 5498, -1620, 130],
];

export function buildSports(chunks: Map<string, Chunk>, size: number, bounds: number[], addWater: (ring: P2[]) => void) {
  const key = (x: number, z: number) => `${Math.floor((x + size / 2) / size)}_${Math.floor((z + size / 2) / size)}`;
  const taken: number[][] = [], out: string[] = [];
  const quad = (s: { x: number; z: number; a: number }, w: number, d: number): number[] => { const c = Math.cos(s.a), n = Math.sin(s.a); return [[-w, -d], [w, -d], [w, d], [-w, d]].flatMap(([u, v]) => [s.x + (u * c + v * n) / 2, s.z + (-u * n + v * c) / 2]); };
  const put = (s: Sport) => {
    const q = quad(s, s.w + 3, s.d + 3).map(r1), home = chunks.get(key(s.x, s.z))!;
    (home.sp ??= []).push(s); taken.push(q);
    // dentro niente decorazioni a caso, in tutti i blocchi toccati
    const xs = q.filter((_, i) => !(i % 2)), zs = q.filter((_, i) => i % 2), seen = new Set<string>();
    for (let x = Math.min(...xs); x < Math.max(...xs) + size; x += size) for (let z = Math.min(...zs); z < Math.max(...zs) + size; z += size) { const k = key(Math.min(x, Math.max(...xs)), Math.min(z, Math.max(...zs))), c = chunks.get(k); if (c && !seen.has(k)) { seen.add(k); (c.clear ??= []).push(q); } }
    // la vasca è acqua vera: ci si nuota (bordo un po' più largo, coperto dal marciapiede della piscina)
    if (s.t === 'piscina') { const c = Math.cos(s.a), n = Math.sin(s.a), o = { x: s.x - 5 * c, z: s.z + 5 * n, a: s.a }, b = quad(o, 25.8, 13.3); addWater([[b[0], b[1]], [b[2], b[3]], [b[4], b[5]], [b[6], b[7]], [b[0], b[1]]]); }
    out.push(`${s.t} ${s.x},${s.z} a ${s.a}`);
  };
  for (const s of FIXED) put(s);
  WANT.forEach(([t, tx, tz, R], i) => {
    const [w, d] = SIZE[t], reach = R + w, cs = [...chunks.entries()].filter(([k]) => { const [a, b] = k.split('_').map(Number); return Math.abs(a * size - tx) < reach + size && Math.abs(b * size - tz) < reach + size; }).map((e) => e[1]);
    const near = (p: number[]) => p.some((_, j) => j % 2 === 0 && Math.abs(p[j] - tx) < reach + 30 && Math.abs(p[j + 1] - tz) < reach + 30);
    const bs = cs.flatMap((c) => c.buildings).filter((b) => near(b.p)).map((b) => [...b.p, b.p[0], b.p[1]] as number[]);
    const ls = cs.flatMap((c) => [...c.roads.map((r) => ({ p: r.p as number[], w: r.w / 2 + (r.sw ? 1.6 : 0) + 1.2 })), ...c.rails.map((r) => ({ p: r.p as number[], w: 6 })), ...c.water.filter((q) => !q.o).map((q) => ({ p: q.p as number[], w: q.w / 2 + 2.5 }))]).filter((l) => near(l.p));
    const ps = cs.flatMap((c) => [...c.water.filter((q) => q.o).map((q) => q.o as number[]), ...(c.clear ?? []), ...c.areas.filter((q) => q.t === 'farm').map((q) => q.o as number[])]).concat(taken).filter((p) => near(p) || pip(tx, tz, p));
    const bad = (x: number, z: number) => x < bounds[0] + 2 || z < bounds[1] + 2 || x > bounds[2] - 2 || z > bounds[3] - 2
      || bs.some((p) => { if (pip(x, z, p)) return true; for (let j = 0; j + 3 < p.length; j += 2) if (SEG(x, z, p, j) < 2.5) return true; return false; })
      || ls.some((l) => { for (let j = 0; j + 3 < l.p.length; j += 2) if (SEG(x, z, l.p, j) < l.w) return true; return false; })
      || ps.some((p) => pip(x, z, p) || SEG(x, z, [...p.slice(-2), p[0], p[1]], 0) < 1 || p.some((_, j) => j % 2 === 0 && j + 3 < p.length && SEG(x, z, p, j) < 1));
    const G = 2, N = Math.ceil(reach / G), cell = new Map<number, boolean>();
    const busy = (x: number, z: number) => { const a = Math.round((x - tx) / G), b = Math.round((z - tz) / G), k = (a + N + 40) * 10000 + b + N + 40; let v = cell.get(k); if (v === undefined) cell.set(k, (v = bad(tx + a * G, tz + b * G))); return v; };
    // orientato come le case e le strade attorno
    const angs = new Map<number, number>();
    for (const p of [...bs, ...ls.map((l) => l.p)]) for (let j = 0; j + 3 < p.length; j += 2) { const ex = p[j + 2] - p[j], ez = p[j + 3] - p[j + 1], l = Math.hypot(ex, ez); if (l < 6) continue; const dg = ((Math.round((Math.atan2(-ez, ex) * 180) / Math.PI / 4) * 4) % 90 + 90) % 90; angs.set(dg, (angs.get(dg) ?? 0) + l / (20 + Math.hypot(p[j] - tx, p[j + 1] - tz))); }
    const as = [...angs].sort((a, b) => b[1] - a[1]).slice(0, 6).map((a) => a[0]); if (!as.length) as.push(0);
    let best: { s: number; x: number; z: number; a: number } | null = null;
    for (let x = tx - R; x <= tx + R; x += 2) for (let z = tz - R; z <= tz + R; z += 2) {
      const far = Math.hypot(x - tx, z - tz); if (far > R || busy(x, z)) continue;
      as.forEach((dg, rank) => { for (const q of [0, 90]) {
        const s = far + rank * 4; if (best && s >= best.s) return;
        const a = ((dg + q) * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), nu = Math.ceil(w / 2), nv = Math.ceil(d / 2); let ok = true;
        for (let iu = 0; iu <= nu && ok; iu++) for (let iv = 0; iv <= nv && ok; iv++) { const u = (iu / nu - 0.5) * w, v = (iv / nv - 0.5) * d; if (busy(x + u * c + v * n, z - u * n + v * c)) ok = false; }
        if (ok) best = { s, x, z, a };
      } });
    }
    if (!best) { console.warn(`${t} vicino a ${tx},${tz}: nessun posto libero`); return; }
    const b: { x: number; z: number; a: number } = best;
    put({ t, x: r1(b.x), z: r1(b.z), a: r3(b.a), w, d, v: i % 4 });
  });
  console.log(`sport (${out.length}):\n  ${out.join('\n  ')}`);
}
