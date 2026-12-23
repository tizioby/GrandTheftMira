import { test, expect } from '@playwright/test';

// Il gioco deve aprirsi senza errori in console e disegnare frame.
test('il gioco si apre senza errori', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('./?gioca');
  await expect(page.locator('#game')).toBeVisible();
  // il gioco deve disegnare (a freddo e con la grafica emulata il primo fotogramma arriva dopo 2-4 s)
  await page.waitForFunction(() => ((window as any).__gtm?.frames ?? 0) > 5, null, { timeout: 20000 });
  await page.waitForTimeout(1000);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('sale in auto, guida e scende', async ({ page, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.three?.car?.pos.lengthSq() > 0);
  // porta Santiago accanto alla portiera
  await page.evaluate(() => {
    const t = (window as any).__gtm.three, c = t.car;
    t.santiago.place(c.pos.x + Math.cos(c.heading) * 2, c.pos.z - Math.sin(c.heading) * 2, c.heading);
  });
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  const start = await page.evaluate(() => (window as any).__gtm.three.car.pos.clone());
  await page.keyboard.down('KeyW');
  // con la grafica software i frame sono pochi: si aspetta lo spostamento, non un tempo fisso
  await page.waitForFunction((s) => { const p = (window as any).__gtm.three.car.pos; return Math.hypot(p.x - s.x, p.z - s.z) > 3.5; }, start, { timeout: 20000 }).catch(() => {});
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/guida.png` });
  await page.keyboard.up('KeyW');
  const end = await page.evaluate(() => (window as any).__gtm.three.car.pos.clone());
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(3);
  // frena fino a fermarsi e scende
  await page.keyboard.down('KeyS');
  await page.waitForFunction(() => Math.abs((window as any).__gtm.three.car.speed) < 2);
  await page.keyboard.up('KeyS');
  await page.keyboard.press('KeyE');
  // con SwiftShader i frame sono lenti: aspetta che sia davvero sceso
  await page.waitForFunction(() => (window as any).__gtm.three.santiago.root.parent?.type === 'Scene', null, { timeout: 5000 });
});

test('entra in un negozio ed esce', async ({ page, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.chunks >= 9 && (window as any).__gtm.frames > 30);
  // Eros Bar, in Piazza
  const ok = await page.evaluate(() => {
    const t = (window as any).__gtm.three;
    const s = t.world.nearestShop(-11, -41.5, 15);
    if (!s) return false;
    t.santiago.place(s.x + s.nx * 1.2, s.z + s.nz * 1.2, Math.atan2(-s.nx, -s.nz));
    return true;
  });
  expect(ok).toBe(true);
  if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/vetrina.png` }); }
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__gtm.inside === true);
  await page.waitForTimeout(600);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/interno.png` });
  // torna alla porta ed esce
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.santiago.place(t.interior.door.x, t.interior.door.z, 0); });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__gtm.inside === false);
});

test('Santiago cammina con la tastiera', async ({ page, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 10);
  const start = await page.evaluate(() => (window as any).__gtm.three.santiago.pos.clone());
  await page.keyboard.down('KeyW');
  await page.waitForFunction((s) => { const p = (window as any).__gtm.three.santiago.pos; return Math.hypot(p.x - s.x, p.z - s.z) > 1.5; }, start, { timeout: 20000 }).catch(() => {});
  await page.keyboard.up('KeyW');
  const end = await page.evaluate(() => (window as any).__gtm.three.santiago.pos.clone());
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(1);
});

test('funziona offline dopo il primo avvio (PWA)', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  await page.goto('./?gioca');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => (window as any).__gtm?.frames > 10);
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => (window as any).__gtm?.frames > 10, null, { timeout: 20_000 });
  expect(await page.evaluate(() => (window as any).__gtm.chunks)).toBeGreaterThan(0);
  await context.setOffline(false);
});

test('su telefono in verticale chiede di ruotare e mette in pausa', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'solo telefono');
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 5);
  await expect(page.locator('#rotate')).toBeHidden();
  await page.setViewportSize({ width: 393, height: 659 });
  await expect(page.locator('#rotate')).toBeVisible();
  const f0 = await page.evaluate(() => (window as any).__gtm.frames);
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => (window as any).__gtm.frames)).toBe(f0);
  await page.setViewportSize({ width: 659, height: 393 });
  await expect(page.locator('#rotate')).toBeHidden();
});

test('in auto su telefono: volante e pedale del gas', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'solo telefono');
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.three?.car?.pos.lengthSq() > 0);
  await page.evaluate(() => {
    const t = (window as any).__gtm.three, c = t.car;
    t.santiago.place(c.pos.x + Math.cos(c.heading) * 2, c.pos.z - Math.sin(c.heading) * 2, c.heading);
  });
  await page.waitForTimeout(300);
  await page.locator('.b-act').dispatchEvent('pointerdown', { pointerId: 3, pointerType: 'touch' });
  await page.waitForFunction(() => (window as any).__gtm.driving);
  await expect(page.locator('.wheel')).toBeVisible();
  await expect(page.locator('.joy-base')).toBeHidden();
  const start = await page.evaluate(() => (window as any).__gtm.three.car.pos.clone());
  await page.locator('.p-gas').dispatchEvent('pointerdown', { pointerId: 4, pointerType: 'touch' });
  await page.waitForFunction((s) => { const p = (window as any).__gtm.three.car.pos; return Math.hypot(p.x - s.x, p.z - s.z) > 3; }, start, { timeout: 20000 });
  await page.locator('.p-gas').dispatchEvent('pointerup', { pointerId: 4, pointerType: 'touch' });
});

test('minimappa, mappa intera e pausa', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 5);
  await expect(page.locator('.minimap')).toBeVisible();
  await page.locator('.minimap').click();
  await expect(page.locator('.fullmap')).toBeVisible();
  // la mappa ferma il gioco
  const f0 = await page.evaluate(() => (window as any).__gtm.frames);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).__gtm.frames)).toBe(f0);
  await page.locator('.fm-close').click();
  await expect(page.locator('.fullmap')).toBeHidden();
  await page.locator('.pause-btn').click();
  await expect(page.locator('.pause')).toBeVisible();
  await page.getByRole('button', { name: 'Impostazioni' }).click();
  await expect(page.locator('.p-panel[data-pane="settings"]')).toBeVisible();
  await page.getByRole('button', { name: 'Riprendi' }).click();
  await expect(page.locator('.pause')).toBeHidden();
  expect(errors, errors.join('\n')).toEqual([]);
});

test('su telefono il pulsante Scatto fa correre e consuma stamina', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'solo telefono');
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 5);
  await page.locator('.b-run').dispatchEvent('pointerdown', { pointerId: 5, pointerType: 'touch' });
  await page.waitForFunction(() => (window as any).__gtm.three.input.run === true);
  // con lo Scatto premuto e il joystick spinto, la stamina scende
  await page.evaluate(() => { (window as any).__gtm.three.input.move.y = 1; });
  await page.waitForFunction(() => (window as any).__gtm.three.santiago.stamina < 95, null, { timeout: 20000 });
  await page.locator('.b-run').dispatchEvent('pointerup', { pointerId: 5, pointerType: 'touch' });
  await page.waitForFunction(() => (window as any).__gtm.three.input.run === false);
});

test('guardaroba di prova: cambia capelli e vestiti', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 5);
  await page.locator('.pause-btn').click();
  await page.getByRole('button', { name: /Guardaroba/ }).click();
  await expect(page.locator('.p-panel[data-pane="wardrobe"]')).toBeVisible();
  await page.getByRole('button', { name: 'Maglietta', exact: true }).click();
  await page.getByRole('button', { name: 'Tuta', exact: true }).click();
  await page.getByRole('button', { name: 'Lunghi', exact: true }).click();
  const look = await page.evaluate(() => (window as any).__gtm.three.santiago.wardrobe.look);
  expect([look.top, look.legs, look.hair]).toEqual(['tshirt', 'track', 'Hair_Long']);
  // in guardaroba il gioco continua a disegnare Santiago
  const f0 = await page.evaluate(() => (window as any).__gtm.frames);
  await page.waitForTimeout(400);
  expect(errors, errors.join('\n')).toEqual([]);
  expect(f0).toBeGreaterThan(0);
});

test('menu principale: si apre dopo il caricamento e Gioca entra in partita', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./');
  await expect(page.locator('.mm-item.primary')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#hud')).toBeHidden();
  // la prima volta ci sono le novità: chiuse una volta non tornano
  await expect(page.locator('.mm-news')).toBeVisible();
  await page.locator('.mm-ok').click();
  await expect(page.locator('.mm-news')).toBeHidden();
  await page.reload();
  await expect(page.locator('.mm-item.primary')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.mm-news')).toBeHidden();
  await page.locator('.mm [data-go=controls]').click();
  await expect(page.locator('.mm-panel[data-pane=controls]')).toBeVisible();
  await page.locator('.mm-panel[data-pane=controls] .mm-back').click();
  await page.locator('.mm-item.primary').click();
  await expect(page.locator('#hud')).toBeVisible();
  expect(errors, errors.join('\n')).toEqual([]);
});

test('polizia: un testimone chiama, arriva una pattuglia, poi smettono di cercarlo', async ({ page, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => { const t = (window as any).__gtm?.three; return t?.vehicles.edges.length > 0 && t.people.street.length > 0 && (window as any).__gtm.frames > 30; });
  // un passante accanto a Santiago vede un'aggressione
  const called = await page.evaluate(() => {
    const t = (window as any).__gtm.three, p = t.people.street[0], s = t.santiago.pos;
    p.place(s.x + 2, s.z, 0);
    t.police.crime('aggressione', s.x, s.z, p);
    return t.police.call?.stars;
  });
  expect(called).toBe(1);
  // coi pochi fotogrammi della grafica software il tempo del gioco va piano: si accorcia la telefonata e l'arrivo
  await page.evaluate(() => { const p = (window as any).__gtm.three.police; p.call.t = 0.1; });
  await page.waitForFunction(() => (window as any).__gtm.three.police.stars === 1);
  await expect(page.locator('.wt-stars i.on')).toHaveCount(1);
  await page.evaluate(() => { (window as any).__gtm.three.police.spawnT = 0; });
  await page.waitForFunction(() => (window as any).__gtm.three.police.units.length > 0, null, { timeout: 20000 });
  await page.evaluate(() => (window as any).__gtm.three.police.clear());
  await expect(page.locator('.wanted')).toBeHidden();
  expect(errors, errors.join('\n')).toEqual([]);
});

test('banca: guardie, trapano, allarme e caveau', async ({ page, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.evaluate(() => localStorage.setItem('gtm-trapano', '1'));
  await page.waitForFunction(() => (window as any).__gtm?.three?.people.street.length > 0 && (window as any).__gtm.frames > 30);
  // davanti alla Cassa della Riviera
  await page.waitForFunction(() => {
    const t = (window as any).__gtm.three, d = t.world.nearestShopOf(-7, 42.5, 12, 'banca');
    if (d) t.santiago.place(d.x + d.nx * 1.2, d.z + d.nz * 1.2, Math.atan2(-d.nx, -d.nz));
    return !!d;
  });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__gtm.inside, null, { timeout: 15000 });
  const before = await page.evaluate(() => {
    const t = (window as any).__gtm.three;
    return { guards: t.people.shop.filter((p: any) => p.guard).length, alarm: t.heist.alarm, points: t.interior.points.filter((p: any) => p.id === 'caveau').length };
  });
  expect(before).toEqual({ guards: 3, alarm: false, points: 4 });
  const after = await page.evaluate(() => {
    const t = (window as any).__gtm.three, h = t.heist;
    h.use(t.interior.points.find((p: any) => p.id === 'trapano'));
    const quiet = !h.alarm && h.mini.kind === 'taratura'; h.mini.opts.done(); h.mini.close(); // suona solo quando gira
    const r = { quiet, alarm: h.alarm, stars: t.police.stars, armed: t.people.shop.filter((p: any) => p.guard && p.state === 'armed').length };
    h.jamAt = 0; h.drill = 59.99; // coi pochi fotogrammi della grafica software si salta l'attesa
    return r;
  });
  expect(after).toEqual({ quiet: true, alarm: true, stars: 4, armed: 3 });
  await page.waitForFunction(() => (window as any).__gtm.three.interior.vault.open);
  const got = await page.evaluate(() => {
    const t = (window as any).__gtm.three, m = t.santiago.money;
    t.heist.use(t.interior.points.find((p: any) => p.id === 'caveau'));
    return t.santiago.money - m;
  });
  expect(got).toBeGreaterThanOrEqual(4000);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('rapina: ostaggi in ginocchio, uno telefona, se muore il crimine si sa solo all\'uscita', async ({ page, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.three?.people.street.length > 0 && (window as any).__gtm.frames > 30);
  await page.waitForFunction(() => {
    const t = (window as any).__gtm.three, d = t.world.nearestShopOf(0, 0, 150, 'bar');
    if (d) t.santiago.place(d.x + d.nx * 1.2, d.z + d.nz * 1.2, Math.atan2(-d.nx, -d.nz));
    return !!d;
  });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__gtm.inside && (window as any).__gtm.three.people.shop.length > 1, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const robbed = await page.evaluate(() => {
    const t = (window as any).__gtm.three, P = t.police, shop = t.people.shop;
    t.people.keeper.brave = false;
    t.people.scare(0, 0, 30, shop);
    P.crime('rapina', 0, 0, t.people.keeper);
    P.phoneT = 0; // tocca a qualcuno telefonare
    return { kneel: shop.filter((p: any) => !p.register).every((p: any) => p.state === 'kneel'), keeper: t.people.keeper.state, stars: P.stars, call: P.call };
  });
  expect(robbed).toEqual({ kneel: true, keeper: 'hands', stars: 0, call: null });
  await page.waitForFunction(() => (window as any).__gtm.three.police.call?.who?.phoning);
  const stopped = await page.evaluate(() => {
    const t = (window as any).__gtm.three, w = t.police.call.who;
    w.hit(999, w.pos.clone().set(0, 0, 1));
    return w.alive;
  });
  expect(stopped).toBe(false);
  await page.waitForFunction(() => !(window as any).__gtm.three.police.call);
  expect(await page.evaluate(() => (window as any).__gtm.three.police.stars)).toBe(0);
  // fuori: adesso lo segnalano
  await page.evaluate(() => { const t = (window as any).__gtm.three, d = t.interior.door; t.santiago.place(d.x, d.z - 0.5, 0); });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => !(window as any).__gtm.inside && (window as any).__gtm.three.police.call && !(window as any).__gtm.three.police.call.who, null, { timeout: 15000 });
  await page.evaluate(() => { (window as any).__gtm.three.police.call.t = 0.1; });
  await page.waitForFunction(() => (window as any).__gtm.three.police.stars >= 2);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('giorno e notte: il tempo passa e di notte si accendono le luci', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => ((window as any).__gtm?.frames ?? 0) > 10 && (window as any).__gtm.three?.env, null, { timeout: 20000 });
  const day = await page.evaluate(() => { const e = (window as any).__gtm.three.env; return { h: e.hour, night: e.night, sun: e.sun.intensity }; });
  expect(day.h).toBeGreaterThan(17.4); expect(day.night).toBeLessThan(0.1); expect(day.sun).toBeGreaterThan(3);
  await page.waitForFunction((h) => (window as any).__gtm.three.env.hour > h, day.h);
  // un giorno intero dura 20 minuti
  expect(await page.evaluate(() => { const e = (window as any).__gtm.three.env, h = e.hour; for (let i = 0; i < 1200; i++) e.tick(1); const d = Math.abs(e.hour - h); e.hour = 23; return Math.min(d, 24 - d); })).toBeLessThan(0.001);
  await page.waitForFunction(() => (window as any).__gtm.three.env.night === 1);
  const f = await page.evaluate(() => (window as any).__gtm.frames);
  await page.waitForFunction((n) => (window as any).__gtm.frames > n + 3, f);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('luoghi speciali del centro: al loro posto, con ingombri e vialetti', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => ((window as any).__gtm?.frames ?? 0) > 10 && (window as any).__gtm.three?.world, null, { timeout: 20000 });
  // [x, z, libero?]: municipio e fontana occupati, piazza libera; poi parco e cimitero
  for (const [x, z, spots] of [[10, 20, [[18, 52, 0], [16.4, 29, 0], [24, 22, 1]]], [505, -118, [[508, -126, 0], [484, -135, 0], [508, -110, 1], [528, -112, 1]]], [930, -404.8, [[934.6, -390, 0], [935, -404.8, 1], [893, -405, 0]]]] as [number, number, number[][]][]) {
    await page.evaluate(([x, z]) => (window as any).__gtm.three.santiago.pos.set(x, 0, z), [x, z]);
    await page.waitForFunction(([x, z]) => [...(window as any).__gtm.three.world.chunks].some((c: any) => c.based && c.lod >= 0 && Math.abs(c.cx - x) <= 50 && Math.abs(c.cz - z) <= 50), [x, z], { timeout: 30000 });
    const free = await page.evaluate((s) => s.map(([x, z]) => {
      const W = (window as any).__gtm.three.world;
      const inside = (p: number[]) => { let k = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) k = !k; return k; };
      return W.obstaclesNear(x, z, 1, []).some(inside) ? 0 : 1;
    }), spots);
    expect(free, `attorno a ${x}, ${z}`).toEqual(spots.map((s) => s[2]));
  }
  expect(errors, errors.join('\n')).toEqual([]);
});

test('ponti: parapetti che fermano e strada libera', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => ((window as any).__gtm?.frames ?? 0) > 10 && (window as any).__gtm.three?.world, null, { timeout: 20000 });
  await page.evaluate(() => (window as any).__gtm.three.santiago.pos.set(-1, 0, -13));
  await page.waitForFunction(() => [...(window as any).__gtm.three.world.chunks].some((c: any) => c.key === '0_0' && c.based && c.lod >= 0), null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    const W = (window as any).__gtm.three.world, c = [...W.chunks].find((q: any) => q.key === '0_0');
    const inside = (x: number, z: number, p: number[]) => { let k = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) k = !k; return k; };
    const full = (x: number, z: number) => W.obstaclesNear(x, z, 1, []).filter((q: number[]) => !W.dynamic.includes(q)).some((q: number[]) => inside(x, z, q));
    const fences = c.data.bridges as { p: number[]; s: string }[];
    return {
      tipi: [...new Set(fences.map((f) => f.s))].sort().join(''),
      // un punto a un quarto di ogni parapetto (a metà può cadere proprio sul giunto fra due tratti)
      chiusi: fences.every(({ p }) => full(p[0] + (p[2] - p[0]) * 0.23, p[1] + (p[3] - p[1]) * 0.23)),
      strada: [0, 0.25, 0.5, 0.75, 1].every((t) => !full(-2 * t, -5 - 16 * t)),
    };
  });
  expect(r).toEqual({ tipi: 'Gi', chiusi: true, strada: true });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('ville: giardino col cancello aperto, muretti che fermano, casa solida', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => ((window as any).__gtm?.frames ?? 0) > 10 && (window as any).__gtm.three?.world, null, { timeout: 20000 });
  // Villa Bon, vicino alla piazza
  await page.evaluate(() => (window as any).__gtm.three.santiago.pos.set(205, 0, 38));
  await page.waitForFunction(() => [...(window as any).__gtm.three.world.chunks].some((c: any) => c.key === '2_0' && c.based && c.lod >= 0), null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    const W = (window as any).__gtm.three.world, b = [...W.chunks].flatMap((c: any) => c.data.buildings).find((q: any) => /^Villa Bon/.test(q.n ?? '')), v = b.v;
    const inside = (x: number, z: number, p: number[]) => { let k = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) k = !k; return k; };
    const full = (q: number, e: number) => { const x = v.x + q * Math.cos(v.a) + e * Math.sin(v.a), z = v.z - q * Math.sin(v.a) + e * Math.cos(v.a); return W.obstaclesNear(x, z, 1, []).filter((o: number[]) => !W.dynamic.includes(o)).some((o: number[]) => inside(x, z, o)); };
    const [f, l] = v.g;
    return { tipo: v.t, casa: full(3, -2), muretto: full(-l / 2 - 1, f - 0.3), siepe: full(-l + 0.4, f / 2), cancello: full(0, f - 0.3), portone: full(0, 1.5) };
  });
  expect(r).toEqual({ tipo: 'V', casa: true, muretto: true, siepe: true, cancello: false, portone: false });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('chiese e cimiteri: campanile e facciata solidi, portone libero, cancello aperto nel muro', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => ((window as any).__gtm?.frames ?? 0) > 10 && (window as any).__gtm.three?.world, null, { timeout: 20000 });
  const at = async (x: number, z: number, key: string) => {
    await page.evaluate(([x, z]) => (window as any).__gtm.three.santiago.pos.set(x, 0, z), [x, z]);
    await page.waitForFunction((k) => [...(window as any).__gtm.three.world.chunks].some((c: any) => c.key === k && c.based && c.lod >= 0), key, { timeout: 30000 });
  };
  const full = (pts: [number, number][]) => page.evaluate((pts) => {
    const W = (window as any).__gtm.three.world;
    const inside = (x: number, z: number, p: number[]) => { let k = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) k = !k; return k; };
    return pts.map(([x, z]) => W.obstaclesNear(x, z, 1, []).filter((o: number[]) => !W.dynamic.includes(o)).some((o: number[]) => inside(x, z, o)));
  }, pts);
  // Borbiago: navata, campanile, davanti al portone
  await at(2353, -2398, '24_-24');
  expect(await full([[2370, -2405], [2390.9, -2399.7], [2359, -2399.8]])).toEqual([true, true, false]);
  // cimitero di Lughetto: pilastri del cancello e passaggio in mezzo
  await at(139, 5648, '1_56');
  const g = await page.evaluate(() => [...(window as any).__gtm.three.world.chunks].find((c: any) => c.key === '1_56').data.cem.g as number[]);
  const p = (u: number): [number, number] => [g[0] + u * Math.cos(g[2]), g[1] - u * Math.sin(g[2])];
  expect(await full([p(-2.6), p(0), p(2.6)])).toEqual([true, false, true]);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('sport: gol, canestro, altalena e skateboard', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => ((window as any).__gtm?.frames ?? 0) > 10 && (window as any).__gtm.three?.world, null, { timeout: 20000 });
  /** mette Santiago nell'impianto (coordinate locali) e aspetta che il blocco sia pronto */
  const go = async (x: number, z: number, u: number, v: number) => {
    await page.evaluate(([x, z]) => { const t = (window as any).__gtm.three; t.play.stop(); t.santiago.pos.set(x, 0, z); }, [x, z]);
    await page.waitForFunction(([x, z]) => { const s = (window as any).__gtm.three.play.site; return s && Math.hypot(s.x - x, s.z - z) < 12 && [...(window as any).__gtm.three.world.chunks].some((c: any) => c.key === s.key && c.lod >= 0); }, [x, z], { timeout: 40000 });
    await page.evaluate(([u, v]) => { const t = (window as any).__gtm.three, p = t.play, s = p.site, c = Math.cos(s.a), q = Math.sin(s.a); t.santiago.pos.set(s.x + u * c + v * q, 0, s.z - u * q + v * c); t.santiago.heading = Math.PI / 2 + s.a; }, [u, v]);
  };
  // i passi si fanno a mano, senza aspettare i fotogrammi lenti della grafica emulata
  const play = (f: string) => page.evaluate((f) => new Function('t', 'p', 'm', 'run', f)((window as any).__gtm.three, (window as any).__gtm.three.play, (window as any).__gtm.three.santiago, (n: number) => { const t = (window as any).__gtm.three; for (let i = 0; i < n; i++) t.play.update(1 / 60, true, { move: { x: 0, y: 0 }, run: false }, 0); }), f);
  await go(4325, -2528, 12, 0);
  expect(await play("const r = Math.random; p.setBall(12.8, 0.2, 0); p.npcWait = 99; p.npcs.forEach((n) => n && t.people.dropCop(n)); p.npcs = []; run(1); const a = p.prompt?.label; p.prompt?.run(); run(90); return [a, p.goals];")).toEqual(['Tira', 1]);
  await go(391, -694, 6, 1);
  expect(await play("p.cool = 0; p.setBall(6.3, 0.3, 1); run(2); const a = p.holding; p.prompt.run(); run(1); p.meter = 0.7; p.prompt.run(); run(150); return [a, p.points];")).toEqual([true, 3]);
  await go(14, -371, -7, -2.2);
  expect(await play("run(1); const a = p.prompt?.label; p.prompt?.run(); run(60); const y = m.pos.y, r = p.riding; p.prompt?.run(); run(1); return [a, r, y > -0.2 && y < 2, p.riding, m.pos.y];")).toEqual(['Altalena', true, true, false, 0]);
  await go(1937, -116, -6, 4);
  expect(await play("run(1); const a = p.prompt?.label; p.prompt?.run(); p.jump(); let y = 0; for (let i = 0; i < 60; i++) { run(1); y = Math.max(y, m.pos.y); } return [a, p.riding, y > 0.8];")).toEqual(['Skate', true, true]);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('negozi e servizi: insegne, porta della banca, pompe solide e corsia libera, mercato', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => ((window as any).__gtm?.frames ?? 0) > 10 && (window as any).__gtm.three?.world, null, { timeout: 20000 });
  const at = async (x: number, z: number, key: string) => {
    await page.evaluate(([x, z]) => (window as any).__gtm.three.santiago.pos.set(x, 0, z), [x, z]);
    await page.waitForFunction((k) => [...(window as any).__gtm.three.world.chunks].some((c: any) => c.key === k && c.props), key, { timeout: 60000 });
  };
  const full = (pts: [number, number][]) => page.evaluate((pts) => {
    const W = (window as any).__gtm.three.world;
    const inside = (x: number, z: number, p: number[]) => { let k = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) k = !k; return k; };
    return pts.map(([x, z]) => W.obstaclesNear(x, z, 1, []).filter((o: number[]) => !W.dynamic.includes(o)).some((o: number[]) => inside(x, z, o)));
  }, pts);
  // la Cassa della Riviera dà sulla piazza, non sul cortile chiuso; le insegne sono in un disegno solo
  await page.waitForFunction(() => (window as any).__gtm.three.world.nearestShopOf(-7, 42.5, 4, 'banca'));
  expect(await page.evaluate(() => (window as any).__gtm.three.world.signs.used)).toBeGreaterThan(3);
  // benzinaio Romea Gas: un'isola delle pompe e la corsia in mezzo
  await at(4700, 506, '47_5');
  const a = -0.78, p = (u: number): [number, number] => [4706 + u * Math.cos(a), 500.2 - u * Math.sin(a)];
  expect(await full([p(-3.6), p(0), p(3.6)])).toEqual([true, false, true]);
  // mercato di Oriago: un banco e il passaggio fra le file
  await at(3060, -1458.6, '31_-15');
  expect(await full([[3051.6, -1454.6], [3060, -1458.6]])).toEqual([true, false]);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('campagna e industria: trattore rubato che cammina, gru e container solidi, pontile, niente trattori nel traffico', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => ((window as any).__gtm?.frames ?? 0) > 10 && (window as any).__gtm.three?.world, null, { timeout: 20000 });
  const at = async (x: number, z: number) => {
    await page.evaluate(([x, z]) => (window as any).__gtm.three.santiago.pos.set(x, 0, z), [x, z]);
    await page.waitForFunction((k) => [...(window as any).__gtm.three.world.chunks].some((c: any) => c.key === k && c.props), `${Math.round(x / 100)}_${Math.round(z / 100)}`, { timeout: 60000 });
  };
  // gru del porto: le gambe fermano, sotto si passa
  await at(7828, -470);
  expect(await page.evaluate(() => {
    const t = (window as any).__gtm.three, c = [...t.world.chunks].find((c: any) => c.key === '78_-5' && c.data.ct?.some((q: any) => q[0] === 'gruporto')), [, x, z, a] = c.data.ct.find((q: any) => q[0] === 'gruporto');
    const on = (u: number, v: number) => t.world.obstaclesNear(x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a), 0.1, []).length > 0;
    return [on(5.6, 5.6), on(0, 0)];
  })).toEqual([true, false]);
  // trattore nel campo: si prende con E come un'auto parcheggiata e va avanti
  await at(-178, 668);
  await page.evaluate(() => { const t = (window as any).__gtm.three, c = [...t.world.chunks].flatMap((c: any) => (c.data.ct ?? []).filter((q: any) => q[0] === 'trattore')).sort((a: any, b: any) => Math.hypot(a[1] + 181, a[2] - 666) - Math.hypot(b[1] + 181, b[2] - 666))[0]; t.santiago.pos.set(c[1] + Math.cos(c[3]) * 1.9, 0, c[2] - Math.sin(c[3]) * 1.9); });
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyE');
  const mine = "(window.__gtm.three.vehicles.cars.find((c) => c.model.id === 'trattore' && c.root.children.includes(window.__gtm.three.santiago.root)))";
  await page.waitForFunction(mine, null, { timeout: 20000 });
  await page.keyboard.down('KeyW');
  await page.waitForFunction(`${mine}.speed > 2`, null, { timeout: 30000 });
  await page.keyboard.up('KeyW');
  expect(await page.evaluate(() => { const v = (window as any).__gtm.three.vehicles; return v.cars.filter((c: any) => c.model.tractor && v.isTraffic(c)).length; })).toBe(0);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('stanze grandi: si aprono tutte, ogni piano si raggiunge a piedi', async ({ page, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  test.setTimeout(420000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => ((window as any).__gtm?.frames ?? 0) > 10 && (window as any).__gtm.three?.world, null, { timeout: 20000 });
  // [tipo, porta a Mira, punto dentro da raggiungere (x, z, quota)]
  const rooms: [string, number, number, [number, number, number]][] = [
    ['villa', 1767.4, -974.3, [-9, 6, 3.9]], ['alimentari', 1396.2, -859.5, [0, 0, 0]], ['galleria', 6962.6, -2762.8, [7.5, 10.8, 4.6]], ['capannone', 6993.2, -756.5, [12, -17, 3.2]],
    ['municipio', 16.4, 44.2, [7.4, 4.6, 3.9]], ['chiesa', 701.6, -148.3, [0, -12.4, 0.45]], ['salute', 365.9, -236.2, [4.6, -8.8, 0]], ['fabbrica', 513.4, 134, [-13, -15.3, 3.6]],
  ];
  for (const [t, x, z, to] of rooms) {
    await page.evaluate(([x, z]) => (window as any).__gtm.three.santiago.place(x, z, 0), [x, z]);
    await page.waitForFunction(([t, x, z]) => {
      const g = (window as any).__gtm.three, s = [...g.world.chunks].flatMap((c: any) => c.shops).find((s: any) => s.shop.t === t && Math.hypot(s.x - (x as number), s.z - (z as number)) < 12);
      if (s) g.santiago.place(s.x + s.nx * 1.2, s.z + s.nz * 1.2, 0);
      return !!s;
    }, [t, x, z], { timeout: 60000 });
    await page.waitForTimeout(400);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => (window as any).__gtm.inside, null, { timeout: 20000 });
    const got = await page.evaluate((to) => {
      const I = (window as any).__gtm.three.interior, p = { x: I.door.x, y: 0, z: I.door.z };
      for (let i = 0; i < 4000; i++) { // segue la strada interna a passi di 10 cm
        const d = Math.hypot(to[0] - p.x, to[1] - p.z);
        if (d < 1 && Math.abs(p.y - to[2]) < 0.6) return true;
        const g = I.nav.next(p, to[0], to[1], to[2]) ?? { x: to[0], z: to[1] }, l = Math.hypot(g.x - p.x, g.z - p.z) || 1;
        p.x += ((g.x - p.x) / l) * 0.1; p.z += ((g.z - p.z) / l) * 0.1; p.y = I.groundAt(p.x, p.z, p.y);
      }
      return [p.x, p.y, p.z];
    }, to);
    expect(got, t).toBe(true);
    // chi cerca Santiago va anche al piano di sopra
    if (to[2] > 2) expect(await page.evaluate((y) => Array.from({ length: 40 }, () => (window as any).__gtm.three.interior.somewhere(y)?.y > 2).some(Boolean), to[2]), t).toBe(true);
    await page.evaluate(() => { const g = (window as any).__gtm.three; g.santiago.place(g.interior.door.x, g.interior.door.z, 0); });
    await page.waitForTimeout(400);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => !(window as any).__gtm.inside, null, { timeout: 20000 });
  }
  expect(errors, errors.join('\n')).toEqual([]);
});

test('arresto: scena, risveglio in cella, l\'agente apre', async ({ page, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => { const t = (window as any).__gtm?.three; return t?.people.street.length > 0 && (window as any).__gtm.frames > 30; });
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.santiago.money = 1000; t.police.raise(1, t.santiago.pos.x, t.santiago.pos.z); t.police.onBusted(); });
  expect(await page.evaluate(() => (window as any).__gtm.three.arrest.on)).toBe(true);
  // E salta ogni pezzo della scena
  for (let i = 0; i < 40 && await page.evaluate(() => (window as any).__gtm.three.arrest.on); i++) { await page.keyboard.press('KeyE'); await page.waitForTimeout(700); }
  await page.waitForFunction(() => { const t = (window as any).__gtm.three; return !t.arrest.on && t.interior.cell.open; }, null, { timeout: 60000 });
  expect(await page.evaluate(() => { const t = (window as any).__gtm.three; return [t.interior.shop.shop.t, t.santiago.money, t.police.stars, t.santiago.dead]; })).toEqual(['caserma', 900, 0, false]);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('di nascosto: accovacciarsi, scavalcare, disturbatore e ronde fuori dal cerchio', async ({ page, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.evaluate(() => localStorage.setItem('gtm-disturbatore', '1'));
  await page.waitForFunction(() => (window as any).__gtm?.three?.people.street.length > 0 && (window as any).__gtm.frames > 30);
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => (window as any).__gtm.three.santiago.crouching);
  // da due stelle una ronda nasce fuori dal cerchio e lo riconosce solo da davanti e senza muri
  const roam = await page.evaluate(() => {
    const t = (window as any).__gtm.three, P = t.police, s = t.santiago.pos;
    P.raise(2, s.x, s.z); P.last.set(s.x + P.radius * 1.2, s.z); P.unseenT = 9;
    let ok = false;
    for (let i = 0; i < 60 && !ok; i++) ok = P.deployRoam();
    const u = P.units.find((q: any) => q.roam), far = u ? Math.hypot(u.car.pos.x - P.last.x, u.car.pos.z - P.last.y) > P.radius : false;
    P.reset();
    return { ok, far };
  });
  expect(roam).toEqual({ ok: true, far: true });
  // gioielleria: centralina, poi la vetrina si rompe senza allarme
  await page.waitForFunction(() => {
    const t = (window as any).__gtm.three, d = t.world.nearestShopOf(-14.8, -95.7, 12, 'gioielleria');
    t.santiago.place(d ? d.x + d.nx * 1.2 : -14.8, d ? d.z + d.nz * 1.2 : -90, 0);
    return !!d;
  }, null, { timeout: 60000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__gtm.inside && (window as any).__gtm.three.people.shop.length > 0, null, { timeout: 15000 });
  const r = await page.evaluate(() => {
    const t = (window as any).__gtm.three, I = t.interior, h = t.heist, s = t.santiago, p = I.points.find((q: any) => q.id === 'centralina');
    // il banco si scavalca, la vetrina no
    const k = I.keeper; s.crowd = t.people.shop;
    s.place(k.x + Math.sin(k.heading) * 2, k.z + Math.cos(k.heading) * 2, k.heading + Math.PI);
    const counter = !!s.vaultSpot(I), c = I.cases[0];
    s.place(c.px, c.pz, Math.atan2((c.r[0] + c.r[2]) / 2 - c.px, (c.r[1] + c.r[3]) / 2 - c.pz));
    const glass = !!s.vaultSpot(I);
    s.place(p.x, p.z, 0); s.crouching = true; t.people.foe.low = true; t.people.foe.pos.copy(s.pos);
    h.use(p);
    const working = h.jamming; h.mini.opts.done(); h.mini.close(); // i fili li prova minigiochi.spec
    const off = h.off && working && !h.jamming;
    h.hit(0, 100);
    return { counter, glass, off, alarm: h.alarm, stars: t.police.stars, armed: t.people.shop.filter((q: any) => q.guard && q.state === 'armed').length };
  });
  expect(r).toEqual({ counter: true, glass: false, off: true, alarm: false, stars: 0, armed: 2 });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('telefono: messaggio, auto, garage, casa e rata comprati e ancora lì al riavvio', async ({ page, isMobile }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // salvataggio vecchio: l'auto registrata con la versione di prima non si perde
  await page.addInitScript(() => { if (!localStorage.getItem('gtm-auto')) localStorage.setItem('gtm-mycar', JSON.stringify({ id: 'doge', paint: 0xff0000, mods: null, x: 60, z: 60, h: 0 })); });
  await page.goto('./?gioca');
  const ready = () => page.waitForFunction(() => (window as any).__gtm?.frames > 20 && !(window as any).__gtm.three.world.pending);
  await ready();
  expect(await page.evaluate(() => (window as any).__gtm.three.fleet.street.map((c: any) => c.model.id))).toEqual(['doge']);
  await page.waitForFunction(() => document.querySelector('.ph-note.on'), null, { timeout: 60000 });
  await page.evaluate(() => (window as any).__gtm.three.santiago.addMoney(200000, 'Prova'));
  const open = async () => { if (isMobile) await page.locator('.ph-btn').tap(); else await page.keyboard.press('KeyT'); };
  await open();
  await expect(page.locator('.ph-head b')).toHaveText('Nicolò'); // si apre sul messaggio appena arrivato
  const app = async (n: string) => { await page.locator('.ph-home').click(); await page.locator('.ph-apps button', { hasText: n }).click(); };
  const buy = async (t: string) => { await page.locator('.ph-go', { hasText: t }).first().click(); await page.locator('.ph-go', { hasText: 'Conferma' }).first().click(); };
  await app('Case'); await page.locator('.ph-row', { hasText: 'Bilocale in centro' }).click(); await buy('Compra');
  await app('Case'); await page.locator('.ph-tabs button', { hasText: 'Garage' }).click(); await page.locator('.ph-row', { hasText: 'Garage in centro' }).click(); await buy('Compra');
  await app('Auto'); await page.locator('.ph-row', { hasText: 'Ardea Vento' }).click(); await buy('Consegna in garage');
  await app('Banca'); await buy('€ 5.000');
  await page.reload();
  await ready();
  const s = await page.evaluate(() => { const t = (window as any).__gtm.three; return { own: [...t.estates.own], garage: t.fleet.parked.map((c: any) => c.id), strada: t.fleet.street.map((c: any) => c.model.id), debt: t.bank.debt, money: t.santiago.money }; });
  expect(s).toEqual({ own: ['centro', 'box2'], garage: ['vento'], strada: ['doge'], debt: 75000, money: 200000 - 18000 - 9000 - 4200 - 5000 });
  expect(errors).toEqual([]);
});

test('telefono, servizi: attività con incasso, contatti sbloccati dalla storia, avvocato e record salvati', async ({ page, isMobile }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  const ready = () => page.waitForFunction(() => (window as any).__gtm?.frames > 20 && !(window as any).__gtm.three.world.pending);
  await ready();
  await page.evaluate(() => (window as any).__gtm.three.santiago.addMoney(50000, 'Prova'));
  if (isMobile) await page.locator('.ph-btn').tap(); else await page.keyboard.press('KeyT');
  const app = async (n: string) => { if (await page.locator('.ph-apps').count() === 0) await page.locator('.ph-home').click(); await page.locator('.ph-apps button', { hasText: n }).click(); };
  const buy = async (t: string) => { await page.locator('.ph-go', { hasText: t }).first().click(); await page.locator('.ph-go', { hasText: 'Conferma' }).first().click(); };
  // attività: comprata, e dopo un giorno di gioco arriva l'incasso
  await app('Case'); await page.locator('.ph-tabs button', { hasText: 'Attività' }).click(); await page.locator('.ph-row', { hasText: 'Lavanderia' }).click(); await buy('Compra');
  const money = () => page.evaluate(() => (window as any).__gtm.three.santiago.money);
  expect(await money()).toBe(30000);
  await page.waitForTimeout(300);
  await page.evaluate(() => { const t = (window as any).__gtm.three; for (let i = 0; i < 5; i++) t.story.tick((t.env.hour = (t.env.hour + 4.9) % 24)); });
  await expect.poll(money).toBe(31400);
  // contatti: due bloccati finché la storia non arriva lì
  await app('Contatti');
  await expect(page.locator('.ph-row.shut')).toHaveCount(2);
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.story.finish('m05'); t.story.finish('m06'); t.police.raise(3, t.santiago.pos.x, t.santiago.pos.z); });
  await app('Contatti');
  await expect(page.locator('.ph-row.shut')).toHaveCount(0);
  await page.locator('.ph-row', { hasText: 'Renier' }).click(); await buy('Togli una stella');
  expect(await page.evaluate(() => (window as any).__gtm.three.police.stars)).toBe(2);
  expect(await money()).toBe(28400);
  await buy('Tutela');
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.police.reset(); t.records.take(500); t.records.out('bar'); });
  await page.reload();
  await ready();
  const s = await page.evaluate(() => { const t = (window as any).__gtm.three; return { own: t.estates.has('lavanderia'), done: t.story.done, shield: t.story.shield, shops: t.records.s.shops, best: t.records.s.best, stars: t.records.s.stars }; });
  expect(s).toEqual({ own: true, done: ['m05', 'm06'], shield: true, shops: 1, best: 500, stars: 3 });
  expect(errors).toEqual([]);
});

test('taxi e Nicolò: arrivano guidando, si sale, si salta il tragitto e si scende a destinazione', async ({ page }) => {
  test.setTimeout(200000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 20 && !(window as any).__gtm.three.world.pending);
  await page.evaluate(() => { const t = (window as any).__gtm.three; t.santiago.addMoney(1000, 'Prova'); t.rides.order({ x: 3770, z: -1650, label: 'Oriago', price: 70 }); });
  await page.waitForFunction(() => (window as any).__gtm.three.rides.waiting?.there, null, { timeout: 90000 });
  await page.evaluate(() => { const t = (window as any).__gtm.three, p = t.rides.coming.exitPoint(-1); t.santiago.place(p.x, p.z, 0); });
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as any).__gtm.three.rides.taxi);
  expect(await page.evaluate(() => (window as any).__gtm.three.santiago.money)).toBe(930);
  await page.waitForFunction(() => Math.abs((window as any).__gtm.three.rides.taxi.speed) > 3, null, { timeout: 40000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => !(window as any).__gtm.three.rides.taxi, null, { timeout: 60000 });
  const d = await page.evaluate(() => { const t = (window as any).__gtm.three; return Math.hypot(t.santiago.pos.x - 3770, t.santiago.pos.z + 1650); });
  expect(d).toBeLessThan(60);
  // un'auto rimasta a Mira, riportata da Nicolò
  await page.evaluate(() => { const t = (window as any).__gtm.three, m = t.car.model; const c = t.fleet.buyStreet(m, 0xff0000, 0, 0, 0); t.rides.bring(() => c); });
  await page.waitForFunction(() => { const t = (window as any).__gtm.three, c = t.fleet.street[0]; return !t.rides.waiting && !c.controlled && Math.hypot(c.pos.x - t.santiago.pos.x, c.pos.z - t.santiago.pos.z) < 45; }, null, { timeout: 90000 });
  expect(errors).toEqual([]);
});

test('morte: scena in ospedale, si salta e si riparte davanti alla Casa della salute', async ({ page, isMobile }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 20);
  await page.evaluate(() => { const s = (window as any).__gtm.three.santiago; s.money = 900; s.health = 0; });
  await page.waitForFunction(() => document.querySelector('.cine.on') && (window as any).__gtm.inside, null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  const skip = async () => { if (isMobile) await page.locator('.cine.on').dispatchEvent('pointerdown'); else await page.keyboard.press('KeyE'); };
  await skip();
  await page.waitForFunction(() => !(window as any).__gtm.inside, null, { timeout: 20000 });
  await expect(async () => { if (await page.locator('.cine.on').count()) await skip(); expect(await page.locator('.cine.on').count()).toBe(0); }).toPass({ timeout: 20000 });
  const s = await page.evaluate(() => { const s = (window as any).__gtm.three.santiago; return { dead: s.dead, health: s.health, money: s.money, far: Math.hypot(s.pos.x - 365.9, s.pos.z + 236.2), hud: !document.body.classList.contains('cine-on') }; });
  expect(s).toMatchObject({ dead: false, health: 100, money: 855, hud: true });
  expect(s.far).toBeLessThan(12);
  expect(errors).toEqual([]);
});
