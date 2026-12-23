// A che punto è la storia: missioni finite (sbloccano i contatti del telefono) e ore di gioco passate in tutto.
// Il motore delle missioni chiamerà `finish`. Salvataggio in `gtm-storia`.
const KEY = 'gtm-storia';
/** soffiata dell'informatore: per un giorno quel posto rende di più */
export interface Tip { n: string; t: string; x: number; z: number; until: number }
export const TIP_BONUS = 1.4;

/** minuti veri fra una missione e la successiva dello stesso personaggio */
export const REST_MIN = 10;

export class Story {
  /** personaggio → quando è finita la sua ultima missione (ms) */
  private last: Record<string, number> = {};
  done: string[] = [];
  /** ore di gioco passate dall'inizio della partita (l'orologio del cielo riparte ogni giorno, questo no) */
  now = 0;
  /** avvocato: ora dell'ultima telefonata, e tutela già pagata per il prossimo arresto */
  lawyerAt = -99;
  shield = false;
  tip: Tip | null = null;
  private hour = -1;
  private saved = 0;
  constructor() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Pick<Story, 'done' | 'now' | 'lawyerAt' | 'shield' | 'tip'>> & { last?: Record<string, number> };
      if (Array.isArray(d.done)) this.done = d.done;
      if (typeof d.now === 'number') this.now = this.saved = d.now;
      if (typeof d.lawyerAt === 'number') this.lawyerAt = d.lawyerAt;
      if (d.last && typeof d.last === 'object') this.last = d.last;
      this.shield = !!d.shield; this.tip = d.tip ?? null;
    } catch { /* salvataggio rovinato: storia da capo */ }
  }
  save() { this.saved = this.now; localStorage.setItem(KEY, JSON.stringify({ done: this.done, now: Math.round(this.now * 100) / 100, lawyerAt: this.lawyerAt, shield: this.shield, tip: this.tip, last: this.last })); }
  /** quanto rende il posto in (x, z): di più se è quello della soffiata */
  bonus(x: number, z: number) { return this.tip && Math.hypot(this.tip.x - x, this.tip.z - z) < 8 ? TIP_BONUS : 1; }
  has(id?: string) { return !id || this.done.includes(id); }
  /** `by` = chi l'ha data: per REST_MIN minuti non ne dà altre */
  finish(id: string, by?: string) { if (!this.done.includes(id)) this.done.push(id); if (by) this.last[by] = Date.now(); this.save(); }
  /** ha riposato abbastanza? (orologio spostato all'indietro: non si resta bloccati) */
  rested(by: string) { return Math.abs(Date.now() - (this.last[by] ?? 0)) >= REST_MIN * 60000; }
  /** ora del cielo adesso; anche i salti in avanti (una notte in cella) contano */
  tick(hour: number) {
    if (this.hour >= 0) this.now += (hour - this.hour + 24) % 24;
    this.hour = hour;
    if (this.tip && this.now > this.tip.until) { this.tip = null; this.save(); }
    if (this.now - this.saved > 0.25) this.save();
  }
}
