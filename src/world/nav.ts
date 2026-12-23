// Navigatore: la rete stradale di tutta Mira (public/map/nav.json, fatta da tools/nav.ts) e la ricerca del percorso più
// veloce, con le svolte da annunciare. In auto segue solo le strade carrabili e preferisce quelle grandi; a piedi anche i
// sentieri. Lo stato della ricerca è il tratto percorso in un verso: così contano le svolte, i sensi unici e le inversioni.
type P2 = { x: number; z: number };
interface Edge { a: number; b: number; kind: number; name: number; flags: number; /** punti x, z compresi i capi */ p: number[]; len: number }
interface Net { names: string[]; nx: number[]; nz: number[]; edges: Edge[]; /** tratti che toccano ogni incrocio */ at: number[][]; grid: Map<string, number[]> }
/** svolta: metri dall'inizio, angolo (negativo a sinistra), cosa fare */
export interface Turn { at: number; x: number; z: number; kind: 'left' | 'right' | 'slight-left' | 'slight-right' | 'sharp-left' | 'sharp-right' | 'uturn' | 'round' | 'exit' | 'end'; text: string; name: string; /** rotatoria: numero dell'uscita */ n?: number }
export interface Path { /** punti x, z */ p: number[]; /** metri dall'inizio a ogni punto */ at: number[]; turns: Turn[]; length: number; /** via che si percorre a partire da questi metri */ streets: { at: number; name: string }[]; car: boolean }

// stesso ordine di NAV_KINDS in tools/nav.ts: metri al secondo in auto (0: le auto non ci passano)
const SPEED = [31, 17, 19, 13, 17, 12, 14, 10, 11, 10, 6, 5, 3.5, 0, 0, 0, 0, 0];
const ONE = 1, BACK = 2, ROUND = 4, PRIVATE = 8, NARROW = 16, CELL = 100;

let net: Promise<Net | null> | null = null;
export const loadNav = () => (net ??= fetch(`${import.meta.env.BASE_URL}map/nav.json`).then((r) => r.json()).then(build).catch(() => { net = null; return null; }));
function build(d: { names: string[]; nodes: number[]; edges: number[][] }): Net {
  const nx: number[] = [], nz: number[] = [], at: number[][] = [], grid: Net['grid'] = new Map();
  for (let i = 0; i < d.nodes.length; i += 2) { nx.push(d.nodes[i] / 10); nz.push(d.nodes[i + 1] / 10); at.push([]); }
  const edges = d.edges.map((e, id): Edge => {
    const [a, b, kind, name, flags] = e, p = [nx[a], nz[a]]; let x = d.nodes[a * 2], z = d.nodes[a * 2 + 1], len = 0;
    for (let i = 5; i < e.length; i += 2) { x += e[i]; z += e[i + 1]; p.push(x / 10, z / 10); }
    p.push(nx[b], nz[b]); at[a].push(id); if (b !== a) at[b].push(id);
    const cells = new Set<string>();
    for (let i = 2; i < p.length; i += 2) {
      const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); len += l;
      for (let k = 0, n = Math.ceil(l / 40) || 1; k <= n; k++) cells.add(`${Math.floor((p[i - 2] + ((p[i] - p[i - 2]) * k) / n) / CELL)},${Math.floor((p[i - 1] + ((p[i + 1] - p[i - 1]) * k) / n) / CELL)}`);
    }
    for (const c of cells) { const g = grid.get(c); if (g) g.push(id); else grid.set(c, [id]); }
    return { a, b, kind, name, flags, p, len: len || 0.1 };
  });
  return { names: d.names, nx, nz, edges, at, grid };
}

/** punto di un tratto più vicino: distanza, metri dal capo a, verso della strada lì */
function onEdge(e: Edge, x: number, z: number) {
  let best = { d: Infinity, t: 0, x: 0, z: 0, ux: 0, uz: 0 }, run = 0;
  for (let i = 2; i < e.p.length; i += 2) {
    const ax = e.p[i - 2], az = e.p[i - 1], dx = e.p[i] - ax, dz = e.p[i + 1] - az, l = Math.hypot(dx, dz); if (!l) continue;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), qx = ax + dx * u, qz = az + dz * u, d = Math.hypot(x - qx, z - qz);
    if (d < best.d) best = { d, t: run + l * u, x: qx, z: qz, ux: dx / l, uz: dz / l };
    run += l;
  }
  return best;
}
type Snap = ReturnType<typeof onEdge> & { e: number };
/** i tratti più vicini a un punto (al massimo n) */
function snaps(N: Net, p: P2, usable: (e: Edge) => boolean, n: number): Snap[] {
  const out: Snap[] = [], seen = new Set<number>(), ci = Math.floor(p.x / CELL), cj = Math.floor(p.z / CELL);
  for (let r = 0; r <= 12; r++) {
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      for (const id of N.grid.get(`${ci + i},${cj + j}`) ?? []) { if (seen.has(id)) continue; seen.add(id); if (usable(N.edges[id])) out.push({ ...onEdge(N.edges[id], p.x, p.z), e: id }); }
    }
    // un anello in più di quello che ha trovato qualcosa: il più vicino può stare nella casella accanto
    if (out.length && r > 0 && Math.min(...out.map((s) => s.d)) < r * CELL) break;
  }
  const near = out.sort((a, b) => a.d - b.d)[0]?.d ?? 0;
  return out.filter((s) => s.d < near + 25).slice(0, n);
}

/** direzione di un tratto percorso in un verso, vicino al suo inizio o alla sua fine */
function dirOf(e: Edge, fwd: boolean, end: boolean, reach = 14) {
  const n = e.p.length / 2, pt = (k: number) => { const i = fwd ? k : n - 1 - k; return [e.p[i * 2], e.p[i * 2 + 1]]; };
  const order = end ? (k: number) => pt(n - 1 - k) : pt, [x0, z0] = order(0); let x = x0, z = z0, run = 0;
  for (let k = 1; k < n && run < reach; k++) { const [a, b] = order(k); run += Math.hypot(a - x, b - z); x = a; z = b; }
  const s = end ? -1 : 1, l = Math.hypot(x - x0, z - z0) || 1; return [(s * (x - x0)) / l, (s * (z - z0)) / l];
}
/** angolo di svolta: negativo a sinistra, positivo a destra (x est, z sud) */
const bend = (a: number[], b: number[]) => Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);

/** coda di priorità */
class Heap {
  private k: number[] = []; private v: number[] = [];
  get size() { return this.k.length; } get min() { return this.k[0]; }
  push(key: number, val: number) { const { k, v } = this; let i = k.length; k.push(key); v.push(val); while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() {
    const { k, v } = this, top = v[0], key = k.pop()!, val = v.pop()!, n = k.length;
    if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = key; v[i] = val; }
    return top;
  }
}

/**
 * Percorso più veloce. heading: verso in cui si sta andando (null: fermo o a piedi), perché non cominci con un'inversione.
 * back0: quanti secondi si paga l'inversione alla partenza.
 * Si ferma ogni tanto (un fotogramma) per non far scattare il gioco.
 */
export async function findPath(from: P2, to: P2, car: boolean, heading: number | null = null, back0 = 22): Promise<Path | null> {
  const N = await loadNav(); if (!N) return null;
  const E = N.edges, usable = (e: Edge) => !car || SPEED[e.kind] > 0;
  const speed = (e: Edge) => (car ? SPEED[e.kind] * (e.flags & NARROW ? 0.5 : 1) * (e.flags & PRIVATE ? 0.4 : 1) : e.kind < 2 ? 0.4 : 1.6);
  /** contromano si può (è un gioco), ma quasi mai conviene */
  const wrong = (e: Edge, fwd: boolean) => (!car || !(e.flags & (ONE | BACK)) || fwd === !!(e.flags & ONE) ? 1 : e.kind < 2 || e.flags & ROUND ? 8 : 2.2);
  const S = snaps(N, from, usable, 5), G = snaps(N, to, usable, 3); if (!S.length || !G.length) return null;
  const off = car ? 4 : 1.5, vmax = car ? 31 : 1.6;
  // stato = tratto * 2 + (0: da a verso b, 1: da b verso a), raggiunto alla sua fine
  const g = new Map<number, number>(), prev = new Map<number, number>(), done = new Set<number>(), open = new Heap();
  const est = (n: number) => Math.hypot(N.nx[n] - to.x, N.nz[n] - to.z) / vmax, endOf = (s: number) => (s & 1 ? E[s >> 1].a : E[s >> 1].b);
  let best = Infinity, last = -1, goal: Snap | null = null, first: Snap | null = null, direct = false;
  const starts = new Map<number, Snap>();
  for (const s of S) for (const rev of [0, 1]) {
    const e = E[s.e], fwd = !rev, k = fwd ? 1 : -1;
    const back = heading === null ? 0 : Math.max(0, -(k * (s.ux * Math.sin(heading) + s.uz * Math.cos(heading)))) * back0;
    const c0 = s.d / off + back, w = wrong(e, fwd) / speed(e), c = c0 + (fwd ? e.len - s.t : s.t) * w, id = s.e * 2 + rev;
    if (c < (g.get(id) ?? Infinity)) { g.set(id, c); starts.set(id, s); open.push(c + est(endOf(id)), id); }
    for (const q of G) if (q.e === s.e && (q.t - s.t) * k >= 0) { const m = c0 + Math.abs(q.t - s.t) * w + q.d / off; if (m < best) { best = m; last = id; goal = q; first = s; direct = true; } }
  }
  const goals = new Map<number, Snap[]>(); for (const q of G) goals.set(q.e, [...(goals.get(q.e) ?? []), q]);
  let n = 0;
  while (open.size && open.min < best) {
    const cur = open.pop(); if (done.has(cur)) continue; done.add(cur);
    if (++n % 1500 === 0) await new Promise((r) => setTimeout(r, 0));
    const ce = E[cur >> 1], at = endOf(cur), cost = g.get(cur)!, dir = dirOf(ce, !(cur & 1), true);
    for (const id of N.at[at]) {
      const e = E[id]; if (!usable(e)) continue;
      for (const rev of e.a === e.b ? [0, 1] : [e.a === at ? 0 : 1]) {
        const s = id * 2 + rev, same = id === cur >> 1, a = same ? Math.PI : Math.abs(bend(dir, dirOf(e, !rev, false)));
        const turn = car ? (same || a > 2.6 ? (N.at[at].length === 1 ? 8 : 25) : a > 0.6 && !(e.flags & ROUND) ? 2.5 : 0) : 0;
        const w = wrong(e, !rev) / speed(e), c = cost + turn;
        for (const q of goals.get(id) ?? []) { const m = c + (rev ? e.len - q.t : q.t) * w + q.d / off; if (m < best) { best = m; last = s; prev.set(-1, cur); goal = q; direct = false; } }
        const t = c + e.len * w;
        if (t < (g.get(s) ?? Infinity) && !done.has(s)) { g.set(s, t); prev.set(s, cur); open.push(t + est(endOf(s)), s); }
      }
    }
  }
  if (!goal) return null;
  // dal traguardo all'indietro
  const chain = [last]; if (!direct) { let c: number | undefined = prev.get(-1); while (c !== undefined) { chain.push(c); c = prev.get(c); } chain.reverse(); first = starts.get(chain[0])!; }
  return trace(N, chain, first!, goal, from, to, car);
}

/** punti del tratto percorsi nel verso dato, fra due distanze dal capo a */
function piece(e: Edge, t0: number, t1: number) {
  const fwd = t1 >= t0, lo = Math.min(t0, t1), hi = Math.max(t0, t1), out: number[] = []; let run = 0;
  const put = (x: number, z: number) => { const k = out.length; if (!k || Math.hypot(out[k - 2] - x, out[k - 1] - z) > 0.05) out.push(x, z); };
  for (let i = 2; i < e.p.length; i += 2) {
    const ax = e.p[i - 2], az = e.p[i - 1], dx = e.p[i] - ax, dz = e.p[i + 1] - az, l = Math.hypot(dx, dz) || 1e-6;
    const a = Math.max(0, (lo - run) / l), b = Math.min(1, (hi - run) / l); if (a <= b && a <= 1 && b >= 0) { put(ax + dx * a, az + dz * a); put(ax + dx * b, az + dz * b); }
    run += l;
  }
  if (!fwd) { const r: number[] = []; for (let i = out.length - 2; i >= 0; i -= 2) r.push(out[i], out[i + 1]); return r; }
  return out;
}

const ORD = ['', 'prima', 'seconda', 'terza', 'quarta', 'quinta', 'sesta', 'settima', 'ottava'];
function trace(N: Net, chain: number[], first: Snap, goal: Snap, from: P2, to: P2, car: boolean): Path {
  const p: number[] = [], at: number[] = [], turns: Turn[] = [], streets: Path['streets'] = []; let len = 0;
  const add = (x: number, z: number) => { const k = p.length; if (k) { const d = Math.hypot(x - p[k - 2], z - p[k - 1]); if (d < 0.05) return; len += d; } p.push(x, z); at.push(len); };
  const name = (i: number) => { // il nome della via dove si arriva: se il primo pezzetto non ce l'ha, quello subito dopo
    for (let k = i, run = 0; k < chain.length && run < 60; k++) { const e = N.edges[chain[k] >> 1]; if (e.name && !(e.flags & ROUND)) return N.names[e.name]; run += e.len; } return ''; };
  const open = (e: Edge) => !car || SPEED[e.kind] > 0;
  let round = -1, exits = 0;
  chain.forEach((s, i) => {
    const e = N.edges[s >> 1], fwd = !(s & 1), lastOne = i === chain.length - 1;
    const t0 = i ? (fwd ? 0 : e.len) : first.t, t1 = lastOne ? goal.t : fwd ? e.len : 0;
    if (i) {
      const b = N.edges[chain[i - 1] >> 1], n = fwd ? e.a : e.b, A = dirOf(b, !(chain[i - 1] & 1), true), a = bend(A, dirOf(e, fwd, false)), via = name(i);
      const inR = !!(e.flags & ROUND), wasR = !!(b.flags & ROUND), x = N.nx[n], z = N.nz[n], put = (kind: Turn['kind'], text: string, k?: number) => turns.push({ at: len, x, z, kind, text, name: via, n: k });
      if (inR && !wasR) { round = turns.length; exits = 0; put('round', 'Alla rotonda'); }
      else if (wasR) {
        // uscite passate: strade che lasciano la rotatoria in questo incrocio
        if (N.at[n].some((id) => { const q = N.edges[id]; return !(q.flags & ROUND) && open(q) && q.kind < 12 && !(q.flags & (q.a === n ? BACK : ONE) && q.flags & 3); })) exits++;
        if (!inR) { const r = turns[round]; if (r) { r.n = Math.max(1, exits); r.text = `Alla rotonda, ${ORD[r.n] ?? r.n + 'ª'} uscita`; r.name = via; } round = -1; }
      } else {
        // altre strade fra cui sbagliare: senza, una curva non è una svolta
        const other = N.at[n].filter((id) => id !== s >> 1 && id !== chain[i - 1] >> 1 && open(N.edges[id]) && N.edges[id].kind < (car ? 12 : 18));
        const d = Math.abs(a), side = a < 0 ? 'left' : 'right', to_ = a < 0 ? 'sinistra' : 'destra';
        const ahead = other.some((id) => { const q = N.edges[id]; return Math.abs(bend(A, dirOf(q, q.a === n, false))) < Math.min(d, 0.5); });
        if (d > 2.7 || s >> 1 === chain[i - 1] >> 1) put('uturn', 'Fai inversione');
        else if (!other.length) { /* curva */ }
        else if (car && e.kind === 1 && b.kind === 0) put('exit', 'Prendi l\'uscita');
        else if (d > 1.95) put(`sharp-${side}`, `Svolta stretta a ${to_}`);
        else if (d > 0.62) put(side, `Gira a ${to_}`);
        else if (d > 0.3 && ahead) put(`slight-${side}`, `Tieni la ${to_}`);
      }
    }
    const nm = e.flags & ROUND ? '' : N.names[e.name]; if (nm && streets[streets.length - 1]?.name !== nm) streets.push({ at: len, name: nm });
    const q = piece(e, t0, t1); for (let k = 0; k < q.length; k += 2) add(q[k], q[k + 1]);
  });
  if (!p.length) add(goal.x, goal.z);
  void from; turns.push({ at: len, x: to.x, z: to.z, kind: 'end', text: 'Sei arrivato', name: '' });
  // svolte a pochi metri l'una dall'altra (incroci sfalsati, carreggiate doppie) contano come una sola: vale la direzione finale
  const ptAt = (m: number) => { let i = 1; while (i < at.length - 1 && at[i] < m) i++; const u = Math.max(0, Math.min(1, (m - at[i - 1]) / (at[i] - at[i - 1] || 1))); return [p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * u, p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * u]; };
  const dirAt = (a: number, b: number) => { const [x0, z0] = ptAt(a), [x1, z1] = ptAt(b), l = Math.hypot(x1 - x0, z1 - z0) || 1; return [(x1 - x0) / l, (z1 - z0) / l]; };
  const plain = (t: Turn) => t.kind !== 'round' && t.kind !== 'uturn' && t.kind !== 'end';
  for (let i = 0; i < turns.length; i++) {
    if (!plain(turns[i])) continue;
    let j = i; while (plain(turns[j + 1] ?? turns[turns.length - 1]) && turns[j + 1].at - turns[j].at < 20) j++;
    if (j === i) continue;
    const a = turns[i], b = turns[j], net = bend(dirAt(a.at - 16, a.at - 1), dirAt(b.at + 1, b.at + 16)), was = streets.filter((q) => q.at < a.at - 1).pop()?.name ?? '', d = Math.abs(net);
    if (d < 0.5) { if (was === b.name || !b.name || j - i > 1) turns.splice(i--, j - i + 1); continue; }
    const side = net < 0 ? 'left' : 'right', to_ = net < 0 ? 'sinistra' : 'destra';
    turns.splice(i, j - i + 1, { ...a, name: b.name, kind: d > 2.7 ? 'uturn' : d > 1.95 ? `sharp-${side}` : side, text: d > 2.7 ? 'Fai inversione' : d > 1.95 ? `Svolta stretta a ${to_}` : `Gira a ${to_}` });
  }
  return { p, at, turns, length: len, streets, car };
}

/** il percorso mentre lo si segue: a che punto si è, quanto si è lontani, prossima svolta */
export class Follow {
  /** metri già fatti, e quanto si è fuori dal percorso */
  s = 0; off = 0; private i = 1;
  constructor(readonly path: Path) {}
  /** aggiorna la posizione; cerca attorno all'ultimo punto, così un'altra strada accanto non fa saltare avanti */
  step(x: number, z: number, wide = false) {
    const { p, at } = this.path, n = at.length; if (n < 2) { this.off = Math.hypot(p[0] - x, p[1] - z); return; }
    let bd = Infinity, bs = this.s, bi = this.i;
    for (let i = 1; i < n; i++) {
      if (!wide && (at[i] < this.s - 40 || at[i - 1] > this.s + 140)) continue;
      const ax = p[i * 2 - 2], az = p[i * 2 - 1], dx = p[i * 2] - ax, dz = p[i * 2 + 1] - az, l = at[i] - at[i - 1] || 1e-6;
      const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), d = Math.hypot(ax + dx * u - x, az + dz * u - z);
      if (d < bd - 0.01) { bd = d; bs = at[i - 1] + l * u; bi = i; }
    }
    this.off = bd; this.s = bs; this.i = bi;
  }
  get left() { return Math.max(0, this.path.length - this.s); }
  get point() { return this.i; }
  /** prossima svolta e metri che mancano (null: tracciato fisso, senza svolte) */
  next() { const T = this.path.turns, t = T.find((q) => q.at > this.s + 1) ?? T[T.length - 1] as Turn | undefined; return t ? { t, d: Math.max(0, t.at - this.s) } : null; }
  get street() { let n = ''; for (const s of this.path.streets) { if (s.at > this.s + 4) break; n = s.name; } return n; }
  /** direzione del percorso in questo punto (stesso verso di heading) */
  get dir() { const { p } = this.path, i = this.i; return Math.atan2(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); }
}
