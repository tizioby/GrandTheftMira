// Posti fissi della storia: l'appartamento di Nicolò Cozzi (dove vive Santiago) e la sua officina a Oriago.
// Sono due edifici veri della mappa: a caricamento gli si dà un ingresso come ai negozi (porta e insegna).
import { shopDoor, type BuildingData } from './buildings';

export interface Place { t: 'casa' | 'officina'; n: string; /** centro dell'edificio */ cx: number; cz: number; /** punto della porta */ x: number; z: number }
export const HOME: Place = { t: 'casa', n: 'Casa di Nicolò', cx: 3063.7, cz: -1650.9, x: 3049.4, z: -1672.4 };
export const GARAGE: Place = { t: 'officina', n: 'Officina Cozzi', cx: 3071.6, cz: -1691.3, x: 3069.2, z: -1697.3 };
export const PLACES = [HOME, GARAGE];
const POLY: Record<string, BuildingData> = {
  casa: { p: [3053, -1674.8, 3069.4, -1649.5, 3070.5, -1650.1, 3076.8, -1640.5, 3075.4, -1639.6, 3077.7, -1636.1, 3072.3, -1632.7, 3061.9, -1648.9, 3059.2, -1647.2, 3050.7, -1660.2, 3051.6, -1660.8, 3045.7, -1670], h: 12.8, l: 4, k: 'res', r: '', c: 0 },
  officina: { p: [3056, -1692.1, 3082.4, -1702.5, 3087.2, -1690.6, 3060.8, -1680.2], h: 7.2, l: 1, k: 'ind', r: '', c: 0 },
};
/** ingresso del posto anche se il suo blocco non è caricato (per il risveglio a casa) */
export function placeDoor(p: Place) { return shopDoor({ ...POLY[p.t], s: { t: p.t, n: p.n, x: p.x, z: p.z } })!; }

/** mette l'ingresso agli edifici dei posti fissi (una volta per blocco caricato) */
export function tagPlaces(list: BuildingData[]) {
  for (const b of list) {
    let cx = 0, cz = 0;
    for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; }
    cx /= b.p.length / 2; cz /= b.p.length / 2;
    for (const p of PLACES) if (Math.hypot(cx - p.cx, cz - p.cz) < 1.5) b.s = { t: p.t, n: p.n, x: p.x, z: p.z };
  }
}
