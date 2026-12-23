// Bauli coi costumi nascosti per Mira: si aprono a piedi, uno per costume. I posti sono stati controllati
// (raggiungibili dalla strada, senza ostacoli né acqua attorno). I costumi coi premi delle missioni non sono qui (`mission` in catalog.ts).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TRUNKS: Record<string, [number, number]> = {
  drugo: [1401, 511], mago: [1203, 637], pipistrello: [3047, -1314], astronauta: [461.9, 52], peste: [697, -188],
  scheletro: [905, -394], spaventapasseri: [1911, 712], vendetta: [1899, -689], natale: [-444, -3587], idraulico: [8143, -1354],
  urlo: [-620, -1365], ninja: [479, -139], ragno: [1649, -880], giocatore: [14, -384], cubetti: [962, -78], pagliaccio: [956, -130], orco: [5775, 640],
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z);
  const k = new THREE.Color(c), n = g.attributes.position.count; g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [k.r, k.g, k.b][i % 3]), 3)); return g;
};
const lidShape = () => {
  const g = new THREE.CylinderGeometry(0.28, 0.28, 0.92, 12, 1, false, 0, Math.PI).toNonIndexed(); g.rotateZ(Math.PI / 2); g.rotateX(Math.PI); g.deleteAttribute('uv');
  const p = g.attributes.position; let lo = Infinity; for (let i = 0; i < p.count; i++) lo = Math.min(lo, p.getY(i)); g.translate(0, 0.42 - lo, 0);
  const k = new THREE.Color(0x6a2f6e); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).map((_, i) => [k.r, k.g, k.b][i % 3]), 3)); return g;
};
/** disegna solo i bauli vicini: due mesh in tutto (baule e alone), spostate sul più vicino */
export class Trunks {
  root = new THREE.Group();
  /** costume a portata di mano */
  near: string | null = null;
  private t = 0;
  private glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  constructor(private found: (id: string) => boolean) {
    const gold = 0xd9a94a, g = mergeGeometries([
      box(0.9, 0.42, 0.56, 0, 0.21, 0, 0x57265c), lidShape(),
      ...[-0.36, 0.36].map((x) => box(0.07, 0.46, 0.6, x, 0.23, 0, gold)), box(0.94, 0.05, 0.6, 0, 0.42, 0, gold), box(0.14, 0.16, 0.05, 0, 0.42, 0.3, gold),
    ])!;
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 })); m.castShadow = true;
    const q = new THREE.CircleGeometry(1.25, 24); q.rotateX(-Math.PI / 2);
    this.glow = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color: 0xff7ad0, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending })); this.glow.position.y = 0.06;
    this.root.add(m, this.glow); this.root.visible = false; this.root.name = 'baule';
  }
  update(dt: number, x: number, z: number, onFoot: boolean) {
    this.t += dt; let best = 60, id: string | null = null;
    for (const k in TRUNKS) { const [a, b] = TRUNKS[k], d = Math.hypot(a - x, b - z); if (d < best && !this.found(k)) { best = d; id = k; } }
    this.root.visible = !!id; this.near = id && onFoot && best < 1.9 ? id : null;
    if (id) { const [a, b] = TRUNKS[id]; this.root.position.set(a, 0.02, b); this.root.rotation.y = (a * 7 + b * 3) % 6.28; this.glow.material.opacity = 0.2 + Math.sin(this.t * 2.4) * 0.09; }
  }
}
