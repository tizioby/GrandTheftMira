import { expect, test } from '@playwright/test';

test('guida: tachimetro, traffico che non si pianta, pattuglia che compare vicina e insegue', async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 20 && !(window as any).__gtm.three.world.pending, null, { timeout: 60_000 });
  const speedo = page.locator('.speedo');
  await expect(speedo).not.toHaveClass(/on/);
  // il traffico simulato per un minuto: quasi nessuno fermo
  const still = await page.evaluate(() => {
    const t = (window as any).__gtm.three, V = t.vehicles, q = t.santiago.pos.clone(); let n = 0, stop = 0; const at = new Map();
    for (let i = 0; i < 60 * 30; i++) { V.update(1 / 30, q.x + 6, q.z + 12, null, []); for (const c of V.cars) if (V.isTraffic(c)) { n++; const f = Math.abs(c.speed) < 0.6 ? (at.get(c) ?? 0) + 1 : 0; at.set(c, f); if (f > 120) stop++; } }
    return n ? stop / n : 1;
  });
  expect(still).toBeLessThan(0.12);
  // in auto: velocità sul tachimetro, che non copre i pulsanti
  await page.evaluate(() => {
    const t = (window as any).__gtm.three, V = t.vehicles, p = t.santiago.pos;
    const c = V.cars.filter((c: any) => V.isTraffic(c)).sort((a: any, b: any) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0];
    t.pilot = (dt: number, c: any) => c.update(dt, { throttle: 0.5, steer: 0, handbrake: false }, t.world); t.missions.h.drive(c);
  });
  await expect(speedo).toHaveClass(/on/);
  await expect.poll(async () => Number(await speedo.locator('b').textContent()), { timeout: 15_000 }).toBeGreaterThan(5);
  if (isMobile) for (const k of ['.b-hand', '.p-brake', '.p-gas']) {
    const [a, b] = [await speedo.boundingBox(), await page.locator(k).boundingBox()];
    expect(a && b && a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y, k).toBeFalsy();
  }
  // la pattuglia compare vicina
  await page.evaluate(() => { const t = (window as any).__gtm.three, c = t.driving; t.pilot = (dt: number, c: any) => c.update(dt, { throttle: 0, steer: 0, handbrake: true }, t.world); t.police.raise(2, c.pos.x, c.pos.z); });
  await page.waitForFunction(() => (window as any).__gtm.three.police.units.length > 0, null, { timeout: 40_000 });
  const d = await page.evaluate(() => { const t = (window as any).__gtm.three, u = t.police.units[0].car, c = t.driving; return Math.hypot(u.pos.x - c.pos.x, u.pos.z - c.pos.z); });
  expect(d).toBeLessThan(150);
  // col tempo si calmano, e più stelle ci sono più ci vuole
  const calm = await page.evaluate(() => { const P = (window as any).__gtm.three.police, at = (stars: number, heat: number) => { P.stars = stars; P.heat = heat; return P.calm; }; const r = [at(1, 10), at(1, 45), at(5, 45), at(5, 115)]; P.clear(); return r; });
  expect(calm).toEqual([0, 1, 0, 1]);
  expect(errors).toEqual([]);
});
