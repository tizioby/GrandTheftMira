// Versioni leggere dei modelli (LOD) senza geometrie in più: l'indice contiene prima i triangoli pieni e poi quelli leggeri,
// e al momento del disegno si sceglie quale parte usare. Da vicino si vede il modello pieno, da lontano e nelle ombre quello leggero.
// Finché il worker non ha risposto (o se non c'è) si disegna il modello pieno.
import * as THREE from 'three';
import type { LodReply, LodRequest } from './lod.worker';

let worker: Worker | null | undefined;
const waiting = new Map<number, THREE.BufferGeometry>();
let next = 0;

function getWorker() {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./lod.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<LodReply>) => {
      const { id, index, hi, lo } = e.data, geo = waiting.get(id);
      waiting.delete(id);
      if (!geo || geo.userData.lodId !== id) return; // nel frattempo la geometria è cambiata
      geo.setIndex(new THREE.BufferAttribute(index, 1));
      geo.setDrawRange(0, hi);
      geo.userData.lod = { hi, lo };
    };
    worker.onerror = () => { worker = null; waiting.clear(); };
  } catch { worker = null; }
  return worker;
}

/** chiede la versione leggera di una geometria; attr: attributo (vec4) da rispettare nella semplificazione; fine: sfoltisce anche il modello pieno */
export function addLod(geo: THREE.BufferGeometry, ratio = 0.25, attr?: string, fine = 0) {
  geo.userData.lod = undefined;
  geo.setDrawRange(0, Infinity);
  const id = (geo.userData.lodId = ++next), w = getWorker();
  if (!w) return geo;
  const p = geo.getAttribute('position'), pos = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { pos[i * 3] = p.getX(i); pos[i * 3 + 1] = p.getY(i); pos[i * 3 + 2] = p.getZ(i); }
  const index = geo.index ? Uint32Array.from(geo.index.array) : null;
  const a = attr ? Float32Array.from(geo.getAttribute(attr).array) : null;
  waiting.set(id, geo);
  const msg: LodRequest = { id, pos, index, attr: a, ratio, fine };
  w.postMessage(msg, [pos.buffer, ...(index ? [index.buffer] : []), ...(a ? [a.buffer] : [])] as ArrayBuffer[]);
  return geo;
}

/** copia con gli stessi vertici ma indice proprio (per non toccare geometrie usate anche altrove) */
export function shareGeometry(src: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
  if (src.index) g.setIndex(src.index);
  g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox;
  return g;
}

function pick(geo: THREE.BufferGeometry, light: boolean) {
  const l = geo.userData.lod as { hi: number; lo: number } | undefined;
  if (!l) return;
  if (light) geo.setDrawRange(l.hi, l.lo); else geo.setDrawRange(0, l.hi);
}
const _p = new THREE.Vector3(), _c = new THREE.Vector3();
/** distanza tra telecamera e oggetto (per gli instancing: dall'istanza più vicina) */
function distance(m: THREE.Mesh, cam: THREE.Camera) {
  const c = cam.matrixWorld.elements, inst = m as THREE.InstancedMesh;
  if (!inst.isInstancedMesh) return _p.setFromMatrixPosition(m.matrixWorld).distanceTo(_c.set(c[12], c[13], c[14]));
  const a = inst.instanceMatrix.array;
  let best = Infinity;
  for (let i = 0; i < inst.count; i++) best = Math.min(best, Math.hypot(a[i * 16 + 12] - c[12], a[i * 16 + 13] - c[13], a[i * 16 + 14] - c[14]));
  return best;
}
/** modello leggero oltre `far` metri (con lo zoom delle armi la distanza conta meno) e sempre nelle ombre */
export function useLod(m: THREE.Mesh, far: number) {
  m.onBeforeRender = (_r, _s, cam, geo) => pick(geo, distance(m, cam) * ((cam as THREE.PerspectiveCamera).fov ?? 60) / 60 > far);
  m.onAfterRender = (_r, _s, _c, geo) => pick(geo, false);
  m.onBeforeShadow = (_r, _o, _c, _sc, geo) => pick(geo, true);
  m.onAfterShadow = (_r, _o, _c, _sc, geo) => pick(geo, false);
}
