// Atlante procedurale del kit di facciata (finestre con contorno in pietra d'Istria,
// persiane verdi, porte, vetrine). Disegnato su canvas: nessun asset esterno.
import * as THREE from 'three';

export const TILE = { WIN: 0, WIN_CLOSED: 1, DOOR: 2, SHOP: 3, SHUTTER: 4, STONE: 5, IND: 6, WIN_FAR: 7,
  // luoghi speciali (kit.ts)
  TALL: 8, ARCH: 9, CLOCK: 10, PORTAL: 11, FLAGS: 12, SIGNS: 13, BELL: 14, WATER: 15, METAL: 16, ROSE: 17, ARCADE: 18, NICHES: 19,
  // negozi e servizi (shopfront.ts, services.ts)
  V_BAR: 20, V_REST: 21, V_FOOD: 22, V_PHARM: 23, V_TABAC: 24, V_GOODS: 25, V_CLOTH: 26, V_HAIR: 27, V_GUNS: 28, V_JEWEL: 29, V_BANK: 30, GDOOR: 31, SUPER: 32, SCHOOL: 33, BLADES: 34, GOODS: 35,
  // campagna e zona industriale (country.ts): vetro delle serre, fianchi dei container, segnali e vetri, paglia/assi/giornali
  GLASS: 36, CONT: 37, ROAD: 38, FARM: 39 } as const;
const COLS = 4, ROWS = 10, S = 256;

/** finestra accesa di notte (una su tre circa): un intero sommato a u, che non cambia il disegno ma si legge nello shader */
export function litUV(r: [number, number, number, number], p: number[]): [number, number, number, number] {
  const h = Math.abs(Math.sin(p[0] * 12.9898 + p[1] * 37.719 + p[2] * 78.233) * 43758.5453) % 1;
  const n = h < 0.14 ? 1 : h < 0.26 ? 2 : h < 0.34 ? 3 : 0;
  return [r[0] + n, r[1], r[2] + n, r[3]];
}

/** coordinate UV [u0, v0, u1, v1] di una tessera dell'atlante */
export function tileUV(id: number): [number, number, number, number] {
  const cx = id % COLS, cy = Math.floor(id / COLS);
  const pad = 3 / (S * COLS);
  const u0 = cx / COLS + pad, u1 = (cx + 1) / COLS - pad;
  // canvas: y verso il basso; UV: v verso l'alto (flipY della texture)
  const v1 = 1 - cy / ROWS - pad * 2, v0 = 1 - (cy + 1) / ROWS + pad * 2;
  return [u0, v0, u1, v1];
}

export function makeFacadeAtlas() {
  const c = document.createElement('canvas');
  c.width = S * COLS; c.height = S * ROWS;
  const g = c.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = c.width; r.height = c.height;
  const gr = r.getContext('2d')!;

  const STONE = '#e9e4d8', SHUT = '#3f6b4a', SHUT_D = '#2c4f36', WOOD = '#5a3b26';
  const rough = (x: number, y: number, w: number, h: number, v: number) => { gr.fillStyle = `rgb(${v},${v},${v})`; gr.fillRect(x, y, w, h); };
  const glass = (x: number, y: number, w: number, h: number) => {
    const grd = g.createLinearGradient(x, y, x + w * 0.4, y + h);
    grd.addColorStop(0, '#5d7489'); grd.addColorStop(0.45, '#26323d'); grd.addColorStop(1, '#141b22');
    g.fillStyle = grd; g.fillRect(x, y, w, h);
    rough(x, y, w, h, 20);
  };
  const slats = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = SHUT; g.fillRect(x, y, w, h);
    g.fillStyle = SHUT_D;
    for (let yy = y + 6; yy < y + h - 4; yy += 9) g.fillRect(x + 5, yy, w - 10, 3);
    g.strokeStyle = SHUT_D; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    rough(x, y, w, h, 150);
  };
  const tile = (id: number, draw: (x: number, y: number) => void) => draw((id % COLS) * S, Math.floor(id / COLS) * S);
  const frame = (x: number, y: number, b = 22) => { g.fillStyle = STONE; g.fillRect(x, y, S, S); rough(x, y, S, S, 170); return b; };
  const mullions = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = '#ece8df';
    g.fillRect(x + w / 2 - 3, y, 6, h);
    for (let i = 1; i < 3; i++) g.fillRect(x, y + (h * i) / 3 - 2, w, 4);
    rough(x + w / 2 - 3, y, 6, h, 120);
  };

  // finestra aperta: contorno in pietra, vetro con telaio bianco
  tile(TILE.WIN, (x, y) => { const b = frame(x, y); glass(x + b, y + b, S - 2 * b, S - 2 * b); mullions(x + b, y + b, S - 2 * b, S - 2 * b); });
  // finestra con persiane chiuse
  tile(TILE.WIN_CLOSED, (x, y) => { const b = frame(x, y); slats(x + b, y + b, (S - 2 * b) / 2, S - 2 * b); slats(x + S / 2, y + b, (S - 2 * b) / 2, S - 2 * b); });
  // porta in legno con contorno in pietra
  tile(TILE.DOOR, (x, y) => {
    const b = frame(x, y, 20);
    g.fillStyle = WOOD; g.fillRect(x + b, y + b, S - 2 * b, S - b);
    g.fillStyle = '#3e2818';
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) g.fillRect(x + b + 14 + i * ((S - 2 * b) / 2), y + b + 14 + j * 70, (S - 2 * b) / 2 - 28, 56);
    g.fillStyle = '#c9a54a'; g.fillRect(x + S / 2 + 14, y + S * 0.55, 8, 8);
    rough(x + b, y + b, S - 2 * b, S - b, 180);
  });
  // vetrina di negozio
  tile(TILE.SHOP, (x, y) => {
    g.fillStyle = '#2b2b2b'; g.fillRect(x, y, S, S); rough(x, y, S, S, 90);
    g.fillStyle = '#7a1f1f'; g.fillRect(x, y, S, 40); // insegna
    glass(x + 12, y + 52, S - 24, S - 64);
    g.fillStyle = '#2b2b2b'; g.fillRect(x + S / 2 - 4, y + 52, 8, S - 64);
  });
  // anta di persiana aperta
  tile(TILE.SHUTTER, (x, y) => slats(x, y, S, S));
  // pietra d'Istria (davanzali, cornici)
  tile(TILE.STONE, (x, y) => { g.fillStyle = STONE; g.fillRect(x, y, S, S); g.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 40; i++) g.fillRect(x + Math.random() * S, y + Math.random() * S, 30, 2); rough(x, y, S, S, 170); });
  // finestra industriale a griglia
  tile(TILE.IND, (x, y) => {
    g.fillStyle = '#6d6f70'; g.fillRect(x, y, S, S); rough(x, y, S, S, 120);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) glass(x + 8 + i * 62, y + 8 + j * 82, 54, 74);
  });
  // finestra vista da lontano: vetro al centro e persiane aperte ai lati (un solo quad)
  tile(TILE.WIN_FAR, (x, y) => {
    slats(x, y, S / 4, S); slats(x + (3 * S) / 4, y, S / 4, S);
    g.fillStyle = STONE; g.fillRect(x + S / 4, y, S / 2, S); rough(x + S / 4, y, S / 2, S, 170);
    glass(x + S / 4 + 12, y + 12, S / 2 - 24, S - 24); mullions(x + S / 4 + 12, y + 12, S / 2 - 24, S - 24);
  });

  // ---------- luoghi speciali ----------
  const arch = (x: number, y: number, w: number, h: number) => { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); };
  // finestra alta con cornice e architrave in pietra, senza persiane
  tile(TILE.TALL, (x, y) => { frame(x, y); g.fillStyle = '#cfc9ba'; g.fillRect(x, y, S, 10); g.fillRect(x, y + 26, S, 5); glass(x + 34, y + 40, S - 68, S - 58); mullions(x + 34, y + 40, S - 68, S - 58); });
  // finestra ad arco
  tile(TILE.ARCH, (x, y) => {
    frame(x, y); g.save(); arch(x + 34, y + 18, S - 68, S - 30); g.clip(); glass(x + 34, y + 18, S - 68, S - 30);
    g.strokeStyle = '#3a3a38'; g.lineWidth = 4; for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(x + i * 51, y); g.lineTo(x + i * 51, y + S); g.moveTo(x, y + i * 51); g.lineTo(x + S, y + i * 51); g.stroke(); }
    g.restore(); g.strokeStyle = '#b9b2a0'; g.lineWidth = 6; arch(x + 34, y + 18, S - 68, S - 30); g.stroke();
    // gli angoli sopra l'arco sono pietra, non vetro
    gr.fillStyle = 'rgb(170,170,170)'; for (const q of [0, 1]) { gr.beginPath(); const cx = x + S / 2, cy = y + 18 + (S - 68) / 2, R = (S - 68) / 2; gr.moveTo(q ? x + S - 34 : x + 34, y + 18); gr.lineTo(cx, y + 18); gr.arc(cx, cy, R, -Math.PI / 2, q ? 0 : Math.PI, !q); gr.closePath(); gr.fill(); }
  });
  // orologio: il quadrante è liscio, di notte si illumina
  tile(TILE.CLOCK, (x, y) => {
    frame(x, y); const cx = x + S / 2, cy = y + S / 2;
    g.fillStyle = '#8d8672'; g.beginPath(); g.arc(cx, cy, 118, 0, 7); g.fill();
    g.fillStyle = '#f6f1e2'; g.beginPath(); g.arc(cx, cy, 104, 0, 7); g.fill();
    gr.fillStyle = 'rgb(20,20,20)'; gr.beginPath(); gr.arc(cx, cy, 104, 0, 7); gr.fill();
    g.fillStyle = '#22211e'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 26px Georgia, serif';
    ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => g.fillText(t, cx + Math.sin(i * Math.PI / 6) * 82, cy - Math.cos(i * Math.PI / 6) * 82));
    g.strokeStyle = '#22211e'; g.lineCap = 'round';
    for (const [a, l, w] of [[5.4, 46, 9], [0.95, 70, 6]]) { g.lineWidth = w; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * l, cy - Math.cos(a) * l); g.stroke(); }
  });
  // portone ad arco a due ante
  tile(TILE.PORTAL, (x, y) => {
    frame(x, y); g.fillStyle = '#d2cbb9'; g.fillRect(x + 12, y + 12, S - 24, S - 12);
    g.save(); arch(x + 34, y + 22, S - 68, S - 22); g.clip();
    g.fillStyle = '#4e3322'; g.fillRect(x, y, S, S); g.fillStyle = '#38230f';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(x + 44 + i * 44, y + 34 + j * 56, 34, 46);
    g.fillStyle = '#20140a'; g.fillRect(x + S / 2 - 2, y, 4, S); g.fillStyle = '#c9a54a'; g.fillRect(x + S / 2 - 14, y + 150, 7, 12); g.fillRect(x + S / 2 + 7, y + 150, 7, 12);
    g.restore();
  });
  // bandiere: Italia, Europa, Veneto, comune
  tile(TILE.FLAGS, (x, y) => {
    rough(x, y, S, S, 220); const W = S * 0.76;
    ['#0a7a3c', '#f2f2ee', '#c22a30'].forEach((k, i) => { g.fillStyle = k; g.fillRect(x + (i * W) / 3, y, W / 3 + 1, 64); });
    g.fillStyle = '#1b3f95'; g.fillRect(x, y + 64, W, 64); g.fillStyle = '#f5cf2f'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(x + W / 2 + Math.cos(i * Math.PI / 6) * 22, y + 96 + Math.sin(i * Math.PI / 6) * 22, 3.4, 0, 7); g.fill(); }
    g.fillStyle = '#8e1f2b'; g.fillRect(x, y + 128, W, 64); g.fillStyle = '#e0b23a'; g.fillRect(x + 8, y + 136, W - 16, 4); g.fillRect(x + 8, y + 180, W - 16, 4); g.beginPath(); g.arc(x + 70, y + 160, 15, 0, 7); g.fill(); g.fillRect(x + 80, y + 156, 46, 14);
    g.fillStyle = '#f2f2ee'; g.fillRect(x, y + 192, W / 2, 64); g.fillStyle = '#2a5f9e'; g.fillRect(x + W / 2, y + 192, W / 2, 64);
  });
  // scritte: quattro strisce
  tile(TILE.SIGNS, (x, y) => {
    rough(x, y, S, S, 200); g.textAlign = 'center'; g.textBaseline = 'middle';
    ([['#e9e4d8', '#3a3226', 'MUNICIPIO', 'bold 34px Georgia, serif'], ['#123a7a', '#ffffff', 'MIRA BUSE', 'bold 36px Arial, sans-serif'], ['#8a2430', '#f6ead0', 'BRENTOL', 'bold 46px Arial, sans-serif'], ['#e9e4d8', '#3a3226', 'RESURRECTURIS', 'bold 25px Georgia, serif']] as const)
      .forEach(([bg, fg, t, f], i) => { g.fillStyle = bg; g.fillRect(x, y + i * 64, S, 64); g.fillStyle = fg; g.font = f; g.fillText(t, x + S / 2, y + i * 64 + 34); });
  });
  // cella campanaria: arco aperto e buio con la campana
  tile(TILE.BELL, (x, y) => {
    frame(x, y); g.fillStyle = '#14120f'; arch(x + 46, y + 20, S - 92, S - 34); g.fill();
    g.fillStyle = '#7c5a2a'; g.beginPath(); g.moveTo(x + 96, y + 176); g.quadraticCurveTo(x + 112, y + 150, x + 112, y + 120); g.arc(x + 128, y + 120, 16, Math.PI, 0); g.quadraticCurveTo(x + 144, y + 150, x + 160, y + 176); g.fill();
    g.fillStyle = STONE; g.fillRect(x + 46, y + 212, S - 92, 8); for (let i = 0; i < 9; i++) g.fillRect(x + 52 + i * 18, y + 212, 7, 34);
  });
  tile(TILE.WATER, (x, y) => { const q = g.createRadialGradient(x + 128, y + 128, 10, x + 128, y + 128, 180); q.addColorStop(0, '#9fd0d8'); q.addColorStop(1, '#3d7f8d'); g.fillStyle = q; g.fillRect(x, y, S, S); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; for (let i = 1; i < 6; i++) { g.beginPath(); g.arc(x + 128, y + 128, i * 22, 0, 7); g.stroke(); } rough(x, y, S, S, 30); });
  // lamiera grecata
  tile(TILE.METAL, (x, y) => { for (let i = 0; i < 16; i++) { const q = g.createLinearGradient(x + i * 16, 0, x + i * 16 + 16, 0); q.addColorStop(0, '#7f868a'); q.addColorStop(0.5, '#b4babd'); q.addColorStop(1, '#7f868a'); g.fillStyle = q; g.fillRect(x + i * 16, y, 16, S); } rough(x, y, S, S, 110); });
  // rosone
  tile(TILE.ROSE, (x, y) => {
    frame(x, y); const cx = x + S / 2, cy = y + S / 2;
    g.fillStyle = '#b9b2a0'; g.beginPath(); g.arc(cx, cy, 120, 0, 7); g.fill(); g.fillStyle = '#26323d'; g.beginPath(); g.arc(cx, cy, 102, 0, 7); g.fill();
    gr.fillStyle = 'rgb(20,20,20)'; gr.beginPath(); gr.arc(cx, cy, 102, 0, 7); gr.fill();
    for (let i = 0; i < 12; i++) { g.fillStyle = ['#7a2f35', '#2f5a86', '#a88432'][i % 3]; g.beginPath(); g.arc(cx + Math.sin(i * Math.PI / 6) * 72, cy + Math.cos(i * Math.PI / 6) * 72, 15, 0, 7); g.fill(); }
    g.strokeStyle = STONE; g.lineWidth = 6; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 6 + 0.26; g.beginPath(); g.moveTo(cx - Math.sin(a) * 102, cy - Math.cos(a) * 102); g.lineTo(cx + Math.sin(a) * 102, cy + Math.cos(a) * 102); g.stroke(); }
    g.fillStyle = STONE; g.beginPath(); g.arc(cx, cy, 24, 0, 7); g.fill();
  });
  // portico: due arcate in ombra
  tile(TILE.ARCADE, (x, y) => { frame(x, y); for (const i of [0, 1]) { const q = g.createLinearGradient(0, y + 20, 0, y + S); q.addColorStop(0, '#15120f'); q.addColorStop(1, '#4b4338'); g.fillStyle = q; arch(x + 14 + i * 128, y + 24, 100, S - 24); g.fill(); g.strokeStyle = '#bdb6a5'; g.lineWidth = 5; g.stroke(); } });
  // loculi: lapidi, fiori, lumini
  tile(TILE.NICHES, (x, y) => {
    g.fillStyle = '#b9b5aa'; g.fillRect(x, y, S, S); rough(x, y, S, S, 130);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const a = x + i * 64 + 3, b = y + j * 64 + 3; g.fillStyle = ['#efece4', '#e2ddd2', '#f4f2ec', '#d8d3c8'][(i * 3 + j) % 4]; g.fillRect(a, b, 58, 58); g.fillStyle = '#8c877b'; g.fillRect(a + 8, b + 12, 30, 3); g.fillRect(a + 8, b + 20, 22, 3); g.fillStyle = ['#c23b4e', '#d9a52b', '#8e4fa0', '#d8dfe0'][(i + j * 2) % 4]; g.beginPath(); g.arc(a + 46, b + 42, 6, 0, 7); g.fill(); g.fillStyle = '#3f6b3a'; g.fillRect(a + 45, b + 46, 2, 8); }
  });
  // ---------- vetrine (shopfront.ts): tutta la tessera è liscia, di notte si illumina da sé (litUV + 4) ----------
  const shelf = (x: number, y: number, cols: string[], rows = 4, from = 30) => { const h = (S - from - 14) / rows; for (let j = 0; j < rows; j++) { g.fillStyle = '#8d8577'; g.fillRect(x + 8, y + from + (j + 1) * h - 5, S - 16, 5); let a = x + 12, i = j * 5; while (a < x + S - 24) { const w = 9 + ((i * 7) % 11), k = h * (0.45 + ((i * 13) % 5) * 0.09); g.fillStyle = cols[(i * 3 + j) % cols.length]; g.fillRect(a, y + from + (j + 1) * h - 5 - k, w, k); a += w + 3; i++; } } };
  const pane = (x: number, y: number, back: string, low = back) => { rough(x, y, S, S, 30); const q = g.createLinearGradient(0, y, 0, y + S); q.addColorStop(0, back); q.addColorStop(1, low); g.fillStyle = q; g.fillRect(x, y, S, S); };
  const shine = (x: number, y: number) => { g.fillStyle = 'rgba(255,255,255,.10)'; for (const [a, w] of [[30, 34], [84, 12], [170, 26]]) { g.beginPath(); g.moveTo(x + a + 40, y); g.lineTo(x + a + w + 40, y); g.lineTo(x + a + w - 40, y + S); g.lineTo(x + a - 40, y + S); g.fill(); } g.strokeStyle = '#33312d'; g.lineWidth = 8; g.strokeRect(x + 4, y + 4, S - 8, S - 8); };
  const FOODS = ['#d8582c', '#e9b23a', '#4d8f3c', '#b93a3a', '#f0e3c0', '#7a4a2a', '#3f78a8'];
  const bulb = (x: number, y: number, n: number, c = '#fff0c0') => { for (let i = 0; i < n; i++) { const a = x + ((i + 0.5) * S) / n; g.fillStyle = '#2b2622'; g.fillRect(a - 1, y, 2, 22); g.fillStyle = c; g.beginPath(); g.arc(a, y + 27, 8, 0, 7); g.fill(); } };
  tile(TILE.V_BAR, (x, y) => { pane(x, y, '#6b4426', '#3a2415'); shelf(x, y, ['#3d7a44', '#c79a3a', '#8a2f2a', '#d9d2c0', '#2e4f78'], 3, 34); g.fillStyle = '#2c1a10'; g.fillRect(x, y + 178, S, 78); g.fillStyle = '#a8743c'; g.fillRect(x, y + 170, S, 12); g.fillStyle = '#c9ccce'; g.fillRect(x + 92, y + 128, 64, 42); g.fillStyle = '#2b2b2b'; g.fillRect(x + 100, y + 142, 48, 14); bulb(x, y, 4); shine(x, y); });
  tile(TILE.V_REST, (x, y) => { pane(x, y, '#7a5a3c', '#4b3323'); for (let i = 0; i < 3; i++) { const a = x + 44 + i * 84; g.fillStyle = '#f4efe2'; g.beginPath(); g.ellipse(a, y + 186, 38, 11, 0, 0, 7); g.fill(); g.fillRect(a - 38, y + 186, 76, 30); g.fillStyle = '#a3262e'; g.fillRect(a - 38, y + 196, 76, 7); g.fillStyle = '#c8e0d0'; g.fillRect(a - 3, y + 158, 6, 24); g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(a, y + 152, 6, 0, 7); g.fill(); } g.fillStyle = '#efe6d2'; g.fillRect(x, y + 92, S, 44); g.fillStyle = '#d8ccb0'; for (let i = 0; i < 22; i++) g.fillRect(x + i * 12, y + 92, 4, 44); bulb(x, y, 3); shine(x, y); });
  tile(TILE.V_FOOD, (x, y) => { pane(x, y, '#e8e2cf', '#b8ad94'); shelf(x, y, FOODS, 4, 14); shine(x, y); });
  tile(TILE.V_PHARM, (x, y) => { pane(x, y, '#f2f6f4', '#cfdcd6'); shelf(x, y, ['#ffffff', '#5bb37c', '#d6e8f2', '#4a90c0', '#f2d7dc'], 4, 22); g.fillStyle = '#1f9a52'; g.fillRect(x + 112, y + 96, 32, 84); g.fillRect(x + 86, y + 122, 84, 32); shine(x, y); });
  tile(TILE.V_TABAC, (x, y) => { pane(x, y, '#d9d0bd', '#9b9078'); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const a = x + 12 + i * 48, b = y + 14 + j * 58; g.fillStyle = ['#c8303a', '#2d5f9c', '#f2c230', '#f3f1ea', '#3c8a58'][(i * 2 + j) % 5]; g.fillRect(a, b, 40, 50); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(a + 4, b + 4, 32, 9); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(a + 6, b + 19, 28, 24); } shine(x, y); });
  tile(TILE.V_GOODS, (x, y) => { pane(x, y, '#cfc7b8', '#8f8677'); shelf(x, y, ['#b7653c', '#3c6f7a', '#e0d8c6', '#6b5a88', '#caa54a', '#44524a'], 3, 26); bulb(x, y, 3, '#fffbe8'); shine(x, y); });
  tile(TILE.V_CLOTH, (x, y) => { pane(x, y, '#f0ebe2', '#c9c1b4'); const P = [['#23324a', '#c9b48e'], ['#a03a48', '#2a2a2e'], ['#e0d4bc', '#4b5d48']]; P.forEach(([t, b], i) => { const a = x + 46 + i * 82; g.fillStyle = '#d9c3a8'; g.beginPath(); g.ellipse(a, y + 50, 10, 13, 0, 0, 7); g.fill(); g.fillStyle = t; g.beginPath(); g.moveTo(a - 24, y + 72); g.lineTo(a + 24, y + 72); g.lineTo(a + 17, y + 138); g.lineTo(a - 17, y + 138); g.fill(); g.fillRect(a - 29, y + 74, 9, 52); g.fillRect(a + 20, y + 74, 9, 52); g.fillStyle = b; g.fillRect(a - 16, y + 138, 14, 78); g.fillRect(a + 2, y + 138, 14, 78); g.fillStyle = '#6d675c'; g.fillRect(a - 20, y + 216, 40, 6); }); bulb(x, y, 3, '#fffdf4'); shine(x, y); });
  tile(TILE.V_HAIR, (x, y) => { pane(x, y, '#d7e3e6', '#9fb4ba'); for (let i = 0; i < 2; i++) { const a = x + 68 + i * 120; g.fillStyle = '#f7fbfc'; g.beginPath(); g.ellipse(a, y + 92, 40, 52, 0, 0, 7); g.fill(); g.strokeStyle = '#b48a3a'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#26282c'; g.fillRect(a - 26, y + 164, 52, 48); g.fillRect(a - 30, y + 140, 60, 30); g.fillStyle = '#8b9094'; g.fillRect(a - 5, y + 212, 10, 26); g.fillRect(a - 22, y + 236, 44, 6); } bulb(x, y, 4, '#ffffff'); shine(x, y); });
  tile(TILE.V_GUNS, (x, y) => { pane(x, y, '#5d5a42', '#34331f'); g.fillStyle = '#14140f'; for (let i = 0; i < 5; i++) { const b = y + 36 + i * 38, r = i % 2; g.fillStyle = '#17171a'; g.fillRect(x + 44, b, 164, 5); g.fillRect(x + 92 + r * 10, b - 2, 52, 12); g.fillStyle = '#6b4424'; g.beginPath(); g.moveTo(x + 44, b - 1); g.lineTo(x + 92, b); g.lineTo(x + 92, b + 12); g.lineTo(x + 40, b + 24); g.fill(); } g.strokeStyle = '#2a2a26'; g.lineWidth = 4; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(x + i * 32, y); g.lineTo(x + i * 32, y + S); g.stroke(); } shine(x, y); });
  tile(TILE.V_JEWEL, (x, y) => { pane(x, y, '#2a1f33', '#140f1a'); for (let j = 0; j < 3; j++) { g.fillStyle = '#4a3558'; g.fillRect(x + 14, y + 92 + j * 52, S - 28, 8); for (let i = 0; i < 6; i++) { const a = x + 38 + i * 36, b = y + 78 + j * 52; g.fillStyle = '#e9e2ee'; g.beginPath(); g.arc(a, b + 4, 12, Math.PI, 0); g.fill(); g.strokeStyle = '#e8c25a'; g.lineWidth = 3; g.beginPath(); g.arc(a, b - 3, 8, 0.4, 2.7); g.stroke(); g.fillStyle = ['#bfe8ff', '#ff9db0', '#b9ffd2'][(i + j) % 3]; g.fillRect(a - 2, b + 3, 5, 5); } } bulb(x, y, 5, '#fff6da'); shine(x, y); });
  tile(TILE.V_BANK, (x, y) => { pane(x, y, '#c9d4d8', '#8fa0a6'); g.fillStyle = '#e9ecec'; g.fillRect(x + 70, y + 60, 116, 170); g.fillStyle = '#1f5a54'; g.fillRect(x + 70, y + 60, 116, 34); g.fillStyle = '#ffffff'; g.font = 'bold 19px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BANCOMAT', x + 128, y + 78); g.fillStyle = '#16384a'; g.fillRect(x + 88, y + 106, 80, 46); g.fillStyle = '#7fd0e6'; g.fillRect(x + 94, y + 112, 68, 34); g.fillStyle = '#7b8386'; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.fillRect(x + 92 + i * 14, y + 162 + j * 12, 10, 8); g.fillStyle = '#222'; g.fillRect(x + 142, y + 168, 28, 5); g.fillRect(x + 92, y + 206, 72, 7); shine(x, y); });
  tile(TILE.GDOOR, (x, y) => { pane(x, y, '#8d8674', '#4a4438'); g.fillStyle = 'rgba(255,236,190,.35)'; g.fillRect(x, y + 30, S, 90); g.strokeStyle = '#3a3733'; g.lineWidth = 18; g.strokeRect(x + 9, y + 9, S - 18, S + 10); g.lineWidth = 12; g.beginPath(); g.moveTo(x + 128, y); g.lineTo(x + 128, y + S); g.stroke(); g.fillStyle = '#d8d4c8'; g.fillRect(x + 108, y + 116, 8, 56); g.fillRect(x + 140, y + 116, 8, 56); g.fillStyle = '#f4f2ea'; g.fillRect(x + 168, y + 62, 48, 30); g.fillStyle = '#1f8a4a'; g.font = 'bold 13px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('APERTO', x + 192, y + 78, 44); });
  tile(TILE.SUPER, (x, y) => { pane(x, y, '#e6e6da', '#aeb0a4'); g.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) g.fillRect(x + 12 + i * 84, y + 22, 66, 8); g.save(); g.beginPath(); g.rect(x, y + 60, S, 150); g.clip(); shelf(x, y + 40, FOODS, 5, 20); g.restore(); g.strokeStyle = '#7d8488'; g.lineWidth = 7; for (let i = 0; i < 4; i++) g.strokeRect(x + i * 64, y + 3, 64, S - 6); g.strokeRect(x, y + 48, S, 2); });
  tile(TILE.SCHOOL, (x, y) => { g.fillStyle = '#eeeae0'; g.fillRect(x, y, S, S); rough(x, y, S, S, 170); for (let i = 0; i < 3; i++) { glass(x + 10 + i * 82, y + 10, 72, 168); g.fillStyle = ['#d9543a', '#e8b53a', '#3f84ad'][i]; g.fillRect(x + 10 + i * 82, y + 186, 72, 60); } g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 5; i++) g.fillRect(x + 24 + ((i * 53) % 210), y + 110 + ((i * 29) % 50), 14, 18); });
  // insegne a bandiera: croce verde, tabacchi, parcheggio, pannello luminoso
  tile(TILE.BLADES, (x, y) => {
    rough(x, y, S, S, 20); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#0c1a12'; g.fillRect(x, y, 128, 128); g.fillStyle = '#23e07a'; g.fillRect(x + 44, y + 10, 40, 108); g.fillRect(x + 10, y + 44, 108, 40); g.fillStyle = '#0c1a12'; g.fillRect(x + 52, y + 18, 24, 92); g.fillRect(x + 18, y + 52, 92, 24); g.fillStyle = '#8dffc0'; g.fillRect(x + 58, y + 24, 12, 80); g.fillRect(x + 24, y + 58, 80, 12);
    g.fillStyle = '#10234e'; g.fillRect(x + 128, y, 128, 128); g.fillStyle = '#ffffff'; g.font = 'bold 104px Arial, sans-serif'; g.fillText('T', x + 192, y + 70);
    g.fillStyle = '#1c5fb8'; g.fillRect(x, y + 128, 128, 128); g.fillStyle = '#ffffff'; g.fillText('P', x + 66, y + 198);
    g.fillStyle = '#fbfaf2'; g.fillRect(x + 128, y + 128, 128, 128);
  });
  // merce sui banchi vista da sopra: frutta, verdura, fiori, pane e formaggi
  tile(TILE.GOODS, (x, y) => {
    rough(x, y, S, S, 200); const D = (qx: number, qy: number, base: string, cs: string[], r: number) => { g.fillStyle = base; g.fillRect(x + qx, y + qy, 128, 128); for (let i = 0; i < 110; i++) { const a = (i * 37) % 128, b = (i * 61 + (i >> 3) * 17) % 128; g.fillStyle = cs[(Math.floor(a / 43) + Math.floor(b / 64) * 2) % cs.length]; g.beginPath(); g.arc(x + qx + 5 + a * 0.92, y + qy + 5 + b * 0.92, r, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(x + qx + 3 + a * 0.92, y + qy + 3 + b * 0.92, r * 0.4, 0, 7); g.fill(); } };
    D(0, 0, '#7a3d1a', ['#e8842a', '#c9302c', '#e9c53a', '#8fb53c'], 7); D(128, 0, '#22401f', ['#3f8f3a', '#c8352c', '#6aa84a', '#8a3f78', '#e07a2c'], 7); D(0, 128, '#2f5a2c', ['#e0567c', '#f2d24a', '#f4f0ee', '#b04ab8', '#e8482f'], 5); D(128, 128, '#8a6238', ['#d9a55a', '#f0d890', '#b8763a', '#efe2b8'], 10);
    g.fillStyle = 'rgba(60,38,18,.9)'; for (const q of [0, 128]) for (const p of [0, 128]) { g.fillRect(x + q, y + p + 61, 128, 6); g.fillRect(x + q + 40, y + p, 5, 128); g.fillRect(x + q + 84, y + p, 5, 128); }
  });

  // serra: piante dietro il vetro, montanti bianchi
  tile(TILE.GLASS, (x, y) => {
    const q = g.createLinearGradient(0, y, 0, y + S); q.addColorStop(0, '#cfe3e2'); q.addColorStop(0.55, '#a9c8bf'); q.addColorStop(1, '#5f8a5c'); g.fillStyle = q; g.fillRect(x, y, S, S); rough(x, y, S, S, 60);
    for (let i = 0; i < 90; i++) { g.fillStyle = ['rgba(62,110,52,.45)', 'rgba(96,150,70,.4)', 'rgba(40,84,44,.4)', 'rgba(200,70,50,.35)'][i % 9 === 8 ? 3 : i % 3]; g.beginPath(); g.arc(x + ((i * 97) % 256), y + 150 + ((i * 53) % 100), 6 + (i % 7), 0, 7); g.save(); g.beginPath(); g.rect(x, y, S, S); g.clip(); g.beginPath(); g.arc(x + ((i * 97) % 256), y + 150 + ((i * 53) % 100), 6 + (i % 7), 0, 7); g.fill(); g.restore(); }
    g.fillStyle = '#eef1ee'; for (let i = 0; i <= 4; i++) g.fillRect(x + Math.min(i * 64, S - 5) - (i ? 2 : 0), y, 5, S); for (const v of [0, 84, 168, 250]) g.fillRect(x, y + v, S, 6);
  });
  // container: fianco in lamiera grecata, un colore per striscia
  tile(TILE.CONT, (x, y) => ['#a83a2c', '#2b5d8c', '#3f7a52', '#c8752a'].forEach((c, i) => {
    const b = y + i * 64; g.fillStyle = c; g.fillRect(x, b, S, 64); rough(x, b, S, 64, 150); for (let j = 0; j < 32; j++) { g.fillStyle = j % 2 ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.1)'; g.fillRect(x + j * 8, b + 4, 4, 56); }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, b, S, 3); g.fillRect(x, b + 60, S, 4); g.fillRect(x, b, 4, 64); g.fillRect(x + S - 4, b, 4, 64);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = 'bold 22px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(['LAGUNA', 'ADRIA LINE', 'BRENTA', 'DOGE'][i], x + 150, b + 30);
  }));
  tile(TILE.ROAD, (x, y) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; rough(x, y, S, S, 130);
    g.fillStyle = '#c01c22'; g.fillRect(x, y, 128, 128); g.fillStyle = '#ffffff'; g.font = 'bold 50px Arial, sans-serif'; g.fillText('STOP', x + 64, y + 66, 112);
    g.fillStyle = '#1d57a8'; g.fillRect(x + 128, y, 128, 128); g.strokeStyle = g.fillStyle = '#ffffff'; g.lineWidth = 13;
    for (let i = 0; i < 3; i++) { const a = i * 2.094; g.beginPath(); g.arc(x + 192, y + 64, 38, a + 0.35, a + 1.6); g.stroke(); const e = a + 0.2, X = x + 192 + Math.cos(e) * 38, Y = y + 64 + Math.sin(e) * 38; g.save(); g.translate(X, Y); g.rotate(e); g.beginPath(); g.moveTo(-17, 8); g.lineTo(17, 8); g.lineTo(0, -16); g.fill(); g.restore(); }
    g.fillStyle = '#1d57a8'; g.fillRect(x, y + 128, 128, 128); g.fillStyle = '#ffffff'; g.fillRect(x + 22, y + 152, 84, 70); g.fillStyle = '#1d57a8'; g.fillRect(x + 30, y + 166, 68, 26); g.fillStyle = '#17181a'; for (const q of [42, 86]) { g.beginPath(); g.arc(x + q, y + 224, 10, 0, 7); g.fill(); }
    glass(x + 128, y + 128, 128, 128); g.fillStyle = 'rgba(188,212,220,.68)'; g.fillRect(x + 128, y + 128, 128, 128); g.strokeStyle = '#2f3b40'; g.lineWidth = 6; g.strokeRect(x + 131, y + 131, 122, 122);
  });
  tile(TILE.FARM, (x, y) => {
    rough(x, y, S, S, 220); const R = (i: number) => Math.abs(Math.sin(i * 127.1) * 43758.5) % 1;
    // paglia con gli spaghi
    g.fillStyle = '#cfa94f'; g.fillRect(x, y, 128, 128); g.lineWidth = 2; for (let i = 0; i < 260; i++) { g.strokeStyle = ['#e6c878', '#b48a36', '#f0d998', '#9a742c'][i % 4]; const a = x + 4 + R(i) * 112, b = y + 4 + R(i + 500) * 118; g.beginPath(); g.moveTo(a, b); g.lineTo(a + 4 + R(i + 900) * 8, b + (R(i + 700) - 0.5) * 6); g.stroke(); }
    g.fillStyle = 'rgba(70,48,18,.5)'; for (const q of [40, 84]) g.fillRect(x, y + q, 128, 4); for (const q of [0, 64]) g.fillRect(x + q, y, 3, 128);
    // balla tonda vista dal fianco
    g.fillStyle = '#c9a24a'; g.fillRect(x + 128, y, 128, 128); g.lineWidth = 3; for (let r = 4; r < 62; r += 5) { g.strokeStyle = r % 2 ? '#a57c30' : '#e3c472'; g.beginPath(); g.arc(x + 192, y + 64, r, r, r + 5.6); g.stroke(); }
    // portone di assi
    for (let i = 0; i < 8; i++) { g.fillStyle = ['#6b4a2c', '#74512f', '#634426', '#7a5634'][i % 4]; g.fillRect(x + i * 16, y + 128, 15, 128); } g.fillStyle = '#2a1c10'; for (let i = 0; i < 9; i++) g.fillRect(x + i * 16 - 1, y + 128, 2, 128); g.fillStyle = '#4b3320'; g.fillRect(x, y + 146, 128, 12); g.fillRect(x, y + 224, 128, 12); g.fillRect(x + 61, y + 128, 6, 128);
    // giornali e riviste
    g.fillStyle = '#2b2a28'; g.fillRect(x + 128, y + 128, 128, 128); rough(x + 128, y + 128, 128, 128, 30);
    for (let i = 0; i < 30; i++) { const a = x + 132 + (i % 6) * 21, b = y + 131 + Math.floor(i / 6) * 25; g.fillStyle = ['#d8402f', '#f2ead8', '#2f7fb0', '#e8b53a', '#f2ead8', '#7a3f8a', '#3f8f5a'][(i * 5) % 7]; g.fillRect(a, b, 18, 22); g.fillStyle = 'rgba(20,20,20,.75)'; g.fillRect(a + 2, b + 2, 14, 4); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(a + 3, b + 9, 12, 9); }
  });

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughTex = new THREE.CanvasTexture(r);
  map.wrapS = roughTex.wrapS = THREE.RepeatWrapping; // per litUV
  return { map, rough: roughTex };
}
