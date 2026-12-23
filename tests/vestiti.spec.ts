import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

// negozi di vestiti per stile, armadio, costumi, tabaccaio, veicoli esclusivi
const ready = async (page: Page) => { await page.goto('./?gioca'); await page.waitForFunction(() => (window as any).__gtm?.frames > 20 && (window as any).__gtm.three.missions.list.length); };
const put = async (page: Page, x: number, z: number) => {
  await page.evaluate(([x, z]) => (window as any).__gtm.three.santiago.place(x, z, 0), [x, z]);
  await page.waitForFunction(() => !(window as any).__gtm.three.world.pending, null, { timeout: 60000, polling: 200 });
};
const look = (page: Page) => page.evaluate(() => ({ ...(window as any).__gtm.three.santiago.wardrobe.look }));

test('negozio di vestiti: solo il suo stile, si prova, si compra e resta nell\'armadio', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await ready(page);
  await page.evaluate(() => { (window as any).__gtm.three.santiago.money = 5000; });
  await put(page, -117, -148);
  await page.waitForFunction(() => { const t = (window as any).__gtm.three, s = [...t.world.chunks].flatMap((c: any) => c.shops).find((s: any) => s.shop.n === 'Brenta Strada'); if (!s) return false; t.santiago.place(s.x + s.nx * 0.8, s.z + s.nz * 0.8, 0); return true; });
  await page.waitForTimeout(300); await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__gtm.inside); await page.waitForTimeout(700);
  await page.evaluate(() => { const t = (window as any).__gtm.three, p = t.interior.points.find((q: any) => q.id === 'vestiti'); t.santiago.place(p.x, p.z, 0); });
  await page.waitForTimeout(300); await page.keyboard.press('KeyE');
  const row = (s: string) => page.locator('.gm-row', { hasText: s }).first();
  await expect(page.locator('.garage.store')).toContainText('Moda di strada');
  const before = await look(page);
  await row('Sopra').click();
  await expect(row('colori')).toBeVisible();
  const name = (await page.locator('.gm-row b').first().textContent())!;
  await page.locator('.gm-row').first().click();
  const after = await look(page);
  expect(after.top).not.toBe(before.top);
  const s = await page.evaluate(() => ({ money: (window as any).__gtm.three.santiago.money, own: JSON.parse(localStorage.getItem('gtm-vestiti')!).own }));
  expect(s.money).toBeLessThan(5000); expect(s.own).toEqual([`top:${after.top}`]);
  expect(name.length).toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

test('costumi: tutti nell\'armadio dall\'inizio, si mettono e si tolgono anche dopo aver ricaricato', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  const open = async () => { await page.locator('.pause-btn').click(); await page.getByRole('button', { name: /Guardaroba/ }).click(); };
  await ready(page);
  const before = await look(page);
  await open();
  await expect(page.locator('.w-rows')).toContainText('Costumi 30');
  await page.getByRole('button', { name: 'Il Drugo' }).click();
  expect((await look(page)).top).toBe('z-drugo');
  await page.reload();
  await page.waitForFunction(() => (window as any).__gtm?.frames > 5);
  await open(); await page.getByRole('button', { name: 'Togli il costume' }).click();
  const now = await look(page);
  expect([now.top, now.legs, now.shoes, now.hat]).toEqual([before.top, before.legs, before.shoes, undefined]);
  expect(errors).toEqual([]);
});

test('tabaccaio: puff di gusti diversi, si compra e si usa', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await ready(page);
  const shop = (JSON.parse(readFileSync('public/map/pois.json', 'utf8')) as any), all: any[] = []; const walk = (o: any) => { if (o && typeof o === 'object') { if (o.t === 'tabacchi') all.push(o); Object.values(o).forEach(walk); } }; walk(shop);
  await page.evaluate(() => { (window as any).__gtm.three.santiago.money = 20; });
  await put(page, all[0].x, all[0].z);
  await page.waitForFunction(([x, z]) => { const t = (window as any).__gtm.three, s = [...t.world.chunks].flatMap((c: any) => c.shops).find((s: any) => s.shop.t === 'tabacchi' && Math.hypot(s.x - x, s.z - z) < 20); if (!s) return false; t.santiago.place(s.x + s.nx * 0.8, s.z + s.nz * 0.8, 0); return true; }, [all[0].x, all[0].z]);
  await page.waitForTimeout(300); await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__gtm.inside); await page.waitForTimeout(700);
  await page.evaluate(() => { const t = (window as any).__gtm.three, p = t.interior.points.find((q: any) => q.id === 'compra'); t.santiago.place(p.x, p.z, 0); });
  await page.waitForTimeout(300); await page.keyboard.press('KeyE');
  await page.locator('.gm-row', { hasText: '14 gusti' }).dispatchEvent('pointerdown');
  await expect(page.locator('.garage.store .gm-row')).toHaveCount(14);
  const mango = page.locator('.gm-row', { hasText: 'Puff Mango' });
  await mango.dispatchEvent('pointerdown'); await mango.dispatchEvent('pointerdown'); await mango.dispatchEvent('pointerdown'); // sceglie, compra, compra
  await mango.dispatchEvent('pointerdown'); // soldi finiti e scorta piena: non succede niente
  const have = () => page.evaluate(() => { const t = (window as any).__gtm.three; return [t.santiago.money, t.items.count('puff-mango')]; });
  expect(await have()).toEqual([4, 40]);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.items.equip('puff-mango'); t.items.start(); });
  await page.waitForFunction(() => (window as any).__gtm.three.items.count('puff-mango') === 39, null, { timeout: 15000 });
  expect(errors).toEqual([]);
});

for (const [scelta, i] of [['Nicolò', 0], ['vendita', 1]] as const) test(`veicolo esclusivo senza posto: ${scelta}`, async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await ready(page);
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.missions.h.give('pulce', 0xffffff, { x: t.santiago.pos.x, z: t.santiago.pos.z, h: 0 }, null); void t.missions.start('s14'); });
  await page.waitForFunction(() => { const t = (window as any).__gtm.three; return t.missions.m && !t.missions.hold && t.vehicles.cars.some((c: any) => c.model.id === 'bue-bepi'); }, null, { timeout: 60000 });
  // finita al volante del trattore: si scende e il trattore sparisce
  await page.evaluate(() => { const M = (window as any).__gtm.three.missions; M.h.drive(M.h.vehicles.cars.find((c: any) => c.model.id === 'bue-bepi')); void M.finish(); });
  await page.waitForFunction(() => (window as any).__gtm.three.missions.modal);
  await expect(page.locator('.mi-choice')).toContainText('non hai posto');
  const left = () => page.evaluate(() => { const t = (window as any).__gtm.three; return { world: t.vehicles.cars.filter((c: any) => c.model.only).length, held: t.fleet.held.map((c: any) => c.id), parked: t.fleet.parked.map((c: any) => c.id), street: t.fleet.street.map((c: any) => c.model.id), driving: !!t.driving }; });
  expect(await left()).toEqual({ world: 0, held: ['bue-bepi'], parked: [], street: ['pulce'], driving: false });
  await page.locator('.mi-choice button').nth(i).click();
  await expect(page.locator('.mi-card.done')).toContainText(i ? 'Regalo venduto' : 'Da Nicolò');
  // col primo garage arriva da sola
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.estates.add('box2'); t.fleet.settle(); });
  expect(await left()).toEqual({ world: 0, held: [], parked: i ? [] : ['bue-bepi'], street: ['pulce'], driving: false });
  expect(errors).toEqual([]);
});

test('al rientro nel gioco c\'è la propria auto accanto, non una a caso', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  const near = async () => {
    await page.waitForFunction(() => (window as any).__gtm?.three.car, null, { timeout: 60000 });
    return page.evaluate(() => { const t = (window as any).__gtm.three, c = t.car; return { id: c.model.id, paint: c.basePaint, owned: !!c.owned, near: Math.hypot(c.pos.x - t.santiago.pos.x, c.pos.z - t.santiago.pos.z) < 40 }; });
  };
  await ready(page);
  // rubata: guidata lontano, la si ritrova in piazza
  await page.evaluate(() => { const t = (window as any).__gtm.three, c = t.vehicles.cars.find((c: any) => c === t.car); c.place(c.pos.x, c.pos.z, 0); t.missions.h.drive(c); });
  const mine = await near();
  for (let i = 0; i < 2; i++) { await page.reload(); expect(await near()).toEqual({ ...mine, near: true }); }
  // registrata e lasciata a tre chilometri
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.missions.h.give('corsara-rocco', 0xc4000c, { x: 0, z: 0, h: 0 }, null); t.fleet.last.place(3000, -1688, 0); t.fleet.save(); });
  await page.reload();
  expect(await near()).toEqual({ id: 'corsara-rocco', paint: 0xc4000c, owned: true, near: true });
  // chiusa in garage
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.estates.add('box2'); t.fleet.park(t.fleet.last, 'box2'); });
  await page.reload();
  expect(await near()).toEqual({ id: 'corsara-rocco', paint: 0xc4000c, owned: true, near: true });
  expect(await page.evaluate(() => (window as any).__gtm.three.fleet.parked.length)).toBe(0);
  expect(errors).toEqual([]);
});
