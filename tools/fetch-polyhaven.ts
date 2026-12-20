// Scarica da Poly Haven (CC0, API pubblica https://api.polyhaven.com) i modelli elencati in tools/decor-list.ts:
// glTF, vertici e sola texture del colore a 1k, in .downloads/polyhaven/<id>/ (non versionato). Salta quelli già scaricati.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DECOR, DECOR2 } from './decor-list.ts';

const OUT = '.downloads/polyhaven', headers = { 'User-Agent': 'browser-game-asset-fetch/1.0' };
const get = async (u: string) => { const r = await fetch(u, { headers }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
async function one(id: string) {
  const dir = join(OUT, id);
  if (existsSync(join(dir, 'ok'))) return;
  const g = (await (await get(`https://api.polyhaven.com/files/${id}`)).json()).gltf['1k'].gltf;
  const files: [string, string][] = [[`${id}.gltf`, g.url]];
  for (const [p, f] of Object.entries<any>(g.include)) if (/\.bin$/.test(p) || /_diff_|_diffuse_|_col_|_color_/i.test(p)) files.push([p, f.url]);
  for (const [p, u] of files) {
    if (p.includes('..') || !u.startsWith('https://dl.polyhaven.org/')) throw new Error(`percorso sospetto: ${p} ${u}`);
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), Buffer.from(await (await get(u)).arrayBuffer()));
  }
  writeFileSync(join(dir, 'ok'), '');
  console.log(id, files.length - 2, 'texture');
}
const todo = Object.keys({ ...DECOR, ...DECOR2 });
await Promise.all(Array.from({ length: 4 }, async () => { for (let id; (id = todo.shift());) await one(id).catch((e) => console.error('ERRORE', id, e.message)); }));
