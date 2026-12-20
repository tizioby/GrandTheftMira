// Vista e rumore: chi si accorge di Santiago, e quanto in fretta. In piedi lo si vede da lontano; accovacciato a metà
// distanza, quasi mai da dietro, e muretti, banconi e auto lo nascondono. Chi corre si sente anche alle spalle.
import { pointInPoly } from '../world/geo';
import { isSeeThrough, segmentHitsPoly, type Collider } from '../world/collide';

/** come si muove chi va notato */
export interface Sneak { /** accovacciato */ low: boolean; speed: number }

const near: number[][] = [];
/** lato più corto di un ostacolo: dietro un palo non ci si nasconde */
const slim = (p: number[]) => {
  let m = 0;
  for (let i = 2; i < p.length; i += 2) m = Math.max(m, Math.hypot(p[i] - p[0], p[i + 1] - p[1]));
  return m < 0.55;
};
/** c'è qualcosa in mezzo? I muri coprono sempre; accovacciati anche ciò che supera gli 80 cm (skip: l'auto da cui si guarda) */
export function hidden(w: Collider, ax: number, az: number, bx: number, bz: number, y = 0, low = false, skip?: number[]) {
  const d = Math.hypot(bx - ax, bz - az), x = (ax + bx) / 2, z = (az + bz) / 2;
  const list = low ? w.obstaclesNear(x, z, d / 2 + 1, near, y) : w.buildingsNear(x, z, d / 2 + 1, near, y);
  return list.some((p) => {
    if (p === skip || (w.topOf?.(p) ?? Infinity) <= (low ? 0.8 : 1.3)) return false;
    if (low && (isSeeThrough(p) || slim(p) || pointInPoly(ax, az, p))) return false;
    return segmentHitsPoly(ax, az, bx, bz, p) < 1;
  });
}
/** quanto si nota Santiago (0 = per niente, 1 = normale, di più da vicino) da chi sta in (x, z) girato verso heading.
 *  range: fin dove lo vede in piedi; back: fin dove lo sente alle spalle mentre cammina */
export function noticing(w: Collider, x: number, z: number, heading: number, tx: number, tz: number, s: Sneak, range: number, back: number, y = 0, skip?: number[]) {
  const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 0.01, front = (dx * Math.sin(heading) + dz * Math.cos(heading)) / d > 0.4;
  const R = front ? (s.low ? range * 0.5 : range) : s.low ? back * 0.4 : s.speed > 4.5 ? Math.max(back, 6) : back;
  if (d > R || hidden(w, x, z, tx, tz, y, s.low, skip)) return 0;
  return 0.6 + 0.9 * (1 - d / R);
}
