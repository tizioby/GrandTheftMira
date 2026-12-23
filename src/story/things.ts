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
export type Prop = Clue | 'borsa' | 'busta' | 'statua' | 'fusti' | 'buca' | 'biglietto';
const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, c: number, n = 14) => tint(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z), c);
const ball = (r: number, x: number, y: number, z: number, c: number, sy = 1) => tint(new THREE.SphereGeometry(r, 14, 10).scale(1, sy, 1).translate(x, y, z), c);
const SHAPES: Record<Prop, () => THREE.BufferGeometry[]> = {
  // un paletto con la foto inchiodata
  foto: () => [box(0.09, 1.25, 0.09, 0, 0.62, 0, 0x6b4a30), box(0.42, 0.32, 0.03, 0, 1.12, 0.06, 0xf4efe2), box(0.34, 0.2, 0.034, 0, 1.15, 0.062, 0x7d6a50)],
  // un paletto col coprimozzo appeso
  coppa: () => [box(0.09, 1.25, 0.09, 0, 0.62, 0, 0x6b4a30), tint(new THREE.CylinderGeometry(0.21, 0.23, 0.05, 18).rotateX(Math.PI / 2).translate(0, 1.08, 0.08), 0xd5d9dc), tint(new THREE.SphereGeometry(0.08, 10, 6).translate(0, 1.08, 0.1), 0xb01c22)],
  // un'auto sotto un telo: gonna, cofani e abitacolo
  telo: () => {
    const p = new THREE.Shape([[-2.1, 0.06], [-2.02, 0.86], [-1.15, 0.98], [-0.72, 1.36], [0.42, 1.4], [0.95, 1.0], [2, 0.84], [2.1, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)));
    return [tint(new THREE.ExtrudeGeometry(p, { depth: 1.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.16, bevelSegments: 2, steps: 1 }).translate(0, 0, -0.75).rotateY(Math.PI / 2), 0x5f6b4e)];
  },
  busta: () => [box(0.24, 0.13, 0.025, 0, 0, 0, 0xd8b98a), box(0.05, 0.05, 0.03, 0, 0, 0, 0xb01c22)],
  biglietto: () => [box(0.17, 0.1, 0.01, 0, 0, 0, 0xf2e6b0), box(0.13, 0.03, 0.012, 0, 0.02, 0, 0x2c6fb0)],
  // santa di legno dipinto: base, veste, mantello, viso, mani giunte e aureola
  statua: () => [cyl(0.24, 0.27, 0.14, 0, 0.07, 0, 0x5a3b22, 8), cyl(0.12, 0.22, 0.72, 0, 0.5, 0, 0x3f6fa8), cyl(0.15, 0.25, 0.7, 0, 0.51, -0.035, 0xa8323a), ball(0.17, 0, 0.88, -0.01, 0xa8323a, 0.8), ball(0.095, 0, 1.09, 0.03, 0xe8bf9c, 1.15), ball(0.115, 0, 1.11, -0.012, 0xe9e2cf, 1.1), cyl(0.035, 0.05, 0.16, 0, 0.84, 0.17, 0xe8bf9c, 8), tint(new THREE.TorusGeometry(0.17, 0.014, 6, 24).translate(0, 1.15, -0.05), 0xe3b84a)],
  // fusti blu, uno rovesciato che perde
  fusti: () => {
    const one = (x: number, z: number, c = 0x24598f) => [cyl(0.3, 0.3, 0.88, x, 0.44, z, c, 16), cyl(0.315, 0.315, 0.04, x, 0.3, z, 0x1b4470, 16), cyl(0.315, 0.315, 0.04, x, 0.6, z, 0x1b4470, 16), box(0.26, 0.2, 0.02, x, 0.45, z + 0.3, 0xf0c419), box(0.1, 0.1, 0.024, x, 0.45, z + 0.301, 0x17181b)];
    const down = tint(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 16).rotateZ(Math.PI / 2).rotateY(0.5).translate(1.55, 0.3, 0.5), 0x24598f);
    return [...one(0, 0), ...one(0.68, 0.08), ...one(0.3, -0.62), ...one(-0.62, -0.3, 0xa8432c), down, cyl(0.75, 0.75, 0.02, 2.2, 0.075, 0.85, 0x6f8f2a, 20)];
  },
  // terra smossa, badile piantato e lanterna
  buca: () => [box(1, 0.03, 1.9, 0, 0.075, 0, 0x2a1d13), ball(0.6, 1.1, 0.05, 0.1, 0x5a4129, 0.62), ball(0.42, 1.15, 0.05, -0.6, 0x4d3722, 0.6), cyl(0.02, 0.02, 1.15, 1.1, 0.85, 0.2, 0x9a7446, 8), box(0.22, 0.28, 0.03, 1.1, 0.36, 0.2, 0x7f868c), cyl(0.09, 0.09, 0.2, -0.75, 0.17, 0.6, 0xffd27a, 10), cyl(0.11, 0.11, 0.04, -0.75, 0.29, 0.6, 0x2a2c30, 10)],
  borsa: () => [tint(new THREE.CapsuleGeometry(0.13, 0.3, 3, 10).rotateX(Math.PI / 2), 0x5a2f1c), box(0.27, 0.03, 0.03, 0, 0.02, 0.1, 0xd8b45a), box(0.02, 0.16, 0.02, 0, 0.19, 0.1, 0x3a1f12), box(0.02, 0.16, 0.02, 0, 0.19, -0.1, 0x3a1f12), box(0.02, 0.02, 0.22, 0, 0.27, 0, 0x3a1f12)],
};
const made = new Map<string, THREE.BufferGeometry>();
export function thing(k: Prop) {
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
