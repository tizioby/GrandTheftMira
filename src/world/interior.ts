// Interni in una scena separata: negozi (bar, ristorante, alimentari, farmacia, tabacchi, negozio, abbigliamento,
// parrucchiere, armeria) e l'appartamento di Nicolò dove vive Santiago. Mobili dal Furniture Kit di Kenney (furniture.glb)
// e decorazioni di Poly Haven (decor.glb, un solo materiale con tools/build-decor.ts).
// Ogni negozio è diverso ma sempre uguale a sé stesso: la sua posizione a Mira fa da seme per misure, disposizione, lato
// (la stanza può essere specchiata), colori, pavimento, lampade, arredi, quadri e oggetti sparsi.
// Tutto quello che sta fermo viene unito per materiale in bake(): poche draw call anche con centinaia di oggetti.
// Coordinate locali: porta a sud (z = +d/2), si entra guardando a nord.
import * as THREE from 'three';
import { skyData } from './sky';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeoBuilder, type V3 } from './geo';
import { resolveCircle, type Collider } from './collide';
import type { Materials } from './materials';
import type { ShopDoor } from './chunks';
import { WEAPONS, gunGeometry } from '../player/weapons';
import type { LookId } from '../npc/people';
import { ROOMS } from './rooms';
import { RoomNav, type Deck } from './roomnav';
import { WheelPool, type Car } from '../vehicle/car';
import { estateById } from './estate';
import { HOMES } from './homes';
import { GROCERY } from '../player/items';
import { STYLES, styleOf, type Style } from '../player/catalog';

const WALL = 0.3;
export type PointId = 'frigo' | 'armadio' | 'letto' | 'sigarette' | 'armi' | 'vestiti' | 'capelli' | 'trapano' | 'caveau' | 'gioielli' | 'centralina' | 'negozio' | 'auto' | 'compra' | 'siediti';
export type Rnd = () => number;
type FloorKind = 'terrazzo' | 'parquet' | 'scacchi' | 'piastrelle' | 'cemento' | 'gres';
/** colori di un negozio: pareti (low: fascia bassa di un altro colore), pavimento, insegna, luce */
export interface Theme { wall: string; low: string | null; floor: FloorKind; tint: string; accent: string; light: number }
export type ItemKind = 'bottle' | 'box' | 'can' | 'book' | 'shirt' | 'fruit';

const WALLS: [string, string | null][] = [
  ['#efe2c8', null], ['#f1e8da', '#7a3b2e'], ['#e8d6bd', '#3f5a4a'], ['#dfe5dc', '#4d6a78'], ['#f3efe6', '#b8893f'], ['#d9c2a3', '#5a3a28'],
  ['#e9d3c4', null], ['#c9d6d3', '#2f4a52'], ['#f0dfae', '#8a4a2a'], ['#d8d2c6', '#6b2436'], ['#cdd5c0', null], ['#e4c9a8', '#34404f'],
];
const ACCENTS = ['#ff3d81', '#ffb02e', '#3ddc97', '#4cc9f0', '#ff6b3d', '#c77dff', '#f9f871', '#ff5d5d'];
const TINTS: Record<FloorKind, string[]> = {
  cemento: ['#ffffff'], gres: ['#ffffff'],
  terrazzo: ['#ffffff', '#e8d8c8', '#cfd6d8', '#f0c8b0'], parquet: ['#ffffff', '#c9a88a', '#e6d2b8', '#9a7f6c'],
  scacchi: ['#ffffff', '#f2d8c4', '#d4e2e6', '#f0e6b8'], piastrelle: ['#ffffff', '#d8a888', '#c4ccd0', '#e6dcc8'],
};
/** misure in metri per tipo: larghezza (da, a) e profondità (da, a) */
const SIZES: Record<string, [number, number, number, number]> = {
  bar: [10.5, 14, 12, 16], ristorante: [12, 15.5, 14, 18], alimentari: [12, 16, 14, 18], farmacia: [10, 13, 11, 14], tabacchi: [9.5, 12, 10.5, 13.5],
  negozio: [10.5, 14.5, 12, 16], lavanderia: [10, 11, 12, 13], vestiti: [11, 14.5, 13, 17], parrucchiere: [8.5, 10.5, 11, 14], armeria: [11, 13.5, 12, 15],
  banca: [14.5, 16.5, 17.5, 19.5], gioielleria: [11, 12.5, 12.5, 14.5],
};
const FLOORS: Record<string, FloorKind[]> = {
  bar: ['terrazzo', 'scacchi', 'parquet', 'piastrelle'], ristorante: ['terrazzo', 'parquet', 'piastrelle'], alimentari: ['piastrelle', 'terrazzo', 'scacchi'],
  farmacia: ['piastrelle', 'terrazzo'], lavanderia: ['piastrelle'], vestiti: ['parquet', 'terrazzo'], parrucchiere: ['scacchi', 'piastrelle', 'terrazzo'], armeria: ['parquet'], banca: ['terrazzo', 'scacchi'], gioielleria: ['parquet', 'terrazzo'],
};
const LAMPS: Record<string, string[]> = {
  bar: ['lantern_chandelier_01', 'modern_ceiling_lamp_01', 'ceiling_fan', 'Chandelier_02'], ristorante: ['Chandelier_02', 'lantern_chandelier_01', 'modern_ceiling_lamp_01'],
  armeria: ['lantern_chandelier_01', 'ceiling_fan', 'lampSquareCeiling'], vestiti: ['modern_ceiling_lamp_01', 'Chandelier_02', 'lampSquareCeiling'],
  parrucchiere: ['modern_ceiling_lamp_01', 'lampSquareCeiling', 'Chandelier_02'], banca: ['modern_ceiling_lamp_01', 'Chandelier_02'], gioielleria: ['Chandelier_02', 'modern_ceiling_lamp_01'],
};
/** cose grandi da appoggiare alle pareti, per tipo di negozio */
const STANDING: Record<string, string[]> = {
  bar: ['wine_barrel_01', 'pottedPlant', 'vintage_grandfather_clock_01', 'GothicCabinet_01', 'speaker', 'lampSquareFloor', 'ArmChair_01', 'sofa_02'],
  ristorante: ['wine_barrel_01', 'wine_barrel_01', 'GothicCabinet_01', 'pottedPlant', 'painted_wooden_cabinet_02', 'vintage_grandfather_clock_01', 'lampSquareFloor'],
  alimentari: ['plastic_crate_02', 'wooden_crate_01', 'hand_truck', 'cardboardBoxOpen', 'cardboardBoxClosed', 'wine_barrel_01', 'WetFloorSign_01', 'kitchenFridgeLarge'],
  farmacia: ['pottedPlant', 'drawer_cabinet', 'chairRounded', 'bookcaseClosedDoors', 'WetFloorSign_01', 'lampSquareFloor'],
  tabacchi: ['drawer_cabinet', 'pottedPlant', 'cardboardBoxClosed', 'GothicCabinet_01', 'Ottoman_01', 'vintage_suitcase'],
  negozio: ['drawer_cabinet', 'pottedPlant', 'GothicCabinet_01', 'cardboardBoxOpen', 'ArmChair_01', 'Ottoman_01', 'lampSquareFloor', 'painted_wooden_cabinet_02'],
  lavanderia: ['WetFloorSign_01', 'pottedPlant', 'plastic_crate_02'],
  vestiti: ['ArmChair_01', 'Ottoman_01', 'pottedPlant', 'GothicCabinet_01', 'sofa_02', 'lampSquareFloor', 'vintage_suitcase', 'drawer_cabinet'],
  parrucchiere: ['pottedPlant', 'sofa_02', 'ArmChair_01', 'drawer_cabinet', 'lampSquareFloor', 'Ottoman_01', 'speaker'],
  armeria: ['old_military_crate', 'wooden_military_crate', 'Barrel_01', 'ammo_box', 'GothicCabinet_01', 'metal_toolbox', 'wooden_crate_01', 'vintage_grandfather_clock_01'],
  banca: ['pottedPlant', 'sofa_02', 'ArmChair_01', 'drawer_cabinet', 'vintage_grandfather_clock_01', 'lampSquareFloor', 'pottedPlant'],
  gioielleria: ['ArmChair_01', 'pottedPlant', 'Ottoman_01', 'vintage_grandfather_clock_01', 'painted_wooden_cabinet_02'],
};
/** banche e gioiellerie: pareti sobrie */
const RICH: [string, string | null][] = [['#e9e4d8', '#4a3324'], ['#dfe3e2', '#2f3d4a'], ['#ece2cf', '#5a3030'], ['#e2ddd0', '#2f4a3d']];
/** negozi di vestiti: ogni stile ha pareti, pavimento, luci e mobili suoi */
const CLOTHES: Record<Style, { walls: [string, string | null][]; floors: FloorKind[]; accent: string; light: number; lamps: string[]; stand: string[]; hang: string[]; tops: string[] }> = {
  elegante: { walls: [['#e6dfd0', '#2b2620'], ['#d8d2c8', '#1f2a3a']], floors: ['parquet'], accent: '#e8cf8e', light: 0xffe2b8, lamps: ['Chandelier_02'], stand: ['ArmChair_01', 'sofa_02', 'GothicCabinet_01', 'vintage_grandfather_clock_01', 'drawer_cabinet', 'pottedPlant'], hang: ['ornate_mirror_01', 'fancy_picture_frame_01', 'lampWall'], tops: ['brass_vase_02', 'books', 'antique_ceramic_vase_01'] },
  strada: { walls: [['#3a3b40', '#1c1c20'], ['#54565c', '#26262a']], floors: ['cemento'], accent: '#ff2d95', light: 0xf4f1ff, lamps: ['lampSquareCeiling'], stand: ['speaker', 'speaker', 'cardboardBoxClosed', 'plastic_crate_02', 'lampSquareFloor'], hang: ['dartboard', 'wall_clock'], tops: ['books', 'ceramic_vase_03'] },
  sport: { walls: [['#eef1f4', '#1448a8'], ['#e8ecef', '#c8301c']], floors: ['gres'], accent: '#4cc9f0', light: 0xf4f7ff, lamps: ['lampSquareCeiling'], stand: ['cardboardBoxClosed', 'plastic_crate_02', 'pottedPlant', 'speaker'], hang: ['wall_clock', 'dartboard'], tops: ['books', 'potted_plant_04'] },
  lavoro: { walls: [['#b8a78a', '#4a3a28'], ['#a8a890', '#3c4a2c']], floors: ['cemento', 'parquet'], accent: '#ffb02e', light: 0xffd6a0, lamps: ['lantern_chandelier_01', 'ceiling_fan'], stand: ['wooden_crate_01', 'metal_toolbox', 'Barrel_01', 'wine_barrel_01', 'hand_truck', 'wooden_military_crate'], hang: ['bull_head', 'wall_clock', 'kite_shield'], tops: ['metal_toolbox', 'books'] },
  retro: { walls: [['#e0b878', '#7a3a1c'], ['#c9d0a0', '#6a4a2a'], ['#e8c4a0', '#3f6a6a']], floors: ['parquet', 'scacchi'], accent: '#ff9a3d', light: 0xffd6a0, lamps: ['lantern_chandelier_01', 'Chandelier_02'], stand: ['vintage_suitcase', 'painted_wooden_cabinet_02', 'ArmChair_01', 'vintage_grandfather_clock_01', 'GothicCabinet_01', 'Ottoman_01'], hang: ['vintage_telephone_wall_clock', 'fancy_picture_frame_01', 'ornate_mirror_01', 'bull_head'], tops: ['vintage_suitcase', 'books', 'antique_ceramic_vase_01'] },
  mare: { walls: [['#e6f4f4', '#2aa0ac'], ['#fdf3dc', '#3ab0c0']], floors: ['parquet', 'piastrelle'], accent: '#3ddcd0', light: 0xfff6e0, lamps: ['ceiling_fan', 'modern_ceiling_lamp_01'], stand: ['pottedPlant', 'pottedPlant', 'plastic_crate_02', 'wooden_crate_01'], hang: ['wall_clock', 'fancy_picture_frame_01'], tops: ['potted_plant_04', 'ceramic_vase_01'] },
  scarpe: { walls: [['#f0e6d6', '#5a1420'], ['#e4ddd2', '#3a2a24']], floors: ['parquet', 'terrazzo'], accent: '#ff8a6a', light: 0xffe2b8, lamps: ['modern_ceiling_lamp_01'], stand: ['Ottoman_01', 'cardboardBoxClosed', 'ArmChair_01', 'pottedPlant', 'cardboardBoxOpen'], hang: ['ornate_mirror_01', 'wall_clock', 'lampWall'], tops: ['books', 'ceramic_vase_01'] },
  casa: { walls: [['#f6dfe4', '#b86a8a'], ['#ece0f0', '#8a6aa8']], floors: ['parquet', 'terrazzo'], accent: '#ffa8c8', light: 0xffe8e0, lamps: ['Chandelier_02', 'modern_ceiling_lamp_01'], stand: ['drawer_cabinet', 'Ottoman_01', 'sofa_02', 'lampSquareFloor', 'pottedPlant'], hang: ['ornate_mirror_01', 'lampWall', 'fancy_picture_frame_01'], tops: ['ceramic_vase_01', 'potted_plant_04'] },
  outlet: { walls: [['#f4f1ea', '#c8301c'], ['#f8f0c8', '#c8301c']], floors: ['gres', 'cemento'], accent: '#ffe94a', light: 0xf4f7ff, lamps: ['lampSquareCeiling'], stand: ['cardboardBoxOpen', 'cardboardBoxClosed', 'cardboardBoxClosed', 'hand_truck', 'plastic_crate_02'], hang: ['wall_clock'], tops: ['books'] },
};
/** cose da appendere */
const HANGING: Record<string, string[]> = {
  bar: ['dartboard', 'wall_clock', 'fancy_picture_frame_01', 'vintage_telephone_wall_clock', 'ornate_mirror_01', 'bull_head', 'lampWall'],
  ristorante: ['fancy_picture_frame_01', 'ornate_mirror_01', 'wall_clock', 'bull_head', 'lampWall', 'fancy_picture_frame_01'],
  armeria: ['bull_head', 'kite_shield', 'wall_clock', 'fancy_picture_frame_01', 'dartboard', 'bull_head'],
  vestiti: ['ornate_mirror_01', 'fancy_picture_frame_01', 'lampWall', 'wall_clock'], parrucchiere: ['wall_clock', 'fancy_picture_frame_01', 'lampWall', 'ornate_mirror_01'],
};
/** legni e stoffe dei mobili: null = il colore del modello */
const WOODS = [null, '#8a5a34', '#5b3a26', '#b98552', '#e8e2d6', '#3a3d42', '#6f7f6a'], CLOTHS = [null, '#8c2f39', '#2f5d62', '#c98b2b', '#34456b', '#d8cfc0', '#4b5a3c'];
const HANG_ALL = ['wall_clock', 'fancy_picture_frame_01', 'lampWall', 'fire_alarm', 'vintage_telephone_wall_clock'];
const VASES = ['antique_ceramic_vase_01', 'brass_vase_02', 'potted_plant_04', 'horse_statue_01', 'concrete_cat_statue', 'ceramic_vase_01'];
/** i negozi generici vendono cose diverse l'uno dall'altro: in mostra sui tavoli, sugli scaffali, a terra */
const GOODS: Record<string, { show: string[]; shelf: ItemKind; big: string[] }> = {
  elettronica: { show: ['Television_01', 'boombox', 'classic_laptop', 'televisionVintage', 'radio', 'laptop', 'speakerSmall', 'computerScreen'], shelf: 'box', big: ['speaker', 'washer', 'kitchenFridge', 'lampSquareFloor'] },
  casa: { show: ['ceramic_vase_01', 'ceramic_vase_03', 'brass_vase_02', 'antique_ceramic_vase_01', 'tea_set_01', 'brass_pot_02', 'lampRoundTable', 'potted_plant_04', 'toaster', 'kitchenBlender'], shelf: 'box', big: ['ArmChair_01', 'loungeDesignChair', 'side_table_tall_01', 'lampSquareFloor', 'GreenChair_01'] },
  antiquariato: { show: ['marble_bust_01', 'horse_statue_01', 'antique_ceramic_vase_01', 'brass_vase_02', 'concrete_cat_statue', 'katana_stand_01', 'Television_01', 'vintage_suitcase'], shelf: 'book', big: ['vintage_grandfather_clock_01', 'GothicCabinet_01', 'ArmChair_01', 'GreenChair_01', 'painted_wooden_cabinet_02', 'sofa_02'] },
  giochi: { show: ['rubber_duck_toy', 'football', 'Ukulele_01', 'boombox', 'concrete_cat_statue', 'rubber_duck_toy', 'football'], shelf: 'box', big: ['cardboardBoxOpen', 'Ottoman_01', 'standing_chalkboard_01'] },
  libri: { show: ['books', 'books', 'potted_plant_04', 'books', 'marble_bust_01', 'concrete_cat_statue'], shelf: 'book', big: ['bookcaseOpen', 'wooden_bookshelf_worn', 'ArmChair_01', 'standing_chalkboard_01'] },
};

export class Interior implements Collider {
  readonly scene = new THREE.Scene();
  readonly bounds = [-Infinity, -Infinity, Infinity, Infinity] as const;
  readonly waterLevel = -10;
  /** misure della stanza di adesso (larghezza, profondità, altezza) */
  w = 8; d = 10; h = 3.2;
  ceiling = 2.85;
  readonly door = new THREE.Vector3(0, 0, 4.4);
  shop: ShopDoor | null = null;
  /** dove sta il negoziante (dietro il bancone) e punti liberi per i clienti */
  keeper = { x: 0, z: 0, heading: 0 };
  spots: [number, number][] = [];
  /** cose con cui si interagisce (frigo, letto, banco dell'armeria, specchio...) */
  points: { id: PointId; x: number; z: number; /** piano */ y?: number; label: string; /** quale vetrina o mucchio */ i?: number; /** posto a sedere: quota del bacino e verso */ sy?: number; h?: number }[] = [];
  /** appartamento: dove ci si sveglia (accanto al letto) */
  kind: 'shop' | 'home' = 'shop';
  /** cassa: posizione (sul bancone) e cassetto che si apre */
  register: { x: number; z: number; drawer: THREE.Mesh; out: THREE.Vector3; open: number } | null = null;
  /** chi lavora qui oltre al cassiere (stanze grandi): posto, aspetto, posa */
  staff: { x: number; z: number; y?: number; heading: number; look?: LookId; pose?: 'Sitting_Idle_Loop' | 'Idle_Talking_Loop' }[] = [];
  /** clienti che girano (0 = quanti capita) e vestito del cassiere */
  crowd = 0;
  keeperLook: LookId | null = null;
  /** altra uscita (centro commerciale) */
  door2: THREE.Vector3 | null = null;
  /** centro commerciale: negozi in cui si entra da dentro, e dove porta ogni uscita */
  inside: ShopDoor[] = [];
  exits: { at: THREE.Vector3; out: ShopDoor }[] = [];
  /** stanze grandi: quota a cui si stanno montando i pezzi, e quanta merce sugli scaffali (1 = fitta) */
  level = 0;
  density = 1;
  /** pavimenti sopra il piano terra e rampe delle scale */
  decks: Deck[] = [];
  private levels = new Map<number[], number>();
  /** muro sopra le porte: sagoma e quota da cui comincia (la telecamera ci passa sotto) */
  lintels: [number[], number][] = [];
  /** ostacoli che si vedono e si sparano attraverso (sbarre, ringhiere) */
  private see = new Set<number[]>();
  private nav: RoomNav | null = null;
  /** garage comprato: le auto da mettere dentro, e quelle che ci sono */
  nextCars: { car: Car; slot: number }[] = [];
  private parkedCars: Car[] = [];
  private wheels: WheelPool | null = null;
  /** mette un'auto ferma nella stanza */
  parkCar(c: Car, x: number, z: number, h: number) {
    this.wheels ??= new WheelPool(); this.scene.add(this.wheels.root, c.root);
    c.place(x, z, h); c.lights(false); this.parkedCars.push(c);
    this.wheels.begin(); for (const q of this.parkedCars) q.drawWheels(this.wheels); this.wheels.end();
    this.solids.push(c.rect); this.tops.set(c.rect, 1.4);
  }
  /** cose che si muovono (scale mobili, porta della cella) */
  ticks: ((dt: number, s: { pos: THREE.Vector3; floor: number }) => void)[] = [];
  /** cella della caserma: aperta o chiusa, letto, davanti */
  cell: { open: boolean; solid: number[]; bed: THREE.Vector3; front: { x: number; z: number } } | null = null;
  /** muri interni con l'intonaco, pavimenti rialzati, luci e vetri accesi, quadri e scritte: uniti in bake */
  private plaster = new GeoBuilder();
  private tiling: THREE.BufferGeometry[] = [];
  private boards: THREE.BufferGeometry[] = [];
  private glows: THREE.BufferGeometry[] = [];
  private panes: THREE.BufferGeometry[] = [];
  private floorMat: THREE.MeshStandardMaterial | null = null;
  /** dove stanno le guardie (banche e gioiellerie) */
  posts: { x: number; z: number; heading: number }[] = [];
  /** caveau: porta blindata, ostacolo finché è chiusa, trapano, mucchi di soldi */
  private vault: { door: THREE.Group; drill: THREE.Mesh; solid: number[]; open: boolean; point: { x: number; z: number }; stacks: THREE.Mesh[] } | null = null;
  /** centralina dell'allarme al muro (banche e gioiellerie): posto, e verso in cui guarda */
  panel: { x: number; z: number; led: THREE.Mesh } | null = null;
  /** banconi e vetrine col vetro sopra: non si scavalcano */
  private glazed = new Set<number[]>();
  climbable(p: number[]) { return !this.glazed.has(p); }
  /** vetrine della gioielleria: ingombro (x0, z0, x1, z1), punto da cui si prende, resistenza del vetro (0 = rotta) */
  private cases: { r: number[]; px: number; pz: number; hp: number; m: THREE.Matrix4 }[] = [];
  private caseMesh: Record<'glass' | 'jewels' | 'shards', THREE.InstancedMesh> | null = null;
  private baseLight = 0xffffff;
  private solids: number[][] = [];
  /** altezza degli ostacoli bassi (banconi, tavoli): telecamera e proiettili ci passano sopra */
  private tops = new Map<number[], number>();
  readonly content = new THREE.Group();
  private floorTex = new Map<FloorKind, THREE.CanvasTexture>();
  readonly lights: THREE.PointLight[] = [];
  readonly hemi = new THREE.HemisphereLight(0xffe9cc, 0x7d6650, 1.0);
  /** luce dall'alto delle stanze grandi (spenta nelle altre) */
  readonly sun = new THREE.DirectionalLight(0xfff4e2, 0);
  private furn = new Map<string, THREE.Object3D>();
  private sizes = new Map<string, THREE.Vector3>();
  private placed: THREE.Object3D[] = [];
  /** ingombri di tutto quello che c'è: le decorazioni sparse si mettono solo dove c'è posto */
  private taken: THREE.Box3[] = [];
  /** zone da lasciare libere (porta, dietro la cassa, davanti ai banchi) */
  private clear: THREE.Box3[] = [];
  private boxes: THREE.BufferGeometry[] = [];
  private stock = new Map<ItemKind, { m: THREE.Matrix4[]; c: THREE.Color[] }>();
  /** riferimento del pezzo che si sta montando (bancone, cassa, scaffale): spostato e girato dove serve */
  at = { x: 0, z: 0, r: 0 };
  private mirrored = false;
  private boxMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  /** materiali dei mobili di Kenney col colore originale */
  private furnMats = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  private stockMat: Record<ItemKind, THREE.MeshStandardMaterial>;

  constructor(readonly mats: Materials, env: THREE.Texture | null) {
    this.scene.background = new THREE.Color(0x1a1a1a);
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.45;
    this.scene.add(this.hemi, this.sun);
    this.sun.position.set(0.5, 1, 0.75);
    for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffc98c, 24, 20, 1.4); this.lights.push(l); this.scene.add(l); }
    const m = (roughness: number) => new THREE.MeshStandardMaterial({ roughness });
    this.stockMat = { bottle: m(0.15), box: m(0.7), can: m(0.3), book: m(0.85), shirt: m(0.9), fruit: m(0.6) };
    this.scene.add(this.content);
  }

  /** carica mobili e decorazioni (una volta) */
  async load() {
    const base = import.meta.env.BASE_URL + 'assets/', gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const sheet = async (n: string) => {
      const [g, tex] = await Promise.all([gltf.loadAsync(`${base}models/${n}.glb`), new THREE.TextureLoader().loadAsync(`${base}tex/${n}.webp`)]);
      tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
      g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = mat; });
      return g;
    };
    const [a, b, b2] = await Promise.all([gltf.loadAsync(base + 'models/furniture.glb'), sheet('decor'), sheet('decor2')]);
    a.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m) this.furnMats.set(m, m.color.clone()); });
    // la compressione sposta l'origine al centro del modello: si rimette a terra, in mezzo
    const footed = [...b.scene.children, ...b2.scene.children].map((o) => {
      const q = new THREE.Box3().setFromObject(o), g = new THREE.Group();
      g.name = o.name; o.position.x -= (q.min.x + q.max.x) / 2; o.position.y -= q.min.y; o.position.z -= (q.min.z + q.max.z) / 2;
      return { o, g };
    }).map(({ o, g }) => g.add(o));
    for (const o of [...a.scene.children, ...footed]) {
      this.furn.set(o.name, o);
      this.sizes.set(o.name, new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()));
    }
  }

  /** prepara la stanza per il negozio indicato */
  build(shop: ShopDoor, name = '') {
    const rnd = seeded(Math.floor(shop.x * 131) * 31 + Math.floor(shop.z * 71)), estate = estateById(shop.shop.e);
    if (estate) { HOMES[estate.room](this, shop, rnd); this.bake(); return; }
    if (shop.shop.t === 'casa') return this.buildHome(shop);
    const room = ROOMS[shop.shop.t === 'alimentari' && shop.big && shop.big !== 6 /* i negozietti della galleria */ ? 'supermercato' : shop.shop.t];
    if (room) {
      room(this, shop, name, rnd);
      this.bake();
      this.nav = new RoomNav(this, this.w, this.d, this.door);
      this.buyPoint(shop.shop.t);
      this.placeSpots(rnd, 40);
      return;
    }
    const cs = shop.shop.t === 'vestiti' ? CLOTHES[styleOf(shop.shop)] : null;
    const t = shop.shop.t, [w0, w1, d0, d1] = SIZES[t] ?? SIZES.negozio;
    this.reset(w0 + rnd() * (w1 - w0), d0 + rnd() * (d1 - d0), 3.5, 2.5);
    const [wall, low] = pickOf(cs ? cs.walls : isRich(t) ? RICH : t === 'armeria' ? [['#cdbf9f', '#4a3324'], ['#b9b39c', '#39422f'], ['#c7b299', '#2e2a28']] as [string, string][] : WALLS, rnd);
    const floor = pickOf(cs ? cs.floors : FLOORS[t] ?? (['terrazzo', 'parquet', 'piastrelle', 'scacchi'] as FloorKind[]), rnd);
    const theme: Theme = { wall, low, floor, tint: pickOf(TINTS[floor], rnd), accent: cs ? cs.accent : pickOf(ACCENTS, rnd), light: cs ? cs.light : pickOf([0xffe2b8, 0xffd6a0, 0xfff0dc, 0xf4f1ff], rnd) };
    this.shell(shop, theme, true);
    this.keepClear(-1.2, this.d / 2 - 2.8, 1.2, this.d / 2);
    this.mirrored = rnd() < 0.5;
    this.sign(name || (cs ? STYLES[styleOf(shop.shop)].title : t), theme.accent, t === 'banca' ? -this.d / 2 + 4.4 : -this.d / 2);
    if (t === 'banca') this.bank(wall);
    else if (t === 'gioielleria') this.jeweller(rnd);
    else if (t === 'bar') this.bar(rnd);
    else if (t === 'ristorante') this.restaurant(rnd);
    else if (t === 'lavanderia') this.laundry(rnd);
    else if (t === 'vestiti') this.clothes(rnd, styleOf(shop.shop));
    else if (t === 'parrucchiere') this.salon(rnd);
    else if (t === 'armeria') this.gunShop(rnd);
    else this.general(t, name, rnd);
    this.lampSet = cs?.lamps ?? null; this.lamps(t, rnd);
    // decorazioni sparse, dove resta posto
    this.f('trashcan', -this.w / 2 + 0.4, this.d / 2 - 0.45);
    this.f('pottedPlant', this.w / 2 - 0.45, this.d / 2 - 0.5);
    this.hang(cs?.hang ?? HANGING[t] ?? HANG_ALL, 5 + Math.floor(rnd() * 4), rnd);
    if (!isRich(t)) this.hangPosters(4 + Math.floor(rnd() * 4), theme.accent, rnd);
    this.stand(cs?.stand ?? STANDING[t] ?? STANDING.negozio, (isRich(t) ? 4 : 8) + Math.floor(rnd() * 5), rnd);
    this.recolor(rnd);
    this.bake();
    if (this.mirrored) this.flip();
    this.buyPoint(t);
    this.placeSpots(rnd, 14);
  }
  /** davanti alla cassa, dal lato dei clienti: qui si compra (cosa: GROCERY in player/items.ts) */
  private buyPoint(t: string) {
    if (!GROCERY[t] || !this.register) return;
    const k = this.keeper, a = Math.sin(k.heading), b = Math.cos(k.heading); let counter = false;
    for (let s = 0.4; s < 3.4; s += 0.1) {
      const x = k.x + a * s, z = k.z + b * s, hit = resolveCircle(x, z, 0.36, this.obstaclesNear(x, z, 1, [], 0)).hit;
      if (hit) counter = true; else if (counter) { this.points.push({ id: 'compra', x, z, label: 'Compra' }); return; }
    }
  }
  /** punti liberi per i clienti */
  private placeSpots(rnd: Rnd, n: number) {
    for (let k = 0; k < 250 + n * 20 && this.spots.length < n; k++) {
      const x = (rnd() - 0.5) * (this.w - 1.2), z = (rnd() - 0.5) * (this.d - 1.2);
      if (this.clear.some((b) => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z)) continue;
      if (this.nav && !this.nav.reaches(x, z)) continue;
      if (!resolveCircle(x, z, 0.5, this.obstaclesNear(x, z, 1, [], 0)).hit) this.spots.push([x, z]);
    }
  }

  // ---------- stanza ----------
  reset(w: number, d: number, h: number, ceiling: number) {
    this.w = Math.round(w * 10) / 10; this.d = Math.round(d * 10) / 10; this.h = h; this.ceiling = ceiling;
    this.door.set(0, 0, this.d / 2 - 0.6);
    this.content.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (!o.userData.own) return;
      const m = o.material as THREE.MeshStandardMaterial;
      if (o.userData.tex) m.map?.dispose(); // insegna e manifesti: disegnati per questo negozio
      m.dispose();
    });
    this.content.clear();
    this.content.scale.x = 1;
    this.mirrored = false;
    for (const c of this.parkedCars) c.dispose();
    this.parkedCars = []; this.wheels?.root.removeFromParent();
    this.solids = []; this.tops.clear(); this.placed = []; this.taken = []; this.clear = []; this.boxes = []; this.stock.clear();
    this.points = []; this.register = null; this.spots = []; this.kind = 'shop';
    this.staff = []; this.crowd = 0; this.keeperLook = null; this.door2 = null; this.inside = []; this.exits = []; this.level = 0; this.density = 1; this.decks = []; this.levels.clear(); this.lintels = []; this.see.clear(); this.nav = null; this.ticks = []; this.cell = null;
    this.plaster = new GeoBuilder(); this.tiling = []; this.glows = []; this.panes = []; this.boards = []; this.hemi.intensity = 1; this.hemi.groundColor.set(0x7d6650); this.sun.intensity = 0;
    for (const l of this.lights) { l.intensity = 24; l.distance = 20; }
    this.posts = []; this.vault = null; this.panel = null; this.glazed.clear(); this.cases = []; this.caseMesh = null;
    this.at = { x: 0, z: 0, r: 0 };
  }
  /** la stanza vista allo specchio (la scena si ribalta da sola, gli ostacoli e i punti vanno ribaltati qui) */
  private flip() {
    this.content.scale.x = -1;
    const tops = new Map<number[], number>(), vaultAt = this.vault ? this.solids.indexOf(this.vault.solid) : -1;
    this.solids = this.solids.map((p) => {
      const q: number[] = [];
      for (let i = p.length - 2; i >= 0; i -= 2) q.push(-p[i], p[i + 1]);
      const t = this.tops.get(p);
      if (t !== undefined) tops.set(q, t);
      if (this.glazed.has(p)) this.glazed.add(q);
      return q;
    });
    this.tops = tops;
    this.lintels = this.lintels.map(([p, y]) => [p.map((v, i) => (i % 2 ? v : -v)), y]);
    this.clear = this.clear.map((b) => new THREE.Box3(new THREE.Vector3(-b.max.x, b.min.y, b.min.z), new THREE.Vector3(-b.min.x, b.max.y, b.max.z)));
    this.keeper = { x: -this.keeper.x, z: this.keeper.z, heading: -this.keeper.heading };
    for (const p of this.points) { p.x = -p.x; if (p.h) p.h = -p.h; }
    if (this.panel) this.panel.x = -this.panel.x;
    for (const p of this.posts) { p.x = -p.x; p.heading = -p.heading; }
    for (const c of this.cases) { c.r = [-c.r[2], c.r[1], -c.r[0], c.r[3]]; c.px = -c.px; }
    if (this.vault) { this.vault.point.x = -this.vault.point.x; this.vault.solid = this.solids[vaultAt]; }
    if (this.register) this.register.x = -this.register.x;
  }
  floor(kind: FloorKind) {
    let t = this.floorTex.get(kind);
    if (!t) { t = kind === 'cemento' ? concrete() : kind === 'gres' ? tiles(false, 2) : kind === 'parquet' ? parquet() : kind === 'terrazzo' ? terrazzo() : tiles(kind === 'scacchi'); this.floorTex.set(kind, t); }
    const s = kind === 'terrazzo' ? 2 : 3;
    t.repeat.set(this.w / s, this.d / s);
    return t;
  }
  /** stanza vuota: pavimento, pareti, soffitto, porta (a vetri nei negozi, in legno a casa) */
  shell(shop: ShopDoor, th: Theme, glassDoor: boolean) {
    this.shop = shop;
    const W = this.w, D = this.d, H = this.h, hw = W / 2, hd = D / 2, LOW = 1.1;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: this.floor(th.floor), color: th.tint, roughness: glassDoor ? 0.35 : 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.userData.own = true; floor.receiveShadow = true;
    this.content.add(floor); this.floorMat = floor.material;
    this.lights.forEach((l, i) => { l.position.set((i ? 1 : -1) * W * 0.12, H - 1.4, (i ? 1 : -1) * D * 0.25); l.color.set(th.light); });
    this.baseLight = th.light;
    const walls = new GeoBuilder();
    const up = hex(th.wall), low = th.low ? hex(th.low) : up;
    const quad = (a: V3, b: V3, n: V3, len: number) => {
      const strip = (y0: number, y1: number) => walls.quadUV([a[0], y0, a[2]], [b[0], y0, b[2]], [b[0], y1, b[2]], [a[0], y1, a[2]], n, [0, y0 / 3, len / 3, y1 / 3]);
      walls.color = low; strip(0, LOW);
      walls.color = up; strip(LOW, H);
    };
    quad([-hw, 0, -hd], [hw, 0, -hd], [0, 0, 1], W);
    quad([-hw, 0, hd], [-hw, 0, -hd], [1, 0, 0], D);
    quad([hw, 0, -hd], [hw, 0, hd], [-1, 0, 0], D);
    // parete d'ingresso con la porta al centro
    quad([hw, 0, hd], [0.9, 0, hd], [0, 0, -1], hw - 0.9);
    quad([-0.9, 0, hd], [-hw, 0, hd], [0, 0, -1], hw - 0.9);
    walls.quadUV([0.9, 2.4, hd], [-0.9, 2.4, hd], [-0.9, H, hd], [0.9, H, hd], [0, 0, -1], [0, 0, 0.6, 0.27]);
    walls.color = hex('#efe9de');
    walls.quadUV([-hw, H, -hd], [hw, H, -hd], [hw, H, hd], [-hw, H, hd], [0, -1, 0], [0, 0, W / 3, D / 3]);
    this.add(walls.build(true), this.mats.wall);
    // battiscopa, e listello sopra la fascia bassa
    for (const [x, z, w, d] of [[0, -hd + 0.01, W, 0.02], [-hw + 0.01, 0, 0.02, D], [hw - 0.01, 0, 0.02, D]] as const) {
      this.box(x, 0, z, w, 0.1, d, 0x6b5a48, false);
      if (th.low) this.box(x, LOW - 0.03, z, w, 0.06, d, 0x6b5a48, false);
    }
    this.taken = []; // i listelli non occupano posto
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.4), glassDoor
      ? new THREE.MeshStandardMaterial({ color: new THREE.Color(0xcfe4f0).lerp(new THREE.Color(0x10182c), skyData[3]), emissive: 0xffd9a8, emissiveIntensity: 0.9 * (1 - skyData[3]), roughness: 0.1 }) // fuori è giorno o notte
      : new THREE.MeshStandardMaterial({ color: 0x6a4630, roughness: 0.55 }));
    glass.position.set(0, 1.2, hd - 0.01); glass.rotation.y = Math.PI; glass.userData.own = true;
    this.content.add(glass);
    // muri come solidi per collisioni e telecamera
    this.solids.push(rect(-hw - WALL, -hd - WALL, hw + WALL, -hd), rect(-hw - WALL, -hd, -hw, hd), rect(hw, -hd, hw + WALL, hd), rect(-hw - WALL, hd, hw + WALL, hd + WALL));
  }
  /** insegna al neon col nome del negozio, in alto sulla parete di fondo */
  sign(text: string, color: string, z: number) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
    const g = c.getContext('2d')!;
    let px = 96;
    do { g.font = `800 ${px}px "Avenir Next", "Segoe UI", system-ui, sans-serif`; px -= 4; } while (g.measureText(text).width > 900 && px > 24);
    const w = Math.min(1004, g.measureText(text).width + 90);
    g.fillStyle = 'rgba(16,15,18,.92)'; g.beginPath(); g.roundRect(512 - w / 2, 14, w, 132, 26); g.fill();
    g.strokeStyle = color; g.lineWidth = 5; g.shadowColor = color; g.shadowBlur = 16; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowBlur = 26; g.fillStyle = color; g.fillText(text, 512, 84);
    g.shadowBlur = 8; g.fillStyle = 'rgba(255,255,255,.82)'; g.fillText(text, 512, 84);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.75), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    m.position.set(z > -this.d / 2 ? 2.8 : 0, this.h - 0.45, z + 0.04); m.userData.own = m.userData.tex = true; // in banca sopra gli sportelli
    if (this.mirrored) m.scale.x = -1; // nella stanza specchiata la scritta resta dritta
    this.content.add(m);
  }

  // ---------- pezzi ----------
  /** punto del pezzo che si sta montando → stanza */
  P(x: number, z: number): [number, number] {
    const { x: ax, z: az, r } = this.at, c = Math.cos(r), s = Math.sin(r);
    return [ax + x * c + z * s, az - x * s + z * c];
  }
  /** monta un pezzo con l'origine in (x, z), girato di r (multiplo di π/2; π/2 = il davanti guarda +x) */
  unit(x: number, z: number, r: number, fn: () => void) {
    const prev = this.at;
    this.at = { x, z, r }; fn(); this.at = prev;
  }
  /** rettangolo del pezzo nelle coordinate della stanza */
  area(x0: number, z0: number, x1: number, z1: number) {
    const [a, b] = this.P(x0, z0), [c, d] = this.P(x1, z1);
    return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)] as const;
  }
  keepClear(x0: number, z0: number, x1: number, z1: number) {
    const [a, b, c, d] = this.area(x0, z0, x1, z1);
    this.clear.push(new THREE.Box3(new THREE.Vector3(a, 0, b), new THREE.Vector3(c, 1.4, d)));
  }
  solid(x0: number, z0: number, x1: number, z1: number, top: number) {
    const r = rect(...this.area(x0, z0, x1, z1));
    this.solids.push(r); this.tops.set(r, top);
    if (this.level) this.levels.set(r, this.level);
  }
  setKeeper(x: number, z: number) { const [a, b] = this.P(x, z); this.keeper = { x: a, z: b, heading: this.at.r }; }
  point(id: PointId, x: number, z: number, label: string) {
    this.points.push({ id, x, z, label });
    this.keepClear(x - 0.6, z - 0.6, x + 0.6, z + 0.6);
  }
  /** misura di un mobile (m) */
  size(name: string) { return this.sizes.get(name) ?? new THREE.Vector3(0.5, 0.5, 0.5); }
  /**
   * Mette un mobile: centro in (x, z), rot = verso dove guarda il davanti (0 = +z, π/2 = +x, π = -z, -π/2 = -x).
   * A terra è un ostacolo; ritorna la sua scatola (per appoggiarci sopra le cose).
   */
  f(name: string, x: number, z: number, rot = 0, o: { y?: number; solid?: boolean; scale?: number } = {}) {
    const [wx, wz] = this.P(x, z), t = this.furn.get(name);
    if (!t) { console.error('mobile che non esiste:', name); return new THREE.Box3(new THREE.Vector3(wx, 0, wz), new THREE.Vector3(wx, 0.9, wz)); }
    const c = t.clone(true);
    c.position.set(wx, (o.y ?? 0) + this.level, wz); c.rotation.y = rot + this.at.r; if (o.scale) c.scale.multiplyScalar(o.scale);
    c.updateMatrixWorld(true);
    this.placed.push(c);
    const b = new THREE.Box3().setFromObject(c);
    if (b.max.y > 0.06) this.taken.push(b.clone()); // sui tappeti si può appoggiare
    if (o.solid ?? o.y === undefined) { const r = rect(b.min.x, b.min.z, b.max.x, b.max.z); this.solids.push(r); this.tops.set(r, b.max.y - this.level); if (this.level) this.levels.set(r, this.level); }
    return this.level ? b.translate(new THREE.Vector3(0, -this.level, 0)) : b;
  }
  /** fila di mobili uno accanto all'altro lungo x (rot 0 o π) o lungo z (rot ±π/2), dal punto (x, z) */
  run(names: string[], x: number, z: number, rot: number) {
    const alongX = Math.abs(Math.sin(rot)) < 0.5, out: THREE.Box3[] = [];
    for (const n of names) {
      const w = this.size(n).x;
      out.push(this.f(n, alongX ? x + w / 2 : x, alongX ? z : z + w / 2, rot));
      if (alongX) x += w; else z += w;
    }
    return out;
  }
  /** unisce tutto quello che sta fermo, un disegno per materiale */
  private bake() {
    const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const o of this.placed) o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      // le geometrie compresse (Meshopt) hanno interi normalizzati: si passa a float prima di spostarle
      const src = mesh.geometry, g = new THREE.BufferGeometry(), mat = mesh.material as THREE.MeshStandardMaterial;
      const idx = src.index, n = src.attributes.position.count;
      for (const k of mat.map ? (['position', 'normal', 'uv'] as const) : (['position', 'normal'] as const)) {
        const a = src.getAttribute(k), s = k === 'uv' ? 2 : 3;
        if (!a) continue;
        const arr = new Float32Array(n * s);
        for (let i = 0; i < n; i++) { arr[i * s] = a.getX(i); arr[i * s + 1] = a.getY(i); if (s === 3) arr[i * s + 2] = a.getZ(i); }
        g.setAttribute(k, new THREE.BufferAttribute(arr, s));
      }
      g.setIndex(idx ? Array.from(idx.array) : Array.from({ length: n }, (_, i) => i));
      g.applyMatrix4(mesh.matrixWorld);
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      if (!groups.has(mat)) groups.set(mat, []);
      groups.get(mat)!.push(g);
    });
    const own = (list: THREE.BufferGeometry[], mat: THREE.Material) => {
      if (!list.length) { mat.dispose(); return; }
      const m = new THREE.Mesh(mergeGeometries(list)!, mat);
      list.forEach((g) => g.dispose()); m.userData.own = true; this.content.add(m);
    };
    if (this.tiling.length) { const m = new THREE.Mesh(mergeGeometries(this.tiling)!, this.floorMat!); this.tiling.forEach((g) => g.dispose()); this.content.add(m); }
    if (this.plaster.count) this.add(this.plaster.build(true), this.mats.wall);
    own(this.glows, new THREE.MeshBasicMaterial({ vertexColors: true }));
    own(this.panes, new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
    own(this.boards, this.boards.length ? new THREE.MeshStandardMaterial({ map: this.floor('parquet'), roughness: 0.5 }) : new THREE.MeshStandardMaterial());
    this.tiling = []; this.boards = []; this.glows = []; this.panes = []; this.plaster = new GeoBuilder();
    if (this.boxes.length) groups.set(this.boxMat, this.boxes);
    for (const [mat, list] of groups) {
      const g = mergeGeometries(list, false);
      list.forEach((x) => x.dispose());
      if (!g) { console.error('arredi non uniti', mat.name); continue; }
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      this.content.add(mesh);
    }
    for (const [kind, { m, c }] of this.stock) {
      const mesh = new THREE.InstancedMesh(STOCK_GEO[kind](), this.stockMat[kind], m.length);
      m.forEach((x, i) => { mesh.setMatrixAt(i, x); mesh.setColorAt(i, c[i]); });
      this.content.add(mesh);
    }
    this.placed = []; this.boxes = [];
  }

  /** legni e stoffe dei mobili di Kenney cambiano colore da un negozio all'altro (rnd nullo: quelli originali, per casa) */
  recolor(rnd: Rnd | null, wood: string | null = null, carpet: string | null = null) {
    const tone: Record<string, string | null> = rnd ? { wood: pickOf(WOODS, rnd), carpet: pickOf(CLOTHS, rnd) } : { wood, carpet };
    for (const [m, c] of this.furnMats) {
      const k = /^wood/i.test(m.name) ? 'wood' : /^carpet(?!White)/i.test(m.name) ? 'carpet' : '';
      m.color.copy(c);
      if (tone[k]) m.color.set(tone[k]!).multiplyScalar(/dark/i.test(m.name) ? 0.7 : 1);
    }
  }

  // ---------- decorazioni sparse ----------
  /** c'è posto per questa scatola? (dentro la stanza, lontano dalle altre cose e dalle zone da lasciare libere) */
  fits(b: THREE.Box3, pad: number) {
    const q = b.clone().expandByScalar(pad - 0.001), hw = this.w / 2 + 0.02, hd = this.d / 2 + 0.02;
    if (b.min.x < -hw || b.max.x > hw || b.min.z < -hd || b.max.z > hd) return false;
    return !this.taken.some((t) => t.intersectsBox(q)) && !this.clear.some((t) => t.intersectsBox(b));
  }
  /** posto a caso contro una parete per un oggetto largo w e profondo d: centro e verso */
  private wallSpot(w: number, d: number, rnd: Rnd) {
    const side = Math.floor(rnd() * 4), hw = this.w / 2, hd = this.d / 2, t = (rnd() * 2 - 1) * ((side % 2 ? hd : hw) - w / 2 - 0.15), o = d / 2 + 0.02;
    if (side === 0) return { x: t, z: -hd + o, r: 0 };
    if (side === 1) return { x: -hw + o, z: t, r: Math.PI / 2 };
    if (side === 2) return { x: t, z: hd - o, r: Math.PI };
    return { x: hw - o, z: t, r: -Math.PI / 2 };
  }
  boxAt(x: number, y: number, z: number, r: number, s: THREE.Vector3) {
    const turned = Math.abs(Math.sin(r)) > 0.5, w = turned ? s.z : s.x, d = turned ? s.x : s.z;
    return new THREE.Box3(new THREE.Vector3(x - w / 2, y, z - d / 2), new THREE.Vector3(x + w / 2, y + s.y, z + d / 2));
  }
  /** n cose grandi appoggiate alle pareti (mai più di due uguali) */
  stand(pool: string[], n: number, rnd: Rnd) {
    const used = new Map<string, number>();
    for (let k = n * 14; k > 0 && n > 0; k--) {
      const name = pickOf(pool, rnd), s = this.size(name), p = this.wallSpot(s.x, s.z, rnd);
      if ((used.get(name) ?? 0) >= 2 || !this.fits(this.boxAt(p.x, 0, p.z, p.r, s), 0.1)) continue;
      const b = this.f(name, p.x, p.z, p.r);
      used.set(name, (used.get(name) ?? 0) + 1); n--;
      if (/Cabinet|barrel/i.test(name) && b.max.y < 1.9) this.onTop(b, VASES, 1, rnd);
    }
  }
  /** n cose appese */
  hang(pool: string[], n: number, rnd: Rnd) {
    const used = new Map<string, number>();
    for (let k = n * 14; k > 0 && n > 0; k--) {
      const name = pickOf(pool, rnd), s = this.size(name), p = this.wallSpot(s.x, s.z, rnd), y = 1.75 - s.y / 2 + (name === 'bull_head' ? 0.3 : 0);
      if ((used.get(name) ?? 0) >= 2 || !this.fits(this.boxAt(p.x, y, p.z, p.r, s), 0.12)) continue;
      this.f(name, p.x, p.z, p.r, { y });
      used.set(name, (used.get(name) ?? 0) + 1); n--;
    }
  }
  /** manifesti disegnati dal codice coi colori del negozio, in cornice */
  private hangPosters(n: number, accent: string, rnd: Rnd) {
    const s = new THREE.Vector3(0.7, 0.95, 0.04), y = 1.35, prints: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 60 && prints.length < n; k++) {
      const p = this.wallSpot(s.x, s.z, rnd);
      if (!this.fits(this.boxAt(p.x, y, p.z, p.r, s), 0.12)) continue;
      this.unit(p.x, p.z, p.r, () => this.box(0, y, 0, s.x, s.y, 0.03, 0x1d1b1a, false));
      const g = new THREE.PlaneGeometry(s.x - 0.06, s.y - 0.06), uv = g.getAttribute('uv') as THREE.BufferAttribute, c = prints.length % 8;
      for (let j = 0; j < uv.count; j++) uv.setXY(j, ((this.mirrored ? 1 - uv.getX(j) : uv.getX(j)) + (c % 4)) / 4, (uv.getY(j) + Math.floor(c / 4)) / 2);
      g.translate(0, y + s.y / 2, 0.018).rotateY(p.r).translate(p.x, 0, p.z);
      prints.push(g);
    }
    if (!prints.length) return;
    const m = new THREE.Mesh(mergeGeometries(prints)!, new THREE.MeshStandardMaterial({ map: posterSheet(accent, rnd), roughness: 0.6 }));
    prints.forEach((g) => g.dispose());
    m.userData.own = m.userData.tex = true;
    this.content.add(m);
  }
  /** fino a n oggetti sopra un mobile (b: la sua scatola) */
  onTop(b: THREE.Box3, pool: string[], n: number, rnd: Rnd) {
    const y = b.max.y + 0.002, w = b.max.x - b.min.x, d = b.max.z - b.min.z, put: THREE.Box3[] = [];
    this.unit(0, 0, 0, () => {
      for (let k = 0; k < n * 8 && put.length < n; k++) {
        const name = pickOf(pool, rnd), s = this.size(name), r = Math.floor(rnd() * 4) * (Math.PI / 2), turned = Math.abs(Math.sin(r)) > 0.5, bw = turned ? s.z : s.x, bd = turned ? s.x : s.z;
        if (bw > w * 0.98 || bd > d * 0.98 || s.y > 0.8) continue;
        const x = b.min.x + bw / 2 + rnd() * (w - bw), z = b.min.z + bd / 2 + rnd() * (d - bd), q = this.boxAt(x, y, z, r, s);
        if (put.some((o) => o.intersectsBox(q))) continue;
        put.push(q); this.f(name, x, z, r, { y });
      }
    });
  }
  /** lampade al soffitto in griglia */
  lamps(t: string, rnd: Rnd) {
    const name = pickOf(this.lampSet ?? LAMPS[t] ?? ['lampSquareCeiling', 'modern_ceiling_lamp_01', 'lampSquareCeiling'], rnd), s = this.size(name);
    const flat = s.y < 0.3, nx = flat && this.w > 12 ? 3 : 2, nz = Math.max(2, Math.round(this.d / (flat ? 3.5 : 5)));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.f(name, this.w * ((i + 0.5) / nx - 0.5), this.d * ((j + 0.5) / nz - 0.5), 0, { y: this.h - s.y });
  }

  /** cassa sul bancone: il cassetto esce verso il negoziante (dir) */
  till(x: number, y: number, z: number, dirX: number, dirZ: number) {
    const g = new THREE.Group();
    const mat = (c: number, r = 0.5, m = 0.2) => { const mm = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); return mm; };
    const part = (w: number, h: number, d: number, px: number, py: number, pz: number, m: THREE.Material, rx = 0) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(px, py, pz); b.rotation.x = rx; b.userData.own = true; g.add(b); return b;
    };
    const dark = mat(0x26282c, 0.45, 0.3);
    part(0.42, 0.1, 0.38, 0, 0.05, 0, dark);
    part(0.4, 0.09, 0.2, 0, 0.14, -0.06, dark, 0.35);
    const scr = part(0.22, 0.13, 0.02, 0, 0.27, -0.15, mat(0x0d1a22, 0.2, 0), -0.25);
    (scr.material as THREE.MeshStandardMaterial).emissive.set(0x1d5a6a);
    part(0.06, 0.02, 0.06, 0.14, 0.2, 0.06, mat(0xc9c9c9));
    const drawer = part(0.38, 0.07, 0.34, 0, -0.035, 0.02, mat(0x9aa0a6, 0.4, 0.5));
    // banconote nel cassetto
    for (let i = 0; i < 4; i++) { const n = part(0.07, 0.012, 0.14, -0.12 + i * 0.08, 0.0, 0, mat(i % 2 ? 0x6aa06a : 0xd9b26a, 0.8, 0)); drawer.add(n); n.position.set(-0.12 + i * 0.08, 0.035, 0.02); }
    const [wx, wz] = this.P(x, z);
    g.position.set(wx, y + 0.07, wz);
    g.rotation.y = Math.atan2(dirX, dirZ) + this.at.r;
    this.content.add(g);
    this.register = { x: wx, z: wz, drawer, out: new THREE.Vector3(0, -0.035, 0.02), open: 0 };
  }
  /** apre (1) o chiude (0) il cassetto della cassa, piano */
  setDrawer(open: number, dt: number) {
    const r = this.register;
    if (!r) return;
    r.open += (open - r.open) * Math.min(1, dt * 6);
    r.drawer.position.set(r.out.x, r.out.y, r.out.z + r.open * 0.3);
  }

  /** bancone della cassa dei negozi: il negoziante nell'origine guarda +z, i clienti stanno dall'altra parte */
  checkout(len = 1.8) {
    const w = this.size('kitchenBar').x, n = Math.max(2, Math.round(len / w)), half = (n * w) / 2;
    const top = Math.max(...this.run(Array(n).fill('kitchenBar'), -half, 0.75, 0).map((b) => b.max.y));
    this.setKeeper(0, 0);
    this.till(-0.35, top, 0.75, 0, -1);
    this.f('computerScreen', 0.35, 0.75, Math.PI, { y: top });
    this.keepClear(-half, -0.4, half, 1.9);
  }
  /** cassa in fondo al negozio o vicino all'ingresso; vero se è in fondo */
  private placeCheckout(rnd: Rnd, back = rnd() < 0.4) {
    if (back) this.unit((rnd() - 0.5) * (this.w - 5), -this.d / 2 + 1.0, 0, () => this.checkout(2.6));
    else this.unit(this.w / 2 - 1.9, this.d / 2 - 1.45, Math.PI, () => this.checkout());
    return back;
  }
  /** banco del bar lungo len contro la parete (z = 0): mobili e bottiglie dietro, sgabelli davanti */
  private barCounter(len: number, stools: boolean, rnd: Rnd) {
    const cw = this.size('kitchenCabinet').x, cd = this.size('kitchenCabinet').z, n = Math.floor((len - 0.6) / cw), x0 = -(n * cw) / 2;
    const back = this.run(Array.from({ length: n }, () => (rnd() < 0.4 ? 'kitchenCabinetDrawer' : 'kitchenCabinet')), x0, cd / 2, 0);
    const top = back[0].max.y;
    [pickOf(['kitchenCoffeeMachine', 'kitchenBlender'], rnd), 'kitchenCoffeeMachine', pickOf(['boombox', 'radio', 'toaster'], rnd)].forEach((name, i) => this.f(name, x0 + 0.5 + i * 0.75, 0.33, 0, { y: top }));
    this.shelves(0, 0.1, len - 1.4, rnd() < 0.75 ? 'bottle' : 'can', rnd, 1.4);
    // banco
    const bw = this.size('kitchenBar').x, bd = this.size('kitchenBar').z, bz = cd + 0.85 + bd / 2, m = Math.max(3, Math.floor((len - 0.8) / bw) - 2), half = (m * bw) / 2;
    const bars = this.run(['kitchenBarEnd', ...Array(m).fill('kitchenBar'), 'kitchenBarEnd'], -half - this.size('kitchenBarEnd').x, bz, 0);
    const bt = Math.max(...bars.map((b) => b.max.y));
    this.setKeeper(half - 1.1, cd + 0.42);
    this.till(half - 0.4, bt, bz, 0, -1);
    this.keepClear(-len / 2, 0, len / 2, bz);
    const snacks = ['croissant', 'carrot_cake', 'strawberry_chocolate_cake', 'lemon', 'brass_pot_02', 'potted_plant_04', 'wine_bottles_01', 'croissant'];
    for (let x = -half + 0.4; x < half - 1; x += 0.75 + rnd() * 0.5) { const s = pickOf(snacks, rnd); if (this.size(s).z < bd) this.f(s, x, bz, 0, { y: bt }); }
    if (stools) {
      const st = pickOf(['stoolBar', 'stoolBarSquare', 'bar_chair_round_01', 'metal_stool_03'], rnd);
      for (let x = -half + 0.2; x <= half; x += 0.95) { this.f(st, x, bz + bd / 2 + 0.42, Math.PI, { solid: false }); this.seat(x, bz + bd / 2 + 0.42, Math.PI, 0.74); }
    }
    this.keepClear(-half, bz, half, bz + 1.7);
  }
  /** posto dove ci si può sedere a mangiare (player/dining.ts) */
  private seat(x: number, z: number, r: number, y: number) { const [a, b] = this.P(x, z); this.points.push({ id: 'siediti', x: a, z: b, label: 'Siediti', sy: y, h: this.at.r + r }); }
  /** tavolini con le sedie ovunque ci sia posto */
  private tables(rnd: Rnd, o: { table: string; chair: string; four: boolean; top: string[]; gapX: number; gapZ: number }) {
    const ts = this.size(o.table), cs = this.size(o.chair), off = ts.x / 2 + cs.z * 0.35, oz = ts.z / 2 + cs.z * 0.35;
    const ex = off + cs.z / 2, ez = o.four ? oz + cs.z / 2 : ts.z / 2;
    const nx = Math.max(1, Math.floor((this.w - 0.8) / (ex * 2 + o.gapX))), nz = Math.max(1, Math.floor((this.d - 0.8) / (ez * 2 + o.gapZ)));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = (this.w - 0.6) * ((i + 0.5) / nx - 0.5) + (rnd() - 0.5) * 0.2, z = (this.d - 0.6) * ((j + 0.5) / nz - 0.5) + (rnd() - 0.5) * 0.2;
      if (rnd() < 0.1 || !this.fits(new THREE.Box3(new THREE.Vector3(x - ex, 0, z - ez), new THREE.Vector3(x + ex, 1.2, z + ez)), 0.15)) continue;
      const b = this.f(o.table, x, z); this.seat(x - off, z, Math.PI / 2, 0.5); this.seat(x + off, z, -Math.PI / 2, 0.5);
      this.f(o.chair, x - off, z, Math.PI / 2); this.f(o.chair, x + off, z, -Math.PI / 2);
      if (o.four) { this.f(o.chair, x, z - oz, 0); this.f(o.chair, x, z + oz, Math.PI); }
      if (rnd() < 0.8) this.onTop(b, o.top, 1 + Math.floor(rnd() * 2), rnd);
    }
  }
  /** mensole a muro (z = 0 è la parete) piene di merce */
  shelves(x: number, z: number, len: number, kind: ItemKind, rnd: Rnd, y0 = 1.2, levels = 3, color = 0x6b4a30) {
    for (let k = 0; k < levels; k++) this.box(x, y0 + k * 0.45, z + 0.08, len, 0.04, 0.32, color, false);
    if (y0 < 1.1) this.solid(x - len / 2, z - 0.1, x + len / 2, z + 0.26, y0 + levels * 0.45);
    this.goods(x, z + 0.08, len, Array.from({ length: levels }, (_, k) => y0 + 0.04 + k * 0.45), kind, rnd);
    const [a, b, c, d] = this.area(x - len / 2, z - 0.1, x + len / 2, z + 0.28);
    this.taken.push(new THREE.Box3(new THREE.Vector3(a, y0 < 1.1 ? 0 : y0, b), new THREE.Vector3(c, y0 + levels * 0.45, d)));
  }
  /** scaffale da negozio a due facce, lungo x, centrato nell'origine */
  gondola(len: number, kind: ItemKind, rnd: Rnd, color: number, h = 1.7) {
    this.box(0, 0, 0, len, h, 0.1, color);
    this.box(0, 0, 0, len, 0.22, 0.75, 0x4a4643);
    this.box(0, h, 0, len + 0.04, 0.03, 0.2, 0x9a958c, false);
    const ys: number[] = [];
    for (let y = 0.22; y < h - 0.3; y += 0.46) { ys.push(y + 0.03); if (y > 0.3) this.box(0, y, 0, len, 0.03, 0.75, color, false); }
    for (const s of [-1, 1]) this.goods(0, s * 0.22, len - 0.1, ys, kind, rnd);
  }
  /** merce in fila sui ripiani (poi tutta insieme in bake) */
  goods(x: number, z: number, len: number, levels: number[], kind: ItemKind, rnd: Rnd) {
    const step = { bottle: 0.14, box: 0.26, can: 0.13, book: 0.06, shirt: 0.11, fruit: 0.1 }[kind] / this.density, per = Math.floor(len / step), pal = STOCK_COLORS[kind];
    if (!this.stock.has(kind)) this.stock.set(kind, { m: [], c: [] });
    const st = this.stock.get(kind)!, v = new THREE.Vector3(), q = new THREE.Quaternion(), k = new THREE.Vector3();
    for (const y of levels) {
      // a gruppi dello stesso prodotto, come nei negozi veri, con qualche buco
      let color = new THREE.Color(), left = 0, sc = 1;
      for (let i = 0; i < per; i++) {
        if (left-- <= 0) { color = new THREE.Color(pickOf(pal, rnd)); left = 1 + Math.floor(rnd() * 5); sc = 0.8 + rnd() * 0.25; }
        if (rnd() < 0.07) continue;
        const [wx, wz] = this.P(x - len / 2 + (i + 0.5) * (len / per), z + (rnd() - 0.5) * 0.04);
        st.m.push(new THREE.Matrix4().compose(v.set(wx, y, wz), q.setFromAxisAngle(UP, this.at.r + (rnd() - 0.5) * 0.12), k.set(this.density ** -0.6, sc, this.density ** -0.4)));
        st.c.push(color);
      }
    }
  }
  /** tavoli da esposizione con sopra la merce, dove resta posto (zona: x0, z0, x1, z1) */
  private displays(tries: number, [x0, z0, x1, z1]: [number, number, number, number], pool: string[], n: number, rnd: Rnd) {
    for (let k = 0; k < tries; k++) {
      const name = pickOf(['wooden_table_02', 'round_wooden_table_01', 'tableCrossCloth', 'tableGlass', 'round_wooden_table_02'], rnd), x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (this.fits(this.boxAt(x, 0, z, 0, this.size(name)), 0.6)) this.onTop(this.f(name, x, z), pool, n, rnd);
    }
  }

  // ---------- negozi ----------
  private bar(rnd: Rnd) {
    const side = rnd() < 0.5, len = side ? Math.min(8, this.d - 5) : this.w - 2.5;
    if (side) this.unit(-this.w / 2, -this.d / 2 + len / 2 + 0.3, Math.PI / 2, () => this.barCounter(len, true, rnd));
    else this.unit(0, -this.d / 2, 0, () => this.barCounter(len, true, rnd));
    const [table, chair] = pickOf([['tableRound', 'chairModernCushion'], ['round_wooden_table_02', 'wooden_stool_01'], ['tableGlass', 'chairModernFrameCushion'], ['round_wooden_table_02', 'GreenChair_01']], rnd);
    this.tables(rnd, { table, chair, four: false, top: ['tea_set_01', 'croissant', 'ceramic_vase_03', 'potted_plant_04', 'carrot_cake'], gapX: 0.9, gapZ: 1.0 });
  }
  private restaurant(rnd: Rnd) {
    const side = rnd() < 0.5, len = 5.5 + rnd() * 1.5;
    if (side) this.unit(-this.w / 2, -this.d / 2 + len / 2 + 0.3, Math.PI / 2, () => this.barCounter(len, false, rnd));
    else this.unit(-this.w / 2 + len / 2 + 0.2, -this.d / 2, 0, () => this.barCounter(len, false, rnd));
    // angolo del vino: botti e bottiglie
    const n = 2 + Math.floor(rnd() * 2), s = this.size('wine_barrel_01');
    for (let i = 0; i < n; i++) { const b = this.f('wine_barrel_01', this.w / 2 - 0.5 - i * (s.x + 0.08), -this.d / 2 + 0.5); if (i % 2 === 0) this.onTop(b, ['brass_vase_02', 'CheeseBox_01', 'ceramic_vase_01'], 1, rnd); }
    this.unit(this.w / 2 - 1.3, -this.d / 2, 0, () => this.shelves(0, 0.1, 2.2, 'bottle', rnd, 1.35));
    const [table, chair] = pickOf([['tableCloth', 'chairCushion'], ['round_wooden_table_01', 'GreenChair_01'], ['tableCrossCloth', 'chairCushion'], ['wooden_table_02', 'chair']], rnd);
    this.tables(rnd, { table, chair, four: rnd() < 0.5, top: ['tea_set_01', 'ceramic_vase_03', 'ceramic_vase_01', 'potted_plant_04', 'brass_vase_02'], gapX: 0.75, gapZ: 0.8 });
  }
  /** alimentari, farmacia, tabacchi e negozi generici */
  private general(t: string, name: string, rnd: Rnd) {
    const hw = this.w / 2, hd = this.d / 2, back = this.placeCheckout(rnd);
    const type = t !== 'negozio' ? '' : /libr|cart|edic/i.test(name) ? 'libri' : /\b(tim|tre|wind|voda)|tele|elett|euron|comp/i.test(name) ? 'elettronica' : pickOf(Object.keys(GOODS), rnd);
    const g = GOODS[type];
    const kinds: ItemKind[] = t === 'alimentari' ? ['box', 'can', 'bottle', 'box', 'can'] : t === 'farmacia' ? ['box', 'bottle'] : t === 'tabacchi' ? ['book', 'box', 'can'] : [g.shelf];
    const color = pickOf([0xd7d2c8, 0x8a6748, 0xb9bec4, 0x3d4248, 0xe9e4dc], rnd), wood = pickOf([0x6b4a30, 0xd8d3c9, 0x2f2c2a], rnd);
    // pareti: mensole sul fondo (di fianco alla cassa, se è lì) e a sinistra
    if (!back) this.unit(0, -hd, 0, () => this.shelves(0, 0.1, this.w - 2.5, pickOf(kinds, rnd), rnd, 0.35, 4, wood));
    else for (const s of [-1, 1]) { const x = s * (hw - 1.3); if (Math.abs(x - this.keeper.x) > 2.5) this.unit(x, -hd, 0, () => this.shelves(0, 0.1, 2.2, pickOf(kinds, rnd), rnd, 0.35, 4, wood)); }
    if (t === 'alimentari') {
      const fw = this.size('kitchenFridgeLarge').x, n = 3 + Math.floor(rnd() * 2);
      this.run(Array(n).fill('kitchenFridgeLarge'), -hw + this.size('kitchenFridgeLarge').z / 2 + 0.02, hd - 2.5 - n * fw, Math.PI / 2);
      // frutta e verdura in cassette su un banco in legno
      this.unit(-hw + 0.45, -hd + 3.6, Math.PI / 2, () => {
        const y = this.box(0, 0, 0, 2.6, 0.7, 0.75, 0x7a5636);
        for (let i = 0; i < 4; i++) { const x = -0.95 + i * 0.63, c = this.f('plastic_crate_02', x, 0, Math.PI / 2, { y }); this.heap(pickOf(['lemon', 'yellow_onion', 'food_pears_asian_01', 'lemon'], rnd), x, c.max.y, rnd); }
      });
    } else this.unit(-hw, -0.3, Math.PI / 2, () => this.shelves(0, 0.1, this.d * 0.45, pickOf(kinds, rnd), rnd, 0.35, 4, wood));
    // corsie: per largo o per lungo
    const z0 = -hd + (back ? 4 : 2.6), z1 = hd - 3.6, x0 = -hw + 2.2, x1 = hw - 1.5, height = pickOf([1.3, 1.7, 1.7], rnd), few = t !== 'alimentari';
    if (rnd() < 0.5) for (let z = z0, i = 0; z <= z1 && i < (few ? 1 : 5); z += 2.3, i++) this.unit((x0 + x1) / 2, z, 0, () => this.gondola(x1 - x0 - 1, pickOf(kinds, rnd), rnd, color, height));
    else for (let x = x0 + 0.6, i = 0; x <= x1 - 0.4 && i < (few ? 2 : 6); x += 2.3, i++) this.unit(x, (z0 + z1) / 2, Math.PI / 2, () => this.gondola(z1 - z0, pickOf(kinds, rnd), rnd, color, height));
    if (t === 'farmacia') for (let i = 0; i < 2; i++) this.f('chairRounded', hw - 0.45, -1 + i * 0.8, -Math.PI / 2);
    // merce in mostra nello spazio che resta
    if (g) this.stand(g.big, 3, rnd);
    const show = g?.show ?? (t === 'alimentari' ? ['bananas', 'long_life_food', 'russian_food_cans_01', 'CheeseBox_01', 'wine_bottles_01', 'croissant', 'carrot_cake'] : t === 'farmacia' ? ['medical_box', 'all_purpose_cleaner', 'potted_plant_04', 'medical_box'] : ['vintage_suitcase', 'CheeseBox_01', 'horse_statue_01', 'ceramic_vase_03', 'radio', 'books']);
    this.displays(30, [-hw + 1.2, -hd + 1.5, hw - 1.2, hd - 1.5], show, 4, rnd);
  }
  /** un frutto sul banco dell'ortofrutta */
  heapItem(x: number, y: number, z: number, color: number) {
    if (!this.stock.has('fruit')) this.stock.set('fruit', { m: [], c: [] });
    const st = this.stock.get('fruit')!;
    st.m.push(new THREE.Matrix4().makeTranslation(x, y, z)); st.c.push(new THREE.Color(color));
  }
  /** mucchio di frutta in una cassetta (y: il bordo) */
  heap(name: string, x: number, y: number, rnd: Rnd) {
    const big = this.size(name).x > 0.12;
    if (big) for (const s of [-1, 1]) this.f(name, x, s * 0.11, rnd() * 6, { y: y - 0.08 });
    else for (let i = 0; i < 22; i++) this.f(name, x + (rnd() - 0.5) * 0.28, (rnd() - 0.5) * 0.38, rnd() * 6, { y: y - 0.1 + (i / 22) * 0.07 });
  }

  /** lavanderia a gettoni: lavatrici lungo due pareti e in un'isola, asciugatrici sopra, panche e tavolo per piegare */
  private laundry(rnd: Rnd) {
    const hw = this.w / 2, hd = this.d / 2, s = this.size('washer');
    this.placeCheckout(rnd, false);
    const stack = (x: number, z: number, r: number) => { const b = this.f('washer', x, z, r); this.f('washer', x, z, r, { y: b.max.y + 0.02, solid: false }); };
    const nz = Math.floor((this.d - 5) / (s.x + 0.06)), nx = Math.floor((this.w - 3.4) / (s.x + 0.06));
    for (let i = 0; i < nz; i++) stack(-hw + s.z / 2 + 0.05, -hd + 1.6 + (i + 0.5) * (s.x + 0.06), Math.PI / 2);
    for (let i = 0; i < nx; i++) stack(-hw + 1.8 + (i + 0.5) * (s.x + 0.06), -hd + s.z / 2 + 0.05, 0);
    const top = this.box(0.6, 0, -1.6, 3.2, 0.88, 1, 0xdfe6e8);
    for (const [x, c] of [[-0.5, 0xd86a5a], [0.3, 0x5a8fc4], [1.2, 0xe8e2d6], [1.7, 0x6da06a]]) for (let k = 0; k < 3; k++) this.box(x + 0.02 * k, top + k * 0.06, -1.6 + 0.02 * k, 0.42, 0.055, 0.34, c, false);
    for (const z of [0.5, 1.4]) { this.box(-1.2, 0.4, z, 2.2, 0.07, 0.42, 0x3a9ac4); for (const q of [-0.9, 0.9]) this.box(-1.2 + q, 0, z, 0.07, 0.4, 0.36, 0x2c3035, false); }
  }
  private lampSet: string[] | null = null;
  /** abbigliamento: stender con i vestiti appesi, specchio, cassa */
  private clothes(rnd: Rnd, style: Style) {
    const hd = this.d / 2, hw = this.w / 2, back = this.placeCheckout(rnd), mz = rnd() * 1.6 - 0.8;
    this.mirror(hw, mz, -1, 0.3, 1.1, 2.0);
    this.f('rugRound', hw - 1.2, mz, 0, { solid: false });
    this.point('vestiti', hw - 1.3, mz, 'Prova');
    for (const z of [mz - 1.3, mz + 1.3]) this.f('coatRackStanding', hw - 0.4, z);
    if (style === 'scarpe') { // scatole alle pareti, scaffali bassi in mezzo e sedute per provare
      const box = [0x6b2430, 0xc8bca8, 0x2f2c2a][Math.floor(rnd() * 3)];
      this.unit(-hw, -0.5, Math.PI / 2, () => this.shelves(0, 0.1, this.d - 6, 'box', rnd, 0.4, 5, box));
      for (let z = -hd + (back ? 4.2 : 2.6); z <= hd - 4.4; z += 2.6) { this.unit(-0.6, z, 0, () => this.gondola(this.w - 7, 'box', rnd, box, 1.15)); this.f('Ottoman_01', hw - 2.9, z + 1.1); }
      if (!back) this.unit(0, -hd, 0, () => this.shelves(0, 0.1, this.w - 3, 'box', rnd, 0.4, 5, box));
      return;
    }
    // stender lungo la parete, poi in mezzo: file dritte o di traverso
    this.rack(-hw + 0.45, 0, this.d - 6, rnd);
    const z0 = -hd + (back ? 4 : 2.2), z1 = hd - 4.2;
    if (rnd() < 0.5) for (let x = -hw + 2.6; x < hw - 2.6; x += 2.1) this.rack(x, (z0 + z1) / 2, z1 - z0, rnd);
    else for (let z = z0 + 0.4; z <= z1; z += 2.0) this.unit(-0.5, z, Math.PI / 2, () => this.rack(0, 0, this.w - 6.2, rnd));
    if (!back) this.unit(0, -hd, 0, () => this.shelves(0, 0.1, this.w - 3, 'box', rnd, 0.5, 4, pickOf([0x6b4a30, 0xd8d3c9, 0x2f2c2a], rnd)));
    this.displays(20, [-hw + 1.2, -hd + 1.5, hw - 1.2, hd - 1.5], CLOTHES[style].tops, 2, rnd);
  }
  /** specchio sulla parete laterale (x = wx, lato verso dir): cornice scura e lastra lucida */
  private mirror(wx: number, z: number, dir: number, y: number, w: number, h: number) {
    this.box(wx + dir * 0.02, y, z, 0.04, h, w + 0.08, 0x2a2724, false);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h - 0.08), new THREE.MeshStandardMaterial({ color: 0xdde6ea, metalness: 1, roughness: 0.04, envMapIntensity: 2.2 }));
    glass.position.set(wx + dir * 0.045, y + h / 2, z); glass.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; glass.userData.own = true;
    this.content.add(glass);
  }
  /** stender lungo z, centrato in (x, z): due montanti, barra cromata, grucce con le magliette */
  private rack(x: number, z: number, len: number, rnd: Rnd) {
    for (const e of [-1, 1]) this.box(x, 0, z + (e * len) / 2, 0.05, 1.6, 0.05, 0xb9bec4, false);
    this.box(x, 1.58, z, 0.035, 0.035, len, 0xd0d4d8, false);
    this.box(x, 0, z, 0.5, 0.04, len, 0x8a8f94, false);
    this.solid(x - 0.3, z - len / 2 - 0.05, x + 0.3, z + len / 2 + 0.05, 1.6);
    const [wx, wz] = this.P(x, z);
    this.unit(wx, wz, this.at.r + Math.PI / 2, () => this.goods(0, 0, len - 0.2, [1.56], 'shirt', rnd));
  }

  /** parrucchiere: postazioni con specchio e poltrona lungo la parete, lavatesta in fondo, divanetto d'attesa */
  private salon(rnd: Rnd) {
    const hd = this.d / 2, hw = this.w / 2, n = Math.max(3, Math.floor((this.d - 4.5) / 2)), shelf = pickOf([0xe9e4dc, 0x5a3a28, 0x2f3236], rnd), old = rnd() < 0.65;
    for (let i = 0; i < n; i++) {
      const z = -hd + 1.6 + i * 2;
      const y = this.box(-hw + 0.2, 0.8, z, 0.4, 0.05, 1.2, shelf, false);
      this.mirror(-hw, z, 1, 0.95, 0.9, 1.15);
      for (const s of [-1, 1]) if (rnd() < 0.7) this.f(pickOf(['potted_plant_04', 'ceramic_vase_03', 'all_purpose_cleaner', 'brass_vase_02'], rnd), -hw + 0.24, z + s * 0.45, Math.PI / 2, { y });
      this.f(old ? 'BarberShopChair_01' : 'chairDesk', -hw + 1.35, z, -Math.PI / 2);
    }
    this.point('capelli', -hw + 2.5, -hd + 1.6, 'Taglio');
    this.run(['kitchenSink', 'kitchenSink', 'kitchenSink'], 0.4, -hd + this.size('kitchenSink').z / 2, 0);
    this.unit(1.8, -hd, 0, () => this.shelves(0, 0.1, 2.8, 'bottle', rnd, 1.5, 2));
    const sofa = pickOf(['loungeSofa', 'loungeSofaLong', 'loungeDesignSofa', 'sofa_02'], rnd), sd = this.size(sofa).z;
    this.f(sofa, hw - sd / 2 - 0.05, -0.5, -Math.PI / 2);
    this.onTop(this.f(pickOf(['tableCoffee', 'tableCoffeeGlass'], rnd), hw - sd - 0.9, -0.5, Math.PI / 2), ['books', 'potted_plant_04', 'books'], 2, rnd);
    this.placeCheckout(rnd, false);
    this.displays(16, [-1.5, -hd + 2.5, 1.5, hd - 3], ['all_purpose_cleaner', 'potted_plant_04', 'ceramic_vase_01', 'ornate_mirror_01', 'books', 'brass_vase_02'], 4, rnd);
  }

  /** armeria: banco a vetrina con le pistole, pareti con i fucili appesi, cassa sul banco */
  private gunShop(rnd: Rnd) {
    const hd = this.d / 2, hw = this.w / 2, cz = -hd + 2.4, len = this.w - 3.5, wood = pickOf([0x5a3a24, 0x3b2a20, 0x6f5136], rnd), cloth = pickOf([0x1f3a2a, 0x4a1c22, 0x22304a], rnd);
    // banco: base in legno, vetrina sopra con le armi corte sul panno
    this.box(0, 0, cz, len, 0.85, 0.75, wood);
    this.box(0, 0.85, cz, len, 0.02, 0.72, cloth, false);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.75), new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }));
    glass.position.set(0, 0.97, cz); glass.userData.own = true;
    this.content.add(glass);
    for (const s of [-1, 1]) this.box(0, 1.08, cz + s * 0.37, len + 0.04, 0.02, 0.05, wood, false); // cornice della vetrina
    const parts: THREE.BufferGeometry[] = [];
    const lay = (id: string, x: number, y: number, z: number, ry: number, rz = 0) => {
      const g = gunGeometry(id);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, rz)).setPosition(x, y, z));
      parts.push(g);
    };
    const pistols = WEAPONS.filter((w) => w.cat === 'pistole');
    for (let i = 0, x = -len / 2 + 0.4; x < len / 2 - 0.3; x += 0.62, i++) lay(pistols[i % pistols.length].id, x, 0.9, cz, Math.PI / 2, Math.PI / 2);
    // pannelli con le armi lunghe appese, sul fondo e di lato
    const longs = WEAPONS.filter((w) => w.cat !== 'pistole' && w.cat !== 'mani');
    const panel = (x: number, z: number, r: number, cols: number, from: number) => this.unit(x, z, r, () => {
      this.box(0, 1.0, 0.04, cols * 1.5, 1.6, 0.06, 0x2c3a2c, false);
      for (let i = 0; i < cols * 5; i++) { const [wx, wz] = this.P((i % cols) * 1.5 - (cols - 1) * 0.75 - 0.2, 0.12); lay(longs[(i + from) % longs.length].id, wx, 1.2 + Math.floor(i / cols) * 0.29, wz, Math.PI / 2 + r); }
    });
    panel(0, -hd, 0, Math.floor((this.w - 2) / 1.5), 0);
    panel(-hw, 0.6, Math.PI / 2, 2 + Math.floor(rnd() * 2), 5);
    const m = new THREE.Mesh(mergeGeometries(parts, false)!, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.45 }));
    parts.forEach((g) => g.dispose());
    m.userData.own = true;
    this.content.add(m);
    this.setKeeper(0.9, cz - 1.0);
    this.till(1.9, 1.09, cz, 0, -1);
    this.keepClear(-hw, -hd, hw, cz);
    this.point('armi', 0, cz + 1.0, 'Armi');
    this.keepClear(-len / 2, cz, len / 2, cz + 1.4);
    this.f(pickOf(['rugRectangle', 'rugRounded'], rnd), 0, 0.6, 0, { solid: false });
    // casse militari di lato, tavoli con munizioni e cimeli in mezzo
    const s = this.size('wooden_military_crate');
    for (const z of [-0.8, 1.2]) if (this.fits(this.boxAt(hw - s.z / 2 - 0.05, 0, z, Math.PI / 2, s), 0.05)) this.onTop(this.f('wooden_military_crate', hw - s.z / 2 - 0.05, z, -Math.PI / 2), ['ammo_box', 'binoculars', 'metal_toolbox'], 2, rnd);
    this.displays(60, [-hw + 1.5, -0.5, hw - 1.5, hd - 1.5], ['binoculars', 'ammo_box', 'katana_stand_01', 'metal_toolbox', 'medical_box', 'ammo_box'], 3, rnd);
  }

  /** banca: atrio con pilastri, sportelli a destra, porta del caveau in fondo a sinistra */
  private bank(wall: string) {
    const hd = this.d / 2, hw = this.w / 2, H = this.h, zp = -hd + 4.4, xr = -hw + 5.6, vx = -hw + 2.8, DW = 0.8, T = 0.35;
    const paint = new THREE.Color(wall).getHex(), dark = 0x3b2a20, steel = 0x8d949c;
    // tramezzo: pieno a destra (uffici chiusi), con l'apertura della porta blindata a sinistra
    this.box((xr + hw) / 2, 0, (zp - hd) / 2, hw - xr, H, zp + hd, paint);
    this.box((-hw + vx - DW) / 2, 0, zp - T / 2, vx - DW + hw, H, T, steel);
    this.box((vx + DW + xr) / 2, 0, zp - T / 2, xr - vx - DW, H, T, steel);
    this.box(vx, 2.3, zp - T / 2, DW * 2, H - 2.3, T, steel, false);
    this.box((xr + hw) / 2, 0, zp + 0.02, hw - xr, 1.1, 0.04, dark, false);
    this.keepClear(-hw, -hd, xr, zp + 3);
    // caveau: cassette di sicurezza alle pareti, quattro tavolini coi soldi
    for (let i = 0; i < 11; i++) for (let j = 0; j < 6; j++) {
      this.box(-hw + 0.42 + i * 0.47, 0.15 + j * 0.45, -hd + 0.1, 0.44, 0.42, 0.2, j % 2 ? 0xa7adb4 : 0x9aa1a9, false);
      this.box(-hw + 0.54 + i * 0.47, 0.34 + j * 0.45, -hd + 0.21, 0.05, 0.05, 0.02, 0xd9b23a, false);
    }
    const stacks: THREE.Mesh[] = [], mat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    ([[-hw + 0.5, -hd + 1.3], [-hw + 0.5, -hd + 2.8], [xr - 0.5, -hd + 1.3], [xr - 0.5, -hd + 2.8]] as const).forEach(([sx, sz], i) => {
      const top = this.box(sx, 0, sz, 0.7, 0.85, 1.1, 0x5c636b), m = new THREE.Mesh(moneyStack(), mat());
      m.position.set(sx, top, sz); m.userData.own = true; this.content.add(m); stacks.push(m);
      this.points.push({ id: 'caveau', x: sx + (i < 2 ? 0.95 : -0.95), z: sz, label: 'Prendi', i });
    });
    // porta blindata sui cardini a sinistra
    const door = new THREE.Group(), leaf = new THREE.Mesh(vaultDoor(DW * 2, 2.3), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.6 }));
    leaf.position.x = DW; leaf.userData.own = true; door.add(leaf);
    door.position.set(vx - DW, 0, zp - 0.05);
    const drill = new THREE.Mesh(drillGeo(), mat());
    drill.position.set(vx + 0.2, 1.15, zp + 0.42); drill.visible = false; drill.userData.own = true;
    this.content.add(door, drill);
    const solid = rect(vx - DW, zp - T, vx + DW, zp + 0.05);
    this.solids.push(solid);
    this.vault = { door, drill, solid, open: false, point: { x: vx, z: zp + 0.95 }, stacks };
    this.points.push({ id: 'trapano', x: vx, z: zp + 0.95, label: 'Trapano' });
    // sportelli: bancone col vetro, si passa dietro dal lato del caveau
    const x0 = xr + 1.3, len = hw - x0, cx = (x0 + hw) / 2, cz = zp + 2.1;
    this.box(cx, 0, cz, len, 1.05, 0.65, dark); this.glazed.add(this.solids[this.solids.length - 1]); this.box(cx, 1.05, cz, len, 0.04, 0.75, 0xe8e4da, false);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(len, 0.95, 0.03), new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false }));
    glass.position.set(cx, 1.62, cz); glass.userData.own = true; this.content.add(glass);
    const n = Math.max(2, Math.floor(len / 2));
    for (let i = 0; i <= n; i++) this.box(x0 + 0.03 + (i / n) * (len - 0.06), 1.09, cz, 0.06, 1.0, 0.1, dark, false);
    this.setKeeper(x0 + len * 0.3, zp + 1.0);
    this.till(x0 + len * 0.3 + 0.75, 1.09, cz - 0.1, 0, -1);
    this.keepClear(xr, zp, hw, cz + 1.4);
    for (const i of [0.62, 0.86]) this.f('computerScreen', x0 + len * i, cz - 0.1, Math.PI, { y: 1.09 });
    // pilastri (ci si ripara), cordoni della fila, scrivanie dei consulenti
    for (const x of [-hw * 0.42, hw * 0.42]) for (const z of [cz + 2.6, cz + 6]) { this.box(x, 0, z, 0.7, H, 0.7, paint); this.box(x, 0, z, 0.8, 0.25, 0.8, dark, false); }
    for (let i = 0; i < 4; i++) this.box(x0 + 0.5 + i * 1.3, 0, cz + 1.7, 0.06, 0.95, 0.06, 0xd9b23a, false);
    this.box(x0 + 0.5 + 1.95, 0.82, cz + 1.7, 3.9, 0.04, 0.03, 0x7a1f2b, false);
    for (const z of [cz + 3.6, cz + 6.2]) if (z < hd - 1.6) {
      const b = this.f('desk', hw - 1.5, z, -Math.PI / 2);
      this.f('laptop', hw - 1.45, z, Math.PI / 2, { y: b.max.y }); this.f('chairDesk', hw - 0.65, z, -Math.PI / 2); this.f('chairCushion', hw - 2.5, z, Math.PI / 2);
    }
    this.f('rugRectangle', 0, hd - 3.4, 0, { solid: false });
    this.alarmPanel(-hw, zp + 1.9, Math.PI / 2);
    this.posts = [{ x: 2.3, z: hd - 1.2, heading: Math.PI }, { x: xr + 0.2, z: zp + 0.7, heading: 0 }, { x: -hw + 0.8, z: cz + 4.2, heading: Math.PI / 2 }];
    for (const p of this.posts) this.keepClear(p.x - 0.5, p.z - 0.5, p.x + 0.5, p.z + 0.5);
  }

  /** gioielleria: dieci vetrine (di lato e in mezzo), banco con la cassa in fondo */
  private jeweller(rnd: Rnd) {
    const hd = this.d / 2, hw = this.w / 2, cz = -hd + 2.3, wood = pickOf([0x2a211c, 0x3b2a20, 0x24303a], rnd), velvet = pickOf([0x4a1c22, 0x1f2f4a, 0x1f3a2a], rnd);
    this.box(0, 0, cz, 3.2, 1.0, 0.65, wood); this.box(0, 1.0, cz, 3.3, 0.04, 0.72, 0xe8e4da, false);
    this.setKeeper(-0.4, cz - 1.0); this.till(0.7, 1.04, cz, 0, -1);
    this.keepClear(-2.4, -hd, 2.4, cz + 1.5);
    const put = (x: number, z: number, r: number) => this.unit(x, z, r, () => {
      this.box(0, 0, 0, 1.0, 0.82, 0.55, wood, false); this.box(0, 0.82, 0, 0.94, 0.03, 0.49, velvet, false);
      this.solid(-0.5, -0.275, 0.5, 0.275, 1.16); this.glazed.add(this.solids[this.solids.length - 1]);
      this.keepClear(-0.5, 0.2, 0.5, 1.1);
      const [px, pz] = this.P(0, 0.75);
      this.cases.push({ r: [...this.area(-0.5, -0.275, 0.5, 0.275)], px, pz, hp: 60, m: new THREE.Matrix4().makeRotationY(r).setPosition(x, 0.85, z) });
    });
    for (const z of [-1.7, 0.4, 2.5]) { put(-hw + 0.32, z, Math.PI / 2); put(hw - 0.32, z, -Math.PI / 2); }
    for (const z of [-0.7, 1.5]) { put(-1.95, z, 0); put(1.95, z, 0); }
    const n = this.cases.length, own = (m: THREE.InstancedMesh) => { m.userData.own = true; m.frustumCulled = false; this.content.add(m); return m; };
    this.caseMesh = {
      jewels: own(new THREE.InstancedMesh(jewelGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.75 }), n)),
      shards: own(new THREE.InstancedMesh(shardGeo(), new THREE.MeshStandardMaterial({ color: 0xdff2f8, roughness: 0.05, metalness: 0.2 }), n)),
      glass: own(new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 0.3, 0.55).translate(0, 0.15, 0), new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.22, roughness: 0.04, depthWrite: false }), n)),
    };
    this.cases.forEach((c, i) => { this.caseMesh!.jewels.setMatrixAt(i, c.m); this.caseMesh!.glass.setMatrixAt(i, c.m); this.caseMesh!.shards.setMatrixAt(i, NONE); });
    this.f('rugRectangle', 0, hd - 3.2, 0, { solid: false });
    this.alarmPanel(-hw + 0.9, -hd, 0);
    this.posts = [{ x: 2.2, z: hd - 1.0, heading: Math.PI }, { x: -2.2, z: cz + 0.1, heading: 0 }];
    for (const p of this.posts) this.keepClear(p.x - 0.5, p.z - 0.5, p.x + 0.5, p.z + 0.5);
  }

  /** centralina dell'allarme appesa al muro in (x, z), rivolta verso r: sportello, tastierino, spia */
  private alarmPanel(x: number, z: number, r: number) {
    const fx = Math.sin(r), fz = Math.cos(r), w = (u: number, v: number): [number, number] => [x + fz * u + fx * v, z - fx * u + fz * v], side = Math.abs(fx) > 0.5;
    const b = (u: number, y: number, v: number, a: number, h: number, d: number, c: number) => { const [X, Z] = w(u, v); this.box(X, y, Z, side ? d : a, h, side ? a : d, c, false); };
    b(0, 1.15, 0.05, 0.42, 0.56, 0.1, 0xd9dcdf); b(0, 1.18, 0.105, 0.36, 0.5, 0.012, 0xb4b9be);
    b(0, 1.52, 0.115, 0.22, 0.1, 0.012, 0x24303a);
    for (let i = 0; i < 9; i++) b(((i % 3) - 1) * 0.065, 1.26 + Math.floor(i / 3) * 0.065, 0.115, 0.045, 0.045, 0.014, 0x3a3f46);
    b(0, 1.71, 0.03, 0.05, this.h - 1.71, 0.05, 0xb4b9be);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2d3c })), [lx, lz] = w(0.15, 0.12);
    led.position.set(lx, 1.64, lz); led.userData.own = true; this.content.add(led);
    const [px, pz] = w(0, 0.6), [ax, az] = w(0, 0.1);
    this.panel = { x: ax, z: az, led };
    this.points.push({ id: 'centralina', x: px, z: pz, label: 'Disattiva' });
    this.keepClear(px - 0.7, pz - 0.7, px + 0.7, pz + 0.7);
  }
  // ---------- rapina (npc/heist.ts) ----------
  /** luci rosse a lampi con l'allarme, normali senza */
  alarmLight(on: boolean, t: number) { const red = on && t % 1 < 0.5; for (const l of this.lights) l.color.set(red ? 0xff2020 : this.baseLight); }
  /** punto davanti alla porta del caveau */
  addPoint(id: PointId, label: string) { if (this.vault) this.points.push({ id, ...this.vault.point, label }); }
  removePoint(p: object) { this.points = this.points.filter((q) => q !== p); }
  openVault() {
    const v = this.vault;
    if (!v) return;
    v.open = true;
    this.solids = this.solids.filter((s) => s !== v.solid);
  }
  animateVault(dt: number, drill: boolean, working: boolean, t: number) {
    const v = this.vault;
    if (!v) return;
    v.drill.visible = drill;
    if (drill) v.drill.rotation.z = working ? Math.sin(t * 70) * 0.02 : 0.12;
    v.door.rotation.y += ((v.open ? -1.75 : 0) - v.door.rotation.y) * Math.min(1, dt * 1.6);
  }
  takeStack(p: { i?: number }) { if (this.vault) this.vault.stacks[p.i!].visible = false; this.removePoint(p); }
  takeJewels(p: { i?: number }) { const m = this.caseMesh?.jewels; if (m) { m.setMatrixAt(p.i!, NONE); m.instanceMatrix.needsUpdate = true; } this.removePoint(p); }
  /** vetrina intera attraversata dal segmento (-1: nessuna) */
  caseOnLine(a: THREE.Vector3, b: THREE.Vector3) {
    let best = -1, bt = Infinity;
    const d = b.clone().sub(a), len = d.length() + 0.2, ray = new THREE.Ray(a, d.normalize()), hit = new THREE.Vector3();
    this.cases.forEach((c, i) => {
      if (c.hp <= 0 || !ray.intersectBox(new THREE.Box3(new THREE.Vector3(c.r[0], 0.8, c.r[1]), new THREE.Vector3(c.r[2], 1.2, c.r[3])), hit)) return;
      const t = hit.distanceTo(a);
      if (t < len && t < bt) { bt = t; best = i; }
    });
    return best;
  }
  /** vetrina intera a portata di mano davanti a chi sta in (x, z) */
  caseAhead(x: number, z: number, heading: number) {
    const ax = x + Math.sin(heading) * 0.75, az = z + Math.cos(heading) * 0.75;
    let best = -1, bd = 0.45;
    this.cases.forEach((c, i) => {
      const d = Math.hypot(Math.max(c.r[0] - ax, 0, ax - c.r[2]), Math.max(c.r[1] - az, 0, az - c.r[3]));
      if (c.hp > 0 && d < bd) { bd = d; best = i; }
    });
    return best;
  }
  damageCase(i: number, dmg: number) {
    const c = this.cases[i], m = this.caseMesh;
    if (!m || c.hp <= 0) return;
    c.hp -= dmg;
    if (c.hp > 0) return;
    m.glass.setMatrixAt(i, NONE); m.shards.setMatrixAt(i, c.m);
    m.glass.instanceMatrix.needsUpdate = m.shards.instanceMatrix.needsUpdate = true;
    this.points.push({ id: 'gioielli', x: c.px, z: c.pz, label: 'Prendi', i });
  }

  /** l'appartamento: cucina col frigo a sinistra, letto in fondo a destra, divano e TV, tavolo con le sigarette */
  private buildHome(shop: ShopDoor) {
    this.reset(8, 10, 3.2, 2.85);
    this.kind = 'home';
    this.recolor(null);
    this.shell(shop, { wall: '#e9e1d3', low: null, floor: 'parquet', tint: '#ffffff', accent: '', light: 0xffe2b8 }, false);
    const hw = this.w / 2, hd = this.d / 2;
    this.keeper = { x: 0, z: 0, heading: 0 }; this.spots = [];
    // cucina lungo la parete sinistra, il frigo nell'angolo
    const kd = this.size('kitchenCabinet').z;
    const fridge = this.f('kitchenFridge', -hw + this.size('kitchenFridge').z / 2, -hd + this.size('kitchenFridge').x / 2, Math.PI / 2);
    const k = this.run(['kitchenCabinet', 'kitchenSink', 'kitchenStove', 'kitchenCabinetDrawer'], -hw + kd / 2, fridge.max.z, Math.PI / 2);
    const top = k[0].max.y;
    this.f('kitchenMicrowave', -hw + 0.3, (k[0].min.z + k[0].max.z) / 2, Math.PI / 2, { y: top, solid: false });
    this.f('toaster', -hw + 0.25, (k[3].min.z + k[3].max.z) / 2, Math.PI / 2, { y: top, solid: false });
    this.f('kitchenCoffeeMachine', -hw + 0.25, k[3].max.z - 0.15, Math.PI / 2, { y: top, solid: false });
    for (const b of [k[0], k[1], k[3]]) this.f('kitchenCabinetUpper', -hw + this.size('kitchenCabinetUpper').z / 2, (b.min.z + b.max.z) / 2, Math.PI / 2, { y: 1.5, solid: false });
    this.points.push({ id: 'frigo', x: fridge.max.x + 0.55, z: (fridge.min.z + fridge.max.z) / 2, label: 'Frigo' });
    // tavolo con due sedie e il pacchetto di sigarette
    const tb = this.f('table', -0.9, 0.8);
    this.f('chair', -0.9, 0.8 - 0.75, 0);
    this.f('chair', -0.9, 0.8 + 0.75, Math.PI);
    this.box(-0.75, tb.max.y, 0.75, 0.09, 0.03, 0.055, 0xd23b2f, false);
    this.box(-1.1, tb.max.y, 0.9, 0.18, 0.02, 0.18, 0x9aa1a8, false); // posacenere
    this.points.push({ id: 'sigarette', x: -0.1, z: 0.8, label: 'Sigarette' });
    // letto matrimoniale in fondo a destra, comodino con la lampada
    const bs = this.size('bedDouble');
    const bed = this.f('bedDouble', hw - bs.x / 2 - 0.1, -hd + bs.z / 2, 0);
    const sts = this.size('sideTableDrawers'), stx = bed.min.x - sts.x / 2 - 0.05;
    const st = this.f('sideTableDrawers', stx, -hd + sts.z / 2 + 0.02, 0);
    this.f('lampRoundTable', stx - 0.25, -hd + 0.25, 0, { y: st.max.y, solid: false });
    this.points.push({ id: 'letto', x: bed.min.x - 0.45, z: (bed.min.z + bed.max.z) / 2 + 0.4, label: 'Letto' });
    // armadio sulla parete destra
    const ws = this.size('bookcaseClosedWide');
    this.f('bookcaseClosedWide', hw - ws.z / 2, 1.0, -Math.PI / 2);
    this.points.push({ id: 'armadio', x: hw - ws.z - 0.55, z: 1.0, label: 'Armadio' });
    // divano davanti alla TV, tappeto, tavolino
    this.f('rugRectangle', 1.2, 2.3, 0, { solid: false });
    const tv = this.f('cabinetTelevision', 1.2, 1.2 + 0.0, 0);
    this.f('televisionModern', 1.2, 1.2, 0, { y: tv.max.y, solid: false });
    this.f('tableCoffee', 1.2, 2.4);
    this.f('loungeSofa', 1.2, 3.4, Math.PI);
    // ingresso
    this.f('coatRackStanding', -hw + 0.4, hd - 0.5);
    this.f('bookcaseOpen', -hw + 0.25, 2.8, Math.PI / 2);
    this.f('pottedPlant', hw - 0.45, hd - 0.5);
    this.f('plantSmall2', hw - 0.3, -0.4, 0);
    for (const x of [-2, 2]) for (const z of [-2.5, 2]) this.f('lampSquareCeiling', x, z, 0, { y: this.h - this.size('lampSquareCeiling').y });
    this.bake();
  }
  /** la cosa più vicina con cui interagire (entro 1,2 m) */
  nearPoint(x: number, z: number, y = 0) {
    let best: (typeof this.points)[number] | null = null, bd = 1.2;
    for (const p of this.points) { const d = Math.hypot(x - p.x, z - p.z); if (d < bd && Math.abs((p.y ?? 0) - y) < 1.5) { bd = d; best = p; } }
    return best;
  }

  add(geo: THREE.BufferGeometry | null, mat: THREE.Material) {
    if (geo) this.content.add(new THREE.Mesh(geo, mat));
  }
  /** parallelepipedo colorato (tutti uniti in bake); ritorna l'altezza della faccia di sopra */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, solid = true) {
    const g = new THREE.BoxGeometry(w, h, d), c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv');
    const [wx, wz] = this.P(x, z);
    g.rotateY(this.at.r).translate(wx, y + this.level + h / 2, wz);
    this.boxes.push(g);
    const [a, b, e, f] = this.area(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
    this.taken.push(new THREE.Box3(new THREE.Vector3(a, y, b), new THREE.Vector3(e, y + h, f)));
    if (solid) this.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + h);
    return y + h;
  }

  // ---------- pezzi delle stanze grandi (rooms.ts) ----------
  /** muro interno intonacato lungo x o lungo z, con le aperture: [centro, larghezza, altezza] */
  wall(x0: number, z0: number, x1: number, z1: number, o: { y?: number; h?: number; th?: number; color?: string; low?: string | null; doors?: [number, number, number?][]; solid?: boolean; /** colore della cornice delle porte (null: senza) */ frame?: number | null } = {}) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), y0 = o.y ?? 0, y1 = y0 + (o.h ?? this.h - y0), t = (o.th ?? 0.16) / 2, up = hex(o.color ?? '#e9e4d8'), low = o.low ? hex(o.low) : up, G = this.plaster;
    const a = alongX ? Math.min(x0, x1) : Math.min(z0, z1), b = alongX ? Math.max(x0, x1) : Math.max(z0, z1), c = alongX ? z0 : x0;
    const at = (s: number, y: number, q: number): V3 => (alongX ? [s, y, c + q] : [c + q, y, s]);
    const face = (s0: number, s1: number, q: number, ya: number, yb: number) => {
      const n: V3 = alongX ? [0, 0, Math.sign(q)] : [Math.sign(q), 0, 0];
      const strip = (p: number, r: number, col: [number, number, number]) => { if (r - p < 0.01) return; G.color = col; G.quadUV(at(s0, p, q), at(s1, p, q), at(s1, r, q), at(s0, r, q), n, [s0 / 3, p / 3, s1 / 3, r / 3]); };
      strip(ya, Math.min(yb, y0 + 1.1), low); strip(Math.max(ya, y0 + 1.1), yb, up);
    };
    const piece = (s0: number, s1: number, ya: number, yb: number, ends: boolean) => {
      for (const q of [-t, t]) face(s0, s1, q, ya, yb);
      G.color = up;
      const cap = (y: number, n: number) => G.quadUV(at(s0, y, -t), at(s1, y, -t), at(s1, y, t), at(s0, y, t), [0, n, 0], [0, 0, (s1 - s0) / 3, 0.05]);
      cap(yb, 1); if (ya > y0) cap(ya, -1);
      if (ends) for (const [s, n] of [[s0, -1], [s1, 1]] as const) G.quadUV(at(s, ya, -t), at(s, ya, t), at(s, yb, t), at(s, yb, -t), alongX ? [n, 0, 0] : [0, 0, n], [0, 0, 0.05, (yb - ya) / 3]);
    };
    const block = (s0: number, s1: number) => { if (o.solid === false) return; const r = alongX ? rect(s0, c - t, s1, c + t) : rect(c - t, s0, c + t, s1); this.solids.push(r); if (y0) this.levels.set(r, y0); if (y1 < this.h - 0.1) this.tops.set(r, y1 - y0); };
    let s = a;
    for (const [m, w, h = 2.2] of [...(o.doors ?? [])].sort((p, q) => p[0] - q[0])) {
      const d0 = m - w / 2, d1 = m + w / 2;
      if (d0 > s) { piece(s, d0, y0, y1, true); block(s, d0); }
      if (y0 + h < y1) { piece(d0, d1, y0 + h, y1, false); this.lintels.push([alongX ? rect(d0, c - t, d1, c + t) : rect(c - t, d0, c + t, d1), y0 + h]); }
      // cornice della porta
      if (o.frame === null) { s = d1; continue; }
      const q = t * 2 + 0.06, fc = o.frame ?? 0x6b5a48, jamb = (u: number, yy: number, w2: number, hh: number) => (alongX ? this.box(u, yy, c, w2, hh, q, fc, false) : this.box(c, yy, u, q, hh, w2, fc, false));
      jamb(d0 + 0.03, y0, 0.06, h); jamb(d1 - 0.03, y0, 0.06, h); jamb(m, y0 + h - 0.06, w, 0.06);
      s = d1;
    }
    if (b > s) { piece(s, b, y0, y1, true); block(s, b); }
  }
  /** ostacolo a una certa quota; see: ci si vede e ci si spara attraverso */
  block(x0: number, z0: number, x1: number, z1: number, top: number, o: { y?: number; see?: boolean } = {}) {
    const r = rect(...this.area(x0, z0, x1, z1)), y = (o.y ?? 0) + this.level;
    this.solids.push(r); this.tops.set(r, top);
    if (y) this.levels.set(r, y);
    if (o.see) this.see.add(r);
    return r;
  }
  /** porta scorrevole della cella */
  setCell(open: boolean) {
    const c = this.cell;
    if (!c || c.open === open) return;
    c.open = open;
    if (open) this.unblock(c.solid); else this.reblock(c.solid);
  }
  unblock(r: number[]) { this.solids = this.solids.filter((s) => s !== r); this.nav?.refresh(r); }
  reblock(r: number[]) { if (!this.solids.includes(r)) this.solids.push(r); this.nav?.refresh(r); }
  /** pavimento rialzato (ballatoio, piano di sopra) con la soletta */
  deck(x0: number, z0: number, x1: number, z1: number, y: number, under = 0xe9e4d8, tiled: boolean | 'parquet' = true) {
    this.decks.push({ x0, z0, x1, z1, y0: y, y1: y, ax: 0 });
    this.box((x0 + x1) / 2, y - 0.26, (z0 + z1) / 2, x1 - x0, 0.25, z1 - z0, under, false);
    if (!tiled) return;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / this.w + 0.5, 0.5 - p.getZ(i) / this.d);
    (tiled === 'parquet' ? this.boards : this.tiling).push(g);
  }
  /** scala: sale da y0 a y1 lungo z (ax 2) o lungo x (ax 1), verso dir; ai lati non si passa */
  stairs(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, ax: 1 | 2, dir: 1 | -1, o: { step?: number; side?: number; rail?: number; steps?: boolean } = {}) {
    const len = ax === 1 ? x1 - x0 : z1 - z0, n = Math.round((y1 - y0) / 0.175), run = len / n;
    this.decks.push({ x0, z0, x1, z1, y0: dir > 0 ? y0 : y1, y1: dir > 0 ? y1 : y0, ax });
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, step = o.step ?? 0xd9d2c4, side = o.side ?? 0xe9e4d8;
    if (o.steps !== false) for (let i = 0; i < n; i++) {
      const s = (dir > 0 ? i + 0.5 : n - i - 0.5) * run, y = y0 + ((i + 1) / n) * (y1 - y0);
      if (ax === 2) { this.box(cx, Math.max(y0, y - 0.5), z0 + s, x1 - x0, y - Math.max(y0, y - 0.5) - 0.04, run, side, false); this.box(cx, y - 0.04, z0 + s - dir * 0.015, x1 - x0, 0.04, run + 0.03, step, false); }
      else { this.box(x0 + s, Math.max(y0, y - 0.5), cz, run, y - Math.max(y0, y - 0.5) - 0.04, z1 - z0, side, false); this.box(x0 + s - dir * 0.015, y - 0.04, cz, run + 0.03, 0.04, z1 - z0, step, false); }
    }
    const top = y1 - y0 + 1;
    for (const q of [0, 1]) {
      if (ax === 2) this.block(q ? x1 : x0 - 0.06, z0, q ? x1 + 0.06 : x0, z1, top, { y: y0, see: true });
      else this.block(x0, q ? z1 : z0 - 0.06, x1, q ? z1 + 0.06 : z0, top, { y: y0, see: true });
      // corrimano inclinato e colonnine
      const m = 8, rail = o.rail ?? 0x6b4a30, yy = (t: number) => y0 + (dir > 0 ? t : 1 - t) * (y1 - y0);
      for (let i = 0; i <= m; i++) { const t = i / m, px = ax === 2 ? (q ? x1 : x0) : x0 + t * len, pz = ax === 2 ? z0 + t * len : q ? z1 : z0; this.box(px, yy(t), pz, 0.04, 0.95, 0.04, rail, false); }
      const g = new THREE.BoxGeometry(ax === 1 ? Math.hypot(len, y1 - y0) : 0.07, 0.06, ax === 2 ? Math.hypot(len, y1 - y0) : 0.07), a = Math.atan2(y1 - y0, len) * dir;
      if (ax === 1) g.rotateZ(a); else g.rotateX(-a);
      this.tint(g.translate(ax === 1 ? cx : q ? x1 : x0, (y0 + y1) / 2 + 0.95, ax === 2 ? cz : q ? z1 : z0), rail);
    }
    // in cima, da sotto: chiuso
    const e = dir > 0 ? 1 : 0;
    if (ax === 2) this.block(x0, e ? z1 - 0.06 : z0, x1, e ? z1 : z0 + 0.06, y1 - y0 - 0.45, { y: y0 });
    else this.block(e ? x1 - 0.06 : x0, z0, e ? x1 : x0 + 0.06, z1, y1 - y0 - 0.45, { y: y0 });
  }
  /** ringhiera a quota y fra due punti (lungo x o z) */
  rail(x0: number, z0: number, x1: number, z1: number, y: number, o: { color?: number; glass?: boolean; gap?: number } = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / (o.glass ? 2 : o.gap ?? 0.28))), c = o.color ?? 0x3a2a20, ax = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    for (let i = 0; i <= n; i++) this.box(x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n, o.glass ? 0.05 : 0.035, 1, o.glass ? 0.05 : 0.035, c, false);
    this.box((x0 + x1) / 2, y + 1, (z0 + z1) / 2, ax ? L + 0.06 : 0.09, 0.06, ax ? 0.09 : L + 0.06, c, false);
    if (o.glass) this.glass((x0 + x1) / 2, y + 0.06, (z0 + z1) / 2, ax ? L : 0.02, 0.9, ax ? 0.02 : L);
    this.block(Math.min(x0, x1) - 0.05, Math.min(z0, z1) - 0.05, Math.max(x0, x1) + 0.05, Math.max(z0, z1) + 0.05, 1.06, { y, see: true });
  }
  /** lastra di vetro */
  glass(x: number, y: number, z: number, w: number, h: number, d: number) { const [a, b] = this.P(x, z); this.panes.push(new THREE.BoxGeometry(w, h, d).rotateY(this.at.r).translate(a, y + h / 2, b)); }
  /** rettangolo acceso (neon, finestra, schermo) che guarda verso r; up: -1 verso il basso (soffitto) */
  glow(x: number, y: number, z: number, w: number, h: number, r: number, color: number, down = false) {
    const g = new THREE.PlaneGeometry(w, h);
    if (down) g.rotateX(Math.PI / 2); else g.rotateY(r + this.at.r);
    const [a, b] = this.P(x, z), c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv');
    this.glows.push(g.translate(a, down ? y : y + h / 2, b));
  }
  /** colore della luce che entra dalle finestre a quest'ora */
  get daylight() { return new THREE.Color(0xdcecf8).lerp(new THREE.Color(0x141d33), skyData[3]).getHex(); }
  /** geometria qualunque di un colore solo, unita alle scatole */
  tint(g: THREE.BufferGeometry, color: number) {
    const q = g.index ? g : g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)), c = new THREE.Color(color), n = q.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.deleteAttribute('uv');
    this.boxes.push(q);
  }
  /** cilindro in piedi */
  post(x: number, y: number, z: number, r: number, h: number, color: number, solid = true, top = r, seg = 12) {
    const [a, b] = this.P(x, z), q = y + this.level;
    this.tint(new THREE.CylinderGeometry(top, r, h, seg).translate(a, q + h / 2, b), color);
    this.taken.push(new THREE.Box3(new THREE.Vector3(a - r, q, b - r), new THREE.Vector3(a + r, q + h, b + r)));
    if (solid) this.block(x - r * 0.9, z - r * 0.9, x + r * 0.9, z + r * 0.9, h, { y });
  }
  /** quadri, cartelli, affreschi: rettangoli di un foglio disegnato dal codice [x, y, larghezza, altezza in pixel] */
  prints(c: HTMLCanvasElement, list: { px: [number, number, number, number]; x: number; y: number; z: number; w: number; h: number; r?: number; down?: boolean }[], lit = false) {
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const geo = list.map(({ px: [u, v, pw, ph], x, y, z, w, h, r = 0, down }) => {
      const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i) * pw) / c.width, 1 - (v + (1 - uv.getY(i)) * ph) / c.height);
      if (down) g.rotateX(Math.PI / 2); else g.rotateY(r);
      return g.translate(x, down ? y : y + h / 2, z);
    });
    const m = new THREE.Mesh(mergeGeometries(geo)!, lit ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
    geo.forEach((g) => g.dispose()); m.userData.own = m.userData.tex = true;
    this.content.add(m);
  }
  /** pezzo a parte, che si muove o ha un materiale suo */
  own<T extends THREE.Object3D>(m: T) { m.traverse((o) => { o.userData.own = true; }); this.content.add(m); return m; }

  // ---------- Collider ----------
  buildingsNear(x: number, z: number, r: number, out: number[][] = [], y?: number) {
    out.length = 0;
    for (const p of this.solids) {
      // tutti rettangoli: basta il riquadro
      if (Math.min(p[0], p[4]) > x + r || Math.max(p[0], p[4]) < x - r || Math.min(p[1], p[5]) > z + r || Math.max(p[1], p[5]) < z - r) continue;
      if (y !== undefined && this.levels.size) { const l = this.levels.get(p) ?? 0; if (l > y + 1.5 || l + (this.tops.get(p) ?? Infinity) < y + 0.35) continue; }
      out.push(p);
    }
    return out;
  }
  obstaclesNear(x: number, z: number, r: number, out: number[][] = [], y?: number) { return this.buildingsNear(x, z, r, out, y); }
  topOf(p: number[]) { return this.see.has(p) ? -1 : this.tops.get(p) ?? Infinity; }
  levelOf(p: number[]) { return this.levels.get(p) ?? 0; }
  groundAt(x: number, z: number, y: number) {
    let best = 0;
    for (const d of this.decks) {
      if (x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue;
      const h = d.ax === 0 ? d.y0 : d.y0 + (d.y1 - d.y0) * (d.ax === 1 ? (x - d.x0) / (d.x1 - d.x0) : (z - d.z0) / (d.z1 - d.z0));
      if (h <= y + 0.5 && h > best) best = h;
    }
    return best;
  }
  ceilingAt(x: number, z: number, y: number) {
    let c = this.ceiling;
    for (const d of this.decks) if (d.ax === 0 && d.y0 > y + 1.5 && x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1) c = Math.min(c, d.y0 - 0.4);
    return c;
  }
  /** dove cercare chi si nasconde in una stanza grande (null: stanza piccola) */
  somewhere(y: number) { return this.nav?.somewhere(y) ?? null; }
  toward(from: { x: number; y: number; z: number }, x: number, z: number, y: number) { return this.nav?.next(from, x, z, y) ?? null; }
  isWater() { return false; }
  nearDoor(x: number, z: number) { return [this.door, this.door2].some((d) => !!d && Math.hypot(x - d.x, z - d.z) < 1.3); }
}

const UP = new THREE.Vector3(0, 1, 0);
const isRich = (t: string) => t === 'banca' || t === 'gioielleria';
/** matrice che fa sparire un'istanza */
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
// ---------- pezzi della rapina (colori nei vertici, una geometria sola) ----------
function tinted(list: [THREE.BufferGeometry, number][]) {
  return mergeGeometries(list.map(([q, h]) => {
    const o = q.index ? q.toNonIndexed() : q, c = new THREE.Color(h), n = o.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    o.setAttribute('color', new THREE.BufferAttribute(a, 3)); o.deleteAttribute('uv');
    return o;
  }))!;
}
function moneyStack() {
  const L: [THREE.BufferGeometry, number][] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < 3 - (j % 2); k++) {
    const x = -0.19 + i * 0.19, z = -0.36 + j * 0.18, y = 0.035 + k * 0.07;
    L.push([new THREE.BoxGeometry(0.17, 0.065, 0.15).translate(x, y, z), (i + j + k) % 3 ? 0x6aa06a : 0xc9a25a], [new THREE.BoxGeometry(0.175, 0.068, 0.03).translate(x, y, z), 0xf2efe4]);
  }
  return tinted(L);
}
function vaultDoor(w: number, h: number) {
  const L: [THREE.BufferGeometry, number][] = [
    [new THREE.BoxGeometry(w - 0.02, h - 0.02, 0.28).translate(0, h / 2, -0.06), 0x7d858e], [new THREE.CylinderGeometry(0.62, 0.62, 0.06, 28).rotateX(Math.PI / 2).translate(0, h / 2, 0.1), 0x9aa2ab],
    [new THREE.TorusGeometry(0.27, 0.03, 8, 24).translate(0, h / 2, 0.24), 0xd9b23a], [new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12).rotateX(Math.PI / 2).translate(0, h / 2, 0.18), 0xd9b23a]];
  for (let i = 0; i < 3; i++) L.push([new THREE.BoxGeometry(0.54, 0.035, 0.035).rotateZ((i * Math.PI) / 3).translate(0, h / 2, 0.24), 0xd9b23a]);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; L.push([new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8).rotateX(Math.PI / 2).translate(Math.cos(a) * 0.53, h / 2 + Math.sin(a) * 0.53, 0.14), 0x4c5258]); }
  return tinted(L);
}
/** trapano su cavalletto, punta verso la porta (-z) */
function drillGeo() {
  return tinted([
    [new THREE.BoxGeometry(0.2, 0.24, 0.34), 0xe07b1f], [new THREE.CylinderGeometry(0.05, 0.07, 0.14, 12).rotateX(Math.PI / 2).translate(0, 0, -0.22), 0x2a2d31],
    [new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8).rotateX(Math.PI / 2).translate(0, 0, -0.34), 0xb8bec4], [new THREE.BoxGeometry(0.06, 0.22, 0.08).translate(0, -0.2, 0.08), 0x2a2d31],
    [new THREE.CylinderGeometry(0.02, 0.02, 1.15, 8).rotateZ(-0.3).translate(-0.2, -0.58, 0), 0x3a3d42], [new THREE.CylinderGeometry(0.02, 0.02, 1.15, 8).rotateZ(0.3).translate(0.2, -0.58, 0), 0x3a3d42]]);
}
/** collane e anelli sul velluto di una vetrina */
function jewelGeo() {
  const L: [THREE.BufferGeometry, number][] = [], gold = 0xe8b838, silver = 0xdde3ea, gems = [0x2fd0ff, 0xff3355, 0x3ddc77, 0xffffff];
  for (let i = 0; i < 3; i++) L.push([new THREE.TorusGeometry(0.07, 0.009, 6, 20).rotateX(-1.15).translate(-0.32 + i * 0.32, 0.045, -0.1), i % 2 ? silver : gold], [new THREE.OctahedronGeometry(0.024).translate(-0.32 + i * 0.32, 0.03, -0.03), gems[i]]);
  for (let i = 0; i < 7; i++) L.push([new THREE.TorusGeometry(0.018, 0.005, 5, 12).translate(-0.39 + i * 0.13, 0.02, 0.13), i % 3 ? gold : silver], [new THREE.OctahedronGeometry(0.011).translate(-0.39 + i * 0.13, 0.046, 0.13), gems[i % 4]]);
  return tinted(L);
}
/** cocci di vetro sul ripiano */
function shardGeo() {
  const L: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) { const a = i * 2.4; L.push(new THREE.CircleGeometry(0.03 + (i % 4) * 0.012, 3).rotateX(-Math.PI / 2 + (i % 3) * 0.12).rotateY(a).translate(Math.cos(a) * 0.028 * i, 0.012 + (i % 3) * 0.006, Math.sin(a) * 0.014 * i)); }
  return mergeGeometries(L)!;
}
const STOCK_GEO: Record<ItemKind, () => THREE.BufferGeometry> = {
  bottle: () => new THREE.LatheGeometry([[0, 0], [0.042, 0], [0.042, 0.18], [0.016, 0.24], [0.016, 0.31], [0, 0.31]].map(([x, y]) => new THREE.Vector2(x, y)), 6),
  box: () => new THREE.BoxGeometry(0.22, 0.3, 0.16).translate(0, 0.15, 0),
  can: () => new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10).translate(0, 0.08, 0),
  book: () => new THREE.BoxGeometry(0.045, 0.27, 0.2).translate(0, 0.135, 0),
  shirt: () => new THREE.BoxGeometry(0.035, 0.68, 0.5).translate(0, -0.36, 0),
  fruit: () => new THREE.SphereGeometry(0.06, 5, 4),
};
const STOCK_COLORS: Record<ItemKind, number[]> = {
  bottle: [0x3f6b3a, 0x7a2a1d, 0xc9b27a, 0x2a3d6b, 0xd8d0c0, 0x234a2a], box: [0xd94b3a, 0x3a7ad9, 0xf2c14e, 0x4caf6a, 0xffffff, 0x8e44ad, 0xe67e22],
  can: [0xc0392b, 0xd9d4c8, 0x2f7d4f, 0xe0a030, 0x2c5aa0, 0xb0b4b8], book: [0x7a1f2b, 0x1f3a5f, 0x2f4b2f, 0xc8b28a, 0x3a2a24, 0xe6dcc6, 0xa65a2a],
  shirt: [0x1e1f23, 0xf2f2f2, 0x1f3a5f, 0x7a1f2b, 0x2f4b2f, 0xd9a441, 0xc8b28a, 0x7d8794, 0xff3d81, 0x5a3a2a], fruit: [0xc9302c],
};
export const pickOf = <T,>(a: readonly T[], rnd: Rnd) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
const rect = (x0: number, z0: number, x1: number, z1: number) => [x0, z0, x1, z0, x1, z1, x0, z1];
function hex(s: string): [number, number, number] { const c = new THREE.Color(s); return [c.r, c.g, c.b]; }
function seeded(seed: number): Rnd {
  let s = Math.abs(Math.floor(seed)) % 2147483646 + 1;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 4; i++) r(); // i primi numeri di semi vicini si somigliano
  return r;
}

/** pavimento alla veneziana (terrazzo) procedurale */
function terrazzo() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c9b8a0'; g.fillRect(0, 0, 512, 512);
  const cols = ['#8c6f58', '#e8dccb', '#a5523f', '#5d5048', '#f3eee4', '#b9946b'];
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = cols[i % cols.length];
    const r = 1 + Math.random() * 5;
    g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, r, r * (0.5 + Math.random() * 0.5), Math.random() * 3, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** parquet a listoni procedurale */
function parquet() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const cols = ['#9a6b43', '#a77548', '#8d6039', '#b07d50', '#956642'];
  for (let row = 0; row < 8; row++) {
    let x = -(row % 2) * 96;
    while (x < 512) {
      const w = 160 + Math.random() * 120;
      g.fillStyle = cols[Math.floor(Math.random() * cols.length)];
      g.fillRect(x, row * 64, w, 64);
      g.strokeStyle = 'rgba(40,25,10,.5)'; g.lineWidth = 2; g.strokeRect(x, row * 64, w, 64);
      for (let k = 0; k < 6; k++) { g.strokeStyle = 'rgba(60,35,15,.15)'; g.beginPath(); const y = row * 64 + 8 + Math.random() * 48; g.moveTo(x, y); g.bezierCurveTo(x + w / 3, y + 4, x + w * 0.6, y - 4, x + w, y); g.stroke(); }
      x += w;
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** cemento lisciato dei capannoni, con le macchie e i giunti */
function concrete() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#a9a79f'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = 20 + Math.random() * 90, q = g.createRadialGradient(x, y, 0, x, y, r), v = Math.random() < 0.5 ? '70,68,62' : '215,212,202';
    q.addColorStop(0, `rgba(${v},.1)`); q.addColorStop(1, `rgba(${v},0)`); g.fillStyle = q; g.fillRect(0, 0, 512, 512);
  }
  g.strokeStyle = 'rgba(50,48,44,.55)'; g.lineWidth = 3; g.strokeRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** piastrelle quadrate (n per lato): a scacchi bianco e nero, o tutte chiare con le fughe */
function tiles(check: boolean, n = 6) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!, s = 512 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = check && (i + j) % 2 ? 46 + Math.random() * 12 : 222 + Math.random() * 18;
    g.fillStyle = `rgb(${v},${v * 0.985},${v * 0.96})`; g.fillRect(i * s, j * s, s, s);
    g.strokeStyle = 'rgba(90,80,70,.55)'; g.lineWidth = 3; g.strokeRect(i * s, j * s, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** otto manifesti astratti in un foglio solo (4 × 2) */
function posterSheet(accent: string, rnd: Rnd) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 704;
  const g = c.getContext('2d')!, W = 256, H = 352, words = ['BRENTA', 'MIRA', 'ORIAGO', 'CIAO', 'DOLO', 'RIVIERA', 'OGGI', 'VILLA'];
  const pal = [accent, '#f3ead8', '#1f2a36', '#c8553d', '#2a6f6b', '#e3a93b', '#7c4d79'];
  for (let i = 0; i < 8; i++) {
    const bg = pickOf(pal, rnd), ink = pal.filter((x) => x !== bg), kind = i % 4;
    g.save(); g.translate((i % 4) * W, Math.floor(i / 4) * H); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 5; k++) {
      g.fillStyle = ink[k % ink.length]; g.beginPath();
      if (kind === 0) g.arc(W / 2, H * 0.42, 110 - k * 22, 0, 7);
      else if (kind === 1) g.rect(20 + k * 44, 60 + rnd() * 120, 32, 200);
      else if (kind === 2) { g.moveTo(0, 250 - k * 45); g.bezierCurveTo(80, 200 - k * 50, 170, 300 - k * 50, W, 230 - k * 40); g.lineTo(W, H); g.lineTo(0, H); }
      else { g.moveTo(rnd() * W, rnd() * 230); g.lineTo(rnd() * W, rnd() * 260); g.lineTo(rnd() * W, rnd() * 260); }
      g.fill();
    }
    g.fillStyle = 'rgba(16,15,18,.8)'; g.fillRect(0, H - 72, W, 72);
    g.fillStyle = '#f3ead8'; g.font = '800 44px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText(words[(i + Math.floor(rnd() * 8)) % 8], W / 2, H - 22, W - 30);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
