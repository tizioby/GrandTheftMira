// Record della partita, mostrati dal telefono. Salvataggio in `gtm-record` (quelli sportivi sono in `gtm-sport`, play.ts).
const KEY = 'gtm-record';
const ZERO = { time: 0, walk: 0, drive: 0, top: 0, stolen: 0, shops: 0, banks: 0, jewels: 0, loot: 0, best: 0, stars: 0, escapes: 0, arrests: 0, deaths: 0, rides: 0 };
export type Stats = typeof ZERO;

export class Records {
  s: Stats = { ...ZERO };
  /** bottino del colpo in corso */
  private haul = 0;
  private t = 0;
  private last: { x: number; z: number } | null = null;
  constructor() {
    try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of Object.keys(ZERO) as (keyof Stats)[]) if (typeof d[k] === 'number') this.s[k] = d[k]; } catch { /* salvataggio rovinato: record da capo */ }
    addEventListener('pagehide', () => this.save());
  }
  private save() { localStorage.setItem(KEY, JSON.stringify(this.s)); }
  add(k: keyof Stats, n = 1) { this.s[k] += n; this.save(); }
  /** ogni fotogramma di gioco; how: come si sposta (null: dentro, o portato da altri) */
  update(dt: number, p: { x: number; z: number }, how: 'walk' | 'drive' | null, speed: number, stars: number) {
    const S = this.s;
    S.time += dt; S.stars = Math.max(S.stars, stars);
    if (how && this.last) {
      const d = Math.hypot(p.x - this.last.x, p.z - this.last.z);
      if (d < 8) S[how] += d; // i teletrasporti non contano
      if (how === 'drive') S.top = Math.max(S.top, Math.abs(speed) * 3.6);
    }
    this.last = how ? { x: p.x, z: p.z } : null;
    if ((this.t += dt) > 10) { this.t = 0; this.save(); }
  }
  /** soldi rubati in un negozio */
  take(n: number) { this.haul += n; this.s.loot += n; this.s.best = Math.max(this.s.best, this.haul); this.save(); }
  /** uscito dal negozio coi soldi: colpo riuscito */
  out(shop: string) {
    if (this.haul > 0) this.add(shop === 'banca' ? 'banks' : shop === 'gioielleria' ? 'jewels' : 'shops');
    this.haul = 0;
  }
  /** morto o arrestato: il colpo non vale */
  fail() { this.haul = 0; }
}
