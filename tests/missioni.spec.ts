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
  expect(await page.evaluate(() => { const t = (window as any).__gtm.three; return [t.story.has('s01'), t.santiago.money, t.fleet.street[0].model.id, t.missions.open.some((e: any) => e.id === 's02')]; })).toEqual([true, 350, 'rondine-aldo', false]); // la prossima di Wanda dopo 10 minuti (minigiochi.spec)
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
      for (const q of s.shots ?? []) { for (const [w] of q.lines ?? []) who(w); if (typeof q.l === 'string' && !m.cars[q.l]) who(q.l); for (const a of q.do ?? []) if (a[0] === 'car' || a[0] === 'uncar') { if (!m.cars[a[1]]) ko('auto ' + a[1]); } else if (a[0] !== 'prop') who(a[1]); }
      // foto, ascolto, furti, risse e pedinamenti
      const props = new Set((s.stage ?? []).filter((a: any) => a[0] === 'prop').map((a: any) => a[1])), there = new Set((s.stage ?? []).map((a: any) => a[1]));
      for (const a of s.stage ?? []) if (a[0] === 'car') { if (!m.cars[a[1]]) ko('auto ' + a[1]); } else if (a[0] !== 'prop') who(a[1]);
      for (const g of s.guards ?? []) { who(g.who); if (!there.has(g.who)) ko(`passo ${i}: guardia ${g.who} non in scena`); }
      for (const q of s.pics ?? []) for (const w of [...q.who, ...(q.face ? [q.face] : []), ...(q.swap ? [q.swap.da] : [])]) if (!there.has(w)) ko(`passo ${i}: in foto ${w}`);
      if (s.t === 'spy') { who(s.who); for (const [w] of s.lines) who(w); }
      if (s.t === 'take' && !props.has(s.prop)) ko(`passo ${i}: oggetto ${s.prop}`);
      if (s.t === 'brawl') s.who.forEach(who);
      if (s.t === 'tail') { stop(s.from[0]); if (!m.cars[s.car]) ko('auto ' + s.car); }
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
  // (se proprio in quel momento la prende un'auto del traffico vola via: si riprova con un'altra)
  const near = await page.evaluate(async () => {
    const t = (window as any).__gtm.three, G = t.missions.geese, p = G.pen;
    for (const k of [7, 5, 3]) {
      const g = G.list[k], d = () => Math.hypot(g.x - p.x, g.z - p.z), a = d(); if (g.st !== 'out') continue;
      t.santiago.place(g.x + ((g.x - p.x) / a) * 2, g.z + ((g.z - p.z) / a) * 2, 0); await new Promise((r) => setTimeout(r, 1500));
      if (g.st !== 'lost') return a - d();
    }
    return -1;
  });
  expect(near).toBeGreaterThan(1.5);
  // una investita vola via, le altre entrano: missione finita con sette
  await page.evaluate(() => { const G = (window as any).__gtm.three.missions.geese; G.list.forEach((g: any, i: number) => { if (i) { g.x = G.pen.x + (i - 4) * 0.4; g.z = G.pen.z; } else { g.st = 'lost'; g.t = 0; } }); });
  await skip(page); await pick(page, 1); await skip(page);
  await page.waitForFunction(() => !(window as any).__gtm.three.missions.active, null, { timeout: 60000 });
  expect(await page.evaluate(() => { const t = (window as any).__gtm.three; return [t.story.has('s16'), t.santiago.money, t.missions.pens, t.missions.geese]; })).toEqual([true, 750, null, null]);
  expect(errors).toEqual([]);
});

const M3 = (page: Page, f: string) => page.evaluate((f) => new Function('t', 'M', 'return ' + f)((window as any).__gtm.three, (window as any).__gtm.three.missions), f);
const over = (page: Page) => page.waitForFunction(() => !(window as any).__gtm.three.missions.active, null, { timeout: 60000 });
const retry = (page: Page) => page.locator('.mi-card.fail button').first().click();

test('missione «Paparazzo»: tre foto di nascosto, i cespugli coprono, i gorilla vedono', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await begin(page, 's08'); await skip(page); await step(page, 1); await board(page); await step(page, 2); await arrive(page); await step(page, 3);
  // in piedi davanti a un gorilla: scoperto, si riprende dalla strada
  await page.evaluate(() => { const M = (window as any).__gtm.three.missions; (window as any).__v = setInterval(() => { const g = M.watch?.people[0]; if (g) M.h.onFoot(g.pos.x + Math.sin(g.heading) * 4, g.pos.z + Math.cos(g.heading) * 4, 0); }, 50); });
  await expect(page.locator('.mi-card.fail')).toBeVisible({ timeout: 30000 });
  await page.evaluate(() => clearInterval((window as any).__v)); await retry(page); await step(page, 3);
  const shoot = async (x: number, z: number, n: number) => {
    await page.evaluate(([x, z]) => { const t = (window as any).__gtm.three, M = t.missions; M.h.onFoot(x, z, 0); if (!t.santiago.crouching) t.santiago.toggleCrouch(); }, [x, z]);
    await page.waitForFunction(() => (window as any).__gtm.three.missions.prompt?.label === 'Fotocamera'); await M3(page, 'M.prompt.run()');
    await page.waitForFunction((n) => { const M = (window as any).__gtm.three.missions, q = M.m.steps[3].pics[n], o = M.spotOf(q.who[0]); M.h.lookAt(o.x, o.z); return !M.judge(q); }, n, { timeout: 40000 });
    await M3(page, 'M.shootPic()'); await page.waitForFunction((n) => { const M = (window as any).__gtm.three.missions; return M.i === 4 || M.pic === n + 1 && M.shot < 0; }, n, { timeout: 20000 });
    if (n < 2) await M3(page, 'M.lens.open && M.lower()');
  };
  await shoot(1764.6, -975, 0); await shoot(1764.6, -975, 1);
  expect(await page.evaluate(() => (localStorage.getItem('gtm-prima') ?? '').startsWith('data:image/jpeg'))).toBe(true);
  expect(await M3(page, 't.world.leafy(1764.6, 1.05, -975, 1764.6, 1.05, -974) || [...t.world.chunks].some((c) => { const b = c.props?.bushes; return b?.length && !t.world.leafy(b[0] - 5, 0.6, b[1], b[0] + 5, 0.6, b[1]); })')).toBe(false);
  await shoot(1776.6, -976, 2); await step(page, 4);
  expect(await M3(page, '[M.lens.open, M.watch]')).toEqual([false, null]);
  expect(errors).toEqual([]);
});

test('missione «Rifiuti»: chi sta attaccato al furgone viene scoperto', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await begin(page, 's09'); await skip(page); await step(page, 1); await board(page);
  const tailing = () => page.waitForFunction(() => { const M = (window as any).__gtm.three.missions; return M.i === 2 && !M.hold && M.tail?.car.speed > 5 && M.stepT > 6; }, null, { timeout: 60000 });
  await tailing();
  await page.evaluate(() => { (window as any).__v = setInterval(() => { const t = (window as any).__gtm.three, c = t.missions.tail?.car; if (c && t.driving) t.driving.place(c.pos.x - Math.sin(c.heading) * 9, c.pos.z - Math.cos(c.heading) * 9, c.heading); }, 30); });
  await expect(page.locator('.mi-card.fail')).toContainText('specchietto', { timeout: 40000 });
  await page.evaluate(() => clearInterval((window as any).__v)); await retry(page); await tailing();
  expect(await M3(page, 't.vehicles.cars.filter((c) => c === M.tail.car).length')).toBe(1);
  expect(errors).toEqual([]);
});

test('missione «Prima pagina»: la foto finisce sul giornale', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await begin(page, 's10'); await skip(page); await step(page, 1); await board(page); await step(page, 2); await arrive(page);
  await skip(page); await pick(page, 1); await step(page, 5);
  expect(await M3(page, 'M.clock > 200')).toBe(true);
  await M3(page, 'M.advance()');
  await page.waitForFunction(() => { const i = document.querySelector('.mi-page img') as HTMLImageElement | null; return !!i?.complete && i.naturalWidth > 0; }, null, { timeout: 60000 });
  await skip(page); await over(page);
  await expect(page.locator('.mi-page')).toHaveCount(0);
  expect(await M3(page, "[t.story.has('s10'), t.santiago.money]")).toEqual([true, 2200]);
  expect(errors).toEqual([]);
});

test('missione «La statua rubata»: vista dalla guardia, poi presa di notte e riportata', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await begin(page, 's11'); await skip(page); await step(page, 1); await board(page); await step(page, 2); await arrive(page);
  await skip(page); await pick(page, 0); await skip(page); await step(page, 5);
  await page.evaluate(() => { const M = (window as any).__gtm.three.missions; (window as any).__v = setInterval(() => { const g = M.watch?.people[0]; if (g) M.h.onFoot(g.pos.x + Math.sin(g.heading) * 4, g.pos.z + Math.cos(g.heading) * 4, 0); }, 50); });
  await expect(page.locator('.mi-card.fail')).toBeVisible({ timeout: 30000 });
  await page.evaluate(() => clearInterval((window as any).__v)); await retry(page); await step(page, 5);
  await page.evaluate(() => { const t = (window as any).__gtm.three, M = t.missions, k = M.props.get('statua').position; M.h.onFoot(k.x + 1, k.z + 0.6, 0); });
  await page.waitForFunction(() => (window as any).__gtm.three.missions.prompt); await M3(page, 'M.prompt.run()');
  await step(page, 7); await board(page); await step(page, 8); await arrive(page); await skip(page); await over(page);
  expect(await M3(page, "[t.story.has('s11'), t.santiago.money, M.props.size]")).toEqual([true, 1100, 0]);
  expect(errors).toEqual([]);
});

test('missione «La statua rubata»: a pugni Dino e Walter si arrendono, senza polizia', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await begin(page, 's11'); await skip(page); await step(page, 1); await board(page); await step(page, 2); await arrive(page);
  await skip(page); await pick(page, 1); await step(page, 6);
  await page.evaluate(() => { const M = (window as any).__gtm.three.missions; M.h.onFoot(876, 931, 3); });
  await page.waitForFunction(() => (window as any).__gtm.three.santiago.health < 100, null, { timeout: 30000 });
  await page.evaluate(() => { const t = (window as any).__gtm.three, M = t.missions; for (const u of M.thugs) for (let i = 0; i < 5; i++) u.p.hit(45, t.camera.position.clone().set(0, 0, 1)); });
  await step(page, 7);
  expect(await M3(page, "[M.cast.get('dino').alive, M.cast.get('walter').alive, t.police.stars, t.police.call]")).toEqual([true, true, 0, null]);
  expect(errors).toEqual([]);
});

test('missione «Notte al cimitero»: si ascolta tra le tombe, poi Ottorino prima del treno', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await begin(page, 's12'); await skip(page); await step(page, 1); await board(page); await step(page, 2); await arrive(page); await step(page, 3);
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.missions.h.onFoot(910, -401, 0); if (!t.santiago.crouching) t.santiago.toggleCrouch(); });
  await skip(page); await pick(page, 0); await step(page, 5); await board(page); await step(page, 6);
  expect(await M3(page, 'M.clock > 150')).toBe(true);
  await arrive(page); await skip(page); await over(page);
  expect(await M3(page, "[t.story.has('s12'), t.santiago.money]")).toEqual([true, 1150]);
  expect(errors).toEqual([]);
});
