// Grafo delle strade dei blocchi caricati: un nodo per ogni punto della mappa (le strade che si incrociano
// condividono il punto), un arco per ogni tratto. Serve al traffico e ai passanti.
import type { LineData } from './terrain';

export interface RoadNode { x: number; z: number; links: RoadNode[]; roads: LineData[] }
export interface RoadGraph { map: Map<string, RoadNode>; edges: [RoadNode, RoadNode, LineData][] }

export const nodeKey = (x: number, z: number) => `${Math.round(x * 5)},${Math.round(z * 5)}`;

export function buildRoadGraph(chunks: Iterable<{ based: boolean; data: { roads: LineData[] } }>, accept: (r: LineData) => boolean): RoadGraph {
  const map = new Map<string, RoadNode>();
  const node = (x: number, z: number) => {
    const k = nodeKey(x, z);
    let n = map.get(k);
    if (!n) map.set(k, (n = { x, z, links: [], roads: [] }));
    return n;
  };
  const edges: RoadGraph['edges'] = [];
  for (const c of chunks) {
    if (!c.based) continue;
    for (const r of c.data.roads) {
      if (!accept(r)) continue;
      const p = r.p, n = p.length / 2;
      // i punti "fantasma" ai capi appartengono al blocco vicino
      const s = r.g[0] ? 1 : 0, e = n - 1 - (r.g[1] ? 1 : 0);
      for (let k = s; k < e; k++) {
        const a = node(p[2 * k], p[2 * k + 1]), b = node(p[2 * k + 2], p[2 * k + 3]);
        if (a === b || a.links.includes(b)) continue;
        a.links.push(b); a.roads.push(r); b.links.push(a); b.roads.push(r);
        edges.push([a, b, r]);
      }
    }
  }
  return { map, edges };
}
