// Ville, palazzi, barchesse, forte e fornace: dove sta la facciata, quanto è grande l'edificio e quanto spazio c'è davanti per il giardino.
// Il disegno è in src/world/villas.ts.
/** tipo, x e z a metà della facciata, angolo (+z verso chi la guarda), larghezza, profondità, f: spazio libero davanti (max 28 m); giardino: profondità, larghezza a sinistra e a destra */
export interface Villa { t: string; x: number; z: number; a: number; w: number; d: number; f?: number; g?: [number, number, number] }
interface Building { p: number[]; h: number; l: number; k: string; r: string; n?: string; s?: unknown; st?: string; v?: Villa }
interface Chunk { buildings: Building[]; roads: any[]; water: any[]; rails: any[]; clear?: number[][] }

const NAMED = /\bvill[ai]\b|villino|palazz|barchess|^ca' /i;
const SEG = (x: number, z: number, p: number[], i: number) => { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - p[i] - t * ex, z - p[i + 1] - t * ez); };
const pip = (x: number, z: number, p: number[]) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const r1 = (v: number) => Math.round(v * 10) / 10, r3 = (v: number) => Math.round(v * 1000) / 1000;

export function buildVillas(chunks: Map<string, Chunk>, size: number) {
  const near = (x: number, z: number) => { const i = Math.floor((x + size / 2) / size), j = Math.floor((z + size / 2) / size), out: Chunk[] = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = chunks.get(`${i + a}_${j + b}`); if (c) out.push(c); } return out; };
  const gardens: number[][] = [];
  /** terreno libero: niente edifici (tranne `self`), strade, binari, acqua, altri giardini */
  const free = (x: number, z: number, self: Building, cs: Chunk[]) => !gardens.some((q) => pip(x, z, q)) && cs.every((c) =>
    c.buildings.every((b) => b === self || (Math.abs(b.p[0] - x) > 150 || !pip(x, z, b.p) && !b.p.some((_, i) => i % 2 === 0 && SEG(x, z, [...b.p, b.p[0], b.p[1]], i) < 0.6)))
    && c.roads.every((r) => { for (let i = 0; i + 3 < r.p.length; i += 2) if (SEG(x, z, r.p, i) < r.w / 2 + (r.sw ? 1.6 : 0) + 0.9) return false; return true; })
    && c.rails.every((r) => { for (let i = 0; i + 3 < r.p.length; i += 2) if (SEG(x, z, r.p, i) < 3.5) return false; return true; })
    && c.water.every((w) => { if (w.o) return !pip(x, z, w.o); for (let i = 0; i + 3 < w.p.length; i += 2) if (SEG(x, z, w.p, i) < w.w / 2 + 0.8) return false; return true; }));
  const roadD = (x: number, z: number, cs: Chunk[]) => { let d = 120; for (const c of cs) for (const r of c.roads) if (!/track|steps/.test(r.t)) for (let i = 0; i + 3 < r.p.length; i += 2) d = Math.min(d, SEG(x, z, r.p, i) + (/footway|path|service|cycleway/.test(r.t) ? 8 : 0)); return d; };
  const waterD = (x: number, z: number, cs: Chunk[]) => { let d = 120; for (const c of cs) for (const w of c.water) if (w.o) for (let i = 0; i + 3 < w.o.length; i += 2) d = Math.min(d, SEG(x, z, w.o, i)); return d; };
  const stat: Record<string, number> = {}, list: string[] = [];
  for (const [key, c] of chunks) for (const b of c.buildings) {
    const n = b.n ?? '', fort = n === 'Forte Poerio', kiln = /fornace velluti/i.test(n);
    if (!(fort || kiln || b.k === 'villa' || NAMED.test(n) || key === '61_-4' && b.p[0] === 6128.3) || b.k === 'church' || /oratorio|agriturismo|dei leoni/i.test(n)) continue;
    // riquadro orientato più piccolo
    const p = b.p; let box = { ar: Infinity, u: [1, 0], a: 0, b: 0, c: 0, d: 0 }, area = 0;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, ex = p[j] - p[i], ez = p[j + 1] - p[i + 1], l = Math.hypot(ex, ez); area += (p[i] * p[j + 1] - p[j] * p[i + 1]) / 2;
      if (l < 1) continue;
      const u = [ex / l, ez / l]; let a = Infinity, e = -Infinity, f = Infinity, g = -Infinity;
      for (let k = 0; k < p.length; k += 2) { const s = p[k] * u[0] + p[k + 1] * u[1], t = -p[k] * u[1] + p[k + 1] * u[0]; a = Math.min(a, s); e = Math.max(e, s); f = Math.min(f, t); g = Math.max(g, t); }
      if ((e - a) * (g - f) < box.ar - 0.01) box = { ar: (e - a) * (g - f), u, a, b: e, c: f, d: g };
    }
    area = Math.abs(area); const fill = area / box.ar, cs = near(p[0], p[1]);
    const malc = key === '61_-4' && p[0] === 6128.3, wid = n === 'Villa Widmann' && area < 400;
    if (malc) { delete b.s; b.n = 'Villa Foscari "La Malcontenta"'; }
    if (area < 45) continue;
    let t = malc ? 'M' : wid ? 'W' : fort ? 'F' : kiln ? 'R' : /barchess/i.test(n) || fill < 0.7 && area > 450 ? 'B' : fill > 0.78 && !b.s ? 'V' : 'K';
    b.k = 'villa'; if (b.r === 'flat') b.r = 'hip'; // una villa ha sempre il tetto in coppi
    // il modello riempie il riquadro: se la pianta vera è più stretta, quello che si aggiunge dev'essere libero
    if (t === 'V' && fill < 0.93) for (let s = box.a; s <= box.b && t === 'V'; s += 1.5) for (let q = box.c; q <= box.d; q += 1.5) {
      const x = s * box.u[0] - q * box.u[1], z = s * box.u[1] + q * box.u[0];
      if (!pip(x, z, p) && !free(x, z, b, cs)) { t = 'K'; break; }
    }
    // quattro lati possibili del riquadro: mezzo, normale verso fuori, larghezza
    const [ux, uz] = box.u, at = (s: number, q: number): [number, number] => [s * ux - q * uz, s * uz + q * ux], ms = (box.a + box.b) / 2, mt = (box.c + box.d) / 2, W = box.b - box.a, D = box.d - box.c;
    let sides = [{ m: at(ms, box.d), nx: -uz, nz: ux, w: W, d: D }, { m: at(ms, box.c), nx: uz, nz: -ux, w: W, d: D }, { m: at(box.b, mt), nx: ux, nz: uz, w: D, d: W }, { m: at(box.a, mt), nx: -ux, nz: -uz, w: D, d: W }];
    // pianta irregolare: la facciata va su un muro vero, il più lungo fra quelli rivolti dalla parte giusta
    if (t === 'K' || t === 'B') {
      const cw = p.reduce((s, _, i) => (i % 2 ? s : s + p[i] * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1]), 0) > 0 ? 1 : -1;
      // lati quasi allineati contano come uno solo
      const q = p.slice(); for (let i = 0; i < q.length && q.length > 8; i += 2) { const n = q.length, a = (i + n - 2) % n, e = (i + 2) % n, ax = q[i] - q[a], az = q[i + 1] - q[a + 1], bx = q[e] - q[i], bz = q[e + 1] - q[i + 1]; if (Math.abs(ax * bz - az * bx) < 0.06 * Math.hypot(ax, az) * Math.hypot(bx, bz)) { q.splice(i, 2); i = -2; } }
      { const p = q;
      sides = []; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, ex = p[j] - p[i], ez = p[j + 1] - p[i + 1], l = Math.hypot(ex, ez); if (l > 7) sides.push({ m: [(p[i] + p[j]) / 2, (p[i + 1] + p[j + 1]) / 2], nx: (ez / l) * cw, nz: (-ex / l) * cw, w: l, d: 6 }); } }
      if (!sides.length) continue;
    }
    const long = Math.max(...sides.map((s) => s.w));
    const score = (s: (typeof sides)[0]) => (malc ? waterD(s.m[0] + s.nx * 3, s.m[1] + s.nz * 3, cs) : roadD(s.m[0] + s.nx * 3, s.m[1] + s.nz * 3, cs)) + (long - s.w) * 1.5 + [1, 2.5, 4].reduce((q, e) => q + [-0.3, 0, 0.3].reduce((h, f) => h + (cs.some((o) => o.buildings.some((y) => y !== b && pip(s.m[0] + s.nx * e - s.nz * f * s.w, s.m[1] + s.nz * e + s.nx * f * s.w, y.p))) ? 12 : 0), 0), 0);
    sides.sort((q, r) => score(q) - score(r));
    // qui il lato giusto si sa dalle scale e dai sentieri della mappa
    if (malc) sides[0] = { m: [6136.6, -398.1], nx: 0.559, nz: -0.829, w: 25.1, d: 22.5 };
    if (t === 'F') sides[0] = { m: [2607.9, -311.2], nx: 0.981, nz: -0.193, w: 32.2, d: 23 };
    const s = sides[0], v: Villa = { t, x: r1(s.m[0]), z: r1(s.m[1]), a: r3(Math.atan2(s.nx, s.nz)), w: r1(s.w), d: r1(s.d) };
    if ('VMW'.includes(t)) {
      b.st = 'no';
      const Q = (q: number, e: number) => [s.m[0] + s.nx * e + s.nz * q, s.m[1] + s.nz * e - s.nx * q].map(r1), w = s.w / 2;
      b.p = malc ? [...Q(-w, -4.6), ...Q(w, -4.6), ...Q(w, -s.d), ...Q(-w, -s.d)] : [...Q(-w, 0), ...Q(w, 0), ...Q(w, -s.d), ...Q(-w, -s.d)];
    } else b.st = t === 'F' || t === 'R' ? 'forte' : 'villa';
    if (t === 'F' || t === 'R') b.r = 'flat';
  if (t === 'F') { b.h = 5; b.l = 1; } if (t === 'R') b.h = 6;
    // giardino: si avanza finché tutta la larghezza è libera, poi ci si allarga ai lati
    if ('VKMW'.includes(t)) {
      const P = (q: number, e: number): [number, number] => [s.m[0] + s.nx * e + s.nz * q, s.m[1] + s.nz * e - s.nx * q], ok = (q: number, e: number) => free(...P(q, e), b, cs);
      const hw = Math.min(s.w / 2, 14) + 1; let f = 0;
      const row = (e: number) => { for (let q = -hw; q <= hw + 0.01; q += hw / Math.ceil(hw / 1.2)) if (!ok(q, e)) return false; return true; };
      while (f < 28 && row(f + 1)) f++;
      v.f = f;
      if (f >= 7 && !malc) {
        const grow = (sd: number) => { let g = hw; for (; g < hw + 7; g += 1) { let good = true; for (let e = 0.5; e <= f && good; e += 1) good = ok(sd * (g + 1), e); if (!good) break; } return g; };
        v.g = [f, r1(grow(-1)), r1(grow(1))];
        const [g, l, r] = v.g, q = [...P(-l, 0), ...P(r, 0), ...P(r, g), ...P(-l, g)].map(r1);
        gardens.push(q);
        // davanti al cancello niente panchine, cestini o alberi
        for (const o of cs) (o.clear ??= []).push([...P(-3, g), ...P(3, g), ...P(3, g + 3), ...P(-3, g + 3)].map(r1));
        for (const o of cs) { const [i, j] = [...chunks].find((e) => e[1] === o)![0].split('_').map(Number); const xs = q.filter((_, k) => k % 2 === 0), zs = q.filter((_, k) => k % 2); if (Math.max(...xs) > (i - 0.5) * size && Math.min(...xs) < (i + 0.5) * size && Math.max(...zs) > (j - 0.5) * size && Math.min(...zs) < (j + 0.5) * size) (o.clear ??= []).push(q); }
      }
    }
    // davanti al portone niente alberi, cespugli o lampioni messi a caso
    if (!v.g) {
      const P = (q: number, e: number) => [s.m[0] + s.nx * e + s.nz * q, s.m[1] + s.nz * e - s.nx * q].map(r1), h = malc ? 12 : t === 'B' ? s.w / 2 : Math.min(s.w / 2, 5), e = malc ? 11 : 6;
      const q = [...P(-h, 0), ...P(h, 0), ...P(h, e), ...P(-h, e)];
      for (const o of cs) (o.clear ??= []).push(q);
    }
    if (wid) { const q = Array.from({ length: 12 }, (_, i) => [1771.6 + Math.sin(i * 0.5236) * 9.6, -997 + Math.cos(i * 0.5236) * 9.6].map(r1)).flat(); for (const o of cs) (o.clear ??= []).push(q); } // la fontana nel parco
    b.v = v; stat[t] = (stat[t] ?? 0) + 1; if (v.g) stat.giardini = (stat.giardini ?? 0) + 1;
    list.push(`${t} ${n || '(senza nome)'} ${v.x},${v.z} ${v.w}x${v.d}${v.g ? ` giardino ${v.g}` : ''}${b.s ? ' negozio' : ''}`);
  }
  console.log('ville:', JSON.stringify(stat));
  return list;
}
