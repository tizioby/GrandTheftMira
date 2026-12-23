// Converte data/mira.osm.gz in blocchi (chunk) JSON da 100 m in public/map/.
// Uso: node tools/build-map.ts [--size 300]   (lato in metri del quadrato attorno all'origine; senza = tutta Mira)
// Coordinate di uscita: metri, x = est, z = sud (convenzione three.js, nord = -z).
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildBridges, type Fence, type Cabin, type Way } from './bridges.ts';
import { buildVillas } from './villas.ts';
import { buildCemeteries } from './cemeteries.ts';
import { buildSports } from './sports.ts';
import { buildServices } from './services.ts';
import { buildCountry, type Land, type RoadWay } from './country.ts';
import { buildNav } from './nav.ts';

const CHUNK = 100;
const ORIGIN_NAME = 'Piazza Nove Martiri'; // centro di Mira, sul Naviglio
const args = process.argv.slice(2);
const sizeArg = args.indexOf('--size');
const SIZE = sizeArg >= 0 ? Number(args[sizeArg + 1]) : 0;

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
// regione: quadrato attorno all'origine, oppure tutto il riquadro del file OSM
const bm = xml.match(/<bounds minlat="([\d.]+)" minlon="([\d.]+)" maxlat="([\d.]+)" maxlon="([\d.]+)"/);
const BOUNDS: [number, number, number, number] = SIZE > 0 || !bm
  ? [-SIZE / 2, -SIZE / 2, SIZE / 2, SIZE / 2]
  : [(Number(bm[2]) - lon0) * KX, -(Number(bm[3]) - lat0) * KZ, (Number(bm[4]) - lon0) * KX, -(Number(bm[1]) - lat0) * KZ];
const ckey = (x: number, z: number) => `${Math.floor((x + CHUNK / 2) / CHUNK)}_${Math.floor((z + CHUNK / 2) / CHUNK)}`;
const inRegion = (x: number, z: number) => x > BOUNDS[0] && x < BOUNDS[2] && z > BOUNDS[1] && z < BOUNDS[3];
type Chunk = { buildings: any[]; roads: any[]; water: any[]; areas: any[]; rails: any[]; bridges?: Fence[]; cabins?: Cabin[]; clear?: number[][] };
const chunks = new Map<string, Chunk>();
const getChunk = (k: string) => { let c = chunks.get(k); if (!c) chunks.set(k, (c = { buildings: [], roads: [], water: [], areas: [], rails: [] })); return c; };
// 10 cm di precisione bastano e dimezzano i file
const r2 = (v: number) => Math.round(v * 10) / 10;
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
  const i0 = Math.floor((Math.max(ax, BOUNDS[0]) + CHUNK / 2) / CHUNK), i1 = Math.floor((Math.min(bx, BOUNDS[2] - 0.01) + CHUNK / 2) / CHUNK);
  const j0 = Math.floor((Math.max(az, BOUNDS[1]) + CHUNK / 2) / CHUNK), j1 = Math.floor((Math.min(bz, BOUNDS[3] - 0.01) + CHUNK / 2) / CHUNK);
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
/** edifici che country.ts riconosce dall'etichetta (`o`, tolta lì) */
const TOLD = new Set(['farm_auxiliary', 'storage_tank', 'greenhouse', 'transformer_tower', 'construction']);
const addBuilding = (ring: Ring, tags: Tags, id: string) => {
  ring = openRing(ring);
  if (ring.length < 3) return;
  let a = area(ring);
  if (Math.abs(a) < 8) return;
  if (a < 0) { ring = ring.slice().reverse(); a = -a; } // tutti in senso orario visto dall'alto (area>0 con questa formula)
  const c = centroid(ring);
  if (!inRegion(c[0], c[1])) return;
  const info = buildingInfo(tags, a, id);
  getChunk(ckey(c[0], c[1])).buildings.push({ p: flat(ring), h: info.height, l: info.levels, k: info.kind, r: info.roof, c: info.color, ...(tags.name ? { n: tags.name } : {}), ...(TOLD.has(tags.building) ? { o: tags.building } : {}) });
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
// acqua: le aree (rive disegnate) vincono sulle linee di mezzeria dello stesso canale, altrimenti
// la linea larga 10 m disegna argini e buchi dentro l'area e il suolo non coincide con l'acqua vera
const waterAreas: { o: Ring; h: Ring[] }[] = [];
const waterLines: { pts: Pt[]; w: number }[] = [];
/** spezza i segmenti più lunghi di max m: ogni blocco attraversato conosce la strada (le decorazioni la evitano) */
function densify(pts: Pt[], max: number): Pt[] {
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / max);
    for (let k = 1; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    out.push(b);
  }
  return out;
}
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
// tipo di suolo dalle aree OSM: prato, campi (terra), residenziale (cortili attorno alle case), industriale (cemento), piazza (lastricato)
const GROUND: Record<string, string> = {
  grass: 'grass', meadow: 'grass', park: 'grass', garden: 'grass', village_green: 'grass', forest: 'grass', wood: 'grass', scrub: 'grass',
  grassland: 'grass', recreation_ground: 'grass', pitch: 'grass', cemetery: 'grass', greenfield: 'grass', flowerbed: 'grass', wetland: 'grass',
  farmland: 'farm', orchard: 'farm', vineyard: 'farm', plant_nursery: 'farm', greenhouse_horticulture: 'farm', farmyard: 'farm',
  residential: 'res', religious: 'res', education: 'res', public: 'res',
  industrial: 'ind', commercial: 'ind', retail: 'ind', construction: 'ind', railway: 'ind', brownfield: 'ind', military: 'ind', landfill: 'ind', garages: 'ind',
};
const groundOf = (t: Tags) => (t.highway && t.area === 'yes') || t.place === 'square' ? 'piazza' : GROUND[t.landuse ?? ''] ?? GROUND[t.leisure ?? ''] ?? GROUND[t.natural ?? ''];
const relWays = new Set<string>();
for (const r of rels) for (const m of r.members) if (m.type === 'way') relWays.add(m.ref);

for (const [id, w] of ways) {
  const t = w.tags;
  const closed = w.nds.length > 3 && w.nds[0] === w.nds[w.nds.length - 1];
  if (t.building && closed) { addBuilding(wayPts(w.nds), t, id); continue; }
  if (t.highway && ROAD_W[t.highway] && t.area !== 'yes') {
    const pts = wayPts(w.nds);
    const width = Number(t.width) || ROAD_W[t.highway] * (t.lanes ? Math.max(0.8, Number(t.lanes) / 2) : 1);
    addLine(densify(pts, 12), (c, s) => { c.roads.push(s); nr++; }, { w: r2(width), t: t.highway, ...(SIDEWALK.has(t.highway) ? { sw: 1 } : {}), ...(t.bridge ? { b: 1 } : {}) });

    continue;
  }
  if (t.railway === 'rail' && !t.service) { addLine(wayPts(w.nds), (c, s) => c.rails.push(s), { w: 4 }); continue; }
  if (closed && (t.natural === 'water' || t.waterway === 'riverbank' || t.landuse === 'basin' || t.landuse === 'reservoir')) {
    waterAreas.push({ o: wayPts(w.nds), h: [] }); continue;
  }
  if (!closed && t.waterway && WATER_W[t.waterway] && !t.tunnel) {
    waterLines.push({ pts: wayPts(w.nds), w: Number(t.width) || WATER_W[t.waterway] }); continue;
  }
  const gk = groundOf(t);
  if (closed && gk) addPolygon(wayPts(w.nds), [], (c, p) => c.areas.push(p), { t: gk });
}
for (const r of rels) {
  const t = r.tags;
  if (t.type !== 'multipolygon') continue;
  const isWater = t.natural === 'water' || t.waterway === 'riverbank';
  const isBuilding = !!t.building;
  const gk = groundOf(t);
  if (!isWater && !isBuilding && !gk) continue;
  const part = (role: string) => r.members.filter((m) => m.type === 'way' && (m.role || 'outer') === role).map((m) => ways.get(m.ref)).filter(Boolean).map((w) => wayPts(w!.nds));
  const outers = joinRings(part('outer')), inners = joinRings(part('inner'));
  for (const o of outers) {
    if (isBuilding) addBuilding(o, t, `r${o.length}${o[0][0]}`);
    else if (isWater) waterAreas.push({ o, h: inners });
    else addPolygon(o, inners, (c, p) => c.areas.push(p), { t: gk });
  }
}

for (const a of waterAreas) addPolygon(a.o, a.h, (c, p) => c.water.push(p));
{
  const pip = (x: number, z: number, r: Ring) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  const boxes = waterAreas.map((a) => bbox(a.o));
  const inArea = (x: number, z: number) => waterAreas.some((a, k) => { const b = boxes[k]; return x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pip(x, z, a.o) && !a.h.some((h) => pip(x, z, h)); });
  let dropped = 0;
  for (const l of waterLines) {
    // tiene solo i tratti di linea che non stanno già dentro un'area d'acqua (con un punto in più per raccordarsi alla riva)
    let run: Pt[] = [];
    const flush = () => { if (run.length > 1) addLine(run, (c, seg) => c.water.push({ ...seg, line: 1 }), { w: l.w }); run = []; };
    for (let i = 0; i < l.pts.length; i++) {
      const p = l.pts[i], q = l.pts[i + 1];
      const inside = inArea(p[0], p[1]) && (!q || inArea((p[0] + q[0]) / 2, (p[1] + q[1]) / 2));
      if (inside) { if (run.length) { run.push(p); flush(); } else dropped++; }
      else { if (!run.length && i > 0) run.push(l.pts[i - 1]); run.push(p); }
    }
    flush();
  }
  console.log(`linee d'acqua dentro aree già disegnate: ${dropped} punti tolti`);
}

// ---------- ponti ----------
{
  const list: Way[] = [];
  for (const [id, w] of ways) {
    const t = w.tags, rail = t.railway === 'rail' && !t.service;
    if (!rail && !(t.highway && ROAD_W[t.highway] && t.area !== 'yes')) continue;
    const width = rail ? 4 : Number(t.width) || ROAD_W[t.highway] * (t.lanes ? Math.max(0.8, Number(t.lanes) / 2) : 1);
    list.push({ id, pts: wayPts(w.nds), half: width / 2 + (SIDEWALK.has(t.highway) ? 1.6 : 0), t: rail ? 'rail' : t.highway, bridge: !!t.bridge });
  }
  const pip = (x: number, z: number, p: number[]) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  const at = (x: number, z: number) => { const [i, j] = ckey(x, z).split('_').map(Number), out: Chunk[] = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = chunks.get(`${i + a}_${j + b}`); if (c) out.push(c); } return out; };
  const inBuilding = (x: number, z: number) => at(x, z).some((c) => c.buildings.some((b) => pip(x, z, b.p)));
  /** edificio o acqua entro `pad` metri */
  const blocked = (x: number, z: number, pad: number) => {
    for (let k = 0; k < 9; k++) {
      const X = x + (k ? Math.sin((k * Math.PI) / 4) * pad : 0), Z = z + (k ? Math.cos((k * Math.PI) / 4) * pad : 0);
      if (inBuilding(X, Z) || waterAreas.some((a) => pip(X, Z, a.o.flat()) && !a.h.some((h) => pip(X, Z, h.flat())))) return true;
      if (waterLines.some((l) => l.pts.some((p, i) => { const q = l.pts[i + 1]; if (!q) return false; const ex = q[0] - p[0], ez = q[1] - p[1], t = Math.max(0, Math.min(1, ((X - p[0]) * ex + (Z - p[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(X - p[0] - t * ex, Z - p[1] - t * ez) < l.w / 2; }))) return true;
    }
    return false;
  };
  const { fences, cabins } = buildBridges(list, blocked, inBuilding);
  let n = 0;
  for (const f of fences) {
    const x = (f.p[0] + f.p[f.p.length - 2]) / 2, z = (f.p[1] + f.p[f.p.length - 1]) / 2;
    if (!inRegion(x, z)) continue;
    (getChunk(ckey(x, z)).bridges ??= []).push(f); n++;
  }
  for (const c of cabins) if (inRegion(c.x, c.z)) (getChunk(ckey(c.x, c.z)).cabins ??= []).push(c);
  console.log(`ponti: ${list.filter((w) => w.bridge).length}, ${n} parapetti, ${cabins.length} caselli`);
}

// ---------- negozi (data/mira-poi.json, da Overpass) ----------
// Ogni attività viene agganciata all'edificio più vicino: l'ingresso è il punto del muro più vicino al negozio.
const SHOP_KIND: Record<string, string> = {
  bar: 'bar', cafe: 'bar', pub: 'bar', ice_cream: 'bar', pastry: 'bar', bakery: 'bar',
  restaurant: 'ristorante', fast_food: 'ristorante', pizzeria: 'ristorante',
  supermarket: 'alimentari', convenience: 'alimentari', greengrocer: 'alimentari', butcher: 'alimentari', deli: 'alimentari',
  pharmacy: 'farmacia', chemist: 'farmacia', tobacco: 'tabacchi', newsagent: 'tabacchi',
  clothes: 'vestiti', shoes: 'vestiti', fashion_accessories: 'vestiti', bag: 'vestiti',
  hairdresser: 'parrucchiere', beauty: 'parrucchiere',
  weapons: 'armeria', sports: 'armeria', // a Mira c'è una sola armeria: i negozi di sport vendono anche caccia e tiro
  car_repair: 'officina', tyres: 'officina', car_parts: 'officina', motorcycle_repair: 'officina',
};
let ns = 0;
try {
  const poi = JSON.parse(readFileSync('data/mira-poi.json', 'utf8'));
  const allB = [...chunks.values()].flatMap((c) => c.buildings);
  // prima i tipi rari (armerie, parrucchieri, officine, vestiti): nei centri commerciali gli edifici liberi finiscono presto
  const RANK: Record<string, number> = { armeria: 0, parrucchiere: 1, officina: 2, vestiti: 3 };
  const rank = (el: any) => RANK[SHOP_KIND[el.tags.shop ?? el.tags.amenity] ?? ''] ?? 9;
  const els = [...poi.elements].sort((p: any, q: any) => rank(p) - rank(q));
  for (const el of els) {
    const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
    if (lat == null) continue;
    const x = (lon - lon0) * KX, z = -(lat - lat0) * KZ;
    if (!inRegion(x, z)) continue;
    const tag = el.tags.shop ?? el.tags.amenity;
    if (tag === 'mall' || tag === 'car') continue;
    // punto del muro più vicino di ogni edificio; se il più vicino ha già un negozio (centri commerciali)
    // si prende il primo libero entro 45 m
    const cands: { b: any; px: number; pz: number; d: number }[] = [];
    for (const b of allB) {
      const p = b.p;
      if (Math.abs(p[0] - x) > 300 || Math.abs(p[1] - z) > 300) continue;
      let bb: { b: any; px: number; pz: number; d: number } | null = null;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const ax = p[j], az = p[j + 1], ex = p[i] - ax, ez = p[i + 1] - az, l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0.15, Math.min(0.85, ((x - ax) * ex + (z - az) * ez) / l2));
        const d = Math.hypot(x - ax - t * ex, z - az - t * ez);
        if (Math.sqrt(l2) > 3.5 && (!bb || d < bb.d)) bb = { b, px: ax + t * ex, pz: az + t * ez, d };
      }
      if (bb) cands.push(bb);
    }
    cands.sort((a, c) => a.d - c.d);
    // gli edifici grandi (centri commerciali) hanno più ingressi, almeno a 7 m l'uno dall'altro
    const big = (b: any) => { let L = 0; for (let i = 0; i < b.p.length; i += 2) L += Math.hypot(b.p[(i + 2) % b.p.length] - b.p[i], b.p[(i + 3) % b.p.length] - b.p[i + 1]); return L > 150; };
    const free = (c: any) => !c.b.s || (big(c.b) && (c.b.ss?.length ?? 0) < 24 && [c.b.s, ...(c.b.ss ?? [])].every((q: any) => Math.hypot(q.x - c.px, q.z - c.pz) > 7));
    const best = cands.find((c, i) => c.b.k !== 'small' && free(c) && (big(c.b) ? c.d <= 60 : i === 0 ? c.d <= 25 : c.d <= 45));
    if (!best) continue;
    // i negozi di sport diventati armerie non portano il nome vero
    const shop = { t: SHOP_KIND[tag] ?? 'negozio', n: tag === 'sports' ? '' : el.tags.name ?? '', x: r2(best.px), z: r2(best.pz) };
    if (best.b.s) (best.b.ss ??= []).push(shop); else best.b.s = shop;
    ns++;
  }
} catch (e) { console.warn('niente negozi:', (e as Error).message); }
console.log(`negozi agganciati: ${ns}`);
// negozi senza nome di Mira che diventano negozi di vestiti, uno per stile (lo stile viene dal nome: src/player/catalog.ts)
for (const [x, z, n] of [[-117, -151, 'Brenta Strada'], [1320, -705, 'Sport Riviera'], [1790, -971, 'Vele e Costumi'], [1846, -901, 'La Soffitta'], [2966, -1424, 'Sartoria Bandiera']] as [number, number, string][]) for (const c of chunks.values()) for (const b of c.buildings) for (const s of [b.s, ...(b.ss ?? [])]) if (s?.t === 'negozio' && Math.hypot(s.x - x, s.z - z) < 3) { s.t = 'vestiti'; s.n = n; }

// ---------- banche e gioiellerie ----------
// Nomi inventati (niente marchi veri da rapinare). Dove c'è già un negozio adatto cambia tipo; nei centri si sceglie
// un edificio senza negozio, con la facciata sulla strada. Si fanno per ultime, così gli altri negozi restano dove sono.
{
  const SECURE: { t: 'banca' | 'gioielleria'; n: string; x: number; z: number; convert?: boolean }[] = [
    { t: 'banca', n: 'Cassa della Riviera', x: 20, z: 60 },
    { t: 'banca', n: 'Banca del Brenta', x: 3673.7, z: -1993, convert: true }, // qui una banca c'è davvero
    { t: 'banca', n: 'Banco di Malcontenta', x: 6150, z: -420 },
    { t: 'gioielleria', n: 'Oro di Mira', x: -60, z: -60 },
    { t: 'gioielleria', n: 'Gioielli Donà', x: 3025, z: -1455 },
    { t: 'gioielleria', n: 'Aurum', x: 7020, z: -2880, convert: true },
    { t: 'gioielleria', n: 'Perla Nera', x: 7040, z: -2810, convert: true },
    { t: 'gioielleria', n: 'Diamanti Veneti', x: 7005, z: -2905, convert: true },
  ];
  const allB = [...chunks.values()].flatMap((c) => c.buildings as any[]), roads = [...chunks.values()].flatMap((c) => c.roads as any[]).filter((r) => r.w >= 5);
  const PLACES: [number, number][] = [[3063.7, -1650.9], [3071.6, -1691.3], [85.1, 8.8]]; // casa, officina, caserma (src/world/places.ts)
  const segD = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - ax - t * ex, z - az - t * ez); };
  const inPoly = (x: number, z: number, p: number[]) => { let on = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) on = !on; return on; };
  /** metri dal bordo della strada carrabile più vicina */
  const roadD = (x: number, z: number) => Math.min(...roads.filter((r) => Math.hypot(r.p[0] - x, r.p[1] - z) < 400).flatMap((r) => { const out: number[] = []; for (let k = 0; k + 3 < r.p.length; k += 2) out.push(segD(x, z, r.p[k], r.p[k + 1], r.p[k + 2], r.p[k + 3]) - r.w / 2); return out; }));
  /** davanti alla porta (x, z) ci sono 3 m liberi e poi la strada? (non un muro in comune col palazzo accanto, né il cortile dietro) */
  const openFront = (b: any, x: number, z: number, nx: number, nz: number) => {
    if (inPoly(x + nx * 0.5, z + nz * 0.5, b.p)) { nx = -nx; nz = -nz; }
    const near = allB.filter((o) => Math.hypot(o.p[0] - x, o.p[1] - z) < 150);
    for (const d of [0.5, 1.2, 2, 3]) for (const e of [-0.8, 0, 0.8]) if (near.some((o) => inPoly(x + nx * d - nz * e, z + nz * d + nx * e, o.p))) return false;
    return roadD(x + nx * 2, z + nz * 2) < roadD(x, z) - 1.4;
  };
  const done = new Set<any>();
  for (const w of SECURE) {
    if (w.convert) {
      const shops = allB.flatMap((b) => [b.s, ...(b.ss ?? [])]).filter((q: any) => q && !done.has(q) && ['negozio', 'vestiti'].includes(q.t));
      const q = shops.sort((p: any, r: any) => Math.hypot(p.x - w.x, p.z - w.z) - Math.hypot(r.x - w.x, r.z - w.z))[0];
      q.t = w.t; q.n = w.n; done.add(q);
      console.log(`${w.n}: ${q.x}, ${q.z}`);
      continue;
    }
    let best: { b: any; x: number; z: number; d: number } | null = null;
    for (const b of allB) {
      const p = b.p, n = p.length / 2;
      if (b.s || b.k === 'small' || b.h < 6 || Math.hypot(p[0] - w.x, p[1] - w.z) > 400) continue;
      let cx = 0, cz = 0;
      for (let i = 0; i < n; i++) { cx += p[2 * i] / n; cz += p[2 * i + 1] / n; }
      if (PLACES.some(([x, z]) => Math.hypot(cx - x, cz - z) < 12)) continue;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, mx = (p[2 * i] + p[2 * j]) / 2, mz = (p[2 * i + 1] + p[2 * j + 1]) / 2;
        if (Math.hypot(p[2 * j] - p[2 * i], p[2 * j + 1] - p[2 * i + 1]) < 9) continue;
        const near = roadD(mx, mz);
        const d = Math.hypot(mx - w.x, mz - w.z);
        const L = Math.hypot(p[2 * j] - p[2 * i], p[2 * j + 1] - p[2 * i + 1]);
        if (near > 2 && near < 9 && (!best || d < best.d) && openFront(b, mx, mz, (p[2 * j + 1] - p[2 * i + 1]) / L, -(p[2 * j] - p[2 * i]) / L)) best = { b, x: mx, z: mz, d };
      }
    }
    if (!best) { console.warn(`${w.n}: nessun edificio adatto`); continue; }
    best.b.s = { t: w.t, n: w.n, x: r2(best.x), z: r2(best.z) }; done.add(best.b.s);
    console.log(`${w.n}: ${best.x.toFixed(1)}, ${best.z.toFixed(1)} (a ${best.d.toFixed(0)} m dal punto voluto)`);
  }
}

// ---------- ville e luoghi storici ----------
{
  const list = buildVillas(chunks, CHUNK);
  if (args.includes('--ville')) console.log(list.join('\n'));
}

// ---------- cimiteri (quello di Mira, 237825601, è in landmarks.ts) ----------
buildCemeteries([...ways].filter(([id, w]) => w.tags.landuse === 'cemetery' && id !== '237825601').map(([, w]) => wayPts(w.nds)), chunks, CHUNK, BOUNDS);

// ---------- sport e parchi giochi ----------
buildSports(chunks, CHUNK, BOUNDS, (ring) => addPolygon(ring, [], (c, p) => c.water.push(p)));

// ---------- servizi: benzinai, supermercati, parcheggi, scuole ----------
buildServices(chunks, CHUNK, (ring, t) => addPolygon(ring, [], (c, p) => c.areas.push(p), { t }));

// ---------- campagna e zona industriale ----------
{
  const LAND = new Set(['vineyard', 'orchard', 'plant_nursery', 'greenhouse_horticulture', 'farmyard', 'farmland', 'industrial', 'construction']), land: Land[] = [], lanes: RoadWay[] = [];
  for (const { nds, tags: t } of ways.values()) {
    const k = t.building === 'construction' ? 'b_construction' : LAND.has(t.landuse) ? t.landuse : '';
    if (k) { const p = openRing(wayPts(nds)); if (p.length > 2) land.push({ k, p }); }
    else if (t.highway && ROAD_W[t.highway] && t.area !== 'yes') lanes.push({ p: wayPts(nds), t: t.highway, w: Number(t.width) || ROAD_W[t.highway] * (t.lanes ? Math.max(0.8, Number(t.lanes) / 2) : 1), sw: SIDEWALK.has(t.highway), n: t.name, round: t.junction === 'roundabout' });
  }
  buildCountry(chunks, CHUNK, land, lanes);
}

// ---------- scrittura ----------
rmSync('public/map', { recursive: true, force: true });
mkdirSync('public/map', { recursive: true });
// anche i quadrati senza niente dentro: senza blocco non c'è suolo e si vedrebbe il cielo
for (let i = Math.round(BOUNDS[0] / CHUNK); i <= Math.round(BOUNDS[2] / CHUNK); i++) for (let j = Math.round(BOUNDS[1] / CHUNK); j <= Math.round(BOUNDS[3] / CHUNK); j++) getChunk(`${i}_${j}`);
const keys = [...chunks.keys()].sort();
// i blocchi sono raggruppati in regioni da REGION×REGION (1 km²): pochi file, scaricati solo quando servono
const REGION = 10;
const regions = new Map<string, Record<string, Chunk>>();
for (const k of keys) {
  const [i, j] = k.split('_').map(Number);
  const rk = `${Math.floor(i / REGION)}_${Math.floor(j / REGION)}`;
  if (!regions.has(rk)) regions.set(rk, {});
  regions.get(rk)![k] = chunks.get(k)!;
}
for (const [rk, r] of regions) writeFileSync(`public/map/r_${rk}.json`, JSON.stringify(r));
console.log(`${regions.size} regioni`);
writeFileSync('public/map/index.json', JSON.stringify({ origin: { lat: lat0, lon: lon0, name: ORIGIN_NAME }, chunk: CHUNK, region: REGION, bounds: BOUNDS.map((v) => Math.round(v)), chunks: keys }));
const tot = (f: keyof Chunk) => keys.reduce((s, k) => s + chunks.get(k)![f].length, 0);
console.log(`scritti ${keys.length} chunk: ${nb} edifici, ${nr} strade, ${tot('water')} acqua, ${tot('areas')} aree di suolo, ${tot('rails')} binari`);

// ---------- navigatore ----------
buildNav(ways.values(), proj, inRegion);
