import { test } from '@playwright/test';

// Misura (solo con PERF=1): costo in CPU del caricamento dei blocchi mentre si attraversa Mira a 30 m/s.
test('attraversa Mira e misura i picchi di caricamento', async ({ page, isMobile }) => {
  test.skip(!process.env.PERF || isMobile, 'solo con PERF=1');
  test.setTimeout(180000);
  await page.goto('./?gioca');
  await page.waitForFunction(() => (window as any).__gtm?.frames > 5);
  const out = await page.evaluate(async () => {
    const t = (window as any).__gtm.three, w = t.world, times: number[] = [];
    t.renderer.setAnimationLoop(null); // solo CPU: il gioco si ferma e chiamiamo noi l'aggiornamento dei blocchi
    // percorso: piazza → ovest → est verso Oriago, 1 m per "frame" (60 m/s a 60 fps: caso peggiore)
    const path = [[0, 0], [-1000, 200], [0, 0], [3000, 1000]];
    for (let k = 0; k + 1 < path.length; k++) {
      const [ax, az] = path[k], [bx, bz] = path[k + 1], L = Math.hypot(bx - ax, bz - az);
      for (let d = 0; d < L; d += 1) {
        const s = performance.now();
        w.update(ax + ((bx - ax) * d) / L, az + ((bz - az) * d) / L, 200);
        times.push(performance.now() - s);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    times.sort((a, b) => a - b);
    const q = (p: number) => times[Math.floor(times.length * p)].toFixed(1);
    return { frames: times.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: times[times.length - 1].toFixed(1), chunks: w.chunkCount };
  });
  console.log(JSON.stringify(out));
});
