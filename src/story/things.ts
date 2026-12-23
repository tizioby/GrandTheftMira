// Oggetti delle missioni: indizi da trovare, telo sull'auto nascosta, borsa, balle attorno al tracciato. Pochi pezzi, colori nei vertici, un materiale solo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Car } from '../vehicle/car';

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
/** pezzo colorato; `mergeGeometries` vuole attributi uguali */
export function tint(g: THREE.BufferGeometry, color: number) {
  const o = g.index ? g.toNonIndexed() : g, n = o.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  o.setAttribute('color', new THREE.BufferAttribute(a, 3)); o.deleteAttribute('uv'); return o;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
export type Clue = 'foto' | 'coppa' | 'telo';
const SHAPES: Record<Clue | 'borsa', () => THREE.BufferGeometry[]> = {
  // un paletto con la foto inchiodata
  foto: () => [box(0.09, 1.25, 0.09, 0, 0.62, 0, 0x6b4a30), box(0.42, 0.32, 0.03, 0, 1.12, 0.06, 0xf4efe2), box(0.34, 0.2, 0.034, 0, 1.15, 0.062, 0x7d6a50)],
  // un paletto col coprimozzo appeso
  coppa: () => [box(0.09, 1.25, 0.09, 0, 0.62, 0, 0x6b4a30), tint(new THREE.CylinderGeometry(0.21, 0.23, 0.05, 18).rotateX(Math.PI / 2).translate(0, 1.08, 0.08), 0xd5d9dc), tint(new THREE.SphereGeometry(0.08, 10, 6).translate(0, 1.08, 0.1), 0xb01c22)],
  // un'auto sotto un telo: gonna, cofani e abitacolo
  telo: () => {
    const p = new THREE.Shape([[-2.1, 0.06], [-2.02, 0.86], [-1.15, 0.98], [-0.72, 1.36], [0.42, 1.4], [0.95, 1.0], [2, 0.84], [2.1, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)));
    return [tint(new THREE.ExtrudeGeometry(p, { depth: 1.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.16, bevelSegments: 2, steps: 1 }).translate(0, 0, -0.75).rotateY(Math.PI / 2), 0x5f6b4e)];
  },
  borsa: () => [tint(new THREE.CapsuleGeometry(0.13, 0.3, 3, 10).rotateX(Math.PI / 2), 0x5a2f1c), box(0.27, 0.03, 0.03, 0, 0.02, 0.1, 0xd8b45a), box(0.02, 0.16, 0.02, 0, 0.19, 0.1, 0x3a1f12), box(0.02, 0.16, 0.02, 0, 0.19, -0.1, 0x3a1f12), box(0.02, 0.02, 0.22, 0, 0.27, 0, 0x3a1f12)],
};
const made = new Map<string, THREE.BufferGeometry>();
export function thing(k: Clue | 'borsa') {
  let g = made.get(k); if (!g) made.set(k, (g = mergeGeometries(SHAPES[k]())!));
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.name = k; return m;
}

/** balle di paglia attorno al tracciato: chi le tocca le fa rotolare */
export class Bales {
  readonly mesh: THREE.InstancedMesh;
  private b: { x: number; z: number; a: number; r: number; vx: number; vz: number }[];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private one = new THREE.Vector3(1, 1, 1); private p = new THREE.Vector3();
  constructor(at: [number, number][]) {
    let g = made.get('balla'); if (!g) made.set('balla', (g = mergeGeometries([tint(new THREE.CylinderGeometry(0.68, 0.68, 1.25, 16).rotateZ(Math.PI / 2), 0xd9b964), tint(new THREE.CylinderGeometry(0.42, 0.42, 1.27, 12).rotateZ(Math.PI / 2), 0xb8963f)])!));
    this.b = at.map(([x, z], i) => ({ x, z, a: i * 1.7, r: 0, vx: 0, vz: 0 }));
    this.mesh = new THREE.InstancedMesh(g, mat, at.length); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.b.forEach((_, i) => this.put(i));
  }
  private put(i: number) { const b = this.b[i]; this.e.set(b.r, b.a, 0); this.mesh.setMatrixAt(i, this.m.compose(this.p.set(b.x, 0.68, b.z), this.q.setFromEuler(this.e), this.one)); this.mesh.instanceMatrix.needsUpdate = true; }
  update(dt: number, cars: Car[]) {
    this.b.forEach((b, i) => {
      for (const c of cars) {
        const dx = b.x - c.pos.x, dz = b.z - c.pos.z; if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
        const s = Math.sin(c.heading), k = Math.cos(c.heading), f = THREE.MathUtils.clamp(dx * s + dz * k, -c.model.L / 2, c.model.L / 2), px = dx - s * f, pz = dz - k * f, d = Math.hypot(px, pz) || 0.01, over = c.model.W / 2 + 0.6 - d;
        if (over <= 0) continue;
        b.x += (px / d) * over; b.z += (pz / d) * over; const v = Math.abs(c.speed) * 0.8 + 1; b.vx = (px / d) * v + c.vel.x * 0.4; b.vz = (pz / d) * v + c.vel.y * 0.4; b.a = Math.atan2(b.vx, b.vz); c.vel.multiplyScalar(0.985);
      }
      const v = Math.hypot(b.vx, b.vz); if (v < 0.05) return;
      b.x += b.vx * dt; b.z += b.vz * dt; b.r += (v * dt) / 0.68; const k = Math.max(0, 1 - (1.6 * dt) / 1); b.vx *= k; b.vz *= k; this.put(i);
    });
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}
