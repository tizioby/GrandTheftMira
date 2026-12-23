// Posti fissi della storia: l'appartamento di Nicolò Cozzi (dove vive Santiago) e la sua officina a Oriago.
// Sono edifici veri della mappa: a caricamento gli si dà un ingresso come ai negozi (porta e insegna).
// Ci sono anche gli ingressi degli interni grandi (rooms.ts): Villa Widmann, un capannone di Marghera, i due portali della galleria.
import { shopDoor, type BuildingData } from './buildings';
import { ESTATES } from './estate';

export interface Place { t: 'casa' | 'officina' | 'caserma' | 'villa' | 'capannone' | 'galleria' | 'municipio' | 'chiesa' | 'salute' | 'fabbrica' | 'dimora' | 'garage' | 'bar' | 'lavanderia'; n: string; /** immobile in vendita, e la sua pianta */ id?: string; b?: BuildingData; /** centro dell'edificio */ cx: number; cz: number; /** punto della porta */ x: number; z: number; /** porta esattamente lì */ at?: 1 }
export const HOME: Place = { t: 'casa', n: 'Casa di Nicolò', cx: 3063.7, cz: -1650.9, x: 3049.4, z: -1672.4 };
export const GARAGE: Place = { t: 'officina', n: 'Officina Cozzi', cx: 3071.6, cz: -1691.3, x: 3069.2, z: -1697.3 };
/** caserma della polizia (posto inventato, in un edificio vicino alla piazza): da qui si esce dopo un arresto */
export const STATION: Place = { t: 'caserma', n: 'Polizia', cx: 85.1, cz: 8.8, x: 83.6, z: 4.7 };
/** portone della villa, in mezzo alla facciata */
export const VILLA: Place = { t: 'villa', n: 'Villa Widmann', cx: 1768.2, cz: -967.6, x: 1767.4, z: -974.3, at: 1 };
export const WAREHOUSE: Place = { t: 'capannone', n: 'Trasporti Laguna', cx: 6966.8, cz: -753.3, x: 6993.2, z: -756.5, at: 1 };
/** i due portali vetrati della Galleria Serenissima: si entra da uno e si può uscire dall'altro */
export const MALL: Place[] = [[6962.6, -2762.8], [7093.6, -2734.3]].map(([x, z]) => ({ t: 'galleria', n: 'Galleria Serenissima', cx: 7016.5, cz: -2835.3, x, z, at: 1 }));
/** portico del municipio, portale della chiesa, pensilina della Casa della salute, portone della fabbrica */
export const HALL: Place = { t: 'municipio', n: 'Municipio di Mira', cx: 18.6, cz: 49.7, x: 16.36, z: 44.19, at: 1 };
export const NICOLO: Place = { t: 'chiesa', n: 'Chiesa di San Nicolò', cx: 700.5, cz: -149.3, x: 701.6, z: -148.3, at: 1 };
export const CLINIC: Place = { t: 'salute', n: 'Casa della salute', cx: 350.9, cz: -242.2, x: 365.9, z: -236.2, at: 1 };
export const FACTORY: Place = { t: 'fabbrica', n: 'Brentol', cx: 528.8, cz: 207.3, x: 513.4, z: 134, at: 1 };
export const PLACES: Place[] = [...ESTATES.map((e): Place => (e.t === 'attivita' ? { t: e.shop!, n: e.n, cx: e.cx, cz: e.cz, x: e.x, z: e.z } : (e as Place))), HOME, GARAGE, STATION, VILLA, WAREHOUSE, ...MALL, HALL, NICOLO, CLINIC, FACTORY];
const POLY: Record<string, BuildingData> = {
  casa: { p: [3053, -1674.8, 3069.4, -1649.5, 3070.5, -1650.1, 3076.8, -1640.5, 3075.4, -1639.6, 3077.7, -1636.1, 3072.3, -1632.7, 3061.9, -1648.9, 3059.2, -1647.2, 3050.7, -1660.2, 3051.6, -1660.8, 3045.7, -1670], h: 12.8, l: 4, k: 'res', r: '', c: 0 },
  officina: { p: [3056, -1692.1, 3082.4, -1702.5, 3087.2, -1690.6, 3060.8, -1680.2], h: 7.2, l: 1, k: 'ind', r: '', c: 0 },
  caserma: { p: [73.1, 5.9, 94.1, 3.5, 94.1, 4.6, 94.6, 8.3, 95.1, 13.2, 72.7, 15.7, 72.1, 10.3], h: 9.7, l: 3, k: 'res', r: 'hip', c: 708 },
  salute: { p: [335.7, -251, 349.8, -250.9, 351.6, -249.6, 379.3, -248.5, 379.5, -235.5, 352.2, -237, 352.1, -231, 336.7, -231.6, 336.5, -242.7, 335.4, -243.9], h: 9.7, l: 3, k: 'res', r: 'hip', c: 235 },
};
/** ingresso del posto anche se il suo blocco non è caricato (per i cambi di scena) */
export function placeDoor(p: Place) { return shopDoor({ ...(p.b ?? POLY[p.t]), s: { t: p.t, n: p.n, x: p.x, z: p.z, ...(p.at ? { at: p.at } : {}), ...(p.id ? { e: p.id } : {}) } })!; }

/** mette l'ingresso agli edifici dei posti fissi (una volta per blocco caricato) */
export function tagPlaces(list: BuildingData[]) {
  for (const b of list) {
    let cx = 0, cz = 0;
    for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; }
    cx /= b.p.length / 2; cz /= b.p.length / 2;
    for (const p of PLACES) if (Math.hypot(cx - p.cx, cz - p.cz) < 1.5) {
      const s = { t: p.t, n: p.n, x: p.x, z: p.z, ...(p.at ? { at: p.at } : {}), ...(p.id ? { e: p.id } : {}) };
      if (b.s && b.s.t !== p.t) b.ss = [...(b.ss ?? []).filter((q) => q.t !== p.t || q.x !== p.x), s]; else b.s = s;
    }
  }
}
