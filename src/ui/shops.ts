// Cataloghi dei negozi: armeria (armi per categoria), abbigliamento (capi e colori), parrucchiere (taglio, colore, barba).
// Vestiti e capelli si provano scorrendo; se non si compra, all'uscita Santiago torna com'era.
import type { StoreMenu, StoreRow } from './store';
import { WEAPONS, CATEGORIES, PRICES, gunSvg, weaponBars, type Weapons } from '../player/weapons';
import { DRILL_PRICE, buyDrill, hasDrill } from '../npc/heist';
import { HAIRS, COLORS, type Look } from '../player/outfit';
import { STYLES, stock, type Garment, type Slot, type Style } from '../player/catalog';
import { closet } from '../player/closet';
import { GROCERY, itemById, type Items } from '../player/items';
import { itemIcon } from './wheel';
import { icon } from './icons';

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

const PART: Record<Slot, string> = { top: 'Sopra', legs: 'Pantaloni', shoes: 'Scarpe', hat: 'Cappelli', face: 'Occhiali e viso', back: 'Zaini e borse' };
type Dresser = Wardrobe & { preview(change: Partial<Look>): void };
/** negozio di vestiti: vende solo i capi del suo stile (catalog.ts). Un capo comprato è per sempre, in tutti i suoi colori */
export function openVestiti(store: StoreMenu, w: Dresser, name: string, style: Style) {
  const st = STYLES[style], goods = stock(style);
  const dress = (it: Garment, c = it.colors[0]) => ({ [it.slot]: it.id, [`${it.slot}Color`]: c }) as Partial<Look>;
  const list = (slot: Slot) => {
    const all = goods.filter((g) => g.it.slot === slot), col = `${slot}Color` as const;
    let kept = { [slot]: w.look[slot], [col]: w.look[col] } as Partial<Look>;
    const keep = (it: Garment, c?: string) => { kept = dress(it, c); w.set(kept); };
    const colors = (it: Garment) => { if (it.colors.length > 1) store.push(it.name, () => it.colors.map((c, i): StoreRow => ({ label: `Colore ${i + 1}`, swatch: c, owned: kept[col] === c, hover: () => w.preview(dress(it, c)), act: () => { keep(it, c); store.back(); } })), () => w.set(kept)); };
    store.push(PART[slot], () => all.map(({ it, price }): StoreRow => ({
      label: it.name, swatch: it.colors[0], sub: it.colors.length > 1 ? `${it.colors.length} colori` : undefined, price, owned: closet.has(it),
      hover: () => w.preview(dress(it)),
      act: () => {
        if (!closet.has(it)) { if (!store.pay(price)) return; closet.add(it); store.flash(`Comprato: ${it.name}`); }
        keep(it); colors(it);
      },
    })), () => w.set(kept));
  };
  store.show(name, st.title, () => (Object.keys(PART) as Slot[]).filter((s) => goods.some((g) => g.it.slot === s)).map((s): StoreRow => {
    const all = goods.filter((g) => g.it.slot === s), mine = all.filter((g) => closet.has(g.it)).length;
    return { label: PART[s], sub: `${all.length} capi${mine ? `, ${mine} già tuoi` : ''}`, act: () => list(s) };
  }), true);
}

/** bar, ristoranti, alimentari, farmacie, tabaccai e negozi: cibo e oggetti, un reparto per pagina */
export function openSpesa(store: StoreMenu, items: Items, name: string, t: string, more: StoreRow[] = []) {
  const parts = GROCERY[t];
  const list = (ids: string[]) => ids.map((id): StoreRow => {
    const it = itemById(id), n = it.pack ?? 1, have = items.count(id);
    return {
      label: it.name, sub: `${it.desc}${n > 1 ? ` ${it.kind === 'vape' ? `${n} tiri` : `Pacchetto da ${n}`}.` : ''}${have ? ` Ne hai ${have}.` : ''}`, price: it.price,
      swatch: it.tint === undefined ? undefined : '#' + it.tint.toString(16).padStart(6, '0'), pic: it.tint === undefined ? `<span class="gm-ic">${icon(itemIcon(id))}</span>` : undefined,
      act: () => {
        if (have + n > it.max) { store.flash(`${it.name}: ne hai già abbastanza`, true); return; }
        if (!store.pay(it.price)) return;
        items.add(id, n); store.flash(`Comprato: ${it.name}`);
      },
    };
  });
  store.show(name, parts.length > 1 ? 'Cosa ti serve?' : parts[0].n, () => (parts.length > 1 ? parts.map((p): StoreRow => ({ label: p.n, sub: p.n === 'Puff' ? `${p.ids.length} gusti` : p.ids.slice(0, 4).map((i) => itemById(i).name).join(', '), act: () => store.push(p.n, () => list(p.ids)) })).concat(more) : list(parts[0].ids)), false);
}

export function openParrucchiere(store: StoreMenu, w: Wardrobe, name: string) {
  store.show(name, 'Parrucchiere', () => [
    { label: 'Taglio', sub: HAIRS.find((h) => h.id === w.look.hair)?.name, act: () => clothesPage(store, w, 'Taglio', 'hair', HAIRS.map((h) => ({ v: h.id, label: h.name })), 25) },
    { label: 'Colore', swatch: w.look.hairColor, act: () => clothesPage(store, w, 'Colore', 'hairColor', COLORS.hair.map((c, i) => ({ v: c, label: `Tinta ${i + 1}`, swatch: c })), 30) },
    { label: 'Barba', sub: w.look.beard ? 'Sì' : 'No', act: () => clothesPage(store, w, 'Barba', 'beard', [{ v: false, label: 'Rasato' }, { v: true, label: 'Barba' }], 15) },
  ], true);
}
