// Interni grandi, secondo gruppo: chiesa di San Nicolò, Casa della salute, municipio, fabbrica Brentol.
// Stesse regole di rooms.ts: porta a sud (z = +d/2), niente specchio, chi ci lavora in `staff`, il pubblico in `crowd`.
import * as THREE from 'three';
import { pickOf, type Interior, type Rnd } from './interior';
import type { ShopDoor } from './chunks';
import { open, sheet, write, neon, windowAt, desk, cartons, pallet, bench, rug, border, fresco, landscape, forklift, type Print } from './rooms';

const PI = Math.PI, SOUTH = 0, EAST = PI / 2, NORTH = PI, WEST = -PI / 2;
const GOLD = 0xb8893f, MARBLE = 0xece6da, WOOD = 0x5a3a24;
const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

// ---------- pezzi comuni ----------
/** arco a tutto sesto: riempie gli angoli sopra l'apertura larga w e la contorna; y = quota da cui parte la curva */
function arch(I: Interior, x: number, y: number, z: number, r: number, w: number, depth: number, fill: number, trim: number) {
  const R = w / 2, s = new THREE.Shape(); s.moveTo(-R, 0); s.absarc(0, 0, R, PI, 0, true); s.lineTo(R, R + 0.01); s.lineTo(-R, R + 0.01);
  I.tint(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -depth / 2).rotateY(r).translate(x, y, z), fill);
  for (const q of [-1, 1]) I.tint(new THREE.TorusGeometry(R + 0.06, 0.09, 5, 18, PI).translate(0, 0, (q * depth) / 2).rotateY(r).translate(x, y, z), trim);
}
/** volta a botte lungo z con la trama dipinta (fascia v0..v1 del foglio) */
function vault(I: Interior, tex: THREE.Texture, R: number, spring: number, rise: number, z0: number, z1: number, v0: number, v1: number) {
  const g = new THREE.PlaneGeometry(1, 1, 30, 1), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const a = PI * (p.getX(i) + 0.5), t = p.getY(i) + 0.5; p.setXYZ(i, -Math.cos(a) * R, spring + Math.sin(a) * rise, z0 + t * (z1 - z0)); uv.setXY(i, uv.getX(i), v0 + t * (v1 - v0)); }
  g.computeVertexNormals();
  I.own(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 })));
}
function candle(I: Interior, x: number, y: number, z: number, h = 0.3) { I.box(x, y, z, 0.045, h, 0.045, 0xf6f0dc, false); I.tint(new THREE.ConeGeometry(0.018, 0.07, 5).translate(x, I.level + y + h + 0.035, z), 0xffc65a); for (const r of [0, EAST]) I.glow(x, y + h, z + 0.001, 0.03, 0.07, r, 0xffd98a); }
/** file di sedute unite (sala d'attesa, fabbrica) che guardano verso r */
function seats(I: Interior, x: number, z: number, r: number, n: number, c: number) {
  I.unit(x, z, r, () => {
    const L = n * 0.6; I.box(0, 0.36, 0, L, 0.05, 0.08, 0x8d949a, false);
    for (const s of [-1, 1]) { I.box(s * (L / 2 - 0.3), 0, 0, 0.06, 0.36, 0.06, 0x8d949a, false); I.box(s * (L / 2 - 0.3), 0, 0, 0.07, 0.03, 0.5, 0x8d949a, false); }
    for (let i = 0; i < n; i++) { const u = (i + 0.5) * 0.6 - L / 2; I.box(u, 0.41, 0.02, 0.5, 0.04, 0.46, c, false); I.box(u, 0.47, -0.22, 0.5, 0.42, 0.04, c, false); }
    I.solid(-L / 2, -0.26, L / 2, 0.26, 0.5);
  });
}
/** tavolo semplice: piano e quattro gambe */
function table(I: Interior, x: number, z: number, w: number, d: number, top: number, leg: number, h = 0.75) {
  I.box(x, h - 0.05, z, w, 0.05, d, top, false); for (const s of [-1, 1]) for (const q of [-1, 1]) I.box(x + s * (w / 2 - 0.08), 0, z + q * (d / 2 - 0.08), 0.06, h - 0.05, 0.06, leg, false);
  I.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h);
}
/** stemma inventato di Mira: scudo col ponte, l'acqua e la corona */
function crest(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); g.moveTo(-50, -55); g.lineTo(50, -55); g.lineTo(50, 10); g.quadraticCurveTo(46, 50, 0, 70); g.quadraticCurveTo(-46, 50, -50, 10); g.closePath(); g.fillStyle = '#1f5a8c'; g.fill(); g.save(); g.clip();
  g.fillStyle = '#d9b23a'; g.fillRect(-50, -55, 100, 42); g.fillStyle = '#a5322c'; g.fillRect(-50, -13, 100, 16); g.fillStyle = '#1f5a8c'; g.beginPath(); g.arc(0, 6, 17, PI, 0); g.fill(); g.strokeStyle = '#eef3f6'; g.lineWidth = 5;
  for (const q of [22, 38, 54]) { g.beginPath(); for (let i = -50; i <= 50; i += 5) g.lineTo(i, q + Math.sin(i * 0.25) * 4); g.stroke(); } g.restore();
  g.strokeStyle = '#7a5a1c'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#d9b23a'; g.fillRect(-42, -72, 84, 12); for (let i = -2; i <= 2; i++) g.fillRect(i * 18 - 6, -88, 12, 18); g.restore();
}
/** bandiera su un'asta da interno */
const FLAGS = [[0x1f8a4c, 0xf4f4f0, 0xc8313a], [0x1b3f9c, 0x1b3f9c, 0x1b3f9c], [0x9c2430, 0xd9a52b, 0x9c2430]];
function flag(I: Interior, x: number, z: number, k: number) { I.post(x, 0, z, 0.16, 0.06, 0x3a2a20, true); I.box(x, 0.06, z, 0.035, 2.3, 0.035, GOLD, false); FLAGS[k].forEach((c, i) => I.box(x + 0.06 + i * 0.09, 0.95 - i * 0.05, z + (i % 2) * 0.05, 0.1, 1.3, 0.07, c, false)); I.tint(new THREE.SphereGeometry(0.05, 8, 6).translate(x, I.level + 2.4, z), GOLD); }

// ---------- chiesa di San Nicolò: navata con la volta dipinta, otto cappelle, altare maggiore, organo ----------
function saint(g: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, k: number, rnd: Rnd) {
  g.save(); g.translate(X, Y); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  const bg = g.createRadialGradient(W / 2, H * 0.3, 10, W / 2, H * 0.4, H * 0.7); bg.addColorStop(0, '#f3d592'); bg.addColorStop(0.35, '#b07a3c'); bg.addColorStop(1, '#2a1c16'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { const a = rnd() * 7, x = W / 2 + Math.cos(a) * W * (0.36 + rnd() * 0.2), y = H * 0.42 + Math.sin(a) * H * 0.42; g.fillStyle = `rgba(${200 + rnd() * 40},${170 + rnd() * 40},150,.22)`; g.beginPath(); g.arc(x, y, W * (0.06 + rnd() * 0.08), 0, 7); g.fill(); }
  const robe = ['#8f2430', '#27508a', '#3f6b4a', '#b98a2c', '#6a3a6c', '#a5522c'][k % 6], cloak = ['#d9b04a', '#b8433c', '#c9a25a', '#7a2f3c', '#d8c39a', '#2f5063'][k % 6], cx = W / 2, s = H / 100;
  // manto, veste, mani, testa con l'aureola
  g.fillStyle = cloak; g.beginPath(); g.moveTo(cx - 8 * s, 34 * s); g.bezierCurveTo(cx - 26 * s, 48 * s, cx - 24 * s, 78 * s, cx - 20 * s, 90 * s); g.lineTo(cx + 20 * s, 90 * s); g.bezierCurveTo(cx + 24 * s, 78 * s, cx + 26 * s, 48 * s, cx + 8 * s, 34 * s); g.fill();
  g.fillStyle = robe; g.beginPath(); g.moveTo(cx - 7 * s, 35 * s); g.lineTo(cx - 13 * s, 89 * s); g.lineTo(cx + 13 * s, 89 * s); g.lineTo(cx + 7 * s, 35 * s); g.fill();
  g.strokeStyle = 'rgba(20,10,8,.35)'; g.lineWidth = s; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + i * 2.4 * s, 42 * s); g.quadraticCurveTo(cx + i * 4 * s, 66 * s, cx + i * 5 * s, 88 * s); g.stroke(); }
  g.strokeStyle = '#ffe39a'; g.lineWidth = 1.4 * s; g.beginPath(); g.arc(cx, 25 * s, 10 * s, 0, 7); g.stroke(); g.fillStyle = '#d9a982'; g.beginPath(); g.ellipse(cx, 27 * s, 5 * s, 6.6 * s, 0, 0, 7); g.fill();
  g.fillStyle = k % 3 === 1 ? '#3a2416' : '#e6e0d6'; g.beginPath(); g.arc(cx, 23.5 * s, 5.4 * s, PI, 0); g.fill(); if (k % 3 !== 1) { g.beginPath(); g.ellipse(cx, 33 * s, 4.2 * s, 4.6 * s, 0, 0, PI); g.fill(); }
  g.strokeStyle = '#d9a982'; g.lineWidth = 3.4 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - 9 * s, 46 * s); g.lineTo(cx - 17 * s, 38 * s); g.moveTo(cx + 9 * s, 46 * s); g.lineTo(cx + 5 * s, 54 * s); g.stroke();
  if (k === 0) { // San Nicolò: mitra, pastorale, le tre palle d'oro
    g.fillStyle = '#f2ead6'; g.beginPath(); g.moveTo(cx - 5.4 * s, 22 * s); g.lineTo(cx - 5 * s, 13 * s); g.lineTo(cx, 7 * s); g.lineTo(cx + 5 * s, 13 * s); g.lineTo(cx + 5.4 * s, 22 * s); g.fill(); g.fillStyle = '#d9a52b'; g.fillRect(cx - 0.8 * s, 9 * s, 1.6 * s, 13 * s); g.fillRect(cx - 5.4 * s, 19.5 * s, 10.8 * s, 2 * s);
    g.strokeStyle = '#e8bd4a'; g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(cx - 18 * s, 90 * s); g.lineTo(cx - 18 * s, 22 * s); g.arc(cx - 14 * s, 20 * s, 4 * s, PI, PI * 2.6); g.stroke(); for (const i of [0, 1, 2]) { g.fillStyle = '#f2c94a'; g.beginPath(); g.arc(cx + (5 + i * 3.6) * s, (51 - (i % 2) * 2) * s, 2.3 * s, 0, 7); g.fill(); }
  } else if (k % 2) { g.strokeStyle = '#4a3020'; g.lineWidth = 1.8 * s; g.beginPath(); g.moveTo(cx - 19 * s, 24 * s); g.lineTo(cx - 19 * s, 70 * s); g.moveTo(cx - 24 * s, 33 * s); g.lineTo(cx - 14 * s, 33 * s); g.stroke(); } else { g.fillStyle = '#efe6d2'; g.fillRect(cx + 1 * s, 49 * s, 10 * s, 7 * s); g.fillStyle = '#8a5a3a'; g.fillRect(cx + 5.5 * s, 49 * s, 1 * s, 7 * s); }
  g.fillStyle = '#4a3624'; g.fillRect(0, 89 * s, W, 11 * s); g.fillStyle = 'rgba(60,36,14,.16)'; g.fillRect(0, 0, W, H); g.restore();
}
export function chiesa(I: Interior, shop: ShopDoor, _n: string, rnd: Rnd) {
  const H = 14, hd = 20, N = 6.4, SP = 9, WALL = '#f1e8d6', TRIM = 0xd9ccb0, FILL = 0xdfd5c1, S = 0.45, night = new THREE.Color(I.daylight).r < 0.3;
  open(I, shop, 18.4, 40, H, { wall: WALL, floor: 'scacchi', tint: '#e8d3c4', light: 0xffe2b4 }, { hemi: 1.2, sun: 0.75, lamp: 55, reach: 34 });
  I.lights.forEach((l, i) => l.position.set(0, 6, i ? -12 : 7));
  // navata: pareti con gli archi delle cappelle, cornicione, lesene
  const C = [13.2, 7, 0.8, -5.4];
  for (const s of [-1, 1]) {
    I.wall(s * N, -9.5, s * N, hd, { h: SP, th: 0.5, color: WALL, doors: C.map((z) => [z, 4.2, 5.3]), frame: null });
    for (const z of C) { arch(I, s * N, 3.2, z, EAST, 4.2, 0.5, FILL, TRIM); windowAt(I, s * (N - 0.26), 6.2, z, s > 0 ? WEST : EAST, 1.7, 1.9, { frame: TRIM }); }
    for (const z of [16.3, 10.1, 3.9, -2.3, -8.5]) { I.wall(s * N, z, s * 9.2, z, { h: 5.4, color: WALL }); I.box(s * (N - 0.36), 0, z, 0.22, 0.7, 0.95, TRIM, false); I.box(s * (N - 0.34), 0.7, z, 0.16, 7.2, 0.75, 0xfaf4e6, false); I.box(s * (N - 0.4), 7.9, z, 0.3, 0.45, 0.95, GOLD, false); }
    I.box(s * 7.9, 5.4, 4, 2.8, 0.1, 25, FILL, false);
    I.box(s * (N - 0.45), 8.45, 5.25, 0.5, 0.22, 29.5, TRIM, false); I.box(s * (N - 0.55), 8.67, 5.25, 0.75, 0.14, 29.5, 0xfaf4e6, false);
  }
  // arco trionfale e presbiterio rialzato
  I.wall(-9.2, -9.5, 9.2, -9.5, { th: 0.6, color: WALL, doors: [[0, 8.6, 9.3]], frame: null }); arch(I, 0, 5, -9.5, 0, 8.6, 0.6, FILL, GOLD);
  for (const s of [-1, 1]) { I.wall(s * 5.4, -hd, s * 5.4, -9.5, { th: 0.3, color: WALL }); I.box(s * 4.1, 0, -9.12, 0.5, 5, 0.2, TRIM, false); for (const z of [-12.6, -16.6]) windowAt(I, s * 5.22, 5.6, z, s > 0 ? WEST : EAST, 1.4, 2, { frame: TRIM }); I.box(s * 5.1, 8.4, -14.7, 0.5, 0.3, 10.2, TRIM, false); }
  I.deck(-5.25, -hd, 5.25, -11, S, 0xd8cfbf); I.decks.push({ x0: -5.25, x1: 5.25, z0: -11, z1: -10.1, y0: S, y1: 0, ax: 2 });
  for (let i = 0; i < 3; i++) I.box(0, 0, -11 + 0.15 + i * 0.3, 10.5, S - ((i + 1) * S) / 4, 0.3, i % 2 ? 0xe9e1d2 : 0xdfd5c3, false);
  // volta dipinta: fasce dorate e tre affreschi
  const v = sheet(1024, 1700), g0 = v.g; g0.fillStyle = '#efe4cc'; g0.fillRect(0, 0, 1024, 1700);
  for (let i = 0; i < 4; i++) { g0.fillStyle = '#c9a25a'; g0.fillRect(0, i * 553, 1024, 40); g0.fillStyle = '#f7efdd'; g0.fillRect(0, i * 553 + 8, 1024, 24); for (let k = 0; k < 16; k++) { g0.fillStyle = '#b8893f'; g0.beginPath(); g0.arc(32 + k * 64, i * 553 + 20, 7, 0, 7); g0.fill(); } }
  for (let i = 0; i < 3; i++) { const y = i * 553 + 40; for (const x of [20, 854]) for (let k = 0; k < 4; k++) { g0.strokeStyle = '#c9b07a'; g0.lineWidth = 7; g0.strokeRect(x, y + 14 + k * 124, 150, 106); g0.fillStyle = '#dfe6e2'; g0.fillRect(x + 12, y + 26 + k * 124, 126, 82); g0.fillStyle = '#c9a25a'; g0.beginPath(); g0.arc(x + 75, y + 67 + k * 124, 18, 0, 7); g0.fill(); } fresco(g0, 200, y + 14, 624, 480, rnd); }
  g0.globalCompositeOperation = 'multiply'; g0.fillStyle = '#e6cda4'; g0.fillRect(0, 0, 1024, 1700); // patina del tempo
  const tex = new THREE.CanvasTexture(v.c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  vault(I, tex, N - 0.2, 8.7, 4.6, -9.3, hd, 0, 1); vault(I, tex, 5.25, 8.5, 4.2, -hd, -9.6, 0.02, 0.33);

  // altare maggiore: pala, colonne, timpano, tabernacolo, candele
  const A = -18.9; I.level = S;
  I.box(0, 0, A + 0.1, 6.4, 1.1, 1.5, 0xd2b8a8); I.box(0, 0, A + 1.1, 4.4, 1.05, 0.8, 0xa5584c); I.box(0, 1.05, A + 1.1, 4.7, 0.09, 1, 0xf2ece0, false); I.box(0, 1.1, A + 0.35, 4.4, 0.3, 0.6, MARBLE, false);
  for (const s of [-1, 1]) for (const x of [1.75, 2.5]) { I.box(s * x, 1.1, A + 0.35, 0.55, 0.5, 0.55, MARBLE, false); I.post(s * x, 1.6, A + 0.35, 0.2, 3.9, 0x9c4f44, false, 0.17); I.box(s * x, 5.5, A + 0.35, 0.5, 0.35, 0.5, GOLD, false); }
  I.box(0, 5.85, A + 0.2, 6.2, 0.5, 1, MARBLE, false); I.box(0, 6.35, A + 0.2, 6.5, 0.14, 1.15, GOLD, false); for (let i = 0; i < 6; i++) I.box(0, 6.49 + i * 0.16, A + 0.15, 5.6 - i * 0.95, 0.16, 0.8, i % 2 ? MARBLE : 0xe2d8c4, false);
  I.box(0, 1.4, A + 0.8, 0.8, 0.95, 0.5, GOLD, false); I.box(0, 2.35, A + 0.8, 0.95, 0.1, 0.6, 0xe0b95a, false); I.box(0, 2.45, A + 0.8, 0.05, 0.5, 0.05, 0xe0b95a, false); I.box(0, 2.72, A + 0.8, 0.28, 0.05, 0.05, 0xe0b95a, false); I.box(0, 1.5, A + 1.06, 0.45, 0.7, 0.02, 0xf0d488, false);
  for (const x of [-1.8, -1.3, -0.8, 0.8, 1.3, 1.8]) { I.post(x, 1.14, A + 1.2, 0.09, 0.5, GOLD, false, 0.04); candle(I, x, 1.64, A + 1.2, 0.42); }
  // mensa verso i fedeli, ambone, sedie
  I.box(0, 0, -14.2, 1.9, 0.92, 0.8, MARBLE); I.box(0, 0.92, -14.2, 2.5, 0.06, 1.05, 0xf8f5ec, false); for (const s of [-1, 1]) I.box(s * 1.245, 0.45, -14.2, 0.02, 0.5, 1.03, 0xf8f5ec, false); candle(I, -1, 0.98, -14.2); candle(I, 1, 0.98, -14.2); I.f('binder_notebook', 0.1, -14.2, PI, { y: 0.98 });
  I.box(-3.6, 0, -12.2, 0.6, 1.1, 0.45, 0xd2b8a8); I.box(-3.6, 1.1, -12.25, 0.75, 0.06, 0.55, WOOD, false); I.f('binder_notebook', -3.6, -12.25, 0, { y: 1.16 });
  for (const s of [-1, 1]) { const L = s > 0 ? 5.2 : 3.4, z = s > 0 ? -15.2 : -16.1; I.box(s * 4.95, 0, z, 0.55, 0.45, L, 0x54351f, false); I.box(s * 5.15, 0.45, z, 0.12, 1.5, L, 0x4a2f1e, false); I.box(s * 5.08, 1.95, z, 0.3, 0.12, L + 0.15, 0x6b4428, false); const n = Math.round(L / 0.85); for (let i = 0; i <= n; i++) I.box(s * 4.92, 0.45, z - L / 2 + (i * L) / n, 0.5, 0.5, 0.07, 0x6b4428, false); for (let i = 0; i < n; i++) I.box(s * 5.08, 1, z - L / 2 + ((i + 0.5) * L) / n, 0.04, 0.8, L / n - 0.25, 0x6b4428, false); I.solid(s > 0 ? 4.65 : -5.25, z - L / 2, s > 0 ? 5.25 : -4.65, z + L / 2, 1.9); }
  for (const s of [-1, 1]) I.f('antique_ceramic_vase_01', s * 2.1, -14.2); I.level = 0;
  for (const s of [-1, 1]) I.rail(s * 4.2, -10, s * 1.5, -10, 0, { color: 0xcfc4b0, gap: 0.3 });

  // banchi, guida rossa, lampadari
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const z = 11.4 - i * 1.75, x = s * 3.35, L = 3.7; I.box(x, 0.42, z, L, 0.05, 0.4, 0x6b4428, false); I.box(x, 0.47, z + 0.22, L, 0.5, 0.04, 0x6b4428, false); I.box(x, 0.97, z + 0.22, L, 0.05, 0.14, 0x54351f, false); I.box(x, 0.18, z + 0.52, L, 0.05, 0.18, 0x54351f, false); for (const q of [-1, 1]) I.box(x + q * (L / 2), 0, z + 0.12, 0.06, 1, 0.7, 0x54351f, false); I.solid(x - L / 2, z - 0.2, x + L / 2, z + 0.5, 0.95); }
  I.box(0, 0.003, 3, 1.7, 0.008, 27, 0x8a2430, false); for (const s of [-1, 1]) I.box(s * 0.8, 0.005, 3, 0.06, 0.008, 27, GOLD, false);
  for (const z of [8, -3]) { const h = I.size('Chandelier_03').y * 1.9; I.f('Chandelier_03', 0, z, 0, { y: 5.6, scale: 1.9 }); I.box(0, 5.6 + h - 0.05, z, 0.03, 13.2 - 5.6 - h, 0.03, GOLD, false); }

  // cantoria con l'organo sopra la porta
  I.box(0, 4.4, 18.4, 12.3, 0.3, 3.2, 0xd9c8a4, false); I.box(0, 4.7, 16.86, 12.3, 0.95, 0.12, 0x7a5434, false); I.box(0, 5.65, 16.86, 12.3, 0.08, 0.2, GOLD, false); for (let i = -5; i <= 5; i++) I.box(i * 1.1, 4.82, 16.78, 0.85, 0.68, 0.05, 0x8f6640, false);
  for (const s of [-1, 1]) I.post(s * 3, 0, 17, 0.2, 4.4, 0xcaa49a, true, 0.17);
  I.box(0, 4.7, 19, 6.6, 2, 1, WOOD, false); for (const s of [-1, 0, 1]) I.box(s * 2.3, 6.7, 19.2, s ? 1.9 : 2.3, s ? 3 : 3.6, 0.5, 0x4a2f1e, false); for (const s of [-1, 0, 1]) I.box(s * 2.3, s ? 9.7 : 10.3, 19.1, s ? 2.1 : 2.5, 0.16, 0.7, GOLD, false);
  for (const s of [-1, 0, 1]) for (let i = -3; i <= 3; i++) I.post(s * 2.3 + i * (s ? 0.25 : 0.3), 6.75, 18.85, 0.1, (s ? 2.6 : 3.2) - Math.abs(i) * 0.32, 0xc9ccd0, false, 0.1, 8);

  // cappelle: sei altari, il battistero, il confessionale
  const P: Print[] = [], W0 = 300, H0 = 440, { c, g } = sheet(2048, 1024);
  for (let i = 0; i < 6; i++) saint(g, i * W0, 0, W0, H0, i, rnd);
  let n = 1;
  C.forEach((z, i) => { for (const s of [-1, 1]) {
    const r = s > 0 ? WEST : EAST, x = s * 9.2;
    if (i === 0 && s < 0) { I.post(-7.8, 0, z, 0.42, 0.16, 0xa5584c); I.post(-7.8, 0.16, z, 0.14, 0.7, 0xa5584c, false); I.post(-7.8, 0.86, z, 0.2, 0.26, 0xcf9a8c, false, 0.55, 8); I.tint(new THREE.CircleGeometry(0.48, 16).rotateX(-PI / 2).translate(-7.8, 1.125, z), 0x8fc0d0); I.tint(new THREE.SphereGeometry(0.2, 12, 6, 0, 7, 0, PI / 2).translate(-7.8, 1.1, z), GOLD); P.push({ px: [W0, 0, W0, H0], x: x + 0.03, y: 1.6, z, w: 1.7, h: 2.5, r }); border(I, x + 0.03, 1.6, z, 1.7, 2.5, r, GOLD, 0.12); continue; }
    if (i === 0 || i === 2 && s < 0) { I.unit(x, z, r, () => { I.box(0, 0, 0.5, 2.7, 2.35, 0.95, 0x4a2f1e); I.box(0, 2.35, 0.5, 2.9, 0.18, 1.1, 0x6b4428, false); I.box(0, 2.53, 0.5, 1.2, 0.3, 0.8, 0x6b4428, false); I.box(0, 0.1, 0.99, 0.72, 2, 0.02, 0x5e1f3c, false); for (const q of [-1, 1]) { I.box(q * 0.45, 0, 1, 0.12, 2.35, 0.1, 0x6b4428, false); I.box(q * 1.25, 0, 1, 0.12, 2.35, 0.1, 0x6b4428, false); I.box(q * 0.86, 1.1, 0.985, 0.4, 0.4, 0.02, 0x2a1a10, false); I.box(q * 0.86, 0.12, 1.12, 0.55, 0.16, 0.3, 0x6b4428, false); } }); continue; }
    I.unit(x, z, r, () => {
      I.box(0, 0, 0.7, 2.9, 0.14, 1.4, 0xd8cfbf, false); I.box(0, 0.14, 0.4, 2.1, 0.9, 0.65, n % 2 ? 0xa5584c : 0x6f7f72); I.box(0, 1.04, 0.42, 2.4, 0.07, 0.78, MARBLE, false);
      for (const q of [-1, 1]) { I.post(q * 1.15, 1.1, 0.25, 0.11, 2.75, 0xb8786a, false); I.box(q * 1.15, 3.85, 0.25, 0.32, 0.22, 0.32, GOLD, false); I.post(q * 0.8, 1.11, 0.5, 0.06, 0.28, GOLD, false, 0.03); candle(I, q * 0.8, 1.39, 0.5); }
      I.box(0, 4.07, 0.25, 2.8, 0.24, 0.45, MARBLE, false); I.box(0, 4.31, 0.25, 1.9, 0.2, 0.4, MARBLE, false); I.box(0, 4.51, 0.25, 1, 0.18, 0.35, MARBLE, false);
    });
    const k = n++ % 6; P.push({ px: [k * W0, 0, W0, H0], x: x - s * 0.06, y: 1.3, z, w: 1.75, h: 2.5, r }); border(I, x - s * 0.06, 1.3, z, 1.75, 2.5, r, GOLD, 0.1);
    I.rail(s * 7, z - 1.9, s * 7, z - 0.6, 0, { color: 0xcfc4b0 }); I.rail(s * 7, z + 0.6, s * 7, z + 1.9, 0, { color: 0xcfc4b0 });
  } });
  // pala maggiore, Via Crucis, rosone, avvisi
  for (const s of [-1, 1]) { const r = s > 0 ? WEST : EAST; P.push({ px: [(s > 0 ? 3 : 5) * W0, 0, W0, H0], x: s * 5.21, y: S + 2.6, z: -14.6, w: 1.6, h: 2.3, r }); border(I, s * 5.21, S + 2.6, -14.6, 1.6, 2.3, r, GOLD, 0.1); }
  P.push({ px: [0, 0, W0, H0], x: 0, y: S + 1.75, z: A + 0.22, w: 2.6, h: 3.65 }); border(I, 0, S + 1.75, A + 0.22, 2.6, 3.65, 0, GOLD, 0.14);
  for (let i = 0; i < 8; i++) { const x = i * 128; g.fillStyle = '#6b4a2c'; g.fillRect(x, 450, 124, 160); g.fillStyle = '#d8b98a'; g.fillRect(x + 10, 460, 104, 120); g.strokeStyle = '#4a3020'; g.lineWidth = 8; g.beginPath(); g.moveTo(x + 30 + i * 4, 570); g.lineTo(x + 74, 474); g.moveTo(x + 46, 490); g.lineTo(x + 92, 514); g.stroke(); g.fillStyle = ['#8f2430', '#27508a', '#b98a2c'][i % 3]; g.beginPath(); g.ellipse(x + 46, 550, 16, 28, 0.2, 0, 7); g.fill(); write(g, ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][i], x + 62, 597, 100, 22, '#f2e2b8', 'serif'); }
  [10.1, 3.9, -2.3, -8.5].forEach((z, i) => { for (const s of [-1, 1]) P.push({ px: [(i * 2 + (s > 0 ? 1 : 0)) * 128, 450, 124, 160], x: s * (N - 0.43), y: 2, z, w: 0.5, h: 0.64, r: s > 0 ? WEST : EAST }); });
  g.fillStyle = '#e9dcc0'; g.fillRect(1050, 450, 500, 330); write(g, 'PARROCCHIA DI SAN NICOLÒ', 1300, 490, 460, 34, '#5a3420', 'serif'); ['Messe feriali 18:30', 'Domenica 9:00 e 11:00', 'Confessioni sabato 16:00', 'Restauro della volta'].forEach((t, i) => write(g, t, 1300, 560 + i * 52, 440, 32, '#3a2a1c', 'serif', 500));
  P.push({ px: [1050, 450, 500, 330], x: 4.7, y: 1.4, z: 19.96, w: 1.5, h: 1, r: NORTH }); border(I, 4.7, 1.4, 19.96, 1.5, 1, NORTH, WOOD, 0.07);
  for (const s of [-1, 1]) { I.post(s * 1.9, 0, 18.6, 0.14, 0.85, MARBLE, true, 0.08); I.post(s * 1.9, 0.85, 18.6, 0.1, 0.15, MARBLE, false, 0.3); }
  I.prints(c, P);
  const q = sheet(512, 512), G = q.g; G.translate(256, 256); G.fillStyle = '#4a4038'; G.beginPath(); G.arc(0, 0, 254, 0, 7); G.fill();
  for (const [r0, k, w] of [[190, 12, 34], [118, 8, 34], [0, 1, 52]] as const) for (let i = 0; i < k; i++) { const a = (i / k) * PI * 2; G.fillStyle = ['#c8323c', '#2f6fc4', '#e8b53a', '#3f9a5c', '#8a4fb0'][(i + k) % 5]; G.beginPath(); G.arc(Math.cos(a) * r0, Math.sin(a) * r0, w, 0, 7); G.fill(); G.fillStyle = 'rgba(255,255,255,.28)'; G.beginPath(); G.arc(Math.cos(a) * r0 - 6, Math.sin(a) * r0 - 6, w * 0.5, 0, 7); G.fill(); }
  if (night) { G.fillStyle = 'rgba(8,12,30,.72)'; G.fillRect(-256, -256, 512, 512); }
  const rose = new THREE.CanvasTexture(q.c); rose.colorSpace = THREE.SRGBColorSpace;
  I.own(new THREE.Mesh(new THREE.CircleGeometry(1.15, 32).rotateY(PI).translate(0, 11.75, 19.95), new THREE.MeshBasicMaterial({ map: rose }))); I.tint(new THREE.TorusGeometry(1.2, 0.1, 6, 32).translate(0, 11.75, 19.95), TRIM);
  // candele votive
  I.box(5.6, 0, 16.2, 1.1, 0.7, 0.4, 0x2c2a28); for (let i = 0; i < 14; i++) candle(I, 5.15 + (i % 7) * 0.15, 0.7, 16.12 + Math.floor(i / 7) * 0.16, 0.08 + (i % 3) * 0.05);

  I.staff = [{ x: -3.6, z: -12.8, y: S, heading: SOUTH, look: 'prete', pose: 'Idle_Talking_Loop' }, ...[[2.4, 0], [4.3, 2], [-3.2, 1], [-4.4, 4], [3.1, 5]].map(([x, i]) => ({ x, z: 11.4 - i * 1.75, heading: NORTH, pose: 'Sitting_Idle_Loop' as const })), { x: 5.5, z: 15.4, heading: SOUTH }];
  I.crowd = 1; I.keepClear(-5.4, -hd, 5.4, -9.4);
}

// ---------- Casa della salute: accettazione, sala d'attesa, sei ambulatori ----------
/** lettino da visita o letto (lungo z, testa a nord) */
function couch(I: Interior, x: number, z: number, r: number, c: number, bed = false) {
  I.unit(x, z, r, () => {
    const w = bed ? 0.95 : 0.66, l = bed ? 2.05 : 1.9, y = bed ? 0.5 : 0.62;
    for (const s of [-1, 1]) for (const q of [-1, 1]) I.box(s * (w / 2 - 0.06), 0, q * (l / 2 - 0.15), 0.05, y, 0.05, 0xc9ced2, false);
    I.box(0, y, 0, w, 0.05, l, 0xc9ced2, false); I.box(0, y + 0.05, 0.18, w - 0.04, 0.1, l - 0.4, c, false);
    I.tint(new THREE.BoxGeometry(w - 0.04, 0.1, 0.62).rotateX(0.5).rotateY(I.at.r).translate(I.P(0, -l / 2 + 0.28)[0], y + 0.24, I.P(0, -l / 2 + 0.28)[1]), bed ? 0xf6f8f8 : c);
    if (bed) { I.box(0, y + 0.13, 0.35, w, 0.06, l - 0.85, 0x7fb5c4, false); for (const q of [-1, 1]) I.box(0, 0.2, q * (l / 2), w, 0.75, 0.05, 0xdfe5e8, false); } else I.box(0, y + 0.155, 0.1, 0.4, 0.008, l - 0.45, 0xffffff, false);
    I.solid(-w / 2, -l / 2, w / 2, l / 2, y + 0.3);
  });
}
/** armadietto bianco coi vetri e le medicine, contro il muro */
function cabinet(I: Interior, x: number, z: number, r: number, w: number, rnd: Rnd) {
  I.unit(x, z, r, () => { I.box(0, 0, 0.22, w, 0.85, 0.44, 0xeef1f1); I.box(0, 0.85, 0.22, w + 0.03, 0.04, 0.48, 0xb8c4c6, false); for (let i = 0; i < Math.round(w / 0.5); i++) I.box(-w / 2 + (i + 0.5) * 0.5, 0.42, 0.45, 0.16, 0.025, 0.02, 0x8d979b, false);
    I.box(0, 1.45, 0.04, w, 0.9, 0.03, 0xdde4e5, false); for (const y of [1.45, 1.87, 2.33]) I.box(0, y, 0.16, w, 0.03, 0.28, 0xeef1f1, false); for (const s of [-1, 1]) I.box(s * (w / 2 - 0.015), 1.45, 0.16, 0.03, 0.9, 0.28, 0xeef1f1, false);
    for (const y of [1.48, 1.9]) for (let i = 0; i < w / 0.17 - 1; i++) if (rnd() < 0.8) I.box(-w / 2 + 0.13 + i * 0.17, y, 0.15, 0.1, 0.12 + rnd() * 0.16, 0.1, pickOf([0xffffff, 0x3f9aa0, 0xd9534a, 0x3f6fb0, 0xe8c24a, 0xd8e6ea], rnd), false); I.glass(0, 1.48, 0.31, w, 0.84, 0.01); });
}
export function salute(I: Interior, shop: ShopDoor, _n: string, rnd: Rnd) {
  const hd = 11, TEAL = 0x3f9aa0, W = { color: '#f1f4f2', low: '#9cc9c6' }, D = { ...W, frame: 0xd8dedd };
  open(I, shop, 22, 22, 3.2, { wall: W.color, low: W.low, floor: 'gres', tint: '#eef4f3', light: 0xf6fbff }, { hemi: 1.5, sun: 0.7, lamp: 20, reach: 22 }); I.hemi.groundColor.set(0xf4f8f8);
  I.wall(-11, 3, 11, 3, { ...D, doors: [[0, 2.5, 2.5]] });
  const Z = [0.7, -3.95, -8.65];
  for (const s of [-1, 1]) { I.wall(s * 1.4, -hd, s * 1.4, 3, { ...D, doors: Z.map((z) => [z, 1.15]) }); for (const z of [-1.6, -6.3]) I.wall(s * 1.4, z, s * 11, z, W); }
  neon(I, [-8, -3, 3, 8], [5.2, 8.6], 0.3, 1.4); neon(I, [0], [1.4, -3.2, -7.8], 0.3, 1.4); neon(I, [-8.4, -4.4, 4.4, 8.4], Z, 1.3, 0.3);
  // accettazione
  I.box(-6.6, 0, 5.1, 5.4, 1.05, 0.65, 0xf4f6f5); I.box(-6.6, 0.12, 5.44, 5.4, 0.2, 0.02, TEAL, false); I.box(-6.6, 1.05, 5.1, 5.5, 0.05, 0.8, 0xd9c7a4, false); I.box(-9.6, 0, 5.1, 1.0, 1.05, 0.1, 0xf4f6f5);
  for (const x of [-8, -5.2]) { I.f('computerScreen', x + 0.6, 5, PI, { y: 1.1 }); I.f('clipboard', x - 0.5, 5.1, 0.3, { y: 1.1 }); I.f('chairDesk', x, 4, 0, { solid: false }); } I.glass(-6.6, 1.1, 5.35, 5.4, 0.6, 0.02); I.f('potted_plant_04', -4.2, 5.1, 0, { y: 1.1 });
  for (let i = 0; i < 4; i++) I.f('drawer_cabinet', -9.8 + i * 1.18, 3.35, 0);
  // sala d'attesa: file di sedute verso lo schermo dei numeri
  for (const [x, z, r, n] of [[5.6, 6.2, NORTH, 6], [5.6, 7.9, NORTH, 6], [5.6, 9.6, NORTH, 6], [10.65, 7.4, WEST, 5], [-10.65, 8.2, EAST, 5]] as const) seats(I, x, z, r, n, TEAL);
  table(I, 9.2, 4, 1, 0.6, 0xe4dcc8, 0x8d949a, 0.45); for (let i = 0; i < 4; i++) I.box(8.9 + i * 0.2, 0.45 + (i % 2) * 0.01, 4 + (i % 2) * 0.1, 0.22, 0.012, 0.3, [0xd9534a, 0xe8c24a, 0x3f6fb0, 0xf2f2f2][i], false);
  I.box(3, 0, 10.5, 0.45, 1.5, 0.35, 0x2c3136); I.glow(3, 0.95, 10.31, 0.34, 0.4, NORTH, 0x7fd0d4); I.box(-3.2, 0, 10.55, 1, 1.85, 0.8, 0x34506b); I.glow(-3.2, 0.75, 10.14, 0.75, 0.95, NORTH, 0xcfe6f2);
  for (const x of [-10.4, 10.4]) I.f('pottedPlant', x, 10.4); I.f('korean_fire_extinguisher_01', 1.9, 3.4); I.f('trashcan', 2.4, 10.5); I.f('WetFloorSign_01', -1.7, 8.3, 0.5); I.f('wall_clock', -2.2, 3.1, 0, { y: 2.2 });
  for (const x of [-7.5, 7.5]) windowAt(I, x, 0.9, 10.98, PI, 2.4, 1.6); for (const s of [-1, 1]) { windowAt(I, s * 10.98, 1, 7, s > 0 ? WEST : EAST, 2, 1.5); for (const z of Z) windowAt(I, s * 10.98, 1.1, z, s > 0 ? WEST : EAST, 1.6, 1.3); } windowAt(I, 0, 1.1, -10.98, 0, 1.6, 1.4);
  bench(I, 1.08, -1.6, WEST, 1.8); bench(I, -1.08, -6.3, EAST, 1.8);
  const doc = (x: number, z: number, r: number) => { desk(I, x, z, r, 'metal_office_desk', ['clipboard', 'binder_notebook']); }, sink = (x: number, z: number, r: number) => I.unit(x, z, r, () => { I.box(0, 0, 0.24, 0.6, 0.82, 0.46, 0xeef1f1); I.box(0, 0.82, 0.24, 0.62, 0.07, 0.5, 0xffffff, false); I.box(0, 0.89, 0.1, 0.03, 0.22, 0.03, 0xb4babd, false); I.box(0, 1.09, 0.17, 0.03, 0.03, 0.16, 0xb4babd, false); I.box(0, 1.35, 0.01, 0.5, 0.65, 0.02, 0xbcd4de, false); });

  // 1 medicina generale (sinistra, davanti)
  doc(-8.6, 0.2, EAST); for (const z of [-0.3, 0.9]) I.f('chairModernCushion', -6.1, z, WEST); couch(I, -3.6, -0.4, NORTH, 0x2f6f8a); cabinet(I, -6.5, 2.92, PI, 2.4, rnd); sink(-9.6, 2.92, PI);
  // 2 infermeria: tre letti con le tende
  for (const x of [-9.8, -7.2, -4.6]) { couch(I, x, -5.15, SOUTH, 0xf2f5f6, true); I.box(x + 0.85, 0, -6, 0.45, 0.6, 0.42, 0xeef1f1); I.box(x + 0.85, 0.6, -6, 0.48, 0.03, 0.45, 0xd9c7a4, false); I.box(x + 0.85, 0.42, -5.78, 0.14, 0.02, 0.02, 0x8d979b, false); I.f('ceramic_vase_01', x + 0.85, -6, 0, { y: 0.63, scale: 0.7 }); I.post(x - 0.75, 0, -5.9, 0.02, 1.9, 0xb4babd, false); I.box(x - 0.75, 1.88, -5.9, 0.3, 0.02, 0.02, 0xb4babd, false); I.box(x - 0.63, 1.55, -5.9, 0.1, 0.28, 0.05, 0xdcebef, false); }
  for (const x of [-8.5, -5.9]) { I.box(x + 0.15, 2.4, -5, 0.03, 0.03, 2.4, 0xb4babd, false); for (let i = 0; i < 6; i++) I.box(x + 0.15 + (i % 2) * 0.05, 0.4, -6 + i * 0.13, 0.04, 2, 0.12, 0x8fc4c4, false); } cabinet(I, -8, -1.68, PI, 2.8, rnd); sink(-5, -1.68, PI);
  // 3 prelievi e vaccinazioni
  doc(-9.2, -9, EAST); for (const z of [-7.5, -9.9]) I.unit(-4.2, z, WEST, () => { I.box(0, 0, 0, 0.6, 0.45, 0.6, 0xd8dedf); I.box(0, 0.45, 0, 0.62, 0.1, 0.62, 0x2f6f8a, false); I.box(0, 0.55, -0.3, 0.62, 0.75, 0.1, 0x2f6f8a, false); for (const s of [-1, 1]) I.box(s * 0.38, 0.62, 0.05, 0.12, 0.08, 0.6, 0x2f6f8a, false); }); cabinet(I, -6.8, -10.96, 0, 3, rnd); I.f('medical_box', -6.2, -10.7, 0, { y: 0.89 }); I.f('kitchenFridge', -10.3, -6.8, PI);
  // 4 dentista (destra, davanti): poltrona, lampada, riunito
  I.unit(6.2, 0.4, SOUTH, () => {
    const c = 0x3f7f9c, part = (w: number, h: number, l: number, y: number, z: number, t: number, q = c) => { const [a, b] = I.P(0, z); I.tint(new THREE.BoxGeometry(w, h, l).rotateX(t).rotateY(I.at.r).translate(a, y, b), q); };
    I.post(0, 0, 0, 0.35, 0.08, 0xd8dedf, false); I.post(0, 0.08, 0, 0.12, 0.4, 0xd8dedf, false); part(0.62, 0.14, 0.75, 0.56, 0.1, 0); part(0.58, 0.12, 0.95, 0.8, -0.62, 0.55); part(0.3, 0.1, 0.3, 1.12, -1.14, 0.55); part(0.5, 0.1, 0.8, 0.42, 0.78, 0.35);
    for (const s of [-1, 1]) I.box(s * 0.38, 0.72, -0.1, 0.08, 0.05, 0.5, 0xd8dedf, false); I.solid(-0.45, -1.25, 0.45, 1.15, 1);
    I.box(1.1, 0, -0.5, 0.4, 0.95, 0.45, 0xeef1f1); I.box(1.1, 0.95, -0.5, 0.06, 1.35, 0.06, 0xc9ced2, false); I.box(0.6, 2.28, -0.5, 1.05, 0.05, 0.05, 0xc9ced2, false); I.box(0.1, 2.05, -0.5, 0.04, 0.25, 0.04, 0xc9ced2, false); I.box(0.1, 1.95, -0.5, 0.34, 0.1, 0.2, 0xeef1f1, false); I.glow(0.1, 1.945, -0.5, 0.28, 0.15, 0, 0xfff8e0, true);
    I.box(0.75, 0.98, 0.15, 0.5, 0.04, 0.35, 0xdfe5e8, false); I.box(0.95, 0.98, -0.2, 0.05, 0.05, 0.6, 0xc9ced2, false); for (let i = 0; i < 4; i++) I.box(0.6 + i * 0.1, 1.02, 0.15, 0.02, 0.03, 0.22, 0x8d979b, false);
  }); I.f('metal_stool_03', 5.2, -0.6); cabinet(I, 8.6, 2.92, PI, 3, rnd); sink(4, 2.92, PI); desk(I, 9.6, -0.6, WEST, 'metal_office_desk', ['clipboard']);
  // 5 radiologia: lettino, colonna col tubo, stativo, lastre accese, cabina
  couch(I, 6.6, -4.1, EAST, 0x3a4248); I.box(6.9, 0, -5.9, 0.3, 2.9, 0.3, 0xdfe5e8); I.box(6.9, 1.95, -5.1, 0.16, 0.16, 1.5, 0xdfe5e8, false); I.box(6.9, 1.55, -4.2, 0.5, 0.45, 0.5, 0xf4f6f5, false); I.post(6.9, 1.38, -4.2, 0.12, 0.2, 0x3a4248, false, 0.16); I.box(9.6, 0, -5.9, 0.3, 2.2, 0.25, 0xdfe5e8); I.box(9.6, 1, -5.72, 0.7, 0.75, 0.12, 0x3a4248, false);
  I.wall(2.9, -2.4, 2.9, -1.6, { ...W, h: 2.2 }); I.f('computerScreen', 4.2, -2, PI, { y: 0.95 }); I.box(4.2, 0, -2, 1.5, 0.95, 0.6, 0xeef1f1);
  for (const x of [7.4, 8.6]) { I.box(x, 1.3, -1.72, 1, 0.8, 0.06, 0x3a4248, false); I.glow(x, 1.34, -1.755, 0.92, 0.72, PI, 0xe6f2f8); }
  // 6 medici: tavolo, libri, caffè
  table(I, 6.4, -8.8, 2.2, 1, 0xd9c7a4, 0x8d949a); for (const [x, r] of [[5.7, 0], [7.1, 0]] as const) { I.f('chairModernCushion', x, -9.6, r); I.f('chairModernCushion', x, -8, PI); } I.f('classic_laptop', 6.8, -8.8, 0.4, { y: 0.75 }); for (const x of [5.6, 6]) I.f('clipboard', x, -8.7, x, { y: 0.75 });
  const kt = I.run(['kitchenCabinet', 'kitchenSink'], 8.6, -10.65, 0)[0].max.y; I.f('kitchenCoffeeMachine', 9, -10.65, 0, { y: kt }); I.unit(4, -10.8, 0, () => { for (const s of [-1, 1]) I.box(s * 1.15, 0, 0.1, 0.05, 2.1, 0.34, 0xeef1f1, false); I.box(0, 2.08, 0.1, 2.35, 0.04, 0.34, 0xeef1f1, false); I.shelves(0, 0.02, 2.2, 'book', rnd, 0.15, 4, 0xeef1f1); }); I.f('sofa_02', 10.4, -8.6, WEST);

  // fogli: insegna, targhe, tabella della vista, schermo dei numeri, lastre, manifesti
  const { c, g } = sheet(1024, 1024), P: Print[] = [];
  g.fillStyle = css(TEAL); g.fillRect(0, 0, 1024, 130); write(g, 'CASA DELLA SALUTE · ACCETTAZIONE', 512, 68, 960, 58, '#ffffff');
  const T = ['1 · MEDICINA GENERALE', '2 · INFERMERIA', '3 · PRELIEVI', '4 · DENTISTA', '5 · RADIOLOGIA', '6 · SALA MEDICI']; T.forEach((t, i) => { const x = (i % 2) * 512, y = 140 + Math.floor(i / 2) * 70; g.fillStyle = '#f4f8f8'; g.fillRect(x, y, 504, 62); g.fillStyle = css(TEAL); g.fillRect(x, y, 14, 62); write(g, t, x + 258, y + 33, 450, 36, '#1d4a50'); });
  g.fillStyle = '#0e2a30'; g.fillRect(0, 360, 512, 290); write(g, 'ORA SERVIAMO', 256, 405, 460, 42, '#8fe0e4'); write(g, 'A 047', 256, 520, 460, 140, '#ffffff'); write(g, 'AMBULATORIO 1', 256, 615, 460, 40, '#ffd65a');
  g.fillStyle = '#ffffff'; g.fillRect(520, 360, 220, 290); ['E', 'F P', 'T O Z', 'L P E D', 'P E C F D'].forEach((t, i) => write(g, t, 630, 395 + i * 54, 200, 58 - i * 10, '#111111'));
  for (const i of [0, 1]) { const x = 750 + i * 137; g.fillStyle = '#16212a'; g.fillRect(x, 360, 132, 160); g.strokeStyle = 'rgba(226,240,248,.85)'; g.lineCap = 'round'; if (i) { for (const q of [-1, 1]) for (let k = 0; k < 6; k++) { g.lineWidth = 5; g.beginPath(); g.moveTo(x + 66, 385 + k * 20); g.quadraticCurveTo(x + 66 + q * 60, 388 + k * 20, x + 66 + q * 46, 410 + k * 20); g.stroke(); } g.lineWidth = 12; g.beginPath(); g.moveTo(x + 66, 372); g.lineTo(x + 66, 508); g.stroke(); } else for (let k = 0; k < 5; k++) { g.lineWidth = 9; g.beginPath(); g.moveTo(x + 66 + (k - 2) * 10, 470); g.lineTo(x + 66 + (k - 2) * 22, 396 + Math.abs(k - 2) * 14); g.stroke(); } }
  [['LAVATI LE MANI', '#3f9aa0'], ['DONA IL SANGUE', '#c8323c'], ['VACCINATI', '#3f6fb0'], ['SMETTI DI FUMARE', '#5a6a3a']].forEach(([t, k], i) => { const x = i * 256; g.fillStyle = k; g.fillRect(x, 660, 250, 350); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); if (i === 1) { g.moveTo(x + 125, 720); g.bezierCurveTo(x + 125, 720, x + 60, 800, x + 60, 845); g.arc(x + 125, 845, 65, PI, 0, true); g.bezierCurveTo(x + 190, 800, x + 125, 720, x + 125, 720); } else g.arc(x + 125, 820, 78, 0, 7); g.fill(); g.fillStyle = k; if (i === 0 || i === 2) { g.fillRect(x + 110, 765, 30, 110); g.fillRect(x + 70, 805, 110, 30); } else if (i === 3) { g.fillRect(x + 70, 808, 110, 24); g.save(); g.translate(x + 125, 820); g.rotate(-0.8); g.fillStyle = '#c8323c'; g.fillRect(-84, -9, 168, 18); g.restore(); } write(g, t, x + 125, 965, 230, 34, '#ffffff'); });
  P.push({ px: [0, 0, 1024, 130], x: -6.6, y: 2.35, z: 3.1, w: 5, h: 0.63 }, { px: [520, 360, 220, 290], x: -1.5, y: 1.2, z: 1.9, w: 0.6, h: 0.8, r: WEST }, { px: [750, 360, 132, 160], x: 7.4, y: 1.38, z: -1.765, w: 0.5, h: 0.62, r: NORTH }, { px: [887, 360, 132, 160], x: 8.6, y: 1.38, z: -1.765, w: 0.5, h: 0.62, r: NORTH });
  Z.forEach((z, i) => { for (const s of [-1, 1]) { const k = i + (s > 0 ? 3 : 0); P.push({ px: [(k % 2) * 512, 140 + Math.floor(k / 2) * 70, 504, 62], x: s * 1.3, y: 2.35, z, w: 1.5, h: 0.19, r: s > 0 ? WEST : EAST }); } });
  ([[0, -1.3, 1.15, -2.2, EAST], [1, 10.97, 1.2, 4.3, WEST], [2, -10.97, 1.2, 4.6, EAST], [3, 1.3, 1.15, -6.3, WEST], [1, 3, 1.1, 3.1, 0], [2, -6, 1.2, -6.2, NORTH]] as const).forEach(([k, x, y, z, r]) => P.push({ px: [k * 256, 660, 250, 350], x, y, z, w: 0.75, h: 1.05, r }));
  I.prints(c, P); I.box(6.4, 1.45, 3.1, 1.9, 1.12, 0.06, 0x15181c, false); I.prints(sheetCopy(c, 0, 360, 512, 290), [{ px: [0, 0, 512, 290], x: 6.4, y: 1.5, z: 3.14, w: 1.8, h: 1.02 }], true);

  I.staff = [{ x: -8, z: 4, heading: SOUTH, look: 'infermiere', pose: 'Sitting_Idle_Loop' }, { x: -5.2, z: 4, heading: SOUTH, look: 'infermiere', pose: 'Sitting_Idle_Loop' }, { x: -8.6, z: 0.2, heading: EAST, look: 'medico', pose: 'Sitting_Idle_Loop' }, { x: -7.9, z: -3.3, heading: -2.6, look: 'infermiere' },
    { x: 5.3, z: 0.3, heading: 1.2, look: 'medico' }, { x: 5.6, z: -2.6, heading: 2.6, look: 'medico' }, { x: 4.4, z: 6.2, heading: NORTH, pose: 'Sitting_Idle_Loop' }, { x: 6.8, z: 7.9, heading: NORTH, pose: 'Sitting_Idle_Loop' }, { x: 10.65, z: 7.1, heading: WEST, pose: 'Sitting_Idle_Loop' }];
  I.crowd = 1; I.keepClear(-11, -hd, -1.4, 3); I.keepClear(1.4, -hd, 11, 3); I.keepClear(-11, 3, -3.8, 5.6);
}
/** pezzo di un foglio su un foglio suo (schermi accesi) */
function sheetCopy(c: HTMLCanvasElement, x: number, y: number, w: number, h: number) { const s = sheet(w, h); s.g.drawImage(c, x, y, w, h, 0, 0, w, h); return s.c; }

// ---------- municipio: atrio con lo scalone, anagrafe, ufficio tecnico, sala nozze, consiglio, sindaco ----------
export function municipio(I: Interior, shop: ShopDoor, _n: string, rnd: Rnd) {
  const Y2 = 3.9, H = 7.8, CREAM = '#efe6d2', U = 0xf3ecdc, RED = 0x8a2430, DESK = 0x7a5434;
  open(I, shop, 26, 18, H, { wall: CREAM, low: '#cdb890', floor: 'terrazzo', tint: '#fff4e4', light: 0xffecd0 }, { hemi: 1.2, sun: 0.7, lamp: 34, reach: 24 });
  I.lights.forEach((l, i) => l.position.set(0, i ? 5.8 : 2.8, i ? -2 : 5));
  const low = '#b9a27a', F = { h: Y2, color: CREAM, low, frame: WOOD }, G = { y: Y2, h: Y2, color: '#f2ebda', low: '#c9b48c', frame: WOOD };
  I.wall(-5, -9, -5, 9, { ...F, doors: [[5, 2, 2.6], [-6.4, 1.2, 2.3]] }); I.wall(5, -9, 5, 9, { ...F, doors: [[5, 1.5, 2.5], [-6.4, 1.6, 2.5]] });
  I.wall(-13, -2.4, -5, -2.4, { ...F, doors: [[-12, 1.1]] }); I.wall(5, -1.4, 13, -1.4, F);
  I.wall(-5, -9, -5, 9, { ...G, doors: [[2, 1.7, 2.5]] }); I.wall(5, -9, 5, 9, { ...G, doors: [[4.6, 1.4, 2.5], [-6.2, 1.4, 2.5]] }); I.wall(5, -0.4, 13, -0.4, G);
  // piano nobile e scalone
  I.deck(-13, -9, -5, 9, Y2, U, 'parquet'); I.deck(5, -9, 13, 9, Y2, U, 'parquet'); I.deck(-5, -9, 5, -4, Y2, U, 'parquet'); for (const s of [-1, 1]) I.deck(s > 0 ? 3.4 : -5, -4, s > 0 ? 5 : -3.4, 9, Y2, U, 'parquet'); I.deck(-3.4, 7.2, 3.4, 9, Y2, U, 'parquet');
  I.stairs(-1.6, -4, 1.6, 2.4, 0, Y2, 2, -1, { step: 0xf0e9dc, side: 0xd8ccb6, rail: WOOD });
  const R = { color: 0x4a3a2c, gap: 0.24 }; for (const s of [-1, 1]) { I.rail(s * 3.4, -4, s * 3.4, 7.2, Y2, R); I.rail(s * 3.4, -4, s * 1.65, -4, Y2, R); I.box(s * 3.35, Y2 - 0.36, 1.6, 0.12, 0.3, 11.3, GOLD, false); for (const z of [-3.8, 7]) I.post(s * 3.55, 0, z, 0.19, Y2 - 0.26, MARBLE, true, 0.16); } I.rail(-3.4, 7.2, 3.4, 7.2, Y2, R); I.box(0, Y2 - 0.36, 7.25, 6.8, 0.3, 0.12, GOLD, false);
  for (let i = 0; i < 22; i++) I.box(0, (i / 22) * Y2, 2.4 - (i + 0.5) * (6.4 / 22) + 0.015, 1.5, Y2 / 22 + 0.012, 6.4 / 22, RED, false); I.box(0, 0.003, 5.4, 1.5, 0.008, 6, RED, false);
  const ch = I.size('Chandelier_03').y * 1.8; I.f('Chandelier_03', 0, 4.4, 0, { y: 4.7, scale: 1.8 }); I.box(0, 4.65 + ch, 4.4, 0.03, H - 4.65 - ch, 0.03, GOLD, false);
  for (const s of [-1, 1]) { I.box(s * 4.4, 0, 0.6, 0.6, 0.9, 0.6, MARBLE); I.f('marble_bust_01', s * 4.4, 0.6, s > 0 ? WEST : EAST, { y: 0.9 }); I.f('pottedPlant', s * 4.5, 8.4); flag(I, s * 2.2, 3.1, s > 0 ? 0 : 1); } bench(I, -4.6, 2.9, EAST, 1.8); bench(I, 4.6, 2.9, WEST, 1.8); I.f('standing_chalkboard_01', 2.6, 7.9, 2.7); I.f('horse_statue_01', 0, -8.4, 0, { scale: 3 });
  // finestre dei due piani
  for (const y of [0.9, Y2 + 0.8]) for (const [x, z, r] of [[-10.8, 8.98, PI], [-7.2, 8.98, PI], [7.2, 8.98, PI], [10.8, 8.98, PI], [-9, -8.98, 0], [7.2, -8.98, 0], [10.8, -8.98, 0], [-12.98, 5, EAST], [12.98, 3.8, WEST], [12.98, -5.2, WEST]] as const) windowAt(I, x, y, z, r, 1.3, 2, { frame: 0xe9dfc8, curtain: y > 2 ? (x < 0 ? RED : 0x2f5063) : undefined });
  for (const x of [-2.4, 0, 2.4]) windowAt(I, x, Y2 + 0.5, 8.98, PI, 1.2, 2.5, { frame: 0xe9dfc8 });
  // anagrafe: tre sportelli, archivi, attesa
  I.box(-9.6, 0, 1.4, 6.6, 1.05, 0.6, DESK); I.box(-9.6, 1.05, 1.4, 6.7, 0.05, 0.75, 0xd9c7a4, false); I.box(-9.6, 0.1, 1.71, 6.4, 0.05, 0.02, GOLD, false);
  for (const x of [-12, -9.6, -7.2]) { I.f('computerScreen', x + 0.5, 1.3, PI, { y: 1.1 }); I.f('chairDesk', x, 0.2, 0, { solid: false }); I.glass(x, 1.1, 1.6, 2, 0.8, 0.02); I.f('binder_notebook', x - 0.5, 1.4, x, { y: 1.1 }); } for (const x of [-12.9, -10.8, -8.4, -6.3]) I.box(x, 1.1, 1.6, 0.05, 0.85, 0.06, 0x9aa1a8, false);
  for (let i = 0; i < 5; i++) I.f('drawer_cabinet', -10.6 + i * 1.16, -2.05, 0); seats(I, -8.8, 6.4, NORTH, 6, 0x7a2f3c); seats(I, -8.8, 8, NORTH, 6, 0x7a2f3c); I.f('trashcan', -5.5, 8.4); neon(I, [-11, -7], [0.2, 5.6], 0.3, 1.6, 0xfffaf0, Y2 - 0.28);
  // archivio: scaffali di faldoni
  for (const z of [-4.4, -6.2, -8.4]) I.unit(-9.4, z, 0, () => { I.box(0, 0, 0, 5, 2.4, 0.04, 0x8f979e, false); for (const q of [-2.5, 0, 2.5]) I.box(q, 0, 0.16, 0.05, 2.4, 0.34, 0x8f979e, false); I.shelves(0, 0.1, 4.8, 'book', rnd, 0.15, 5, 0x9aa1a8); }); I.f('wooden_stool_01', -6, -8.2); I.f('cardboard_box_01', -12.5, -8.4, 0.3); I.f('cardboard_box_01', -12.4, -7.6, 1); neon(I, [-9.4], [-3.4, -7.2], 1.8, 0.3, 0xfffaf0, Y2 - 0.28);
  // ufficio tecnico: scrivanie, tavolo coi disegni, plastico del paese
  desk(I, 11.2, 7, WEST, 'metal_office_desk', ['desk_lamp_arm_01', 'clipboard']); desk(I, 11.2, 1.2, WEST, 'metal_office_desk', ['binder_notebook', 'clipboard']); table(I, 7.8, 1.6, 2.4, 1.3, 0xe9e2d0, WOOD, 0.9);
  I.box(7.8, 0.9, 1.6, 2.2, 0.03, 1.1, 0x8fa870, false); I.box(7.8, 0.932, 1.6, 2.2, 0.006, 0.16, 0x5a93c4, false); for (let i = 0; i < 34; i++) { const x = 6.8 + rnd() * 2, z = rnd() < 0.5 ? 1.12 + rnd() * 0.3 : 1.78 + rnd() * 0.32; I.box(x, 0.93, z, 0.07 + rnd() * 0.07, 0.05 + rnd() * 0.09, 0.07 + rnd() * 0.05, pickOf([0xe8d2a6, 0xc98e6b, 0xefe6d2, 0xd9a07a], rnd), false); } I.glass(7.8, 0.92, 1.6, 2.3, 0.35, 1.2);
  I.f('bookcaseOpen', 5.5, 7.6, EAST); I.f('drawer_cabinet', 6.4, -1.05, 0); neon(I, [7, 11], [1.8, 6.4], 0.3, 1.6, 0xfffaf0, Y2 - 0.28);
  // sala nozze: tavolo, sposi, invitati
  rug(I, 9.2, -5.4, 3, 6.4, 0); table(I, 10.9, -5.4, 0.9, 2.6, 0x6b4428, 0x54351f); I.f('ceramic_vase_01', 10.9, -5.4, 0, { y: 0.75 }); I.f('binder_notebook', 10.8, -4.8, WEST, { y: 0.75 }); I.f('gallinera_chair', 11.9, -5.4, WEST); for (const z of [-5.9, -4.9]) I.f('gallinera_chair', 9.7, z, EAST); for (let i = 0; i < 2; i++) for (const z of [-8.2, -7.4, -3.4, -2.6]) I.f('chairCushion', 8.3 - i * 1.2, z, EAST); flag(I, 12.4, -7.6, 0); flag(I, 12.4, -3.4, 1);
  for (const s of [-1, 1]) I.f('antique_ceramic_vase_01', 7, -5.4 + s * 1.2); I.f('Chandelier_02', 9.2, -5.4, 0, { y: Y2 - 0.26 - I.size('Chandelier_02').y });

  I.level = Y2;
  // sala del consiglio: banco della presidenza, due ali di banchi, pubblico
  I.box(-9, 0, -7.6, 5.4, 0.16, 2.2, 0x6b4428, false); I.box(-9, 0.16, -6.9, 4.8, 0.95, 0.6, DESK); I.box(-9, 1.11, -6.9, 5, 0.05, 0.75, 0x54351f, false); for (const x of [-10.6, -9, -7.4]) { I.f('gallinera_chair', x, -7.9, 0, { y: 0.16, solid: true }); I.box(x, 1.16, -6.75, 0.5, 0.12, 0.04, 0xf4f1e6, false); I.box(x + 0.3, 1.16, -6.95, 0.02, 0.28, 0.02, 0x22262a, false); }
  for (const s of [-1, 1]) { const x = -9 + s * 2.6; I.box(x, 0, -2.4, 0.55, 0.95, 5.6, DESK); I.box(x, 0.95, -2.4, 0.7, 0.05, 5.7, 0x54351f, false); for (let i = 0; i < 4; i++) { const z = -4.5 + i * 1.4; I.f('chairCushion', x + s * 0.7, z, s > 0 ? WEST : EAST); I.box(x - s * 0.1, 1, z, 0.02, 0.26, 0.02, 0x22262a, false); I.box(x + s * 0.05, 1, z + 0.35, 0.3, 0.01, 0.21, 0xf4f1e6, false); } }
  rug(I, -9, -2.6, 3.2, 5, 0, Y2); for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) I.f('chairCushion', -11.6 + i * 0.75, 4.6 + j * 1.15, PI); flag(I, -12.4, -8.3, 0); flag(I, -11.9, -8.6, 1); flag(I, -5.7, -8.4, 2); I.level = Y2; for (const z of [-3.4, 3]) I.f('Chandelier_02', -9, z, 0, { y: H - Y2 - I.size('Chandelier_02').y });
  // sindaco
  rug(I, 9.4, 4.6, 4.4, 3.6, 2, Y2); I.unit(11.2, 4.6, WEST, () => { I.box(0, 0, 0.75, 2.2, 0.74, 0.95, 0x54351f); I.box(0, 0.74, 0.75, 2.35, 0.05, 1.1, 0x6b4428, false); I.f('chairDesk', 0, -0.05, 0, { solid: false }); I.f('computerScreen', -0.6, 0.65, PI, { y: 0.79 }); I.f('desk_lamp_arm_01', 0.8, 0.6, PI, { y: 0.79 }); I.f('binder_notebook', 0.1, 0.9, 0, { y: 0.79 }); }); for (const z of [3.9, 5.3]) I.f('gallinera_chair', 8.6, z, EAST);
  flag(I, 12.4, 2.3, 0); flag(I, 12.4, 6.9, 1); I.f('sofa_02', 7.6, 8.3, PI); I.f('GothicCabinet_01', 6.6, 0.3, 0); I.f('vintage_grandfather_clock_01', 11.8, 0, 0); I.f('pottedPlant', 12.4, 8.4); I.f('Chandelier_02', 9.4, 4.6, 0, { y: H - Y2 - I.size('Chandelier_02').y });
  // giunta
  table(I, 9, -4.8, 4.6, 1.5, 0x6b4428, 0x54351f); for (let i = 0; i < 4; i++) { I.f('chairCushion', 7.3 + i * 1.13, -6, 0); I.f('chairCushion', 7.3 + i * 1.13, -3.6, PI); I.box(7.3 + i * 1.13, 0.75, -5.2, 0.21, 0.01, 0.3, 0xf4f1e6, false); } I.f('ceramic_vase_03', 9, -4.8, 0, { y: 0.75 }); I.f('bookcaseClosedWide', 7.4, -0.8, PI); I.f('bookcaseClosedWide', 9.2, -0.8, PI); I.f('Chandelier_02', 9, -4.8, 0, { y: H - Y2 - I.size('Chandelier_02').y });
  for (const s of [-1, 1]) I.f('antique_ceramic_vase_01', s * 4.4, -8.4); I.f('ClassicConsole_01', 0, -8.6, 0); I.f('mantel_clock_01', 0, -8.6, 0, { y: I.size('ClassicConsole_01').y }); I.level = 0;

  // fogli
  const { c, g } = sheet(2048, 1024), P: Print[] = [];
  for (let i = 0; i < 4; i++) landscape(g, i * 512, 0, 506, 380, i + 2, rnd);
  g.fillStyle = '#f2ead6'; g.fillRect(0, 390, 400, 480); crest(g, 200, 620, 2.4); write(g, 'COMUNE DI MIRA', 200, 838, 370, 42, '#4a2c1a', 'serif');
  g.fillStyle = '#e9e4cf'; g.fillRect(410, 390, 700, 480); for (let i = 0; i < 40; i++) { g.strokeStyle = i % 5 ? '#c9b98e' : '#d98d4a'; g.lineWidth = i % 5 ? 2 : 5; const x = 410 + rnd() * 700, y = 390 + rnd() * 480, a = rnd() * 7, l = 60 + rnd() * 220; g.save(); g.beginPath(); g.rect(410, 390, 700, 480); g.clip(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); g.restore(); } g.strokeStyle = '#5a93c4'; g.lineWidth = 16; g.beginPath(); g.moveTo(410, 560); g.bezierCurveTo(600, 700, 760, 500, 900, 680); g.bezierCurveTo(980, 780, 1060, 700, 1110, 760); g.stroke(); write(g, 'PIANO REGOLATORE', 760, 425, 500, 40, '#4a3a2c');
  ['ANAGRAFE', 'ARCHIVIO', 'UFFICIO TECNICO', 'SALA NOZZE', 'SALA DEL CONSIGLIO', 'UFFICIO DEL SINDACO', 'SALA DELLA GIUNTA'].forEach((t, i) => { const x = 1120 + (i % 2) * 464, y = 390 + Math.floor(i / 2) * 76; g.fillStyle = '#4a2c1a'; g.fillRect(x, y, 456, 68); g.strokeStyle = '#d9b23a'; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, 444, 56); write(g, t, x + 228, y + 36, 410, 40, '#f2e2b8', 'serif'); });
  g.fillStyle = '#9c2430'; g.fillRect(1120, 700, 250, 320); crest(g, 1245, 850, 1.3); g.fillStyle = '#f4f2ea'; for (let i = 0; i < 4; i++) { g.fillRect(1380 + i * 165, 700, 158, 220); write(g, ['TARI 2026', 'SAGRA', 'AVVISO', 'ORARI'][i], 1459 + i * 165, 728, 140, 28, ['#a5322c', '#2f6f4a', '#1f3f7a', '#4a3a2c'][i]); for (let k = 0; k < 7; k++) { g.fillStyle = 'rgba(40,40,40,.4)'; g.fillRect(1394 + i * 165, 756 + k * 21, 80 + rnd() * 48, 7); g.fillStyle = '#f4f2ea'; } }
  const pic = (i: number, x: number, y: number, z: number, r: number, w: number) => { P.push({ px: [i * 512, 0, 506, 380], x, y, z, w, h: w * 0.75, r }); border(I, x, y, z, w, w * 0.75, r, GOLD, 0.08); };
  pic(0, -4.9, 1.4, -2, EAST, 2.2); pic(1, 4.9, 1.4, -2, WEST, 2.2); pic(2, -2.9, Y2 + 1.2, -8.97, 0, 2.2); pic(3, 2.9, Y2 + 1.2, -8.97, 0, 2.2); pic(0, 5.1, Y2 + 1.3, 7, EAST, 1.7); pic(2, 12.96, Y2 + 1.3, -8, WEST, 1.4); pic(1, 12.96, 1.5, -1.9 - 0.9, WEST, 1); pic(3, -12.96, Y2 + 1.3, 0.6, EAST, 2); pic(1, -4.9, Y2 + 1.2, 6, EAST, 1.8); pic(0, 4.9, Y2 + 1.2, 7.2, WEST, 1.7);
  P.push({ px: [0, 390, 400, 480], x: 0, y: Y2 + 1.15, z: -8.97, w: 1.7, h: 2.04 }, { px: [0, 390, 400, 480], x: -7, y: Y2 + 1.5, z: -8.97, w: 1.3, h: 1.56 }, { px: [1120, 700, 250, 320], x: -11, y: Y2 + 1.1, z: -8.97, w: 1.3, h: 1.66 }, { px: [410, 390, 700, 480], x: 9, y: 1.3, z: -1.3, w: 2.6, h: 1.78 }, { px: [410, 390, 700, 480], x: 12.96, y: Y2 + 1.5, z: 6, w: 1.2, h: 0.82, r: WEST });
  const sign = (i: number, x: number, y: number, z: number, r: number, w = 1.5) => P.push({ px: [1120 + (i % 2) * 464, 390 + Math.floor(i / 2) * 76, 456, 68], x, y, z, w, h: w * 0.15, r });
  sign(0, -4.9, 2.72, 5, EAST, 1.9); sign(1, -4.9, 2.42, -6.4, EAST); sign(2, 4.9, 2.62, 5, WEST, 1.7); sign(3, 4.9, 2.62, -6.4, WEST); sign(4, -4.9, Y2 + 2.62, 2, EAST, 1.9); sign(5, 4.9, Y2 + 2.62, 4.6, WEST, 1.7); sign(6, 4.9, Y2 + 2.62, -6.2, WEST, 1.7);
  for (let i = 0; i < 4; i++) P.push({ px: [1380 + i * 165, 700, 158, 220], x: -12.96, y: 1.3, z: 7.9 - i * 0.6, w: 0.45, h: 0.63, r: EAST }); I.prints(c, P);

  I.staff = [{ x: -12, z: 0.2, heading: SOUTH, look: 'ispettore', pose: 'Sitting_Idle_Loop' }, { x: -7.2, z: 0.2, heading: SOUTH, look: 'ispettore', pose: 'Sitting_Idle_Loop' }, { x: -7.2, z: 2.4, heading: NORTH, pose: 'Idle_Talking_Loop' }, { x: 11.2, z: 7, heading: WEST, look: 'ispettore', pose: 'Sitting_Idle_Loop' }, { x: -8.5, z: 6.4, heading: NORTH, pose: 'Sitting_Idle_Loop' },
    { x: 11.2, z: 4.6, y: Y2, heading: WEST, look: 'maggiordomo', pose: 'Sitting_Idle_Loop' }, { x: -10.7, z: -3.1 + 0.8, y: Y2, heading: 0.4, look: 'maggiordomo', pose: 'Idle_Talking_Loop' }, { x: -8.6, z: -0.9, y: Y2, heading: -2.4, look: 'ispettore' }];
  I.crowd = 2; I.keepClear(-13, -9, -5, 1.8); I.keepClear(5, -9, 13, 9);
}

// ---------- fabbrica Brentol: serbatoi con la passerella, due linee di flaconi, robot, laboratorio ----------
export function fabbrica(I: Interior, shop: ShopDoor, name: string, rnd: Rnd) {
  const H = 9, GREY = 0x8d949a, STEEL = 0xc4cbcf, YEL = 0xe0b92a, BLUE = 0x2d6aa8, Y2 = 3.6;
  open(I, shop, 34, 44, H, { wall: '#d3d4ce', low: '#7f9aa8', floor: 'cemento', light: 0xfff6e4 }, { hemi: 1.2, sun: 1.0, lamp: 60, reach: 36 });
  // tetto a denti di sega: capriate, lucernari, neon
  for (let z = -18; z <= 18; z += 6) { I.box(0, 8.2, z, 34, 0.24, 0.2, GREY, false); for (let i = -7; i <= 7; i++) I.box(i * 2.3, 8.4, z, 0.08, 0.6, 0.08, GREY, false); for (const s of [-1, 1]) I.box(s * 16.75, 0, z, 0.4, 8.2, 0.45, 0xb8bab4); I.glow(0, 8.96, z + 3 > 20 ? 20 : z + 3, 30, 1.3, 0, I.daylight, true); }
  for (const x of [-9, 0, 9]) for (const z of [-12, -3, 6, 15]) { for (const q of [-1, 1]) I.box(x + q, 7.35, z, 0.015, 0.9, 0.015, 0x333333, false); I.box(x, 7.25, z, 2.6, 0.1, 0.35, 0xc9ccce, false); I.glow(x, 7.24, z, 2.4, 0.26, 0, 0xfffaf0, true); }
  // serbatoi di miscelazione: gambe, pancia, coperchio, motore, tubi
  const T = [-13, -8.4, -3.8, 0.8];
  T.forEach((x, i) => {
    const z = -18.6, band = [0xd94b3a, 0x2d6aa8, 0x3f9a5c, 0xe0a52b][i];
    for (const a of [0.8, 2.36, 3.93, 5.5]) I.box(x + Math.sin(a) * 1.35, 0, z + Math.cos(a) * 1.35, 0.16, 1.2, 0.16, GREY, false);
    I.post(x, 0.75, z, 0.35, 0.6, STEEL, false, 1.75, 20); I.post(x, 1.35, z, 1.75, 3.6, STEEL, false, 1.75, 20); I.post(x, 2.6, z, 1.77, 0.7, band, false, 1.77, 20); I.post(x, 4.95, z, 1.75, 0.45, STEEL, false, 0.5, 20); I.box(x, 5.4, z, 0.5, 0.7, 0.5, BLUE, false); I.post(x, 6.1, z, 0.2, 0.25, 0x3a4248, false);
    for (const y of [1.6, 4.6]) I.post(x, y, z, 1.8, 0.07, GREY, false, 1.8, 20);
    I.post(x + 0.9, 5.2, z - 0.8, 0.11, 2.6, band, false); I.solid(x - 1.8, z - 1.8, x + 1.8, z + 1.8, 6); I.box(x, 0.35, z + 1, 0.14, 0.45, 0.14, band, false);
  });
  I.tint(new THREE.CylinderGeometry(0.16, 0.16, 18, 10).rotateZ(PI / 2).translate(-5, 7.8, -19.4), 0x3f9a5c); I.tint(new THREE.CylinderGeometry(0.12, 0.12, 18, 10).rotateZ(PI / 2).translate(-5, 7.4, -19.4), 0xd94b3a);
  // passerella davanti ai serbatoi
  I.deck(-15.6, -16.2, 3.4, -14.4, Y2, 0x6d747a, false); I.box(-6.1, Y2 - 0.01, -15.3, 19, 0.02, 1.8, 0x7c848a, false); I.stairs(3.4, -16, 8.8, -14.6, 0, Y2, 1, -1, { step: 0x7c848a, side: 0x545b61, rail: YEL });
  const R = { color: YEL, gap: 0.9 }; I.rail(-15.6, -14.4, 3.4, -14.4, Y2, R); I.rail(-15.6, -16.2, 3.4, -16.2, Y2, R); I.rail(-15.6, -16.2, -15.6, -14.4, Y2, R); for (const x of [-15.2, -9, -2.8, 3.1]) for (const z of [-16, -14.6]) I.box(x, 0, z, 0.16, Y2 - 0.26, 0.16, GREY);
  for (const x of T) { I.unit(x, -14.6, NORTH, () => { I.box(0, Y2 + 0.75, 0.05, 0.7, 0.45, 0.16, 0x39434d, false); I.glow(-0.12, Y2 + 0.85, 0.14, 0.34, 0.24, 0, 0x7fd0a0); for (const q of [0, 1, 2]) I.glow(0.18 + (q % 2) * 0.09, Y2 + 0.85 + q * 0.08, 0.14, 0.05, 0.05, 0, [0xff4a3a, 0xffd23a, 0x4ae06a][q]); }); }

  // due linee: riempitrice, tappatrice, etichettatrice, e il nastro dei cartoni
  const LZ = [-8.6, -2.4], X0 = -13, X1 = 10.4, CAPS = [0xd94b3a, 0xf2c14e], BODY = [0x3a8fd9, 0x4caf6a];
  const belt = (x0: number, z0: number, x1: number, z1: number, w: number) => { const ax = x1 - x0 > z1 - z0, L = ax ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; I.box(cx, 0.78, cz, ax ? L : w, 0.1, ax ? w : L, 0x23262a, false); for (const s of [-1, 1]) I.box(cx + (ax ? 0 : (s * w) / 2), 0.74, cz + (ax ? (s * w) / 2 : 0), ax ? L : 0.05, 0.2, ax ? 0.05 : L, STEEL, false); for (let i = 0; i <= Math.round(L / 2); i++) { const t = i / Math.round(L / 2) - 0.5; for (const s of [-1, 1]) I.box(cx + (ax ? t * (L - 0.2) : s * w * 0.4), 0, cz + (ax ? s * w * 0.4 : t * (L - 0.2)), 0.07, 0.74, 0.07, GREY, false); } I.solid(cx - (ax ? L : w) / 2, cz - (ax ? w : L) / 2, cx + (ax ? L : w) / 2, cz + (ax ? w : L) / 2, 1); };
  const machine = (x: number, z: number, w: number, h: number, c: number, screen: number) => { I.box(x, 0, z - 1, w, h, 0.9, c); I.box(x, 1.85, z, w, h - 1.85, 1.2, c, false); for (const s of [-1, 1]) I.box(x + s * (w / 2 - 0.06), 0, z + 0.55, 0.12, 1.85, 0.12, 0x3a4248, false); I.glass(x, 1.05, z + 0.6, w - 0.2, 0.8, 0.02); I.box(x, h, z - 0.4, w * 0.5, 0.12, 0.5, 0x3a4248, false); I.box(x + w / 2 - 0.35, 1.95, z + 0.63, 0.5, 0.4, 0.06, 0x23262a, false); I.glow(x + w / 2 - 0.35, 1.99, z + 0.67, 0.42, 0.3, 0, screen); I.box(x - w / 2 + 0.2, h, z - 0.3, 0.1, 0.35, 0.1, 0x3a4248, false); for (let k = 0; k < 7; k++) I.box(x - w * 0.22, 1.5 + k * 0.1, z - 1.46, w * 0.4, 0.04, 0.02, 0x3a4248, false); I.box(x + w * 0.24, 0.3, z - 1.46, w * 0.4, 1.5, 0.03, STEEL, false); I.box(x + w * 0.1, 1, z - 1.49, 0.04, 0.2, 0.03, 0x23262a, false); I.box(x, 0.1, z - 1.46, w - 0.1, 0.12, 0.02, YEL, false); I.box(x - w * 0.22, 0.5, z - 1.5, 0.36, 0.5, 0.12, 0x5b6268, false); for (const q of [-0.08, 0.08]) I.post(x - w * 0.22 + q, 0, z - 1.5, 0.03, 0.5, 0x23262a, false); I.post(x - w / 2 + 0.2, h + 0.35, z - 0.3, 0.07, 0.16, 0x4ae06a, false); };
  LZ.forEach((z, i) => {
    belt(X0, z, X1, z, 0.5);
    machine(-10.6, z, 2.6, 2.9, [0xe6ebee, 0xe6ebee][i], 0x4fb0d8); machine(-5, z, 1.8, 2.5, BLUE, 0x7fd0a0); machine(0.4, z, 2, 2.6, 0xe6ebee, 0xf0b04a); machine(6.6, z, 2.4, 2.4, [0x3f9a5c, 0xd96a22][i], 0x4fb0d8);
    for (let k = 0; k < 6; k++) I.post(-11.6 + k * 0.4, 1.35, z, 0.03, 0.5, STEEL, false); I.tint(new THREE.CylinderGeometry(0.1, 0.1, Math.abs(z + 17) - 1, 8).rotateX(PI / 2).translate(-10.6, 5.6, (z - 17) / 2), BODY[i]); I.post(-10.6, 2.9, z - 0.5, 0.1, 2.75, BODY[i], false);
  });
  belt(11, -10, 11, 8.4, 0.8);
  // flaconi e cartoni in movimento
  const bottle = (() => { const p = [[0, 0], [0.085, 0], [0.09, 0.02], [0.09, 0.17], [0.04, 0.23], [0.04, 0.25]].map(([x, y]) => new THREE.Vector2(x, y)); return new THREE.LatheGeometry(p, 8); })(), cap = new THREE.CylinderGeometry(0.045, 0.045, 0.06, 7).translate(0, 0.275, 0), label = new THREE.CylinderGeometry(0.092, 0.092, 0.1, 8, 1, true).translate(0, 0.1, 0);
  const N = 62, GAP = (X1 - X0) / N, M = new THREE.Matrix4(), inst = (g: THREE.BufferGeometry, c: number, n: number) => { const m = I.own(new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 }), n)); m.frustumCulled = false; return m; };
  const body = inst(bottle, 0xffffff, N * 2), caps = inst(cap, 0xffffff, N * 2), labels = inst(label, 0xf6f4ea, N * 2), tint = new THREE.Color(); for (let i = 0; i < N * 2; i++) { body.setColorAt(i, tint.set(BODY[i < N ? 0 : 1])); caps.setColorAt(i, tint.set(CAPS[i < N ? 0 : 1])); }
  const NB = 9, boxes = inst(new THREE.BoxGeometry(0.55, 0.42, 0.6).translate(0, 0.21, 0), 0xb98a5a, NB), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
  // robot: base, spalla, braccio, pinza col cartone
  const iron = (g: THREE.BufferGeometry, c: number) => new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.2 })), robot = new THREE.Group(), arm = new THREE.Group(), fore = new THREE.Group(), held = iron(new THREE.BoxGeometry(0.55, 0.42, 0.6).translate(0, -0.42, 0), 0xb98a5a);
  robot.position.set(13.4, 0, 9.6); robot.add(iron(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 14).translate(0, 0.45, 0), 0xe06a1c), arm); arm.position.y = 0.95; arm.add(iron(new THREE.BoxGeometry(0.3, 1.5, 0.34).translate(0, 0.7, 0), 0xe06a1c), fore); fore.position.y = 1.4; fore.add(iron(new THREE.BoxGeometry(0.22, 0.24, 1.9).translate(0, 0, 0.9), 0xe06a1c), held); held.position.set(0, -0.2, 1.8); fore.add(iron(new THREE.BoxGeometry(0.5, 0.1, 0.5).translate(0, -0.25, 1.8), 0x23262a));
  I.own(robot); I.solid(12.9, 9.1, 13.9, 10.1, 3); I.box(13.4, 0, 9.6, 1.2, 0.05, 1.2, 0x3a4248, false);
  let t = 0; const place = (dt: number) => {
    t += Math.min(dt, 0.1);
    for (let l = 0; l < 2; l++) for (let i = 0; i < N; i++) { const u = (i * GAP + t * 0.55) % (X1 - X0), x = X0 + u, k = l * N + i; M.makeTranslation(x, 0.88, LZ[l]); body.setMatrixAt(k, M); caps.setMatrixAt(k, x > -5 ? M : NONE); labels.setMatrixAt(k, x > 0.4 ? M : NONE); }
    for (let i = 0; i < NB; i++) { const u = (i * 2 + t * 0.8) % 18; boxes.setMatrixAt(i, M.makeTranslation(11, 0.88, -9.6 + u)); }
    for (const m of [body, caps, labels, boxes]) m.instanceMatrix.needsUpdate = true;
    // il braccio prende un cartone dal nastro e lo posa sul bancale
    const p = ((t * 0.8) % 2) / 2, go = p < 0.5 ? p * 2 : 2 - p * 2, e = go * go * (3 - 2 * go); robot.rotation.y = -2.1 + e * 2.2; arm.rotation.x = 0.28 + Math.sin(p * PI * 2) ** 2 * -0.25; fore.rotation.x = 0.22 - arm.rotation.x * 0.6; held.visible = p < 0.5;
  }; place(0); I.ticks.push(place);
  // recinto del robot e bancali pieni
  for (const [a, b, c, d] of [[12, 12.6, 16.4, 12.6], [16.4, 8, 16.4, 12.6], [12, 8, 12.4, 8], [14.6, 8, 16.4, 8]]) I.rail(a, b, c, d, 0, { color: YEL, gap: 0.5 }); pallet(I, 14.3, 11.4); for (let i = 0; i < 8; i++) I.box(14.02 + (i % 2) * 0.57, 0.13 + Math.floor(i / 4) * 0.43, 11.1 + Math.floor((i % 4) / 2) * 0.62, 0.55, 0.42, 0.6, [0xb98a5a, 0xc49a6a][i % 2], false); I.solid(13.7, 10.7, 14.9, 12, 1);
  for (const [x, z] of [[4, 13.4], [5.6, 13.4], [7.2, 13.4], [4, 15.2], [5.6, 15.2], [7.2, 15.2], [12, 16], [13.6, 16]]) { pallet(I, x, z); cartons(I, x, z, 0.13, rnd, 1.1, 0.95, 1.1 + rnd() * 0.7); I.solid(x - 0.6, z - 0.5, x + 0.6, z + 0.5, 1.7); } forklift(I, 9.4, 17.6, -0.8);
  // portoni, bidoni, sacchi, estintori, corsie a terra
  for (const x of [11]) { for (let i = 0; i < 16; i++) I.box(x, i * 0.26, 21.9, 5, 0.235, 0.1, i % 2 ? 0xa3a9ad : 0x969da2, false); for (const s of [-1, 1]) I.box(x + s * 2.6, 0, 21.85, 0.25, 4.3, 0.25, YEL, false); I.box(x, 4.2, 21.8, 5.4, 0.5, 0.45, 0x5b6268, false); }
  for (let i = 0; i < 10; i++) { const x = 6.8 + (i % 5) * 0.85, z = -20.8 + Math.floor(i / 5) * 0.9; I.post(x, 0, z, 0.3, 0.92, [0x2d6aa8, 0xd94b3a, 0x3f9a5c][i % 3], true, 0.3, 14); I.post(x, 0.45, z, 0.315, 0.05, 0x23262a, false, 0.315, 14); }
  for (const [x, z] of [[12.4, -20.6], [13.4, -20.6], [12.9, -19.9], [14.6, -20.5]]) I.f('cement_bag', x, z, x); I.f('korean_fire_extinguisher_01', 1.8, 21.5, PI); I.f('korean_fire_extinguisher_01', -16.4, -5, EAST); I.f('power_box_01', 16.4, -12, WEST, { y: 1.2 }); I.f('portable_generator', 15.4, -15, 1); I.f('metal_tool_chest', 16, -3, WEST); I.f('metal_toolbox', 8.6, -0.2, 0.4);
  for (const z of [-5.5, 1.2]) for (const q of [-0.6, 0.6]) I.box(-2, 0.002, z + q, 22, 0.006, 0.09, YEL, false); for (const x of [-1.2, 1.2]) I.box(x, 0.002, 11.4, 0.09, 0.006, 20, YEL, false);

  // laboratorio a vetri e spogliatoio (a sinistra dell'ingresso)
  const O = { h: 2.9, color: '#eef2f2', low: '#b4c6cc', th: 0.1, frame: 0x9aa1a8 };
  I.wall(-8, 6, -8, 22, { ...O, doors: [[8, 1.15], [11.4, 3.6, 2.2], [18.6, 1.15]] }); I.box(-8, 0, 11.4, 0.1, 0.95, 3.6, 0xb4c6cc, false); I.glass(-8, 0.95, 11.4, 0.04, 1.2, 3.6); I.block(-8.1, 9.6, -7.9, 13.2, 0.95); I.wall(-17, 6, -8, 6, { ...O, doors: [[-12.5, 5, 2.2]] }); I.box(-12.5, 0, 6, 5, 0.95, 0.1, 0xb4c6cc, false); I.glass(-12.5, 0.95, 6, 5, 1.2, 0.04); I.block(-15, 5.9, -10, 6.1, 0.95); I.wall(-17, 14.4, -8, 14.4, O);
  I.box(-12.5, 2.9, 14, 9.2, 0.12, 16.1, 0xc4cacc, false); for (const z of [8.6, 11.8, 16.6, 19.6]) I.glow(-12.5, 2.88, z, 2.6, 0.35, 0, 0xfffcf2, true);
  I.box(-12.5, 0, 10.4, 5, 0.9, 1.2, 0xeef1f1); I.box(-12.5, 0.9, 10.4, 5.1, 0.04, 1.3, 0x39434d, false); for (let i = 0; i < 16; i++) { const x = -14.7 + i * 0.29, z = 10.1 + (i % 3) * 0.28, c = pickOf([0x3a8fd9, 0x4caf6a, 0xd94b3a, 0xf2c14e, 0x8e44ad], rnd); if (i % 4) { I.post(x, 0.94, z, 0.07, 0.12, c, false, 0.03, 8); I.post(x, 1.06, z, 0.025, 0.09, 0xdcebef, false, 0.025, 6); } else { I.box(x, 0.94, z, 0.22, 0.05, 0.1, 0x8a6a42, false); for (const q of [-1, 0, 1]) I.post(x + q * 0.07, 0.97, z, 0.015, 0.16, c, false, 0.015, 6); } }
  for (const x of [-13.8, -11.2]) I.f('metal_stool_03', x, 11.5); I.f('computerScreen', -10.6, 10.5, PI, { y: 0.94 }); I.unit(-16.9, 10, EAST, () => { I.box(0, 0, 0.3, 4, 0.9, 0.6, 0xeef1f1); I.box(0, 0.9, 0.3, 4.05, 0.04, 0.65, 0x39434d, false); I.shelves(0, 0.02, 3.8, 'bottle', rnd, 1.4, 2, 0xdfe5e8); }); desk(I, -9.6, 13.4, NORTH, 'metal_office_desk', ['clipboard', 'binder_notebook']); I.f('drawer_cabinet', -16, 14.05, PI); I.f('medical_box', -8.4, 14.2, 0, { y: 1.4 });
  for (let i = 0; i < 14; i++) { I.box(-16.6 + i * 0.5, 0, 21.7, 0.48, 1.9, 0.5, i % 3 ? 0x4f7a9c : 0x466e8e, false); for (let k = 0; k < 3; k++) I.box(-16.6 + i * 0.5, 1.6 + k * 0.06, 21.445, 0.26, 0.02, 0.01, 0x22405a, false); } I.solid(-16.9, 21.4, -9.8, 22, 1.9); for (const z of [19.6, 17.6]) bench(I, -13.4, z, PI, 3); table(I, -15.4, 15.4, 2, 0.8, 0xd9c7a4, GREY); I.f('kitchenCoffeeMachine', -15.8, 15.2, 0, { y: 0.75 }); I.f('kitchenMicrowave', -15, 15.2, 0, { y: 0.75 }); I.f('kitchenFridge', -12.8, 14.85, 0);
  // ufficio spedizioni all'ingresso
  desk(I, 3.4, 19.4, WEST, 'metal_office_desk', ['clipboard', 'binder_notebook']); I.f('drawer_cabinet', 4, 21.6, PI); I.f('hand_truck', 6.6, 21, 2.8);

  // fogli: marchio, cartelli, flaconi
  const { c, g } = sheet(2048, 1024), P: Print[] = [];
  const gr = g.createLinearGradient(0, 0, 0, 380); gr.addColorStop(0, '#1f4f9c'); gr.addColorStop(1, '#163a74'); g.fillStyle = gr; g.fillRect(0, 0, 1400, 380); g.fillStyle = '#e03c3c'; g.beginPath(); g.ellipse(700, 190, 560, 140, -0.05, 0, 7); g.fill(); write(g, name.toUpperCase(), 700, 180, 960, 190, '#ffffff'); write(g, 'PULITO DAL 1924', 700, 345, 600, 44, '#ffd65a');
  ['LINEA 1 · PIATTI', 'LINEA 2 · BUCATO', 'LABORATORIO', 'SPOGLIATOIO', 'MISCELAZIONE', 'SPEDIZIONI'].forEach((t, i) => { const x = (i % 3) * 466, y = 392 + Math.floor(i / 3) * 106; g.fillStyle = i < 2 ? '#2d6aa8' : '#e0b92a'; g.fillRect(x, y, 458, 98); write(g, t, x + 229, y + 51, 420, 50, i < 2 ? '#ffffff' : '#17181a'); });
  for (let i = 0; i < 4; i++) { const x = i * 350, y = 610; g.fillStyle = '#f4f4f0'; g.fillRect(x, y, 342, 400); g.fillStyle = i === 3 ? '#c8261f' : '#1f5fa8'; g.beginPath(); g.arc(x + 171, y + 150, 112, 0, 7); g.fill(); g.fillStyle = '#ffffff'; if (i === 0) { g.beginPath(); g.arc(x + 171, y + 160, 62, PI, 0); g.fill(); g.fillRect(x + 92, y + 160, 158, 18); } else if (i === 1) for (const q of [-1, 1]) { g.beginPath(); g.arc(x + 171 + q * 42, y + 150, 32, 0, 7); g.fill(); } else if (i === 2) { for (let k = 0; k < 4; k++) g.fillRect(x + 125 + k * 24, y + 90 + (k % 3) * 6, 18, 70); g.fillRect(x + 125, y + 140, 92, 70); } else { g.fillRect(x + 110, y + 138, 122, 24); g.strokeStyle = '#ffffff'; g.lineWidth = 18; g.beginPath(); g.moveTo(x + 100, y + 80); g.lineTo(x + 242, y + 222); g.stroke(); } write(g, ['CASCO', 'OCCHIALI', 'GUANTI', 'VIETATO FUMARE'][i], x + 171, y + 335, 310, 52, '#17181a'); }
  // manifesto col flacone
  const mg = g.createLinearGradient(1420, 0, 1420, 1024); mg.addColorStop(0, '#bfe4f7'); mg.addColorStop(1, '#4f9fd6'); g.fillStyle = mg; g.fillRect(1420, 0, 628, 1024); for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.beginPath(); g.arc(1440 + rnd() * 590, 60 + rnd() * 900, 8 + rnd() * 42, 0, 7); g.stroke(); } g.fillStyle = '#e03c3c'; g.fillRect(1690, 220, 90, 90); g.fillStyle = '#2d6aa8'; g.beginPath(); g.moveTo(1690, 310); g.lineTo(1780, 310); g.quadraticCurveTo(1890, 380, 1890, 470); g.lineTo(1890, 800); g.quadraticCurveTo(1890, 830, 1860, 830); g.lineTo(1610, 830); g.quadraticCurveTo(1580, 830, 1580, 800); g.lineTo(1580, 470); g.quadraticCurveTo(1580, 380, 1690, 310); g.fill(); g.fillStyle = '#ffffff'; g.fillRect(1600, 500, 270, 200); write(g, 'BRENTOL', 1735, 570, 240, 60, '#e03c3c'); write(g, 'PIATTI', 1735, 645, 240, 44, '#1f4f9c'); write(g, 'Splende tutto!', 1734, 110, 560, 80, '#163a74', 'serif'); write(g, 'fatto a Mira', 1734, 940, 480, 52, '#ffffff', 'serif');
  const sg = (i: number, x: number, y: number, z: number, r: number, w = 2) => P.push({ px: [(i % 3) * 466, 392 + Math.floor(i / 3) * 106, 458, 98], x, y, z, w, h: w * 0.214, r }), warn = (i: number, x: number, y: number, z: number, r: number) => P.push({ px: [i * 350, 610, 342, 400], x, y, z, w: 0.75, h: 0.88, r });
  P.push({ px: [0, 0, 1400, 380], x: -4, y: 5.9, z: -21.96, w: 9, h: 2.2 }, { px: [0, 0, 1400, 380], x: 0, y: 4.2, z: 21.96, w: 6.6, h: 1.8, r: NORTH }, { px: [1420, 0, 628, 1024], x: 16.95, y: 2, z: 3, w: 2.7, h: 4.4, r: WEST }, { px: [1420, 0, 628, 1024], x: -16.95, y: 2, z: -2, w: 2.7, h: 4.4, r: EAST });
  sg(0, -10.6, 2.2, LZ[0] + 0.62, 0, 1.4); sg(1, -10.6, 2.2, LZ[1] + 0.62, 0, 1.4); sg(2, -7.93, 2.3, 8, EAST, 1.4); sg(3, -7.93, 2.3, 18.6, EAST, 1.4); sg(4, -6.1, Y2 + 0.35, -14.34, 0, 2.2); sg(5, 11, 4.8, 21.95, NORTH, 3); [0, 1, 2].forEach((i) => warn(i, 2 + i * 0.85, 1.5, 21.96, NORTH)); warn(3, 16.95, 1.6, -19, WEST); warn(0, 4.6, 1.6, -21.96, 0);
  I.prints(c, P);

  I.staff = [{ x: -9.6, z: -6.6, heading: NORTH, look: 'operaio' }, { x: 1.2, z: -0.6, heading: NORTH, look: 'operaio' }, { x: 5.4, z: -5.4, heading: 1.2, look: 'operaio', pose: 'Idle_Talking_Loop' }, { x: 6.5, z: -5, heading: -1.9, look: 'operaio' }, { x: 3.4, z: 19.4, heading: WEST, look: 'operaio', pose: 'Sitting_Idle_Loop' },
    { x: -6, z: -15.3, y: Y2, heading: NORTH, look: 'operaio' }, { x: -12.4, z: 9.2, heading: SOUTH, look: 'medico' }, { x: -13.8, z: 19.6, heading: NORTH, look: 'operaio', pose: 'Sitting_Idle_Loop' }];
  I.crowd = 0;
}
