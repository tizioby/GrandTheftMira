// Campagna e zona industriale: riconosce fienili, cascine, serre, serbatoi, capannoni e cabine elettriche dalle etichette di OSM
// e sceglie dove mettere quello che OSM non ha (vigne, trattori, gru, container, tralicci, cartelli, fermate, edicole, pontili),
// sempre controllando che il posto sia libero. Il disegno è in src/world/country.ts.
type P2 = [number, number];
interface Chunk { buildings: any[]; roads: any[]; water: any[]; areas: any[]; rails: any[]; clear?: number[][]; sp?: any[]; ct?: any[][]; vy?: number[] }
export interface Land { k: string; p: P2[] }
export interface RoadWay { p: P2[]; t: string; w: number; sw: boolean; n?: string; round?: boolean }
interface Pads { b: number; r: number; w: number; o: number }
interface Item { k: 'b' | 'r' | 'w' | 'o'; /** distanza dal bordo, negativa o zero dentro */ d: (x: number, z: number) => number }

const r1 = (v: number) => Math.round(v * 10) / 10, r3 = (v: number) => Math.round(v * 1000) / 1000;
const hash = (x: number, z: number) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
const SEG = (x: number, z: number, a: number, b: number, c: number, d: number) => { const ex = c - a, ez = d - b, t = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - a - t * ex, z - b - t * ez); };
const pip = (x: number, z: number, p: number[]) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const polyD = (p: number[]) => (x: number, z: number) => { if (pip(x, z, p)) return -1; let d = Infinity; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) d = Math.min(d, SEG(x, z, p[j], p[j + 1], p[i], p[i + 1])); return d; };
const bboxOf = (p: number[]) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };
const areaOf = (p: number[]) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return a / 2; };
/** sistema locale come in kit.ts: u verso destra, v in avanti */
const local = (x: number, z: number, a: number) => { const c = Math.cos(a), s = Math.sin(a); return (u: number, v: number): P2 => [x + u * c + v * s, z - u * s + v * c]; };

/** rettangolo più stretto che contiene la pianta: centro, verso, lati e quanto ne è pieno */
function box(p: number[]) {
  let best = { x: 0, z: 0, a: 0, w: 0, d: 0, full: 0 }, min = Infinity;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const L = Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]); if (L < 0.5) continue;
    const a = Math.atan2(-(p[i + 1] - p[j + 1]), p[i] - p[j]), c = Math.cos(a), s = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let q = 0; q < p.length; q += 2) { const u = p[q] * c - p[q + 1] * s, v = p[q] * s + p[q + 1] * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const w = u1 - u0, d = v1 - v0; if (w * d >= min) continue; min = w * d;
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
    best = w >= d ? { x: u * c + v * s, z: -u * s + v * c, a, w, d, full: 0 } : { x: u * c + v * s, z: -u * s + v * c, a: a + Math.PI / 2, w: d, d: w, full: 0 };
  }
  best.full = Math.abs(areaOf(p)) / min;
  return best;
}
/** pianta senza i vertici quasi allineati */
function simple(p: number[]) {
  const n = p.length / 2, out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n, b = (i + 1) % n, x = p[2 * i], z = p[2 * i + 1], ax = x - p[2 * a], az = z - p[2 * a + 1], bx = p[2 * b] - x, bz = p[2 * b + 1] - z;
    if (Math.abs(ax * bz - az * bx) > 0.06 * Math.hypot(ax, az) * Math.hypot(bx, bz)) out.push([x, z]);
  }
  return out;
}

/** nomi inventati sui capannoni */
const FIRMS = ['TRASPORTI LAGUNA', 'OFFICINE BRENTANE', 'METALTECNICA 3V', 'LEGNAMI ORIAGO', 'VETRERIA SERENISSIMA', 'IMBALLI RIVIERA', 'TERMOIDRAULICA DOGE', 'FONDERIE MIRESI', 'PLASTICA NORDEST', 'CARTOTECNICA MALCO', 'ELETTROBRENTA', 'MARMI DEL DOGE', 'SPEDIZIONI LEON', 'CALZATURIFICIO ADA', 'MOBILIFICIO TRON', 'GOMMA E GOMME', 'MECCANICA FUSINA', 'COLORIFICIO ALBA', 'CARPENTERIA BOTTE', 'RICAMBI MARGHERA'];
const RANK: Record<string, number> = { motorway: 6, trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 2, living_street: 1 };
/** paesi (OSM qui non ne ha i punti): nome, centro e distanza dei cartelli */
const TOWNS: [string, number, number, number][] = [['Mira', 350, -250, 900], ['Oriago', 3765, -2040, 900], ['Borbiago', 2360, -2400, 520], ['Marano', -440, -3565, 520], ['Malcontenta', 6408, -330, 480], ['Sambruson', -2200, 2260, 560], ['Calcroci', -1910, 5360, 480], ['Vetrego', -1930, -2657, 480], ['Lughetto', 385, 5595, 480], ['Gambarare', 2290, 900, 560], ['Dolo', -3150, 700, 620]];
const MIRALANZA = [300, -70, 800, 780];

export function buildCountry(chunks: Map<string, Chunk>, size: number, land: Land[], ways: RoadWay[]) {
  const key = (x: number, z: number) => `${Math.floor((x + size / 2) / size)}_${Math.floor((z + size / 2) / size)}`;
  const all = [...chunks.values()].flatMap((c) => c.buildings), tally: Record<string, number> = {};
  const count = (k: string) => { tally[k] = (tally[k] ?? 0) + 1; };

  // ---------- cosa occupa il terreno, cercabile per quadretti ----------
  const CELL = 25, grid = new Map<string, Item[]>();
  const occupy = (bb: number[], it: Item) => { for (let i = Math.floor((bb[0] - 8) / CELL); i <= (bb[2] + 8) / CELL; i++) for (let j = Math.floor((bb[1] - 8) / CELL); j <= (bb[3] + 8) / CELL; j++) { const k = `${i}_${j}`, l = grid.get(k); if (l) l.push(it); else grid.set(k, [it]); } };
  const poly = (k: Item['k'], p: number[]) => occupy(bboxOf(p), { k, d: polyD(p) });
  for (const b of all) { poly('b', b.p); for (const s of [b.s, ...(b.ss ?? [])]) if (s) occupy([s.x, s.z, s.x, s.z], { k: 'o', d: (x, z) => Math.hypot(x - s.x, z - s.z) - 4.5 }); }
  for (const c of chunks.values()) {
    for (const r of [...c.roads, ...c.rails]) for (let i = 0; i + 3 < r.p.length; i += 2) { const [a, b, e, f] = r.p.slice(i, i + 4), o = r.w / 2 + (r.sw ? 1.6 : 0); occupy([Math.min(a, e) - o, Math.min(b, f) - o, Math.max(a, e) + o, Math.max(b, f) + o], { k: 'r', d: (x, z) => SEG(x, z, a, b, e, f) - o }); }
    for (const w of c.water) { if (w.o) poly('w', w.o); else for (let i = 0; i + 3 < w.p.length; i += 2) { const [a, b, e, f] = w.p.slice(i, i + 4), o = w.w / 2; occupy([Math.min(a, e) - o, Math.min(b, f) - o, Math.max(a, e) + o, Math.max(b, f) + o], { k: 'w', d: (x, z) => SEG(x, z, a, b, e, f) - o }); } }
    for (const p of c.clear ?? []) poly('o', p);
    for (const s of c.sp ?? []) { const P = local(s.x, s.z, s.a); poly('o', [P(-s.w / 2, -s.d / 2), P(s.w / 2, -s.d / 2), P(s.w / 2, s.d / 2), P(-s.w / 2, s.d / 2)].flat()); }
  }
  const dist = (k: Item['k'], x: number, z: number) => { let d = Infinity; for (const it of grid.get(`${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`) ?? []) if (it.k === k) d = Math.min(d, it.d(x, z)); return d; };
  const free = (x: number, z: number, p: Pads) => { if (!chunks.has(key(x, z))) return false; for (const it of grid.get(`${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`) ?? []) if (it.d(x, z) < p[it.k]) return false; return true; };
  const rectFree = (x: number, z: number, a: number, w: number, d: number, p: Pads) => { const P = local(x, z, a), n = Math.ceil(w / 1.5), m = Math.ceil(d / 1.5); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) if (!free(...P((i / n - 0.5) * w, (j / m - 0.5) * d), p)) return false; return true; };
  const ring = (x: number, z: number, a: number, w: number, d: number) => { const P = local(x, z, a); return [P(-w / 2, -d / 2), P(w / 2, -d / 2), P(w / 2, d / 2), P(-w / 2, d / 2)].flat().map(r1); };
  /** occupa un rettangolo e ci vieta alberi e lampioni */
  const take = (x: number, z: number, a: number, w: number, d: number, clear = true) => {
    const q = ring(x, z, a, w, d); poly('o', q); if (!clear) return;
    const done = new Set<string>(), P = local(x, z, a);
    for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) { const k = key(...P(u * (w + 6), v * (d + 6))), c = chunks.get(k); if (c && !done.has(k)) { done.add(k); (c.clear ??= []).push(q); } }
  };
  const put = (t: string, x: number, z: number, a: number, ...more: (number | string)[]) => { const c = chunks.get(key(x, z)); if (!c) return; (c.ct ??= []).push([t, r1(x), r1(z), r3(a), ...more.map((v) => (typeof v === 'number' ? r3(v) : v))]); count(t); };
  /** primo posto libero attorno a (x, z), a spirale */
  const search = (x: number, z: number, R: number, ok: (x: number, z: number) => boolean): P2 | null => { for (let r = 0, t = 0; r < R; t += Math.min(1, 3 / Math.max(1, r)), r = 3 * (t / 6.283)) { const X = x + Math.cos(t) * r, Z = z + Math.sin(t) * r; if (ok(X, Z)) return [X, Z]; } return null; };
  const lands = (...k: string[]) => land.filter((l) => k.includes(l.k)).map((l) => { const p = l.p.flat(); return { p, bb: bboxOf(p), a: Math.abs(areaOf(p)) }; });
  const inAny = (ls: { p: number[]; bb: number[] }[]) => (x: number, z: number) => ls.find((l) => x >= l.bb[0] && x <= l.bb[2] && z >= l.bb[1] && z <= l.bb[3] && pip(x, z, l.p));
  /** quanto spazio libero c'è davanti, fino a 14 m */
  const ahead = (x: number, z: number, a: number) => { for (let v = 1; v < 14; v++) if (!free(x + Math.sin(a) * v, z + Math.cos(a) * v, { b: 0.1, r: -9, w: 0.1, o: -9 })) return v; return 14; };

  // ---------- edifici riconosciuti dalle etichette ----------
  const indus = lands('industrial'), isInd = inAny(indus), yards = lands('farmyard'), inYard = inAny(yards);
  const farm = new Map<object, any>(), barns: ReturnType<typeof box>[] = [], sheds: any[] = [];
  const glass: any[] = [];
  for (const b of all) {
    const o = b.o as string | undefined; delete b.o;
    if (b.st || b.s || b.v || b.ss) continue;
    const q = box(b.p), A = Math.abs(areaOf(b.p)), n = b.p.length / 2, h = hash(b.p[0], b.p[1]);
    if (q.x > MIRALANZA[0] && q.x < MIRALANZA[2] && q.z > MIRALANZA[1] && q.z < MIRALANZA[3]) continue;
    const ind = isInd(q.x, q.z), R = Math.sqrt(A / Math.PI), round = n >= 8 && q.w / q.d < 1.08 && Math.abs(q.full - 0.785) < 0.06;
    if (o === 'storage_tank' || (round && ind && q.x > 6300 && R > 1.4)) {
      const H = R < 2.2 ? 7 + h * 5 : R < 6 ? 8 + h * 5 : R < 12 ? 10 + h * 3 : 13 + h * 2;
      b.st = 'camp'; b.h = r1(H); b.cy = ['tank', r1(q.x), r1(q.z), r1(R), Math.floor(h * 97) % 5]; count('tank'); continue;
    }
    if (o === 'greenhouse') { glass.push(b); continue; }
    if (o === 'transformer_tower' && q.full > 0.8) { const a = ahead(...local(q.x, q.z, q.a)(0, q.d / 2 + 0.5), q.a) > 4 ? q.a : q.a + Math.PI; b.st = 'camp'; b.h = 7.2; b.cy = ['cabina', r1(q.x), r1(q.z), r3(a), r1(q.w), r1(q.d)]; count('cabina'); continue; }
    if (o === 'construction' && A > 60) { b.st = 'camp'; b.l = Math.max(2, Math.min(5, Math.round(2 + h * 3))); b.h = b.l * 3.1; b.cy = ['cantiere']; count('cantiere'); continue; }
    if ((o === 'farm_auxiliary' || (b.k === 'small' && A > 70 && inYard(q.x, q.z))) && A >= 45) {
      if (q.full < 0.86 || q.d < 4) { b.h = r1(Math.max(b.h, 3.6 + h)); continue; }
      const P = local(q.x, q.z, q.a), f = ahead(...P(0, q.d / 2 + 0.5), q.a), k = ahead(...P(0, -q.d / 2 - 0.5), q.a + Math.PI); if (k > f) q.a += Math.PI;
      const s = A > 600 && q.w / q.d > 2 ? 3 : A > 260 ? (h < 0.22 ? 0 : 2) : h < 0.5 && q.w > 8 ? 0 : 1;
      b.st = 'camp'; b.h = [4.4, 3.5, 5.2, 3.6][s] + (s < 3 ? r1((h * 7) % 0.8) : 0); b.cy = ['barn', r1(q.x), r1(q.z), r3(q.a), r1(q.w), r1(q.d), s, Math.floor(h * 1000)]; count('barn'); barns.push({ ...q, full: s }); continue;
    }
    if (b.k === 'res' && !b.n && A > 85 && A < 600 && q.full > 0.84 && q.d > 6) { const y = inYard(q.x, q.z); if (y) { const old = farm.get(y); if (!old || A > old.A) farm.set(y, { b, q, A, h }); } }
    // senza etichetta in mezzo a una zona industriale: capannone, non una casa con le persiane
    if (b.k === 'res' && ind && A > 160 && !b.n) { b.k = 'ind'; b.l = 1; b.h = r1(6.5 + h * 3); b.r = 'flat'; }
    if (b.k === 'ind' && A > 180) sheds.push({ b, A, h, q });
  }
  for (const { b, q, h } of farm.values()) {
    const P = local(q.x, q.z, q.a), f = ahead(...P(0, q.d / 2 + 0.5), q.a), k = ahead(...P(0, -q.d / 2 - 0.5), q.a + Math.PI); if (k > f) q.a += Math.PI;
    b.st = 'camp'; b.l = 2; b.h = 6; b.cy = ['cascina', r1(q.x), r1(q.z), r3(q.a), r1(q.w), r1(q.d), Math.floor(h * 1000)]; count('cascina');
  }

  // ---------- serre: campate di vetro dentro la pianta vera, tunnel di telo nelle altre aziende ----------
  const span = (x: number, z: number, a: number, w: number, d: number, t: string) => {
    const c = chunks.get(key(x, z)); if (!c) return; const p = ring(x, z, a, w, d);
    c.buildings.push({ p, h: t === 'serra' ? 3.4 : 2.2, l: 1, k: 'small', r: 'flat', c: Math.floor(hash(x, z) * 1000), st: 'camp', cy: [t, r1(x), r1(z), r3(a), r1(w), r1(d)] }); poly('b', p); count(t);
  };
  /** riempie una pianta di campate larghe `w` ogni `step`, lunghe al massimo `max` */
  const spans = (p: number[], w: number, step: number, max: number, gap: number, inset: number, t: string, ok: (x: number, z: number, a: number, w: number, d: number) => boolean) => {
    const q = box(p), P = local(q.x, q.z, q.a);
    for (let u = -q.w / 2 + inset + w / 2; u + w / 2 <= q.w / 2 - inset + 0.1; u += step) {
      const good = (v: number) => [-0.48, 0, 0.48].every((e) => pip(...P(u + e * w, v), p));
      for (let v = -q.d / 2 + inset; v < q.d / 2 - inset; v += 1) {
        if (!good(v)) continue;
        let e = v; while (e - v < max && e + 1 <= q.d / 2 - inset + 0.1 && good(e + 1)) e += 1;
        while (e - v >= 8 && !ok(...P(u, (v + e) / 2), q.a, w, e - v)) e -= 4;
        if (e - v >= 8) { span(...P(u, (v + e) / 2), q.a, w, e - v, t); v = e + gap; }
      }
    }
  };
  for (const b of glass) {
    for (const c of chunks.values()) { const i = c.buildings.indexOf(b); if (i >= 0) c.buildings.splice(i, 1); }
    spans(b.p, 8, 8, 60, -1, 0, 'serra', () => true);
  }
  for (const l of lands('greenhouse_horticulture')) spans(l.p, 7.5, 9.5, 42, 6, 4, 'tunnel', (x, z, a, w, d) => rectFree(x, z, a, w, d, { b: 2, r: 1.5, w: 2, o: 0.5 }));

  // ---------- capannoni: fascia colorata, portoni di carico, insegna, rimorchi ----------
  const firm = new Map<string, number>();
  for (const { b, A, h } of sheds) {
    const ringP = simple(b.p); if (ringP.length < 3) continue;
    const s = areaOf(ringP.flat()) > 0 ? 1 : -1; let best: { l: P2; r: P2; s: number; a: number; w: number } | null = null;
    ringP.forEach((A0, i) => {
      const B = ringP[(i + 1) % ringP.length], L = Math.hypot(B[0] - A0[0], B[1] - A0[1]); if (L < 12) return;
      const nx = ((B[1] - A0[1]) / L) * s, nz = (-(B[0] - A0[0]) / L) * s, mx = (A0[0] + B[0]) / 2, mz = (A0[1] + B[1]) / 2, a = Math.atan2(nx, nz);
      const v = Math.min(L, 60) * 0.3 + [-0.3, 0, 0.3].reduce((t, e) => t + ahead(mx + (B[0] - A0[0]) * e + nx * 0.6, mz + (B[1] - A0[1]) * e + nz * 0.6, a), 0) - Math.min(40, dist('r', mx, mz)) * 0.2;
      if (!best || v > best.s) best = { l: s > 0 ? B : A0, r: s > 0 ? A0 : B, s: v, a, w: L };
    });
    const f = best as { l: P2; r: P2; a: number; w: number } | null, col = Math.floor(h * 53) % 6;
    if (!f) { b.cy = ['cap', col]; count('cap'); continue; }
    const mx = (f.l[0] + f.r[0]) / 2, mz = (f.l[1] + f.r[1]) / 2, room = ahead(mx + Math.sin(f.a) * 0.6, mz + Math.cos(f.a) * 0.6, f.a), docks = room > 5 ? Math.min(6, Math.floor(f.w / (A > 2500 ? 8 : 11))) : 0;
    const cell = `${Math.round(mx / 120)}_${Math.round(mz / 120)}`, name = f.w > 17 && (firm.get(cell) ?? 0) < 1 && room > 6 && h < 0.75 ? FIRMS[Math.floor(hash(mx, mz) * FIRMS.length)] : '';
    if (name) firm.set(cell, 1);
    b.cy = ['cap', col, r1(f.l[0]), r1(f.l[1]), r1(f.r[0]), r1(f.r[1]), docks, name]; count('cap');
    // un rimorchio su tre portoni, se ci sta
    const P = local(mx, mz, f.a);
    for (let i = 0; i < docks; i++) { const u = ((i + 0.5) / docks - 0.5) * f.w, [x, z] = P(u, 7.2); if (A > 900 && hash(x, z) < 0.34 && rectFree(x, z, f.a, 2.7, 12.4, { b: 0.35, r: 0.6, w: 1, o: 0.3 })) { put('rimorchio', x, z, f.a, Math.floor(hash(z, x) * 4)); take(x, z, f.a, 2.7, 12.4); } }
  }

  // ---------- porto: gru di banchina e container, posti cercati lungo la riva sud del canale ----------
  const shore = (x: number) => { for (let z = -120; z > -900; z -= 1) if (dist('w', x, z) < 0) return z; return NaN; };
  const PORT: Pads = { b: 2, r: 1.5, w: 1, o: 0.5 };
  for (const x of [7745, 7825, 7905, 7985, 8065]) {
    const z = shore(x), dz = shore(x + 12) - shore(x - 12); if (!(Math.abs(dz) < 25)) continue;
    const a = Math.atan2(dz, -24), nx = Math.sin(a), nz = Math.cos(a), X = x - nx * 9.5, Z = z - nz * 9.5; // +v verso l'acqua
    if (rectFree(X, Z, a, 13, 15, PORT)) { put('gruporto', X, Z, a, Math.floor(hash(x, 1) * 3)); take(X, Z, a, 13, 17); }
    const P = local(x - nx * 30, z - nz * 30, a);
    for (let row = 0; row < 4; row++) for (const u of [-26, -13, 0, 13, 26]) { const [cx, cz] = P(u, -row * 9); if (hash(cx, cz) < 0.86 && rectFree(cx, cz, a, 12.2, 5.2, PORT)) { put('container', cx, cz, a, 1 + Math.floor(hash(cz, cx) * 3.2), Math.floor(hash(cx, 3) * 64)); take(cx, cz, a, 12.2, 5.2); } }
  }
  // container e cataste sparse accanto ai capannoni grandi
  for (const { A, q } of sheds) { if (A < 1500 || hash(q.x, q.z) > 0.5) continue; const a = q.a, p = search(q.x + q.d / 2 + 12, q.z, 60, (x, z) => rectFree(x, z, a, 12.2, 5.2, { b: 2.5, r: 2, w: 2, o: 1 }) && !!isInd(x, z)); if (p) { put('container', ...p, a, 1 + Math.floor(hash(...p) * 2), Math.floor(hash(p[1], p[0]) * 64)); take(...p, a, 12.2, 5.2); } }
  // impianti del petrolchimico, ciminiere, fasci di tubi
  for (const [x, z, a] of [[7760, -1770, 0.4], [7420, -1600, 0.4], [8170, -1790, 0.4], [7660, -1480, 0.4], [8060, -2080, 0.4], [7350, -880, 0.1], [8120, -800, 0.4]]) { const p = search(x, z, 130, (X, Z) => rectFree(X, Z, a, 32, 18, { b: 3, r: 2, w: 3, o: 2 })); if (p) { put('impianto', ...p, a, Math.floor(hash(x, z) * 100)); take(...p, a, 32, 18); } }
  for (const [x, z] of [[8040, -1780], [7560, -1790], [8250, -2620], [7150, -2150]]) { const p = search(x, z, 90, (X, Z) => rectFree(X, Z, 0, 7, 7, { b: 2, r: 2, w: 2, o: 1 })); if (p) { put('ciminiera', ...p, 0, 46 + Math.round(hash(x, z) * 16)); take(...p, 0, 7, 7); } }
  for (const [x, z, a] of [[7800, -990, 0.35], [7900, -830, 0.35], [8200, -1250, 1.2], [8130, -1330, 1.2], [8100, -1130, 0.3], [6680, -690, 0.4], [8290, -500, 1.57], [7900, -1650, 0.4]]) { const p = search(x, z, 60, (X, Z) => rectFree(X, Z, a, 42, 4, { b: 0.8, r: 0.8, w: 1, o: 0.5 })); if (p) { put('tubi', ...p, a, 42); take(...p, a, 42, 4); } }

  // ---------- cantieri: gru a torre, cumuli, baracche ----------
  for (const l of lands('construction', 'b_construction')) {
    if (l.a < 230) continue;
    const q = box(l.p), big = l.a > 12000, k = big ? Math.min(3, 1 + Math.floor(l.a / 45000)) : 1;
    for (let i = 0; i < k; i++) {
      const cx = q.x + (hash(q.x, i) - 0.5) * q.w * (big ? 0.5 : 0), cz = q.z + (hash(i, q.z) - 0.5) * q.d * (big ? 0.5 : 0), a = hash(cx, cz) * 6.28;
      const p = search(cx, cz, big ? 80 : 35, (x, z) => rectFree(x, z, a, 5, 5, { b: 2, r: 3, w: 2, o: 2 }) && (!big || pip(x, z, l.p))); if (!p) continue;
      put('grutorre', ...p, a, big ? 34 + Math.round(hash(cx, 2) * 8) : 24, big ? 30 : 20); take(...p, a, 5, 5);
      for (let j = 0; j < (big ? 4 : 1); j++) { const m = search(p[0] + 14 + j * 9, p[1] + 10 - j * 6, 40, (x, z) => rectFree(x, z, 0, 7, 7, { b: 2, r: 2, w: 2, o: 1.5 }) && (!big || pip(x, z, l.p))); if (m) { put(j === 1 ? 'container' : 'cumulo', ...m, a, j === 1 ? 1 : 2.2 + hash(...m) * 1.2, 9); take(...m, j === 1 ? a : 0, j === 1 ? 12.2 : 6, j === 1 ? 5.2 : 6); } }
    }
  }

  // ---------- linee dell'alta tensione: percorso che evita le case, traliccio ogni 170 m circa ----------
  const G = 110, EDGE = [-3250, -4250, 8200, 5900];
  const bad = (x0: number, z0: number, x1: number, z1: number) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 12); let s = 0; for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; if (dist('b', x, z) < 9) s += 1; } return s; };
  const line = (from: P2, to: P2) => {
    const cell = (p: P2): P2 => [Math.round(p[0] / G), Math.round(p[1] / G)], id = (i: number, j: number) => `${i},${j}`;
    const goal = cell(to), start = cell(from), D = new Map([[id(...start), 0]]), prev = new Map<string, P2>(), open: [number, P2][] = [[0, start]], STEP: P2[] = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [3, 1], [1, 3], [3, 2], [2, 3]].flatMap(([a, b]) => [[a, b], [-a, b], [a, -b], [-a, -b]] as P2[]);
    while (open.length) {
      let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
      const [, c] = open.splice(m, 1)[0]; if (c[0] === goal[0] && c[1] === goal[1]) break;
      const d0 = D.get(id(...c))!, p = prev.get(id(...c));
      for (const [a, b] of STEP) {
        const n: P2 = [c[0] + a, c[1] + b], X = n[0] * G, Z = n[1] * G; if (X < EDGE[0] || X > EDGE[2] || Z < EDGE[1] || Z > EDGE[3]) continue;
        const L = Math.hypot(a, b) * G, turn = p ? 1 - ((c[0] - p[0]) * a + (c[1] - p[1]) * b) / (Math.hypot(c[0] - p[0], c[1] - p[1]) * Math.hypot(a, b)) : 0;
        const d = d0 + L + bad(c[0] * G, c[1] * G, X, Z) * 160 + turn * 900; if (d < (D.get(id(...n)) ?? Infinity)) { D.set(id(...n), d); prev.set(id(...n), c); open.push([d + Math.hypot(n[0] - goal[0], n[1] - goal[1]) * G, n]); }
      }
    }
    const path: P2[] = []; for (let c: P2 | undefined = goal; c; c = prev.get(id(...c))) path.unshift([c[0] * G, c[1] * G]);
    const turns = path.filter((p, i) => !i || i === path.length - 1 || Math.abs((p[0] - path[i - 1][0]) * (path[i + 1][1] - p[1]) - (p[1] - path[i - 1][1]) * (path[i + 1][0] - p[0])) > 1), want: P2[] = [];
    turns.forEach((p, i) => { if (!i) { want.push(p); return; } const q = turns[i - 1], n = Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) / 170)); for (let k = 1; k <= n; k++) want.push([q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n]); });
    const feet = want.map((p) => search(...p, 45, (x, z) => rectFree(x, z, 0, 8, 8, { b: 5, r: 2.5, w: 1.5, o: 1.5 }))).filter((p): p is P2 => !!p);
    const ang = feet.map((_, i) => { const p = feet[Math.max(0, i - 1)], q = feet[Math.min(feet.length - 1, i + 1)]; return Math.atan2(q[0] - p[0], q[1] - p[1]); });
    feet.forEach((p, i) => { put('traliccio', ...p, ang[i]); take(...p, ang[i], 6, 6); });
    for (let i = 0; i + 1 < feet.length; i++) {
      const p = feet[i], q = feet[i + 1], n = 24, at = (t: number) => key(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
      for (let s = 0; s < n;) { let e = s + 1; const k = at((s + 0.5) / n); while (e < n && at((e + 0.5) / n) === k) e++; const c = chunks.get(k); if (c) { (c.ct ??= []).push(['filo', r1(p[0]), r1(p[1]), r3(ang[i]), r1(q[0]), r1(q[1]), r3(ang[i + 1]), s, e, n]); count('filo'); } s = e; }
    }
    return feet.reduce((s, p, i) => (i ? s + bad(...feet[i - 1], ...p) : 0), 0);
  };
  const over = [line([7300, 800], [-3100, 2900]), line([5900, 700], [-2900, -3500]), line([2200, 2650], [2900, 5300])];

  // ---------- strade: precedenze, cartelli dei paesi, fermate dell'autobus ----------
  const pt = (p: P2) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`, major = new Map<string, { t: number; w: number; sw: boolean; round: boolean }>();
  for (const w of ways) { const t = RANK[w.t] ?? 0; if (t >= 3) for (const p of w.p) { const o = major.get(pt(p)); if (!o || t > o.t) major.set(pt(p), { t, w: w.w, sw: w.sw, round: !!w.round }); else if (w.round) o.round = true; } }
  const SIGN: Pads = { b: 0.4, r: -0.9, w: 0.5, o: 0.1 };
  /** cartello sul bordo destro per chi arriva nel verso (dx, dz) */
  const roadside = (t: string, x: number, z: number, dx: number, dz: number, w: RoadWay, slide: number[], ...more: (number | string)[]) => {
    for (const s of slide) { const o = w.w / 2 + (w.sw ? 1.75 : 0.75), X = x + dx * s - dz * o, Z = z + dz * s + dx * o; if (!free(X, Z, SIGN) || dist('r', X, Z) < (w.sw ? -0.2 : 0.3)) continue; const a = Math.atan2(-dx, -dz); put(t, X, Z, a, ...more); take(X, Z, a, 0.7, 0.7); return true; }
    return false;
  };
  for (const w of ways) {
    const t = RANK[w.t] ?? 0; if (!t || t > 4 || w.round || w.p.length < 2) continue;
    for (const p of [w.p, w.p.slice().reverse()]) {
      const e = p[p.length - 1], m = major.get(pt(e)); if (!m || (m.t <= t && !m.round)) continue;
      const q = p[p.length - 2], L = Math.hypot(e[0] - q[0], e[1] - q[1]); if (L < 1) continue;
      const dx = (e[0] - q[0]) / L, dz = (e[1] - q[1]) / L, back = m.w / 2 + (m.sw ? 1.6 : 0) + 1.6; if (L < back) continue;
      roadside('segnale', e[0], e[1], dx, dz, w, [-back, -back - 1.5, -back - 3].filter((s) => -s < L), m.round ? 2 : hash(e[0], e[1]) < 0.3 ? 0 : 1);
    }
  }
  const near: number[][] = [];
  for (const [name, cx, cz, r] of TOWNS) for (const w of ways) {
    if ((RANK[w.t] ?? 0) < 3 || RANK[w.t] > 5 || w.round) continue;
    for (let i = 0; i + 1 < w.p.length; i++) for (const [p, q] of [[w.p[i], w.p[i + 1]], [w.p[i + 1], w.p[i]]]) {
      const a = Math.hypot(p[0] - cx, p[1] - cz), b = Math.hypot(q[0] - cx, q[1] - cz); if (a < r || b >= r) continue;
      const t = (a - r) / (a - b), x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (near.some((n) => Math.hypot(n[0] - x, n[1] - z) < 150) || TOWNS.some((o) => o[0] !== name && Math.hypot(o[1] - x, o[2] - z) < o[3] * 0.8)) continue;
      if (roadside('paese', x, z, (q[0] - p[0]) / L, (q[1] - p[1]) / L, w, [0, 3, -3, 6, -6, 10, -10], name.toUpperCase())) near.push([x, z]);
    }
  }
  const stops: number[][] = [];
  for (const w of ways) {
    if (!['primary', 'secondary', 'tertiary'].includes(w.t) || w.round) continue;
    for (let i = 0; i + 1 < w.p.length; i++) {
      const [p, q] = [w.p[i], w.p[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L;
      for (let u = 6; u < L - 6; u += 9) for (const s of [1, -1]) {
        const o = w.w / 2 + 2.75, x = p[0] + dx * u - dz * o * s, z = p[1] + dz * u + dx * o * s;
        if (stops.some((n) => Math.hypot(n[0] - x, n[1] - z) < (n[2] * dx + n[3] * dz > 0 === s > 0 ? 420 : 38))) continue;
        if (!(dist('b', x, z) < 40)) continue;
        const a = Math.atan2(dz * s, -dx * s); // davanti alla strada
        if (!rectFree(x, z, a, 4.4, 1.5, { b: 0.7, r: 0.12, w: 0.8, o: 0.4 })) continue;
        put('fermata', x, z, a, (w.n ?? 'Fermata').toUpperCase().slice(0, 24)); take(x + Math.sin(a) * 0.5, z + Math.cos(a) * 0.5, a, 4.8, 3.2); stops.push([x, z, dx * s, dz * s]);
      }
    }
  }
  // edicole: nelle piazze e davanti alle chiese dei paesi, verso la strada
  for (const [x, z] of [[40, 25], [760, -190], [3765, -2035], [2355, -2395], [6400, -350], [-2200, 2240], [-440, -3560], [1320, -690], [7790, -3260], [-1905, 5370], [2060, 1640]]) {
    let turn = 0;
    const p = search(x, z, 130, (X, Z) => { const d = dist('r', X, Z); if (d < 1.9 || d > 4.5) return false; let m = Infinity; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, e = dist('r', X + Math.sin(a), Z + Math.cos(a)); if (e < m) { m = e; turn = a; } } return rectFree(X, Z, turn, 3.6, 2.6, { b: 1.6, r: 0.4, w: 1.5, o: 0.6 }); });
    if (p) { put('edicola', ...p, turn); take(p[0] + Math.sin(turn) * 0.5, p[1] + Math.cos(turn) * 0.5, turn, 4, 4.4); } else console.warn(`campagna: nessun posto per l'edicola vicino a ${x}, ${z}`);
  }

  // ---------- pontili ----------
  const docks: P2[] = [], piers: number[][] = [];
  for (const c of chunks.values()) for (const w of c.water) {
    const o = w.o as number[] | undefined; if (!o) continue;
    for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) {
      const ex = o[i] - o[j], ez = o[i + 1] - o[j + 1], L = Math.hypot(ex, ez); if (L < 5) continue;
      if ((Math.abs(ex) < 0.06 && Math.abs(((o[i] % size) + size) % size - size / 2) < 0.06) || (Math.abs(ez) < 0.06 && Math.abs(((o[i + 1] % size) + size) % size - size / 2) < 0.06)) continue; // bordo del blocco
      for (let u = 3; u < L - 2; u += 11) {
        const x = o[j] + (ex / L) * u, z = o[j + 1] + (ez / L) * u; if (docks.some((d) => Math.hypot(d[0] - x, d[1] - z) < 280) || hash(x, z) > 0.6) continue;
        for (const s of [1, -1]) {
          const nx = (-ez / L) * s, nz = (ex / L) * s, len = 5 + Math.round(hash(z, x) * 3), wet = (v: number, e: number) => dist('w', x + nx * v - nz * e, z + nz * v + nx * e) < -0.01 || dist('w', x + nx * v - nz * e, z + nz * v + nx * e) < 0;
          if (![1, 3, len, len + 4].every((v) => [-2.5, 0, 2.5].every((e) => wet(v, e))) || ![-1.2, -2.5].every((v) => [-1.5, 0, 1.5].every((e) => free(x + nx * v - nz * e, z + nz * v + nx * e, { b: 0.8, r: -1.5, w: 0.1, o: 0.2 })))) continue;
          if (!rectFree(x + nx * (len / 2 + 1), z + nz * (len / 2 + 1), Math.atan2(nx, nz), 5, len, { b: 1, r: 4, w: -9, o: 1 })) continue;
          const a = Math.atan2(nx, nz); docks.push([x, z]); put('pontile', x, z, a, len); take(x + nx * (len / 2), z + nz * (len / 2), a, 4.6, len + 3); piers.push([x - nx * 1.4, z - nz * 1.4, x + nx * len, z + nz * len]); break;
        }
      }
    }
  }
  for (const [a, b, c, d] of piers) { const n = Math.ceil(Math.hypot(c - a, d - b) / 8), hit = new Set<Chunk>(); for (let i = 0; i <= n * 2; i++) { const q = chunks.get(key(a + ((c - a) * i) / (n * 2), b + ((d - b) * i) / (n * 2))); if (q && !hit.has(q)) { hit.add(q); q.roads.push({ w: 1.7, t: 'pier', p: [a, b, c, d].map(r1), g: [0, 0] }); } } }

  // ---------- aie: trattori, rimorchi, balle, silos ----------
  const YARD: Pads = { b: 1.3, r: 0.6, w: 1.5, o: 0.8 };
  const drop = (t: string, p: number[] | null, cx: number, cz: number, spread: number, w: number, d: number, seed: number, ...more: number[]) => {
    for (let i = 0; i < 40; i++) { const x = cx + (hash(cx + i, seed) - 0.5) * spread * 2, z = cz + (hash(seed, cz + i) - 0.5) * spread * 2, a = Math.round(hash(x, z) * 8) * 0.785 + 0.2; if ((p && !pip(x, z, p)) || !rectFree(x, z, a, w, d, YARD)) continue; put(t, x, z, a, ...more); take(x, z, a, w, d); return; }
  };
  // i trattori si possono rubare (props.ts, traffic.ts): solo in mezzo ai campi, mai fra le case
  const isField = inAny(lands('farmland', 'farmyard', 'vineyard', 'orchard', 'plant_nursery')), homes = all.filter((b) => b.k === 'res' && !b.cy).map((b) => [b.p[0], b.p[1]]);
  const rural = (x: number, z: number) => !isInd(x, z) && [[0, 0], [45, 0], [-45, 0], [0, 45], [0, -45]].filter(([a, b]) => isField(x + a, z + b)).length >= 3 && homes.filter((h) => Math.hypot(h[0] - x, h[1] - z) < 70).length <= 4;
  const tractor = (p: number[] | null, x: number, z: number, spread: number, seed: number, color: number) => { if (rural(x, z)) drop('trattore', p, x, z, spread, 2.6, 4.8, seed, color); };
  for (const l of yards) {
    const q = box(l.p), s = Math.min(45, Math.max(q.w, q.d) / 2), h = hash(q.x, q.z), big = l.a > 4500;
    tractor(l.p, q.x, q.z, s, 1, Math.floor(h * 3)); if (h < 0.6) drop('carro', l.p, q.x, q.z, s, 2.4, 6, 2);
    drop('balle', l.p, q.x, q.z, s, 7.6, 4, 3, h < 0.5 ? 0 : 1); if (big) { drop('silos', l.p, q.x, q.z, s, 9, 4.6, 4, Math.floor(h * 10) % 3); drop('balle', l.p, q.x, q.z, s, 7.6, 4, 5, h < 0.5 ? 1 : 0); }
  }
  for (const b of barns) { if (inYard(b.x, b.z)) continue; const h = hash(b.x, b.z), P = local(b.x, b.z, b.a), [x, z] = P(b.w * 0.2, b.d / 2 + 5); if (b.full === 3) drop('silos', null, ...P(b.w / 2 + 6, 0), 9, 9, 4.6, 6, 1); if (h < 0.35) tractor(null, x, z, 7, 7, Math.floor(h * 9) % 3); else if (h < 0.6) drop('balle', null, x, z, 8, 7.6, 4, 8, h < 0.48 ? 0 : 1); }
  // balle tonde lasciate nei campi mietuti
  for (const l of lands('farmland')) { const q = box(l.p); if (l.a < 9000 || hash(q.x, q.z) > 0.11) continue; const P = local(q.x, q.z, q.a); let n = 0; for (let u = -q.w / 2 + 14; u < q.w / 2 && n < 16; u += 27) for (let v = -q.d / 2 + 12; v < q.d / 2 && n < 16; v += 24) { const [x, z] = P(u + hash(u, v) * 9, v + hash(v, u) * 8); if (pip(x, z, l.p) && rectFree(x, z, 0, 2, 2, { b: 5, r: 2.5, w: 2, o: 2 })) { put('balla', x, z, hash(x, z) * 3.1); take(x, z, 0, 1.8, 1.8); n++; } } }

  // ---------- filari: pezzi da 8 m (per la scala), raggruppati in tratti dentro lo stesso blocco ----------
  let rows = 0;
  for (const [k, kind, step, scale] of [['vineyard', 0, 2.8, 1], ['orchard', 1, 4.2, 1.5], ['plant_nursery', 2, 2.4, 0.62]] as const) for (const l of lands(k)) {
    let q = box(l.p), best = 0; // lungo il lato più lungo della pianta
    for (let i = 0, j = l.p.length - 2; i < l.p.length; j = i, i += 2) { const L = Math.hypot(l.p[i] - l.p[j], l.p[i + 1] - l.p[j + 1]); if (L > best) { best = L; q = { ...q, a: Math.atan2(-(l.p[i + 1] - l.p[j + 1]), l.p[i] - l.p[j]) }; } }
    const R0 = Math.hypot(q.w, q.d) / 2, P = local(q.x, q.z, q.a), LEN = 8 * scale, PAD: Pads = { b: 2, r: 1.6, w: 1.4, o: 0.8 };
    const ok = (u: number, v: number) => { const [x, z] = P(u, v); return pip(x, z, l.p) && pip(...P(u, v + 2), l.p) && pip(...P(u, v - 2), l.p) && free(x, z, PAD); };
    for (let v = -R0; v < R0; v += step) for (let u = -R0; u < R0;) {
      // capezzagna: un passaggio ogni 70 m
      if (![0, 0.25, 0.5, 0.75, 1].every((t) => ok(u + t * LEN, v)) || (((u % 70) + 70) % 70) < 4) { u += 1.5; continue; }
      const k0 = key(...P(u + LEN / 2, v)); let n = 1;
      while ((((u + n * LEN) % 70) + 70) % 70 >= 4 && [0.25, 0.5, 0.75, 1].every((t) => ok(u + (n + t) * LEN, v)) && key(...P(u + (n + 0.5) * LEN, v)) === k0) n++;
      const [x, z] = P(u + LEN / 2, v); (chunks.get(k0)!.vy ??= []).push(r1(x), r1(z), r3(q.a), n, kind); rows += n; u += n * LEN;
    }
  }
  console.log(`campagna: ${Object.entries(tally).map(([k, n]) => `${n} ${k}`).join(', ')}, ${rows} pezzi di filare; tralicci sopra le case: ${over.join(' ')}`);
}
