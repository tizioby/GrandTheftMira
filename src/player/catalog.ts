// Catalogo dei vestiti: ogni capo è una forma (SPECS in shellcore.ts) più una fantasia (pattern.ts), con colori, prezzo e
// stili di negozio che lo vendono. Qui solo dati: cappelli e maschere si disegnano in headgear.ts.
import type { Skin } from './pattern';
import type { Fabric } from './shellcore';

export type Slot = 'top' | 'legs' | 'shoes' | 'hat' | 'face' | 'back';
/** stili dei negozi; base = quello che Santiago ha già dall'inizio */
export type Style = 'elegante' | 'strada' | 'sport' | 'lavoro' | 'retro' | 'mare' | 'scarpe' | 'casa' | 'outlet';
export interface Garment extends Skin {
  id: string; name: string; slot: Slot; /** forma (chiave di SPECS) o disegno di headgear */ base: string;
  price: number; styles: Style[]; colors: string[]; fabric?: Fabric; rough?: number;
  /** fa parte di un costume da trovare: non si compra */ costume?: string;
}
const L = '#f4f3ef', N = '#17181c', NAVY = '#1c2f4d', GR = '#7d8794', BOR = '#6e1a2a', GRN = '#2f4b2f', CAM = '#b98a55', BEI = '#cdbb98', BRO = '#5a3a2a', RED = '#c3202f', BLU = '#2a5fb8', YEL = '#e8b62c', PNK = '#ff3d81', ORA = '#e8702a', SKY = '#8fc3e6', TEA = '#1f7f86';
const DEN = ['#2d4766', '#1d2a3c', '#5d83ab', '#1b1b1d', '#9fb4c6'];
const g = (slot: Slot) => (id: string, name: string, base: string, price: number, styles: Style[], colors: string[], k: Partial<Garment> = {}): Garment => ({ id, name, slot, base, price, styles, colors, ...k });
const T = g('top'), P = g('legs'), S = g('shoes'), H = g('hat'), F = g('face'), B = g('back');
const E: Style = 'elegante', R: Style = 'strada', O: Style = 'sport', W: Style = 'lavoro', V: Style = 'retro', M: Style = 'mare', K: Style = 'scarpe', C: Style = 'casa';
const shirt = (c: string, tie?: string, y = 1.17, w = 0.066) => ({ y, w, c, tie });

export const GARMENTS: Garment[] = [
  // ---------- magliette ----------
  T('t-righe', 'Marinara a righe', 'longtee', 45, [M, V], [L, '#efe6d2'], { p: 'righe', s: 0.042, c2: NAVY }), T('t-righe-corta', 'Maglietta a righe', 'tshirt', 30, [M, R], [L, YEL, SKY], { p: 'righe', s: 0.055, c2: RED }),
  T('t-mira', 'Maglietta MIRA', 'tshirt', 25, [R], [N, NAVY, BOR], { p: 'stampa', s: 0.25, art: 'mira' }), T('t-sole', 'Maglietta Riviera', 'tshirt', 25, [M, R], [N, TEA, L], { p: 'stampa', s: 0.26, art: 'sole' }),
  T('t-spritz', 'Maglietta Ora d\'aria', 'tshirt', 25, [M, R], [NAVY, GRN, N], { p: 'stampa', s: 0.25, art: 'spritz' }), T('t-teschio', 'Maglietta Nervi scoperti', 'tshirt', 30, [R], [N, BOR], { p: 'stampa', s: 0.25, art: 'teschio' }),
  T('t-saetta', 'Maglietta Saetta', 'tshirt', 25, [R, O], [BLU, RED, N], { p: 'stampa', s: 0.24, art: 'saetta' }), T('t-cuore', 'Maglietta Cuore', 'tshirt', 25, [R, V], [L, SKY], { p: 'stampa', s: 0.2, art: 'cuore' }),
  T('t-leone', 'Maglietta San Marco', 'tshirt', 30, [M, W], [BOR, RED, NAVY], { p: 'stampa', s: 0.25, art: 'leone' }), T('t-onde', 'Maglietta Lido Surf', 'tshirt', 30, [M, O], [NAVY, TEA, N], { p: 'stampa', s: 0.26, art: 'onde' }),
  T('t-rock', 'Maglietta I Pali del Brenta', 'tshirt', 30, [V, R], [N, '#3a3a3e'], { p: 'stampa', s: 0.26, art: 'rock' }), T('t-pesca', 'Maglietta Pesca e basta', 'tshirt', 20, [W, M], [GRN, NAVY, BEI], { p: 'stampa', s: 0.26, art: 'pesce' }),
  T('t-officina', 'Maglietta Officina Cozzi', 'tshirt', 25, [W], [NAVY, N], { p: 'stampa', s: 0.27, art: 'officina', back: true }), T('t-staff', 'Maglietta Staff', 'tshirt', 30, [R, W], [N], { p: 'stampa', s: 0.3, art: 'security', back: true }),
  T('t-tiedye', 'Maglietta psichedelica', 'tshirt', 35, [V], [YEL, PNK, '#6ac46a'], { p: 'tiedye', s: 0.2, c2: '#e8418a', c3: '#3f6fd8' }), T('t-mimetica', 'Maglietta mimetica', 'tshirt', 30, [W, R], ['#6d7350'], { p: 'mimetico', s: 0.11, c2: '#3b4429', c3: '#8a7550' }),
  T('t-pois', 'Maglietta a pois', 'tshirt', 28, [V], [L, NAVY, BOR], { p: 'pois', s: 0.055, c2: RED }), T('t-bicolore', 'Maglietta bicolore', 'tshirt', 28, [R, O], [L, YEL], { p: 'bicolore', s: 1.24, c2: NAVY }),
  T('t-sfumata', 'Maglietta sfumata', 'tshirt', 30, [M, R], ['#ff8a4a', '#3ac0c8'], { p: 'sfumato', s: 1.17, c2: '#c21f6a' }), T('t-baseball', 'Baseball maniche lunghe', 'longtee', 35, [V, O], [L, '#d8d2c4'], { p: 'maniche', c2: RED }),
  T('t-lunga', 'Maglia a maniche lunghe', 'longtee', 30, [R, C], [N, L, GR, BOR, GRN]), T('t-ombra', 'Canottiera a righe', 'tank', 20, [M], [L], { p: 'righe', s: 0.04, c2: BLU }),
  T('t-leopardo', 'Canottiera leopardata', 'tank', 35, [V], ['#d9a860'], { p: 'leopardo', s: 0.05, c2: '#1c120a', c3: '#b06a28' }),
  // ---------- polo e camicie ----------
  T('p-righe', 'Polo a righe', 'polo', 55, [M, E], [L, NAVY], { p: 'righe', s: 0.09, c2: '#2f7f5a' }), T('p-rugby', 'Polo da rugby', 'polo', 60, [O, M], [BOR, NAVY], { p: 'righe', s: 0.13, c2: '#ecdcae' }), T('p-fascia', 'Polo con fascia', 'polo', 55, [E, O], [L, N], { p: 'fascia', s: 1.27, c2: RED, c3: NAVY }),
  T('c-gessata', 'Camicia gessata', 'shirt', 80, [E], [L, SKY, '#e8c8d0'], { p: 'gessato', s: 0.022, c2: BLU }), T('c-seta', 'Camicia di seta', 'shirt', 140, [E], [BOR, N, '#1f5c50', '#c9a24a'], { fabric: 'silk', rough: 0.35 }),
  T('c-quadretti', 'Camicia a quadretti', 'shirt', 60, [E, V], [L], { p: 'quadretti', s: 0.024, c2: BLU }), T('c-barocca', 'Camicia barocca', 'bowling', 190, [E], [N], { p: 'figure', s: 0.1, art: 'drago', fabric: 'silk', rough: 0.35 }),
  T('c-hawaii', 'Camicia hawaiana', 'bowling', 60, [M], [RED, TEA, NAVY, '#e8903a'], { p: 'fiori', s: 0.12, c2: L, c3: YEL }), T('c-palme', 'Camicia con le palme', 'bowling', 60, [M], ['#8fd0d8', '#f2c8a0', L], { p: 'figure', s: 0.115, art: 'palme' }),
  T('c-ananas', 'Camicia con gli ananas', 'bowling', 60, [M], [TEA, NAVY, PNK], { p: 'figure', s: 0.1, art: 'ananas' }), T('c-bowling', 'Camicia da bowling', 'bowling', 65, [V], [L, SKY], { p: 'strisce', s: 0.17, c2: N }), T('c-lino', 'Camicia di lino corta', 'bowling', 55, [M, E], [L, BEI, SKY], { fabric: 'twill', rough: 0.9 }),
  T('c-boscaiolo', 'Camicia da boscaiolo', 'flannel', 55, [W, V], [RED, '#c98a2a', '#2f6b4a'], { p: 'quadretti', s: 0.085, c2: N }), T('c-tartan', 'Camicia tartan', 'flannel', 60, [W, V, R], [GRN, NAVY, BOR], { p: 'tartan', s: 0.1, c2: N, c3: YEL }), T('c-jeans', 'Camicia di jeans', 'flannel', 60, [W, V], DEN, { fabric: 'denim' }),
  // ---------- maglioni e felpe ----------
  T('m-girocollo', 'Maglione girocollo', 'sweater', 70, [E, V], [BEI, NAVY, GR, BOR, GRN]), T('m-collo-alto', 'Dolcevita', 'turtle', 80, [E, V], [N, L, CAM, '#4a5a48']), T('m-nordico', 'Maglione nordico', 'sweater', 80, [V, W], [RED, NAVY, GRN], { p: 'nordico', c2: L, c3: RED }),
  T('m-rombi', 'Maglione a rombi', 'sweater', 75, [V, E], ['#c9b48a', GR], { p: 'rombi', s: 0.115, c2: BOR, c3: NAVY }), T('m-righe', 'Maglione a righe', 'sweater', 70, [V, M], [L, '#c87a3a'], { p: 'righe', s: 0.12, c2: '#7a3420' }), T('m-cardigan', 'Cardigan con camicia', 'cardigan', 90, [V, C], [CAM, GR, GRN, BOR], { open: shirt(L, undefined, 1.21, 0.064) }),
  T('m-costine', 'Maglione a costine', 'sweater', 75, [M, E], [L, NAVY, '#c8a23a'], { p: 'costine', s: 0.028 }), T('m-zigzag', 'Maglia a zigzag', 'polo', 40, [V], [YEL, L], { p: 'fulmine', s: 1.12, c2: N, c3: N }),
  T('f-mimetica', 'Felpa mimetica', 'hoodie', 65, [R], ['#7b8088', '#6d7350'], { p: 'mimetico', s: 0.13, c2: '#2c3036', c3: '#a9adb2' }), T('f-tiedye', 'Felpa psichedelica', 'hoodie', 70, [R, V], ['#6a4ad0', '#28a8a0'], { p: 'tiedye', s: 0.2, c2: '#e85aa0', c3: '#f0b43a' }), T('f-meta', 'Felpa metà e metà', 'hoodie', 70, [R], [N, L], { p: 'meta', c2: RED }),
  T('f-blocchi', 'Felpa a blocchi', 'hoodie', 65, [R, O], [PNK, SKY, YEL], { p: 'bicolore', s: 1.22, c2: N }), T('f-saetta', 'Felpa Saetta', 'hoodie', 65, [R], [N, GR], { p: 'stampa', s: 0.24, art: 'saetta', back: true }),
  // ---------- sport ----------
  T('s-calcio-righe', 'Maglia da calcio a strisce', 'jersey', 60, [O], [N, BLU], { p: 'strisce', s: 0.085, c2: L }), T('s-calcio-10', 'Maglia da calcio 10', 'jersey', 65, [O], [SKY, BOR, ORA], { p: 'stampa', s: 0.27, art: 'dieci', back: true, c2: L }), T('s-calcio-banda', 'Maglia con la fascia', 'jersey', 60, [O], [L, YEL], { p: 'tracolla', s: 0.05, c2: RED }),
  T('s-basket', 'Canotta da basket', 'bball', 55, [O, R], [BOR, BLU, N], { p: 'stampa', s: 0.24, art: 'sette', c2: YEL }), T('s-ciclista', 'Maglia da ciclista', 'jersey', 70, [O], [YEL, PNK, L], { p: 'fascia', s: 1.3, c2: L, c3: RED }), T('s-corsa', 'Maglia da corsa', 'jersey', 45, [O], [ORA, '#b8e01f', TEA], { p: 'sfumato', s: 1.2, c2: N }),
  T('s-tuta-banda', 'Giacca tuta bicolore', 'tracktop', 75, [O, R], [NAVY, GRN, RED], { p: 'bicolore', s: 1.3, c2: L }), T('s-kway', 'Giacca a vento', 'windbreaker', 80, [O, M], [BLU, ORA, YEL, RED], { p: 'bicolore', s: 1.27, c2: NAVY }),
  // ---------- giacche ----------
  T('g-jeans', 'Giacca di jeans', 'denimj', 90, [V, R], DEN, { c2: '#e8dcc0' }), T('g-jeans-pelo', 'Giacca di jeans imbottita', 'denimj', 120, [W, V], DEN, { c2: '#f0e4c8', p: 'slavato', s: 0.05 }), T('g-college', 'Giacca college', 'jacket', 110, [R, V], [BOR, NAVY, GRN], { p: 'maniche', c2: '#ece4d2' }),
  T('g-piumino', 'Piumino', 'puffer', 150, [R, W], [RED, N, YEL, BLU, '#8a8f96'], { p: 'trapunta', s: 0.072 }), T('g-gilet', 'Gilet imbottito', 'puffvest', 90, [W, M], [GRN, NAVY, ORA], { p: 'trapunta', s: 0.072 }), T('g-moto', 'Giacca da moto', 'racer', 220, [R, O], [N, RED, L], { c2: L }), T('g-moto-saetta', 'Giacca da pista', 'racer', 260, [O], [BLU, '#2fa84a'], { c2: YEL, p: 'bicolore', s: 1.26 }),
  T('g-drago', 'Bomber col drago', 'jacket', 160, [R], [N, BOR, '#1f5c50'], { p: 'stampa', s: 0.3, art: 'drago', back: true, fabric: 'silk', rough: 0.35 }), T('g-mimetico', 'Bomber mimetico', 'jacket', 95, [W, R], ['#6d7350'], { p: 'mimetico', s: 0.13, c2: '#3b4429', c3: '#8a7550' }), T('g-parka', 'Parka con pelliccia', 'parka', 170, [W, R], [GRN, N, CAM], { c2: '#cbb48c' }),
  T('g-impermeabile', 'Impermeabile', 'raincoat', 110, [W, M], [YEL, NAVY, RED]), T('g-pelle-marrone', 'Giacca di pelle vissuta', 'racer', 230, [V], [BRO, '#7a4a28'], { c2: '#3a2418' }), T('g-scamosciata', 'Chiodo borchiato', 'leather', 210, [V, R], [N, RED], { p: 'pois', s: 0.05, c2: '#c9ccd2' }),
  // ---------- eleganti ----------
  T('e-blazer', 'Giacca blu', 'blazer', 220, [E], [NAVY, N, GR, BRO], { open: shirt(L) }), T('e-completo', 'Giacca e cravatta', 'blazer', 260, [E], [N, NAVY, '#4a4e56'], { open: shirt(L, BOR) }), T('e-gessato', 'Giacca gessata', 'blazer', 320, [E, V], [NAVY, N], { p: 'gessato', s: 0.03, c2: '#c9ccd4', open: shirt(SKY, NAVY) }),
  T('e-tweed', 'Giacca di tweed', 'blazer', 240, [V], ['#8a7350', '#6a6f5a'], { p: 'quadretti', s: 0.035, c2: '#4a3a28', open: shirt('#e8dcc0', '#7a4a20') }), T('e-velluto', 'Giacca di velluto', 'blazer', 280, [E, V], [BOR, '#1f3f38', '#3a2458'], { fabric: 'corduroy', open: shirt(N) }), T('e-bianca', 'Giacca bianca', 'blazer', 300, [E, M], [L, '#e8d8c0'], { open: shirt('#e8a0b8', undefined, 1.17, 0.07) }),
  T('e-smoking', 'Smoking', 'tux', 480, [E], [N, NAVY, BOR], { c2: '#0c0c0e', open: shirt(L, '#0c0c0e', 1.12, 0.074) }), T('e-lustrini', 'Giacca di lustrini', 'tux', 550, [E], ['#c9a24a', '#b0b6c0', '#c2286a'], { p: 'lustrini', s: 0.012, c2: '#f2dc9a', open: shirt(N, '#c9a24a', 1.12, 0.074) }),
  T('e-gilet', 'Camicia e panciotto', 'vest', 150, [E, V], [GR, NAVY, BRO], { p: 'maniche', c2: L, open: { y: 1.25, w: 0.064, c: L, tie: BOR } }), T('e-bretelle', 'Camicia con bretelle', 'braces', 95, [E, V], [L, SKY, '#e8dcc0'], { c2: BOR }),
  T('e-cappotto', 'Cappotto di lana', 'coat', 380, [E], [CAM, N, GR, NAVY], { open: shirt(L, NAVY, 1.2, 0.062) }), T('e-trench', 'Trench', 'trench', 320, [E, V], [BEI, N, '#4a5240'], { open: shirt(L, undefined, 1.24, 0.06) }), T('e-scozzese', 'Cappotto scozzese', 'coat', 360, [V], [CAM, BOR], { p: 'tartan', s: 0.13, c2: '#4a3a28', c3: L, open: shirt(N, undefined, 1.2, 0.062) }),
  // ---------- lavoro ----------
  T('l-tuta', 'Tuta da meccanico', 'jumpsuit', 60, [W], [NAVY, RED, GR, ORA]), T('l-alta', 'Giacca alta visibilità', 'windbreaker', 50, [W], [ORA, '#d8e82a'], { p: 'catarifrangente', c2: '#d8dce0', c3: '#6a7078' }), T('l-cucina', 'Giacca da cuoco', 'flannel', 55, [W], [L, N], { fabric: 'twill' }),
  // ---------- casa ----------
  T('h-pigiama', 'Pigiama a righe', 'flannel', 40, [C], [SKY, '#e8c8d0', L], { p: 'strisce', s: 0.04, c2: '#5a78a8', fabric: 'silk' }), T('h-papere', 'Pigiama con le paperelle', 'flannel', 45, [C], [SKY, '#5a9ad0'], { p: 'figure', s: 0.11, art: 'paperelle', fabric: 'jersey' }), T('h-cuori', 'Pigiama con i cuori', 'flannel', 45, [C], [L, '#f2b8c8'], { p: 'figure', s: 0.08, art: 'cuori', fabric: 'jersey' }),
  T('h-vestaglia', 'Vestaglia di seta', 'robe', 130, [C, E], [BOR, NAVY, '#1f5c50'], { c2: '#c9a24a', fabric: 'silk', rough: 0.35 }), T('h-accappatoio', 'Accappatoio', 'robe', 55, [C, M], [L, SKY, '#e8c8d0'], { c2: '#ffffff' }), T('h-leopardo', 'Vestaglia leopardata', 'robe', 150, [C], ['#d9a860'], { p: 'leopardo', s: 0.06, c2: '#1c120a', c3: '#b06a28' }),

  // ---------- pantaloni ----------
  P('j-stretti', 'Jeans stretti', 'slim', 65, [R], DEN), P('j-slavati', 'Jeans slavati', 'jeans', 60, [R, V], DEN, { p: 'slavato', s: 0.05, c2: '#a9c2da' }), P('j-strappati', 'Jeans strappati', 'slim', 75, [R], DEN, { p: 'strappato' }), P('j-zampa', 'Jeans a zampa', 'flare', 70, [V], DEN), P('j-larghi', 'Jeans larghi', 'baggy', 65, [R], DEN), P('j-corti', 'Pantaloncini di jeans', 'jshorts', 45, [M, V], DEN),
  P('v-coste', 'Pantaloni a coste', 'cordp', 70, [V], [CAM, BRO, GRN, BOR]), P('v-zampa-fiori', 'Zampa a fiori', 'flare', 75, [V], [ORA, '#6a3a78'], { p: 'fiori', s: 0.1, c2: YEL, c3: L, fabric: 'twill' }), P('v-tartan', 'Pantaloni tartan', 'cordp', 70, [V], [RED, GRN], { p: 'tartan', s: 0.09, c2: N, c3: L, fabric: 'twill' }), P('v-pelle', 'Pantaloni di pelle', 'skinnyl', 160, [V, R], [N, BRO, RED]),
  P('e-pant', 'Pantaloni eleganti', 'suitp', 110, [E], [N, NAVY, GR, BRO, L]), P('e-pant-gessati', 'Pantaloni gessati', 'suitp', 130, [E, V], [NAVY, N], { p: 'gessato', s: 0.03, c2: '#c9ccd4' }), P('e-pant-tweed', 'Pantaloni di tweed', 'suitp', 120, [V], ['#8a7350', '#6a6f5a'], { p: 'quadretti', s: 0.035, c2: '#4a3a28' }), P('e-pant-smoking', 'Pantaloni da smoking', 'suitp', 180, [E], [N, NAVY, BOR], { p: 'banda', s: 0.012, c2: '#0a0a0c' }),
  P('e-kilt', 'Kilt', 'kilt', 140, [V], [RED, GRN, NAVY], { p: 'tartan', s: 0.1, c2: N, c3: YEL }),
  P('s-jogger', 'Pantaloni jogger', 'jogger', 50, [O, R, C], [GR, N, NAVY, GRN]), P('s-tuta-banda', 'Tuta con la banda', 'jogger', 60, [O, R], [NAVY, RED, GRN], { p: 'banda', s: 0.024, c2: L }), P('s-calcio', 'Pantaloncini da calcio', 'gymshorts', 35, [O], [L, N, BLU], { c2: N }), P('s-basket', 'Pantaloncini da basket', 'gymshorts', 40, [O, R], [BOR, BLU, N], { p: 'banda', s: 0.03, c2: YEL }),
  P('s-ciclista', 'Pantaloncini da ciclista', 'swim', 50, [O], [N], { fabric: 'nylon', p: 'banda', s: 0.03, c2: YEL }), P('s-corsa', 'Calzamaglia da corsa', 'leggings', 45, [O], [N, NAVY], { p: 'banda', s: 0.016, c2: ORA }),
  P('m-costume', 'Costume a pantaloncino', 'swim', 30, [M], [BLU, ORA, TEA, RED]), P('m-fiori', 'Costume a fiori', 'swim', 35, [M], [TEA, RED, NAVY], { p: 'fiori', s: 0.1, c2: L, c3: YEL }), P('m-ancore', 'Costume con le ancore', 'swim', 35, [M], [NAVY, RED], { p: 'figure', s: 0.085, art: 'ancore' }), P('m-lino', 'Pantaloni di lino', 'pajamap', 65, [M, E], [L, BEI, SKY], { fabric: 'twill' }), P('m-bermuda', 'Bermuda a quadri', 'shorts', 45, [M], [BEI, SKY], { p: 'quadretti', s: 0.07, c2: '#7a5a3a' }),
  P('l-lavoro', 'Pantaloni da lavoro', 'workp', 55, [W], [GR, NAVY, CAM], { c2: N }), P('l-mimetici', 'Pantaloni mimetici', 'cargo', 55, [W, R], ['#6d7350'], { p: 'mimetico', s: 0.13, c2: '#3b4429', c3: '#8a7550' }), P('l-alta', 'Pantaloni alta visibilità', 'workp', 45, [W], [ORA, '#d8e82a'], { p: 'catarifrangente', c2: '#d8dce0', c3: '#6a7078' }), P('l-tuta', 'Tuta da meccanico (sotto)', 'jumpp', 40, [W], [NAVY, RED, GR, ORA]),
  P('h-pigiama', 'Pigiama a righe (sotto)', 'pajamap', 30, [C], [SKY, '#e8c8d0', L], { p: 'strisce', s: 0.04, c2: '#5a78a8' }), P('h-papere', 'Pigiama paperelle (sotto)', 'pajamap', 35, [C], [SKY, '#5a9ad0'], { p: 'figure', s: 0.11, art: 'paperelle' }), P('h-boxer', 'Boxer con i cuori', 'swim', 18, [C], [L, RED], { p: 'figure', s: 0.075, art: 'cuori', fabric: 'jersey' }), P('h-pizze', 'Boxer con le pizze', 'swim', 18, [C], [GRN, NAVY], { p: 'figure', s: 0.08, art: 'pizze', fabric: 'jersey' }),

  // ---------- scarpe ----------
  S('x-corsa', 'Scarpe da corsa', 'runner', 95, [K, O], [L, '#b8e01f', N, ORA], { c2: BLU }), S('x-corsa-neon', 'Corsa neon', 'runner', 120, [K, O], [PNK, '#28d0c0'], { c2: YEL }), S('x-scacchi', 'Ginnastica a scacchi', 'sneakers', 65, [K, R], [L], { p: 'quadretti', s: 0.03, c2: N }), S('x-fiamme', 'Alte leopardate', 'hightop', 80, [K, R], ['#d9a860'], { p: 'leopardo', s: 0.04, c2: '#1c120a', c3: '#b06a28' }), S('x-tela', 'Alte di tela', 'hightop', 55, [K, R, V], [RED, N, NAVY, YEL]), S('x-mimetiche', 'Ginnastica mimetiche', 'sneakers', 70, [K, R], ['#6d7350'], { p: 'mimetico', s: 0.07, c2: '#3b4429', c3: '#8a7550' }),
  S('x-mocassini', 'Mocassini', 'loafer', 130, [K, E, M], [BRO, N, BOR, NAVY]), S('x-lucide', 'Eleganti lucide', 'dress', 160, [K, E], [N, '#7a3a1c', L], { rough: 0.12 }), S('x-bicolore', 'Eleganti bicolore', 'dress', 150, [K, V], [L], { p: 'righe', s: 0.09, c2: N }), S('x-espadrillas', 'Espadrillas', 'espadrille', 30, [K, M], [NAVY, RED, BEI]), S('x-esp-righe', 'Espadrillas a righe', 'espadrille', 32, [K, M], [L], { p: 'righe', s: 0.02, c2: BLU }),
  S('x-anfibi', 'Anfibi', 'combat', 120, [K, W, R], [N, BRO, BOR]), S('x-cowboy', 'Stivali da cowboy', 'cowboy', 180, [K, V], [BRO, N, L, RED], { c2: '#d8b46a' }), S('x-pitone', 'Stivali di pitone', 'cowboy', 260, [K, V], ['#b0a284'], { p: 'leopardo', s: 0.03, c2: '#3a3428', c3: '#d8d0b8' }), S('x-gomma', 'Stivali di gomma', 'rubber', 25, [K, W, M], [GRN, YEL, RED, N]), S('x-lavoro', 'Scarponi da lavoro', 'boots', 80, [K, W], [CAM, N]), S('x-moon', 'Doposci', 'moon', 70, [K, W], [L, BLU, RED], { p: 'trapunta', s: 0.06 }),
  S('x-ciabatte', 'Ciabatte', 'slipper', 15, [K, C, M], [BLU, N, RED]), S('x-pantofole', 'Pantofole scozzesi', 'slipper', 25, [C], [RED, GRN], { p: 'tartan', s: 0.04, c2: N, c3: YEL }), S('x-infradito', 'Infradito', 'flipflop', 12, [K, M], [ORA, TEA, N]), S('x-sandali', 'Sandali di cuoio', 'sandal', 45, [K, M], [BRO, CAM]),

  // ---------- cappelli ----------
  H('k-cappellino', 'Cappellino', 'cap', 25, [R, O], [N, RED, NAVY, L]), H('k-indietro', 'Cappellino al contrario', 'capback', 25, [R], [N, RED, BLU]), H('k-lana', 'Berretto di lana', 'beanie', 20, [W, R], [N, BOR, GR, YEL]), H('k-pescatore', 'Cappello da pescatore', 'bucket', 25, [M, W], [BEI, GRN, NAVY]), H('k-coppola', 'Coppola', 'coppola', 45, [V, E], [GR, BRO, N]), H('k-basco', 'Basco', 'basco', 40, [V], [N, BOR, NAVY]),
  H('k-borsalino', 'Cappello di feltro', 'fedora', 110, [E, V], [GR, N, CAM]), H('k-cilindro', 'Cilindro', 'tophat', 160, [E], [N, GR]), H('k-panama', 'Panama', 'fedora', 90, [M, E], ['#efe6cc'], { c2: N }), H('k-paglia', 'Cappello di paglia', 'straw', 30, [M, W], ['#d8b46a']), H('k-cowboy', 'Cappello da cowboy', 'cowboyhat', 95, [V], [BRO, N, L]),
  H('k-fascia', 'Fascia di spugna', 'headband', 12, [O], [L, RED, BLU]), H('k-cuffie', 'Cuffie', 'headphones', 90, [R, O], [N, L, PNK]), H('k-cantiere', 'Casco da cantiere', 'hardhat', 30, [W], [YEL, L, ORA]), H('k-casco', 'Casco integrale', 'helmet', 180, [O], [RED, N, L, BLU]), H('k-notte', 'Berretto da notte', 'nightcap', 15, [C], [SKY, L, RED]),
  // ---------- occhiali e viso ----------
  F('o-neri', 'Occhiali da sole', 'sun', 40, [R, M], [N, BRO]), F('o-goccia', 'Occhiali a goccia', 'aviator', 120, [E, M, W], ['#c9a24a', '#b8bcc4']), F('o-tondi', 'Occhiali tondi', 'roundg', 60, [V], [N, '#c9a24a']), F('o-vista', 'Occhiali da vista', 'reading', 70, [E, V], [N, BRO]), F('o-sport', 'Occhiali sportivi', 'shield', 90, [O], [ORA, BLU, '#8ad03a']), F('o-cuore', 'Occhiali a cuore', 'hearts', 35, [M, R], [PNK, RED]), F('o-bandana', 'Bandana sul viso', 'bandana', 20, [R], [RED, N, BLU]), F('o-notte', 'Mascherina sulla fronte', 'sleepmask', 12, [C], [NAVY, PNK]),
  // ---------- sulla schiena ----------
  B('b-zaino', 'Zaino', 'backpack', 60, [R, O], [N, RED, BLU, GRN]), B('b-trekking', 'Zaino da montagna', 'trekpack', 130, [W, O], [ORA, GRN, BLU], { c2: '#5a6a78' }), B('b-tracolla', 'Borsa a tracolla', 'satchel', 110, [E, V], [BRO, N, CAM]), B('b-mantellina', 'Mantellina', 'shortcape', 90, [V], [BOR, N]),
];

// ---------- costumi ----------
export interface Costume { id: string; name: string; hint: string; /** missione secondaria che lo regala (altrimenti è nascosto, posti in world/trunks.ts) */ mission?: string; /** capo per ogni posto del corpo (id, colore) */ look: Partial<Record<Slot, [string, string]>> & { hair?: string } }
const cos = (costume: string) => (it: Garment): Garment => ({ ...it, costume, styles: [], price: 0 });
const put = (c: string, ...l: Garment[]) => GARMENTS.push(...l.map(cos(c)));
put('drugo', T('z-drugo', 'Camicia bianca e bretelle', 'braces', 0, [], [L], { c2: '#dcdad2' }), P('z-drugo', 'Pantaloni bianchi', 'suitp', 0, [], [L]), S('z-drugo', 'Anfibi neri', 'combat', 0, [], [N]), H('z-drugo', 'Bombetta nera', 'bowler', 0, [], [N]), F('z-drugo', 'Ciglia finte', 'lash', 0, [], [N]), B('z-drugo', 'Bastone', 'cane', 0, [], ['#1a1614']));
put('pipistrello', T('z-pipistrello', 'Tuta corazzata', 'bodysuit', 0, [], ['#3a3d45'], { c2: '#c9a23a', gloves: '#121318' }), P('z-pipistrello', 'Calzamaglia grigia', 'leggings', 0, [], ['#3a3d45']), S('z-pipistrello', 'Stivali neri', 'rubber', 0, [], ['#121318'], { rough: 0.5 }), H('z-pipistrello', 'Cappuccio con le orecchie', 'cowl', 0, [], ['#121318']), B('z-pipistrello', 'Mantello nero', 'cape', 0, [], ['#121318']));
put('peste', T('z-peste', 'Tunica del dottore', 'gown', 0, [], ['#1b1a1c'], { gloves: '#3a2616' }), P('z-peste', 'Pantaloni neri', 'chino', 0, [], [N]), S('z-peste', 'Stivali del dottore', 'boots', 0, [], ['#1a1412']), H('z-peste', 'Cappello a falda larga', 'plaguehat', 0, [], ['#171618']), F('z-peste', 'Maschera col becco', 'plague', 0, [], ['#cbb48c']));
put('scheletro', T('z-scheletro', 'Tuta con le ossa', 'skinsuit', 0, [], ['#101013'], { p: 'scheletro', c2: '#efe9d8' }), P('z-scheletro', 'Calzamaglia con le ossa', 'leggings', 0, [], ['#101013'], { p: 'scheletro', c2: '#efe9d8' }), S('z-scheletro', 'Scarpe nere', 'sneakers', 0, [], [N]), F('z-scheletro', 'Maschera da teschio', 'skull', 0, [], ['#efe9d8']));
put('astronauta', T('z-astronauta', 'Tuta spaziale', 'space', 0, [], ['#e6e8ea'], { gloves: '#9aa2aa' }), P('z-astronauta', 'Pantaloni spaziali', 'spacep', 0, [], ['#e6e8ea']), S('z-astronauta', 'Stivali lunari', 'moon', 0, [], ['#d4d8dc']), H('z-astronauta', 'Casco spaziale', 'spacehelmet', 0, [], ['#e6e8ea']), B('z-astronauta', 'Zaino vitale', 'lifesupport', 0, [], ['#e6e8ea']));
put('spaventapasseri', T('z-spavento', 'Camicia rattoppata', 'flannel', 0, [], ['#b06a34'], { p: 'quadretti', s: 0.07, c2: '#5a2a18' }), P('z-spavento', 'Pantaloni rattoppati', 'workp', 0, [], ['#5a5138'], { p: 'strappato', c2: '#b89a4a' }), S('z-spavento', 'Scarponi infangati', 'boots', 0, [], ['#4a3622']), H('z-spavento', 'Cappellaccio di paglia', 'strawrag', 0, [], ['#c9a04e']), F('z-spavento', 'Sacco cucito', 'sack', 0, [], ['#b89a68']));
put('palombaro', T('z-palombaro', 'Scafandro di tela', 'diver', 0, [], ['#9a8a62'], { gloves: '#5a3a22' }), P('z-palombaro', 'Scafandro (gambe)', 'diverp', 0, [], ['#9a8a62']), S('z-palombaro', 'Scarpe di piombo', 'moon', 0, [], ['#4a4438']), H('z-palombaro', 'Elmo di rame', 'divinghelmet', 0, [], ['#b87333']));
put('banda', T('z-banda', 'Tuta rossa col cappuccio', 'jumphood', 0, [], ['#b8161f']), P('z-banda', 'Tuta rossa (gambe)', 'jumpp', 0, [], ['#b8161f']), S('z-banda', 'Anfibi da colpo', 'combat', 0, [], [N]), F('z-banda', 'Maschera coi baffi', 'baffi', 0, [], ['#ecd6bc']));
put('vendetta', T('z-vendetta', 'Tuta gialla', 'racer', 0, [], ['#f2c41c'], { c2: '#17181c', p: 'banda', s: 0.016 }), P('z-vendetta', 'Pantaloni gialli', 'skinnyl', 0, [], ['#f2c41c'], { p: 'banda', s: 0.018, c2: '#17181c' }), S('z-vendetta', 'Scarpe gialle', 'sneakers', 0, [], ['#f2c41c'], { p: 'righe', s: 0.06, c2: '#17181c' }));
put('natale', T('z-natale', 'Giubba rossa', 'santa', 0, [], ['#c01822'], { gloves: '#15110e' }), P('z-natale', 'Pantaloni rossi', 'baggy', 0, [], ['#c01822'], { fabric: 'fleece' }), S('z-natale', 'Stivaloni neri', 'combat', 0, [], ['#15110e']), H('z-natale', 'Berretto rosso', 'santahat', 0, [], ['#c01822']), F('z-natale', 'Barba bianca', 'whitebeard', 0, [], ['#f4f1ea']));

put('tenebra', T('z-tenebra', 'Armatura nera', 'dark', 0, [], ['#101114'], { gloves: '#08090a' }), P('z-tenebra', 'Pantaloni di cuoio nero', 'skinnyl', 0, [], ['#101114']), S('z-tenebra', 'Stivali neri lucidi', 'cowboy', 0, [], ['#0b0c0e'], { rough: 0.2, c2: '#0b0c0e' }), H('z-tenebra', 'Elmo nero', 'darkhelmet', 0, [], ['#0b0c0e']), B('z-tenebra', 'Mantello delle tenebre', 'cape', 0, [], ['#0a0b0d']));
put('idraulico', T('z-idraulico', 'Maglia rossa e salopette', 'bib', 0, [], ['#d0202a'], { c2: '#2450b0', gloves: '#f4f3ef' }), P('z-idraulico', 'Salopette blu', 'baggy', 0, [], ['#2450b0']), S('z-idraulico', 'Scarponi da idraulico', 'boots', 0, [], ['#6a3a1c']), H('z-idraulico', 'Berretto da idraulico', 'plumbercap', 0, [], ['#d0202a']), F('z-idraulico', 'Naso e baffoni', 'moustache', 0, [], ['#2a1810']));
put('spettri', T('z-spettri', 'Tuta da acchiappaspettri', 'ghostsuit', 0, [], ['#b8a47c'], { p: 'stampa', s: 0.2, art: 'spettro', back: true, gloves: '#2a2620' }), P('z-spettri', 'Tuta beige (gambe)', 'jumpp', 0, [], ['#b8a47c']), S('z-spettri', 'Stivali da spettri', 'combat', 0, [], [N]), B('z-spettri', 'Zaino cattura spettri', 'protonpack', 0, [], [N]));
put('urlo', T('z-urlo', 'Tunica nera', 'hoodgown', 0, [], ['#0e0e11'], { gloves: '#0a0a0c' }), P('z-urlo', 'Pantaloni neri larghi', 'baggy', 0, [], ['#0e0e11'], { fabric: 'twill' }), S('z-urlo', 'Anfibi neri', 'combat', 0, [], [N]), H('z-urlo', 'Cappuccio nero', 'screamhood', 0, [], ['#0e0e11']), F('z-urlo', 'Maschera urlante', 'scream', 0, [], ['#f2f0ea']));
put('mercenario', T('z-mercenario', 'Tuta rossa e nera', 'bodysuit', 0, [], ['#a8161c'], { p: 'mercenario', c2: '#17181b', gloves: '#17181b' }), P('z-mercenario', 'Calzamaglia rossa e nera', 'leggings', 0, [], ['#a8161c'], { p: 'mercenario', c2: '#17181b' }), S('z-mercenario', 'Stivali rossi e neri', 'combat', 0, [], ['#a8161c']), H('z-mercenario', 'Maschera rossa', 'mercmask', 0, [], ['#a8161c']), B('z-mercenario', 'Due spade', 'swords', 0, [], ['#a8161c']));
put('ninja', T('z-ninja', 'Giacca arancione', 'windbreaker', 0, [], ['#f07a1c'], { p: 'bicolore', s: 1.33, c2: '#17181c' }), P('z-ninja', 'Pantaloni arancioni', 'jogger', 0, [], ['#f07a1c']), S('z-ninja', 'Sandali da ninja', 'sandal', 0, [], ['#1c2f4d']), H('z-ninja', 'Capelli biondi e coprifronte', 'ninjahair', 0, [], ['#f2c62a']), F('z-ninja', 'Segni sulle guance', 'whiskers', 0, [], ['#2a1810']));
put('clown', T('z-clown', 'Giacca viola', 'blazer', 0, [], ['#4a2478'], { open: { y: 1.1, w: 0.075, c: '#d8802a', tie: '#1f7a4a' }, gloves: '#6a3a98' }), P('z-clown', 'Pantaloni viola gessati', 'suitp', 0, [], ['#4a2478'], { p: 'gessato', s: 0.03, c2: '#8a68b8' }), S('z-clown', 'Scarpe bicolore', 'dress', 0, [], [L], { p: 'righe', s: 0.09, c2: '#4a2478' }), H('z-clown', 'Capelli verdi', 'parrucca', 0, [], ['#2f9a3a']), F('z-clown', 'Trucco da clown', 'jokerface', 0, [], ['#f2f0ea']));
put('ferro', T('z-ferro', 'Armatura rossa e oro', 'armor', 0, [], ['#9c0f16'], { p: 'armatura', c2: '#d8a83a', gloves: '#9c0f16' }), P('z-ferro', 'Gambali rossi e oro', 'armorp', 0, [], ['#9c0f16'], { p: 'armatura', c2: '#d8a83a' }), S('z-ferro', 'Stivali corazzati', 'rubber', 0, [], ['#9c0f16'], { rough: 0.22 }), H('z-ferro', 'Casco rosso e oro', 'ironhelmet', 0, [], ['#9c0f16']));
put('ragno', T('z-ragno', 'Tuta con la ragnatela', 'skinsuit', 0, [], ['#c8161e'], { p: 'ragnatela', s: 0.034, c2: '#1f3f9a', c3: '#12080a', gloves: '#c8161e' }), P('z-ragno', 'Calzamaglia blu e rossa', 'leggings', 0, [], ['#c8161e'], { p: 'ragnatela', s: 0.034, c2: '#1f3f9a', c3: '#12080a' }), S('z-ragno', 'Stivaletti rossi', 'rubber', 0, [], ['#c8161e'], { p: 'ragnatela', s: 0.034, c2: '#1f3f9a', c3: '#12080a', rough: 0.7 }), H('z-ragno', 'Maschera da ragno', 'spidermask', 0, [], ['#c8161e']));
put('chimico', T('z-chimico', 'Tuta gialla da laboratorio', 'jumphood', 0, [], ['#f0c81c'], { fabric: 'nylon', gloves: '#2a6fb0' }), P('z-chimico', 'Tuta gialla (gambe)', 'jumpp', 0, [], ['#f0c81c'], { fabric: 'nylon' }), S('z-chimico', 'Stivali di gomma neri', 'rubber', 0, [], [N]), F('z-chimico', 'Maschera antigas', 'respirator', 0, [], ['#3a3d44']));
put('mago', T('z-mago', 'Tunica da mago', 'coat', 0, [], ['#15151a'], { open: { y: 1.12, w: 0.07, c: '#8a8f98', tie: '#a8161c' } }), P('z-mago', 'Pantaloni grigi', 'suitp', 0, [], ['#4a4e56']), S('z-mago', 'Scarpe nere', 'dress', 0, [], [N]), F('z-mago', 'Occhiali tondi e cicatrice', 'wizard', 0, [], [N]), B('z-mago', 'Sciarpa rossa e oro', 'scarf', 0, [], ['#9c1a20'], { c2: '#e0a82a' }));
put('pugile', T('z-pugile', 'Guantoni rossi', 'boxer', 0, [], ['#c3161e']), P('z-pugile', 'Calzoncini a stelle', 'gymshorts', 0, [], ['#1f3f9a'], { p: 'figure', s: 0.075, art: 'stelle', fabric: 'silk', c2: '#f4f3ef' }), S('z-pugile', 'Stivaletti da ring', 'hightop', 0, [], [L]), H('z-pugile', 'Fascia da pugile', 'headband', 0, [], [RED]));
put('volante', T('z-volante', 'Tuta blu con lo stemma', 'bodysuit', 0, [], ['#1c4fb0'], { p: 'stampa', s: 0.2, art: 'stemma', c2: '#f2c41c' }), P('z-volante', 'Calzamaglia blu', 'leggings', 0, [], ['#1c4fb0'], { p: 'mutande', c2: '#c3161e' }), S('z-volante', 'Stivali rossi', 'rubber', 0, [], ['#c3161e'], { rough: 0.6 }), B('z-volante', 'Mantello rosso', 'cape', 0, [], ['#c3161e']));
put('giocatore', T('z-giocatore', 'Tuta verde numerata', 'windbreaker', 0, [], ['#1f7a6a'], { p: 'stampa', s: 0.24, art: 'numero' }), P('z-giocatore', 'Pantaloni verdi', 'jogger', 0, [], ['#1f7a6a'], { p: 'banda', s: 0.012, c2: L }), S('z-giocatore', 'Scarpe bianche', 'sneakers', 0, [], [L]));
put('repop', T('z-repop', 'Giacca rossa con le zip', 'racer', 0, [], ['#c3161e'], { c2: '#17181c', gloves: '#f4f3ef', oneGlove: true }), P('z-repop', 'Pantaloni neri corti', 'suitp', 0, [], [N]), S('z-repop', 'Mocassini neri', 'loafer', 0, [], [N]), H('z-repop', 'Cappello nero', 'fedora', 0, [], ['#17181c'], { c2: '#f4f3ef' }));
put('allenatore', T('z-allenatore', 'Gilet blu', 'trainer', 0, [], ['#1f4fa8'], { p: 'maniche', c2: '#f4f3ef', gloves: '#2f9a4a' }), P('z-allenatore', 'Jeans chiari', 'slim', 0, [], ['#6f93b8']), S('z-allenatore', 'Scarpe nere e bianche', 'hightop', 0, [], [N]), H('z-allenatore', 'Berretto da allenatore', 'trainercap', 0, [], ['#d0202a']), B('z-allenatore', 'Zainetto verde', 'backpack', 0, [], ['#2f7a3a']));
put('cubetti', T('z-cubetti', 'Maglia azzurra a cubetti', 'tshirt', 0, [], ['#1fa8a8'], { p: 'quadretti', s: 0.07, c2: '#1a9292' }), P('z-cubetti', 'Pantaloni viola a cubetti', 'jeans', 0, [], ['#4a4aa0'], { p: 'quadretti', s: 0.07, c2: '#404090', fabric: 'jersey' }), S('z-cubetti', 'Scarpe grigie', 'sneakers', 0, [], ['#6a6a6a']), H('z-cubetti', 'Testa a cubo', 'cubehead', 0, [], ['#b8866a']));
put('pagliaccio', T('z-pagliaccio', 'Costume coi pompon', 'clownsuit', 0, [], ['#d8d4c8'], { c2: '#b8161f', gloves: '#e8e4d8' }), P('z-pagliaccio', 'Brache bianche', 'pajamap', 0, [], ['#d8d4c8']), S('z-pagliaccio', 'Scarpe col pompon', 'boots', 0, [], ['#e8e4d8']), H('z-pagliaccio', 'Capelli rossi', 'clownwig', 0, [], ['#c8461a']), F('z-pagliaccio', 'Faccia da pagliaccio', 'itface', 0, [], ['#f2f0ea']));
put('orco', T('z-orco', 'Gilet di pelle e camicia', 'vest', 0, [], ['#4a3018'], { p: 'maniche', c2: '#e0d4b0', gloves: '#86a82a', open: { y: 1.2, w: 0.07, c: '#e0d4b0' } }), P('z-orco', 'Calzoni a quadri', 'cordp', 0, [], ['#7a5a30'], { p: 'tartan', s: 0.07, c2: '#4a3018', c3: '#a88a4a', fabric: 'twill' }), S('z-orco', 'Scarponi da palude', 'boots', 0, [], ['#3a2614']), H('z-orco', 'Testa da orco', 'ogre', 0, [], ['#86a82a']));
put('rivolta', T('z-rivolta', 'Giubba nera', 'gown', 0, [], ['#121215'], { gloves: '#0a0a0c' }), P('z-rivolta', 'Pantaloni neri', 'chino', 0, [], [N]), S('z-rivolta', 'Stivali neri', 'cowboy', 0, [], ['#121215'], { c2: '#2a2a2e' }), H('z-rivolta', 'Cappellone e parrucca', 'rebelhat', 0, [], ['#121215']), F('z-rivolta', 'Maschera col pizzetto', 'goatee', 0, [], ['#f0e6d6']), B('z-rivolta', 'Mantello della rivolta', 'cape', 0, [], ['#121215']));

export const COSTUMES: Costume[] = ([
  ['drugo', 'Il Drugo', 'In un sottopasso, vicino ai treni', ''],
  ['pipistrello', 'Il Pipistrello', 'Ai piedi di una gru, a Oriago', ''],
  ['peste', 'Il Dottore della Peste', 'Dietro la chiesa più vecchia', ''],
  ['scheletro', 'Lo Scheletro', 'Fra le tombe', ''],
  ['astronauta', 'L\'Astronauta', 'Dove l\'acqua sta in cielo', ''],
  ['spaventapasseri', 'Lo Spaventapasseri', 'Accanto alle balle di fieno, a sud del Naviglio', ''],
  ['palombaro', 'Il Palombaro', 'Cosa c\'è sul fondo (missione in arrivo)', 's34'],
  ['banda', 'La Banda in Rosso', 'Una borsa che scotta: missione di Wanda', 's03'],
  ['vendetta', 'La Vendicatrice', 'Allo stadio, a bordo campo', ''],
  ['natale', 'Babbo Natale', 'All\'aperto, dove il paese finisce a nord', ''],
  ['tenebra', 'Il Signore Oscuro', 'Luci nel campo (missione in arrivo)', 's15'],
  ['idraulico', 'L\'Idraulico', 'Fra i tubi e i serbatoi', ''],
  ['spettri', 'L\'Acchiappaspettri', 'Una notte fra le tombe: missione di Don Eugenio', 's12'],
  ['urlo', 'L\'Urlatore', 'Dietro una cascina isolata', ''],
  ['mercenario', 'Il Mercenario Rosso', 'La statua rubata: missione di Don Eugenio', 's11'],
  ['ninja', 'Il Ninja del Naviglio', 'Nel parco, in riva al laghetto', ''],
  ['clown', 'Il Clown', 'Un politico da ridere: missione di Ines', 's08'],
  ['ferro', 'L\'Uomo Corazzato', 'Controfigura (missione in arrivo)', 's21'],
  ['ragno', 'L\'Eroe Ragno', 'Sotto un traliccio', ''],
  ['chimico', 'Il Chimico', 'Rifiuti: missione di Ines', 's09'],
  ['mago', 'Il Maghetto', 'Vicino ai binari', ''],
  ['pugile', 'Il Pugile', 'La partita (missione in arrivo)', 's13'],
  ['volante', 'L\'Eroe Volante', 'In prima pagina: missione di Ines', 's10'],
  ['giocatore', 'Il Giocatore 301', 'Dietro lo steccato di un parco giochi', ''],
  ['repop', 'Il Re del Pop', 'La prima (missione in arrivo)', 's24'],
  ['allenatore', 'L\'Allenatore', 'Acchiappale tutte: le oche di Bepi', 's16'],
  ['cubetti', 'Testa a Cubo', 'Fra i blocchi di un cantiere', ''],
  ['pagliaccio', 'Il Pagliaccio', 'In riva al Naviglio, dove l\'acqua entra sotto la strada', ''],
  ['orco', 'L\'Orco', 'In un campo vuoto, a sud verso Malcontenta', ''],
  ['rivolta', 'Il Rivoluzionario', 'Il quadro falso (missione in arrivo)', 's18'],
] as const).map(([id, name, hint, mission]) => {
  const look: Costume['look'] = {}; for (const it of GARMENTS) if (it.costume === id) look[it.slot] = [it.id, it.colors[0]];
  return { id, name, hint, look, mission: mission || undefined };
});

const byId = new Map<string, Garment>(GARMENTS.map((x) => [`${x.slot}:${x.id}`, x]));
/** capo del catalogo; undefined per quelli di partenza (Maglietta, Jeans…), che sono la forma e basta */
export const garment = (slot: Slot, id: string | undefined) => (id ? byId.get(`${slot}:${id}`) : undefined);
/** forma da calcolare per un capo */
export const shapeOf = (slot: Slot, id: string) => garment(slot, id)?.base ?? id;

// ---------- stili dei negozi ----------
export const STYLES: Record<Style, { label: string; title: string; sub: string; sign: number; ink: string }> = {
  elegante: { label: 'SARTORIA', title: 'Sartoria', sub: 'Completi, camicie, cappotti', sign: 0x1c1f2a, ink: '#e8cf8e' },
  strada: { label: 'STREETWEAR', title: 'Moda di strada', sub: 'Felpe, jeans, bomber', sign: 0x121214, ink: '#ff5fb4' },
  sport: { label: 'SPORT', title: 'Sport', sub: 'Tute, maglie, scarpe da corsa', sign: 0x1448a8, ink: '#ffffff' },
  lavoro: { label: 'LAVORO E MONTAGNA', title: 'Lavoro e montagna', sub: 'Roba robusta', sign: 0x3c4a2c, ink: '#f2d28a' },
  retro: { label: 'VINTAGE', title: 'Vintage', sub: 'Vestiti di una volta', sign: 0x7a3a1c, ink: '#ffe2a8' },
  mare: { label: 'MODA MARE', title: 'Moda mare', sub: 'Camicie a fiori, costumi, paglia', sign: 0x1a8a96, ink: '#fff6dc' },
  scarpe: { label: 'CALZATURE', title: 'Calzature', sub: 'Solo scarpe, ma tutte', sign: 0x5a1420, ink: '#f6e6d2' },
  casa: { label: 'INTIMO E PIGIAMI', title: 'Intimo e casa', sub: 'Pigiami, vestaglie, ciabatte', sign: 0xb86a8a, ink: '#ffffff' },
  outlet: { label: 'OUTLET', title: 'Outlet', sub: 'Un po\' di tutto, scontato', sign: 0xc8301c, ink: '#ffe94a' },
};
const RULES: [RegExp, Style][] = [
  [/scarp|sneaker|calz/i, 'scarpe'], [/intimo|segreti/i, 'casa'], [/outlet|bruma|baldan/i, 'outlet'], [/sartoria|antonio|impero|claudio|piazza grande/i, 'elegante'], [/jeans|indovina|zora|strada/i, 'strada'],
  [/parete|polo nord|boscaiolo|lavoro/i, 'lavoro'], [/vele|barca/i, 'mare'], [/calvino|diversa|soffitta/i, 'retro'], [/nuvolari|sorbino|sport/i, 'sport'],
];
const ORDER: Style[] = ['elegante', 'strada', 'sport', 'lavoro', 'retro', 'mare'];
/** stile di un negozio: dal nome, oppure (senza nome) dalla posizione, sempre lo stesso */
export function styleOf(s: { n?: string; x: number; z: number }): Style {
  for (const [re, st] of RULES) if (s.n && re.test(s.n)) return st;
  return ORDER[Math.abs(Math.round(s.x * 3 + s.z * 7)) % ORDER.length];
}
/** quello che vende un negozio, con lo sconto dell'outlet */
export function stock(style: Style): { it: Garment; price: number }[] {
  const all = GARMENTS.filter((x) => !x.costume);
  if (style !== 'outlet') return all.filter((x) => x.styles.includes(style)).map((it) => ({ it, price: it.price }));
  return all.filter((x, i) => x.price <= 130 && i % 3 !== 1).map((it) => ({ it, price: Math.max(5, Math.round((it.price * 0.65) / 5) * 5) }));
}
