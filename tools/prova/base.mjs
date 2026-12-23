// Apre il gioco dal server di sviluppo (porta 5173) per le prove. Foto in .prof/foto/ (non versionata).
import { chromium } from 'playwright';
import fs from 'node:fs';
export const FOTO = '.prof/foto';
fs.mkdirSync(FOTO, { recursive: true });
const TEL = { hasTouch: true, isMobile: true, deviceScaleFactor: 1, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1' };

/** `tel`: schermo e tocco da iPhone. `ora`: ora del gioco. Restituisce anche `errori`, riempito man mano */
export async function start({ w = 720, h = 405, tel = false, ora = 14 } = {}) {
  const br = await chromium.launch({ args: ['--enable-precise-memory-info', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const cx = await br.newContext(tel ? { viewport: { width: 812, height: 375 }, ...TEL } : { viewport: { width: w, height: h } });
  const pg = await cx.newPage(), errori = [];
  pg.on('pageerror', (e) => { errori.push(e.message); console.log('ERRORE', e.stack); });
  pg.on('console', (m) => { if (m.type() === 'error') { errori.push(m.text()); console.log('CONSOLE', m.text()); } });
  pg.on('crash', () => console.log('CRASH (o browser chiuso a forza dal limite di tempo)'));
  await pg.addInitScript((o) => localStorage.setItem('gtm-ora', String(o)), ora);
  await pg.goto('http://localhost:5173/?gioca');
  await pg.waitForFunction(() => window.__gtm?.frames > 20, null, { timeout: 90000 });
  /** porta Santiago in un punto e aspetta che la città sia costruita */
  const go = async (x, z, h = 0) => {
    await pg.evaluate(([x, z, h]) => { const t = __gtm.three; t.santiago.place(x, z, h); t.follow.yaw = h + Math.PI; t.follow.snap(); }, [x, z, h]);
    await pg.waitForFunction(() => !__gtm.three.world.pending, null, { timeout: 60000, polling: 200 });
  };
  /** entra nel negozio di tipo `t` vicino a (x, z) */
  const enter = async (t, x, z) => {
    await go(x, z);
    await pg.waitForFunction(([t, x, z]) => { const g = __gtm.three, s = [...g.world.chunks].flatMap((c) => c.shops).find((s) => s.shop.t === t && Math.hypot(s.x - x, s.z - z) < 15); if (!s) return false; g.santiago.place(s.x + s.nx * 0.8, s.z + s.nz * 0.8, 0); return true; }, [t, x, z], { timeout: 60000, polling: 200 });
    await pg.waitForTimeout(250); await pg.keyboard.press('KeyE');
    await pg.waitForFunction(() => __gtm.inside && __gtm.three.people.shop.length, null, { timeout: 15000 }); await pg.waitForTimeout(700);
  };
  /** telecamera ferma in p, che guarda l */
  const camera = (p, l) => pg.evaluate(([p, l]) => { const t = __gtm.three; t.follow.update = () => { t.camera.position.set(...p); t.camera.lookAt(...l); }; }, [p, l]);
  const foto = (nome) => pg.screenshot({ path: `${FOTO}/${nome}.png` });
  return { br, pg, go, enter, camera, foto, errori };
}
/** argomenti `nome=valore` */
export const opzioni = (a) => Object.fromEntries(a.map((s) => { const i = s.indexOf('='); return i < 0 ? [s, '1'] : [s.slice(0, i), s.slice(i + 1)]; }));
