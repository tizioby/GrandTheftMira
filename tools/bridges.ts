// Parapetti dei ponti, calcolati dalle strade intere di OSM (nei blocchi sono tagliate a pezzi).
// Ogni parapetto è una linea sul bordo del ponte, aperta dove passa un'altra strada; l'esterno è sempre alla sinistra del verso.
type Pt = [number, number];
export interface Fence { /** linea: x, z, ... */ p: number[]; /** stile, vedi src/world/bridges.ts */ s: string }
export interface Cabin { x: number; z: number; a: number }
export interface Way { id: string; pts: Pt[]; /** mezza larghezza, marciapiedi compresi */ half: number; t: string; bridge: boolean }

/** ponti modellati uno per uno: sul Naviglio e sui due Tagli (numero OSM → stile) */
const SPECIAL: Record<string, string> = {
  154552992: 'G', 40461570: 'G', 46648684: 'G', 193898879: 'G', 193919365: 'G', 70465003: 'G', // girevoli
  154552987: 'i', 1215299176: 'i', 1425621999: 'i', 1225540510: 'i', 1225540512: 'i', 843699400: 'i', 241693333: 'i', // passerelle in ferro
  40461692: 'm', 245457688: 'm', 43723466: 'm', 46648276: 'm', // mattoni
  288036544: 'p', 154553943: 'p', // balaustre in pietra
  229377802: 'l', 384178849: 'l', 847100983: 'l', // legno
  43730088: 'A', 46648777: 'A', // archi in acciaio
  175743036: 'T', 231558378: 'T', // travate della ferrovia
};
const STYLE: Record<string, string> = { motorway: 'a', motorway_link: 'a', trunk: 'a', track: 't', service: 't', footway: 'f', cycleway: 'f', path: 'f', steps: 'f', pedestrian: 'f', rail: 'b' };

/** strade col traffico: i parapetti partono più indietro, le auto che svoltano tagliano l'angolo */
const TRAFFIC = /^(primary|secondary|tertiary|unclassified|residential|motorway)/;
const STEP = 0.5, CELL = 25;
interface Seg { w: Way; a: Pt; b: Pt }

export function buildBridges(ways: Way[], blocked: (x: number, z: number, pad: number) => boolean, inBuilding: (x: number, z: number) => boolean) {
  const grid = new Map<string, Seg[]>();
  for (const w of ways) for (let i = 0; i + 1 < w.pts.length; i++) {
    const a = w.pts[i], b = w.pts[i + 1], r = w.half + 2.5;
    for (let x = Math.floor((Math.min(a[0], b[0]) - r) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + r) / CELL); x++)
      for (let z = Math.floor((Math.min(a[1], b[1]) - r) / CELL); z <= Math.floor((Math.max(a[1], b[1]) + r) / CELL); z++) {
        const k = `${x}_${z}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push({ w, a, b });
      }
  }
  /** il punto cade su un'altra strada? (chi va nello stesso verso: solo se ci sta sopra; chi incrocia: col margine per passare) */
  const onOther = (x: number, z: number, dx: number, dz: number, self: Way) => (grid.get(`${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`) ?? []).some(({ w, a, b }) => {
    if (w === self) return false;
    const ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez); if (L < 0.01) return false;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (L * L)));
    const along = Math.abs((ex * dx + ez * dz) / L) > 0.9;
    return Math.hypot(x - a[0] - t * ex, z - a[1] - t * ez) < w.half + (along ? -0.05 : TRAFFIC.test(w.t) ? 2.2 : 0.6);
  });
  const fences: Fence[] = [], cabins: Cabin[] = [], taken: { x: number; z: number; w: Way }[] = [];
  const order = ways.filter((w) => w.bridge).sort((p, q) => +(q.id in SPECIAL) - +(p.id in SPECIAL) || q.half - p.half);
  for (const w of order) {
    const s = SPECIAL[w.id] ?? STYLE[w.t] ?? 'r';
    // punti fitti lungo la mezzeria, con la direzione
    const line: { x: number; z: number; dx: number; dz: number }[] = [];
    for (let i = 0; i + 1 < w.pts.length; i++) {
      const a = w.pts[i], b = w.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / STEP));
      if (L < 0.05) continue;
      for (let k = line.length ? 1 : 0; k <= n; k++) line.push({ x: a[0] + ((b[0] - a[0]) * k) / n, z: a[1] + ((b[1] - a[1]) * k) / n, dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L });
    }
    const off = w.half + 0.15, mine: { x: number; z: number; w: Way }[] = [];
    for (const side of [1, -1]) {
      let run: Pt[] = [];
      const flush = () => {
        const L = run.reduce((l, p, i) => l + (i ? Math.hypot(p[0] - run[i - 1][0], p[1] - run[i - 1][1]) : 0), 0);
        if (L >= (s === 'T' ? 6 : 1.8)) {
          for (const p of run) mine.push({ x: p[0], z: p[1], w });
          const pts = side > 0 ? run : run.slice().reverse();
          // i parapetti semplici lunghi si spezzano: ogni blocco disegna i suoi
          const max = s in LONG ? Infinity : Math.round(40 / STEP);
          for (let i = 0; i < pts.length - 1; i += max) { const q = pts.slice(i, i + max + 1); if (q.length > 1) fences.push({ p: thin(q, 0.06).flatMap(([x, z]) => [r2(x), r2(z)]), s }); }
        }
        run = [];
      };
      for (const c of line) {
        const x = c.x - c.dz * off * side, z = c.z + c.dx * off * side;
        if (onOther(x, z, c.dx, c.dz, w) || inBuilding(x, z) || taken.some((q) => Math.abs(q.x - x) < 0.6 && Math.hypot(q.x - x, q.z - z) < 0.6)) flush(); else run.push([x, z]);
      }
      flush();
    }
    taken.push(...mine);
    // casello del guardiano accanto ai ponti girevoli, nel primo posto libero vicino a un capo
    if (s === 'G' && line.length) {
      let best: Cabin | null = null;
      for (const e of [0, 1]) for (const out of [1, 2.5, 4, 6]) for (const lat of [2, 3, 4.5]) for (const side of [1, -1]) {
        if (best) continue;
        const c = line[e ? line.length - 1 : 0], k = e ? 1 : -1;
        const x = c.x + c.dx * out * k - c.dz * (w.half + lat) * side, z = c.z + c.dz * out * k + c.dx * (w.half + lat) * side;
        // facciata verso la strada
        if (!blocked(x, z, 1.7) && !onOther(x, z, 0, 0, { ...w }) && !near(x, z, 1.9, w)) best = { x: r2(x), z: r2(z), a: Math.round(Math.atan2(c.dz * side, -c.dx * side) * 100) / 100 };
      }
      if (best) cabins.push(best); else console.log(`ponte ${w.id}: nessun posto per il casello`);
    }
  }
  function near(x: number, z: number, pad: number, _self: Way) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const { w, a, b } of grid.get(`${Math.floor(x / CELL) + i}_${Math.floor(z / CELL) + j}`) ?? []) {
      const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(x - a[0] - t * ex, z - a[1] - t * ez) < w.half + pad) return true;
    }
    return false;
  }
  return { fences, cabins };
}
/** stili disegnati tutti interi (arcate, travate, pilastri ai capi) */
const LONG: Record<string, 1> = { G: 1, i: 1, m: 1, p: 1, l: 1, A: 1, T: 1 };
const r2 = (v: number) => Math.round(v * 100) / 100;
/** toglie i punti quasi allineati (Douglas-Peucker) */
function thin(p: Pt[], eps: number): Pt[] {
  const a = p[0], b = p[p.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let k = 0, far = eps;
  for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (p[i][1] - a[1]) - (b[1] - a[1]) * (p[i][0] - a[0])) / L; if (d > far) { far = d; k = i; } }
  return k ? [...thin(p.slice(0, k + 1), eps).slice(0, -1), ...thin(p.slice(k), eps)] : [a, b];
}
