// Prezzi della concessionaria, tarati sugli incassi: una cassa rende 150-1.500 €, un caveau da 4.000 €, il debito è 80.000 €.
export const PRICES: Record<string, number> = {
  grillo: 1500, pulce: 1800, 'pulce-x': 2200, gemma: 2600, trattore: 3200, onda: 3600, rondine: 3900, vento: 4200, corsa: 5200, nido: 4400, tribu: 5400,
  mulo: 5000, facchino: 4600, viaggio: 5000, sirio: 5400, carovana: 6200, console: 7000, volpe: 6800, aurea: 8500, lince: 9000, lampo: 11000, orso: 12000,
  prefetto: 14000, doge: 18000, lupo: 21000, stella: 24000, saetta: 32000, fulmine: 45000, nove: 62000, corsara: 95000, uragano: 98000,
};
/** colore in vetrina: ogni modello il suo, così nell'elenco non sono tutte bianche */
export const shownPaint = (m: { id: string; paints: number[] }) => m.paints[(m.id.length * 7 + m.id.charCodeAt(1)) % m.paints.length];
