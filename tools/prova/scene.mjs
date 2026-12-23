// Foto di ogni inquadratura delle scene di una missione. node tools/prova/scene.mjs s01 0,3,7   (numeri dei passi; il primo dev'essere 0)
import { start } from './base.mjs';
const [id, ks = '0'] = process.argv.slice(2), { br, pg, foto } = await start();
try {
  await pg.waitForFunction(() => __gtm.three.missions.list.length); await pg.evaluate((id) => { void __gtm.three.missions.start(id); }, id);
  for (const k of ks.split(',').map(Number)) {
    if (k) await pg.evaluate(async (k) => { const M = __gtm.three.missions, m = M.m; let cp = null; for (let j = k; j >= 0; j--) if (m.steps[j].cp) { cp = m.steps[j].cp; break; } if (m.steps[k].if) M.flags.add(m.steps[k].if); M.endScene(); await M.restore(k, cp); }, k);
    await pg.waitForFunction((k) => { const M = __gtm.three.missions; return M.i === k && M.sc && !M.hold; }, k, { timeout: 60000 });
    const n = await pg.evaluate(() => __gtm.three.missions.sc.s.shots.length);
    for (let s = 0; s < n; s++) {
      await pg.waitForFunction((s) => { const q = __gtm.three.missions.sc; return !q || q.k >= s; }, s, { timeout: 30000 });
      await pg.waitForTimeout(1300); await foto(`${id}_${String(k).padStart(2, '0')}_${s}`);
      await pg.evaluate((s) => { const M = __gtm.three.missions; if (M.sc && M.sc.k === s && s + 1 < M.sc.s.shots.length) M.nextShot(); }, s);
    }
    await pg.evaluate(() => { const M = __gtm.three.missions; if (M.sc && M.sc.s.choice) M.nextShot(); }); await pg.waitForTimeout(500);
    if (await pg.evaluate(() => __gtm.three.missions.modal)) { await foto(`${id}_${String(k).padStart(2, '0')}_z`); await pg.keyboard.press('Digit1'); }
    console.log(id, k, 'inquadrature', n); await pg.waitForTimeout(300);
  }
} finally { await br.close(); }
