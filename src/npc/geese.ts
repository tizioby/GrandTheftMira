// Oche da riportare nel recinto: scappano da chi si avvicina (così si spingono), stanno in gruppo, le auto veloci le fanno volare via.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint } from '../story/things';
import type { Car } from '../vehicle/car';

type P2 = { x: number; z: number };
interface Goose { x: number; z: number; h: number; v: number; y: number; t: number; /** fuori, nel recinto, volata via */ st: 'out' | 'in' | 'lost'; aim: number; fear: number }
/** raggio del recinto; distanza a cui si spaventano; corsa (Santiago a piedi è più veloce) */
const PEN = 4.2, SCARE = 6, RUN = 3.3;
let geo: THREE.BufferGeometry | null = null, fence: THREE.BufferGeometry | null = null;
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });

function shape() {
  const W = 0xf4f2ec, O = 0xe8862a, ball = (r: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, c: number) => tint(new THREE.SphereGeometry(r, 10, 7).scale(sx, sy, sz).translate(x, y, z), c);
  return mergeGeometries([
    ball(0.2, 0.85, 0.85, 1.5, 0, 0.4, 0, W), tint(new THREE.ConeGeometry(0.1, 0.26, 7).rotateX(-1.95).translate(0, 0.47, -0.36), W),
    ball(0.17, 0.25, 0.7, 1.45, 0.16, 0.42, -0.04, 0xdcd8cc), ball(0.17, 0.25, 0.7, 1.45, -0.16, 0.42, -0.04, 0xdcd8cc),
    tint(new THREE.CylinderGeometry(0.042, 0.07, 0.44, 7).rotateX(0.3).translate(0, 0.68, 0.26), W), ball(0.072, 0.9, 1, 1.25, 0, 0.91, 0.35, W),
    tint(new THREE.ConeGeometry(0.036, 0.13, 6).rotateX(Math.PI / 2).translate(0, 0.895, 0.485), O), ball(0.013, 1, 1, 1, 0.055, 0.93, 0.39, 0x111111), ball(0.013, 1, 1, 1, -0.055, 0.93, 0.39, 0x111111),
    ...[0.075, -0.075].flatMap((x) => [tint(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 5).translate(x, 0.13, 0.02), O), tint(new THREE.BoxGeometry(0.09, 0.02, 0.14).translate(x, 0.012, 0.06), O)]),
  ])!;
}
function rails() {
  const g: THREE.BufferGeometry[] = [], n = 14, a = (i: number) => (i / n) * Math.PI * 2;
  // aperto davanti (verso +z)
  for (let i = 1; i <= n; i++) if (i !== n) { g.push(tint(new THREE.BoxGeometry(0.09, 0.95, 0.09).translate(Math.sin(a(i)) * PEN, 0.47, Math.cos(a(i)) * PEN), 0x7a5a3a)); if (i < n - 1) for (const y of [0.4, 0.8]) { const m = (a(i) + a(i + 1)) / 2, r = PEN * Math.cos(Math.PI / n); g.push(tint(new THREE.BoxGeometry(2 * PEN * Math.sin(Math.PI / n), 0.07, 0.04).rotateY(m).translate(Math.sin(m) * r, y, Math.cos(m) * r), 0x8c6a45)); } }
  return mergeGeometries(g)!;
}

export class Geese {
  readonly root = new THREE.Group();
  readonly list: Goose[];
  private mesh: THREE.InstancedMesh; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private s = new THREE.Vector3(1, 1, 1); private p = new THREE.Vector3();
  get home() { return this.list.filter((g) => g.st === 'in').length; }
  get lost() { return this.list.filter((g) => g.st === 'lost').length; }
  /** `face`: verso l'apertura del recinto */
  constructor(at: [number, number][], private pen: P2, face: number) {
    geo ??= shape(); fence ??= rails();
    this.list = at.map(([x, z], i) => ({ x, z, h: i * 2.1, v: 0, y: 0, t: i * 0.7, st: 'out', aim: i * 2.1, fear: 0 }));
    this.mesh = new THREE.InstancedMesh(geo, mat, at.length); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    const f = new THREE.Mesh(fence, mat); f.position.set(pen.x, 0, pen.z); f.rotation.y = face; f.castShadow = f.receiveShadow = true;
    this.root.add(this.mesh, f); this.update(0, null, []);
  }
  update(dt: number, me: P2 | null, cars: Car[]) {
    const out = this.list.filter((g) => g.st === 'out'); let cx = 0, cz = 0; for (const g of out) { cx += g.x / out.length; cz += g.z / out.length; }
    this.list.forEach((g, i) => {
      g.t += dt;
      const px = this.pen.x - g.x, pz = this.pen.z - g.z, pd = Math.hypot(px, pz) || 1;
      if (g.st === 'lost') { g.y += dt * 3.2; g.x += Math.sin(g.h) * 7 * dt; g.z += Math.cos(g.h) * 7 * dt; }
      else {
        let want = 0;
        const dx = me ? g.x - me.x : 99, dz = me ? g.z - me.z : 99, d = Math.hypot(dx, dz) || 0.1;
        if (g.st === 'in') { if (pd > PEN - 1.1) { g.aim = Math.atan2(px, pz); want = 1.4; } else if (Math.sin(g.t * 0.7 + i) > 0.6) want = 0.5; else if (Math.random() < dt * 0.4) g.aim = Math.random() * 6.28; }
        else {
          if (d < SCARE) g.fear = 0.7; g.fear -= dt;
          if (g.fear > 0) {
            // via da Santiago, un po' verso le altre e un po' verso casa
            const far = Math.hypot(cx - g.x, cz - g.z) || 1, k = far > 3 ? 0.3 : 0;
            g.aim = Math.atan2(dx / d + (k * (cx - g.x)) / far + (0.4 * px) / pd, dz / d + (k * (cz - g.z)) / far + (0.4 * pz) / pd); want = RUN * (d < 3 ? 1.15 : 1);
          } else if (Math.sin(g.t * 0.5 + i * 2) > 0.35) { want = 0.55; if (Math.random() < dt * 0.5) g.aim += (Math.random() - 0.5) * 2; }
          if (pd < PEN + 3.5) { g.aim = Math.atan2(px, pz); want = 2.4; if (pd < PEN - 0.8) g.st = 'in'; }
          // un'auto in arrivo la prende di striscio: vola via
          for (const c of cars) {
            const v = Math.hypot(c.vel.x, c.vel.y); if (v < 3) continue;
            const ox = g.x - c.pos.x, oz = g.z - c.pos.z, s = Math.sin(c.heading), k = Math.cos(c.heading);
            if (Math.abs(ox * s + oz * k) < c.model.L / 2 + 0.2 && Math.abs(ox * k - oz * s) < c.model.W / 2 + 0.15) { g.st = 'lost'; g.t = 0; g.h = Math.atan2(c.vel.x, c.vel.y) + (Math.random() - 0.5); }
          }
        }
        const a = Math.atan2(Math.sin(g.aim - g.h), Math.cos(g.aim - g.h)); g.h += THREE.MathUtils.clamp(a, -6 * dt, 6 * dt); g.v += (want - g.v) * Math.min(1, dt * 6);
        g.x += Math.sin(g.h) * g.v * dt; g.z += Math.cos(g.h) * g.v * dt;
      }
      // camminata dondolante; in volo sbatte
      const w = g.st === 'lost' ? Math.sin(g.t * 26) * 0.5 : Math.sin(g.t * (5 + g.v * 4)) * Math.min(0.16, g.v * 0.09);
      this.e.set(g.st === 'lost' ? -0.5 : g.v > 2 ? 0.14 : 0, g.h, w); this.s.setScalar(g.y > 30 ? 0 : 1);
      this.mesh.setMatrixAt(i, this.m.compose(this.p.set(g.x, g.y, g.z), this.q.setFromEuler(this.e), this.s));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.root.removeFromParent(); this.mesh.dispose(); }
}
