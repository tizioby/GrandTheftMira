// Dati dei servizi (benzinai, scatoloni commerciali, mercato): li usano sia tools/services.ts sia il gioco, quindi qui niente import.
/** nomi inventati al posto dei marchi delle grandi catene */
export const BRANDS: Record<string, string> = {
  'Burger King': 'Burger Doge', Lidl: 'Conveniente', ALDI: 'Superbrenta', Pam: 'Mercatone Pavan', "In's Mercato": 'Merca Riviera', Despar: 'La Dispensa', Coop: 'Spesa Mirasole', 'Conad City': 'Spesa Vittoria',
  Crai: 'Bottega Crema', 'Maxì': 'Massimo Spesa', Euronics: 'Elettrolandia', Arcaplanet: 'Zampe e Code', METRO: 'Ingrosso Laguna', 'Leroy Merlin': 'Casa Fai', 'Poltronesofà': 'Divani Doc', Primark: 'Primavera',
  'Foot Locker': 'Scarpiera', Clayton: 'Claudio', Guess: 'Indovina', Napapijri: 'Polo Nord', Zara: 'Zora', Timberland: 'Boscaiolo', 'Calvin Klein': 'Calvino', Gutteridge: 'Sartoria Guterri', 'Antony Morato': 'Antonio M.',
  'The North Face': 'Parete Nord', 'North Sails': 'Vele Adriatiche', 'Scarpe&Scarpe': 'Scarpe a Go Go', 'Piazza Italia': 'Piazza Grande', "Victoria's Secret": 'Segreti', Tezenis: 'Intimo Tea', Imperial: 'Impero', Desigual: 'Diversa',
  "Levi's": 'Jeans Leoni', 'AW LAB': 'Sneaker Lab', Bata: 'Bottega Scarpe', Thun: 'Angioletti', Kasanova: 'Casa Nuova', 'Outlet Terranova': 'Outlet Terraferma', Brugi: 'Bruma', 'Lama Optical': 'Ottica Lama', Iperlando: 'Iper Orlando', 'Euro Surgelati Italia': 'Surgelati Polo',
};

export interface Box { /** primo vertice dell'edificio */ v: [number, number]; h: number; /** muro, fascia, pannelli */ c: [number, number, number]; /** insegne grandi: testo, estremi sinistro e destro della facciata, posizione lungo (0-1), larghezza, portale vetrato */ signs: [string, number, number, number, number, number, number, boolean?][] }
/** supermercati e centri commerciali */
export const BOXES: Box[] = [
  { v: [4267.6, -2259.7], h: 8, c: [0xe9e7df, 0xb8342c, 0xd9d6cc], signs: [] },
  { v: [4022, -3056.5], h: 8, c: [0xe6e9ec, 0x1f4f9a, 0xf0c63a], signs: [] },
  { v: [1428.4, -857.9], h: 7, c: [0xeceae2, 0x2f8a4c, 0xdfe6d4], signs: [] },
  { v: [3827.4, 1064.3], h: 9, c: [0xd9d7d0, 0x31506e, 0xb9c4cc], signs: [['PARCO BRENTA', 3629.9, 1367.3, 3915.2, 1108.3, 0.66, 13], ['PARCO BRENTA', 3629.9, 1367.3, 3915.2, 1108.3, 0.16, 13]] },
  { v: [3921.6, 1097.3], h: 8, c: [0xe2ddd0, 0xc46a2a, 0xd2c3a4], signs: [] },
  { v: [7052.6, -2983.4], h: 12, c: [0xe8e5dd, 0x8a2f3c, 0xc9b48a], signs: [['GALLERIA SERENISSIMA', 6981.5, -2891.2, 6959, -2738.3, 0.84, 15, true], ['GALLERIA SERENISSIMA', 7096.2, -2707.1, 7072.2, -2954.4, 0.11, 15, true]] },
  { v: [7141, -2916.4], h: 9, c: [0xe8e5dd, 0x8a2f3c, 0xc9b48a], signs: [] },
  { v: [6970.6, -3636.1], h: 9, c: [0xe4e6e4, 0x2a7f86, 0xc4d8d6], signs: [['IPER LAGUNA', 7103.4, -3617.8, 7095.1, -3717, 0.22, 11]] },
  { v: [6868.8, -2378.3], h: 9, c: [0xdfe2e6, 0x20386e, 0xe8c63c], signs: [] },
  { v: [6768.9, -2723.6], h: 9, c: [0xe7e7e0, 0x4d8a34, 0xcfdcbc], signs: [] },
  { v: [478.5, -410.1], h: 7.5, c: [0xe8d9bd, 0xa5532f, 0xd9c19a], signs: [['CENTRO MIRASOLE', 485, -418.3, 494.6, -493.3, 0.5, 11]] },
  { v: [805.7, 93.1], h: 7.5, c: [0xe6dcc8, 0x3d6b57, 0xcfd8c6], signs: [['CENTRO VITTORIA', 754.6, 97.5, 805.7, 93.1, 0.5, 11]] },
];

export interface Station { n: string; /** centro, verso, misure della pensilina */ x: number; z: number; a: number; w: number; d: number; c: [number, number]; /** isole delle pompe: x, z locali, girata di 90 gradi? */ is: [number, number, number][]; /** totem dei prezzi: x, z del mondo, verso */ tot: [number, number, number]; price: [string, string]; /** edifici della mappa tolti (primo vertice) */ out: [number, number][]; /** chiosco col bar: primo vertice e punto della porta */ shop: [number, number, number, number] }
export const STATIONS: Station[] = [
  { n: 'BRENTA PETROLI', x: -1229.9, z: -3601.8, a: -0.26, w: 19, d: 11.2, c: [0x1f7a4a, 0xf2c832], is: [[4.2, 0, 1]], tot: [-1214, -3586, 1.3], price: ['BENZINA 1,789', 'GASOLIO 1,699'], out: [[-1219.3, -3604.8]], shop: [-1246, -3611.9, -1239.1, -3604.2] },
  { n: 'DOGE', x: -2041, z: 5504.4, a: 1.42, w: 13, d: 8.4, c: [0xa82430, 0xe7c15a], is: [[0, 0.9, 0]], tot: [-2036, 5517.5, 1.42], price: ['BENZINA 1,774', 'GASOLIO 1,689'], out: [[-2044.3, 5499.4]], shop: [-2051.4, 5508.3, -2050.8, 5504.2] },
  { n: 'LAGUNA OIL', x: 2374.7, z: 1479.1, a: -0.32, w: 9, d: 9, c: [0x1c5fa0, 0xf0f2f4], is: [[0, 0, 0]], tot: [2366.5, 1466, 1.6], price: ['BENZINA 1,799', 'GASOLIO 1,709'], out: [[2372.4, 1474.2], [2389.5, 1468.6]], shop: [2391.4, 1482, 2388.7, 1488.9] },
  { n: 'ROMEA GAS', x: 4706, z: 500.2, a: -0.78, w: 14, d: 10, c: [0xd9711c, 0x2b2e33], is: [[-3.6, 0, 1], [3.6, 0, 1]], tot: [4693, 497, 0.8], price: ['BENZINA 1,769', 'METANO 1,399'], out: [[4712.1, 490.2], [4722.9, 480.5]], shop: [4719.3, 497.8, 4715, 493.2] },
];

/** banchi del mercato di Oriago: x, z, verso in cui guardano, merce (0 frutta, 1 verdura, 2 fiori, 3 pane e formaggi, 4 vestiti) */
const row = (x: number, z: number, n: number, flip: boolean, g: number[]): [number, number, number, number][] => Array.from({ length: n }, (_, i) => [x + i * 3.86, z - i * 1.13, 0.284 + (flip ? Math.PI : 0), g[i % g.length]]);
export const STALLS = [...row(3051.6, -1454.6, 6, true, [0, 3, 4, 1, 2, 0]), ...row(3057.6, -1462, 4, false, [1, 4, 0, 3]), ...row(3060.6, -1468.5, 3, true, [2, 4, 1])];

/** parcheggi: facciata del supermercato (sinistra, destra per chi la guarda), distanza delle file dal muro, profondità da asfaltare */
export const LOTS: { f: [number, number, number, number]; rows: number[]; d: number; off: number }[] = [
  { f: [4267.6, -2259.7, 4322.2, -2245.6], rows: [8.6, 19.4], d: 20, off: 0 },
  { f: [4041.6, -3050.8, 4055.5, -3099.2], rows: [14.2], d: 17, off: 0 },
];
/** grandi parcheggi coi corridoi già sulla mappa: riquadri */
export const AISLES: [number, number, number, number][] = [[3640, 1080, 3965, 1370], [6880, -2965, 6962, -2760], [7100, -3790, 7200, -3600], [6860, -2600, 6960, -2380]];
