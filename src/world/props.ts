// Decorazioni della città: alberi, cespugli, lampioni, panchine, cestini, auto parcheggiate, barche.
// Il file OSM non ha questi oggetti: vengono piazzati con regole fisse (sempre negli stessi punti) a partire
// dalla mappa del suolo, dalle strade, dall'acqua e dagli edifici di ogni blocco.
// Si disegnano con InstancedMesh: pochi draw call per tutta la città, solo entro una certa distanza.
import { low } from './collide';
import * as THREE from 'three';
import { addLod, shareGeometry, useLod } from './lod';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skyData } from './sky';
import { poolMaterial, haloMaterial } from './night';
import { pointInPoly } from './geo';
import { WATER_Y, type LineData, type PolyData } from './terrain';
import { MODELS, PARKED, carFull, carMaterial } from '../vehicle/models';

export interface Props {
  /** x, z, rotazione, scala, variante */
  trees: number[];
  /** x, z, rotazione, scala */
  bushes: number[];
  /** x, z, rotazione */
  lamps: number[]; benches: number[]; bins: number[]; /** distributori automatici (street.ts) */ vending: number[];
  /** x, z, rotazione, colore, modello */
  cars: number[];
  /** ingombro di ogni auto parcheggiata (stesso ordine di cars), per toglierlo quando la si ruba */
  carSolids: number[][];
  /** x, z, rotazione, colore */
  boats: number[];
  /** filari di vite, frutta e vivai (country.ts), pezzi da 8 m: x, z, rotazione, scala */
  vines: number[];
  /** ingombri per le collisioni (tronchi, pali, auto) */
  solids: number[][];
}

interface PlaceInput { /** zone senza barche (piscina) */ clear?: number[][];
  buildings: { p: number[] }[]; /** edifici dei blocchi accanto che sconfinano in questo */ near?: { p: number[] }[]; roads: LineData[]; water: (PolyData | LineData)[];
}

// ---------- casualità ripetibile ----------
function mulberry(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash2 = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
/** rumore liscio 0..1 */
function noise(x: number, z: number) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function square(x: number, z: number, h: number) { return [x - h, z - h, x + h, z - h, x + h, z + h, x - h, z + h]; }
function rect(x: number, z: number, rot: number, hw: number, hl: number) {
  const s = Math.sin(rot), c = Math.cos(rot), out: number[] = [];
  for (const [a, b] of [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]]) out.push(x + a * c + b * s, z - a * s + b * c);
  return out;
}

const CAR_ROADS = new Set(['residential', 'unclassified', 'tertiary', 'secondary']);
/** strade dove gira il traffico (se non sono strette) */
export const TRAFFIC_ROADS = new Set(['residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'tertiary_link', 'secondary_link', 'primary_link', 'motorway', 'motorway_link']);
/** stradine dove il traffico non passa, ma un autista chiamato apposta sì */
export const LANES = new Set(['service', 'living_street', 'track']);
// modelli più comuni in strada: sportive e furgoni sono rari
const CAR_WEIGHTS = MODELS.map((m) => (m.power > 1.6 ? 0.12 : m.power >= 1.3 ? 0.35 : m.vmax < 0.8 && m.L > 4.6 ? 0.5 : 1));
const CAR_TOTAL = CAR_WEIGHTS.reduce((a, b) => a + b, 0);
export function pickModel(r: number) { let x = r * CAR_TOTAL; for (let i = 0; i < CAR_WEIGHTS.length; i++) { x -= CAR_WEIGHTS[i]; if (x <= 0) return i; } return 0; }
const PATHS = new Set(['footway', 'path', 'pedestrian', 'cycleway']);
const NO_LAMP = new Set(['track', 'steps', 'path', 'footway', 'cycleway', 'motorway', 'trunk']);

/**
 * Sceglie dove mettere le decorazioni di un blocco.
 * px: mappa del suolo (RGBA, res×res; R lastricato, G cemento, B campi, A=0 acqua).
 */
export function placeProps(d: PlaceInput, i: number, j: number, x0: number, z0: number, size: number, px: Uint8ClampedArray, res: number): Props {
  const rnd = mulberry(i * 73856093 ^ j * 19349663);
  const P: Props = { trees: [], bushes: [], lamps: [], benches: [], bins: [], vending: [], cars: [], carSolids: [], boats: [], vines: [], solids: [] };
  const idx = (x: number, z: number) => {
    const a = Math.floor(((x - x0) / size) * res), b = Math.floor(((z - z0) / size) * res);
    return a < 0 || b < 0 || a >= res || b >= res ? -1 : (b * res + a) * 4;
  };
  const grass = (x: number, z: number) => { const k = idx(x, z); return k >= 0 && px[k + 3] > 128 && px[k] < 60 && px[k + 1] < 60 && px[k + 2] < 60; };
  const paved = (x: number, z: number) => { const k = idx(x, z); return k >= 0 && px[k + 3] > 128 && px[k] > 128; };
  const water = (x: number, z: number) => { const k = idx(x, z); return k >= 0 && px[k + 3] < 128; };
  const inside = (x: number, z: number) => x >= x0 && z >= z0 && x < x0 + size && z < z0 + size;
  // edifici vicini (riquadri precalcolati)
  const all = d.near ? [...d.buildings, ...d.near] : d.buildings, own = d.buildings.length;
  const bb = all.map((b) => { let a = Infinity, c = Infinity, e = -Infinity, f = -Infinity; for (let k = 0; k < b.p.length; k += 2) { a = Math.min(a, b.p[k]); c = Math.min(c, b.p[k + 1]); e = Math.max(e, b.p[k]); f = Math.max(f, b.p[k + 1]); } return [a, c, e, f]; });
  const nearBuilding = (x: number, z: number, pad: number, n = bb.length) => {
    for (let k = 0; k < n; k++) {
      const q = bb[k];
      if (x < q[0] - pad || x > q[2] + pad || z < q[1] - pad || z > q[3] + pad) continue;
      const p = all[k].p;
      if (pointInPoly(x, z, p)) return true;
      for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2) if (segDist(x, z, p[b], p[b + 1], p[a], p[a + 1]) < pad) return true;
    }
    return false;
  };

  // sulla carreggiata di una strada (tranne quella di cui fa parte la decorazione): niente decorazioni in mezzo alla strada
  const onRoad = (x: number, z: number, pad: number, skip?: LineData) => {
    for (const r of d.roads) {
      if (r === skip) continue;
      const p = r.p, lim = r.w / 2 + pad;
      for (let k = 0; k + 3 < p.length; k += 2) {
        const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3];
        if (x < Math.min(ax, bx) - lim || x > Math.max(ax, bx) + lim || z < Math.min(az, bz) - lim || z > Math.max(az, bz) + lim) continue;
        if (segDist(x, z, ax, az, bx, bz) < lim) return true;
      }
    }
    return false;
  };

  // --- alberi: boschetti e prati alberati (densità che varia con un rumore a grande scala) ---
  const STEP = 6.5;
  for (let gx = 0; gx < size; gx += STEP) for (let gz = 0; gz < size; gz += STEP) {
    const x = x0 + gx + rnd() * STEP, z = z0 + gz + rnd() * STEP, r = rnd();
    const dens = noise(x / 70, z / 70);
    if (r > 0.04 + 0.42 * smooth(0.4, 0.85, dens)) continue;
    if (!grass(x, z) || !grass(x + 2.5, z) || !grass(x - 2.5, z) || !grass(x, z + 2.5) || !grass(x, z - 2.5)) continue;
    if (nearBuilding(x, z, 3) || onRoad(x, z, 1.2)) continue;
    const v = rnd(), variant = v < 0.2 ? 1 : v < 0.32 ? 2 : 0; // 0 platano/tiglio, 1 pioppo cipressino, 2 pino domestico
    P.trees.push(x, z, rnd() * Math.PI * 2, 0.8 + rnd() * 0.45, variant);
    P.solids.push(square(x, z, 0.28));
  }
  // --- cespugli e siepi: nei giardini, al bordo del lastricato attorno alle case ---
  for (let gx = 0; gx < size; gx += 3.5) for (let gz = 0; gz < size; gz += 3.5) {
    const x = x0 + gx + rnd() * 3.5, z = z0 + gz + rnd() * 3.5, r = rnd();
    if (r > 0.33 || !grass(x, z)) continue;
    if (!(paved(x + 2.2, z) || paved(x - 2.2, z) || paved(x, z + 2.2) || paved(x, z - 2.2))) continue;
    if (water(x + 2, z) || water(x - 2, z) || water(x, z + 2) || water(x, z - 2) || nearBuilding(x, z, 0.9) || onRoad(x, z, 0.6)) continue;
    P.bushes.push(x, z, rnd() * Math.PI * 2, 0.7 + rnd() * 0.6);
  }

  // --- lungo le strade: lampioni, auto parcheggiate, panchine ---
  for (const road of d.roads) {
    const p = road.p, n = p.length / 2;
    const s = road.g[0] ? 1 : 0, e = n - 1 - (road.g[1] ? 1 : 0);
    if (e <= s) continue;
    const t = road.t ?? '';
    const lampEvery = road.sw ? 26 : 36, lampOff = road.w / 2 + (road.sw ? 1.0 : 0.6);
    const lamps = !NO_LAMP.has(t) && road.w >= 4;
    // strada stretta: edifici vicini su entrambi i lati per buona parte del percorso
    if (TRAFFIC_ROADS.has(t)) {
      let n = 0, narrow = 0;
      for (let k = s; k < e; k++) {
        const ax = p[2 * k], az = p[2 * k + 1], ex = p[2 * k + 2] - ax, ez = p[2 * k + 3] - az, L = Math.hypot(ex, ez);
        if (L < 0.01) continue;
        const nx = -ez / L, nz = ex / L;
        for (let u = 2; u < L; u += 10) {
          const x = ax + (ex / L) * u, z = az + (ez / L) * u;
          const free = (sd: number) => { for (let o = road.w / 2; o < road.w / 2 + 6; o += 0.75) if (nearBuilding(x + nx * o * sd, z + nz * o * sd, 0.3, own)) return o - road.w / 2; return 6; };
          n++;
          if (free(1) + free(-1) < 4.5) narrow++;
        }
      }
      if (road.w < 5.5 || (n && narrow / n >= 0.4)) road.nr = 1;
    }
    const cars = CAR_ROADS.has(t) && road.w >= 5.5 && !road.b && !road.nr;
    const benches = PATHS.has(t);
    // lunghezza totale e distanza dai capi veri (incroci)
    let total = 0;
    for (let k = s; k < e; k++) total += Math.hypot(p[2 * k + 2] - p[2 * k], p[2 * k + 3] - p[2 * k + 1]);
    let along = 0, nextLamp = 8 + rnd() * 10, nextCar = 10 + rnd() * 4, nextBench = 10 + rnd() * 20, side = rnd() < 0.5 ? 1 : -1;
    for (let k = s; k < e; k++) {
      const ax = p[2 * k], az = p[2 * k + 1], bx = p[2 * k + 2], bz = p[2 * k + 3];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.01) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx; // normale a sinistra
      const rot = Math.atan2(dx, dz);
      const at = (u: number, off: number): [number, number] => [ax + dx * u + nx * off, az + dz * u + nz * off];
      while (lamps && nextLamp <= along + L) {
        const u = nextLamp - along; nextLamp += lampEvery; side = -side;
        const [x, z] = at(u, lampOff * side);
        if (!inside(x, z) || water(x, z) || nearBuilding(x, z, 0.4) || onRoad(x, z, 0.3, road)) continue;
        P.lamps.push(x, z, Math.atan2(nz * side, -nx * side));
        P.solids.push(square(x, z, 0.12));
      }
      while (cars && nextCar <= along + L) {
        const u = nextCar - along; nextCar += 6.4;
        const gk = nextCar - 6.4;
        if (u < 2.6 || u > L - 2.6) continue; // l'auto deve stare su un tratto dritto
        if ((!road.g[0] && gk < 10) || (!road.g[1] && gk > total - 10)) continue; // non sugli incroci
        if (rnd() > 0.55 * smooth(0.25, 0.7, noise(ax / 40 + 9, az / 40))) continue;
        const sd = noise(ax / 30, az / 30 + 5) < 0.5 ? 1 : -1;
        const [x, z] = at(u, (road.w / 2 - 0.15) * sd); // mezzo sul marciapiede, come si fa in paese
        if (!inside(x, z) || water(x, z) || nearBuilding(x, z, 1.2) || onRoad(x, z, 1.1, road)) continue;
        const r = rot + (rnd() < 0.5 ? 0 : Math.PI), mi = pickModel(rnd()), mo = MODELS[mi];
        P.cars.push(x, z, r, Math.floor(rnd() * mo.paints.length), mi);
        const solid = rect(x, z, r, mo.W / 2, mo.L / 2);
        P.solids.push(solid); P.carSolids.push(solid);
      }
      while (benches && nextBench <= along + L) {
        const u = nextBench - along; nextBench += 30 + rnd() * 25;
        if (rnd() > 0.6) continue;
        const sd = rnd() < 0.5 ? 1 : -1;
        const [x, z] = at(u, (road.w / 2 + 0.75) * sd);
        if (!inside(x, z) || water(x, z) || water(x + nx * sd * 1.2, z + nz * sd * 1.2) || nearBuilding(x, z, 1) || onRoad(x, z, 0.8, road)) continue;
        P.benches.push(x, z, Math.atan2(-nx * sd, -nz * sd));
        P.solids.push(low(rect(x, z, Math.atan2(-nx * sd, -nz * sd), 0.95, 0.35), 0.8, true));
        const [bx2, bz2] = at(u + 1.5, (road.w / 2 + 0.5) * sd);
        if (!water(bx2, bz2) && !onRoad(bx2, bz2, 0.4, road)) P.bins.push(bx2, bz2, rot);
      }
      along += L;
    }
  }

  // --- barche ormeggiate lungo le rive ---
  const boatAt = (x: number, z: number, dx: number, dz: number, nx: number, nz: number) => {
    // nx, nz punta verso l'acqua
    const bx = x + nx * 1.7, bz = z + nz * 1.7;
    if (!inside(bx, bz)) return;
    if (!water(bx, bz) || !water(x + nx * 4.5, z + nz * 4.5) || !water(bx + dx * 2.6, bz + dz * 2.6) || !water(bx - dx * 2.6, bz - dz * 2.6)) return;
    if (d.clear?.some((p) => pointInPoly(bx, bz, p))) return; // piscina
    P.boats.push(bx, bz, Math.atan2(dx, dz) + (rnd() < 0.5 ? 0 : Math.PI), Math.floor(rnd() * 4));
  };
  for (const w of d.water) {
    if ('o' in w) {
      const o = w.o;
      for (let a = 0, b = o.length - 2; a < o.length; b = a, a += 2) {
        const ax = o[b], az = o[b + 1], ex = o[a] - ax, ez = o[a + 1] - az, L = Math.hypot(ex, ez);
        if (L < 6) continue;
        const onBorder = (v: number, lo: number) => Math.abs(v - lo) < 0.05 || Math.abs(v - lo - size) < 0.05;
        if ((onBorder(ax, x0) && onBorder(o[a], x0) && Math.abs(ax - o[a]) < 0.05) || (onBorder(az, z0) && onBorder(o[a + 1], z0) && Math.abs(az - o[a + 1]) < 0.05)) continue;
        const dx = ex / L, dz = ez / L;
        for (let u = 4 + rnd() * 6; u < L - 3; u += 7 + rnd() * 10) {
          if (rnd() > 0.5 * smooth(0.3, 0.7, noise(ax / 60 + 3, az / 60))) continue;
          const x = ax + dx * u, z = az + dz * u;
          const side = water(x - dz * 3, z + dx * 3) ? 1 : -1;
          boatAt(x, z, dx, dz, -dz * side, dx * side);
        }
      }
    } else if (w.w >= 6) {
      const p = w.p;
      for (let k = 0; k + 3 < p.length; k += 2) {
        const ax = p[k], az = p[k + 1], ex = p[k + 2] - ax, ez = p[k + 3] - az, L = Math.hypot(ex, ez);
        if (L < 6) continue;
        const dx = ex / L, dz = ez / L;
        for (let u = 3 + rnd() * 6; u < L - 3; u += 8 + rnd() * 12) {
          if (rnd() > 0.45 * smooth(0.3, 0.7, noise(ax / 60 + 3, az / 60))) continue;
          const sd = rnd() < 0.5 ? 1 : -1, nx = -dz * sd, nz = dx * sd;
          const x = ax + dx * u + nx * (w.w / 2), z = az + dz * u + nz * (w.w / 2);
          boatAt(x, z, dx, dz, -nx, -nz);
        }
      }
    }
  }
  return P;
}

function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
  return Math.hypot(x - ax - t * ex, z - az - t * ez);
}

// ---------- modelli ----------
/** prepara una primitiva per l'unione: colore per vertice uniforme, trasformazione */
function part(geo: THREE.BufferGeometry, color: number, m?: THREE.Matrix4) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (m) g.applyMatrix4(m);
  const c = new THREE.Color(color), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { a[3 * k] = c.r; a[3 * k + 1] = c.g; a[3 * k + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
const M = (x: number, y: number, z: number, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(1, 1, 1));
const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts, false)!;

/** texture di un ciuffo di foglie disegnata su canvas (con trasparenza) */
function leafTexture(hue: number) {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const rnd = mulberry(hue * 1000);
  for (let k = 0; k < 520; k++) {
    // foglie più fitte al centro, rade sul bordo: il ciuffo ha un contorno irregolare
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * S * 0.46;
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
    const l = 28 + rnd() * 28 - (r / S) * 16, s = 40 + rnd() * 25;
    g.fillStyle = `hsl(${hue + rnd() * 22 - 11}, ${s}%, ${l}%)`;
    g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI);
    g.beginPath(); g.ellipse(0, 0, 9 + rnd() * 6, 4 + rnd() * 3, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** pezzo di filare: tronchi, pali, fili e foglie disegnati su una striscia trasparente (8 m x 1,9 m) */
function vineTexture() {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!, rnd = mulberry(77);
  g.strokeStyle = '#8a8a84'; g.lineWidth = 2; for (const y of [60, 120]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = '#8d8371'; for (const x of [4, 516]) g.fillRect(x, 0, 11, H);
  g.strokeStyle = '#4b3626'; g.lineCap = 'round'; for (let i = 0; i < 8; i++) { const x = 64 + i * 128; g.lineWidth = 11; g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x + (rnd() - 0.5) * 30, 190, x + 4, 120); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(x - 58, 112); g.lineTo(x + 58, 118); g.stroke(); }
  for (let k = 0; k < 2600; k++) {
    const x = rnd() * W, y = 14 + Math.pow(rnd(), 1.15) * 150 + Math.sin(x / 40) * 8, l = 22 + rnd() * 26, s = 7 + rnd() * 8;
    g.fillStyle = `hsl(${78 + rnd() * 30}, ${42 + rnd() * 24}%, ${l}%)`; for (const X of [x, x - W, x + W]) { g.beginPath(); g.ellipse(X, y, s, s * 0.72, rnd() * 3, 0, 7); g.fill(); }
  }
  for (let k = 0; k < 26; k++) { const x = 20 + rnd() * (W - 40), y = 130 + rnd() * 34; for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#3c2348' : '#573463'; g.beginPath(); g.arc(x + (i % 3) * 6 - 6, y + Math.floor(i / 3) * 6, 4.4, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping;
  return t;
}
/** due strisce appena inclinate e una fascia di foglie sopra: sei triangoli */
function vineGeometry() {
  const q = (lean: number, z: number, h: number, v0: number) => { const p = new THREE.PlaneGeometry(8, h); p.translate(0, h / 2, 0); p.rotateX(lean); p.translate(0, 0, z); const uv = p.getAttribute('uv'); for (let i = 0; i < 4; i++) uv.setY(i, v0 + uv.getY(i) * (1 - v0)); return part(p, 0xffffff); };
  const top = q(Math.PI / 2, -0.3, 0.6, 0.62); top.translate(0, 1.5, 0);
  const geo = merge([q(0.1, -0.06, 1.9, 0), q(-0.1, 0.06, 1.9, 0), top]), nor = geo.getAttribute('normal');
  // luce dall'alto, morbida; più in ombra verso il basso, come le chiome degli alberi
  const py = geo.getAttribute('position'), col = new Float32Array(nor.count * 3);
  for (let i = 0; i < nor.count; i++) { const z = nor.getZ(i) * 0.5; nor.setXYZ(i, 0, 0.87, z); col.fill(0.42 + 0.34 * Math.min(1, py.getY(i) / 1.9), i * 3, i * 3 + 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** chioma fatta di ciuffi di foglie piatti, con normali "a sfera" per una luce morbida e piena */
function canopy(cx: number, cy: number, rx: number, ry: number, rz: number, cards: number, cardSize: number, seed: number) {
  const rnd = mulberry(seed);
  const parts: THREE.BufferGeometry[] = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let k = 0; k < cards; k++) {
    let x, y, z;
    do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; } while (x * x + y * y + z * z > 1);
    const s = cardSize * (0.75 + rnd() * 0.5);
    const g = new THREE.PlaneGeometry(s, s);
    e.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
    g.applyQuaternion(q.setFromEuler(e));
    g.translate(cx + x * rx * 0.75, cy + y * ry * 0.75, z * rz * 0.75);
    parts.push(g);
  }
  const geo = merge(parts.map((p) => p.toNonIndexed()));
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal'), col = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) {
    v.set((pos.getX(k) - cx) / rx, (pos.getY(k) - cy) / ry, pos.getZ(k) / rz);
    const ao = 0.6 + 0.4 * THREE.MathUtils.clamp(v.y * 0.5 + 0.5, 0, 1) * Math.min(1, v.length());
    v.normalize();
    nor.setXYZ(k, v.x, v.y, v.z);
    col[3 * k] = col[3 * k + 1] = col[3 * k + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function trunk(h: number, r0: number, r1: number, branches: number, seed: number) {
  const rnd = mulberry(seed);
  const parts = [part(new THREE.CylinderGeometry(r1, r0, h, 7, 1, true), 0xffffff, M(0, h / 2, 0))];
  for (let k = 0; k < branches; k++) {
    const a = (k / branches) * Math.PI * 2 + rnd(), L = 1.2 + rnd() * 0.8;
    const m = M(0, h * (0.7 + rnd() * 0.25), 0, a, 0.8).multiply(new THREE.Matrix4().makeTranslation(0, L / 2, 0));
    parts.push(part(new THREE.CylinderGeometry(r1 * 0.45, r1 * 0.8, L, 5, 1, true), 0xffffff, m));
  }
  return merge(parts);
}

interface Kind {
  meshes: THREE.InstancedMesh[];
  /** distanza massima a cui si disegna */
  range: number;
  /** proietta ombra anche con ombre "basse" */
  bigShadow?: boolean;
  /** quante voci per istanza nelle liste di Props */
  stride: number;
  list: (p: Props) => number[];
  /** filtro per variante (alberi) */
  variant?: number;
  y?: number;
  scale?: boolean;
  colors?: THREE.Color[];
}

/** disegna le decorazioni dei blocchi caricati vicino al giocatore */
export class PropRenderer {
  readonly root = new THREE.Group();
  private kinds: Kind[] = [];
  private last = new THREE.Vector2(1e9, 1e9);
  private nightMats: THREE.Material[] = [];
  private version = -1;
  private time = { value: 0 };

  constructor() {
    this.root.name = 'decorazioni';
    const bark = new THREE.MeshStandardMaterial({ color: 0x5b4b3d, roughness: 1, vertexColors: true });
    const leaves = (hue: number) => {
      const m = new THREE.MeshStandardMaterial({ map: leafTexture(hue), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, vertexColors: true, alphaToCoverage: true });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = this.time;
        sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
          vec2 ip = instanceMatrix[3].xz;
          float sway = max(position.y - 2.0, 0.0) * 0.035;
          transformed.x += sin(uTime * 1.4 + ip.x * 0.37 + position.y * 0.6) * sway;
          transformed.z += cos(uTime * 1.1 + ip.y * 0.29 + position.x * 0.5) * sway;
          #endif`);
      };
      m.customProgramCacheKey = () => 'foglie';
      return m;
    };
    const green = (h: number, s: number, l: number) => new THREE.Color().setHSL(h, s, l);
    const treeTints = [green(0.2, 0.35, 0.9), green(0.16, 0.4, 0.85), green(0.24, 0.3, 0.92), green(0.13, 0.35, 0.88), green(0.22, 0.25, 0.8)];
    const tree = (v: number, t: THREE.BufferGeometry, c: THREE.BufferGeometry, hue: number, range: number) => {
      this.kind([this.inst(t, bark, true), this.inst(c, leaves(hue), true)], { range, stride: 5, list: (p) => p.trees, variant: v, scale: true, colors: treeTints, bigShadow: true });
    };
    // platano / tiglio: chioma larga e tonda
    tree(0, trunk(4.2, 0.26, 0.17, 4, 1), canopy(0, 5.6, 2.9, 2.4, 2.9, 34, 2.6, 2), 95, 260);
    // pioppo cipressino: stretto e alto
    tree(1, trunk(5.5, 0.2, 0.1, 0, 3), canopy(0, 6.5, 1.25, 5, 1.25, 26, 1.9, 4), 88, 260);
    // pino domestico: tronco alto, chioma a ombrello
    tree(2, trunk(6.5, 0.24, 0.16, 5, 5), canopy(0, 7.4, 3.3, 1.1, 3.3, 30, 2.4, 6), 105, 260);
    // cespugli
    this.kind([this.inst(canopy(0, 0.6, 0.95, 0.7, 0.95, 12, 1.3, 7), leaves(92), false)], { range: 110, stride: 4, list: (p) => p.bushes, scale: true, colors: treeTints });

    const vine = new THREE.MeshStandardMaterial({ map: vineTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, vertexColors: true, alphaToCoverage: true });
    this.kind([this.inst(vineGeometry(), vine, true)], { range: 220, stride: 4, list: (p) => p.vines, scale: true, colors: treeTints });

    const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 });
    // lampione: palo verde scuro con braccio verso la strada
    const pole = 0x2c3530, lamp = merge([
      part(new THREE.CylinderGeometry(0.15, 0.17, 0.5, 8), pole, M(0, 0.25, 0)),
      part(new THREE.CylinderGeometry(0.06, 0.09, 5.4, 8), pole, M(0, 2.7, 0)),
      part(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 6), pole, M(0.55, 5.35, 0, 0, Math.PI / 2 - 0.15)),
      part(new THREE.CylinderGeometry(0.14, 0.24, 0.22, 10), pole, M(1.15, 5.25, 0)),
      part(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10), 0xf2e6c2, M(1.15, 5.13, 0)),
    ]);
    // la lampada (l'unica parte chiara del lampione) si accende col buio; sotto, chiazza di luce e alone
    const lampMat = painted.clone();
    lampMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vColor.r > 0.5) totalEmissiveRadiance += vec3(1.0, 0.66, 0.34) * gtmSky[0].w * 6.0;'); };
    lampMat.customProgramCacheKey = () => 'lampione';
    this.kind([this.inst(lamp, lampMat, true)], { range: 170, stride: 3, list: (p) => p.lamps });
    const spot = new THREE.PlaneGeometry(1, 1);
    this.nightMats = [poolMaterial(), haloMaterial()];
    this.kind([this.inst(spot, this.nightMats[0], false)], { range: 160, stride: 3, list: (p) => p.lamps, y: 0.09 });
    this.kind([this.inst(spot, this.nightMats[1], false)], { range: 160, stride: 3, list: (p) => p.lamps });
    // panchina: assi di legno su gambe di ghisa (guarda verso +Z)
    const wood = 0x8a5a36, iron = 0x26282a, bparts = [] as THREE.BufferGeometry[];
    for (let k = 0; k < 3; k++) bparts.push(part(new THREE.BoxGeometry(1.8, 0.04, 0.12), wood, M(0, 0.45, -0.17 + k * 0.15)));
    for (let k = 0; k < 2; k++) bparts.push(part(new THREE.BoxGeometry(1.8, 0.11, 0.03), wood, M(0, 0.62 + k * 0.16, -0.27)));
    for (const sx of [-0.75, 0.75]) {
      bparts.push(part(new THREE.BoxGeometry(0.06, 0.45, 0.42), iron, M(sx, 0.22, -0.05)));
      bparts.push(part(new THREE.BoxGeometry(0.06, 0.45, 0.05), iron, M(sx, 0.65, -0.28)));
    }
    this.kind([this.inst(merge(bparts), painted, true)], { range: 90, stride: 3, list: (p) => p.benches });
    // cestino
    const bin = merge([
      part(new THREE.CylinderGeometry(0.25, 0.22, 0.75, 10), 0x2f4a36, M(0, 0.5, 0)),
      part(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 10), 0x1e2b22, M(0, 0.88, 0)),
      part(new THREE.CylinderGeometry(0.04, 0.04, 0.95, 6), iron, M(0, 0.47, -0.3)),
    ]);
    this.kind([this.inst(bin, painted, true)], { range: 70, stride: 3, list: (p) => p.bins });
    // distributore automatico (guarda verso +Z): vetrina con lattine e merende, pannello, sportello; di notte la vetrina è accesa
    this.kind([this.inst(vendingGeometry(), lampMat, true)], { range: 90, stride: 3, list: (p) => p.vending });
    // barca da canale (prua verso +Z), colori dello scafo per istanza
    const hull = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
    this.kind([this.inst(boatGeometry(), hull, true)], {
      range: 220, stride: 4, list: (p) => p.boats, y: WATER_Y - 0.12,
      colors: [new THREE.Color(0xffffff), new THREE.Color(0x9fc3e6), new THREE.Color(0xe8d6b0), new THREE.Color(0xc9d9c4)],
    });
  }

  /** auto parcheggiate: un InstancedMesh per modello, colore per istanza dalla tavolozza del modello */
  private carsReady = false;
  loadCars() {
    if (this.carsReady) return;
    this.carsReady = true;
    const mat = carMaterial();
    PARKED.forEach((mo, i) => {
      const inst = this.inst(addLod(shareGeometry(carFull(mo)), 0.13, 'cb', 0.0012), mat, true);
      useLod(inst, 18);
      this.kind([inst], { range: 150, stride: 5, list: (p) => p.cars, variant: i, colors: mo.paints.map((c) => new THREE.Color(c)), bigShadow: true });
    });
    this.setShadows(this.shadowLevel);
    this.version = -1;
  }
  /** rifà le istanze al prossimo update (es. un'auto parcheggiata è stata rubata) */
  invalidate() { this.version = -1; }

  /** ombre delle decorazioni secondo il menu Grafica: alte = tutte, basse = solo alberi e auto */
  setShadows(level: 'off' | 'low' | 'high') {
    this.shadowLevel = level;
    for (const k of this.kinds) for (const m of k.meshes) m.castShadow = level === 'high' || (level === 'low' && !!k.bigShadow);
  }
  private shadowLevel: 'off' | 'low' | 'high' = 'high';

  private inst(geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean) {
    const m = new THREE.InstancedMesh(geo, mat, 16);
    m.count = 0;
    m.castShadow = shadow;
    m.receiveShadow = true;
    this.root.add(m);
    return m;
  }
  private kind(meshes: THREE.InstancedMesh[], k: Omit<Kind, 'meshes'>) { this.kinds.push({ meshes, ...k }); }

  /**
   * Da chiamare ogni frame. Ricostruisce le liste di istanze quando il giocatore si sposta di 12 m
   * o cambiano i blocchi caricati (version).
   */
  update(dt: number, px: number, pz: number, chunks: Iterable<{ props: Props | null }>, version: number, maxRange: number) {
    this.time.value += dt;
    for (const m of this.nightMats) m.visible = skyData[3] > 0;
    if (version === this.version && this.last.distanceToSquared(new THREE.Vector2(px, pz)) < 144) return;
    this.version = version; this.last.set(px, pz);
    const all: Props[] = [];
    for (const c of chunks) if (c.props) all.push(c.props);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const k of this.kinds) {
      const R = Math.min(k.range, maxRange), R2 = R * R;
      let n = 0;
      // conta per dimensionare
      for (const p of all) {
        const l = k.list(p);
        for (let a = 0; a < l.length; a += k.stride) {
          if (k.variant !== undefined && l[a + 4] !== k.variant) continue;
          const dx = l[a] - px, dz = l[a + 1] - pz;
          if (dx * dx + dz * dz < R2) n++;
        }
      }
      for (let mi = 0; mi < k.meshes.length; mi++) {
        let mesh = k.meshes[mi];
        if (mesh.instanceMatrix.count < n) {
          const bigger = new THREE.InstancedMesh(mesh.geometry, mesh.material, Math.ceil(n * 1.5));
          bigger.castShadow = mesh.castShadow; bigger.receiveShadow = true; bigger.frustumCulled = true;
          if (mesh.geometry.userData.lodId) useLod(bigger, 18);
          this.root.remove(mesh); mesh.dispose(); this.root.add(bigger);
          k.meshes[mi] = mesh = bigger;
        }
        let w = 0;
        for (const p of all) {
          const l = k.list(p);
          for (let a = 0; a < l.length; a += k.stride) {
            if (k.variant !== undefined && l[a + 4] !== k.variant) continue;
            const dx = l[a] - px, dz = l[a + 1] - pz;
            if (dx * dx + dz * dz >= R2) continue;
            const s = k.scale ? l[a + 3] : 1;
            m4.compose(pos.set(l[a], k.y ?? 0, l[a + 1]), q.setFromAxisAngle(up, l[a + 2]), sc.set(s, s, s));
            mesh.setMatrixAt(w, m4);
            if (k.colors) {
              const ci = k.stride >= 4 && !k.scale ? l[a + 3] : Math.floor(hash2(l[a], l[a + 1]) * k.colors.length);
              mesh.setColorAt(w, k.colors[ci % k.colors.length]);
            }
            w++;
          }
        }
        mesh.count = w;
        mesh.visible = w > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    }
  }
}

/** distributore automatico: 0,96 x 1,85 x 0,85 m; le parti più chiare di 0,5 nel rosso si accendono col buio (lampMat) */
function vendingGeometry() {
  const b = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => part(new THREE.BoxGeometry(w, h, d), c, M(x, y, z)), out = [b(0.94, 1.8, 0.7, 0, 0.93, -0.04, 0x8a1846), b(0.94, 0.06, 0.66, 0, 0.03, -0.04, 0x1c1d22), b(0.62, 1.28, 0.02, -0.12, 1.08, 0.312, 0x15171c), b(0.2, 0.42, 0.03, 0.34, 1.15, 0.315, 0x2a2d34), b(0.13, 0.08, 0.02, 0.34, 1.28, 0.335, 0x46c8d8), b(0.62, 0.16, 0.03, -0.12, 0.24, 0.315, 0x101114), b(0.8, 0.14, 0.02, 0, 1.76, 0.315, 0xf6ead8)];
  const C = [0xd8342c, 0xf0b52a, 0x3a8a4a, 0x2f6fc0, 0xe8e2d4, 0xe0702a];
  for (let r = 0; r < 4; r++) { out.push(b(0.6, 0.015, 0.05, -0.12, 0.52 + r * 0.31, 0.33, 0x9aa0a8)); for (let i = 0; i < 5; i++) out.push(b(0.075, r < 2 ? 0.16 : 0.2, 0.03, -0.36 + i * 0.12, 0.62 + r * 0.31, 0.335, C[(r * 5 + i * 2) % 6])); }
  for (let i = 0; i < 6; i++) out.push(b(0.03, 0.03, 0.02, 0.3 + (i % 2) * 0.07, 1.0 + Math.floor(i / 2) * 0.06, 0.335, 0xb8bcc4));
  return merge(out);
}

/** scafo di una barca da canale lunga circa 5,5 m: fasce bianche/colorate fuori, legno dentro */
function boatGeometry() {
  const secs = [[-2.6, 0.72, 0.45], [-1.8, 0.86, 0.45], [0, 0.92, 0.42], [1.6, 0.72, 0.48], [2.5, 0.25, 0.62], [2.85, 0.0, 0.72]];
  const pos: number[] = [], col: number[] = [];
  const hullC = [1, 1, 1], stripe = [0.16, 0.2, 0.26], deck = [0.45, 0.31, 0.2], bottom = [0.2, 0.18, 0.17];
  const tri = (a: number[], b: number[], c: number[], k: number[]) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) col.push(...k); };
  const quad = (a: number[], b: number[], c: number[], d: number[], k: number[]) => { tri(a, b, c, k); tri(a, c, d, k); };
  for (let i = 0; i + 1 < secs.length; i++) {
    const [z0, w0, h0] = secs[i], [z1, w1, h1] = secs[i + 1];
    for (const s of [1, -1]) {
      const top0 = [s * w0, h0, z0], top1 = [s * w1, h1, z1];
      const mid0 = [s * w0 * 0.97, h0 - 0.14, z0], mid1 = [s * w1 * 0.97, h1 - 0.14, z1];
      const bot0 = [s * w0 * 0.55, -0.2, z0], bot1 = [s * w1 * 0.55, -0.2, z1];
      const order = (a: number[], b: number[], c: number[], d: number[], k: number[]) => (s > 0 ? quad(a, b, c, d, k) : quad(a, d, c, b, k));
      order(mid0, mid1, top1, top0, stripe);
      order(bot0, bot1, mid1, mid0, hullC);
      // interno (legno), visto dall'alto
      const in0 = [s * w0 * 0.88, h0 - 0.05, z0], in1 = [s * w1 * 0.88, h1 - 0.05, z1], fl0 = [s * w0 * 0.5, 0.05, z0], fl1 = [s * w1 * 0.5, 0.05, z1];
      order(top0, top1, in1, in0, stripe);
      order(in0, in1, fl1, fl0, deck);
    }
    // fondo interno e chiglia
    quad([-secs[i][1] * 0.5, 0.05, z0], [secs[i][1] * 0.5, 0.05, z0], [secs[i + 1][1] * 0.5, 0.05, z1], [-secs[i + 1][1] * 0.5, 0.05, z1], deck);
    quad([-w0 * 0.55, -0.2, z0], [-w1 * 0.55, -0.2, z1], [w1 * 0.55, -0.2, z1], [w0 * 0.55, -0.2, z0], bottom);
  }
  // specchio di poppa
  const [zb, wb, hb] = secs[0];
  quad([-wb * 0.55, -0.2, zb], [wb * 0.55, -0.2, zb], [wb, hb, zb], [-wb, hb, zb], hullC);
  // panca in mezzo
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  const seat = part(new THREE.BoxGeometry(1.6, 0.05, 0.3), 0x6b4a30, M(0, 0.32, 0.2));
  seat.deleteAttribute('uv'); seat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(seat.getAttribute('position').count * 2), 2));
  return merge([g, seat]);
}
