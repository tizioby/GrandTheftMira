// Carica i blocchi da 100 m attorno al giocatore, costruisce le mesh (un blocco per frame),
// sceglie il LOD in base alla distanza e scarica quelli lontani.
import { heightOf } from './collide';
import * as THREE from 'three';
import { GeoBuilder, pointInPoly } from './geo';
import { buildBuildings, shopDoor, type BuildingData, type BuildingGeos } from './buildings';
import { tagPlaces } from './places';
import { vendings } from './street';
import { buildBridges, bridgeSolids, clearBridges, type Fence, type Cabin } from './bridges';
import type { Cemetery } from './churches';
import type { Sport } from './sports';
import { landmarksOf, buildLandmarks, dressLandmarks, type Landmark } from './landmarks';
import { ribbon, waterPoly, groundSplat, SPLAT_RES, WATER_Y, ROAD_Y, type LineData, type PolyData } from './terrain';
import { groundMaterial } from './materials';
import { GroundPool, Pool, SignPool, type Piece } from './pool';
import { clearShops, layShops, shopMarks, shopSigns, spanShops } from './shopfront';
import { dressServices, serviceMarks, serviceSigns, type School } from './services';
import { countryMarks, countrySigns, dressCountry, type Thing } from './country';
import type { Materials } from './materials';
import { placeProps, type Props } from './props';

interface ChunkData { buildings: BuildingData[]; roads: LineData[]; water: (PolyData | LineData)[]; areas: PolyData[]; rails: LineData[]; bridges?: Fence[]; cabins?: Cabin[]; cem?: Cemetery; sp?: Sport[]; /** posti auto e ingressi delle scuole (services.ts) */ pk?: number[]; sch?: School[]; /** campagna e industria (country.ts) */ ct?: Thing[]; vy?: number[]; /** giardini delle ville: niente decorazioni a caso */ clear?: number[][] }
interface MapIndex { chunk: number; region: number; bounds: [number, number, number, number]; chunks: string[] }

/** fin dove gli edifici hanno finestre scavate e cornici: meno col raggio visivo corto del telefono */
const lod0Dist = (viewDist: number) => (viewDist <= 200 ? 80 : 140);
export type ShopDoor = NonNullable<ReturnType<typeof shopDoor>>;

class Chunk {
  group = new THREE.Group();
  lods: ({ visible: boolean } | null)[] = [null, null];
  /** pezzi nei disegni comuni (strade, acqua, edifici lontani), da togliere quando il blocco si scarica */
  pieces: [Pool, Piece | null][] = [];
  lod = -1;
  disposables: { dispose(): void }[] = [];
  shops: ShopDoor[] = [];
  /** luoghi speciali di questo blocco */
  marks: Landmark[] = [];
  /** edifici dei blocchi accanto che sconfinano in questo */
  near: { p: number[] }[] = [];
  nearBridges: Fence[] = [];
  /** 1 = acqua, dalla mappa del suolo (null se il blocco non ha acqua) */
  water: Uint8Array | null = null;
  /** suolo, strade e acqua già costruiti */
  based = false;
  /** decorazioni (alberi, lampioni, auto parcheggiate...) */
  props: Props | null = null;
  readonly x0: number; readonly z0: number;
  constructor(public key: string, public i: number, public j: number, public size: number, public data: ChunkData) {
    this.x0 = i * size - size / 2; this.z0 = j * size - size / 2;
    this.group.name = `chunk ${key}`;
  }
  get cx() { return this.i * this.size; }
  get cz() { return this.j * this.size; }
}

export class ChunkManager {
  private index: MapIndex | null = null;
  private loaded = new Map<string, Chunk>();
  private loading = new Set<string>();
  private exists = new Set<string>();
  /** regioni (file da 1 km²) scaricate, con il momento dell'ultimo uso */
  private regions = new Map<string, { data: Promise<Record<string, ChunkData>>; used: number }>();
  /** blocchi scaricati che aspettano di essere costruiti */
  private baseQueue: Chunk[] = [];
  private buildQueue: Chunk[] = [];
  /** costruzione in corso: va avanti a pezzi, pochi millisecondi per fotogramma */
  private job: { c: Chunk; lod: 0 | 1 | -1; steps: Generator<string | void, void> } | null = null;
  /** pezzo più lungo da quando è stato letto (misure con ?prof) */
  worst: Record<string, number> = {};
  readonly root = new THREE.Group();
  /** bordo della mappa (muro invisibile) */
  bounds: [number, number, number, number] = [-Infinity, -Infinity, Infinity, Infinity];

  /** disegni comuni a tutti i blocchi */
  readonly pools: Record<'asphalt' | 'paving' | 'rail' | 'bed' | 'water' | 'bank' | 'wall' | 'roof' | 'facade', Pool>;
  private ground!: GroundPool;
  private signs = new SignPool();

  constructor(private mats: Materials, waterMat: THREE.MeshStandardMaterial) {
    this.root.name = 'città';
    const M = mats;
    this.pools = {
      asphalt: new Pool(M.asphalt), paving: new Pool(M.paving), rail: new Pool(M.rail), bed: new Pool(M.bed, false, false, 512),
      water: new Pool(waterMat), bank: new Pool(M.bank),
      // capienze misurate a Mira Taglio: crescere a partita iniziata costerebbe uno scatto
      wall: new Pool(M.wall, true, true, 40960), roof: new Pool(M.roof, false, true, 20480), facade: new Pool(M.facade, false, true, 98304),
    };
    for (const p of Object.values(this.pools)) this.root.add(p.mesh);
    this.root.add(this.signs.mesh);
  }

  async init() {
    const res = await fetch(import.meta.env.BASE_URL + 'map/index.json');
    this.index = await res.json();
    this.bounds = this.index!.bounds;
    this.exists = new Set(this.index!.chunks);
    const S = this.index!.chunk;
    this.ground = new GroundPool((u) => groundMaterial(this.mats.groundTex, u, S), SPLAT_RES, S);
    this.root.add(this.ground.mesh);
  }

  /** da chiamare ogni frame con la posizione del giocatore; budget: ms da dedicare alla costruzione */
  update(px: number, pz: number, viewDist: number, budget = 2) {
    const idx = this.index;
    if (!idx) return;
    const S = idx.chunk;
    const r = Math.ceil((viewDist + S / 2) / S);
    const ci = Math.floor((px + S / 2) / S), cj = Math.floor((pz + S / 2) / S);
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      const key = `${i}_${j}`;
      if (this.loaded.has(key) || this.loading.has(key) || !this.exists.has(key)) continue;
      if (chunkDist(px, pz, i, j, S) > viewDist + S / 2) continue;
      this.load(key, i, j, S);
    }
    for (const c of this.loaded.values()) {
      const d = chunkDist(px, pz, c.i, c.j, S);
      if (d > viewDist + S * 1.5) { this.unload(c); continue; }
      if (!c.based) continue;
      const want = d < lod0Dist(viewDist) ? 0 : 1;
      if (c.lod !== want && this.job?.c !== c && !this.buildQueue.includes(c)) {
        if (c.lods[want]) this.setLod(c, want);
        else this.buildQueue.push(c);
      }
      c.group.visible = d <= viewDist + S * 0.75;
    }
    this.build(px, pz, viewDist, S, budget);
    // regioni non usate da un minuto: si liberano
    const now = performance.now();
    for (const [k, r] of this.regions) if (now - r.used > 60000) this.regions.delete(k);
  }

  /** porta avanti la costruzione per circa `budget` ms, dal blocco più vicino (un blocco intero sull'iPhone costava 30-50 ms) */
  private build(px: number, pz: number, viewDist: number, S: number, budget: number) {
    const dist = (c: Chunk) => chunkDist(px, pz, c.i, c.j, S);
    const nearest = (q: Chunk[]) => q.reduce<Chunk | null>((a, b) => (!a || dist(b) < dist(a) ? b : a), null);
    // in una zona non ancora costruita (ci si è spostati di colpo) si va più in fretta
    const here = this.chunkAt(px, pz);
    if (here && here.lod < 0) budget = Math.max(budget, 12);
    const t0 = performance.now();
    while (performance.now() - t0 < budget) {
      if (this.job && this.loaded.get(this.job.c.key) !== this.job.c) this.job = null; // scaricato nel frattempo
      if (!this.job) {
        const a = nearest(this.baseQueue), b = nearest(this.buildQueue);
        if (a && (!b || dist(a) <= dist(b))) {
          this.baseQueue.splice(this.baseQueue.indexOf(a), 1);
          if (dist(a) > viewDist + S * 1.5) { this.loaded.delete(a.key); continue; }
          this.job = { c: a, lod: -1, steps: this.buildBase(a) };
        } else if (b) {
          this.buildQueue.splice(this.buildQueue.indexOf(b), 1);
          const lod = dist(b) < lod0Dist(viewDist) ? 0 : 1;
          if (b.lods[lod]) { this.setLod(b, lod); continue; }
          this.job = { c: b, lod, steps: this.buildLod(b, lod) };
        } else return;
      }
      const s = performance.now(), r = this.job.steps.next(), d = performance.now() - s;
      const label = (r.value as string | undefined) ?? (this.job.lod < 0 ? 'acqua' : 'edifici');
      if (d > (this.worst[label] ?? 0)) this.worst[label] = Math.round(d * 10) / 10;
      if (r.done) { if (this.job.lod < 0) this.buildQueue.push(this.job.c); this.job = null; }
    }
  }

  get pending() { return this.loading.size + this.baseQueue.length + this.buildQueue.length + (this.job ? 1 : 0); }
  get chunkCount() { return this.loaded.size; }

  /** file da 1 km² che contiene il blocco */
  private region(i: number, j: number) {
    const R = this.index!.region, rk = `${Math.floor(i / R)}_${Math.floor(j / R)}`;
    let reg = this.regions.get(rk);
    if (!reg) {
      reg = { data: fetch(`${import.meta.env.BASE_URL}map/r_${rk}.json`).then((r) => r.json()), used: 0 };
      this.regions.set(rk, reg);
      reg.data.catch(() => this.regions.delete(rk));
    }
    reg.used = performance.now();
    return reg.data;
  }

  /** edifici e parapetti dei blocchi accanto che arrivano dentro questo (o a meno di 3 m): lì non vanno alberi né lampioni */
  private async spill(i: number, j: number, S: number): Promise<[{ p: number[] }[], Fence[]]> {
    const x0 = (i - 0.5) * S - 3, z0 = (j - 0.5) * S - 3, x1 = x0 + S + 6, z1 = z0 + S + 6, out: { p: number[] }[] = [], fences: Fence[] = [];
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      const key = `${a}_${b}`;
      if ((a === i && b === j) || !this.exists.has(key)) continue;
      const d = await this.region(a, b).then((r) => r[key], () => null); // senza rete si fa con quello che c'è
      const inside = (q: { p: number[] }) => {
        let xa = Infinity, za = Infinity, xb = -Infinity, zb = -Infinity;
        for (let k = 0; k < q.p.length; k += 2) { xa = Math.min(xa, q.p[k]); xb = Math.max(xb, q.p[k]); za = Math.min(za, q.p[k + 1]); zb = Math.max(zb, q.p[k + 1]); }
        return xa < x1 && xb > x0 && za < z1 && zb > z0;
      };
      if (d) { out.push(...d.buildings.filter(inside)); fences.push(...(d.bridges ?? []).filter(inside)); }
    }
    return [out, fences];
  }

  private async load(key: string, i: number, j: number, S: number) {
    this.loading.add(key);
    try {
      const data = (await this.region(i, j))[key];
      if (!data) return;
      const [near, nearBridges] = await this.spill(i, j, S);
      tagPlaces(data.buildings); spanShops(data.buildings, near);
      const c = new Chunk(key, i, j, S, data);
      c.marks = landmarksOf(key, data);
      c.marks.push(...serviceMarks(key, data), ...countryMarks(key, data));
      c.near = near; c.nearBridges = nearBridges;
      this.loaded.set(key, c);
      this.baseQueue.push(c);
    } finally {
      this.loading.delete(key);
    }
  }

  /** cambia ogni volta che un blocco viene costruito o scaricato */
  version = 0;
  get chunks() { return this.loaded.values(); }

  /** altezza degli ostacoli bassi (muretti, panchine, parapetti) */
  topOf(p: number[]) { return heightOf(p); }

  /** ingombri che si muovono (auto vere), aggiornati ogni frame */
  dynamic: number[][] = [];
  /** edifici, ostacoli piccoli delle decorazioni e auto */
  obstaclesNear(x: number, z: number, r: number, out: number[][] = []) {
    this.buildingsNear(x, z, r, out);
    for (const p of this.dynamic) if (Math.abs(p[0] - x) < r + 6 && Math.abs(p[1] - z) < r + 6) out.push(p);
    const S = this.index?.chunk ?? 100;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const c = this.chunkAt(x + dx * S, z + dz * S);
      if (!c?.props) continue;
      for (const p of c.props.solids) {
        if (Math.abs(p[0] - x) > r + 5 || Math.abs(p[1] - z) > r + 5) continue;
        out.push(p);
      }
    }
    return out;
  }

  /** un cespuglio copre la vista fra due punti (x, quota, z)? Non ferma chi cammina, ma in foto si vede solo lui */
  leafy(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, S = this.index?.chunk ?? 100;
    for (const c of this.loaded.values()) {
      if (!c.props || Math.max(ax, bx) < c.x0 - 2 || Math.min(ax, bx) > c.x0 + S + 2 || Math.max(az, bz) < c.z0 - 2 || Math.min(az, bz) > c.z0 + S + 2) continue;
      const b = c.props.bushes;
      for (let i = 0; i < b.length; i += 4) {
        const u = Math.max(0, Math.min(1, ((b[i] - ax) * dx + (b[i + 1] - az) * dz) / L)), s = b[i + 3];
        if (Math.hypot(ax + dx * u - b[i], az + dz * u - b[i + 1]) < 0.9 * s && ay + (by - ay) * u < 1.3 * s) return true;
      }
    }
    return false;
  }

  private unload(c: Chunk) {
    this.version++;
    this.root.remove(c.group);
    c.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    c.disposables.forEach((d) => d.dispose());
    if (c.lods[1]) c.lods[1].visible = false;
    for (const [pool, p] of c.pieces) pool.remove(p);
    c.pieces = [];
    this.ground.remove(c); this.signs.remove(c);
    this.loaded.delete(c.key);
    this.buildQueue = this.buildQueue.filter((q) => q !== c);
    this.baseQueue = this.baseQueue.filter((q) => q !== c);
  }

  private setLod(c: Chunk, lod: number) {
    for (let k = 0; k < 2; k++) if (c.lods[k]) c.lods[k]!.visible = k === lod;
    c.lod = lod;
  }

  private mesh(geo: THREE.BufferGeometry | null, mat: THREE.Material, parent: THREE.Object3D, cast = false, receive = true) {
    if (!geo) return;
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    m.matrixAutoUpdate = false;
    parent.add(m);
  }

  /** parti comuni ai LOD: suolo, strade, acqua */
  private *buildBase(c: Chunk): Generator<string, void> {
    const S = c.size, d = c.data, M = this.pools;
    const parts: [Pool, THREE.BufferGeometry | null][] = [];
    // suolo: prato, lastricato, cemento, terra; buchi dove c'è acqua
    const splat = groundSplat(d, c.x0, c.z0, S);
    yield 'suolo';
    const props = placeProps({ ...d, near: c.near }, c.i, c.j, c.x0, c.z0, S, splat.px, SPLAT_RES);
    dressLandmarks(props, c.x0, c.z0, S, d.buildings, d.clear, d.cem, d.sp);
    if (d.bridges || c.nearBridges.length) clearBridges(props, [...(d.bridges ?? []), ...c.nearBridges]);
    if (d.bridges || d.cabins) props.solids.push(...bridgeSolids(d.bridges ?? [], d.cabins ?? []));
    clearShops(props, d.buildings); dressServices(props, c.key, d); dressCountry(props, d);
    yield 'decorazioni';
    if (splat.water) {
      // fondale scuro sotto i buchi
      const bed = new THREE.PlaneGeometry(S, S); bed.rotateX(-Math.PI / 2); bed.translate(c.cx, -1.6, c.cz);
      parts.push([M.bed, bed]);
    }

    // strade e marciapiedi
    const asphalt = new GeoBuilder(), paving = new GeoBuilder(), rails = new GeoBuilder();
    const rank = (t?: string) => ['primary', 'secondary', 'tertiary'].indexOf(t ?? '') + 1;
    for (const r of d.roads) {
      if (r.t === 'pier') continue; // pontile: lo disegna country.ts
      const minor = r.t === 'footway' || r.t === 'path' || r.t === 'cycleway' || r.t === 'steps' || r.t === 'pedestrian';
      if (minor) { ribbon(paving, r, r.w, ROAD_Y - 0.01, 2.5); continue; }
      ribbon(asphalt, r, r.w, ROAD_Y + rank(r.t) * 0.002, 6);
      if (r.sw) ribbon(paving, r, r.w + 3.2, ROAD_Y - 0.01, 2.5);
    }
    for (const r of d.rails) ribbon(rails, r, r.w, ROAD_Y - 0.02, 4);
    parts.push([M.asphalt, asphalt.build()], [M.paving, paving.build()], [M.rail, rails.build()]);
    yield 'strade';

    // negozi: ingressi, vetrine, cose sul marciapiede; insegne di negozi e servizi
    const wet = (x: number, z: number) => !!splat.water && splat.water[Math.min(SPLAT_RES - 1, Math.floor(((z - c.z0) / S) * SPLAT_RES)) * SPLAT_RES + Math.min(SPLAT_RES - 1, Math.floor(((x - c.x0) / S) * SPLAT_RES))] === 1;
    const fronts = yield* layShops(d.buildings, c.near, d.roads, props, (x, z) => x >= c.x0 && z >= c.z0 && x < c.x0 + S && z < c.z0 + S, wet);
    c.shops = fronts.map((q) => q.d); vendings(props, c.shops, [...d.buildings, ...c.near], d.roads, (x, z) => x >= c.x0 && z >= c.z0 && x < c.x0 + S && z < c.z0 + S); c.marks.push(...shopMarks(c.key, fronts));
    for (const s of [...shopSigns(fronts), ...serviceSigns(c.key, d), ...countrySigns(d)]) { this.signs.add(c, s); yield 'insegne'; }

    // acqua
    const surf = new GeoBuilder(), banks = new GeoBuilder();
    const box: [number, number, number, number] = [c.x0, c.z0, c.x0 + S, c.z0 + S];
    for (const w of d.water) {
      if ('o' in w) waterPoly(surf, banks, w, box);
      else ribbon(surf, w, w.w, WATER_Y, 8, { banks });
    }
    parts.push([M.water, surf.build()], [M.bank, banks.build()]);
    yield 'acqua';
    for (const [pool, g] of parts) c.pieces.push([pool, pool.add(g)]);
    this.ground.add(c, splat.px, c.x0, c.z0, c.cx, c.cz);
    // pronto tutto insieme: suolo, acqua per la fisica, decorazioni
    c.water = splat.water; c.props = props; c.based = true;
    this.root.add(c.group);
    this.version++;
  }

  private *buildLod(c: Chunk, lod: 0 | 1): Generator<void, void> {
    const { bridges = [], cabins = [] } = c.data, fine = lod === 0;
    const b = yield* buildBuildings(c.data.buildings, lod, function* (w, r, f) {
      if (c.marks.length) yield* buildLandmarks(c.marks, w, r, f, fine);
      if (bridges.length || cabins.length) yield* buildBridges(bridges, cabins, w, r, f, fine);
    });
    if (lod === 1) { c.lods[1] = this.far(b); this.setLod(c, 1); return; }
    const g = new THREE.Group();
    this.mesh(b.walls, this.mats.wall, g, true, true);
    this.mesh(b.roofs, this.mats.roof, g, true, true);
    this.mesh(b.facade, this.mats.facade, g, false, true);
    c.group.add(g);
    c.lods[lod] = g;
    this.setLod(c, lod);
  }

  /** edifici lontani di un blocco: nei disegni comuni finché sono visibili */
  private far(b: BuildingGeos) {
    const P = this.pools, parts: [Pool, THREE.BufferGeometry | null][] = [[P.wall, b.walls], [P.roof, b.roofs], [P.facade, b.facade]];
    let on: (Piece | null)[] | null = null;
    return {
      get visible() { return !!on; },
      set visible(v: boolean) {
        if (v === !!on) return;
        if (v) on = parts.map(([pool, g]) => pool.add(g));
        else { parts.forEach(([pool], i) => pool.remove(on![i])); on = null; }
      },
    };
  }

  // ---------- interrogazioni per collisioni ----------
  chunkAt(x: number, z: number) {
    const S = this.index?.chunk ?? 100;
    return this.loaded.get(`${Math.floor((x + S / 2) / S)}_${Math.floor((z + S / 2) / S)}`);
  }
  /** edifici vicini a (x, z) entro r metri (dai blocchi caricati) */
  buildingsNear(x: number, z: number, r: number, out: number[][] = []) {
    out.length = 0;
    const S = this.index?.chunk ?? 100;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const c = this.chunkAt(x + dx * S, z + dz * S);
      if (!c) continue;
      for (const b of c.data.buildings) {
        const bb = (b as any)._bb ?? ((b as any)._bb = bboxOf(b.p));
        if (x + r < bb[0] || x - r > bb[2] || z + r < bb[1] || z - r > bb[3]) continue;
        out.push(b.p);
      }
    }
    return out;
  }
  /** vero se (x, z) è sull'acqua */
  isWater(x: number, z: number) {
    const c = this.chunkAt(x, z);
    if (!c) return false;
    if (!c?.water) return false;
    // stessa mappa usata per bucare il suolo: si nuota esattamente dove si vede l'acqua
    const i = Math.floor(((x - c.x0) / c.size) * SPLAT_RES), j = Math.floor(((z - c.z0) / c.size) * SPLAT_RES);
    if (i < 0 || j < 0 || i >= SPLAT_RES || j >= SPLAT_RES) return false;
    return c.water[j * SPLAT_RES + i] === 1;
  }
  get waterLevel() { return WATER_Y; }

  /** ingresso di negozio più vicino entro r metri, solo se si sta davanti alla vetrina */
  nearestShop(x: number, z: number, r: number) {
    let best: ShopDoor | null = null, bd = r;
    for (const c of this.loaded.values()) for (const s of c.shops) {
      const d = Math.hypot(x - s.x, z - s.z);
      const front = (x - s.x) * s.nx + (z - s.z) * s.nz;
      if (d < bd && front > -0.2) { bd = d; best = s; }
    }
    return best;
  }

  /** ingresso più vicino di un certo tipo (es. officine), entro r metri */
  nearestShopOf(x: number, z: number, r: number, t: string) {
    let best: ShopDoor | null = null, bd = r;
    for (const c of this.loaded.values()) for (const s of c.shops) {
      if (s.shop.t !== t) continue;
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  /** punto su una strada carrabile vicino a (x, z), con la direzione della strada (per posare un'auto) */
  /** i nove blocchi attorno hanno già strade e ostacoli */
  settled(x: number, z: number) {
    const S = this.index?.chunk ?? 100;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const key = `${Math.floor((x + S / 2) / S) + i}_${Math.floor((z + S / 2) / S) + j}`;
      if (this.exists.has(key) && !this.loaded.get(key)?.based) return false;
    }
    return !!this.index;
  }
  findRoadSpot(x: number, z: number, minDist = 6) {
    let best: { x: number; z: number; heading: number; d: number; w: number } | null = null;
    const tmp: number[][] = [];
    for (const c of this.loaded.values()) for (const r of c.data.roads) {
      if (r.w < 5 || !c.based) continue;
      const p = r.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const mx = (p[i] + p[i + 2]) / 2, mz = (p[i + 1] + p[i + 3]) / 2;
        const d = Math.hypot(mx - x, mz - z);
        if (d < minDist || (best && d >= best.d) || this.isWaterRaw(mx, mz)) continue;
        // libero da auto parcheggiate, pali e alberi
        if (this.obstaclesNear(mx, mz, 4, tmp).length > this.buildingsNear(mx, mz, 4, tmp).length) continue;
        best = { x: mx, z: mz, heading: Math.atan2(p[i + 2] - p[i], p[i + 3] - p[i + 1]), d, w: r.w };
      }
    }
    return best;
  }
  private isWaterRaw(x: number, z: number) {
    const c = this.chunkAt(x, z);
    return !!c?.data.water.some((w) => ('o' in w ? pointInPoly(x, z, w.o) : distToLine(x, z, w.p) < w.w / 2 + 2));
  }
}

function chunkDist(px: number, pz: number, i: number, j: number, S: number) {
  // distanza dal giocatore al rettangolo del blocco
  const dx = Math.max(Math.abs(px - i * S) - S / 2, 0), dz = Math.max(Math.abs(pz - j * S) - S / 2, 0);
  return Math.hypot(dx, dz);
}
function bboxOf(p: number[]) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); }
  return [a, b, c, d];
}
function distToLine(x: number, z: number, p: number[]) {
  let best = Infinity;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}
