// Atlante procedurale del kit di facciata (finestre con contorno in pietra d'Istria,
// persiane verdi, porte, vetrine). Disegnato su canvas: nessun asset esterno.
import * as THREE from 'three';

export const TILE = { WIN: 0, WIN_CLOSED: 1, DOOR: 2, SHOP: 3, SHUTTER: 4, STONE: 5, IND: 6, WIN_FAR: 7,
  // luoghi speciali (kit.ts)
  TALL: 8, ARCH: 9, CLOCK: 10, PORTAL: 11, FLAGS: 12, SIGNS: 13, BELL: 14, WATER: 15, METAL: 16, ROSE: 17, ARCADE: 18, NICHES: 19 } as const;
const COLS = 4, ROWS = 5, S = 256;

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

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughTex = new THREE.CanvasTexture(r);
  map.wrapS = roughTex.wrapS = THREE.RepeatWrapping; // per litUV
  return { map, rough: roughTex };
}
