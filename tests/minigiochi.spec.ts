import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

// minigiochi giocati davvero, mangiare al bancone, panchine, cestini, distributori, tempo
const ready = async (page: Page) => { await page.goto('./?gioca'); await page.waitForFunction(() => (window as any).__gtm?.frames > 20 && !(window as any).__gtm.three.world.pending, null, { timeout: 60000 }); };
const errorsOf = (page: Page) => { const e: string[] = []; page.on('pageerror', (x) => e.push(String(x))); return e; };
const g = <T>(page: Page, f: (t: any) => T) => page.evaluate(`(${f})(window.__gtm.three)`) as Promise<T>;
/** negozio di quel tipo: si entra dalla porta */
async function enter(page: Page, type: string, x?: number, z?: number) {
  if (x === undefined) { const all: any[] = [], walk = (o: any) => { if (o && typeof o === 'object') { if (o.t === type && typeof o.x === 'number') all.push(o); Object.values(o).forEach(walk); } }; walk(JSON.parse(readFileSync('public/map/pois.json', 'utf8'))); [x, z] = [all[0].x, all[0].z]; }
  await page.evaluate(([x, z]) => (window as any).__gtm.three.santiago.place(x, z, 0), [x!, z!]);
  await page.waitForFunction(([t, x, z]) => { const g = (window as any).__gtm.three, s = [...g.world.chunks].flatMap((c: any) => c.shops).find((s: any) => s.shop.t === t && Math.hypot(s.x - (x as number), s.z - (z as number)) < 20); if (!s) return false; g.santiago.place(s.x + s.nx * 0.8, s.z + s.nz * 0.8, 0); return true; }, [type, x!, z!] as const, { timeout: 60000 });
  await page.waitForTimeout(300); await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__gtm.inside && (window as any).__gtm.three.people.shop.length, null, { timeout: 15000 }); await page.waitForTimeout(600);
}
async function use(page: Page, id: string) {
  await page.evaluate((id) => { const t = (window as any).__gtm.three, p = t.interior.points.find((q: any) => q.id === id); t.santiago.place(p.x, p.z, 0); }, id);
  await page.waitForTimeout(300); await page.keyboard.press('KeyE'); await page.waitForTimeout(300);
}
async function drag(page: Page, a: number[], b: number[]) {
  const r = (await page.locator('.mg canvas').boundingBox())!, k = r.width / 480, m = page.mouse;
  await m.move(r.x + a[0] * k, r.y + a[1] * k); await m.down(); await m.move(r.x + b[0] * k, r.y + b[1] * k, { steps: 5 }); await m.up();
}

test('banca: fili della centralina e trucioli del trapano, giocati', async ({ page }) => {
  const errors = errorsOf(page);
  await ready(page);
  await page.evaluate(() => { localStorage.setItem('gtm-disturbatore', '1'); localStorage.setItem('gtm-trapano', '1'); });
  await enter(page, 'banca', -7, 42.5);
  await g(page, (t) => { t.people.guardsNotice = () => 0; });
  await use(page, 'centralina');
  const order = await g(page, (t) => t.heist.wires.order as number[]);
  await drag(page, [62, 45], [418, 45 + order.findIndex((v) => v !== 0) * 60]); // sbagliato
  expect(await g(page, (t) => [t.heist.notice > 0, t.heist.wires.ok.some(Boolean)])).toEqual([true, false]);
  await drag(page, [62, 45], [418, 45 + order.indexOf(0) * 60]);
  await page.keyboard.press('KeyE'); await page.waitForTimeout(300); // si chiude e si riprende da lì
  expect(await g(page, (t) => [t.mini.open, t.heist.jamming, t.heist.wires.ok[0]])).toEqual([false, false, true]);
  await page.keyboard.press('KeyE'); await page.waitForTimeout(300);
  for (const i of [1, 2, 3]) await drag(page, [62, 45 + i * 60], [418, 45 + order.indexOf(i) * 60]);
  await page.waitForFunction(() => (window as any).__gtm.three.heist.off);
  // trapano già montato che si inceppa
  await g(page, (t) => { const h = t.heist; h.drill = 1; h.jamAt = 1.01; t.interior.removePoint(t.interior.points.find((p: any) => p.id === 'trapano')); });
  await page.waitForFunction(() => (window as any).__gtm.three.heist.jammed);
  await use(page, 'trapano');
  for (let k = 0; k < 3; k++) for (let i = 0; i < 7; i++) for (const y of [118, 152]) if (await g(page, (t) => t.mini.open)) await drag(page, [170 + i * 23, y], [170 + i * 23, y < 135 ? 14 : 256]);
  await page.waitForFunction(() => !(window as any).__gtm.three.heist.jammed, null, { timeout: 5000 });
  expect(errors).toEqual([]);
});

test('gratta e vinci, poi si mangia seduti al bar', async ({ page }) => {
  const errors = errorsOf(page);
  await ready(page); await g(page, (t) => { t.santiago.money = 100; });
  await enter(page, 'tabacchi'); await use(page, 'compra');
  const row = page.locator('.gm-row', { hasText: 'Gratta e vinci' });
  await page.evaluate(() => { Math.random = () => 0.05; }); // vince 10 €
  await row.dispatchEvent('pointerdown'); await row.dispatchEvent('pointerdown');
  for (let i = 0; i < 10; i++) await drag(page, [170, 52 + i * 20], [470, 52 + i * 20]);
  expect(await g(page, (t) => t.santiago.money)).toBe(105);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await g(page, (t) => t.santiago.place(t.interior.door.x, t.interior.door.z - 0.3, 0)); await page.waitForTimeout(300); await page.keyboard.press('KeyE');
  await page.waitForFunction(() => !(window as any).__gtm.inside);
  await enter(page, 'bar'); await use(page, 'siediti');
  await g(page, (t) => { t.santiago.health = 50; });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => (window as any).__gtm.three.santiago.health >= 70, null, { timeout: 15000 });
  expect(await g(page, (t) => [t.santiago.money, t.items.count('cornetto'), t.dining.on])).toEqual([103, 0, true]);
  await page.waitForTimeout(300); await page.keyboard.press('Escape');
  expect(await g(page, (t) => [t.dining.on, t.store.open])).toEqual([false, false]);
  expect(errors).toEqual([]);
});

test('panchina, cestino, distributore e tempo che cambia', async ({ page }) => {
  const errors = errorsOf(page);
  await ready(page);
  const near = async (k: string, gap: number) => {
    await page.evaluate(([k, gap]) => { const t = (window as any).__gtm.three, l = [...t.world.chunks].flatMap((c: any) => c.props?.[k as string] ?? []), [x, z, r] = l, d = gap as number; t.santiago.place(x + Math.sin(r) * d, z + Math.cos(r) * d, r); }, [k, gap] as const);
    await page.waitForFunction(() => !(window as any).__gtm.three.world.pending); await page.waitForTimeout(200);
    await g(page, (t) => t.street.prompt.run());
  };
  await g(page, (t) => { t.santiago.health = 40; t.santiago.money = 20; });
  await near('benches', 0.9); await page.waitForFunction(() => (window as any).__gtm.three.santiago.health > 41);
  await g(page, (t) => t.play.prompt.run()); expect(await g(page, (t) => [t.play.riding, t.santiago.pos.y])).toEqual([false, 0]);
  await near('bins', 0.9); expect(await g(page, (t) => t.play.riding)).toBe(true); await page.waitForFunction(() => !(window as any).__gtm.three.play.riding);
  await near('vending', 1.1); await page.keyboard.press('Enter'); expect(await g(page, (t) => t.items.count('acqua'))).toBeGreaterThan(0); await page.keyboard.press('Escape');
  const sky = async (s: string) => { await page.evaluate((s) => { const w = (window as any).__gtm.three.weather; w.set(s, 9); w.snap(); }, s); await page.waitForTimeout(200); return g(page, (t) => ({ rain: t.weather.drops.visible, far: t.scene.fog.far as number })); };
  const fine = await sky('sereno'), rain = await sky('pioggia'), fog = await sky('nebbia');
  expect([fine.rain, rain.rain, fog.rain]).toEqual([false, true, false]); expect(fog.far).toBeLessThan(fine.far / 1.5);
  expect(errors).toEqual([]);
});
