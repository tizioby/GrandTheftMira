import { test, expect, type Page } from '@playwright/test';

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
