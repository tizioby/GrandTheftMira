// Interni in una scena separata: negozi (bar, ristorante, alimentari, farmacia, tabacchi, negozio, abbigliamento,
// parrucchiere, armeria) e l'appartamento di Nicolò dove vive Santiago. Mobili dal Furniture Kit di Kenney
// (furniture.glb, tools/build-furniture.ts) piazzati e poi uniti per materiale: poche draw call per stanza.
// Ogni negozio ha una cassa col cassetto che si apre quando lo rapini.
// Coordinate locali: porta a sud (z = +D/2), si entra guardando a nord.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeoBuilder, type V3 } from './geo';
import { resolveCircle, type Collider } from './collide';
import type { Materials } from './materials';
import type { ShopDoor } from './chunks';
import { WEAPONS, gunGeometry } from '../player/weapons';

const W = 8, D = 10, H = 3.2, WALL = 0.3;
export type PointId = 'frigo' | 'armadio' | 'letto' | 'sigarette' | 'armi' | 'vestiti' | 'capelli';

export class Interior implements Collider {
  readonly scene = new THREE.Scene();
  readonly bounds = [-Infinity, -Infinity, Infinity, Infinity] as const;
  readonly waterLevel = -10;
  readonly ceiling = H - 0.35;
  readonly door = new THREE.Vector3(0, 0, D / 2 - 0.6);
  shop: ShopDoor | null = null;
  /** dove sta il negoziante (dietro il bancone) e punti liberi per i clienti */
  keeper = { x: 0, z: 0, heading: 0 };
  spots: [number, number][] = [];
  /** cose con cui si interagisce (frigo, letto, banco dell'armeria, specchio...) */
  points: { id: PointId; x: number; z: number; label: string }[] = [];
  /** appartamento: dove ci si sveglia (accanto al letto) */
  bedSpot = { x: 0, z: 0, heading: 0 };
  kind: 'shop' | 'home' = 'shop';
  /** cassa: posizione (sul bancone) e cassetto che si apre */
  register: { x: number; z: number; drawer: THREE.Mesh; out: THREE.Vector3; open: number } | null = null;
  private parquet: THREE.CanvasTexture | null = null;
  private solids: number[][] = [];
  private content = new THREE.Group();
  private floorTex: THREE.CanvasTexture;
  private furn = new Map<string, THREE.Object3D>();
  private placed: THREE.Object3D[] = [];

  constructor(private mats: Materials, env: THREE.Texture | null) {
    this.scene.background = new THREE.Color(0x1a1a1a);
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.45;
    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x4a4036, 1.0));
    for (const z of [-2.5, 2]) {
      const l = new THREE.PointLight(0xffe2b8, 10, 12, 1.6);
      l.position.set(0, H - 0.3, z);
      this.scene.add(l);
    }
    this.floorTex = terrazzo();
    this.scene.add(this.content);
  }

  /** carica i mobili (una volta) */
  async load() {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}assets/models/furniture.glb`);
    for (const o of gltf.scene.children) this.furn.set(o.name, o);
  }

  /** prepara la stanza per il negozio indicato */
  build(shop: ShopDoor) {
    if (shop.shop.t === 'casa') return this.buildHome(shop);
    this.kind = 'shop'; this.points = []; this.register = null;
    const rnd = seeded(Math.floor(shop.x * 13 + shop.z * 7));
    const t = shop.shop.t;
    const wall = t === 'armeria' ? '#cdbf9f' : t === 'vestiti' ? '#f1ece6' : t === 'parrucchiere' ? '#e4eef0' : ['#efe2c8', '#e8d6bd', '#dfe5dc', '#f1e8da'][Math.floor(rnd() * 4)];
    this.shell(shop, t === 'armeria' ? (this.parquet ??= parquet()) : this.floorTex, wall, true);
    const hd = D / 2;
    if (t === 'bar') this.bar(rnd);
    else if (t === 'ristorante') this.restaurant();
    else if (t === 'vestiti') this.clothes(rnd);
    else if (t === 'parrucchiere') this.salon();
    else if (t === 'armeria') this.gunShop();
    else {
      // negozi: scaffali a file e cassa vicino all'ingresso
      this.keeper = { x: 2.6, z: hd - 1.45, heading: Math.PI };
      const rows = t === 'farmacia' || t === 'tabacchi' ? 1 : 2;
      this.backShelf(-hd + 0.25, 7, 'box');
      for (let r = 0; r < rows; r++) this.shelfRow(-hd + 3 + r * 2.4, 5, rnd);
      this.checkout(2.6, hd - 2.2, Math.PI);
      this.f('cardboardBoxClosed', -3.4, -hd + 0.9 + rows * 2.4, rnd() * 3);
      this.f('cardboardBoxOpen', -3.3, -hd + 1.6 + rows * 2.4, rnd() * 3);
      if (t === 'farmacia') this.f('pottedPlant', -3.3, hd - 0.6);
    }
    this.common();
    this.bake();
    this.spots = [];
    for (let k = 0; k < 80 && this.spots.length < 8; k++) {
      const x = (rnd() - 0.5) * (W - 1.2), z = (rnd() - 0.5) * (D - 1.2);
      if (z > hd - 1.8 && Math.abs(x) < 1.5) continue; // non davanti alla porta
      if (!resolveCircle(x, z, 0.45, this.solids).hit) this.spots.push([x, z]);
    }
  }

  /** stanza vuota: pavimento, pareti, soffitto, porta (a vetri nei negozi, in legno a casa) */
  private shell(shop: ShopDoor, floorTex: THREE.Texture, wallColor: string, glassDoor: boolean) {
    this.shop = shop;
    this.content.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o.userData.own) (o.material as THREE.Material).dispose(); } });
    this.content.clear();
    this.solids = []; this.placed = [];
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: glassDoor ? 0.35 : 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.userData.own = true; floor.receiveShadow = true;
    this.content.add(floor);
    const walls = new GeoBuilder();
    walls.color = hex(wallColor);
    const hw = W / 2, hd = D / 2;
    const quad = (a: V3, b: V3, n: V3, len: number) => walls.quadUV(a, b, [b[0], H, b[2]], [a[0], H, a[2]], n, [0, 0, len / 3, H / 3]);
    quad([-hw, 0, -hd], [hw, 0, -hd], [0, 0, 1], W);
    quad([-hw, 0, hd], [-hw, 0, -hd], [1, 0, 0], D);
    quad([hw, 0, -hd], [hw, 0, hd], [-1, 0, 0], D);
    // parete d'ingresso con la porta al centro
    quad([hw, 0, hd], [0.9, 0, hd], [0, 0, -1], hw - 0.9);
    quad([-0.9, 0, hd], [-hw, 0, hd], [0, 0, -1], hw - 0.9);
    walls.quadUV([0.9, 2.4, hd], [-0.9, 2.4, hd], [-0.9, H, hd], [0.9, H, hd], [0, 0, -1], [0, 0, 0.6, 0.27]);
    walls.quadUV([-hw, H, -hd], [hw, H, -hd], [hw, H, hd], [-hw, H, hd], [0, -1, 0], [0, 0, W / 3, D / 3]);
    this.add(walls.build(true), this.mats.wall);
    // battiscopa
    for (const [x, z, w, d] of [[0, -hd + 0.01, W, 0.02], [-hw + 0.01, 0, 0.02, D], [hw - 0.01, 0, 0.02, D]] as const) this.box(x, 0, z, w, 0.1, d, 0x6b5a48, false);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.4), glassDoor
      ? new THREE.MeshStandardMaterial({ color: 0xcfe4f0, emissive: 0xbfd8ea, emissiveIntensity: 0.9, roughness: 0.1 })
      : new THREE.MeshStandardMaterial({ color: 0x6a4630, roughness: 0.55 }));
    glass.position.set(0, 1.2, hd - 0.01); glass.rotation.y = Math.PI; glass.userData.own = true;
    this.content.add(glass);
    // muri come solidi per collisioni e telecamera
    this.solids.push(rect(-hw - WALL, -hd - WALL, hw + WALL, -hd), rect(-hw - WALL, -hd, -hw, hd), rect(hw, -hd, hw + WALL, hd), rect(-hw - WALL, hd, hw + WALL, hd + WALL));
  }

  // ---------- mobili ----------
  /** misura di un mobile (m) */
  private size(name: string) {
    const t = this.furn.get(name);
    return t ? new THREE.Box3().setFromObject(t).getSize(new THREE.Vector3()) : new THREE.Vector3(0.5, 0.5, 0.5);
  }
  /**
   * Mette un mobile: centro in (x, z), rot = verso dove guarda il davanti (0 = +z, π/2 = +x, π = -z, -π/2 = -x).
   * Di solito è un ostacolo; ritorna la sua scatola (per appoggiarci sopra le cose).
   */
  private f(name: string, x: number, z: number, rot = 0, o: { y?: number; solid?: boolean } = {}) {
    const t = this.furn.get(name);
    if (!t) return new THREE.Box3(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 0.9, z));
    const c = t.clone(true);
    c.position.set(x, o.y ?? 0, z); c.rotation.y = rot;
    c.updateMatrixWorld(true);
    this.placed.push(c);
    const b = new THREE.Box3().setFromObject(c);
    if (o.solid ?? true) this.solids.push(rect(b.min.x, b.min.z, b.max.x, b.max.z));
    return b;
  }
  /** fila di mobili uno accanto all'altro lungo x (rot 0 o π) o lungo z (rot ±π/2), dal punto (x, z) */
  private run(names: string[], x: number, z: number, rot: number, step = 1) {
    const alongX = Math.abs(Math.sin(rot)) < 0.5;
    const out: THREE.Box3[] = [];
    for (const n of names) {
      const w = this.size(n).x;
      const cx = alongX ? x + (step * w) / 2 : x, cz = alongX ? z : z + (step * w) / 2;
      out.push(this.f(n, cx, cz, rot));
      if (alongX) x += step * w; else z += step * w;
    }
    return out;
  }
  /** unisce i mobili piazzati per materiale (poche draw call) */
  private bake() {
    const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const o of this.placed) o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      // le geometrie compresse (Meshopt) hanno interi normalizzati: si passa a float prima di spostarle
      const src = mesh.geometry, g = new THREE.BufferGeometry();
      const idx = src.index;
      const n = idx ? idx.count : src.attributes.position.count;
      for (const k of ['position', 'normal'] as const) {
        const a = src.getAttribute(k);
        if (!a) continue;
        const arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const j = idx ? idx.getX(i) : i; arr[i * 3] = a.getX(j); arr[i * 3 + 1] = a.getY(j); arr[i * 3 + 2] = a.getZ(j); }
        g.setAttribute(k, new THREE.BufferAttribute(arr, 3));
      }
      g.applyMatrix4(mesh.matrixWorld);
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      const mat = mesh.material as THREE.Material;
      if (!groups.has(mat)) groups.set(mat, []);
      groups.get(mat)!.push(g);
    });
    for (const [mat, list] of groups) {
      const g = mergeGeometries(list, false);
      list.forEach((x) => x.dispose());
      if (!g) continue;
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      this.content.add(mesh);
    }
    this.placed = [];
  }

  /** luci al soffitto, cestino e piante: in ogni stanza */
  private common(home = false) {
    const lh = this.size('lampSquareCeiling').y;
    for (const [x, z] of [[-2, -2.5], [2, -2.5], [-2, 2], [2, 2]]) this.f('lampSquareCeiling', x, z, 0, { y: H - lh, solid: false });
    if (!home) {
      this.f('trashcan', -W / 2 + 0.4, D / 2 - 0.45);
      this.f('pottedPlant', W / 2 - 0.45, D / 2 - 0.5);
    }
  }

  /** cassa sul bancone: il cassetto esce verso il negoziante (dir) */
  private till(x: number, y: number, z: number, dirX: number, dirZ: number) {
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
    g.position.set(x, y + 0.07, z);
    g.rotation.y = Math.atan2(dirX, dirZ);
    this.content.add(g);
    this.register = { x, z, drawer, out: new THREE.Vector3(0, -0.035, 0.02), open: 0 };
  }
  /** apre (1) o chiude (0) il cassetto della cassa, piano */
  setDrawer(open: number, dt: number) {
    const r = this.register;
    if (!r) return;
    r.open += (open - r.open) * Math.min(1, dt * 6);
    r.drawer.position.set(r.out.x, r.out.y, r.out.z + r.open * 0.3);
  }

  /** bancone della cassa dei negozi (cassa sopra, negoziante dietro) */
  private checkout(x: number, z: number, rot: number) {
    const w = this.size('kitchenBar').x;
    const n = Math.max(1, Math.round(1.6 / w));
    const boxes = this.run(Array(n).fill('kitchenBar'), x - (n * w) / 2, z, rot);
    const top = Math.max(...boxes.map((b) => b.max.y));
    this.till(x - 0.3, top, z, Math.sin(rot + Math.PI), Math.cos(rot + Math.PI));
    this.f('computerScreen', x + 0.4, z, rot + Math.PI, { y: top, solid: false });
  }

  // ---------- stanze ----------
  private bar(rnd: () => number) {
    const hd = D / 2;
    // dietro: mobili bassi con la macchina del caffè, mensole con le bottiglie
    const back = this.run(['kitchenCabinet', 'kitchenCabinetDrawer', 'kitchenCabinet', 'kitchenCabinetDrawer', 'kitchenCabinet', 'kitchenCabinet'], -2.7, -hd + this.size('kitchenCabinet').z / 2, 0);
    const top = back[0].max.y;
    this.f('kitchenCoffeeMachine', -1.6, -hd + 0.35, 0, { y: top, solid: false });
    this.f('kitchenCoffeeMachine', -0.9, -hd + 0.35, 0, { y: top, solid: false });
    this.f('radio', 1.8, -hd + 0.3, 0, { y: top, solid: false });
    this.backShelf(-hd + 0.25, 6, 'bottle', 1.5);
    // bancone con gli sgabelli
    const bd = this.size('kitchenBar').z, bz = -hd + 1.45 + bd / 2;
    const bars = this.run(['kitchenBarEnd', 'kitchenBar', 'kitchenBar', 'kitchenBar', 'kitchenBar', 'kitchenBarEnd'], -2.6, bz, 0);
    const btop = Math.max(...bars.map((b) => b.max.y));
    this.keeper = { x: 0.8, z: -hd + 1.05, heading: 0 };
    this.till(1.5, btop, bz, 0, -1);
    for (let i = 0; i < 5; i++) this.f('stoolBar', -2 + i * 0.95, bz + bd / 2 + 0.45, 0, { solid: false });
    // tavolini
    for (const [x, z] of [[-2.5, 1.2], [2.5, 1.2], [-2.5, 3.2], [2.5, 3.2]]) {
      this.f('tableRound', x, z);
      this.f('chairModernCushion', x - 0.75, z, Math.PI / 2);
      this.f('chairModernCushion', x + 0.75, z, -Math.PI / 2);
    }
    this.f('speaker', W / 2 - 0.35, -hd + 2.2, -Math.PI / 2);
    void rnd;
  }

  private restaurant() {
    const hd = D / 2;
    this.run(['kitchenCabinet', 'kitchenCabinetDrawer', 'kitchenCabinet', 'kitchenCabinet'], -1.8, -hd + this.size('kitchenCabinet').z / 2, 0);
    this.f('kitchenCoffeeMachine', -1, -hd + 0.35, 0, { y: this.size('kitchenCabinet').y, solid: false });
    this.backShelf(-hd + 0.25, 3.5, 'bottle', 1.5);
    const bd = this.size('kitchenBar').z, bz = -hd + 1.45 + bd / 2;
    const bars = this.run(['kitchenBarEnd', 'kitchenBar', 'kitchenBar', 'kitchenBarEnd'], -1.6, bz, 0);
    this.keeper = { x: 0, z: -hd + 1.05, heading: 0 };
    this.till(0.8, Math.max(...bars.map((b) => b.max.y)), bz, 0, -1);
    for (const x of [-2.4, 2.4]) for (const z of [-0.6, 1.4, 3.3]) {
      this.f('tableCloth', x, z);
      this.f('chairCushion', x - 0.8, z, Math.PI / 2);
      this.f('chairCushion', x + 0.8, z, -Math.PI / 2);
    }
    this.f('bookcaseOpen', -W / 2 + 0.25, -hd + 1.8, Math.PI / 2);
    this.f('pottedPlant', W / 2 - 0.45, -hd + 0.5);
  }

  /** abbigliamento: stender con i vestiti appesi, specchio, cassa */
  private clothes(rnd: () => number) {
    const hd = D / 2, hw = W / 2;
    this.rack(-hw + 0.6, -3.6, 4.6, true, rnd);
    this.rack(-0.2, -3.9, 2.6, true, rnd);
    this.rack(1.6, -3.9, 2.6, true, rnd);
    this.backShelf(-hd + 0.25, 5, 'box', 1.0, 0.6);
    this.mirror(hw, 0.8, -1, 0.3, 0.9, 1.9);
    this.f('rugRound', hw - 1.2, 0.8, 0, { solid: false });
    this.f('coatRackStanding', hw - 0.4, -0.6);
    this.f('coatRackStanding', hw - 0.4, 2.0);
    this.f('loungeChair', -hw + 0.7, 2.6, Math.PI / 2);
    this.points.push({ id: 'vestiti', x: hw - 1.3, z: 0.8, label: 'Prova' });
    this.keeper = { x: 2.6, z: hd - 1.45, heading: Math.PI };
    this.checkout(2.6, hd - 2.2, Math.PI);
  }
  /** specchio sulla parete laterale (x = wx, lato verso dir): cornice scura e lastra lucida */
  private mirror(wx: number, z: number, dir: number, y: number, w: number, h: number) {
    this.box(wx + dir * 0.02, y, z, 0.04, h, w + 0.08, 0x2a2724, false, 0.5);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h - 0.08), new THREE.MeshStandardMaterial({ color: 0xdde6ea, metalness: 1, roughness: 0.04, envMapIntensity: 2.2 }));
    glass.position.set(wx + dir * 0.045, y + h / 2, z); glass.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; glass.userData.own = true;
    this.content.add(glass);
  }
  /** stender: due montanti, barra cromata, grucce con le magliette (instanced) */
  private rack(x: number, z0: number, len: number, alongZ: boolean, rnd: () => number) {
    const z1 = z0 + len;
    for (const z of [z0, z1]) this.box(x, 0, z, 0.05, 1.6, 0.05, 0xb9bec4, false, 0.2);
    this.box(x, 1.58, (z0 + z1) / 2, 0.035, 0.035, len, 0xd0d4d8, false, 0.15);
    this.box(x, 0, (z0 + z1) / 2, 0.5, 0.04, len, 0x8a8f94, false, 0.4);
    this.solids.push(rect(x - 0.3, z0 - 0.05, x + 0.3, z1 + 0.05));
    const n = Math.floor(len / 0.11) - 1;
    const shirt = new THREE.BoxGeometry(0.5, 0.68, 0.035).translate(0, -0.36, 0);
    const mesh = new THREE.InstancedMesh(shirt, new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
    mesh.userData.own = true;
    const pal = [0x1e1f23, 0xf2f2f2, 0x1f3a5f, 0x7a1f2b, 0x2f4b2f, 0xd9a441, 0xc8b28a, 0x7d8794, 0xff3d81, 0x5a3a2a];
    const m = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      m.makeRotationY(alongZ ? Math.PI / 2 + (rnd() - 0.5) * 0.15 : 0).setPosition(x, 1.56, z0 + 0.12 + i * 0.11);
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.set(pal[Math.floor(rnd() * pal.length)]));
    }
    mesh.castShadow = true;
    this.content.add(mesh);
  }

  /** parrucchiere: postazioni con specchio e poltrona lungo la parete, lavatesta in fondo, divanetto d'attesa */
  private salon() {
    const hd = D / 2, hw = W / 2;
    for (const z of [-3.3, -1.5, 0.3]) {
      this.box(-hw + 0.2, 0.8, z, 0.4, 0.05, 1.1, 0xe9e4dc, false, 0.3);
      this.mirror(-hw, z, 1, 0.95, 0.8, 1.0);
      this.f('chairDesk', -hw + 1.15, z, -Math.PI / 2);
    }
    this.run(['kitchenSink', 'kitchenSink'], 0.4, -hd + this.size('kitchenSink').z / 2, 0);
    this.f('loungeSofa', hw - 0.55, 0.6, -Math.PI / 2);
    this.f('tableCoffee', hw - 1.6, 0.6);
    this.f('books', hw - 1.6, 0.6, 0, { y: this.size('tableCoffee').y, solid: false });
    this.f('plantSmall1', hw - 0.4, -hd + 0.4);
    this.points.push({ id: 'capelli', x: -hw + 1.95, z: -3.3, label: 'Taglio' });
    this.keeper = { x: 2.6, z: hd - 1.45, heading: Math.PI };
    this.checkout(2.6, hd - 2.2, Math.PI);
  }

  /** armeria: banco a vetrina con le pistole, parete con i fucili appesi, cassa sul banco */
  private gunShop() {
    const hd = D / 2, hw = W / 2;
    const cz = -hd + 2.4, len = 6;
    // banco: base in legno, vetrina sopra con le armi corte sul panno
    this.box(0, 0, cz, len, 0.85, 0.75, 0x5a3a24);
    this.box(0, 0.85, cz, len, 0.02, 0.72, 0x1f3a2a, false, 0.95);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.75), new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }));
    glass.position.set(0, 0.97, cz); glass.userData.own = true;
    this.content.add(glass);
    this.box(0, 1.08, cz, len + 0.04, 0.02, 0.77, 0x5a3a24, false, 0.4);
    const parts: THREE.BufferGeometry[] = [];
    const lay = (id: string, x: number, y: number, z: number, ry: number, rz = 0) => {
      const g = gunGeometry(id).clone();
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, rz)).setPosition(x, y, z));
      parts.push(g);
    };
    const pistols = WEAPONS.filter((w) => w.cat === 'pistole');
    pistols.forEach((w, i) => lay(w.id, -2.4 + i * 0.7, 0.9, cz, Math.PI / 2, Math.PI / 2));
    // parete: pannello e armi lunghe appese
    this.box(0, 1.0, -hd + 0.04, 7, 1.7, 0.06, 0x2c3a2c, false, 0.9);
    const longs = WEAPONS.filter((w) => w.cat !== 'pistole' && w.cat !== 'mani');
    longs.forEach((w, i) => lay(w.id, -2.6 + (i % 3) * 2.6, 1.2 + Math.floor(i / 3) * 0.3, -hd + 0.12, Math.PI / 2));
    const all = mergeGeometries(parts, false);
    if (all) {
      const m = new THREE.Mesh(all, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.45 }));
      m.userData.own = true;
      this.content.add(m);
    }
    this.keeper = { x: 0.9, z: -hd + 1.4, heading: 0 };
    this.till(1.9, 1.09, cz, 0, -1);
    this.f('cardboardBoxClosed', -hw + 0.5, -hd + 0.5);
    this.f('cardboardBoxClosed', -hw + 0.5, -hd + 1.1);
    this.f('bookcaseClosedWide', -hw + 0.3, 1.0, Math.PI / 2);
    this.f('rugRectangle', 0, 2.6, 0, { solid: false });
    this.points.push({ id: 'armi', x: 0, z: cz + 1.0, label: 'Armi' });
  }

  /** l'appartamento: cucina col frigo a sinistra, letto in fondo a destra, divano e TV, tavolo con le sigarette */
  private buildHome(shop: ShopDoor) {
    this.kind = 'home'; this.points = []; this.register = null;
    this.parquet ??= parquet();
    this.shell(shop, this.parquet, '#e9e1d3', false);
    const hw = W / 2, hd = D / 2;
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
    this.box(-0.75, tb.max.y, 0.75, 0.09, 0.03, 0.055, 0xd23b2f, false, 0.5);
    this.box(-1.1, tb.max.y, 0.9, 0.18, 0.02, 0.18, 0x9aa1a8, false, 0.3); // posacenere
    this.points.push({ id: 'sigarette', x: -0.1, z: 0.8, label: 'Sigarette' });
    // letto matrimoniale in fondo a destra, comodino con la lampada
    const bs = this.size('bedDouble');
    const bed = this.f('bedDouble', hw - bs.x / 2 - 0.1, -hd + bs.z / 2, 0);
    const sts = this.size('sideTableDrawers'), stx = bed.min.x - sts.x / 2 - 0.05;
    const st = this.f('sideTableDrawers', stx, -hd + sts.z / 2 + 0.02, 0);
    this.f('lampRoundTable', stx - 0.25, -hd + 0.25, 0, { y: st.max.y, solid: false });
    this.points.push({ id: 'letto', x: bed.min.x - 0.45, z: (bed.min.z + bed.max.z) / 2 + 0.4, label: 'Letto' });
    this.bedSpot = { x: bed.min.x - 0.5, z: bed.max.z - 0.2, heading: Math.PI / 2 };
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
    this.common(true);
    this.bake();
  }
  /** la cosa più vicina con cui interagire (entro 1,2 m) */
  nearPoint(x: number, z: number) {
    let best: (typeof this.points)[number] | null = null, bd = 1.2;
    for (const p of this.points) { const d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; best = p; } }
    return best;
  }

  private add(geo: THREE.BufferGeometry | null, mat: THREE.Material) {
    if (!geo) return;
    this.content.add(new THREE.Mesh(geo, mat));
  }

  private box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, solid = true, rough = 0.6) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: rough }));
    m.position.set(x, y + h / 2, z); m.userData.own = true;
    m.castShadow = m.receiveShadow = true;
    this.content.add(m);
    if (solid) this.solids.push(rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2));
    return m;
  }
  /** mensole sulla parete di fondo con bottiglie o scatole (instanced) */
  private backShelf(z: number, len: number, kind: 'bottle' | 'box', y0 = 1.2, x = 0) {
    for (let k = 0; k < 3; k++) this.box(x, y0 + k * 0.45, z + 0.1, len, 0.04, 0.32, 0x6b4a30, false);
    if (y0 < 1.1) this.solids.push(rect(x - len / 2, z - 0.1, x + len / 2, z + 0.3));
    this.items(len, z + 0.1, [y0 + 0.04, y0 + 0.49, y0 + 0.94], kind, 0.32, Math.random, x);
  }
  private shelfRow(z: number, len: number, rnd: () => number) {
    this.box(0, 0, z, len, 1.7, 0.5, 0xd7d2c8);
    this.box(0, 1.7, z, len + 0.04, 0.03, 0.54, 0x9a958c, false);
    this.items(len - 0.2, z - 0.27, [0.35, 0.8, 1.25], 'box', 0.05, rnd);
    this.items(len - 0.2, z + 0.27, [0.35, 0.8, 1.25], 'box', 0.05, rnd);
  }
  private items(len: number, z: number, levels: number[], kind: 'bottle' | 'box', depth: number, rnd = Math.random, x0 = 0) {
    const geo = kind === 'bottle' ? new THREE.CylinderGeometry(0.04, 0.045, 0.3, 8).translate(0, 0.15, 0) : new THREE.BoxGeometry(0.22, 0.3, 0.16).translate(0, 0.15, 0);
    const per = Math.floor(len / (kind === 'bottle' ? 0.14 : 0.26));
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: kind === 'bottle' ? 0.15 : 0.7 }), per * levels.length);
    mesh.userData.own = true;
    const m = new THREE.Matrix4(), c = new THREE.Color();
    const pal = kind === 'bottle' ? [0x3f6b3a, 0x7a2a1d, 0xc9b27a, 0x2a3d6b, 0xd8d0c0] : [0xd94b3a, 0x3a7ad9, 0xf2c14e, 0x4caf6a, 0xffffff, 0x8e44ad, 0xe67e22];
    let n = 0;
    for (const y of levels) for (let i = 0; i < per; i++) {
      m.makeTranslation(x0 - len / 2 + (i + 0.5) * (len / per), y, z + (rnd() - 0.5) * depth * 0.3);
      mesh.setMatrixAt(n, m); mesh.setColorAt(n++, c.set(pal[Math.floor(rnd() * pal.length)]));
    }
    this.content.add(mesh);
  }

  // ---------- Collider ----------
  buildingsNear(_x: number, _z: number, _r: number, out: number[][] = []) { out.length = 0; out.push(...this.solids); return out; }
  obstaclesNear(x: number, z: number, r: number, out: number[][] = []) { return this.buildingsNear(x, z, r, out); }
  isWater() { return false; }
  nearDoor(x: number, z: number) { return Math.hypot(x - this.door.x, z - this.door.z) < 1.3; }
}

const rect = (x0: number, z0: number, x1: number, z1: number) => [x0, z0, x1, z0, x1, z1, x0, z1];
function hex(s: string): [number, number, number] { const c = new THREE.Color(s); return [c.r, c.g, c.b]; }
function seeded(seed: number) { let s = (seed >>> 0) || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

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
  t.repeat.set(W / 2, D / 2);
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
  t.repeat.set(W / 3, D / 3);
  return t;
}
