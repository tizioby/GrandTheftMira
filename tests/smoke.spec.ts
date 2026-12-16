import { test, expect } from '@playwright/test';

// Il gioco deve aprirsi senza errori in console e disegnare frame.
test('il gioco si apre senza errori', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('./');
  await expect(page.locator('#game')).toBeVisible();
  await page.waitForTimeout(4000);

  // se il gioco espone lo stato di debug, controlla che stia girando
  const frames = await page.evaluate(() => (window as any).__gtm?.frames ?? -1);
  if (frames !== -1) expect(frames).toBeGreaterThan(5);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('Santiago cammina con la tastiera', async ({ page, isMobile }) => {
  test.skip(isMobile, 'solo PC');
  await page.goto('./');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 10);
  const start = await page.evaluate(() => (window as any).__gtm.three.santiago.pos.clone());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1500);
  await page.keyboard.up('KeyW');
  const end = await page.evaluate(() => (window as any).__gtm.three.santiago.pos.clone());
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(1);
});
