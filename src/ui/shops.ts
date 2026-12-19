// Cataloghi dei negozi: armeria (armi per categoria), abbigliamento (capi e colori), parrucchiere (taglio, colore, barba).
// Vestiti e capelli si provano scorrendo; se non si compra, all'uscita Santiago torna com'era.
import type { StoreMenu, StoreRow } from './store';
import { WEAPONS, CATEGORIES, PRICES, gunSvg, weaponBars, type Weapons } from '../player/weapons';
import { DRILL_PRICE, buyDrill, hasDrill } from '../npc/heist';
import { HAIRS, TOPS, LEGS, SHOES, COLORS, type Look } from '../player/outfit';

type Wardrobe = { look: Look; set(change: Partial<Look>): void };

export function openArmeria(store: StoreMenu, weapons: Weapons, name: string) {
  const cats = CATEGORIES;
  store.show(name, 'Armeria', () => [...cats.map((c) => {
    const list = WEAPONS.filter((w) => w.cat === c.id && w.id !== 'none');
    const have = list.filter((w) => weapons.owned.has(w.id)).length;
    return { label: c.name, sub: `${have} su ${list.length}`, act: () => store.push(c.name, () => list.map((w): StoreRow => {
      const bars = weaponBars(w).slice(0, 3).map(([n, , t]) => `${n} ${t}`).filter((x) => !x.endsWith(' ')).join(' · ');
      return {
        label: w.name, sub: bars || w.desc, pic: gunSvg(w.id), price: PRICES[w.id], owned: weapons.owned.has(w.id),
        act: () => {
          if (weapons.owned.has(w.id)) { store.flash(`${w.name}: ce l'hai già`); return; }
          if (!store.pay(PRICES[w.id])) return;
          weapons.own(w.id);
          weapons.select(WEAPONS.indexOf(w));
          store.flash(`Comprata: ${w.name}`);
        },
      };
    })) };
  }), {
    label: 'Trapano', sub: 'Apre i caveau delle banche', price: DRILL_PRICE, owned: hasDrill(),
    act: () => {
      if (hasDrill()) { store.flash('Trapano: ce l\'hai già'); return; }
      if (!store.pay(DRILL_PRICE)) return;
      buyDrill(); store.flash('Comprato: trapano');
    },
  }], false);
}

/** pagina di scelta di un capo (o taglio) con prova addosso; leave rimette quello di prima se non comprato */
function clothesPage<K extends keyof Look>(store: StoreMenu, w: Wardrobe, title: string, key: K, options: { v: Look[K]; label: string; swatch?: string }[], price: number) {
  const before = w.look[key];
  let bought = before;
  store.push(title, () => options.map((o): StoreRow => ({
    label: o.label, swatch: o.swatch, price, owned: o.v === bought,
    hover: () => w.set({ [key]: o.v } as Partial<Look>),
    act: () => {
      if (o.v === bought) return;
      if (!store.pay(price)) return;
      bought = o.v; w.set({ [key]: o.v } as Partial<Look>);
      store.flash(`Comprato: ${o.label}`);
    },
  })), () => { if (w.look[key] !== bought) w.set({ [key]: bought } as Partial<Look>); });
}

export function openVestiti(store: StoreMenu, w: Wardrobe, name: string) {
  const items = (list: { id: string; name: string }[]) => list.filter((i) => i.id !== 'none').map((i) => ({ v: i.id, label: i.name }));
  const colors = (list: string[]) => list.map((c, i) => ({ v: c, label: `Colore ${i + 1}`, swatch: c }));
  store.show(name, 'Abbigliamento', () => [
    { label: 'Sopra', sub: TOPS.find((t) => t.id === w.look.top)?.name, act: () => clothesPage(store, w, 'Sopra', 'top', items(TOPS), 60) },
    { label: 'Colore sopra', swatch: w.look.topColor, act: () => clothesPage(store, w, 'Colore sopra', 'topColor', colors(COLORS.top), 20) },
    { label: 'Pantaloni', sub: LEGS.find((t) => t.id === w.look.legs)?.name, act: () => clothesPage(store, w, 'Pantaloni', 'legs', items(LEGS), 50) },
    { label: 'Colore pantaloni', swatch: w.look.legsColor, act: () => clothesPage(store, w, 'Colore pantaloni', 'legsColor', colors(COLORS.legs), 20) },
    { label: 'Scarpe', sub: SHOES.find((t) => t.id === w.look.shoes)?.name, act: () => clothesPage(store, w, 'Scarpe', 'shoes', items(SHOES), 70) },
    { label: 'Colore scarpe', swatch: w.look.shoesColor, act: () => clothesPage(store, w, 'Colore scarpe', 'shoesColor', colors(COLORS.shoes), 20) },
  ], true);
}

export function openParrucchiere(store: StoreMenu, w: Wardrobe, name: string) {
  store.show(name, 'Parrucchiere', () => [
    { label: 'Taglio', sub: HAIRS.find((h) => h.id === w.look.hair)?.name, act: () => clothesPage(store, w, 'Taglio', 'hair', HAIRS.map((h) => ({ v: h.id, label: h.name })), 25) },
    { label: 'Colore', swatch: w.look.hairColor, act: () => clothesPage(store, w, 'Colore', 'hairColor', COLORS.hair.map((c, i) => ({ v: c, label: `Tinta ${i + 1}`, swatch: c })), 30) },
    { label: 'Barba', sub: w.look.beard ? 'Sì' : 'No', act: () => clothesPage(store, w, 'Barba', 'beard', [{ v: false, label: 'Rasato' }, { v: true, label: 'Barba' }], 15) },
  ], true);
}
