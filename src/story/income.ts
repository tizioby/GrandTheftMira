// Incassi delle attività comprate: ognuna paga ogni 24 ore di gioco, contate dall'acquisto. Salvataggio in `gtm-attivita`.
import { ESTATES, type Estate, type Estates } from '../world/estate';

const KEY = 'gtm-attivita', DAY = 24;

export class Income {
  /** ora (di Story.now) del prossimo incasso */
  private next: Record<string, number> = {};
  constructor(private estates: Estates) {
    try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); if (d && typeof d === 'object') this.next = d; } catch { /* salvataggio rovinato: si riparte da oggi */ }
  }
  private save() { localStorage.setItem(KEY, JSON.stringify(this.next)); }
  /** ore al prossimo incasso */
  left(id: string, now: number) { return Math.max(0, (this.next[id] ?? now + DAY) - now); }
  /** ogni fotogramma: pay viene chiamato per ogni incasso maturato */
  update(now: number, pay: (e: Estate, n: number) => void) {
    for (const e of ESTATES) {
      if (!e.day || !this.estates.has(e.id)) continue;
      const t = this.next[e.id];
      if (typeof t !== 'number' || t > now + DAY) { this.next[e.id] = now + DAY; this.save(); continue; }
      if (now < t) continue;
      this.next[e.id] = t + DAY > now ? t + DAY : now + DAY; this.save();
      pay(e, e.day);
    }
  }
}
