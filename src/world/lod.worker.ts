// Worker che prepara le versioni leggere dei modelli (meshoptimizer, MIT): stessi vertici, un quarto dei triangoli.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

export interface LodRequest { id: number; pos: Float32Array; index: Uint32Array | null; attr: Float32Array | null; ratio: number; /** quanto può scostarsi il modello pieno (0 = lasciarlo com'è) */ fine?: number }
export interface LodReply { id: number; index: Uint16Array | Uint32Array; hi: number; lo: number }

self.onmessage = async (e: MessageEvent<LodRequest>) => {
  await MeshoptSimplifier.ready;
  const { id, pos, attr, ratio } = e.data, n = pos.length / 3;
  let index: Uint32Array = e.data.index ?? Uint32Array.from({ length: n }, (_, i) => i);
  // anche il modello pieno: via i triangoli in più sulle superfici piatte, senza che si veda
  if (e.data.fine && attr) index = MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, attr, 4, [0.3, 0.3, 0.3, 0.5], null, 0, e.data.fine)[0];
  const target = Math.floor(((e.data.index?.length ?? n) * ratio) / 3) * 3;
  // attributi (colore e tipo di materiale delle auto): pesano nella scelta, così vetri e vernice non si mescolano
  const [lo] = attr
    ? MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, attr, 4, [0.3, 0.3, 0.3, 0.5], null, target, 0.02, ['Permissive'])
    : MeshoptSimplifier.simplify(index, pos, 3, target, 0.02, ['Permissive']);
  const all = n > 65535 ? new Uint32Array(index.length + lo.length) : new Uint16Array(index.length + lo.length);
  all.set(index); all.set(lo, index.length);
  const r: LodReply = { id, index: all, hi: index.length, lo: lo.length };
  (self as unknown as Worker).postMessage(r, [all.buffer as ArrayBuffer]);
};
