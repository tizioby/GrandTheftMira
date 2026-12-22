// Percorso sulle strade fino a un segnalino della mappa. Le regioni (1 km²) lungo il tragitto si scaricano al bisogno,
// se ne fa un grafo (strade e sentieri, non scale) e si cerca il cammino più corto con A*.
import type { LineData } from './terrain';
import { LANES, TRAFFIC_ROADS } from './props';

const BASE = import.meta.env.BASE_URL;
const REGION = 1000;
const SKIP = new Set(['steps', 'rail', 'construction', 'pier']);

interface Node { x: number; z: number; links: Node[]; len: number[]; w: number[] }
type Region = Record<string, { roads?: LineData[] }>;

const regions = new Map<string, Promise<Region | null>>();
type Graph = { nodes: Map<string, Node>; covered: Set<string> };
/** tutte le strade (a piedi), e solo quelle dove passano le auto */
const graphs: { all: Graph | null; cars: Graph | null } = { all: null, cars: null };

const key = (x: number, z: number) => `${Math.round(x * 2)},${Math.round(z * 2)}`;

function region(i: number, j: number) {
  const k = `${i}_${j}`;
  if (!regions.has(k)) regions.set(k, fetch(`${BASE}map/r_${k}.json`).then((r) => (r.ok ? (r.json() as Promise<Region>) : null)).catch(() => null));
  return regions.get(k)!;
}

/** regioni (indici) nel rettangolo attorno ai due punti, con un margine per girare attorno agli ostacoli */
function corridor(a: { x: number; z: number }, b: { x: number; z: number }, margin: number) {
  const i0 = Math.floor((Math.min(a.x, b.x) - margin) / REGION), i1 = Math.floor((Math.max(a.x, b.x) + margin) / REGION);
  const j0 = Math.floor((Math.min(a.z, b.z) - margin) / REGION), j1 = Math.floor((Math.max(a.z, b.z) + margin) / REGION);
  const out: [number, number][] = [];
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) out.push([i, j]);
  return out;
}

async function ensureGraph(a: { x: number; z: number }, b: { x: number; z: number }, kind: keyof typeof graphs) {
  const graph = graphs[kind], cars = kind === 'cars', need = corridor(a, b, 600).slice(0, 80);
  if (graph && need.every(([i, j]) => graph.covered.has(`${i}_${j}`))) return graph;
  const nodes = new Map<string, Node>(), covered = new Set<string>();
  const node = (x: number, z: number) => { const k = key(x, z); let n = nodes.get(k); if (!n) nodes.set(k, (n = { x, z, links: [], len: [], w: [] })); return n; };
  const loaded = await Promise.all(need.map(async ([i, j]) => ({ k: `${i}_${j}`, r: await region(i, j) })));
  for (const { k, r } of loaded) {
    covered.add(k);
    if (!r) continue;
    for (const c of Object.values(r)) for (const road of c.roads ?? []) {
      if (cars ? !TRAFFIC_ROADS.has(road.t ?? '') && !LANES.has(road.t ?? '') : SKIP.has(road.t ?? '')) continue;
      const p = road.p, n = p.length / 2, s = road.g[0] ? 1 : 0, e = n - 1 - (road.g[1] ? 1 : 0);
      for (let q = s; q < e; q++) {
        const u = node(p[2 * q], p[2 * q + 1]), v = node(p[2 * q + 2], p[2 * q + 3]);
        if (u === v || u.links.includes(v)) continue;
        // in auto le strade strette si evitano, se c'è di meglio
        const d = Math.hypot(u.x - v.x, u.z - v.z) * (cars && road.w < 5.5 ? 3 : 1);
        u.links.push(v); u.len.push(d); u.w.push(road.w); v.links.push(u); v.len.push(d); v.w.push(road.w);
      }
    }
  }
  // in auto solo la rete collegata: un vialetto isolato vicino all'arrivo non deve far fallire il percorso
  if (cars) {
    let main = new Set<Node>();
    const seen = new Set<Node>();
    for (const s of nodes.values()) {
      if (seen.has(s)) continue;
      const part = new Set([s]);
      for (const n of part) for (const m of n.links) part.add(m); // il Set si allunga mentre lo si scorre
      for (const n of part) seen.add(n);
      if (part.size > main.size) main = part;
    }
    for (const [k, n] of nodes) if (!main.has(n)) nodes.delete(k);
  }
  return (graphs[kind] = { nodes, covered });
}

function nearest(nodes: Map<string, Node>, x: number, z: number, max: number) {
  let best: Node | null = null, bd = max;
  for (const n of nodes.values()) {
    if (!n.links.length) continue;
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

async function path(from: { x: number; z: number }, to: { x: number; z: number }, kind: keyof typeof graphs): Promise<Node[] | null> {
  const g = await ensureGraph(from, to, kind);
  const a = nearest(g.nodes, from.x, from.z, 250), b = nearest(g.nodes, to.x, to.z, 250);
  if (!a || !b) return null;
  // A* con la distanza in linea d'aria come stima
  const h = (n: Node) => Math.hypot(n.x - b.x, n.z - b.z);
  const gs = new Map<Node, number>([[a, 0]]), prev = new Map<Node, Node>(), done = new Set<Node>();
  const open: [number, Node][] = [[h(a), a]];
  let found = false, steps = 0;
  while (open.length && steps++ < 400000) {
    // estrazione del minimo (liste corte: abbastanza veloce senza heap)
    let mi = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[mi][0]) mi = i;
    const [, cur] = open[mi]; open[mi] = open[open.length - 1]; open.pop();
    if (done.has(cur)) continue;
    if (cur === b) { found = true; break; }
    done.add(cur);
    const gc = gs.get(cur)!;
    for (let i = 0; i < cur.links.length; i++) {
      const nx = cur.links[i], ng = gc + cur.len[i];
      if (done.has(nx) || ng >= (gs.get(nx) ?? Infinity)) continue;
      gs.set(nx, ng); prev.set(nx, cur); open.push([ng + h(nx), nx]);
    }
  }
  if (!found) return null;
  const out: Node[] = [];
  for (let n: Node | undefined = b; n; n = prev.get(n)) out.push(n);
  return out.reverse();
}
/** percorso come coppie x, z (parte e arriva nei punti dati); null se non c'è una strada vicina o non si arriva */
export async function findRoute(from: { x: number; z: number }, to: { x: number; z: number }): Promise<number[] | null> {
  const r = await path(from, to, 'all');
  return r && [from.x, from.z, ...r.flatMap((n) => [n.x, n.z]), to.x, to.z];
}
/** percorso in auto: punti [x, z, larghezza della strada] fino alla strada più vicina all'arrivo, e metri */
export async function findDrive(from: { x: number; z: number }, to: { x: number; z: number }): Promise<{ p: number[][]; m: number } | null> {
  const r = await path(from, to, 'cars');
  if (!r || r.length < 2) return null;
  const p = r.map((n, i) => { const o = r[i + 1] ?? r[i - 1]; return [n.x, n.z, n.w[n.links.indexOf(o)] ?? 6]; });
  let m = 0;
  for (let i = 1; i < p.length; i++) m += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return { p, m };
}

/** lunghezza del percorso in metri */
export function routeLength(r: number[]) {
  let d = 0;
  for (let i = 2; i < r.length; i += 2) d += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]);
  return d;
}
