import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { modelById } from '../src/vehicle/models';

// missioni secondarie: si guidano spostando l'auto sulle tappe, il resto lo fa il motore vero
const step = (page: Page, i: number) => page.waitForFunction((i) => { const M = (window as any).__gtm.three.missions; return M.i === i && !M.hold; }, i, { timeout: 60000 });
const skip = async (page: Page) => { await page.waitForFunction(() => { const M = (window as any).__gtm.three.missions; return M.sc && !M.hold; }, null, { timeout: 60000 }); await page.waitForTimeout(400); await page.evaluate(() => (window as any).__gtm.three.missions.ui.onSkip()); };
const arrive = (page: Page) => page.evaluate(() => { const t = (window as any).__gtm.three, M = t.missions, s = M.m.stops[M.m.steps[M.i].to]; t.driving.place(s.x, s.z, s.h); });
const pick = async (page: Page, n: number) => { await page.waitForFunction(() => (window as any).__gtm.three.missions.modal, null, { timeout: 30000 }); await page.locator('.mi-choice button').nth(n).click(); };
const board = (page: Page) => page.evaluate(() => { const M = (window as any).__gtm.three.missions; M.h.drive(M.car); });
const fromCheat = async (page: Page, title: string) => {
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 20 && (window as any).__gtm.three.missions.list.length);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-go=quit]')).toBeHidden();
  await page.locator('[data-go=cheat]').click();
  await page.locator('.c-btn', { hasText: 'ti porta dove comincia' }).click();
  await page.locator('.c-sub .c-btn', { hasText: title }).click();
};

test('missione «L\'ultima corsa»: dai Cheat al regalo, con la foto e il treno', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fromCheat(page, 'ultima corsa');
  await skip(page); await step(page, 1); await board(page);
  await step(page, 2); await arrive(page);
  await skip(page); await step(page, 4);
  expect(await page.evaluate(() => (window as any).__gtm.three.missions.riders.has('elvira'))).toBe(true);
  await arrive(page); await skip(page);
  await step(page, 6); await arrive(page); await skip(page);
  await step(page, 8); await arrive(page); await skip(page);
  await step(page, 10); await arrive(page);
  // in stazione si ricorda della foto: resta lì, si va da soli (niente limite) e a tempo
  await skip(page); await pick(page, 0);
  await step(page, 12); await page.waitForTimeout(500);
  expect(await page.evaluate(() => { const M = (window as any).__gtm.three.missions; return [M.riders.size, M.clock > 200]; })).toEqual([0, true]);
  await expect(page.locator('.mi-meter')).not.toHaveClass(/on/);
  await arrive(page); await skip(page);
  await step(page, 14); expect(await page.evaluate(() => (window as any).__gtm.three.missions.clock)).toBeLessThan(240);
  await arrive(page); await skip(page);
  await skip(page); await pick(page, 1); await skip(page);
  await page.waitForFunction(() => !(window as any).__gtm.three.missions.active, null, { timeout: 60000 });
  await expect(page.locator('.mi-card.done')).toContainText('La Rondine di Aldo');
  expect(await page.evaluate(() => { const t = (window as any).__gtm.three; return [t.story.has('s01'), t.santiago.money, t.fleet.street[0].model.id, t.missions.open.some((e: any) => e.id === 's02')]; })).toEqual([true, 350, 'rondine', true]);
  expect(errors).toEqual([]);
});

test('missione «Riviera di notte»: gara, fallita, riprova e abbandona', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fromCheat(page, 'Riviera di notte');
  await skip(page); await step(page, 1); await skip(page); await pick(page, 0);
  await step(page, 2); await board(page);
  const racing = () => page.waitForFunction(() => { const M = (window as any).__gtm.three.missions; return M.i === 3 && M.rivals.length === 3 && !M.locked && M.rivals.every((r: any) => r.car.speed > 8); }, null, { timeout: 90000 });
  await racing();
  // in gara si investe qualcuno: nessuno chiama e niente stelle
  await page.evaluate(() => { const t = (window as any).__gtm.three, P = t.police, c = t.driving.pos; P.raise(2, c.x, c.z); for (const k of ['aggressione', 'omicidio', 'agente']) P.crime(k, c.x, c.z); });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => { const P = (window as any).__gtm.three.police; return [P.truce, P.stars, P.call]; })).toEqual([true, 0, null]);
  await page.evaluate(() => (window as any).__gtm.three.missions.fail('Prova.'));
  await page.locator('.mi-card.fail button').first().click();
  await racing();
  await page.keyboard.press('Escape');
  await page.locator('[data-go=quit]').click();
  expect(await page.evaluate(() => (window as any).__gtm.three.missions.racing)).toBe(false);
  expect(await page.evaluate(() => { const t = (window as any).__gtm.three; return [t.missions.active, t.missions.rivals.length, t.vehicles.cars.filter((c: any) => c.controlled).length, t.story.has('s04')]; })).toEqual([false, 0, 0, false]);
  expect(errors).toEqual([]);
});

test('missioni secondarie: fermate, attori, auto e scelte esistono davvero', () => {
  const read = (f: string) => JSON.parse(readFileSync(`public/missions/${f}.json`, 'utf8')), list = read('index').secondarie, bad: string[] = [];
  for (const e of list) {
    const m = read(e.id), ko = (t: string) => bad.push(`${e.id}: ${t}`), stop = (k?: string) => { if (k && k !== 'auto' && !m.stops[k]) ko('fermata ' + k); }, who = (k: string) => { if (k !== 'santiago' && !m.cast[k]) ko('attore ' + k); };
    const sets = new Set<string>(['tutte', 'qualcuna']); for (const s of m.steps) for (const o of s.choice?.options ?? []) sets.add(o.set);
    const start = m.stops[m.start.at]; stop(m.start.at); who(m.da); if (Math.hypot(start.x - e.x, start.z - e.z) > 1) ko('segnalino lontano');
    if (e.dopo && !list.some((q: any) => q.id === e.dopo)) ko('dopo ' + e.dopo);
    for (const c of Object.values<any>(m.cars)) if (!modelById(c.model)) ko('modello ' + c.model);
    if (!m.steps[0].cp) ko('manca il primo punto di ripresa');
    m.steps.forEach((s: any, i: number) => {
      if (s.if && !sets.has(s.if.replace('!', ''))) ko(`passo ${i}: scelta ${s.if}`);
      if (typeof s.at === 'string') stop(s.at); stop(s.to); stop(s.cp?.at); if (s.cp?.car && !m.cars[s.cp.car]) ko(`passo ${i}: auto ${s.cp.car}`);
      for (const [r] of s.cp?.riders ?? []) who(r); if (s.t === 'enter' && !m.cars[s.car]) ko(`passo ${i}: auto ${s.car}`);
      for (const c of [...(s.rivals ?? []), ...(s.chase?.cars ?? [])]) { if (!modelById(c.model)) ko('modello ' + c.model); if (c.who) who(c.who); }
      for (const [w] of [...(s.say ?? []), ...(s.found ?? []), ...(s.chase?.lost ?? [])]) who(w);
      for (const q of s.shots ?? []) { for (const [w] of q.lines ?? []) who(w); if (typeof q.l === 'string' && !m.cars[q.l]) who(q.l); for (const a of q.do ?? []) if (a[0] === 'car' || a[0] === 'uncar') { if (!m.cars[a[1]]) ko('auto ' + a[1]); } else who(a[1]); }
    });
  }
  expect(bad).toEqual([]);
});

const begin = async (page: Page, id: string) => {
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 20 && (window as any).__gtm.three.missions.list.length);
  await page.evaluate((id) => { void (window as any).__gtm.three.missions.start(id); }, id);
};
test('missione «Il fienile»: tre indizi a piedi, affitto pagato, auto riportata', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await begin(page, 's06'); await page.evaluate(() => { (window as any).__gtm.three.santiago.money = 700; });
  await skip(page); await step(page, 1); await board(page);
  for (const i of [2, 3, 4]) {
    await step(page, i);
    expect(await page.evaluate(() => { const M = (window as any).__gtm.three.missions; return [!!M.area, M.prompt]; })).toEqual([true, null]);
    await page.evaluate(() => { const M = (window as any).__gtm.three.missions, k = M.clue.position; M.h.onFoot(k.x + 1.5, k.z + 1, 0); });
    await page.waitForFunction(() => (window as any).__gtm.three.missions.prompt?.label === 'Guarda'); await page.evaluate(() => (window as any).__gtm.three.missions.prompt.run());
  }
  await skip(page); await pick(page, 0); await step(page, 6);
  // fallita prima di salire: alla ripresa l'auto è di nuovo lì
  await page.evaluate(() => (window as any).__gtm.three.missions.fail('Prova.')); await page.locator('.mi-card.fail button').first().click();
  await page.waitForFunction(() => { const M = (window as any).__gtm.three.missions; return M.i === 6 && !M.hold && !!M.car; }, null, { timeout: 60000 });
  expect(await page.evaluate(() => { const t = (window as any).__gtm.three; return [t.santiago.money, t.missions.clue]; })).toEqual([100, null]);
  await board(page); await step(page, 8); await arrive(page); await skip(page);
  await page.waitForFunction(() => !(window as any).__gtm.three.missions.active, null, { timeout: 60000 });
  expect(await page.evaluate(() => { const t = (window as any).__gtm.three; return [t.story.has('s06'), t.santiago.money]; })).toEqual([true, 100 + 700 + 900 + 900]);
  expect(errors).toEqual([]);
});

test('missione «Oche in autostrada»: si spingono nel recinto, le auto le fanno volare via', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await begin(page, 's16'); await skip(page); await step(page, 1);
  // Santiago dietro all'oca: lei va verso il recinto
  const near = await page.evaluate(async () => { const t = (window as any).__gtm.three, G = t.missions.geese, g = G.list[7], p = G.pen, d = () => Math.hypot(g.x - p.x, g.z - p.z), a = d(), l = a; t.santiago.place(g.x + ((g.x - p.x) / l) * 2, g.z + ((g.z - p.z) / l) * 2, 0); await new Promise((r) => setTimeout(r, 1500)); return a - d(); });
  expect(near).toBeGreaterThan(1.5);
  // una investita vola via, le altre entrano: missione finita con sette
  await page.evaluate(() => { const G = (window as any).__gtm.three.missions.geese; G.list.forEach((g: any, i: number) => { if (i) { g.x = G.pen.x + (i - 4) * 0.4; g.z = G.pen.z; } else { g.st = 'lost'; g.t = 0; } }); });
  await skip(page); await pick(page, 1); await skip(page);
  await page.waitForFunction(() => !(window as any).__gtm.three.missions.active, null, { timeout: 60000 });
  expect(await page.evaluate(() => { const t = (window as any).__gtm.three; return [t.story.has('s16'), t.santiago.money, t.missions.pens, t.missions.geese]; })).toEqual([true, 750, null, null]);
  expect(errors).toEqual([]);
});
