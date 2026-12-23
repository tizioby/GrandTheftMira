// Rete stradale del navigatore (public/map/nav.json): un nodo per ogni incrocio, un arco per ogni tratto fra due incroci,
// con nome della via, tipo, senso unico e rotatorie. La legge src/world/nav.ts tutta in una volta.
import { writeFileSync } from 'node:fs';

type Pt = [number, number];
type Way = { nds: string[]; tags: Record<string, string> };
/** tipi di strada, nell'ordine usato anche da src/world/nav.ts */
export const NAV_KINDS = ['motorway', 'motorway_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service', 'track', 'pedestrian', 'cycleway', 'footway', 'path', 'steps'];

export function buildNav(ways: Iterable<Way>, proj: (id: string) => Pt | null, inside: (x: number, z: number) => boolean) {
  const list = [...ways].filter((w) => NAV_KINDS.includes(w.tags.highway) && w.tags.area !== 'yes' && w.nds.length > 1);
  const uses = new Map<string, number>();
  for (const w of list) w.nds.forEach((n, i) => uses.set(n, (uses.get(n) ?? 0) + (i === 0 || i === w.nds.length - 1 ? 2 : 1)));
  const names: string[] = [''], nameId = new Map([['', 0]]), nodeId = new Map<string, number>(), nodes: number[] = [], edges: number[][] = [];
  const d = (v: number) => Math.round(v * 10);
  const node = (id: string, p: Pt) => { let i = nodeId.get(id); if (i === undefined) { nodeId.set(id, (i = nodes.length / 2)); nodes.push(d(p[0]), d(p[1])); } return i; };
  for (const w of list) {
    const t = w.tags, nm = t.name ?? t.ref ?? '', round = t.junction === 'roundabout' || t.junction === 'circular';
    let n = nameId.get(nm); if (n === undefined) { nameId.set(nm, (n = names.length)); names.push(nm); }
    const one = t.oneway === '-1' ? 2 : t.oneway === 'yes' || round || (t.highway === 'motorway' && t.oneway !== 'no') ? 1 : 0;
    const width = Number(t.width) || 0, flags = one | (round ? 4 : 0) | (t.access === 'private' || t.access === 'no' ? 8 : 0) | (width && width < 4 ? 16 : 0);
    let run: { id: string; p: Pt }[] = [];
    const flush = () => {
      if (run.length > 1) {
        const a = node(run[0].id, run[0].p), b = node(run[run.length - 1].id, run[run.length - 1].p), mid: number[] = [];
        let [x, z] = [d(run[0].p[0]), d(run[0].p[1])];
        for (const q of run.slice(1, -1)) { const X = d(q.p[0]), Z = d(q.p[1]); mid.push(X - x, Z - z); x = X; z = Z; }
        edges.push([a, b, NAV_KINDS.indexOf(t.highway), n!, flags, ...mid]);
      }
    };
    for (const id of w.nds) {
      const p = proj(id);
      if (!p || !inside(p[0], p[1])) { flush(); run = []; continue; }
      run.push({ id, p });
      if ((uses.get(id) ?? 0) > 1 && run.length > 1) { flush(); run = [{ id, p }]; }
    }
    flush();
  }
  writeFileSync('public/map/nav.json', JSON.stringify({ names, nodes, edges }));
  console.log(`navigatore: ${nodes.length / 2} incroci, ${edges.length} tratti, ${names.length} vie`);
}
