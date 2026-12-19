// Atlante procedurale del kit di facciata (finestre con contorno in pietra d'Istria,
// persiane verdi, porte, vetrine). Disegnato su canvas: nessun asset esterno.
import * as THREE from 'three';

export const TILE = { WIN: 0, WIN_CLOSED: 1, DOOR: 2, SHOP: 3, SHUTTER: 4, STONE: 5, IND: 6, WIN_FAR: 7 } as const;
const COLS = 4, ROWS = 2, S = 256;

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

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughTex = new THREE.CanvasTexture(r);
  map.wrapS = roughTex.wrapS = THREE.RepeatWrapping; // per litUV
  return { map, rough: roughTex };
}
