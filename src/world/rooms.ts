// Interni grandi, uno per uno: caserma, supermercato, Villa Widmann, capannone di Marghera, Galleria Serenissima.
// Usano i pezzi di interior.ts (wall, deck, stairs, rail, glow, prints...). Porta a sud (z = +d/2), si entra guardando a nord.
// Non si specchiano mai. Chi ci lavora è in `staff`; i clienti sono `crowd`. Le strade interne le trova roomnav.ts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pickOf, type Interior, type Rnd, type Theme } from './interior';
import type { ShopDoor } from './chunks';
import { shopDoors } from './buildings';
import { TILE, tileUV } from './facade';
import { BOXES } from './servicesdata';
import { MALL } from './places';
import { municipio, chiesa, salute, fabbrica } from './rooms2';
import { WEAPONS, gunGeometry } from '../player/weapons';

const PI = Math.PI, SOUTH = 0, EAST = PI / 2, NORTH = PI, WEST = -PI / 2;
type Px = [number, number, number, number];
export interface Print { px: Px; x: number; y: number; z: number; w: number; h: number; r?: number; down?: boolean }

export function sheet(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d')! }; }
export function open(I: Interior, shop: ShopDoor, w: number, d: number, h: number, th: Partial<Theme>, light: { hemi: number; sun: number; lamp: number; reach: number }) {
  I.reset(w, d, h, h - 0.45);
  I.shell(shop, { wall: '#e9e4d8', low: null, floor: 'gres', tint: '#ffffff', accent: '#ff3d81', light: 0xfff0dc, ...th }, true);
  I.hemi.intensity = light.hemi; I.hemi.groundColor.set(0xcdc5b6); I.recolor(null, '#7a5436', '#34456b'); I.sun.intensity = light.sun;
  I.lights.forEach((l, i) => { l.intensity = light.lamp; l.distance = light.reach; l.position.set(0, Math.min(h - 1, 4.5), (i ? 1 : -1) * d * 0.27); });
  I.keepClear(-1.4, d / 2 - 3, 1.4, d / 2);
}
/** scritta centrata che si stringe finché ci sta */
export function write(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, px: number, color: string, font = 'system-ui, sans-serif', weight = 800) {
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  do { g.font = `${weight} ${px}px ${font}`; px -= 2; } while (g.measureText(text).width > w && px > 10);
  g.fillText(text, x, y);
}
/** file di neon sul soffitto */
export function neon(I: Interior, xs: number[], zs: number[], w: number, l: number, color = 0xfffaf0, y = I.h - 0.06) {
  for (const x of xs) for (const z of zs) { I.box(x, y - 0.02, z, w + 0.08, 0.07, l + 0.08, 0xc9ccce, false); I.glow(x, y - 0.03, z, w, l, 0, color, true); }
}
/** finestra: cornice, vetro acceso dal giorno, eventuali sbarre o tende */
export function windowAt(I: Interior, x: number, y: number, z: number, r: number, w: number, h: number, o: { bars?: boolean; curtain?: number; frame?: number } = {}) {
  const f = o.frame ?? 0xe8e4da;
  I.unit(x, z, r, () => {
    I.box(0, y - 0.07, 0.02, w + 0.16, 0.07, 0.12, f, false); I.box(0, y + h, 0.02, w + 0.16, 0.08, 0.1, f, false);
    for (const s of [-1, 1]) I.box((s * (w + 0.07)) / 2, y, 0.02, 0.07, h, 0.1, f, false);
    I.box(0, y, 0.03, 0.04, h, 0.05, f, false); I.box(0, y + h * 0.62, 0.03, w, 0.04, 0.05, f, false);
    I.glow(0, y, 0.015, w, h, 0, I.daylight);
    if (o.bars) for (let i = 1; i < 8; i++) I.box((i / 8 - 0.5) * w, y, 0.07, 0.025, h, 0.025, 0x3c4146, false);
    if (o.curtain !== undefined) {
      I.box(0, y + h + 0.12, 0.1, w + 1, 0.1, 0.14, 0xb8893f, false);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) I.box(s * (w / 2 + 0.08 + i * 0.1), Math.max(y - 1.2, 0.04 + Math.floor(y / 3.9) * 3.9), 0.09 + (i % 2) * 0.05, 0.1, y + h + 0.14 - Math.max(y - 1.2, 0.04 + Math.floor(y / 3.9) * 3.9), 0.08, o.curtain, false);
    }
  });
}
/** scrivania con schermo, sedia e sopra qualche oggetto; chi lavora siede nell'origine e guarda +z */
export function desk(I: Interior, x: number, z: number, r: number, model: string, on: string[], chair = 'chairDesk') {
  I.unit(x, z, r, () => {
    const s = I.size(model), wide = s.x >= s.z, b = I.f(model, 0, 0.55 + (wide ? s.z : s.x) / 2, wide ? PI : PI / 2), y = b.max.y;
    I.f('computerScreen', 0, 0.75 + s.z * 0.35, PI, { y });
    on.forEach((n, i) => I.f(n, (i % 2 ? 1 : -1) * (0.42 + Math.floor(i / 2) * 0.22), 0.7 + (i % 2) * 0.15, i, { y }));
    I.f(chair, 0, 0, 0, { solid: false });
  });
}
/** armi lunghe appese in griglia a un pannello */
function gunWall(I: Interior, x: number, z: number, r: number, cols: number, rows: number, from: number, y = 1.05) {
  const list = WEAPONS.filter((w) => w.cat !== 'mani' && w.cat !== 'pistole'), parts: THREE.BufferGeometry[] = [];
  I.unit(x, z, r, () => {
    I.box(0, y - 0.15, 0.04, cols * 1.45, rows * 0.32 + 0.2, 0.06, 0x2b3440, false);
    for (let i = 0; i < cols * rows; i++) {
      const [wx, wz] = I.P((i % cols) * 1.45 - (cols - 1) * 0.725 - 0.2, 0.12), g = gunGeometry(list[(i + from) % list.length].id);
      parts.push(g.applyMatrix4(new THREE.Matrix4().makeRotationY(PI / 2 + r).setPosition(wx, y + 0.05 + Math.floor(i / cols) * 0.32, wz)));
    }
  });
  const m = I.own(new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.45 })));
  parts.forEach((g) => g.dispose());
  return m;
}
/** cartone (o pila) */
const CARTON = [0xb98a5a, 0xa97c4e, 0xc49a6a, 0x9c7145];
export function cartons(I: Interior, x: number, z: number, y: number, rnd: Rnd, w = 1, d = 1, h = 1) {
  const kind = rnd(), nx = kind < 0.3 ? 1 : 2, nz = kind < 0.3 ? 1 : 2, ny = kind < 0.3 ? 1 : 1 + Math.floor(rnd() * 3), c = kind < 0.2 ? 0xdfe3e6 : kind < 0.3 ? pickOf([0x2f5f9c, 0x8a2f3c, 0x3d6b57], rnd) : pickOf(CARTON, rnd);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (let k = 0; k < ny; k++) {
    if (k === ny - 1 && k && rnd() < 0.3) continue;
    const bw = w / nx - 0.03, bd = d / nz - 0.03, bh = h / ny - 0.02, px = x + ((i + 0.5) / nx - 0.5) * w, pz = z + ((j + 0.5) / nz - 0.5) * d;
    I.box(px, y + k * (h / ny), pz, bw, bh, bd, c, false);
    if (kind >= 0.3) I.box(px, y + k * (h / ny) + bh * 0.4, pz, bw + 0.01, 0.05, bd + 0.01, 0xd9c08f, false); // nastro
  }
}
export function pallet(I: Interior, x: number, z: number, y = 0) { for (const s of [-1, 0, 1]) I.box(x, y, z + s * 0.4, 1.1, 0.1, 0.12, 0x8a6a42, false); I.box(x, y + 0.1, z, 1.15, 0.03, 0.95, 0xa8834f, false); }

/** panchina di legno e ferro, lunga len, che guarda verso r */
export function bench(I: Interior, x: number, z: number, r: number, len: number) {
  I.unit(x, z, r, () => {
    for (const q of [-0.16, 0, 0.16]) I.box(0, 0.42, q, len, 0.04, 0.13, 0x9a6b42, false);
    for (const s of [-1, 1]) { I.box(s * (len / 2 - 0.15), 0, 0, 0.05, 0.42, 0.44, 0x2c3035, false); I.box(s * (len / 2 - 0.15), 0.42, -0.23, 0.05, 0.42, 0.05, 0x2c3035, false); }
    for (const y of [0.58, 0.74]) I.box(0, y, -0.2, len, 0.11, 0.03, 0x9a6b42, false);
    I.solid(-len / 2, -0.26, len / 2, 0.24, 0.5);
  });
}
/** scaffale basso da magazzino contro un muro a nord, coi cartoni */
export function rack(I: Interior, x: number, z: number, len: number, rnd: Rnd) {
  for (const s of [-1, 1]) for (const q of [-0.4, 0.4]) I.box(x + (s * len) / 2, 0, z + q, 0.07, 2.6, 0.07, 0x2d5f9c, false);
  for (const y of [0.15, 1, 1.85]) {
    I.box(x, y - 0.06, z, len, 0.06, 0.9, 0xb9bec4, false); for (const q of [-0.44, 0.44]) I.box(x, y - 0.1, z + q, len, 0.1, 0.04, 0xd96a22, false);
    for (let i = 0; i < Math.floor(len / 0.85); i++) if (rnd() > 0.15) cartons(I, x - len / 2 + 0.5 + i * 0.85, z, y, rnd, 0.78, 0.8, 0.35 + rnd() * 0.35);
  }
  I.solid(x - len / 2 - 0.05, z - 0.45, x + len / 2 + 0.05, z + 0.45, 2.6);
}

// ---------- caserma: ingresso, uffici, celle, armeria ----------
/** celle: da x = -12, larghe 3,6; quella di Santiago è la terza */
const CW = 3.6, FRONT = -6.2;
function caserma(I: Interior, shop: ShopDoor, _n: string, rnd: Rnd) {
  const W = { color: '#e3e4de', low: '#48627c' };
  open(I, shop, 24, 18, 3.3, { wall: W.color, low: W.low, floor: 'gres', tint: '#cfd6d8', light: 0xfff2dc }, { hemi: 1.15, sun: 0.75, lamp: 20, reach: 22 });
  I.wall(-12, 2.2, 12, 2.2, { ...W, doors: [[1.2, 1.5]] });
  I.wall(4, 2.2, 4, 9, { ...W, doors: [[4.3, 1.2]] });
  I.wall(2.4, -9, 2.4, 2.2, { ...W, doors: [[-5.2, 1.2], [-0.8, 1.3]] });
  I.wall(0, -4.2, 0, 2.2, { ...W, doors: [[-0.8, 1.2]] });
  I.wall(-12, -4.2, 0, -4.2, { ...W, doors: [[-9, 1.2]] });
  I.wall(2.4, -4.2, 12, -4.2, W);
  I.wall(-6, -4.2, -6, 2.2, W);
  neon(I, [-9.5, -5.5, -1.5, 2.2], [4.4, 7.4], 0.3, 1.4); neon(I, [6.5, 9.6], [4, 7.2], 0.3, 1.4); neon(I, [5, 9.4], [-2.6, 0.8], 0.3, 1.4); neon(I, [1.2], [-2.6, 0.4], 0.25, 1.2);
  neon(I, [-9, -3], [-2.6, 0.6], 0.3, 1.2); neon(I, [-10, -6, -2, 1.2], [-5.2], 1.2, 0.25); neon(I, [5, 9.4], [-6.6], 0.3, 1.4);

  // ingresso: bancone col vetro, sala d'attesa
  I.box(-6.5, 0, 4.4, 6.2, 1.02, 0.7, 0x2f4a66); I.box(-6.5, 1.02, 4.4, 6.35, 0.05, 0.85, 0xe4e2da, false); I.box(-6.5, 0.1, 4.77, 6, 0.06, 0.02, 0xd9b23a, false);
  I.glass(-6.5, 1.07, 4.55, 6.2, 0.85, 0.03); for (let i = 0; i <= 4; i++) I.box(-9.6 + i * 1.55, 1.07, 4.55, 0.05, 0.87, 0.06, 0x9aa1a8, false);
  I.f('computerScreen', -5.6, 4.35, PI, { y: 1.07 }); I.f('binder_notebook', -7.4, 4.3, 0.3, { y: 1.07 }); I.f('clipboard', -6.6, 4.2, 0.2, { y: 1.07 }); I.f('desk_lamp_arm_01', -8.6, 4.3, PI, { y: 1.07 });
  I.box(-11.1, 0, 4.4, 1.7, 1.02, 0.12, 0x2f4a66);
  I.f('chairDesk', -7.6, 3.1, 0, { solid: false });
  for (const z of [5.6, 7.4]) bench(I, -11.6, z, EAST, 1.6);
  I.f('pottedPlant', -11.5, 8.5); I.f('pottedPlant', 3.5, 8.5); I.f('metal_trash_can', -10.4, 8.6); I.f('standing_chalkboard_01', 2.9, 6.9, WEST);
  I.f('korean_fire_extinguisher_01', 3.7, 2.6); I.f('security_camera_01', 3.6, 8.7, -2.3, { y: 2.7 }); I.f('wall_clock', -2.4, 2.32, 0, { y: 2 });

  // ufficio del commissario
  desk(I, 10.1, 5.8, WEST, 'metal_office_desk', ['desk_lamp_arm_01', 'binder_notebook', 'clipboard']);
  for (const z of [5, 6.7]) I.f('chairCushion', 7.4, z, EAST);
  I.f('rugRectangle', 8.4, 5.8, EAST, { solid: false }); I.f('bookcaseClosedWide', 9.2, 2.55, 0); I.f('wooden_bookshelf_worn', 6.4, 2.6, 0); I.f('pottedPlant', 11.4, 8.4); I.f('drawer_cabinet', 11.6, 3.4, WEST); I.f('ArmChair_01', 5.2, 8.1, 2.6);
  windowAt(I, 11.98, 1, 5.8, WEST, 1.6, 1.4); windowAt(I, 8, 1, 8.98, PI, 1.8, 1.4);
  // sala operativa: quattro scrivanie, lavagna delle indagini
  for (const [x, z, r] of [[5.2, -2.9, 0], [8.9, -2.9, 0], [5.2, 1.3, NORTH], [8.9, 1.3, NORTH]] as const) desk(I, x, z, r, 'metal_office_desk', pickOf([['binder_notebook', 'clipboard'], ['clipboard', 'desk_lamp_arm_01'], ['binder_notebook', 'potted_plant_04']], rnd));
  for (const z of [-2.6, -1.5, -0.4]) I.f('drawer_cabinet', 11.6, z, WEST);
  windowAt(I, 11.98, 1.3, 1.1, WEST, 1.3, 1.1); I.f('metal_trash_can', 7, 1.7);
  // interrogatori: tavolo, due sedie, lampada bassa, finto specchio
  I.box(-9, 0.72, -0.9, 1.5, 0.05, 0.85, 0x8f979e, false); for (const sx of [-1, 1]) for (const sz of [-1, 1]) I.box(-9 + sx * 0.68, 0, -0.9 + sz * 0.36, 0.05, 0.72, 0.05, 0x6c747b, false);
  I.solid(-9.75, -1.33, -8.25, -0.47, 0.77); I.f('chair', -9, -1.75, 0); I.f('chair', -9, -0.05, PI); I.f('binder_notebook', -9.3, -0.9, 0.5, { y: 0.77 });
  I.box(-9, 2.4, -0.9, 0.02, 0.9, 0.02, 0x222222, false); I.post(-9, 2.15, -0.9, 0.22, 0.25, 0x2f6b4a, false, 0.06); I.glow(-9, 2.14, -0.9, 0.3, 0.3, 0, 0xffe9b0, true);
  I.box(-6.1, 1.05, -0.9, 0.06, 1.1, 2.4, 0x2a2f34, false); I.glow(-6.14, 1.12, -0.9, 2.26, 0.96, WEST, 0x1d2a33);
  // spogliatoio: armadietti, panca, caffè
  for (let i = 0; i < 9; i++) { I.box(-5.6 + i * 0.5, 0, 1.85, 0.48, 1.9, 0.5, i % 3 ? 0x5f7890 : 0x56708a, false); I.box(-5.6 + i * 0.5 + 0.15, 1, 1.58, 0.03, 0.12, 0.03, 0xd0d4d8, false); for (let k = 0; k < 3; k++) I.box(-5.6 + i * 0.5, 1.6 + k * 0.06, 1.595, 0.26, 0.02, 0.01, 0x33475a, false); }
  I.solid(-5.85, 1.6, -1.35, 2.1, 1.9); bench(I, -3.4, 0.5, 0, 2);
  const kt = I.run(['kitchenCabinet', 'kitchenSink', 'kitchenCabinetDrawer'], -5.4, -3.85, 0)[0].max.y; I.f('kitchenCoffeeMachine', -5, -3.85, 0, { y: kt }); I.f('toaster', -3.5, -3.85, 0, { y: kt }); I.f('kitchenFridge', -2.3, -3.8, 0);

  // celle
  const bars = (x0: number, x1: number, add: (g: THREE.BufferGeometry) => void, z = FRONT) => {
    const n = Math.round((x1 - x0) / 0.13);
    for (let i = 0; i <= n; i++) add(new THREE.CylinderGeometry(0.017, 0.017, 2.5, 6).translate(x0 + ((x1 - x0) * i) / n, 1.25, z));
    for (const y of [0.04, 1.15, 2.48]) add(new THREE.BoxGeometry(x1 - x0 + 0.05, 0.07, 0.06).translate((x0 + x1) / 2, y, z));
  };
  const IRON = 0x4a525a, fixed = (g: THREE.BufferGeometry) => I.tint(g, IRON);
  for (let i = 0; i < 4; i++) {
    const x0 = -12 + i * CW, x1 = x0 + CW, dx = x0 + 2.3, mine = i === 2;
    if (i) I.wall(x0, -9, x0, FRONT, { color: '#c9ccc4', low: '#7c8a84' });
    bars(x0 + 0.08, dx - 0.6, fixed); bars(dx + 0.6, x1 - 0.08, fixed);
    I.box(x0 + CW / 2, 2.5, FRONT, CW, 0.8, 0.14, 0xc9ccc4, false);
    I.block(x0, FRONT - 0.06, dx - 0.55, FRONT + 0.06, 3, { see: true }); I.block(dx + 0.55, FRONT - 0.06, x1, FRONT + 0.06, 3, { see: true });
    // branda a muro, coperta, cuscino; lavabo e water d'acciaio; finestrella
    const bx = x0 + 0.55;
    I.box(bx, 0.34, -7.95, 0.88, 0.08, 1.95, 0x59626a, false); for (const z of [-8.8, -7.1]) I.box(bx + 0.38, 0, z, 0.06, 0.34, 0.06, 0x59626a, false);
    I.box(bx, 0.42, -7.95, 0.82, 0.13, 1.88, 0xd8d6cb, false); I.box(bx, 0.5, -7.5, 0.85, 0.07, 1.0, 0x56705e, false); I.box(bx, 0.55, -8.65, 0.6, 0.09, 0.36, 0xf0eee6, false);
    I.solid(x0 + 0.1, -8.95, x0 + 1, -6.97, 0.56);
    I.box(x1 - 0.5, 0.75, -8.75, 0.46, 0.16, 0.36, 0xaeb5bb, false); I.box(x1 - 0.5, 0.95, -8.92, 0.06, 0.16, 0.06, 0xd0d4d8, false);
    I.post(x1 - 1.35, 0, -8.6, 0.17, 0.4, 0xb9bfc4, true, 0.21); I.box(x1 - 1.35, 0.4, -8.82, 0.4, 0.4, 0.16, 0xb9bfc4, false);
    I.solid(x1 - 0.75, -9, x1 - 0.25, -8.55, 0.95);
    windowAt(I, x0 + CW / 2 + 0.1, 2.15, -8.985, 0, 0.9, 0.5, { bars: true, frame: 0x9aa19c });
    if (!mine) { bars(dx - 0.6, dx + 0.6, fixed); I.block(dx - 0.55, FRONT - 0.05, dx + 0.55, FRONT + 0.05, 3, { see: true }); }
    else {
      // porta scorrevole: passa davanti alle sbarre fisse
      const parts: THREE.BufferGeometry[] = [], leaf = (g: THREE.BufferGeometry) => { parts.push(g.index ? g.toNonIndexed() : g); };
      bars(-0.6, 0.6, leaf, 0); leaf(new THREE.BoxGeometry(0.14, 0.24, 0.09).translate(-0.52, 1.2, 0));
      const door = I.own(new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ color: 0x5d666e, roughness: 0.4, metalness: 0.6 })));
      door.position.set(dx, 0, FRONT + 0.09);
      const solid = I.block(dx - 0.55, FRONT - 0.05, dx + 0.55, FRONT + 0.05, 3, { see: true });
      I.unblock(solid); door.position.x = dx + 1.1;
      I.cell = { open: true, solid, bed: new THREE.Vector3(bx, 0.55, -7.05), front: { x: dx, z: FRONT } };
      I.ticks.push((dt) => { const to = dx + (I.cell!.open ? 1.1 : 0), k = to - door.position.x; door.position.x += Math.sign(k) * Math.min(Math.abs(k), dt * 1.1); });
    }
  }
  // armeria: rastrelliere, scaffali, casse
  gunWall(I, 7.4, -8.98, 0, 5, 5, 0); gunWall(I, 11.98, -6.6, WEST, 2, 5, 7);
  I.box(6.4, 0, -6.4, 3.4, 0.95, 0.9, 0x39434d); for (const [n, x] of [['ammo_box', 5.2], ['ammo_box', 5.9], ['medical_box', 6.8], ['binoculars', 7.5]] as const) I.f(n, x, -6.4, 0.2, { y: 0.95 });
  I.f('steel_frame_shelves_03', 4.6, -4.7, PI); I.f('wooden_military_crate', 2.9, -8, EAST); I.f('old_military_crate', 9.9, -4.75, 0); I.f('worn_metal_rack', 11.2, -4.8, PI);
  I.box(2.5, 2.25, -5.2, 0.02, 0.3, 1, 0x8a2f2c, false);

  // fogli: stemma, carta della zona, ricercati, indagini, scritte
  const { c, g } = sheet(1024, 1024);
  g.fillStyle = '#12305a'; g.fillRect(0, 0, 1024, 150); write(g, 'POLIZIA · COMMISSARIATO DI MIRA', 512, 78, 960, 60, '#f2f4f7');
  for (const [i, w] of ['UFFICIO DEL COMMISSARIO', 'SALA OPERATIVA', 'ARMERIA', 'CELLE', 'INTERROGATORI', 'SPOGLIATOIO'].entries()) { g.fillStyle = i === 2 || i === 3 ? '#8a2f2c' : '#2f4a66'; g.fillRect((i % 3) * 341, 160 + Math.floor(i / 3) * 70, 335, 60); write(g, w, (i % 3) * 341 + 167, 191 + Math.floor(i / 3) * 70, 310, 34, '#ffffff'); }
  // carta: il Naviglio, le strade
  g.save(); g.translate(0, 310); g.beginPath(); g.rect(0, 0, 500, 340); g.clip(); g.fillStyle = '#e9e4cf'; g.fillRect(0, 0, 500, 340);
  for (let i = 0; i < 26; i++) { g.strokeStyle = i % 4 ? '#c9b98e' : '#d98d4a'; g.lineWidth = i % 4 ? 2 : 5; g.beginPath(); g.moveTo(rnd() * 500, rnd() * 340); g.lineTo(rnd() * 500, rnd() * 340); g.stroke(); }
  g.strokeStyle = '#5a93c4'; g.lineWidth = 13; g.beginPath(); g.moveTo(0, 70); g.bezierCurveTo(140, 190, 240, 60, 340, 190); g.bezierCurveTo(400, 260, 450, 230, 500, 290); g.stroke();
  for (const [x, y] of [[90, 120], [250, 130], [380, 220], [300, 280]]) { g.fillStyle = '#d4312c'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
  g.restore();
  // indagini: foto, foglietti e fili rossi
  g.save(); g.translate(510, 310); g.fillStyle = '#b58a58'; g.fillRect(0, 0, 514, 340); const pins: number[][] = [];
  for (let i = 0; i < 11; i++) { const x = 25 + (i % 4) * 122 + rnd() * 20, y = 20 + Math.floor(i / 4) * 106 + rnd() * 14; pins.push([x + 40, y + 8]); g.fillStyle = i % 3 ? '#f4f1e6' : '#f2d95c'; g.fillRect(x, y, 80, i % 3 ? 88 : 60); if (i % 3) { g.fillStyle = '#4c5560'; g.fillRect(x + 8, y + 10, 64, 56); g.fillStyle = '#c69c7c'; g.beginPath(); g.ellipse(x + 40, y + 34, 13, 17, 0, 0, 7); g.fill(); g.fillStyle = '#232a33'; g.fillRect(x + 20, y + 52, 40, 14); } else { g.fillStyle = '#5a5238'; for (let k = 0; k < 4; k++) g.fillRect(x + 8, y + 16 + k * 10, 40 + rnd() * 22, 3); } }
  g.strokeStyle = '#c4262e'; g.lineWidth = 3; for (let i = 1; i < pins.length; i++) { const q = pins[Math.floor(rnd() * i)]; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(pins[i][0], pins[i][1]); g.stroke(); }
  for (const [x, y] of pins) { g.fillStyle = '#e0343c'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); } g.restore();
  // ricercati e bandiere
  for (let i = 0; i < 3; i++) { const x = i * 210; g.fillStyle = '#efe2bf'; g.fillRect(x, 664, 200, 280); write(g, 'RICERCATO', x + 100, 692, 180, 34, '#7a1f1a'); g.fillStyle = '#b9a97e'; g.fillRect(x + 25, 716, 150, 150); g.fillStyle = ['#8c6a50', '#c79b7c', '#a97f62'][i]; g.beginPath(); g.ellipse(x + 100, 782, 34, 44, 0, 0, 7); g.fill(); g.fillStyle = ['#1c1512', '#59402a', '#d0c8bd'][i]; g.beginPath(); g.ellipse(x + 100, 752, 38, 26, 0, PI, 0); g.fill(); g.fillStyle = '#26303c'; g.fillRect(x + 50, 830, 100, 36); write(g, ['€ 5.000', '€ 12.000', '€ 2.500'][i], x + 100, 905, 180, 36, '#2a2118'); }
  for (const [i, k] of ['#1f8a4c', '#f4f4f0', '#c8313a'].entries()) { g.fillStyle = k; g.fillRect(640 + i * 60, 664, 60, 120); }
  g.fillStyle = '#1b3f9c'; g.fillRect(830, 664, 180, 120); g.fillStyle = '#ffd53d'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(920 + Math.cos(i * 0.5236) * 38, 724 + Math.sin(i * 0.5236) * 38, 6, 0, 7); g.fill(); }
  const P: Print[] = [{ px: [0, 0, 1024, 150], x: -6.5, y: 2.35, z: 2.3, w: 5.4, h: 0.79 }, { px: [0, 310, 500, 340], x: 8, y: 1.3, z: -4.1, w: 2.4, h: 1.6 }, { px: [510, 310, 514, 340], x: 4.7, y: 1.25, z: -4.1, w: 2.5, h: 1.65 },
    { px: [640, 664, 180, 120], x: -10.6, y: 1.5, z: 2.3, w: 0.95, h: 0.63 }, { px: [830, 664, 180, 120], x: -2.8, y: 1.3, z: 2.3, w: 0.95, h: 0.63 }, { px: [0, 310, 500, 340], x: 11.96, y: 1.3, z: 8, w: 1.6, h: 1.1, r: WEST }];
  for (let i = 0; i < 3; i++) P.push({ px: [i * 210, 664, 200, 280], x: -11.97, y: 1.35, z: 3.1 + i * 0.75, w: 0.6, h: 0.84, r: EAST });
  ([[0, 4.1, 2.4, 4.3, WEST], [1, 2.3, 2.4, -0.8, WEST], [2, 2.3, 2.4, -5.2, WEST], [3, 1.2, 2.45, -8.98, 0], [4, -9, 2.4, -4.3, NORTH], [5, 0.1, 2.4, -0.8, EAST]] as const).forEach(([i, x, y, z, r]) => P.push({ px: [(i % 3) * 341, 160 + Math.floor(i / 3) * 70, 335, 60], x: i === 0 ? 3.9 : x, y, z, w: 1.35, h: 0.24, r }));
  P.push({ px: [0, 230, 335, 60], x: 1.2, y: 2.45, z: 2.1, w: 1.35, h: 0.24, r: NORTH });
  I.prints(c, P);

  I.staff = [{ x: -6.5, z: 3.2, heading: SOUTH, look: 'agente' }, { x: 10.1, z: 5.8, heading: WEST, look: 'ispettore', pose: 'Sitting_Idle_Loop' }, { x: 5.2, z: -2.9, heading: SOUTH, look: 'agente', pose: 'Sitting_Idle_Loop' }, { x: 8.9, z: 1.3, heading: NORTH, look: 'agente', pose: 'Sitting_Idle_Loop' },
    { x: -11.2, z: -5.2, heading: EAST, look: 'agente' }, { x: -2.6, z: -1.4, heading: -0.6, look: 'agente', pose: 'Idle_Talking_Loop' }, { x: -11.5, z: 7.4, heading: EAST, pose: 'Sitting_Idle_Loop' }, { x: -11.1, z: -7.8, heading: EAST, pose: 'Sitting_Idle_Loop' }];
  I.crowd = 1; I.keepClear(-12, -9, 12, 2.2); I.keepClear(4, 2.2, 12, 9); // il pubblico resta nell'atrio
}

// ---------- supermercato: casse, corsie, banco frigo, ortofrutta, magazzino ----------
const FRUIT = [0xc9302c, 0x7fb23a, 0xf0a020, 0xf2d23a, 0x6b8f3a, 0xd96a2a, 0x7a2f5a, 0xe8c9a0];
function supermercato(I: Interior, shop: ShopDoor, name: string, rnd: Rnd) {
  const q = BOXES[shop.big - 1], band = q.c[1], css = '#' + band.toString(16).padStart(6, '0'), hw = 15, hd = 16;
  open(I, shop, 30, 32, 4.8, { wall: '#eeece6', floor: 'gres', tint: pickOf(['#ffffff', '#efe9dc', '#e4ebee'], rnd), light: 0xfffaf2 }, { hemi: 1.5, sun: 0.8, lamp: 30, reach: 26 });
  I.density = 0.8;
  I.box(0, 3.3, -9.9, 30, 0.6, 0.06, band, false); for (const s of [-1, 1]) I.box(s * 14.97, 3.3, 3, 0.06, 0.6, 26, band, false);
  neon(I, [-11, -7.4, -4, -0.6, 2.8, 6.2, 11], [-6, -1, 4], 0.25, 3.4); neon(I, [-9, -3, 3, 9], [9.2, 13], 0.25, 2.4);
  // magazzino sul retro
  I.wall(-15, -10, 15, -10, { color: '#e6e4de', doors: [[10.5, 1.8, 2.5]] });
  for (const x of [-11.8, -6.6, -1.4, 3.4]) rack(I, x, -15.4, 4.4, rnd);
  for (let i = 0; i < 9; i++) { const x = -13.6 + i * 2.4; if (Math.abs(x - 10.5) < 1.6) continue; pallet(I, x, -11.4); cartons(I, x, -11.4, 0.13, rnd, 1.1, 0.95, 0.9 + rnd() * 0.7); I.solid(x - 0.58, -11.9, x + 0.58, -10.9, 1.4); }
  for (const x of [6.6, 8.2, 12.6, 13.9]) { const b = I.f('cardboard_box_01', x, -15.2, rnd() * 0.4); if (rnd() < 0.6) I.f('cardboard_box_01', x, -15.2, rnd(), { y: b.max.y }); }
  I.f('hand_truck', 12.8, -11, 0.5); I.f('plastic_crate_02', 14.3, -13); neon(I, [-9, 0, 9], [-13], 0.25, 2.4);

  // casse: nastro, schermo, cassiera; la prima è quella dell'incasso
  const tx = [-12.4, -9.4, -6.4, -3.4, -0.4], tz = 9.6;
  tx.forEach((x, i) => {
    I.box(x, 0, tz, 0.75, 0.82, 3, 0xdcdad3); I.box(x, 0.82, tz, 0.78, 0.04, 3.05, 0x8f959a, false); I.box(x, 0.86, tz - 0.55, 0.5, 0.015, 1.7, 0x1d1f22, false); I.box(x, 0.2, tz, 0.78, 0.16, 3.02, band, false);
    I.box(x + 0.32, 0.86, tz + 0.55, 0.05, 0.5, 0.05, 0x55595e, false);
    if (i < 4) { I.box(x, 0.88, tz + 0.95, 0.4, 0.12, 0.36, 0x26282c, false); I.box(x + 0.1, 1.05, tz + 0.75, 0.05, 0.28, 0.36, 0x1a1c20, false); I.glow(x + 0.13, 1.08, tz + 0.75, 0.3, 0.2, EAST, 0x2f7f93); }
    // numero acceso sul palo
    I.box(x - 0.3, 0.86, tz + 1.4, 0.05, 1.5, 0.05, 0x8f959a, false); I.box(x - 0.3, 2.3, tz + 1.4, 0.46, 0.4, 0.14, i === 4 || i === 1 || i === 3 ? 0x2f9a4c : 0x7a2a28, false);
    for (let k = 0; k < 5; k++) I.box(x - 0.05 + (k % 2) * 0.16, 0.875, tz - 1.2 + k * 0.24, 0.12, 0.1 + (k % 3) * 0.07, 0.1, STOCK[(i + k) % STOCK.length], false);
    // caramelle davanti alla cassa
    I.box(x - 0.1, 0, tz - 1.95, 0.6, 1.2, 0.7, 0xe9e6de);
  });
  I.unit(tx[4] + 0.85, tz + 0.7, WEST, () => { I.till(0, 0.87, 0.85, 0, -1); I.setKeeper(0, 0); });
  I.keepClear(-15, tz - 2.6, 1.2, tz + 2.6); I.keeperLook = 'commessa';
  I.staff = [{ x: tx[1] + 0.8, z: tz + 0.7, heading: WEST, look: 'commessa' }, { x: tx[3] + 0.8, z: tz + 0.7, heading: WEST, look: 'commessa' }, { x: -1, z: -9.1, heading: SOUTH, look: 'commessa' }, { x: 3, z: -13.2, heading: EAST, look: 'operaio' }];
  // barriera e cancelletto d'ingresso
  for (const [a, b] of [[1.2, 5.4], [8.2, 15]]) I.rail(a, tz, b, tz, 0, { color: 0x9aa1a8, gap: 0.9 });
  for (const x of [5.6, 8]) { I.post(x, 0, tz, 0.08, 1.15, 0x9aa1a8); I.box(x, 1.15, tz, 0.2, 0.12, 0.2, band, false); }
  I.keepClear(5.2, tz - 1.5, 8.4, tz + 1.5);
  // carrelli infilati uno nell'altro, cestini
  for (let i = 0; i < 9; i++) cart(I, 11.2, 11.4 + i * 0.34, band); I.solid(10.8, 10.8, 11.6, 14.9, 1);
  for (let i = 0; i < 7; i++) cart(I, 13, 11.4 + i * 0.34, band); I.solid(12.6, 10.8, 13.4, 14.2, 1);
  I.f('potted_plant_04', 3.4, 15.4); I.f('WetFloorSign_01', -6, 13.6, 0.5); I.f('trashcan', -2, 15.5);

  // corsie in due metà, con un passaggio in mezzo
  const kinds = ['box', 'can', 'box', 'bottle', 'box'] as const, gx = [-9.2, -5.8, -2.4, 1, 4.4], shade = pickOf([0xe4e2dc, 0xcfd4d8, 0xd9cfb8], rnd);
  gx.forEach((x, i) => { for (const [z, l] of [[2.2, 6], [-4.9, 6]]) I.unit(x, z, PI / 2, () => I.gondola(l, kinds[(i + (z < 0 ? 2 : 0)) % 5], rnd, shade, 1.9)); for (const z of [-1.95, 5.35]) I.box(x, 0, z, 0.8, 1.5, 0.3, band); });
  // banchi frigo lungo la parete sinistra
  for (let i = 0; i < 5; i++) I.unit(-hw, 4.2 - i * 2.6, PI / 2, () => {
    I.box(0, 0, 0.45, 2.55, 0.45, 0.9, 0xe8eaec, false); I.box(0, 0, 0.06, 2.55, 2.1, 0.12, 0xf2f4f5, false); I.box(0, 2.05, 0.4, 2.55, 0.18, 0.8, band, false);
    for (const s of [-1, 1]) I.box(s * 1.25, 0.4, 0.4, 0.05, 1.7, 0.75, 0xe8eaec, false);
    I.glow(0, 2.03, 0.5, 2.4, 0.14, 0, 0xeaf6ff, true); I.glow(0, 0.5, 0.125, 2.4, 1.5, 0, 0xb9ccd6);
    for (const y of [0.46, 0.95, 1.45]) { if (y > 0.5) I.box(0, y - 0.03, 0.35, 2.45, 0.03, 0.5, 0xdfe6ea, false); I.goods(0, 0.45, 2.4, [y], i % 3 === 1 ? 'can' : i % 3 ? 'bottle' : 'box', rnd); }
    I.solid(-1.28, 0, 1.28, 0.9, 2.2);
  });
  // salumi e formaggi in fondo: banco col vetro, chi serve sta dietro
  I.box(-1, 0, -8.1, 9, 0.85, 0.9, 0xf0efe9); I.box(-1, 0.5, -7.64, 9, 0.16, 0.02, band, false); I.box(-1, 0.85, -8.05, 8.9, 0.03, 0.8, 0xdfe3e5, false); I.glass(-1, 0.88, -7.72, 9, 0.45, 0.02); I.glass(-1, 1.33, -7.95, 9, 0.02, 0.5);
  for (let i = 0; i < 15; i++) { const x = -5 + i * 0.57; if (i % 4 === 3) I.f('CheeseBox_01', x, -8, rnd(), { y: 0.88 }); else I.tint(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 9).rotateZ(PI / 2).rotateY(0.4).translate(x, 0.96, -8), [0x9c3b34, 0xc46a5a, 0xe0b98a][i % 3]); }
  I.keepClear(-6, -10, 4, -7); I.shelves(-1, -9.8, 6, 'bottle', rnd, 1.6, 2);
  // pane, di fianco
  for (const x of [5.4, 7.4]) { I.box(x, 0, -9.5, 1.8, 0.8, 0.7, 0x9a6a3c); for (let i = 0; i < 6; i++) I.f('croissant', x - 0.7 + (i % 3) * 0.6, -9.6 + Math.floor(i / 3) * 0.28, i, { y: 0.8 }); }
  // ortofrutta: banchi a gradoni pieni di cassette
  for (const [bx, bz] of [[8.4, 2.2], [11.6, 2.2], [8.4, -1.8], [11.6, -1.8], [8.4, -5.8], [11.6, -5.8]]) {
    I.box(bx, 0, bz, 1.7, 0.6, 2.4, 0x7a5636); for (const s of [-1, 1]) for (let j = 0; j < 3; j++) {
      const x = bx + s * 0.42, z = bz - 0.8 + j * 0.8, col = FRUIT[Math.floor(rnd() * FRUIT.length)];
      I.box(x, 0.6, z, 0.78, 0.14, 0.72, 0x8f6b42, false); I.box(x, 0.7, z, 0.7, 0.05, 0.64, col, false);
      for (let k = 0; k < 24; k++) I.heapItem(x - 0.28 + (k % 6) * 0.112 + (rnd() - 0.5) * 0.03, 0.79 + (rnd() < 0.35 ? 0.05 : 0), z - 0.24 + Math.floor(k / 6) * 0.16 + (rnd() - 0.5) * 0.03, col);
    }
  }
  // parete di destra: cantina e dispensa
  for (const [z, k] of [[-6.6, 'bottle'], [-2.2, 'bottle'], [2.2, 'box']] as const) I.unit(15, z, WEST, () => { I.shelves(0, 0.1, 4.2, k, rnd, 0.35, 4, 0x8a6748); I.box(0, 2.3, 0.2, 4.3, 0.3, 0.4, 0x6b4a30, false); });
  // surgelati: vasche col coperchio di vetro
  for (const z of [6.4]) for (const x of [10, 13]) { I.box(x, 0, z, 2.7, 0.8, 1.1, 0xe8ecef); I.box(x, 0.1, z + 0.56, 2.7, 0.14, 0.02, band, false); I.glow(x, 0, z, 0.01, 0.01, 0, 0xffffff); I.glass(x, 0.82, z, 2.7, 0.04, 1.1); for (let k = 0; k < 14; k++) I.box(x - 1.15 + (k % 7) * 0.38, 0.78, z - 0.25 + Math.floor(k / 7) * 0.5, 0.3, 0.035, 0.4, STOCK[k % STOCK.length], false); }

  // cartelli delle corsie, offerte, nome
  const { c, g } = sheet(1024, 1024), LANES = ['PASTA · RISO', 'CONSERVE', 'BISCOTTI', 'ACQUA · VINO', 'CASA'];
  g.fillStyle = css; g.fillRect(0, 0, 1024, 180); write(g, name.toUpperCase(), 512, 95, 960, 120, '#ffffff');
  LANES.forEach((t, i) => { g.fillStyle = css; g.fillRect((i % 2) * 512, 190 + Math.floor(i / 2) * 110, 504, 100); write(g, t, (i % 2) * 512 + 252, 242 + Math.floor(i / 2) * 110, 470, 60, '#ffffff'); });
  ['ORTOFRUTTA', 'SALUMI E FORMAGGI', 'SURGELATI'].forEach((t, i) => { g.fillStyle = i === 0 ? '#4c8a34' : i === 1 ? '#8a3a30' : '#2c6f9c'; g.fillRect(0, 530 + i * 110, 700, 100); write(g, t, 350, 582 + i * 110, 660, 70, '#ffffff'); });
  for (let i = 0; i < 4; i++) { const x = (i % 2) * 160 + 705, y = 530 + Math.floor(i / 2) * 235; g.fillStyle = '#f6d22e'; g.fillRect(x, y, 152, 225); write(g, 'OFFERTA', x + 76, y + 34, 140, 32, '#b3221c'); write(g, ['0,89', '1,49', '2,20', '3,99'][i], x + 76, y + 120, 140, 70, '#b3221c'); write(g, ['PASTA 500 G', 'CAFFÈ 250 G', 'PROSECCO', 'RADICCHIO'][i], x + 76, y + 190, 140, 22, '#3a2a10', undefined, 700); }
  const P: Print[] = [{ px: [0, 0, 1024, 180], x: 0, y: 3.1, z: 15.96, w: 8, h: 1.4, r: NORTH }, { px: [0, 530, 700, 100], x: 10, y: 3.35, z: -9.8, w: 3.4, h: 0.49 }, { px: [0, 640, 700, 100], x: -1, y: 3.35, z: -9.8, w: 3.4, h: 0.49 }, { px: [0, 750, 700, 100], x: 14.9, y: 2.2, z: 6.4, w: 3.2, h: 0.46, r: WEST }];
  gx.forEach((x, i) => { for (const r of [0, PI]) P.push({ px: [(i % 2) * 512, 190 + Math.floor(i / 2) * 110, 504, 100], x: x + 1.7, y: 2.75, z: 2.5 + (r ? -0.02 : 0.02), w: 1.9, h: 0.38, r }); I.box(x + 1.7, 3.13, 2.5, 0.02, 1.6, 0.02, 0x777777, false); });
  gx.forEach((x, i) => P.push({ px: [(i % 2) * 160 + 705, 530 + Math.floor(i / 2) % 2 * 235, 152, 225], x, y: 0.45, z: 5.52, w: 0.6, h: 0.89 }));
  I.prints(c, P);
  I.keepClear(-15, -hd, 15, -9.8); I.crowd = 4;
}
const STOCK = [0xd94b3a, 0x3a7ad9, 0xf2c14e, 0x4caf6a, 0xf4f4f0, 0x8e44ad, 0xe67e22, 0x2a3d6b];
/** carrello della spesa (guarda a sud) */
function cart(I: Interior, x: number, z: number, c: number) {
  const M = 0xb4bac0;
  for (const y of [0.45, 0.6, 0.75, 0.9]) { for (const s of [-1, 1]) I.box(x + s * 0.25, y, z, 0.018, 0.018, 0.75, M, false); I.box(x, y, z - 0.37, 0.5, 0.018, 0.018, M, false); }
  for (let i = 0; i < 4; i++) I.box(x - 0.2 + i * 0.133, 0.45, z, 0.015, 0.015, 0.74, M, false);
  for (const s of [-1, 1]) { for (const t of [-0.36, 0.34]) I.box(x + s * 0.25, 0.12, z + t, 0.025, 0.8, 0.025, M, false); for (const t of [-0.34, 0.32]) I.box(x + s * 0.23, 0, z + t, 0.03, 0.12, 0.12, 0x222428, false); }
  I.box(x, 0.98, z + 0.38, 0.56, 0.045, 0.045, c, false);
}

// ---------- capannone di Marghera: scaffali alti, container, carro ponte, ufficio rialzato ----------
function capannone(I: Interior, shop: ShopDoor, name: string, rnd: Rnd) {
  const hd = 20, BLUE = 0x2d5f9c, ORANGE = 0xd96a22, GREY = 0x8d949a, Y2 = 3.2;
  open(I, shop, 32, 40, 9, { wall: '#c9c8c0', low: '#8f9490', floor: 'cemento', light: 0xfff0d8 }, { hemi: 1.1, sun: 1.0, lamp: 60, reach: 34 });
  // tetto: capriate e lucernari
  for (let z = -18; z <= 18; z += 6) { I.box(0, 8.1, z, 32, 0.22, 0.2, GREY, false); I.box(0, 8.78, z, 32, 0.16, 0.2, GREY, false); for (let i = -7; i <= 7; i++) I.box(i * 2.2, 8.3, z, 0.08, 0.5, 0.08, GREY, false); for (const s of [-1, 1]) I.box(s * 15.75, 0, z, 0.4, 8.1, 0.45, 0xb8b6ac); }
  for (const x of [-9, 0, 9]) for (let z = -15; z <= 15; z += 6) I.glow(x, 8.95, z, 2.2, 4.2, 0, I.daylight, true);
  for (const x of [-7.6, -1.1, 6]) for (let z = -14; z <= 14; z += 7) { I.box(x, 7.6, z, 0.02, 0.6, 0.02, 0x333333, false); I.post(x, 7.3, z, 0.26, 0.3, 0x3d444a, false, 0.08); I.glow(x, 7.29, z, 0.38, 0.38, 0, 0xfff4d8, true); }
  // scaffalature: montanti blu, correnti arancio, bancali carichi
  for (const x of [-11, -4.4, 2.2]) {
    const z0 = -15, n = 8, bay = 2.7;
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { I.box(x + s * 1.15, 0, z0 + i * bay, 0.1, 7.2, 0.1, BLUE, false); I.box(x + s * 0.1, 0, z0 + i * bay, 0.08, 7.2, 0.08, BLUE, false); for (let k = 0; k < 4; k++) I.box(x + s * 0.62, 0.6 + k * 1.8, z0 + i * bay, 1, 0.05, 0.05, BLUE, false); }
    for (let l = 0; l < 4; l++) for (const s of [-1, 1]) {
      const y = l * 1.8;
      if (l) for (const o of [0.1, 1.15]) I.box(x + s * o, y - 0.12, z0 + (n * bay) / 2, 0.06, 0.13, n * bay, ORANGE, false);
      for (let i = 0; i < n; i++) for (const o of [-0.65, 0.65]) { if (rnd() < 0.14) continue; const px = x + s * 0.64, pz = z0 + (i + 0.5) * bay + o; I.unit(px, pz, PI / 2, () => { pallet(I, 0, 0, y); cartons(I, 0, 0, y + 0.13, rnd, 1.05, 0.95, 0.7 + rnd() * 0.6); }); }
    }
    I.solid(x - 1.25, z0 - 0.1, x + 1.25, z0 + n * bay + 0.1, 8);
    for (const s of [-1, 1]) for (const z of [z0 - 0.35, z0 + n * bay + 0.35]) I.box(x + s * 1.1, 0, z, 0.22, 0.5, 0.1, 0xe8c12a);
  }
  // corsie segnate a terra
  for (const x of [-9.2, -6.2, -2.6, 0.4, 4.2]) I.box(x, 0.002, -4.2, 0.09, 0.006, 22, 0xe0b92a, false);
  for (const z of [9, 10.4]) I.box(-3, 0.002, z, 24, 0.006, 0.09, 0xe0b92a, false); for (let i = 0; i < 12; i++) I.box(-14 + i * 2, 0.002, 9.7, 0.5, 0.006, 1.2, 0xe9e7de, false);
  // ufficio rialzato in fondo a destra, sotto il banco degli attrezzi
  I.deck(8, -20, 16, -12, Y2, 0x9aa0a4, false); I.box(12, Y2 - 0.01, -16, 8, 0.02, 8, 0x7d6a52, false);
  I.stairs(14, -12, 15.5, -6.6, 0, Y2, 2, -1, { step: 0x6d747a, side: 0x545b61, rail: 0xe0b92a });
  I.rail(8, -12, 14, -12, Y2, { color: 0xe0b92a, gap: 0.9 }); I.rail(8, -13.6, 8, -12, Y2, { color: 0xe0b92a, gap: 0.9 }); I.rail(15.5, -12, 16, -12, Y2, { color: 0xe0b92a });
  for (const [x, z] of [[8.2, -12.2], [8.2, -16], [8.2, -19.8], [12, -12.2]]) I.box(x, 0, z, 0.25, Y2 - 0.26, 0.25, GREY);
  const OF = { y: Y2, h: 2.7, color: '#dfe3e4', low: '#b9c2c6', th: 0.1 };
  I.wall(8, -13.6, 16, -13.6, { ...OF, doors: [[14.7, 1.1], [10.8, 4.4, 2.1]] }); I.box(10.8, Y2, -13.6, 4.4, 0.95, 0.1, 0xb9c2c6, false); I.glass(10.8, Y2 + 0.95, -13.6, 4.4, 1.15, 0.04); I.block(8.6, -13.7, 13, -13.5, 0.95, { y: Y2 });
  I.wall(8, -20, 8, -13.6, { ...OF, doors: [[-16.8, 4.4, 2.1]] }); I.box(8, Y2, -16.8, 0.1, 0.95, 4.4, 0xb9c2c6, false); I.glass(8, Y2 + 0.95, -16.8, 0.04, 1.15, 4.4); I.block(7.9, -19, 8.1, -14.6, 0.95, { y: Y2 });
  I.box(12, Y2 + 2.7, -16.8, 8.2, 0.12, 6.6, 0xaab0b4, false); I.glow(12, Y2 + 2.68, -17, 1.6, 0.4, 0, 0xfff8ea, true);
  I.level = Y2; desk(I, 10.4, -18.9, SOUTH, 'metal_office_desk', ['binder_notebook', 'desk_lamp_arm_01', 'clipboard']); I.f('drawer_cabinet', 15.6, -18.6, WEST); I.f('drawer_cabinet', 15.6, -17.4, WEST); I.f('sofa_02', 12.9, -14.3, NORTH); I.f('potted_plant_04', 15.4, -19.5); I.f('steel_frame_shelves_03', 13.6, -19.55, 0); I.level = 0;
  // banco da lavoro sotto l'ufficio
  I.box(12, 0.82, -19.4, 6, 0.08, 0.9, 0x8a6a42, false); for (const x of [9.2, 12, 14.8]) I.box(x, 0, -19.4, 0.12, 0.82, 0.8, 0x4a525a, false); I.solid(9, -19.9, 15, -18.95, 0.9);
  I.f('metal_toolbox', 10, -19.4, 0.2, { y: 0.9 }); I.f('plastic_jerrycan', 14, -19.4, 0.5, { y: 0.9 }); I.box(12, 1.2, -19.93, 4, 1.2, 0.05, 0x4d5a50, false); for (let i = 0; i < 9; i++) I.box(10.4 + i * 0.4, 1.5 + (i % 2) * 0.25, -19.88, 0.05, 0.35 + (i % 3) * 0.1, 0.03, i % 2 ? 0xb3262a : 0xc6ccd0, false);
  I.f('metal_tool_chest', 15.4, -17.6, WEST); I.f('portable_generator', 9.4, -16.6, 0.4); I.f('power_box_01', 15.9, -15, WEST, { y: 1.2 });
  for (const [x, z] of [[10.6, -16], [11.5, -16.4]]) { const b = I.f('old_tyre', x, z, 0); I.f('old_tyre', x, z, 1, { y: b.max.y }); }
  // container: uno chiuso, uno aperto mezzo scaricato
  container(I, 12.4, -1.6, 0x2f6b8a, false); container(I, 12.4, 6, 0xa5432c, true); for (let i = 0; i < 5; i++) { cartons(I, 11.8 + (i % 2) * 1.15, 3.9 + Math.floor(i / 2) * 1.05, 0.15, rnd, 1.05, 0.95, 1.1 + rnd() * 0.6); }
  forklift(I, -7.7, 12.6, 2.4); forklift(I, 5.6, -17, 0.3);
  for (const [x, z] of [[-13, 13], [-13, 14.6], [-11.5, 13.4], [-2.6, 13.4], [5.4, 13.2]]) { pallet(I, x, z); cartons(I, x, z, 0.13, rnd, 1.1, 0.95, 0.8 + rnd() * 0.8); I.solid(x - 0.6, z - 0.5, x + 0.6, z + 0.5, 1.5); }
  I.f('cement_bag', -14.6, 10, 0.2); I.f('cement_bag', -14.4, 10.8, 1.4); I.f('Barrel_01', -14.8, 17.5); I.f('Barrel_01', -14.1, 18.1); I.f('wooden_crate_01', -14.6, 16.2); I.f('hand_truck', 3, 18.4, 2.8); I.f('korean_fire_extinguisher_01', 1.6, 19.6, PI);
  // portoni di carico sulla parete d'ingresso
  for (const x of [-9.5, 9.5]) { for (let i = 0; i < 16; i++) I.box(x, i * 0.26, 19.9, 4.6, 0.235, 0.1, i % 2 ? 0xa3a9ad : 0x969da2, false); for (const s of [-1, 1]) I.box(x + s * 2.4, 0, 19.85, 0.25, 4.3, 0.25, 0xe0b92a, false); I.box(x, 4.2, 19.8, 5, 0.5, 0.45, 0x5b6268, false); }
  // carro ponte
  for (const s of [-1, 1]) I.box(s * 15.4, 7, 0, 0.35, 0.45, 40, 0xc7a21f, false);
  for (const z of [11.6, 12.7]) I.box(0, 7.35, z, 30.6, 0.55, 0.35, ORANGE, false); for (const s of [-1, 1]) I.box(s * 15.3, 7.3, 12.15, 0.5, 0.6, 2, ORANGE, false);
  I.box(8.6, 7.1, 12.15, 1.3, 0.75, 1.5, 0x3a4046, false); for (const q of [-0.12, 0.12]) I.box(8.6 + q, 3.1, 12.15, 0.025, 4.1, 0.025, 0x22262a, false); I.box(8.6, 2.7, 12.15, 0.42, 0.45, 0.28, 0xe0b92a, false); I.tint(new THREE.TorusGeometry(0.13, 0.035, 6, 14, 4.6).rotateZ(2.4).translate(8.6, 2.52, 12.15), 0x22262a);
  // spedizioni: banco con la bolla all'ingresso
  desk(I, 4.3, 16.4, WEST, 'metal_office_desk', ['clipboard', 'binder_notebook']);
  const { c, g } = sheet(1024, 512);
  g.fillStyle = '#1d3f6e'; g.fillRect(0, 0, 1024, 170); write(g, name.toUpperCase(), 512, 90, 940, 110, '#f2f4f7');
  ['CORSIA A', 'CORSIA B', 'CORSIA C'].forEach((t, i) => { g.fillStyle = '#e0b92a'; g.fillRect(i * 341, 180, 335, 110); write(g, t, i * 341 + 167, 238, 300, 62, '#17181a'); });
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 300, 500, 200); g.strokeStyle = '#c8261f'; g.lineWidth = 14; g.beginPath(); g.arc(95, 400, 62, 0, 7); g.stroke(); write(g, 'CASCO', 320, 365, 300, 64, '#17181a'); write(g, 'OBBLIGATORIO', 320, 435, 320, 44, '#17181a'); write(g, '!', 95, 404, 60, 90, '#c8261f');
  const P: Print[] = [{ px: [0, 0, 1024, 170], x: -4, y: 6.9, z: -19.9, w: 9, h: 1.5 }, { px: [0, 300, 500, 200], x: 4.2, y: 1.6, z: 19.9, w: 1.6, h: 0.64, r: NORTH }];
  [-11, -4.4, 2.2].forEach((x, i) => P.push({ px: [i * 341, 180, 335, 110], x, y: 5.6, z: 6.75, w: 1.9, h: 0.62 }));
  I.prints(c, P);
  I.staff = [{ x: 4.3, z: 16.4, heading: WEST, look: 'operaio', pose: 'Sitting_Idle_Loop' }, { x: -1.1, z: 12.2, heading: 0.6, look: 'operaio', pose: 'Idle_Talking_Loop' }, { x: -0.3, z: 13.1, heading: 3.6, look: 'operaio' }, { x: 12, z: -18.3, heading: NORTH, look: 'operaio' }, { x: 10.4, z: -18.9, y: Y2, heading: SOUTH, look: 'ispettore', pose: 'Sitting_Idle_Loop' }, { x: -7.8, z: -8, heading: WEST, look: 'operaio' }];
  I.crowd = 0; void hd;
}
/** container da 6 metri lungo z, centrato; aperto = le porte a sud spalancate */
function container(I: Interior, x: number, z: number, c: number, openEnd: boolean) {
  const L = 6.1, W = 2.45, H = 2.6, dark = new THREE.Color(c).multiplyScalar(0.72).getHex();
  I.box(x, 0, z, W, 0.15, L, 0x3a3d40, false); I.box(x, H - 0.06, z, W, 0.06, L, c, false); I.box(x, 0.15, z - L / 2 + 0.04, W, H - 0.2, 0.06, c, false);
  for (const s of [-1, 1]) {
    I.box(x + s * (W / 2 - 0.03), 0.15, z, 0.04, H - 0.2, L, dark, false);
    for (let i = 0; i < 20; i++) I.box(x + s * (W / 2 - 0.01), 0.2, z - L / 2 + 0.2 + i * 0.3, 0.05, H - 0.3, 0.15, c, false);
    for (const e of [-1, 1]) I.box(x + s * (W / 2 - 0.04), 0, z + e * (L / 2 - 0.06), 0.14, H, 0.14, dark, false);
    I.block(x + s * (W / 2) - 0.06, z - L / 2, x + s * (W / 2) + 0.06, z + L / 2, H);
    if (openEnd) { I.box(x + s * (W / 2 + 0.06), 0.15, z + L / 2 + 0.6, 0.06, H - 0.25, 1.2, c, false); I.block(x + s * (W / 2 + 0.06) - 0.05, z + L / 2, x + s * (W / 2 + 0.06) + 0.05, z + L / 2 + 1.2, H); }
    else { I.box(x + s * 0.6, 0.15, z + L / 2 - 0.02, 1.18, H - 0.22, 0.06, c, false); for (const q of [0.25, 0.9]) I.box(x + s * q, 0.2, z + L / 2 + 0.03, 0.04, H - 0.35, 0.04, 0xc9ced2, false); }
  }
  I.block(x - W / 2, z - L / 2, x + W / 2, z - L / 2 + 0.1, H);
  if (openEnd) I.solid(x - W / 2, z - L / 2, x + W / 2, z + 0.6, 1.7); else I.block(x - W / 2, z - L / 2, x + W / 2, z + L / 2, H);
}
/** muletto che guarda verso r */
export function forklift(I: Interior, x: number, z: number, r: number) {
  const Y = 0xe0a51c, K = 0x23262a, g: [THREE.BufferGeometry, number][] = [], b = (px: number, y: number, pz: number, w: number, h: number, d: number, c: number) => g.push([new THREE.BoxGeometry(w, h, d).translate(px, y + h / 2, pz), c]);
  b(0, 0.3, -0.35, 1.05, 0.65, 1.5, Y); b(0, 0.35, -1.05, 1.0, 0.85, 0.35, K); b(0, 0.95, -0.4, 0.5, 0.12, 0.5, K); b(0, 1.05, -0.65, 0.5, 0.5, 0.1, K); b(0, 0.95, 0.25, 0.7, 0.25, 0.15, K);
  for (const s of [-1, 1]) { b(s * 0.48, 0.95, 0.3, 0.06, 1.2, 0.06, K); b(s * 0.48, 0.95, -0.95, 0.06, 1.2, 0.06, K); b(s * 0.28, 0.1, 0.62, 0.08, 2.1, 0.1, 0x4d545a); b(s * 0.25, 0.08, 1.2, 0.12, 0.05, 1.1, 0x7d858b); for (const q of [0.3, -0.9]) g.push([new THREE.CylinderGeometry(0.26, 0.26, 0.2, 12).rotateZ(PI / 2).translate(s * 0.52, 0.26, q), K]); }
  b(0, 2.15, -0.32, 1.05, 0.06, 1.35, K); b(0, 0.5, 0.68, 0.75, 0.35, 0.05, 0x4d545a);
  const m = new THREE.Matrix4().makeRotationY(r).setPosition(x, 0, z);
  for (const [q, c] of g) I.tint(q.applyMatrix4(m), c);
  const dx = Math.sin(r), dz = Math.cos(r); for (const q of [-0.7, 0.2, 1.1]) I.solid(x + dx * q - 0.6, z + dz * q - 0.6, x + dx * q + 0.6, z + dz * q + 0.6, q > 1 ? 0.5 : 1.4);
}

// ---------- Villa Widmann: salone a doppia altezza col ballatoio, affreschi, scalone, stanze ----------
function villa(I: Interior, shop: ShopDoor, _n: string, rnd: Rnd) {
  const Y2 = 3.9, H = 7.8, CREAM = '#f0e6d0', GOLD = 0xb8893f, MARBLE = 0xece6da, RED = 0x8a2430;
  open(I, shop, 26, 17, H, { wall: CREAM, floor: 'scacchi', tint: '#f2d8c4', light: 0xffe0b0 }, { hemi: 1.15, sun: 0.7, lamp: 34, reach: 22 });
  I.lights.forEach((l, i) => l.position.set(0, i ? 5.6 : 2.6, i ? 0 : 2));
  // muri dei due piani
  const D: [number, number, number][] = [[4.6, 1.5, 2.6], [-4.6, 1.5, 2.6]];
  for (const s of [-1, 1]) { I.wall(s * 5, -8.5, s * 5, 8.5, { h: Y2, color: CREAM, low: '#d9c39a', doors: D }); I.wall(s * 5, -8.5, s * 5, 8.5, { y: Y2, h: Y2, color: '#f3ecdc', doors: D }); }
  I.wall(-13, 0, -5, 0, { h: Y2, color: '#dfe3d2', low: '#5f7460', doors: [[-9, 1.4, 2.5]] }); I.wall(-13, 0, -5, 0, { y: Y2, h: Y2, color: '#dbe2ea' });
  I.wall(5, 0, 13, 0, { h: Y2, color: '#ecd9c9', low: '#8a3a3a', doors: [[6.9, 1.3, 2.4]] }); I.wall(5, 0, 13, 0, { y: Y2, h: Y2, color: '#eae4d2', doors: [[6.7, 1.3, 2.4]] });
  // piano di sopra: stanze, ballatoio attorno al salone, vano dello scalone
  const U = 0xf3ecdc;
  I.deck(-13, -8.5, -5, 8.5, Y2, U, 'parquet'); I.deck(5, 0, 13, 8.5, Y2, U, 'parquet'); I.deck(5, -8.5, 8.4, 0, Y2, U, 'parquet'); I.deck(8.4, -8.5, 13, -7.2, Y2, U, 'parquet');
  I.deck(-5, -8.5, -3.4, 8.5, Y2, U, 'parquet'); I.deck(3.4, -8.5, 5, 8.5, Y2, U, 'parquet'); I.deck(-3.4, -8.5, 3.4, -6.9, Y2, U, 'parquet'); I.deck(-3.4, 6.9, 3.4, 8.5, Y2, U, 'parquet');
  for (const s of [-1, 1]) { I.rail(s * 3.4, -6.9, s * 3.4, 6.9, Y2, { color: 0x5a3a24, gap: 0.24 }); I.rail(-3.4, s * 6.9, 3.4, s * 6.9, Y2, { color: 0x5a3a24, gap: 0.24 }); I.box(s * 3.35, Y2 - 0.36, 0, 0.12, 0.3, 13.9, GOLD, false); I.box(0, Y2 - 0.36, s * 6.85, 6.8, 0.3, 0.12, GOLD, false); }
  for (const s of [-1, 1]) for (const z of [-6.6, -2.2, 2.2, 6.6]) { I.box(s * 3.55, 0, z, 0.46, 0.28, 0.46, MARBLE); I.post(s * 3.55, 0.28, z, 0.17, Y2 - 0.86, 0xd9c6b4, true, 0.14); I.box(s * 3.55, Y2 - 0.58, z, 0.42, 0.22, 0.42, GOLD, false); }
  I.stairs(10.8, -7.2, 12.8, -1.4, 0, Y2, 2, -1, { step: 0xe6dfd0, side: 0xd2c6b2, rail: 0x5a3a24 });
  I.rail(8.4, -7.2, 8.4, -0.1, Y2, { color: 0x5a3a24 }); I.rail(8.4, -7.2, 10.75, -7.2, Y2, { color: 0x5a3a24 }); I.block(12.8, -7.3, 13, -7.1, 1, { y: Y2 });
  I.box(11.8, 0.003, -1.1, 1.3, 0.008, 0.6, RED, false); for (let i = 0; i < 22; i++) I.box(11.8, ((i + 1) / 22) * Y2, -1.4 - (i + 0.5) * (5.8 / 22), 1.1, 0.012, 5.8 / 22 + 0.03, RED, false); // guida rossa
  // finestre a nord e a sud, sotto e sopra
  for (const y of [0.75, Y2 + 0.75]) { const h = y > 2 ? 2.1 : 2.2, cur = y > 2 ? 0x2f5063 : RED;
    for (const x of [-10.6, -7.2, 7.2, 10.6]) windowAt(I, x, y, 8.48, PI, 1.15, h, { curtain: x < 0 ? 0x4f6a50 : cur, frame: 0xe9dfc8 });
    for (const x of [-10.6, -7.2, 7.2]) windowAt(I, x, y, -8.48, 0, 1.15, h, { curtain: x < 0 ? (y > 2 ? 0x7a5a86 : 0x8a6a2c) : cur, frame: 0xe9dfc8 });
    windowAt(I, 0, y, -8.48, 0, 1.6, h, { curtain: RED, frame: 0xe9dfc8 }); for (const x of [-2.6, 2.6]) windowAt(I, x, y, 8.48, PI, 1.1, h, { curtain: RED, frame: 0xe9dfc8 }); }
  // salone: lampadario, tappeto, statue, divani
  const ch = I.size('Chandelier_03'); I.f('Chandelier_03', 0, 0, 0, { y: 4.9, scale: 1.9 }); I.box(0, 4.9 + ch.y * 1.9 - 0.05, 0, 0.03, H - 4.9 - ch.y * 1.9, 0.03, GOLD, false);
  rug(I, 0, 0, 4.6, 8, 0); for (const s of [-1, 1]) { I.f('Sofa_01', s * 1.9, -2.6, s > 0 ? WEST : EAST); I.f('gallinera_chair', s * 1.8, 2.8, s > 0 ? WEST : EAST); }
  const gt = I.f('gallinera_table', 0, -2.6, EAST); I.f('tea_set_01', 0, -2.6, 0, { y: gt.max.y });
  for (const s of [-1, 1]) { I.box(s * 4.55, 0, 0, 0.7, 0.8, 0.7, MARBLE); I.f(s > 0 ? 'gothic_statue' : 'marble_bust_01', s * 4.55, 0, s > 0 ? WEST : EAST, { y: 0.8 }); for (const z of [-2.5, 2.5]) I.f('antique_ceramic_vase_01', s * 4.65, z); }
  // studio (davanti a sinistra)
  rug(I, -9, 4.2, 4.4, 3.2, 1); desk(I, -9, 2.4, SOUTH, 'ClassicConsole_01', ['brass_candleholders', 'binder_notebook'], 'gallinera_chair');
  for (const z of [1.5, 7.1]) { I.unit(-13, z, EAST, () => { I.box(0, 0, 0.03, 2.5, 2.6, 0.05, 0x4a2f1e, false); for (const q of [-1.25, 1.25]) I.box(q, 0, 0.2, 0.06, 2.6, 0.36, 0x5a3a24, false); I.box(0, 2.6, 0.2, 2.65, 0.08, 0.42, 0x5a3a24, false); I.shelves(0, 0.1, 2.4, 'book', rnd, 0.25, 5, 0x5a3a24); }); } I.f('ArmChair_01', -6.3, 7, -2.4); I.f('GothicCabinet_01', -12.2, 4.4, EAST); globe(I, -6.2, 1.4); I.f('vintage_grandfather_clock_01', -5.5, 2.6, WEST); I.shelves(-9, 0.12, 3.4, 'book', rnd, 1.5, 3, 0x5a3a24);
  // sala da pranzo (dietro a sinistra)
  rug(I, -9, -4.2, 5.6, 3.6, 2); I.box(-9, 0.72, -4.2, 4.2, 0.05, 1.3, 0xf2ece0, false); for (const z of [-0.66, 0.66]) I.box(-9, 0.34, -4.2 + z, 4.2, 0.4, 0.02, 0xf2ece0, false); for (const x of [-10.8, -7.2]) I.box(x, 0, -4.2, 0.3, 0.72, 0.9, 0x5a3a24, false); I.solid(-11.1, -4.85, -6.9, -3.55, 0.78);
  for (const x of [-10.4, -9, -7.6]) { I.f('gallinera_chair', x, -5.2, 0); I.f('gallinera_chair', x, -3.2, PI); for (const z of [-4.6, -3.8]) { I.tint(new THREE.CylinderGeometry(0.13, 0.11, 0.02, 14).translate(x, 0.78, z), 0xfafaf5); I.tint(new THREE.CylinderGeometry(0.03, 0.02, 0.14, 8).translate(x + 0.22, 0.84, z), 0xc9dce4); } }
  for (const x of [-9.7, -8.3]) I.f('brass_candleholders', x, -4.2, 0, { y: 0.77 }); I.f('ceramic_vase_01', -9, -4.2, 0, { y: 0.77 }); I.f('GothicCommode_01', -12.6, -4.2, EAST); I.f('GothicCabinet_01', -5.5, -7, WEST); I.f('Chandelier_02', -9, -4.2, 0, { y: Y2 - 0.26 - I.size('Chandelier_02').y });
  // salotto rosso col camino (davanti a destra)
  rug(I, 9, 4.2, 4.6, 3.4, 0); fireplace(I, 12.95, 4.2, WEST); I.f('mantel_clock_01', 12.7, 4.2, WEST, { y: 1.24 }); for (const z of [3.5, 4.9]) I.f('brass_candleholders', 12.7, z, WEST, { y: 1.24 });
  I.f('Sofa_01', 8.1, 4.2, EAST); for (const z of [2.4, 6]) I.f('ArmChair_01', 9.6, z, z > 4 ? PI * 0.8 : 0.3); I.f('round_wooden_table_01', 9.6, 4.2); I.f('GothicCommode_01', 10.4, 0.5, 0); I.f('Chandelier_02', 9, 4.2, 0, { y: Y2 - 0.26 - I.size('Chandelier_02').y });
  // scalone
  for (const z of [-7.6]) { I.f('horse_statue_01', 9.6, z, 0); } I.f('antique_ceramic_vase_01', 5.6, -7.8); rug(I, 8, -3.6, 2.6, 4, 1); I.f('painted_wooden_cabinet_02', 5.45, -2.2, EAST); I.f('GothicCabinet_01', 5.65, -6.5, EAST);
  // camere e sala dei quadri di sopra
  I.level = Y2;
  for (const [z, r] of [[4.2, SOUTH], [-4.2, SOUTH]] as const) { const bd = I.size('GothicBed_01'); I.f('GothicBed_01', -13 + Math.max(bd.x, bd.z) / 2 + 0.1, z, bd.z >= bd.x ? EAST : SOUTH); void r; rug(I, -8.4, z, 2.6, 3.4, z > 0 ? 1 : 2, Y2); I.f('GothicCommode_01', -6.4, z + (z > 0 ? -3.8 : 3.8), z > 0 ? 0 : PI); I.f('gallinera_chair', -6.2, z + 1.6, WEST); I.f('lampRoundFloor', -12.6, z + 2.4); I.f('Chandelier_02', -9, z, 0, { y: H - Y2 - I.size('Chandelier_02').y }); }
  I.f('ornate_mirror_01', -8.8, 0.06, 0, { y: 1.1 }); I.f('ArmChair_01', -6.2, 7.4, -2.3);
  rug(I, 9, 4.3, 4.6, 4, 0, Y2); I.f('Ottoman_01', 8.4, 4.3); I.f('Ottoman_01', 9.8, 4.3); I.box(12.4, 0, 4.3, 0.6, 0.9, 0.6, MARBLE); I.f('marble_bust_01', 12.4, 4.3, WEST, { y: 0.9 }); I.f('Chandelier_02', 9, 4.3, 0, { y: H - Y2 - I.size('Chandelier_02').y });
  for (const s of [-1, 1]) I.f('brass_vase_02', s * 4.7, 0, 0); I.f('ClassicConsole_01', 0, -8.1, 0); I.level = 0;

  // affreschi e quadri
  const { c, g } = sheet(2048, 2048);
  fresco(g, 0, 0, 1000, 1700, rnd); for (let i = 0; i < 4; i++) landscape(g, 1010, i * 425, 1030, 418, i, rnd); for (let i = 0; i < 5; i++) landscape(g, i * 405, 1710, 398, 330, 4 + i, rnd);
  const P: Print[] = [{ px: [0, 0, 1000, 1700], x: 0, y: H - 0.02, z: 0, w: 10, h: 17, down: true }], big = (i: number, x: number, y: number, z: number, w: number, h: number, r: number) => { P.push({ px: [1010, i * 425, 1030, 418], x, y, z, w, h, r }); border(I, x, y, z, w, h, r, GOLD, 0.1); };
  for (const s of [-1, 1]) { const r = s > 0 ? WEST : EAST; big(s > 0 ? 0 : 1, s * 4.89, Y2 + 0.75, 0, 6, 2.43, r); big(s > 0 ? 2 : 3, s * 4.89, 1.1, 0, 5.6, 2.27, r); }
  for (const x of [-2.4, 2.4]) big(x < 0 ? 2 : 0, x, Y2 + 0.9, -8.47, 1.9, 1.5, 0);
  const pic = (i: number, x: number, y: number, z: number, r: number, w = 1.3) => { P.push({ px: [i * 405, 1710, 398, 330], x, y, z, w, h: w * 0.83, r }); border(I, x, y, z, w, w * 0.83, r, GOLD, 0.07); };
  pic(3, -12.95, 1.7, -1.6, EAST); pic(2, -12.95, 1.7, -7, EAST); pic(1, 12.95, 1.7, 1.6, WEST); pic(4, 12.95, 1.7, 6.9, WEST);
  pic(0, -9.6, 1.5, -0.1, NORTH); pic(1, -5.11, 1.6, -1.6, WEST); pic(2, 11.2, 1.6, 0.1, 0); pic(3, 5.11, 1.6, 2, EAST); pic(4, 8.9, 1.6, -0.1, NORTH); pic(1, -5.11, 1.6, 7.2, WEST, 1);
  for (let i = 0; i < 4; i++) pic(i, 12.95, Y2 + 1.3, 1.2 + i * 2.1, WEST, 1.5); for (const x of [9, 11.4]) pic(x > 10 ? 4 : 0, x, Y2 + 1.3, 0.1, 0, 1.6); pic(2, 5.11, Y2 + 1.3, 2, EAST, 1.4); pic(3, -12.95, Y2 + 2.2, 6.9, EAST, 1.1); pic(0, -12.95, Y2 + 2.2, -6.9, EAST, 1.1); pic(1, 12.9, Y2 + 1.3, -4, WEST, 1.6);
  I.prints(c, P);
  I.staff = [{ x: 2.2, z: 6.4, heading: -2.4, look: 'maggiordomo' }, { x: -7.9, z: 6.6, heading: 0.6, look: 'maggiordomo' }, { x: 9.2, z: 2.2, y: Y2, heading: 0.4, pose: 'Idle_Talking_Loop' }, { x: 9.9, z: 2.9, y: Y2, heading: -2.4 }, { x: -4.2, z: 1.4, y: Y2, heading: EAST }];
  I.crowd = 4;
}
/** tappeto persiano: bordi concentrici */
const RUGS = [[0x7a1f2b, 0xc9a25a, 0x5a1620, 0x24304a], [0x2f4a3a, 0xc9a25a, 0x23382c, 0x7a2f2b], [0x24304a, 0xd8c39a, 0x1b2438, 0x7a2f2b]];
export function rug(I: Interior, x: number, z: number, w: number, d: number, k: number, y = 0) {
  const l = I.level, c = RUGS[k]; I.level = 0;
  [[0, c[0]], [0.14, c[1]], [0.2, c[2]], [0.5, c[1]], [0.55, c[0]]].forEach(([m, q], i) => I.box(x, y + 0.004 + i * 0.002, z, w - m * 2, 0.004, d - m * 2, q, false));
  // medaglione a rombo
  [c[1], c[3], c[1]].forEach((q, i) => I.tint(new THREE.CircleGeometry(Math.min(w, d) * (0.24 - i * 0.07), 4).rotateX(-PI / 2).scale(w > d ? 1.5 : 1, 1, w > d ? 1 : 1.5).translate(x, y + 0.016 + i * 0.002, z), q));
  I.level = l;
}
export function globe(I: Interior, x: number, z: number) { I.post(x, 0, z, 0.22, 0.05, 0x5a3a24); I.post(x, 0.05, z, 0.04, 0.7, 0x5a3a24); I.tint(new THREE.SphereGeometry(0.34, 18, 12).translate(x, 1.08, z), 0x7fa0a8); I.tint(new THREE.TorusGeometry(0.4, 0.02, 6, 28).rotateX(PI / 2).translate(x, 1.08, z), 0xb8893f); for (let i = 0; i < 6; i++) I.tint(new THREE.SphereGeometry(0.12, 7, 5).translate(x + Math.sin(i * 2.1) * 0.25, 1.08 + Math.cos(i * 3.3) * 0.16, z + Math.cos(i * 2.1) * 0.25), 0xc8b483); }
export function fireplace(I: Interior, x: number, z: number, r: number) {
  I.unit(x, z, r, () => {
    for (const s of [-1, 1]) I.box(s * 0.85, 0, 0.2, 0.32, 1.1, 0.4, 0xd8cfc2, false); I.box(0, 1.1, 0.22, 2.2, 0.14, 0.5, 0xe6dfd2, false); I.box(0, 0.8, 0.18, 1.4, 0.3, 0.36, 0xd8cfc2, false); I.box(0, 0, 0.04, 1.4, 0.82, 0.06, 0x1c1815, false); I.box(0, 0, 0.5, 2, 0.04, 0.5, 0x8c8478, false);

    I.glow(0, 0.1, 0.08, 0.9, 0.34, 0, 0xff7a1e); I.glow(-0.12, 0.1, 0.09, 0.35, 0.5, 0, 0xffa83a); I.glow(0.2, 0.1, 0.09, 0.25, 0.42, 0, 0xffc65a); I.box(0, 0.06, 0.16, 0.9, 0.1, 0.12, 0x3a2416, false);
    I.solid(-1.1, 0, 1.1, 0.45, 1.25);
  });
}
/** cornice dorata attorno a un quadro (y: il bordo basso) */
export function border(I: Interior, x: number, y: number, z: number, w: number, h: number, r: number, c: number, t: number) {
  const l = I.level; I.level = 0;
  I.unit(x, z, r, () => { for (const s of [-1, 1]) I.box((s * (w + t)) / 2, y - t, 0, t, h + 2 * t, 0.05, c, false); for (const q of [y - t, y + h]) I.box(0, q, 0, w + t, t, 0.05, c, false); });
  I.level = l;
}
/** soffitto dipinto: balaustra in prospettiva, cielo con nuvole e carro del sole */
export function fresco(g: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, rnd: Rnd) {
  g.save(); g.translate(X, Y); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  g.fillStyle = '#c9b68e'; g.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, oval = (k: number) => { g.beginPath(); g.ellipse(cx, cy, W * k, H * k, 0, 0, 7); };
  // finte architetture: raggi verso il centro
  for (let i = 0; i < 44; i++) { const a = (i / 44) * PI * 2, x = Math.cos(a), y = Math.sin(a); g.strokeStyle = i % 2 ? '#e8dcc0' : '#9c8458'; g.lineWidth = i % 2 ? 26 : 12; g.beginPath(); g.moveTo(cx + x * W * 0.8, cy + y * H * 0.8); g.lineTo(cx + x * W * 0.4, cy + y * H * 0.4); g.stroke(); }
  for (const [k, c, w] of [[0.49, '#7d6538', 10], [0.475, '#efe3c6', 22], [0.45, '#a68c58', 8], [0.425, '#efe3c6', 18], [0.41, '#6f5830', 8]] as const) { oval(k); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
  oval(0.405); g.save(); g.clip();
  const sky = g.createRadialGradient(cx, cy * 0.9, 20, cx, cy, H * 0.42); sky.addColorStop(0, '#fff3c9'); sky.addColorStop(0.22, '#f7d9a0'); sky.addColorStop(0.5, '#9fc0d6'); sky.addColorStop(1, '#5b87b3'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { const a = (i / 26) * PI * 2; g.strokeStyle = 'rgba(255,236,178,.2)'; g.lineWidth = 16; g.beginPath(); g.moveTo(cx, cy * 0.9); g.lineTo(cx + Math.cos(a) * 520, cy * 0.9 + Math.sin(a) * 520); g.stroke(); }
  // nuvole: batuffoli con l'ombra sotto
  for (let i = 0; i < 34; i++) {
    const a = rnd() * 7, q = 0.17 + rnd() * 0.24, x = cx + Math.cos(a) * W * q, y = cy + Math.sin(a) * H * q, s = 26 + rnd() * 46;
    for (const [c, dy] of [['rgba(150,128,132,.5)', 0.35], ['rgba(250,240,224,.85)', 0], ['rgba(255,252,244,.8)', -0.28]] as const) for (let k = 0; k < 7; k++) { g.fillStyle = c; g.beginPath(); g.arc(x + (k - 3) * s * 0.42, y + dy * s + Math.sin(k * 2.4 + i) * s * 0.22, s * (0.55 + 0.3 * Math.sin(k * 1.7 + i)), 0, 7); g.fill(); }
  }
  // figure fra le nuvole: mantelli mossi dal vento
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + 0.3, x = cx + Math.cos(a) * W * 0.27, y = cy + Math.sin(a) * H * 0.29, s = 34 + rnd() * 14, col = ['#b8433c', '#3f6a9c', '#d39a3a', '#6a7f4c', '#c9768a'][i % 5];
    g.save(); g.translate(x, y); g.rotate(a + PI / 2 + (rnd() - 0.5) * 0.7);
    g.fillStyle = col; g.beginPath(); g.moveTo(-s * 0.3, -s * 0.5); g.bezierCurveTo(-s * 1.2, 0, -s * 1.4, s, -s * 0.5, s * 1.3); g.bezierCurveTo(s * 0.2, s * 0.9, s * 0.9, s * 1.2, s * 0.35, -s * 0.4); g.fill();
    g.fillStyle = '#dcb08c'; g.beginPath(); g.ellipse(0, -s * 0.25, s * 0.28, s * 0.5, 0.1, 0, 7); g.fill(); g.beginPath(); g.arc(s * 0.02, -s * 0.95, s * 0.2, 0, 7); g.fill(); g.strokeStyle = '#dcb08c'; g.lineWidth = s * 0.15; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 0.2, -s * 0.5); g.quadraticCurveTo(-s * 0.8, -s * 0.7, -s * 0.9, -s * 1.2); g.moveTo(s * 0.2, -s * 0.5); g.quadraticCurveTo(s * 0.7, -s * 0.3, s * 0.9, -s * 0.6); g.stroke();
    g.fillStyle = '#5a3a22'; g.beginPath(); g.arc(s * 0.02, -s * 1.02, s * 0.2, PI, 0); g.fill(); g.restore();
  }
  g.fillStyle = '#ffe9a6'; g.beginPath(); g.arc(cx, cy * 0.9, 46, 0, 7); g.fill(); g.restore();
  // angoli: conchiglie e festoni
  for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) for (let k = 5; k > 0; k--) { g.fillStyle = k % 2 ? '#d9c08a' : '#8c7242'; g.beginPath(); g.arc(x, y, k * 34, 0, 7); g.fill(); }
  g.strokeStyle = '#8c7242'; g.lineWidth = 18; g.strokeRect(0, 0, W, H); g.restore();
}
/** veduta: cielo, alberi, acqua e una villa sul Naviglio */
export function landscape(g: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, k: number, rnd: Rnd) {
  g.save(); g.translate(X, Y); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  const hz = H * 0.56, dusk = k % 3 === 1, sky = g.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, dusk ? '#6f7a9c' : '#7fa3c0'); sky.addColorStop(1, dusk ? '#f0b98a' : '#efe3c6'); g.fillStyle = sky; g.fillRect(0, 0, W, hz);
  for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,246,228,.35)'; g.beginPath(); g.ellipse(rnd() * W, rnd() * hz * 0.6, 40 + rnd() * 90, 10 + rnd() * 16, 0, 0, 7); g.fill(); }
  const far = (c: string, y: number, a: number) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, hz); for (let x = 0; x <= W; x += 14) g.lineTo(x, y - Math.abs(Math.sin(x * 0.013 + k * 2) + Math.sin(x * 0.037 + k)) * a); g.lineTo(W, hz); g.fill(); };
  far('#8a9a8c', hz - 10, 22); far('#5f7550', hz - 2, 16);
  const wat = g.createLinearGradient(0, hz, 0, H); wat.addColorStop(0, dusk ? '#c99a80' : '#9fb6ac'); wat.addColorStop(1, '#4c6a62'); g.fillStyle = wat; g.fillRect(0, hz, W, H - hz);
  // villa col frontone, e il suo riflesso
  const vx = W * (0.3 + (k % 4) * 0.13), vw = H * 0.62, vh = H * 0.27;
  for (const s of [1, -1]) { g.save(); g.translate(vx, hz); g.scale(1, s); g.globalAlpha = s > 0 ? 1 : 0.28; g.fillStyle = '#eadfc4'; g.fillRect(-vw / 2, -vh, vw, vh); g.fillStyle = '#a5573c'; g.beginPath(); g.moveTo(-vw / 2 - 5, -vh); g.lineTo(-vw * 0.36, -vh * 1.3); g.lineTo(vw * 0.36, -vh * 1.3); g.lineTo(vw / 2 + 5, -vh); g.fill(); g.fillStyle = '#f4ecd6'; g.beginPath(); g.moveTo(-vw * 0.16, -vh); g.lineTo(0, -vh * 1.45); g.lineTo(vw * 0.16, -vh); g.fill(); g.fillStyle = '#4f5a50'; for (let i = 0; i < 7; i++) for (const y of [0.82, 0.42]) g.fillRect(-vw * 0.44 + i * vw * 0.137, -vh * y, vw * 0.05, vh * 0.24); g.restore(); }
  // barca
  const bx = W * (0.72 - (k % 3) * 0.2), by = hz + H * 0.2; g.fillStyle = '#4a3020'; g.beginPath(); g.moveTo(bx - 60, by); g.quadraticCurveTo(bx, by + 34, bx + 66, by - 4); g.lineTo(bx + 50, by + 2); g.lineTo(bx - 50, by + 4); g.fill(); g.fillStyle = k % 2 ? '#9c3b30' : '#3f5a7a'; g.fillRect(bx - 24, by - 20, 44, 20); g.fillStyle = '#2c1f16'; g.fillRect(bx + 34, by - 42, 5, 42); g.beginPath(); g.arc(bx + 36, by - 46, 6, 0, 7); g.fill();
  // alberi davanti
  for (const s of [0, 1]) { const tx = s ? W * 0.95 : W * 0.04; g.fillStyle = '#3a2a1c'; g.fillRect(tx - 7, hz - H * 0.3, 14, H * 0.6); for (let i = 0; i < 22; i++) { g.fillStyle = ['#3f5a30', '#547040', '#2f4626'][i % 3]; g.beginPath(); g.arc(tx + (rnd() - 0.5) * W * 0.17, hz - H * 0.3 - rnd() * H * 0.24, 14 + rnd() * 22, 0, 7); g.fill(); } }
  g.fillStyle = '#46542e'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.86); g.bezierCurveTo(W * 0.3, H * 0.8, W * 0.5, H * 0.97, W, H * 0.88); g.lineTo(W, H); g.fill();
  g.fillStyle = 'rgba(96,66,28,.12)'; g.fillRect(0, 0, W, H); g.restore();
}

// ---------- Galleria Serenissima: due piani di negozi, scale mobili, bar in mezzo ----------
const SHOPWIN: Record<string, number> = { vestiti: TILE.V_CLOTH, gioielleria: TILE.V_JEWEL, armeria: TILE.V_GUNS, parrucchiere: TILE.V_HAIR, negozio: TILE.V_GOODS, alimentari: TILE.V_FOOD };
function galleria(I: Interior, shop: ShopDoor, _n: string, rnd: Rnd) {
  const Y2 = 4.6, H = 9.8, hw = 9.5, hd = 25, V = 6, E = 21, TRIM = 0x8a2f3c, STEEL = 0x9aa1a8;
  open(I, shop, 19, 50, H, { wall: '#efece4', floor: 'gres', tint: '#f3eee4', light: 0xfff4e0 }, { hemi: 1.45, sun: 1.0, lamp: 60, reach: 32 });
  // tetto di vetro
  for (let z = -22.5; z <= 22.5; z += 5) for (const x of [-2.6, 2.6]) I.glow(x, H - 0.03, z, 4.6, 4.4, 0, I.daylight, true);
  for (let z = -25; z <= 25; z += 5) I.box(0, H - 0.35, z, 11, 0.3, 0.16, 0xf2f2ee, false); for (const x of [-5.2, 0, 5.2]) I.box(x, H - 0.28, 0, 0.12, 0.22, 50, 0xf2f2ee, false);
  // piano di sopra: due passerelle, le teste e il ponte in mezzo
  const U = 0xf2efe8;
  for (const s of [-1, 1]) { I.deck(Math.min(s * V, s * hw), -hd, Math.max(s * V, s * hw), hd, Y2, U); I.deck(-V, s > 0 ? E : -hd, V, s > 0 ? hd : -E, Y2, U); }
  I.deck(-V, -2, V, 2, Y2, U);
  const R = { color: STEEL, glass: true };
  for (const s of [-1, 1]) { I.rail(s * V, -E, s * V, -2, Y2, R); I.rail(s * V, 2, s * V, E, Y2, R); I.rail(-V, s * E, V, s * E, Y2, R); for (const [a, b] of [[-E, -2], [2, E]]) I.box(s * V, Y2 - 0.42, (a + b) / 2, 0.12, 0.42, b - a, TRIM, false); I.box(0, Y2 - 0.42, s * E, 12, 0.42, 0.12, TRIM, false); I.box(0, Y2 - 0.42, s * 2, 12, 0.42, 0.12, TRIM, false); }
  I.rail(-V, -2, V, -2, Y2, R); for (const [a, b] of [[-V, -2.7], [-1.1, 1.1], [2.7, V]]) I.rail(a, 2, b, 2, Y2, R);
  for (const s of [-1, 1]) for (const z of [-14.4, -7.2, 7.2, 14.4]) I.post(s * 6.2, 0, z, 0.24, Y2 - 0.26, 0xe6e2d8);
  // scale mobili: una sale, una scende
  for (const [x, dir] of [[-1.9, 1], [1.9, -1]] as const) escalator(I, x - 0.7, 2, x + 0.7, 13, Y2, dir);
  for (const s of [-1, 1]) for (let z = -23.5; z < 25; z += 3.9) { I.glow(s * 7.8, Y2 - 0.28, z, 0.5, 0.5, 0, 0xfff6e4, true); I.glow(s * 7.8, H - 0.03, z, 0.5, 0.5, 0, 0xfff6e4, true); }

  // negozi veri del centro: dodici sotto, dodici sopra
  const all = shopDoors(shop.b).filter((d) => d.shop.t !== 'galleria'), win: THREE.BufferGeometry[] = [], { c, g } = sheet(2048, 1024), P: Print[] = [];
  I.inside = all.slice(0, 24);
  const COL = ['#26242a', '#7a3a1e', '#1f4b5c', '#5c2438', '#3d4a24', '#2a3550', '#8a2f3c', '#f2efe8'];
  const pane = (tile: number, x: number, y: number, z: number, w: number, h: number, r: number, u0 = 0, u1 = 1) => { const q = new THREE.PlaneGeometry(w, h), t = tileUV(tile), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, t[0] + (t[2] - t[0]) * (u0 + uv.getX(i) * (u1 - u0)), t[1] + (t[3] - t[1]) * uv.getY(i)); win.push(q.rotateY(r).translate(x, y + h / 2, z)); };
  for (let i = 0; i < 24; i++) {
    const s = i % 2 ? 1 : -1, up = i >= 12, z = 18 - Math.floor((i % 12) / 2) * 7.2, y = up ? Y2 : 0, r = s > 0 ? WEST : EAST, x = s * (hw - 0.02), d = I.inside[i], tc = COL[(i * 5 + 2) % 8], dark = tc !== '#f2efe8', tn = parseInt(tc.slice(1), 16);
    I.unit(x, z, r, () => {
      for (const q of [-1, 1]) I.box(q * 3.35, y, 0.12, 0.4, 3.6, 0.28, 0xd8d2c6, false);
      I.box(0, y + 2.75, 0.14, 6.3, 0.85, 0.3, tn, false); I.box(0, y, 0.1, 6.3, 0.25, 0.22, tn, false); I.box(0, y + 0.0, 0.16, 1.5, 0.27, 0.36, 0xc9c4b8, false);
      for (const q of [-0.78, 0.78]) I.box(q, y + 0.25, 0.1, 0.08, 2.5, 0.16, tn, false); for (const q of [-1.98, 1.98]) I.box(q, y + 0.25, 0.09, 0.05, 2.5, 0.1, 0x9aa1a8, false);
    });
    const tile = d ? SHOPWIN[d.shop.t] ?? TILE.V_GOODS : TILE.SHUTTER;
    for (const q of [-1, 1]) pane(tile, x - s * 0.04, y + 0.25, z + q * 1.98, 2.35, 2.5, r); pane(d ? TILE.GDOOR : TILE.SHUTTER, x - s * 0.05, y + 0.05, z, 1.5, 2.6, r);
    const px: Px = [(i % 4) * 512, Math.floor(i / 4) * 120, 508, 116]; g.fillStyle = tc; g.fillRect(...px); write(g, d ? d.shop.n.toUpperCase() || 'ARMERIA' : 'PROSSIMA APERTURA', px[0] + 254, px[1] + 60, 470, 74, dark ? '#fbf6ea' : '#7a1f2b', ['Georgia, serif', 'system-ui, sans-serif', '"Trebuchet MS", sans-serif'][i % 3], 700);
    P.push({ px, x: x - s * 0.31, y: y + 2.8, z, w: 3.3, h: 0.75, r });
    if (d) I.points.push({ id: 'negozio' as const, x: s * 8.35, z, y, label: 'Entra', i });
  }
  // insegne grandi, pubblicità
  g.fillStyle = '#8a2f3c'; g.fillRect(0, 730, 1400, 140); write(g, 'GALLERIA SERENISSIMA', 700, 802, 1340, 110, '#fbf3dc', 'Georgia, serif', 700);
  ['SALDI', 'NUOVA STAGIONE', 'CINEMA'].forEach((t, i) => { const x = 1410 + i * 212; g.fillStyle = ['#c8313a', '#1f4b5c', '#26242a'][i]; g.fillRect(x, 730, 206, 290); g.fillStyle = 'rgba(255,255,255,.12)'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + 103, 900, 110 - k * 22, 0, 7); g.fill(); } write(g, t, x + 103, 790, 180, 50, '#ffffff'); write(g, ['-50%', 'SHOP', '2×1'][i], x + 103, 900, 180, 70, '#ffe08a'); });
  g.fillStyle = '#1f2a36'; g.fillRect(0, 880, 700, 140); write(g, 'BAR DEL CENTRO', 350, 952, 640, 84, '#ffd9a0');
  for (const s of [-1, 1]) { P.push({ px: [0, 730, 1400, 140], x: 0, y: Y2 + 3.6, z: s * 24.95, w: 8, h: 0.8, r: s > 0 ? NORTH : 0 }); for (const q of [-1, 1]) P.push({ px: [1410 + (q > 0 ? 212 : 0), 730, 206, 290], x: q * 4, y: Y2 + 0.9, z: s * 24.95, w: 1.7, h: 2.4, r: s > 0 ? NORTH : 0 }); }
  for (const r of [0, PI]) for (const x of [-3.6, 3.6]) P.push({ px: [1410 + (x > 0 ? 424 : 0), 730, 206, 290], x, y: 5.6, z: 15 + (r ? -0.02 : 0.02), w: 1.5, h: 2.1, r }); for (const x of [-3.6, 3.6]) I.box(x, 7.7, 15, 0.02, 2, 0.02, 0x888888, false);
  // bar in mezzo: banco ovale, barista, tavolini
  I.box(0, 0, -10.6, 4.4, 1.05, 0.6, 0x5a3a28); I.box(0, 0, -13.4, 4.4, 1.05, 0.6, 0x5a3a28); for (const s of [-1, 1]) I.box(s * 1.95, 0, -12, 0.5, 1.05, 2.2, 0x5a3a28);
  for (const z of [-10.6, -13.4]) I.box(0, 1.05, z, 4.6, 0.05, 0.75, 0xece6da, false); for (const s of [-1, 1]) I.box(s * 1.95, 1.05, -12, 0.65, 0.05, 2.1, 0xece6da, false);
  for (const s of [-1, 1]) for (const z of [-10.6, -13.4]) I.box(s * 2.1, 1.1, z, 0.08, 1.75, 0.08, STEEL, false); I.box(0, 2.85, -12, 5, 0.4, 3.6, 0x1f2a36, false); I.glow(0, 2.84, -12, 3.4, 1.6, 0, 0xffe6bc, true);
  for (const r of [0, PI]) P.push({ px: [0, 880, 700, 140], x: 0, y: 2.87, z: r ? -13.82 : -10.18, w: 1.9, h: 0.38, r });
  I.f('kitchenCoffeeMachine', -1, -13.35, 0, { y: 1.1 }); I.f('croissant', -0.6, -10.6, 0.4, { y: 1.1 }); I.f('carrot_cake', 0.1, -10.6, 0, { y: 1.1 }); I.f('strawberry_chocolate_cake', 0.8, -10.6, 0, { y: 1.1 }); I.f('wine_bottles_01', 1, -13.4, 0, { y: 1.1 });
  for (const [x, z] of [[-3.9, -8.2], [0, -7.6], [3.9, -8.2], [-3.9, -16.2], [0, -16.8], [3.9, -16.2]]) { const b = I.f('round_wooden_table_02', x, z); if (rnd() < 0.7) I.f('tea_set_01', x, z, rnd() * 6, { y: b.max.y }); for (const s of [-1, 1]) I.f('chairModernCushion', x + s * 0.85, z, s > 0 ? WEST : EAST); }
  // fontana, panchine, piante, totem
  I.post(0, 0, 18, 1.7, 0.45, 0xd8d2c6, true, 1.7, 24); I.tint(new THREE.CylinderGeometry(1.5, 1.5, 0.02, 24).translate(0, 0.46, 18), 0x6fa8b8); I.post(0, 0.45, 18, 0.25, 0.7, 0xd8d2c6, false, 0.18); I.post(0, 1.15, 18, 0.2, 0.12, 0xd8d2c6, false, 0.8, 20); I.tint(new THREE.CylinderGeometry(0.72, 0.72, 0.02, 20).translate(0, 1.28, 18), 0x8fc4d0); I.tint(new THREE.SphereGeometry(0.16, 12, 8).translate(0, 1.4, 18), 0xbfe0e6); I.solid(-1.6, 16.4, 1.6, 19.6, 1.3);
  for (const s of [-1, 1]) { for (const z of [16, 6.5, -20]) { bench(I, s * 4.6, z, EAST, 1.9); I.box(s * 4.6, 0, z + 1.5, 0.7, 0.6, 0.7, 0xe9e5db); I.f('potted_plant_04', s * 4.6, z + 1.5, 0, { y: 0.6 }); } I.f('trashcan', s * 5.6, 11); }
  I.box(-3.4, 0, 21.6, 0.9, 2, 0.16, 0x23262a); I.glow(-3.4, 0.5, 21.7, 0.76, 1.3, 0, 0x3a8fb0); I.glow(-3.4, 0.5, 21.5, 0.76, 1.3, PI, 0x3a8fb0);
  I.level = Y2; for (const s of [-1, 1]) for (const z of [-23.4, 23.4]) { bench(I, s * 2, z, 0, 1.8); I.f('pottedPlant', s * 4.2, z); } I.level = 0;
  const m = I.own(new THREE.Mesh(mergeGeometries(win)!, new THREE.MeshBasicMaterial({ map: I.mats.facade.map }))); win.forEach((q) => q.dispose()); void m;
  I.prints(c, P);
  // seconda uscita a nord: l'altro portale
  I.box(0, 0, -24.97, 3.6, 2.9, 0.05, 0x2a2d31, false); I.glow(0, 0.05, -24.94, 3.3, 2.7, 0, I.daylight); for (const x of [-1.65, 0, 1.65]) I.box(x, 0, -24.9, 0.07, 2.8, 0.08, STEEL, false);
  I.keepClear(-1.6, -25, 1.6, -22);
  const other = (p: (typeof MALL)[number]) => shopDoors(shop.b).find((d) => d.shop.t === 'galleria' && Math.hypot(d.x - p.x, d.z - p.z) < 3) ?? shop;
  I.exits = [{ at: I.door, out: other(MALL[0]) }, { at: (I.door2 = new THREE.Vector3(0, 0, -hd + 0.6)), out: other(MALL[1]) }];
  I.staff = [{ x: 0.2, z: -11.6, heading: SOUTH, look: 'commessa' }, { x: -6.9, z: 10, y: Y2, heading: -0.5, pose: 'Idle_Talking_Loop' }, { x: -7.4, z: 11, y: Y2, heading: 2.4 }, { x: 5.1, z: 16, heading: WEST, pose: 'Sitting_Idle_Loop' }, { x: 7.2, z: -9, y: Y2, heading: EAST }];
  I.crowd = 7;
}
/** scala mobile lungo z: in basso a z1, in alto a z0; dir 1 sale. Gli scalini girano e portano chi ci sta sopra */
function escalator(I: Interior, x0: number, z0: number, x1: number, z1: number, Y: number, dir: 1 | -1) {
  I.stairs(x0, z0, x1, z1, 0, Y, 2, -1, { steps: false, rail: 0x2a2d31 });
  const L = z1 - z0, n = 34, m = I.own(new THREE.InstancedMesh(new THREE.BoxGeometry(x1 - x0 - 0.06, Y / n + 0.02, L / n + 0.02), new THREE.MeshStandardMaterial({ color: 0x5b6167, roughness: 0.5, metalness: 0.5 }), n)), M = new THREE.Matrix4(), SPEED = 0.55 / L;
  m.frustumCulled = false;
  // fianchi d'acciaio e sotto
  for (const x of [x0 - 0.06, x1 + 0.06]) { const s = new THREE.BoxGeometry(0.1, 0.5, Math.hypot(L, Y)).rotateX(Math.atan2(Y, L)).translate(x, Y / 2 + 0.02, (z0 + z1) / 2); I.tint(s, 0xb9bfc4); }
  I.tint(new THREE.BoxGeometry(x1 - x0, 0.1, Math.hypot(L, Y)).rotateX(Math.atan2(Y, L)).translate((x0 + x1) / 2, Y / 2 - 0.32, (z0 + z1) / 2), 0x83898e);
  let t = 0;
  const set = () => { for (let i = 0; i < n; i++) { const k = (i + t) % n / n; m.setMatrixAt(i, M.makeTranslation((x0 + x1) / 2, k * Y - Y / n / 2, z1 - k * L - L / n / 2)); } m.instanceMatrix.needsUpdate = true; };
  set();
  I.ticks.push((dt, s) => {
    t = (t + dir * dt * SPEED * n + n) % n; set();
    const p = s.pos;
    if (p.x > x0 && p.x < x1 && p.z > z0 - 0.1 && p.z < z1 && s.floor > 0.02 && s.floor < Y - 0.01) p.z -= dir * dt * 0.55;
  });
}

export const ROOMS: Record<string, (I: Interior, shop: ShopDoor, name: string, rnd: Rnd) => void> = { caserma, supermercato, capannone, villa, galleria, municipio, chiesa, salute, fabbrica };
