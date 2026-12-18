// Worker dei vestiti: calcola i gusci in parallelo al gioco, così il fotogramma non aspetta mai.
// Riceve una volta i dati di ogni corpo (Santiago, passanti uomo e donna), poi le richieste dei gusci.
import { buildShell, shellBuffers, SPECS, type BodyData } from './shellcore';

const bodies = new Map<number, BodyData>();
type Msg = { body: BodyData; id: number } | { id: number; k: string; item: string; under: number };

self.onmessage = (e: MessageEvent<Msg>) => {
  const m = e.data;
  if ('body' in m) { bodies.set(m.id, m.body); return; }
  const t0 = performance.now();
  const shell = buildShell(bodies.get(m.id)!, SPECS[m.item], m.item, m.under);
  (self as unknown as Worker).postMessage({ id: m.id, k: m.k, shell, ms: performance.now() - t0 }, shellBuffers(shell));
};
