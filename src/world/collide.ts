// Collisioni 2D (pianta): cerchio contro poligoni degli edifici. Mira è piatta, basta il piano.
import { pointInPoly } from './geo';

const TOPS = new WeakMap<number[], number>(), SEE = new WeakSet<number[]>();
/** ostacolo basso all'aperto: altezza in metri (si scavalca, e accovacciati ci si ripara dietro); see: ringhiere e reti, non riparano */
export function low(p: number[], h: number, see = false) { TOPS.set(p, h); if (see) SEE.add(p); return p; }
export const heightOf = (p: number[]) => TOPS.get(p) ?? Infinity;
export const isSeeThrough = (p: number[]) => SEE.has(p);

/** spinge il cerchio (x, z, r) fuori dai poligoni; restituisce la posizione corretta e la normale d'urto */
export function resolveCircle(x: number, z: number, r: number, polys: number[][]) {
  let hit = false, nx = 0, nz = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (const p of polys) {
      const inside = pointInPoly(x, z, p);
      let best = Infinity, bx = 0, bz = 0;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const ax = p[j], az = p[j + 1], ex = p[i] - ax, ez = p[i + 1] - az;
        const l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
        const cx = ax + t * ex, cz = az + t * ez;
        const d = Math.hypot(x - cx, z - cz);
        if (d < best) { best = d; bx = cx; bz = cz; }
      }
      if (!inside && best >= r) continue;
      let dx = x - bx, dz = z - bz;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      if (inside) { dx = -dx; dz = -dz; }
      const push = inside ? best + r : r - best;
      x += dx * push; z += dz * push;
      nx = dx; nz = dz; hit = true;
    }
  }
  return { x, z, hit, nx, nz };
}

/** vero se il segmento a→b attraversa un poligono (per accorciare la telecamera) */
export function segmentHitsPoly(ax: number, az: number, bx: number, bz: number, p: number[]) {
  let tMin = Infinity;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const cx = p[j], cz = p[j + 1], dx = p[i] - cx, dz = p[i + 1] - cz;
    const ex = bx - ax, ez = bz - az;
    const den = ex * dz - ez * dx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((cx - ax) * dz - (cz - az) * dx) / den;
    const u = ((cx - ax) * ez - (cz - az) * ex) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) tMin = Math.min(tMin, t);
  }
  return tMin;
}

/** ciò che serve al personaggio e alla telecamera per muoversi: la città o l'interno di un negozio */
export interface Collider {
  /** y: quota dei piedi di chi chiede (interni a più piani: solo gli ostacoli di quel piano) */
  buildingsNear(x: number, z: number, r: number, out?: number[][], y?: number): number[][];
  /** edifici più ostacoli piccoli (alberi, pali, auto parcheggiate): per chi si muove */
  obstaclesNear(x: number, z: number, r: number, out?: number[][], y?: number): number[][];
  /** altezza di un ostacolo basso (tavoli, banconi): telecamera e proiettili ci passano sopra; senza, è alto fino al cielo */
  topOf?(p: number[]): number;
  /** falso per i banconi che sopra hanno un vetro o una vetrina: non si scavalcano */
  climbable?(p: number[]): boolean;
  /** quota del piano su cui sta l'ostacolo (topOf si conta da lì) */
  levelOf?(p: number[]): number;
  /** quota del pavimento sotto chi sta a quota y: scale, ballatoi */
  groundAt?(x: number, z: number, y: number): number;
  /** quota massima della telecamera in quel punto */
  ceilingAt?(x: number, z: number, y: number): number;
  /** muro sopra le porte: sagoma e quota da cui comincia */
  lintels?: [number[], number][];
  /** stanze grandi: prossimo punto per andare da `from` a (x, z) girando attorno ai muri */
  toward?(from: { x: number; y: number; z: number }, x: number, z: number, y: number): { x: number; z: number } | null;
  isWater(x: number, z: number): boolean;
  /** bordo della mappa (muro invisibile): [x min, z min, x max, z max] */
  readonly bounds: readonly [number, number, number, number];
  readonly waterLevel: number;
  /** altezza massima della telecamera (soffitto), se c'è */
  readonly ceiling?: number;
}
