// Immobili in vendita: case, ville, garage e attività (negozi veri, aperti a tutti anche prima di comprarli), tutti edifici veri della mappa. Si comprano dal telefono (ui/phone.ts).
// `room` è l'interno (homes.ts, condiviso da più case), `spots` i posti auto, `b` la pianta (per l'ingresso anche a blocco non caricato).
import type { BuildingData } from './buildings';

export type Room = 'bilocale' | 'casa' | 'attico' | 'dimora' | 'garage';
export interface Estate { id: string; t: 'casa' | 'dimora' | 'garage' | 'attivita'; /** attività: che negozio è, e quanto rende ogni giorno di gioco */ shop?: 'bar' | 'lavanderia' | 'officina'; day?: number; n: string; where: string; price: number; room: Room; spots: number; cx: number; cz: number; x: number; z: number; at?: 1; b: BuildingData }
export const ESTATES: Estate[] = [
  { id: 'centro', t: 'casa', n: 'Bilocale in centro', where: 'Mira, dietro la piazza', price: 18000, room: 'bilocale', spots: 0, cx: 48.1, cz: -57.5, x: 48.2, z: -49.5, b: { p: [54.8,-62,55.2,-50.2,41.2,-48.7,40.3,-60.5,46.1,-60.9,46.4,-57.9,50.7,-58.4,50.3,-61.8], h: 9.7, l: 3, k: 'res', r: '', c: 0 } },
  { id: 'gambarare', t: 'casa', n: 'Casa ai Gambarare', where: 'Gambarare, tra i campi', price: 26000, room: 'bilocale', spots: 0, cx: 1576.3, cz: 1305.6, x: 1575.1, z: 1301.9, b: { p: [1583.1,1307.4,1572,1311,1569.6,1303.7,1580.6,1300.1], h: 6.6, l: 2, k: 'res', r: '', c: 0 } },
  { id: 'taglio', t: 'casa', n: 'Casa a Mira Taglio', where: 'Mira Taglio, vicino al Naviglio', price: 34000, room: 'casa', spots: 0, cx: 660.7, cz: -245.6, x: 654.5, z: -246.5, b: { p: [657.7,-249.4,667.6,-249.3,667.5,-242.1,661.6,-242.2,661.6,-243.5,654.4,-243.6,654.5,-249.4], h: 6.6, l: 2, k: 'res', r: '', c: 0 } },
  { id: 'oriago', t: 'casa', n: 'Attico a Oriago', where: 'Oriago, ultimo piano', price: 58000, room: 'attico', spots: 0, cx: 3445.5, cz: -1646.4, x: 3437.6, z: -1674.2, b: { p: [3444.3,-1676.7,3460.2,-1620.1,3446.6,-1617,3430.8,-1671.7], h: 12.8, l: 4, k: 'res', r: '', c: 0 } },
  { id: 'marghera', t: 'casa', n: 'Attico a Marghera', where: 'Marghera, vista sul porto', price: 75000, room: 'attico', spots: 0, cx: 6664.3, cz: -2562.6, x: 6673.8, z: -2559.7, b: { p: [6677.3,-2571.3,6670.3,-2548.1,6659.8,-2551,6654.7,-2552.6,6657.5,-2561.7,6660.5,-2571.6,6666.3,-2570.4,6667.7,-2574.4], h: 12.8, l: 4, k: 'res', r: '', c: 0 } },
  { id: 'gasparini', t: 'dimora', n: 'Palazzetto Gasparini', where: 'Riviera, verso Dolo', price: 130000, room: 'dimora', spots: 0, cx: -1526.6, cz: 682.8, x: -1524, z: 688, at: 1, b: { p: [-1530.4,691.2,-1517.5,684.8,-1522.7,674.3,-1535.6,680.8], h: 9.7, l: 3, k: 'villa', r: '', c: 0 } },
  { id: 'lanza', t: 'dimora', n: 'Villa Lanza', where: 'Mira Taglio, col giardino', price: 180000, room: 'dimora', spots: 0, cx: 756.6, cz: -174.9, x: 757.2, z: -181.8, at: 1, b: { p: [765,-181.2,749.3,-182.3,748.3,-168.7,764,-167.5], h: 9.7, l: 3, k: 'villa', r: '', c: 0 } },
  { id: 'swift', t: 'dimora', n: 'Villa Swift', where: 'Riviera, col parco davanti', price: 250000, room: 'dimora', spots: 0, cx: -1004.1, cz: 216.1, x: -1004.9, z: 222.8, at: 1, b: { p: [-1011.9,222,-997.8,223.6,-996.3,210.1,-1010.4,208.5], h: 9.7, l: 3, k: 'villa', r: '', c: 0 } },
  { id: 'box2', t: 'garage', n: 'Garage in centro', where: 'Mira, a due passi dalla piazza', price: 9000, room: 'garage', spots: 2, cx: -40.3, cz: -53.1, x: -40.3, z: -55.3, b: { p: [-44.4,-55,-36.2,-55.6,-36.1,-51.2,-44.3,-50.5], h: 3.5, l: 1, k: 'res', r: '', c: 0 } },
  { id: 'box4', t: 'garage', n: 'Garage a Oriago', where: 'Oriago, vicino a Nicolò', price: 24000, room: 'garage', spots: 4, cx: 3104.3, cz: -1744.8, x: 3099.5, z: -1744.4, b: { p: [3101,-1749.6,3113.7,-1751.3,3115.3,-1740.6,3102.3,-1738.7,3102.1,-1740.6,3100.1,-1740.3,3098.9,-1748.6,3101,-1749], h: 6.6, l: 2, k: 'res', r: '', c: 0 } },
  { id: 'box8', t: 'garage', n: 'Rimessa a Malcontenta', where: 'Malcontenta, zona industriale', price: 55000, room: 'garage', spots: 8, cx: 5756.1, cz: -897.8, x: 5749.6, z: -915.6, b: { p: [5743.5,-914.4,5755.8,-916.9,5756.6,-912.9,5760.1,-913.6,5766.7,-881.2,5758.3,-879.6,5757.7,-882.7,5750.3,-881.2], h: 8.5, l: 1, k: 'ind', r: '', c: 0 } },
  { id: 'lavanderia', t: 'attivita', shop: 'lavanderia', day: 1400, n: 'Lavanderia Bollicine', where: 'Mira Taglio, vicino alla riva', price: 20000, room: 'garage', spots: 0, cx: 600, cz: -266.7, x: 589.5, z: -265.4, b: { p: [594.3,-269.8,607.8,-271.4,608.3,-266.5,608.8,-261.9,607.3,-261.8,590.1,-259.9,588.9,-270.8,594.2,-271.4], h: 6.6, l: 2, k: 'res', r: '', c: 0 } },
  { id: 'bar', t: 'attivita', shop: 'bar', day: 2600, n: 'Bar Al Traghetto', where: 'Mira, a due strade dalla piazza', price: 36000, room: 'garage', spots: 0, cx: -210.6, cz: 151.8, x: -212.3, z: 159.1, b: { p: [-215.3,143.1,-202.4,146.2,-205.8,160.6,-218.8,157.5], h: 6.6, l: 2, k: 'res', r: '', c: 0 } },
  { id: 'officina', t: 'attivita', shop: 'officina', day: 5200, n: 'Officina Tre Ponti', where: 'Borbiago, sulla strada per Oriago', price: 70000, room: 'garage', spots: 0, cx: 2350.7, cz: -2437.3, x: 2347.2, z: -2441.9, b: { p: [2344.4,-2430.4,2341,-2439.7,2353.4,-2444.1,2354.5,-2440.9,2356.7,-2434.9,2354.1,-2434], h: 6.6, l: 2, k: 'res', r: '', c: 0 } },
];
export const estateById = (id?: string | null) => ESTATES.find((e) => e.id === id);

/** immobili comprati e casa in cui ci si risveglia ('' = da Nicolò) */
export class Estates {
  own = new Set<string>();
  live = '';
  constructor() {
    try {
      const d = JSON.parse(localStorage.getItem('gtm-case') || '{}') as { own?: string[]; live?: string };
      for (const id of d.own ?? []) if (estateById(id)) this.own.add(id);
      if (d.live && this.own.has(d.live)) this.live = d.live;
    } catch { /* salvataggio rovinato: si riparte senza */ }
  }
  private save() { localStorage.setItem('gtm-case', JSON.stringify({ own: [...this.own], live: this.live })); }
  has(id?: string) { return !!id && this.own.has(id); }
  add(id: string) { this.own.add(id); this.save(); }
  moveIn(id: string) { this.live = id; this.save(); }
  /** garage comprati */
  get garages() { return ESTATES.filter((e) => e.spots && this.own.has(e.id)); }
}
