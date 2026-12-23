// Foto di un posto. node tools/prova/guarda.mjs <nome> <x> <z> [h] [ora=22] [tel] [da=x,y,z verso=x,y,z] [js="codice"] [tocca=".selettore;.altro"]
import { start, opzioni } from './base.mjs';
const [nome, x, z, ...r] = process.argv.slice(2), h = r[0] && !Number.isNaN(+r[0]) ? +r.shift() : 0, A = opzioni(r);
const { br, pg, go, camera, foto, errori } = await start({ tel: !!A.tel, ora: +(A.ora ?? 14), w: 1100, h: 620 });
try {
  await go(+x, +z, h);
  if (A.da) await camera(A.da.split(',').map(Number), A.verso.split(',').map(Number));
  if (A.js) console.log(JSON.stringify(await pg.evaluate(A.js)));
  for (const s of (A.tocca ?? '').split(';').filter(Boolean)) { const l = pg.locator(s).first(); await (A.tel ? l.tap({ timeout: 8000 }) : l.click({ timeout: 8000 })); await pg.waitForTimeout(350); }
  await pg.waitForTimeout(700); await foto(nome);
  console.log(nome, JSON.stringify(await pg.evaluate(() => ({ fps: __gtm.fps, triangoli: __gtm.three.renderer.info.render.triangles, disegni: __gtm.three.renderer.info.render.calls }))), 'errori', errori.length);
} finally { await br.close(); }
