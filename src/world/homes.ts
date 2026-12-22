// Interni degli immobili comprati (estate.ts): bilocale, casa, attico, villa e garage. Pochi interni, usati da più case.
// Pezzi di interior.ts; porta a sud, si entra guardando a nord, mai allo specchio. In casa non c'è nessuno (`kind: 'home'`).
import type { Interior, Rnd, Theme } from './interior';
import type { ShopDoor } from './chunks';
import { windowAt, rug, fireplace } from './rooms';
import { estateById, type Room } from './estate';

const PI = Math.PI, SOUTH = 0, EAST = PI / 2, NORTH = PI, WEST = -PI / 2;

function start(I: Interior, shop: ShopDoor, w: number, d: number, h: number, th: Partial<Theme>, wood: string | null, carpet: string | null) {
  I.reset(w, d, h, h - 0.35);
  I.kind = 'home';
  I.recolor(null, wood, carpet);
  I.shell(shop, { wall: '#e9e1d3', low: null, floor: 'parquet', tint: '#ffffff', accent: '', light: 0xffe2b8, ...th }, false);
  I.keepClear(-1.2, d / 2 - 2, 1.2, d / 2);
}
/** cucina lungo la parete ovest, da z verso sud, col frigo in cima */
function kitchen(I: Interior, z: number, names: string[]) {
  const hw = I.w / 2, F = I.size('kitchenFridge'), fr = I.f('kitchenFridge', -hw + F.z / 2, z + F.x / 2, EAST);
  const k = I.run(names, -hw + I.size('kitchenCabinet').z / 2, fr.max.z, EAST), top = k[0].max.y;
  I.f('kitchenMicrowave', -hw + 0.3, (k[0].min.z + k[0].max.z) / 2, EAST, { y: top });
  I.f('kitchenCoffeeMachine', -hw + 0.25, k[k.length - 1].max.z - 0.4, EAST, { y: top });
  k.forEach((b, i) => { if (!/Stove/.test(names[i])) I.f('kitchenCabinetUpper', -hw + I.size('kitchenCabinetUpper').z / 2, (b.min.z + b.max.z) / 2, EAST, { y: 1.5 }); });
  I.point('frigo', fr.max.x + 0.55, (fr.min.z + fr.max.z) / 2, 'Frigo');
}
/** letto con la testata a nord, comodini, e il posto dove ci si sveglia (a ovest del letto) */
function bed(I: Interior, x: number, z0: number, model = 'bedDouble') {
  const s = I.size(model), b = I.f(model, x, z0 + s.z / 2, SOUTH), st = I.size('sideTableDrawers');
  for (const q of [-1, 1]) { const t = I.f('sideTableDrawers', x + q * (s.x / 2 + st.x / 2 + 0.05), z0 + st.z / 2 + 0.02, SOUTH); I.f('lampRoundTable', x + q * (s.x / 2 + st.x / 2 + 0.05), z0 + 0.25, 0, { y: t.max.y }); }
  I.point('letto', b.min.x - 0.5, b.max.z - 0.7, 'Letto');
  I.bedSpot = { x: b.min.x - 0.55, z: b.max.z - 0.2, heading: EAST };
  return b;
}
function wardrobe(I: Interior, x: number, z: number, r: number) {
  I.f('bookcaseClosedWide', x, z, r);
  I.point('armadio', x + Math.sin(r) * 0.8, z + Math.cos(r) * 0.8, 'Armadio');
}
function cigarettes(I: Interior, x: number, z: number, y: number, px: number, pz: number) {
  I.box(x, y, z, 0.09, 0.03, 0.055, 0xd23b2f, false); I.box(x - 0.3, y, z + 0.1, 0.18, 0.02, 0.18, 0x9aa1a8, false);
  I.point('sigarette', px, pz, 'Sigarette');
}
/** quadro astratto a campiture */
function canvasArt(I: Interior, x: number, y: number, z: number, r: number, w: number, h: number, c: number[]) {
  I.unit(x, z, r, () => { I.box(0, y, 0.02, w, h, 0.04, 0x1c1c20, false); I.box(0, y + 0.05, 0.045, w - 0.1, h - 0.1, 0.01, c[0], false); I.box(-w * 0.16, y + h * 0.18, 0.055, w * 0.36, h * 0.5, 0.01, c[1], false); I.box(w * 0.22, y + h * 0.4, 0.06, w * 0.24, h * 0.38, 0.01, c[2], false); });
}

const TONES: [string, string | null, string, string][] = [['#dfe5dc', null, '#8a5a34', '#2f5d62'], ['#f1e8da', '#a5604a', '#b98552', '#8c2f39'], ['#e6dfd2', null, '#5b3a26', '#c98b2b']];

/** una stanza e mezza: cucina, tavolo, divano e letto dietro un mezzo muro */
function bilocale(I: Interior, shop: ShopDoor, rnd: Rnd) {
  const [wall, low, wood, cloth] = TONES[Math.floor(rnd() * TONES.length)];
  start(I, shop, 8.4, 10.4, 3, { wall, low }, wood, cloth);
  const hw = 4.2, hd = 5.2;
  I.wall(-0.6, -hd, -0.6, -1.5, { color: wall, low }); I.wall(-0.6, -1.5, hw, -1.5, { color: wall, low, doors: [[0.4, 1.2, 2.2]] });
  bed(I, 2.4, -hd + 0.02); wardrobe(I, hw - 0.25, -2.45, WEST);
  windowAt(I, 2.4, 1.15, -hd + 0.02, SOUTH, 1.3, 1.3, { curtain: 0xc9b48a });
  kitchen(I, -hd + 0.05, ['kitchenCabinet', 'kitchenSink', 'kitchenStove', 'kitchenCabinetDrawer']);
  const t = I.f('table', -2.2, 1.1); I.f('chair', -2.2, 0.35, SOUTH); I.f('chair', -2.2, 1.85, NORTH); cigarettes(I, -2, 1, t.max.y, -0.9, 1.1);
  I.f('rugRectangle', 2, 1.7, 0, { solid: false }); const tv = I.f('cabinetTelevision', 2, -1.1, SOUTH); I.f('televisionModern', 2, -1.1, SOUTH, { y: tv.max.y });
  I.f('tableCoffee', 2, 1.5); I.f('loungeSofa', 2, 2.9, NORTH);
  windowAt(I, hw - 0.02, 1, 1.6, WEST, 1.4, 1.4, { curtain: 0xc9b48a }); canvasArt(I, -hw + 0.02, 1.4, 2.6, EAST, 1.2, 0.8, [0xe8dcc0, 0x2f5d62, 0xc8663a]);
  I.f('coatRackStanding', -hw + 0.4, hd - 0.5); I.f('bookcaseOpen', -hw + 0.27, 3.4, EAST); I.f('pottedPlant', hw - 0.45, hd - 0.5);
  for (const [x, z] of [[-2.2, 1.1], [2, 1.6], [2.2, -3.4], [-2.4, -3.2]]) I.f('lampSquareCeiling', x, z, 0, { y: I.h - I.size('lampSquareCeiling').y });
}

/** casa su un piano: soggiorno e cucina davanti, camera, bagno e studio dietro */
function casa(I: Interior, shop: ShopDoor) {
  const W1 = '#efe6d6', B = '#cfdcd6';
  start(I, shop, 12, 12.6, 3.1, { wall: W1, floor: 'parquet', tint: '#e6d2b8' }, '#8a5a34', '#2f5d62');
  const hw = 6, hd = 6.3;
  I.wall(-hw, -1, hw, -1, { color: W1, doors: [[-4, 1.1], [-0.6, 1.1], [3.6, 1.2]] });
  I.wall(-2.2, -hd, -2.2, -1, { color: B }); I.wall(1, -hd, 1, -1, { color: W1 });
  // studio
  const ds = I.f('desk', -4.1, -5.8, SOUTH); I.f('computerScreen', -4.1, -5.95, SOUTH, { y: ds.max.y }); I.f('chairDesk', -4.1, -4.7, NORTH); I.f('bookcaseOpen', -hw + 0.27, -3.6, EAST); I.f('bookcaseOpen', -hw + 0.27, -2.75, EAST);
  windowAt(I, -hw + 0.02, 1.1, -5, EAST, 1.1, 1.3, { curtain: 0x7f9aa0 });
  // bagno: vasca, lavandino, tazza
  I.box(-0.6, 0, -5.85, 2.9, 0.06, 0.85, 0xdfe5e8); I.box(-0.6, 0.06, -5.85, 2.9, 0.5, 0.85, 0xf6f8f9); I.box(-0.6, 0.57, -5.85, 2.6, 0.01, 0.6, 0xa9cdd8, false);
  I.box(-1.9, 0, -3.6, 0.45, 0.8, 0.6, 0xf6f8f9); I.f('bathroomMirror', -2.0, -3.6, EAST, { y: 1.2 }); I.box(0.62, 0, -3.8, 0.6, 0.4, 0.4, 0xf6f8f9); I.box(0.84, 0.4, -3.8, 0.16, 0.42, 0.42, 0xf6f8f9, false); I.f('washer', 0.55, -2.4, WEST);
  // camera
  bed(I, 3.7, -hd + 0.02); wardrobe(I, hw - 0.25, -2.6, WEST); I.f('rugRounded', 3.7, -3.2, 0, { solid: false });
  windowAt(I, hw - 0.02, 1.1, -4.7, WEST, 1.3, 1.3, { curtain: 0x8a5a4a }); canvasArt(I, 1.09, 1.4, -3, EAST, 1.1, 0.8, [0xe9dcc6, 0x8c2f39, 0xd8a13a]);
  // soggiorno
  kitchen(I, -0.85, ['kitchenCabinet', 'kitchenSink', 'kitchenStove', 'kitchenCabinetDrawer', 'kitchenCabinet']);
  const t = I.f('tableCrossCloth', -2.4, 2.4); for (const z of [1.65, 3.15]) for (const x of [-2.85, -1.95]) I.f('chairCushion', x, z, z < 2 ? SOUTH : NORTH); cigarettes(I, -2.3, 2.4, t.max.y, -1, 2.4);
  I.f('rugRectangle', 3.4, 2.4, EAST, { solid: false }); const tv = I.f('cabinetTelevision', hw - 0.3, 2.4, WEST); I.f('televisionModern', hw - 0.3, 2.4, WEST, { y: tv.max.y }); I.f('tableCoffee', 3.6, 2.4, EAST); I.f('loungeSofa', 1.9, 2.4, EAST); I.f('loungeChair', 3.6, 4.4, NORTH);
  windowAt(I, hw - 0.02, 1, 4.6, WEST, 1.2, 1.4, { curtain: 0xc9b48a }); windowAt(I, 3.4, 1, hd - 0.02, NORTH, 1.6, 1.4, { curtain: 0xc9b48a }); canvasArt(I, 1.9, 1.4, -0.91, SOUTH, 1.4, 0.9, [0x24304a, 0xe8b25a, 0xc8d6d0]);
  I.f('coatRackStanding', -1.7, hd - 0.4); I.f('pottedPlant', hw - 0.45, hd - 0.5); I.f('wall_clock', -0.9, hd - 0.02, NORTH, { y: 2.55 });
  for (const [x, z] of [[-2.4, 2.4], [3.4, 2.4], [3.7, -3.6], [-0.6, -3.6], [-4.1, -3.6]]) I.f('lampSquareCeiling', x, z, 0, { y: I.h - I.size('lampSquareCeiling').y });
}

/** attico: un ambiente solo, vetrate a nord con la città sotto, isola della cucina, zona notte dietro una quinta */
function attico(I: Interior, shop: ShopDoor, rnd: Rnd) {
  start(I, shop, 15, 13, 3.6, { wall: '#d9dadc', floor: 'parquet', tint: '#9a7f6c', light: 0xfff0dc }, '#3a3d42', '#34456b');
  const hw = 7.5, hd = 6.5, night = I.daylight < 0x808080;
  // vetrata: cielo, palazzi in controluce, montanti
  I.glow(0, 0.25, -hd + 0.015, 14.4, 3.1, 0, I.daylight);
  for (let x = -7.1; x < 7.1;) {
    const w = 0.5 + rnd() * 0.9, h = 0.4 + rnd() * 1.1; if (x + w > 7.2) break;
    I.glow(x + w / 2, 0.25, -hd + 0.02 + rnd() * 0.01, w, h, 0, night ? 0x0c1220 : 0x9db0bd);
    if (night) for (let k = 0; k < 5; k++) if (rnd() < 0.7) I.glow(x + w * (0.15 + rnd() * 0.65), 0.3 + rnd() * (h - 0.2), -hd + 0.035, 0.05, 0.07, 0, 0xffd28a);
    x += w + rnd() * 0.12;
  }
  for (let i = 0; i <= 6; i++) I.box(-7.2 + i * 2.4, 0.2, -hd + 0.06, 0.07, 3.2, 0.08, 0x202226, false);
  I.box(0, 0, -hd + 0.08, 14.5, 0.25, 0.16, 0x202226, false); I.box(0, 3.36, -hd + 0.06, 14.5, 0.1, 0.1, 0x202226, false);
  // zona notte a ovest, dietro una quinta di legno
  I.wall(-2.6, -hd + 1.9, -2.6, -0.4, { h: 2.4, th: 0.14, color: '#6b4a34' });
  bed(I, -5, -hd + 0.35, 'bedDouble'); wardrobe(I, -hw + 0.25, -1.2, EAST); I.f('rugRectangle', -5, -2.9, 0, { solid: false }); I.f('loungeDesignChair', -3.6, -1.1, WEST);
  // soggiorno
  I.f('rugRectangle', 2.4, -2.7, 0, { solid: false, scale: 1.3 }); I.f('loungeDesignSofa', 2.4, -1, NORTH); I.f('loungeDesignChair', 5, -2.6, WEST); I.f('loungeDesignChair', -0.4, -2.6, EAST); I.f('tableCoffeeGlass', 2.4, -2.7);
  const tv = I.f('cabinetTelevision', 2.4, -hd + 0.75, SOUTH); I.f('televisionModern', 2.4, -hd + 0.75, SOUTH, { y: tv.max.y }); for (const s of [-1, 1]) I.f('speaker', 2.4 + s * 1.3, -hd + 0.75, SOUTH);
  // cucina con isola e sgabelli, tavolo
  kitchen(I, 0.6, ['kitchenCabinet', 'kitchenSink', 'kitchenStoveElectric', 'kitchenCabinetDrawer', 'kitchenCabinet']);
  I.box(-4.1, 0, 2.6, 0.9, 0.9, 2.6, 0x2b2d33); I.box(-4.1, 0.9, 2.6, 1.1, 0.05, 2.8, 0xe6e2da, false); for (const z of [1.7, 2.6, 3.5]) I.f('stoolBarSquare', -3.2, z, WEST); I.f('wine_bottles_01', -4.1, 3.3, 0, { y: 0.95 });
  const t = I.f('tableGlass', 3.4, 2.9, EAST); for (const z of [2.4, 3.4]) { I.f('chairModernCushion', 2.6, z, EAST); I.f('chairModernCushion', 4.2, z, WEST); } cigarettes(I, 3.4, 2.7, t.max.y, 3.4, 4.3);
  canvasArt(I, hw - 0.02, 1.1, 2.9, WEST, 2.4, 1.5, [0xe8e4da, 0xff2d95, 0x24262c]); canvasArt(I, hw - 0.02, 1.2, -2.6, WEST, 1.4, 1.4, [0x24304a, 0xd8a13a, 0xe8e4da]);
  I.f('lampSquareFloor', 6.9, -5.6); I.f('pottedPlant', hw - 0.45, hd - 0.5); I.f('pottedPlant', -2, -5.7); I.f('bookcaseOpenLow', 5, hd - 0.28, NORTH); I.f('coatRackStanding', -1.9, hd - 0.45);
  for (const [x, z] of [[-4.1, 2], [-4.1, 3.2], [3.4, 2.9], [2.4, -2.7], [-5, -3]]) I.f('modern_ceiling_lamp_01', x, z, 0, { y: I.h - I.size('modern_ceiling_lamp_01').y });
  I.lights.forEach((l, i) => { l.intensity = 30; l.position.set(i ? 3 : -3.5, 2.9, i ? -1 : 2); });
}

/** villa del Brenta: salone con le colonne, camino, sala da pranzo, cucina e camera padronale */
function dimora(I: Interior, shop: ShopDoor) {
  const C = '#f0e6d0', GOLD = 0xb8893f, MARBLE = 0xece6da;
  start(I, shop, 21, 15, 4.5, { wall: C, floor: 'scacchi', tint: '#f2d8c4', light: 0xffe0b0 }, '#5b3a26', '#8c2f39');
  I.hemi.intensity = 1.15; I.lights.forEach((l, i) => { l.intensity = 34; l.distance = 24; l.position.set(i ? 6.5 : -6.5, 3.4, 0); });
  const hw = 10.5, hd = 7.5;
  for (const s of [-1, 1]) I.wall(s * 3.4, -hd, s * 3.4, hd, { color: C, low: '#d9c39a', doors: [[-4, 1.4, 2.6], [4, 1.4, 2.6]] });
  I.wall(-hw, 0, -3.4, 0, { color: '#dfe3d2', low: '#5f7460' }); I.wall(3.4, 0, hw, 0, { color: '#ecd9c9', low: '#8a3a3a' });
  for (const s of [-1, 1]) for (const z of [-5.8, -2, 2, 5.8]) { I.box(s * 2.85, 0, z, 0.46, 0.28, 0.46, MARBLE); I.post(s * 2.85, 0.28, z, 0.17, 3.7, 0xd9c6b4, true, 0.14); I.box(s * 2.85, 3.98, z, 0.42, 0.22, 0.42, GOLD, false); I.box(s * 2.85, 4.2, z, 0.5, 0.3, 0.5, MARBLE, false); }
  // salone
  rug(I, 0, 0, 3.6, 7, 0); const ch = I.size('Chandelier_03'); I.f('Chandelier_03', 0, 0, 0, { y: 4.5 - ch.y * 1.4, scale: 1.4 });
  windowAt(I, 0, 0.9, -hd + 0.02, SOUTH, 1.6, 2.5, { curtain: 0x8a2430, frame: 0xe9dfc8 }); const cs = I.f('ClassicConsole_01', 0, -hd + 0.35, SOUTH); I.f('marble_bust_01', 0, -hd + 0.35, SOUTH, { y: cs.max.y });
  I.f('Sofa_01', -2.1, 0, EAST); I.f('Sofa_01', 2.1, 0, WEST); I.f('antique_ceramic_vase_01', -2.9, 7); I.f('antique_ceramic_vase_01', 2.9, 7);
  // salotto col camino (davanti a destra)
  rug(I, 7, 3.9, 4.6, 3.4, 0); fireplace(I, hw - 0.05, 3.9, WEST); I.f('mantel_clock_01', hw - 0.3, 3.9, WEST, { y: 1.24 }); I.f('Sofa_01', 5.7, 3.9, EAST); for (const z of [2.2, 5.6]) I.f('ArmChair_01', 7.4, z, z > 4 ? PI * 0.9 : 0.2);
  const rt = I.f('round_wooden_table_01', 7.4, 3.9, 0, { scale: 0.7 }); cigarettes(I, 7.4, 3.9, rt.max.y, 6.6, 5.4); I.f('GothicCabinet_01', 9, 0.7, SOUTH);
  // camera padronale (dietro a destra)
  const B = I.size('GothicBed_01'), gx = 7.4, b = I.f('GothicBed_01', gx, -hd + Math.max(B.x, B.z) / 2 + 0.1, SOUTH, { scale: 1.15 }); rug(I, gx, -4.3, 4.4, 2.6, 2);
  I.point('letto', b.min.x - 0.5, b.max.z - 0.6, 'Letto'); I.bedSpot = { x: b.min.x - 0.6, z: b.max.z - 0.3, heading: EAST };
  I.f('GothicCommode_01', hw - 0.35, -4.4, WEST); I.f('painted_wooden_cabinet_02', 8.6, -0.45, NORTH); I.point('armadio', 8.6, -1.3, 'Armadio'); I.f('ArmChair_01', 4.2, -1, 0.8);
  // cucina (dietro a sinistra) e sala da pranzo (davanti a sinistra)
  kitchen(I, -hd + 0.1, ['kitchenCabinet', 'kitchenSink', 'kitchenStove', 'kitchenCabinetDrawer', 'kitchenCabinet']);
  I.f('round_wooden_table_01', -6.4, -3.9); for (const [x, z, r] of [[-6.4, -5, SOUTH], [-6.4, -2.8, NORTH], [-7.5, -3.9, EAST]]) I.f('gallinera_chair', x, z, r);
  rug(I, -7, 3.9, 5.4, 3.4, 2); I.box(-7, 0.72, 3.9, 3.6, 0.06, 1.2, 0x5a3a24, false); for (const x of [-8.4, -5.6]) I.box(x, 0, 3.9, 0.24, 0.72, 0.8, 0x5a3a24, false); I.solid(-8.8, 3.3, -5.2, 4.5, 0.78);
  for (const x of [-8.2, -7, -5.8]) { I.f('gallinera_chair', x, 2.9, SOUTH); I.f('gallinera_chair', x, 4.9, NORTH); } for (const x of [-7.8, -6.2]) I.f('brass_candleholders', x, 3.9, 0, { y: 0.78 }); I.f('ceramic_vase_01', -7, 3.9, 0, { y: 0.78 });
  I.f('GothicCommode_01', -hw + 0.35, 3.9, EAST); I.f('vintage_grandfather_clock_01', -4, 0.35, SOUTH);
  for (const x of [-8.8, -6, 6, 8.8]) { windowAt(I, x, 0.9, hd - 0.02, NORTH, 1.1, 2.3, { curtain: x < 0 ? 0x4f6a50 : 0x8a2430, frame: 0xe9dfc8 }); if (x > -7 && x !== 6 && x !== 8.8) windowAt(I, x, 0.9, -hd + 0.02, SOUTH, 1.1, 2.3, { curtain: 0xb8a070, frame: 0xe9dfc8 }); }
  windowAt(I, hw - 0.02, 0.9, -2, WEST, 1.1, 2.3, { curtain: 0x2f5063, frame: 0xe9dfc8 });
  for (const [x, z] of [[-7, 3.9], [7, 3.9], [7.4, -3.6], [-6.4, -3.9]]) I.f('Chandelier_02', x, z, 0, { y: 4.5 - I.size('Chandelier_02').y });
  for (const [x, y, z, r] of [[-3.49, 1.7, 1.8, WEST], [3.49, 1.7, 1.8, EAST], [-3.31, 1.7, 0, EAST], [3.31, 1.7, 0, WEST]] as const) canvasArt(I, x, y, z, r, 1.3, 1, [0x3a3224, 0x6d7a52, 0xa9b8c0]);
}

/** garage: posti segnati a terra, serranda, attrezzi; dentro ci sono le auto lasciate */
function garage(I: Interior, shop: ShopDoor) {
  const n = estateById(shop.shop.e)!.spots, two = n === 2, rows = two ? 1 : n / 2;
  const W = two ? 9 : 17, D = two ? 10 : rows * 3.7 + 3.6;
  start(I, shop, W, D, 3.8, { wall: '#c9cdd0', low: '#5a6068', floor: 'cemento', light: 0xf4f6ff }, null, null);
  const hw = W / 2, hd = D / 2;
  I.lights.forEach((l, i) => { l.intensity = 26; l.position.set(i ? hw * 0.4 : -hw * 0.4, 3.2, i ? -D * 0.2 : D * 0.2); });
  // serranda (la porta da cui si esce)
  I.box(0, 0, hd - 0.03, 3.4, 3, 0.06, 0x7c838a, false); for (let i = 0; i < 14; i++) I.box(0, 0.1 + i * 0.21, hd - 0.07, 3.4, 0.03, 0.03, 0x5a6067, false);
  for (const s of [-1, 1]) I.box(s * 1.78, 0, hd - 0.06, 0.14, 3.1, 0.14, 0xe8b81c, false); I.box(0, 3.05, hd - 0.1, 3.8, 0.35, 0.3, 0x50565c, false);
  for (let i = 0; i < n; i++) {
    const x = two ? (i ? 2.1 : -2.1) : (i % 2 ? 1 : -1) * (hw - 3), z = two ? -1.6 : -hd + 2.2 + Math.floor(i / 2) * 3.7, h = two ? 0 : i % 2 ? WEST : EAST;
    I.unit(x, z, h, () => {
      for (const s of [-1, 1]) I.box(s * 1.6, 0.003, 0, 0.08, 0.006, 5.2, 0xe8b81c, false); I.box(0, 0.003, -2.6, 3.2, 0.006, 0.08, 0xe8b81c, false);
      I.box(0, 0, -2.45, 1.7, 0.12, 0.16, 0xd8d8d4, false);
    });
    const c = I.nextCars.find((q) => q.slot === i)?.car;
    if (!c) continue;
    I.parkCar(c, x, z, h);
    const q = c.model.L / 2 + 0.55; I.points.push({ id: 'auto', x: x + Math.sin(h) * q, z: z + Math.cos(h) * q, label: 'Prendi', i });
  }
  // banco e attrezzi in fondo, scaffale, gomme
  I.f('metal_tool_chest', two ? -hw + 0.5 : -1.7, -hd + 0.35); I.f('metal_toolbox', two ? hw - 0.5 : 0.2, -hd + 0.35); I.f('plastic_jerrycan', two ? hw - 1 : 0.8, -hd + 0.35); I.f('korean_fire_extinguisher_01', 2.3, hd - 0.3); I.f('old_tyre', -2.4, hd - 0.4);
  if (!two) { I.f('steel_frame_shelves_03', 0, -hd + 1.1); I.f('cardboard_box_01', -2.4, -hd + 0.4); }
  I.nextCars = [];
  for (const x of two ? [-2.1, 2.1] : [-5.5, 0, 5.5]) for (let z = -hd + 2; z < hd - 1; z += 3.7) { I.box(x, 3.7, z, 0.24, 0.06, 1.8, 0xc9ccce, false); I.glow(x, 3.69, z, 0.18, 1.7, 0, 0xfafcff, true); }
}

export const HOMES: Record<Room, (I: Interior, shop: ShopDoor, rnd: Rnd) => void> = { bilocale, casa, attico, dimora, garage };
