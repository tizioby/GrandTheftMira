// Decorazioni dei negozi da Poly Haven (CC0, scaricate da tools/fetch-polyhaven.ts): ogni modello diventa una mesh sola
// con pochi triangoli, base a terra e centro in pianta; i colori di tutti finiscono in un'unica texture (decor.webp),
// così in un negozio tutte le decorazioni insieme costano un disegno solo. Un nodo per modello, col suo nome.
import { Document } from '@gltf-transform/core';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { io } from './rig.ts';
import { DECOR as SMALL, DECOR2 as BIG } from './decor-list.ts';

// node tools/build-decor.ts → decor (negozi); node tools/build-decor.ts 2 → decor2 (stanze grandi)
const second = process.argv[2] === '2', DECOR = second ? BIG : SMALL, FILE = second ? 'decor2' : 'decor';
const SRC = '.downloads/polyhaven', OUT = `public/assets/models/${FILE}.glb`, TEX = `public/assets/tex/${FILE}.webp`, SIZE = 2048, PAD = 3;
await MeshoptSimplifier.ready;

interface Tile { key: string; size: number; data: Buffer | [number, number, number]; x: number; y: number }
interface Corner { p: number[]; n: number[]; uv: [number, number] }
const tiles = new Map<string, Tile>();
const models: { name: string; tris: { tile: Tile; c: Corner[] }[] }[] = [];

for (const name of Object.keys(DECOR)) {
  const dir = join(SRC, name), json = JSON.parse(readFileSync(join(dir, `${name}.gltf`), 'utf8'));
  // solo il colore: le altre texture non sono state scaricate
  for (const m of json.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; delete m.extensions;
    if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.metallicRoughnessTexture;
  }
  const resources: Record<string, Uint8Array> = {};
  for (const b of json.buffers) resources[b.uri] = readFileSync(join(dir, decodeURIComponent(b.uri)));
  const blank = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#888' } }).png().toBuffer();
  for (const i of json.images ?? []) { const f = join(dir, decodeURIComponent(i.uri)); resources[i.uri] = existsSync(f) ? readFileSync(f) : blank; }
  const src = await io.readJSON({ json, resources });
  const box = new THREE.Box3();
  const tris: { tile: Tile; c: Corner[] }[] = [];
  for (const node of src.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const mw = new THREE.Matrix4().fromArray(node.getWorldMatrix()), nm = new THREE.Matrix3().getNormalMatrix(mw);
    for (const p of mesh.listPrimitives()) {
      const mat = p.getMaterial(), img = mat?.getBaseColorTexture()?.getImage(), f = mat?.getBaseColorFactor() ?? [1, 1, 1, 1];
      if (/glass/i.test(mat?.getName() ?? '') && mat?.getAlphaMode() === 'BLEND') continue; // vetri: opachi coprirebbero quello che c'è dietro
      const key = `${name}/${mat?.getName() ?? ''}`;
      if (!tiles.has(key)) tiles.set(key, { key, size: 0, data: img ? Buffer.from(img) : [f[0], f[1], f[2]], x: 0, y: 0 });
      const tile = tiles.get(key)!;
      const P = p.getAttribute('POSITION')!, N = p.getAttribute('NORMAL'), T = p.getAttribute('TEXCOORD_0'), I = p.getIndices();
      const n = I ? I.getCount() : P.getCount();
      for (let i = 0; i < n; i += 3) {
        const c: Corner[] = [0, 1, 2].map((k) => {
          const j = I ? I.getScalar(i + k) : i + k;
          const v = new THREE.Vector3().fromArray(P.getElement(j, [])).applyMatrix4(mw);
          box.expandByPoint(v);
          const nn = N ? new THREE.Vector3().fromArray(N.getElement(j, [])).applyMatrix3(nm).normalize() : new THREE.Vector3(0, 1, 0);
          return { p: v.toArray(), n: nn.toArray(), uv: (T ? T.getElement(j, []) : [0.5, 0.5]) as [number, number] };
        });
        // texture ripetuta: ogni triangolo riportato nel primo riquadro
        for (const a of [0, 1] as const) {
          const o = Math.floor((c[0].uv[a] + c[1].uv[a] + c[2].uv[a]) / 3);
          for (const q of c) q.uv[a] = Math.min(1, Math.max(0, q.uv[a] - o));
        }
        tris.push({ tile, c });
      }
    }
  }
  const ctr = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  for (const t of tris) for (const q of t.c) { q.p[0] -= ctr.x; q.p[1] -= box.min.y; q.p[2] -= ctr.z; }
  // riquadro più grande alla parte che copre più superficie di un oggetto grande
  const own = [...tiles.values()].filter((t) => t.key.startsWith(`${name}/`)), big = Math.max(sz.x, sz.y, sz.z) > 0.6;
  const count = (t: Tile) => tris.filter((q) => q.tile === t).length;
  own.sort((a, b) => count(b) - count(a)).forEach((t, i) => { t.size = Array.isArray(t.data) ? 16 : big && i === 0 ? 256 : i < 2 ? 128 : 64; });
  models.push({ name, tris });
}
// ---------- texture comune: quadrati che sono potenze di due, dal più grande: si incastrano senza sprechi ----------
const list = [...tiles.values()].sort((a, b) => b.size - a.size);
{
  const free: { x: number; y: number; s: number }[] = [{ x: 0, y: 0, s: SIZE }];
  for (const t of list) {
    free.sort((a, b) => a.s - b.s);
    let i = free.findIndex((q) => q.s >= t.size);
    if (i < 0) throw new Error(`texture comune piena: ${list.map((t) => t.size ** 2).reduce((a, b) => a + b) / SIZE ** 2}`);
    let q = free.splice(i, 1)[0];
    while (q.s > t.size) { const h = q.s / 2; free.push({ x: q.x + h, y: q.y, s: h }, { x: q.x, y: q.y + h, s: h }, { x: q.x + h, y: q.y + h, s: h }); q = { x: q.x, y: q.y, s: h }; }
    t.x = q.x; t.y = q.y;
  }
}
const layers: sharp.OverlayOptions[] = [];
for (const t of list) {
  const inner = t.size - PAD * 2;
  const img = Array.isArray(t.data)
    ? sharp({ create: { width: inner, height: inner, channels: 3, background: { r: 255 * t.data[0] ** (1 / 2.2), g: 255 * t.data[1] ** (1 / 2.2), b: 255 * t.data[2] ** (1 / 2.2) } } })
    : sharp(t.data).resize(inner, inner, { fit: 'fill' }).removeAlpha();
  layers.push({ input: await img.extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer(), left: t.x, top: t.y });
}
await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: '#777' } }).composite(layers).webp({ quality: 82 }).toFile(TEX);

// ---------- modelli ----------
const out = new Document(), buf = out.createBuffer(), scene = out.createScene('decorazioni');
const mat = out.createMaterial('decor').setRoughnessFactor(0.65).setMetallicFactor(0);
let total = 0;
for (const m of models) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], seen = new Map<string, number>();
  for (const { tile, c } of m.tris) for (const q of c) {
    const inner = tile.size - PAD * 2, u = (tile.x + PAD + q.uv[0] * inner) / SIZE, v = (tile.y + PAD + q.uv[1] * inner) / SIZE;
    const k = [...q.p.map((x) => x.toFixed(4)), ...q.n.map((x) => x.toFixed(1)), u.toFixed(4), v.toFixed(4)].join();
    let i = seen.get(k);
    if (i === undefined) { i = pos.length / 3; seen.set(k, i); pos.push(...q.p); nor.push(...q.n); uv.push(u, v); }
    idx.push(i);
  }
  const target = DECOR[m.name] * 3, P = new Float32Array(pos);
  let I: Uint32Array = new Uint32Array(idx);
  if (I.length > target) {
    const n = pos.length / 3, at = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) at.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2] * 8, uv[i * 2 + 1] * 8], i * 5);
    // errore stretto: con uno largo i pezzi staccati (sedute, pagine) spariscono del tutto
    const a = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, at, 5, [0.2, 0.2, 0.2, 0.3, 0.3], null, target, 0.03)[0];
    const b = a.length > target * 1.25 ? MeshoptSimplifier.simplify(I, P, 3, target, 0.03)[0] : a;
    I = new Uint32Array(b.length < a.length ? b : a);
  }
  const map = new Map<number, number>(), keep: number[] = [];
  const J = I.map((i) => { let k = map.get(i); if (k === undefined) { k = keep.length; map.set(i, k); keep.push(i); } return k; });
  const acc = (type: 'VEC3' | 'VEC2', a: number[], s: number) => out.createAccessor().setBuffer(buf).setType(type).setArray(new Float32Array(keep.flatMap((i) => a.slice(i * s, i * s + s))));
  const prim = out.createPrimitive().setMaterial(mat).setIndices(out.createAccessor().setBuffer(buf).setType('SCALAR').setArray(new Uint16Array(J)))
    .setAttribute('POSITION', acc('VEC3', pos, 3)).setAttribute('NORMAL', acc('VEC3', nor, 3)).setAttribute('TEXCOORD_0', acc('VEC2', uv, 2));
  scene.addChild(out.createNode(m.name).setMesh(out.createMesh(m.name).addPrimitive(prim)));
  const t = J.length / 3; total += t;
  if (t > DECOR[m.name] * 1.3) console.log('più del previsto:', m.name, t, 'invece di', DECOR[m.name]);
}
await out.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(OUT, out);
console.log('scritto', OUT, models.length, 'modelli', total, 'triangoli,', list.length, 'riquadri');
