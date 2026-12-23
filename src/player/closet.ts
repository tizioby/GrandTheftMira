// Armadio di Santiago: capi comprati e costumi trovati (o vinti nelle missioni). Salvataggio in `gtm-vestiti`.
import { COSTUMES, GARMENTS, garment, type Costume, type Garment, type Slot } from './catalog';
import type { Look } from './outfit';

const KEY = 'gtm-vestiti';
export const SLOTS: Slot[] = ['top', 'legs', 'shoes', 'hat', 'face', 'back'];
type Body = { look: Look; set(change: Partial<Look>): void };
/** vestito di un costume: i posti che non usa restano vuoti */
export function costumeLook(c: Costume): Partial<Look> {
  const o: Record<string, string | undefined> = {};
  for (const s of SLOTS) { const p = c.look[s]; o[s] = p?.[0] ?? (s === 'top' || s === 'legs' || s === 'shoes' ? 'none' : undefined); o[`${s}Color`] = p?.[1]; if (!p) delete o[`${s}Color`]; }
  return o as Partial<Look>;
}
class Closet {
  private own = new Set<string>();
  private cos = new Set<string>();
  /** com'era vestito prima di mettersi un costume */
  private before: Partial<Look> | null = null;
  constructor() {
    try { const d = JSON.parse(localStorage.getItem(KEY) || '{}') as { own?: string[]; cos?: string[]; before?: Partial<Look> }; this.own = new Set(d.own ?? []); this.cos = new Set((d.cos ?? []).filter((id) => COSTUMES.some((c) => c.id === id))); this.before = d.before ?? null; } catch { /* salvataggio rovinato: armadio vuoto */ }
  }
  private save() { localStorage.setItem(KEY, JSON.stringify({ own: [...this.own], cos: [...this.cos], before: this.before })); }
  has(it: Garment) { return it.costume ? this.cos.has(it.costume) : this.own.has(`${it.slot}:${it.id}`); }
  add(it: Garment) { this.own.add(`${it.slot}:${it.id}`); this.save(); }
  /** capi del catalogo comprati, per posto */
  items(slot: Slot) { return GARMENTS.filter((g) => g.slot === slot && !g.costume && this.has(g)); }
  found(id: string) { return this.cos.has(id); }
  get count() { return this.cos.size; }
  /** nuovo costume: false se c'era già */
  give(id: string) { if (this.cos.has(id)) return false; this.cos.add(id); this.save(); return true; }
  all() { for (const g of GARMENTS) if (!g.costume) this.own.add(`${g.slot}:${g.id}`); for (const c of COSTUMES) this.cos.add(c.id); this.save(); }
  /** costume addosso */
  worn(look: Look) { return garment('top', look.top)?.costume ?? null; }
  wear(w: Body, id: string) {
    const c = COSTUMES.find((x) => x.id === id); if (!c) return;
    if (!this.worn(w.look)) { const o: Record<string, unknown> = {}; for (const s of SLOTS) { o[s] = w.look[s]; o[`${s}Color`] = w.look[`${s}Color`]; } this.before = o as Partial<Look>; this.save(); }
    w.set(costumeLook(c));
  }
  /** via il costume: torna vestito come prima */
  undress(w: Body) {
    const o: Record<string, unknown> = { top: 'tshirt', topColor: '#7d8794', legs: 'jeans', legsColor: '#2d4766', shoes: 'sneakers', shoesColor: '#f4f4f4', hat: undefined, face: undefined, back: undefined };
    w.set({ ...o, ...this.before } as Partial<Look>); if (this.before) for (const s of ['hat', 'face', 'back'] as const) if (!this.before[s]) w.set({ [s]: undefined });
  }
}
export const closet = new Closet();
