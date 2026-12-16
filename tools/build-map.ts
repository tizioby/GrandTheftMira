// Converte data/mira.osm.gz in blocchi (chunk) JSON da 100 m in public/map/.
// Uso: node tools/build-map.ts [--size 300]   (lato in metri del quadrato attorno all'origine; 0 = tutta la mappa)
// Coordinate di uscita: metri, x = est, z = sud (convenzione three.js, nord = -z).
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const CHUNK = 100;
const ORIGIN_NAME = 'Piazza Nove Martiri'; // centro di Mira, sul Naviglio
const args = process.argv.slice(2);
const sizeArg = args.indexOf('--size');
const SIZE = sizeArg >= 0 ? Number(args[sizeArg + 1]) : 300;

type Tags = Record<string, string>;
type Pt = [number, number];
type Ring = Pt[];

// ---------- lettura OSM ----------
const xml = gunzipSync(readFileSync('data/mira.osm.gz')).toString('utf8');
const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const nodes = new Map<string, [number, number]>(); // id -> [lat, lon]
const ways = new Map<string, { nds: string[]; tags: Tags }>();
const rels: { members: { type: string; ref: string; role: string }[]; tags: Tags }[] = [];

{
  let cur: { kind: 'way' | 'rel' | 'node'; nds: string[]; tags: Tags; members: any[]; id: string } | null = null;
  const lineRe = /<(node|way|relation|nd|tag|member)\b([^>]*?)(\/?)>|<\/(node|way|relation)>/g;
  const attr = (s: string, k: string) => { const m = s.match(new RegExp(`\\b${k}="([^"]*)"`)); return m ? unesc(m[1]) : ''; };
  let m: RegExpExecArray | null;
  while ((m = lineRe.exec(xml))) {
    if (m[4]) {
      if (cur?.kind === 'way') ways.set(cur.id, { nds: cur.nds, tags: cur.tags });
      else if (cur?.kind === 'rel') rels.push({ members: cur.members, tags: cur.tags });
      cur = null;
      continue;
    }
    const [, tag, a, selfClose] = m;
    if (tag === 'node') {
      nodes.set(attr(a, 'id'), [Number(attr(a, 'lat')), Number(attr(a, 'lon'))]);
      if (!selfClose) cur = { kind: 'node', nds: [], tags: {}, members: [], id: '' };
    } else if (tag === 'way') cur = { kind: 'way', nds: [], tags: {}, members: [], id: attr(a, 'id') };
    else if (tag === 'relation') cur = { kind: 'rel', nds: [], tags: {}, members: [], id: attr(a, 'id') };
    else if (tag === 'nd') cur?.nds.push(attr(a, 'ref'));
    else if (tag === 'tag' && cur) cur.tags[attr(a, 'k')] = attr(a, 'v');
    else if (tag === 'member' && cur) cur.members.push({ type: attr(a, 'type'), ref: attr(a, 'ref'), role: attr(a, 'role') });
  }
}
console.log(`OSM: ${nodes.size} nodi, ${ways.size} way, ${rels.length} relazioni`);

// ---------- proiezione ----------
const originWay = [...ways.values()].find((w) => w.tags.name === ORIGIN_NAME);
if (!originWay) throw new Error(`origine "${ORIGIN_NAME}" non trovata`);
let lat0 = 0, lon0 = 0, n0 = 0;
for (const id of originWay.nds) { const p = nodes.get(id); if (p) { lat0 += p[0]; lon0 += p[1]; n0++; } }
lat0 /= n0; lon0 /= n0;
const KX = 111320 * Math.cos((lat0 * Math.PI) / 180), KZ = 110540;
const proj = (id: string): Pt | null => { const p = nodes.get(id); return p ? [(p[1] - lon0) * KX, -(p[0] - lat0) * KZ] : null; };
const wayPts = (nds: string[]): Pt[] => nds.map(proj).filter((p): p is Pt => !!p);
console.log(`origine ${ORIGIN_NAME}: lat ${lat0.toFixed(6)} lon ${lon0.toFixed(6)}`);

// ---------- regione e chunk ----------
const half = SIZE > 0 ? SIZE / 2 : Infinity;
const ckey = (x: number, z: number) => `${Math.floor((x + CHUNK / 2) / CHUNK)}_${Math.floor((z + CHUNK / 2) / CHUNK)}`;
const inRegion = (x: number, z: number) => Math.abs(x) < half && Math.abs(z) < half;
type Chunk = { buildings: any[]; roads: any[]; water: any[]; green: any[]; rails: any[] };
const chunks = new Map<string, Chunk>();
const getChunk = (k: string) => { let c = chunks.get(k); if (!c) chunks.set(k, (c = { buildings: [], roads: [], water: [], green: [], rails: [] })); return c; };
const r2 = (v: number) => Math.round(v * 100) / 100;
const flat = (pts: Pt[]) => pts.flatMap(([x, z]) => [r2(x), r2(z)]);

// ---------- geometria 2D ----------
const area = (r: Ring) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2; };
const centroid = (r: Ring): Pt => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const openRing = (r: Ring) => (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r);
// Sutherland–Hodgman contro un rettangolo
function clipRect(ring: Ring, x0: number, z0: number, x1: number, z1: number): Ring {
  const edges: [(p: Pt) => boolean, (a: Pt, b: Pt) => Pt][] = [
    [(p) => p[0] >= x0, (a, b) => { const t = (x0 - a[0]) / (b[0] - a[0]); return [x0, a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[0] <= x1, (a, b) => { const t = (x1 - a[0]) / (b[0] - a[0]); return [x1, a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[1] >= z0, (a, b) => { const t = (z0 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), z0]; }],
    [(p) => p[1] <= z1, (a, b) => { const t = (z1 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), z1]; }],
  ];
  let out = ring;
  for (const [inside, cut] of edges) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[(i + inp.length - 1) % inp.length], b = inp[i];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); }
      else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) break;
  }
  return out;
}
const bbox = (r: Ring) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
// distribuisce un poligono (con buchi) sui chunk che tocca, ritagliandolo
function addPolygon(outer: Ring, holes: Ring[], push: (c: Chunk, poly: any) => void, extra: object = {}) {
  outer = openRing(outer);
  if (outer.length < 3) return;
  const [ax, az, bx, bz] = bbox(outer);
  const lim = SIZE > 0 ? half : Infinity;
  const i0 = Math.floor((Math.max(ax, -lim) + CHUNK / 2) / CHUNK), i1 = Math.floor((Math.min(bx, lim - 0.01) + CHUNK / 2) / CHUNK);
  const j0 = Math.floor((Math.max(az, -lim) + CHUNK / 2) / CHUNK), j1 = Math.floor((Math.min(bz, lim - 0.01) + CHUNK / 2) / CHUNK);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const x0 = i * CHUNK - CHUNK / 2, z0 = j * CHUNK - CHUNK / 2;
    const o = clipRect(outer, x0, z0, x0 + CHUNK, z0 + CHUNK);
    if (o.length < 3 || Math.abs(area(o)) < 1) continue;
    const hs = holes.map((h) => clipRect(openRing(h), x0, z0, x0 + CHUNK, z0 + CHUNK)).filter((h) => h.length >= 3 && Math.abs(area(h)) > 1);
    push(getChunk(`${i}_${j}`), { o: flat(o), h: hs.map(flat), ...extra });
  }
}
// unisce i pezzi di una multipolygon in anelli chiusi
function joinRings(parts: Pt[][]): Ring[] {
  const rings: Ring[] = [];
  const left = parts.filter((p) => p.length > 1).map((p) => p.slice());
  const same = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
  while (left.length) {
    let cur = left.shift()!;
    let grew = true;
    while (!same(cur[0], cur[cur.length - 1]) && grew) {
      grew = false;
      for (let i = 0; i < left.length; i++) {
        const p = left[i], end = cur[cur.length - 1];
        if (same(end, p[0])) cur = cur.concat(p.slice(1));
        else if (same(end, p[p.length - 1])) cur = cur.concat(p.slice(0, -1).reverse());
        else continue;
        left.splice(i, 1); grew = true; break;
      }
    }
    if (cur.length >= 4) rings.push(cur);
  }
  return rings;
}

// ---------- edifici ----------
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
const SMALL = new Set(['hut', 'shed', 'garage', 'garages', 'roof', 'farm_auxiliary', 'service', 'transformer_tower', 'kiosk', 'carport', 'greenhouse']);
function buildingInfo(tags: Tags, a: number, id: string) {
  const b = tags.building;
  const rnd = hash(id);
  let levels = Number(tags['building:levels']) || 0;
  let height = parseFloat(tags.height) || 0;
  let kind = 'res';
  if (SMALL.has(b)) kind = 'small';
  else if (b === 'industrial' || b === 'warehouse' || b === 'storage_tank' || b === 'commercial' && a > 800) kind = 'ind';
  else if (b === 'church' || b === 'chapel' || tags.amenity === 'place_of_worship') kind = 'church';
  else if (b === 'school' || tags.amenity === 'school') kind = 'school';
  else if (b === 'ruins' || b === 'collapsed') kind = 'small';
  if (/^villa\b/i.test(tags.name ?? '') || tags.historic) kind = 'villa';
  if (!levels) {
    if (height) levels = Math.max(1, Math.round(height / 3.1));
    else if (kind === 'small') levels = 1;
    else if (kind === 'ind') levels = 1;
    else if (kind === 'church') levels = 3;
    else if (kind === 'villa') levels = 3;
    else if (a < 60) levels = 1;
    else if (a < 250) levels = rnd < 0.7 ? 2 : 3;
    else levels = rnd < 0.5 ? 3 : 4;
  }
  if (!height) height = kind === 'ind' ? 7 + rnd * 3 : kind === 'small' ? 2.8 + rnd * 0.8 : kind === 'church' ? 13 : levels * 3.1 + 0.4;
  const roof = tags['roof:shape'] || (kind === 'ind' || kind === 'school' || a > 900 ? 'flat' : 'hip');
  return { kind, levels, height: r2(height), roof, color: Math.floor(rnd * 1000) };
}
let nb = 0;
const addBuilding = (ring: Ring, tags: Tags, id: string) => {
  ring = openRing(ring);
  if (ring.length < 3) return;
  let a = area(ring);
  if (Math.abs(a) < 8) return;
  if (a < 0) { ring = ring.slice().reverse(); a = -a; } // tutti in senso orario visto dall'alto (area>0 con questa formula)
  const c = centroid(ring);
  if (!inRegion(c[0], c[1])) return;
  const info = buildingInfo(tags, a, id);
  getChunk(ckey(c[0], c[1])).buildings.push({ p: flat(ring), h: info.height, l: info.levels, k: info.kind, r: info.roof, c: info.color, ...(tags.name ? { n: tags.name } : {}) });
  nb++;
};

// ---------- strade ----------
const ROAD_W: Record<string, number> = {
  motorway: 11, trunk: 10, primary: 8.5, secondary: 7.5, tertiary: 7, unclassified: 6, residential: 6, living_street: 5,
  motorway_link: 6, primary_link: 6, secondary_link: 6, tertiary_link: 5.5, service: 4, pedestrian: 6, track: 3.5,
  footway: 2, cycleway: 2.2, path: 1.6, steps: 2,
};
const SIDEWALK = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street']);
let nr = 0;
function addLine(pts: Pt[], push: (c: Chunk, seg: any) => void, extra: object) {
  // spezza la linea per chunk in base al punto medio di ogni segmento; aggiunge un punto "fantasma" ai capi per i raccordi
  let run: number[] = [], runKey = '';
  const flush = () => {
    if (!run.length) return;
    const s = run[0], e = run[run.length - 1] + 1;
    const p = pts.slice(Math.max(0, s - 1), Math.min(pts.length, e + 2));
    push(getChunk(runKey), { p: flat(p), g: [s > 0 ? 1 : 0, e + 1 < pts.length ? 1 : 0], ...extra });
    run = [];
  };
  for (let i = 0; i + 1 < pts.length; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, mz = (pts[i][1] + pts[i + 1][1]) / 2;
    const k = inRegion(mx, mz) ? ckey(mx, mz) : '';
    if (k !== runKey || (run.length && run[run.length - 1] !== i - 1)) flush();
    runKey = k;
    if (k) run.push(i);
  }
  flush();
}

// ---------- scorrimento way ----------
const WATER_W: Record<string, number> = { river: 25, canal: 10, stream: 3, ditch: 1.5, drain: 1.5 };
const GREEN = new Set(['grass', 'meadow', 'park', 'garden', 'village_green', 'farmland', 'orchard', 'vineyard', 'forest', 'wood', 'scrub', 'grassland', 'recreation_ground', 'pitch', 'cemetery']);
const relWays = new Set<string>();
for (const r of rels) for (const m of r.members) if (m.type === 'way') relWays.add(m.ref);

for (const [id, w] of ways) {
  const t = w.tags;
  const closed = w.nds.length > 3 && w.nds[0] === w.nds[w.nds.length - 1];
  if (t.building && closed) { addBuilding(wayPts(w.nds), t, id); continue; }
  if (t.highway && ROAD_W[t.highway] && t.area !== 'yes') {
    const pts = wayPts(w.nds);
    const width = Number(t.width) || ROAD_W[t.highway] * (t.lanes ? Math.max(0.8, Number(t.lanes) / 2) : 1);
    addLine(pts, (c, s) => { c.roads.push(s); nr++; }, { w: r2(width), t: t.highway, ...(SIDEWALK.has(t.highway) ? { sw: 1 } : {}), ...(t.bridge ? { b: 1 } : {}) });

    continue;
  }
  if (t.railway === 'rail' && !t.service) { addLine(wayPts(w.nds), (c, s) => c.rails.push(s), { w: 4 }); continue; }
  if (closed && (t.natural === 'water' || t.waterway === 'riverbank' || t.landuse === 'basin' || t.landuse === 'reservoir')) {
    addPolygon(wayPts(w.nds), [], (c, p) => c.water.push(p)); continue;
  }
  if (!closed && t.waterway && WATER_W[t.waterway] && !t.tunnel) {
    addLine(wayPts(w.nds), (c, s) => c.water.push({ ...s, line: 1 }), { w: Number(t.width) || WATER_W[t.waterway] }); continue;
  }
  const g = t.landuse || t.leisure || t.natural;
  if (closed && g && GREEN.has(g)) addPolygon(wayPts(w.nds), [], (c, p) => c.green.push(p), { t: g });
}
for (const r of rels) {
  const t = r.tags;
  if (t.type !== 'multipolygon') continue;
  const isWater = t.natural === 'water' || t.waterway === 'riverbank';
  const isBuilding = !!t.building;
  const g = t.landuse || t.leisure || t.natural;
  if (!isWater && !isBuilding && !(g && GREEN.has(g))) continue;
  const part = (role: string) => r.members.filter((m) => m.type === 'way' && (m.role || 'outer') === role).map((m) => ways.get(m.ref)).filter(Boolean).map((w) => wayPts(w!.nds));
  const outers = joinRings(part('outer')), inners = joinRings(part('inner'));
  for (const o of outers) {
    if (isBuilding) addBuilding(o, t, `r${o.length}${o[0][0]}`);
    else if (isWater) addPolygon(o, inners, (c, p) => c.water.push(p));
    else addPolygon(o, inners, (c, p) => c.green.push(p), { t: g });
  }
}

// ---------- negozi (data/mira-poi.json, da Overpass) ----------
// Ogni attività viene agganciata all'edificio più vicino: l'ingresso è il punto del muro più vicino al negozio.
const SHOP_KIND: Record<string, string> = {
  bar: 'bar', cafe: 'bar', pub: 'bar', ice_cream: 'bar', pastry: 'bar', bakery: 'bar',
  restaurant: 'ristorante', fast_food: 'ristorante', pizzeria: 'ristorante',
  supermarket: 'alimentari', convenience: 'alimentari', greengrocer: 'alimentari', butcher: 'alimentari', deli: 'alimentari',
  pharmacy: 'farmacia', chemist: 'farmacia', tobacco: 'tabacchi', newsagent: 'tabacchi',
};
let ns = 0;
try {
  const poi = JSON.parse(readFileSync('data/mira-poi.json', 'utf8'));
  const allB = [...chunks.values()].flatMap((c) => c.buildings);
  for (const el of poi.elements) {
    const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
    if (lat == null) continue;
    const x = (lon - lon0) * KX, z = -(lat - lat0) * KZ;
    if (!inRegion(x, z)) continue;
    const tag = el.tags.shop ?? el.tags.amenity;
    if (tag === 'mall' || tag === 'car' || tag === 'car_repair') continue;
    // punto del muro più vicino tra tutti gli edifici
    let best: { b: any; px: number; pz: number; d: number } | null = null;
    for (const b of allB) {
      const p = b.p;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const ax = p[j], az = p[j + 1], ex = p[i] - ax, ez = p[i + 1] - az, l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0.15, Math.min(0.85, ((x - ax) * ex + (z - az) * ez) / l2));
        const d = Math.hypot(x - ax - t * ex, z - az - t * ez);
        if (Math.sqrt(l2) > 3.5 && (!best || d < best.d)) best = { b, px: ax + t * ex, pz: az + t * ez, d };
      }
    }
    if (!best || best.d > 25 || best.b.k === 'small' || best.b.s) continue;
    best.b.s = { t: SHOP_KIND[tag] ?? 'negozio', n: el.tags.name ?? '', x: r2(best.px), z: r2(best.pz) };
    ns++;
  }
} catch (e) { console.warn('niente negozi:', (e as Error).message); }
console.log(`negozi agganciati: ${ns}`);

// ---------- scrittura ----------
rmSync('public/map', { recursive: true, force: true });
mkdirSync('public/map', { recursive: true });
const keys = [...chunks.keys()].sort();
for (const k of keys) writeFileSync(`public/map/c_${k}.json`, JSON.stringify(chunks.get(k)));
writeFileSync('public/map/index.json', JSON.stringify({ origin: { lat: lat0, lon: lon0, name: ORIGIN_NAME }, chunk: CHUNK, size: SIZE, chunks: keys }));
const tot = (f: keyof Chunk) => keys.reduce((s, k) => s + chunks.get(k)![f].length, 0);
console.log(`scritti ${keys.length} chunk: ${nb} edifici, ${nr} strade, ${tot('water')} acqua, ${tot('green')} verde, ${tot('rails')} binari`);
