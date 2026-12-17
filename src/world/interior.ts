// Interni dei negozi: una stanza generata in base al tipo (bar, ristorante, alimentari, farmacia,
// tabacchi, negozio) in una scena separata. Coordinate locali: porta a sud (z = +D/2), si entra guardando a nord.
import * as THREE from 'three';
import { GeoBuilder, type V3 } from './geo';
import { resolveCircle, type Collider } from './collide';
import type { Materials } from './materials';
import type { ShopDoor } from './chunks';

const W = 8, D = 10, H = 3.2, WALL = 0.3;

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
  private solids: number[][] = [];
  private content = new THREE.Group();
  private floorTex: THREE.CanvasTexture;

  constructor(private mats: Materials, env: THREE.Texture | null) {
    this.scene.background = new THREE.Color(0x1a1a1a);
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.35;
    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x4a4036, 1.1));
    for (const z of [-2.5, 2]) {
      const l = new THREE.PointLight(0xffe2b8, 9, 12, 1.6);
      l.position.set(0, H - 0.3, z);
      this.scene.add(l);
    }
    this.floorTex = terrazzo();
    this.scene.add(this.content);
  }

  /** prepara la stanza per il negozio indicato */
  build(shop: ShopDoor) {
    this.shop = shop;
    this.content.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o.userData.own) (o.material as THREE.Material).dispose(); } });
    this.content.clear();
    this.solids = [];
    const rnd = seeded(Math.floor(shop.x * 13 + shop.z * 7));

    // pavimento alla veneziana, pareti, soffitto
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: this.floorTex, roughness: 0.35 }));
    floor.rotation.x = -Math.PI / 2; floor.userData.own = true;
    this.content.add(floor);
    const walls = new GeoBuilder();
    walls.color = hex(['#efe2c8', '#e8d6bd', '#dfe5dc', '#f1e8da'][Math.floor(rnd() * 4)]);
    const hw = W / 2, hd = D / 2;
    const quad = (a: V3, b: V3, n: V3, len: number) => walls.quadUV(a, b, [b[0], H, b[2]], [a[0], H, a[2]], n, [0, 0, len / 3, H / 3]);
    quad([-hw, 0, -hd], [hw, 0, -hd], [0, 0, 1], W);
    quad([-hw, 0, hd], [-hw, 0, -hd], [1, 0, 0], D);
    quad([hw, 0, -hd], [hw, 0, hd], [-1, 0, 0], D);
    // parete d'ingresso con la porta a vetri al centro
    quad([hw, 0, hd], [0.9, 0, hd], [0, 0, -1], hw - 0.9);
    quad([-0.9, 0, hd], [-hw, 0, hd], [0, 0, -1], hw - 0.9);
    walls.quadUV([0.9, 2.4, hd], [-0.9, 2.4, hd], [-0.9, H, hd], [0.9, H, hd], [0, 0, -1], [0, 0, 0.6, 0.27]);
    walls.quadUV([-hw, H, -hd], [hw, H, -hd], [hw, H, hd], [-hw, H, hd], [0, -1, 0], [0, 0, W / 3, D / 3]);
    this.add(walls.build(true), this.mats.wall);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.4), new THREE.MeshStandardMaterial({ color: 0xcfe4f0, emissive: 0xbfd8ea, emissiveIntensity: 0.9, roughness: 0.1 }));
    glass.position.set(0, 1.2, hd - 0.01); glass.rotation.y = Math.PI; glass.userData.own = true;
    this.content.add(glass);
    // muri come solidi per collisioni e telecamera
    this.solids.push(rect(-hw - WALL, -hd - WALL, hw + WALL, -hd), rect(-hw - WALL, -hd, -hw, hd), rect(hw, -hd, hw + WALL, hd), rect(-hw - WALL, hd, hw + WALL, hd + WALL));

    const t = shop.shop.t;
    if (t === 'bar') { this.counter(-hd + 1.6, 5.5); this.backShelf(-hd + 0.25, 6, 'bottle'); this.tables(3, rnd, 0.9); this.keeper = { x: 0.8, z: -hd + 0.85, heading: 0 }; }
    else if (t === 'ristorante') { this.counter(-hd + 1.6, 3); this.backShelf(-hd + 0.25, 3, 'bottle'); this.tables(6, rnd, 1.3); this.keeper = { x: 0, z: -hd + 0.85, heading: 0 }; }
    else {
      this.keeper = { x: 2.6, z: hd - 1.45, heading: Math.PI };
      // negozi: scaffali a file e cassa vicino all'ingresso
      const rows = t === 'farmacia' || t === 'tabacchi' ? 1 : 2;
      this.backShelf(-hd + 0.25, 7, 'box');
      for (let r = 0; r < rows; r++) this.shelfRow(-hd + 3 + r * 2.4, 5, rnd);
      this.counterSide(hd - 2.2);
    }
    this.spots = [];
    for (let k = 0; k < 60 && this.spots.length < 8; k++) {
      const x = (rnd() - 0.5) * (W - 1.2), z = (rnd() - 0.5) * (D - 1.2);
      if (z > hd - 1.8 && Math.abs(x) < 1.5) continue; // non davanti alla porta
      if (!resolveCircle(x, z, 0.45, this.solids).hit) this.spots.push([x, z]);
    }
  }

  private add(geo: THREE.BufferGeometry | null, mat: THREE.Material) {
    if (!geo) return;
    this.content.add(new THREE.Mesh(geo, mat));
  }

  private box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, solid = true, rough = 0.6) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: rough }));
    m.position.set(x, y + h / 2, z); m.userData.own = true;
    this.content.add(m);
    if (solid) this.solids.push(rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2));
    return m;
  }

  /** bancone con piano in marmo */
  private counter(z: number, len: number) {
    this.box(0, 0, z, len, 1.05, 0.7, 0x5a3a24);
    this.box(0, 1.05, z, len + 0.1, 0.05, 0.8, 0xe9e4dc, false, 0.2);
  }
  private counterSide(z: number) {
    this.box(2.6, 0, z, 1.6, 1.0, 0.7, 0x6b4a30);
    this.box(2.6, 1.0, z, 1.7, 0.04, 0.8, 0xe9e4dc, false, 0.2);
  }
  /** mensole sulla parete di fondo con bottiglie o scatole (instanced) */
  private backShelf(z: number, len: number, kind: 'bottle' | 'box') {
    for (let k = 0; k < 3; k++) this.box(0, 1.2 + k * 0.45, z + 0.1, len, 0.04, 0.32, 0x6b4a30, false);
    this.solids.push(rect(-len / 2, z - 0.1, len / 2, z + 0.3));
    this.items(len, z + 0.1, [1.24, 1.69, 2.14], kind, 0.32);
  }
  private shelfRow(z: number, len: number, rnd: () => number) {
    this.box(0, 0, z, len, 1.7, 0.5, 0xd7d2c8);
    this.items(len - 0.2, z - 0.27, [0.35, 0.8, 1.25], 'box', 0.05, rnd);
    this.items(len - 0.2, z + 0.27, [0.35, 0.8, 1.25], 'box', 0.05, rnd);
  }
  private items(len: number, z: number, levels: number[], kind: 'bottle' | 'box', depth: number, rnd = Math.random) {
    const geo = kind === 'bottle' ? new THREE.CylinderGeometry(0.04, 0.045, 0.3, 8).translate(0, 0.15, 0) : new THREE.BoxGeometry(0.22, 0.3, 0.16).translate(0, 0.15, 0);
    const per = Math.floor(len / (kind === 'bottle' ? 0.14 : 0.26));
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: kind === 'bottle' ? 0.15 : 0.7 }), per * levels.length);
    mesh.userData.own = true;
    const m = new THREE.Matrix4(), c = new THREE.Color();
    const pal = kind === 'bottle' ? [0x3f6b3a, 0x7a2a1d, 0xc9b27a, 0x2a3d6b, 0xd8d0c0] : [0xd94b3a, 0x3a7ad9, 0xf2c14e, 0x4caf6a, 0xffffff, 0x8e44ad, 0xe67e22];
    let n = 0;
    for (const y of levels) for (let i = 0; i < per; i++) {
      m.makeTranslation(-len / 2 + (i + 0.5) * (len / per), y, z + (rnd() - 0.5) * depth * 0.3);
      mesh.setMatrixAt(n, m); mesh.setColorAt(n++, c.set(pal[Math.floor(rnd() * pal.length)]));
    }
    this.content.add(mesh);
  }
  /** tavolini con sedie */
  private tables(n: number, rnd: () => number, size: number) {
    const spots: [number, number][] = [];
    for (let i = 0; i < n; i++) spots.push([(i % 2 ? 1 : -1) * 2.1, 0.2 + Math.floor(i / 2) * 1.9 - (n > 3 ? 0.8 : 0)]);
    for (const [x, z] of spots) {
      this.box(x, 0, z, size * 0.75, 0.76, size * 0.75, 0x7b5a3c);
      for (const [dx, dz] of [[size * 0.6, 0], [-size * 0.6, 0]]) {
        this.box(x + dx, 0, z + dz, 0.42, 0.45, 0.42, 0x4a3426, false);
        this.box(x + dx + Math.sign(dx) * 0.19, 0.45, z + dz, 0.04, 0.45, 0.42, 0x4a3426, false);
      }
      if (rnd() < 0.5) this.box(x, 0.76, z, 0.08, 0.2, 0.08, 0xeeeeee, false, 0.1);
    }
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
