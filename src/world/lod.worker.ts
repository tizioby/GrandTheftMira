// Worker che prepara le versioni leggere dei modelli (meshoptimizer, MIT): stessi vertici, un quarto dei triangoli.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

export interface LodRequest { id: number; pos: Float32Array; index: Uint32Array | null; attr: Float32Array | null; ratio: number }
export interface LodReply { id: number; index: Uint16Array | Uint32Array; hi: number; lo: number }

self.onmessage = async (e: MessageEvent<LodRequest>) => {
  await MeshoptSimplifier.ready;
  const { id, pos, attr, ratio } = e.data, n = pos.length / 3;
  const index = e.data.index ?? Uint32Array.from({ length: n }, (_, i) => i);
  const target = Math.floor((index.length * ratio) / 3) * 3;
  // attributi (colore e tipo di materiale delle auto): pesano nella scelta, così vetri e vernice non si mescolano
  const [lo] = attr
    ? MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, attr, 4, [0.3, 0.3, 0.3, 0.5], null, target, 0.02, ['Permissive'])
    : MeshoptSimplifier.simplify(index, pos, 3, target, 0.02, ['Permissive']);
  const all = n > 65535 ? new Uint32Array(index.length + lo.length) : new Uint16Array(index.length + lo.length);
  all.set(index); all.set(lo, index.length);
  const r: LodReply = { id, index: all, hi: index.length, lo: lo.length };
  (self as unknown as Worker).postMessage(r, [all.buffer as ArrayBuffer]);
};
