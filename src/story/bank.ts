// Banca del telefono: movimenti (ogni entrata e uscita passa da Santiago.addMoney) e debito col Guapo, pagabile a rate.
export const DEBT = 80000;
export interface Move { w: string; n: number; h: number }
const KEEP = 40;

export class Bank {
  debt = DEBT;
  moves: Move[] = [];
  private last = 0;
  constructor() {
    try {
      const d = JSON.parse(localStorage.getItem('gtm-banca') || '{}') as { debt?: number; moves?: Move[] };
      if (typeof d.debt === 'number') this.debt = Math.min(DEBT, Math.max(0, d.debt));
      if (Array.isArray(d.moves)) this.moves = d.moves.slice(0, KEEP);
    } catch { /* salvataggio rovinato: si riparte dal debito intero */ }
  }
  private save() { localStorage.setItem('gtm-banca', JSON.stringify({ debt: this.debt, moves: this.moves })); }
  /** annota un movimento; quelli uguali di seguito (gioielli, mazzette) si sommano in una riga */
  log(n: number, why: string, hour: number) {
    if (!n) return;
    const m = this.moves[0], now = performance.now();
    if (m && m.w === why && Math.sign(m.n) === Math.sign(n) && now - this.last < 60000) { m.n += n; m.h = hour; }
    else { this.moves.unshift({ w: why, n, h: hour }); this.moves.length = Math.min(KEEP, this.moves.length); }
    this.last = now; this.save();
  }
  /** toglie una rata dal debito (i soldi li scala chi chiama) */
  payDebt(n: number) { this.debt = Math.max(0, this.debt - n); this.save(); }
}
