// Auto con fisica arcade 2D (modello a bicicletta con aderenza laterale).
// Il modello (carrozzeria e ruote) viene da models.ts; le ruote di tutte le auto si disegnano insieme (WheelPool).
import * as THREE from 'three';
import type { ChunkManager } from '../world/chunks';
import { resolveCircle } from '../world/collide';
import { carBody, carMaterial, carWheel, wheelSpots, type CarModel } from './models';

// la berlina arriva a circa 39 m/s (140 km/h); da 0 a 100 km/h in circa 3 secondi
const MAX_FWD = 45; // m/s: la spinta del motore si annulla qui
const MAX_REV = 8;
const ACCEL = 14, BRAKE = 20, DRAG = 0.06, ROLL = 1.2;
const GRIP = 9, GRIP_HANDBRAKE = 1.4;

export interface DriveInput { throttle: number; steer: number; handbrake: boolean }

/** ruote di tutte le auto in movimento: un solo InstancedMesh per raggio */
export class WheelPool {
  readonly root = new THREE.Group();
  private meshes = new Map<number, THREE.InstancedMesh>();
  private used = new Map<number, number>();
  private mat = carMaterial();
  begin() { this.used.clear(); }
  add(r: number, m: THREE.Matrix4) {
    let mesh = this.meshes.get(r);
    if (!mesh) {
      mesh = new THREE.InstancedMesh(carWheel(r), this.mat, 96);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.meshes.set(r, mesh); this.root.add(mesh);
    }
    const n = this.used.get(r) ?? 0;
    if (n >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(n, m);
    this.used.set(r, n + 1);
  }
  end() {
    for (const [r, mesh] of this.meshes) { mesh.count = this.used.get(r) ?? 0; mesh.instanceMatrix.needsUpdate = true; }
  }
}

export class Car {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  heading = 0;
  readonly vel = new THREE.Vector2(); // x, z
  steer = 0;
  private body: THREE.Mesh;
  private spin = 0;
  private near: number[][] = [];
  private wheels: { x: number; z: number; front: boolean }[];
  private circles: number[];
  private radius: number;
  /** ingombro attuale (rettangolo in pianta) per le collisioni degli altri */
  readonly rect: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  /** posto di guida (coordinate locali dell'auto) */
  readonly seat: THREE.Vector3;
  readonly paint: THREE.Color;

  constructor(readonly model: CarModel, paint: number) {
    this.paint = new THREE.Color(paint);
    this.body = new THREE.Mesh(carBody(model), carMaterial(this.paint));
    this.body.castShadow = true; this.body.receiveShadow = true;
    this.root.add(this.body);
    this.wheels = wheelSpots(model);
    this.radius = model.W / 2 - 0.08;
    const off = model.L / 2 - this.radius;
    this.circles = [off, 0, -off];
    this.seat = new THREE.Vector3(...model.seat);
  }

  place(x: number, z: number, heading: number) {
    this.pos.set(x, 0, z); this.heading = heading; this.vel.set(0, 0);
    this.sync(0);
  }

  get speed() { return this.vel.x * Math.sin(this.heading) + this.vel.y * Math.cos(this.heading); }

  update(dt: number, input: DriveInput | null, world: ChunkManager) {
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = fz, rz = -fx; // lato sinistro (+x locale)
    let vf = this.vel.x * fx + this.vel.y * fz;
    let vl = this.vel.x * rx + this.vel.y * rz;
    const th = input?.throttle ?? 0;
    const st = input?.steer ?? 0;
    const hb = input?.handbrake ?? !input;
    const vmax = MAX_FWD * this.model.vmax, acc = ACCEL * this.model.power;

    // motore, freno, retromarcia
    const brake = BRAKE * this.model.brake;
    if (th > 0) vf += (vf < -0.3 ? brake : acc * (1 - (Math.max(0, vf) / vmax) ** 2)) * th * dt;
    else if (th < 0) vf += (vf > 0.3 ? -brake : -ACCEL * 0.6 * (1 - Math.max(0, -vf) / MAX_REV)) * -th * dt;
    vf -= vf * DRAG * dt + Math.sign(vf) * Math.min(Math.abs(vf), ROLL * dt);
    if (hb) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (input ? 5 : 12) * dt);

    // sterzo: meno angolo alle alte velocità
    const wb = this.model.axles[1] - this.model.axles[0];
    const maxSteer = (0.62 * this.model.steerK) / (1 + Math.abs(vf) / (14 * this.model.grip));
    this.steer += (-st * maxSteer - this.steer) * Math.min(1, dt * 7);
    this.heading += (vf / wb) * Math.tan(this.steer) * dt;

    // aderenza laterale (con il freno a mano si scivola)
    vl *= Math.exp(-(hb && input ? GRIP_HANDBRAKE : GRIP) * this.model.grip * dt);
    const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
    const nrx = nfz, nrz = -nfx;
    this.vel.set(nfx * vf + nrx * vl, nfz * vf + nrz * vl);

    // movimento e collisioni con edifici, decorazioni e altre auto (non con sé stessa)
    let x = this.pos.x + this.vel.x * dt, z = this.pos.z + this.vel.y * dt;
    for (const off of this.circles) {
      const cx = x + nfx * off, cz = z + nfz * off;
      const obs = world.obstaclesNear(cx, cz, 3, this.near);
      const own = obs.indexOf(this.rect);
      if (own >= 0) obs.splice(own, 1);
      const r = resolveCircle(cx, cz, this.radius, obs);
      if (r.hit) {
        x += r.x - cx; z += r.z - cz;
        const into = this.vel.x * r.nx + this.vel.y * r.nz;
        if (into < 0) { this.vel.x -= r.nx * into * 1.35; this.vel.y -= r.nz * into * 1.35; this.vel.multiplyScalar(THREE.MathUtils.clamp(0.68 + this.model.mass / 12000, 0.7, 0.9)); this.hits += -into; }
      }
    }
    // acqua e bordo mappa: muro invisibile
    const B = world.bounds, h = this.model.L / 2 - 0.6;
    let blocked = x < B[0] + 1.5 || x > B[2] - 1.5 || z < B[1] + 1.5 || z > B[3] - 1.5;
    for (const off of [h, -h]) if (!blocked && world.isWater(x + nfx * off, z + nfz * off)) blocked = true;
    if (blocked) { this.vel.multiplyScalar(-0.25); }
    else { this.pos.x = x; this.pos.z = z; }
    this.sync(dt);
  }
  /** somma delle velocità d'urto (per i passanti e i danni futuri) */
  hits = 0;

  private sync(dt: number) {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
    this.spin += (this.speed / this.model.r) * dt;
    // leggero rollio della carrozzeria
    const lat = this.vel.x * Math.cos(this.heading) - this.vel.y * Math.sin(this.heading);
    this.body.rotation.z = THREE.MathUtils.clamp(-lat * this.steer * 0.02, -0.05, 0.05);
    // ingombro
    const s = Math.sin(this.heading), c = Math.cos(this.heading), hw = this.model.W / 2, hl = this.model.L / 2;
    let k = 0;
    for (const [a, b] of [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]]) { this.rect[k++] = this.pos.x + a * c + b * s; this.rect[k++] = this.pos.z - a * s + b * c; }
  }

  private static m = new THREE.Matrix4();
  private static q = new THREE.Quaternion();
  private static e = new THREE.Euler(0, 0, 0, 'YXZ');
  private static p = new THREE.Vector3();
  private static one = new THREE.Vector3(1, 1, 1);
  /** mette le quattro ruote nel disegno comune */
  drawWheels(pool: WheelPool) {
    this.root.updateMatrixWorld();
    for (const w of this.wheels) {
      Car.e.set(w.x < 0 ? -this.spin : this.spin, (w.front ? this.steer : 0) + (w.x < 0 ? Math.PI : 0), 0);
      Car.m.compose(Car.p.set(w.x, this.model.r, w.z), Car.q.setFromEuler(Car.e), Car.one).premultiply(this.root.matrixWorld);
      pool.add(this.model.r, Car.m);
    }
  }

  /** punto dove scendere: accanto alla portiera del guidatore (o dall'altra parte) */
  exitPoint(side = 1) {
    const lx = Math.cos(this.heading) * side, lz = -Math.sin(this.heading) * side, d = this.model.W / 2 + 0.75;
    return { x: this.pos.x + lx * d, z: this.pos.z + lz * d };
  }

  dispose() { (this.body.material as THREE.Material).dispose(); this.root.removeFromParent(); }
}

/** dati del modello misurati con la stessa fisica: velocità massima, da 0 a 100, frenata da 100 a 0 */
export function carSpecs(m: CarModel) {
  const dt = 1 / 120, vmax = MAX_FWD * m.vmax, acc = ACCEL * m.power;
  let v = 0, t = 0, t100 = 0;
  while (t < 60) {
    const before = v;
    v += acc * (1 - (v / vmax) ** 2) * dt;
    v -= v * DRAG * dt + ROLL * dt;
    t += dt;
    if (!t100 && v >= 100 / 3.6) t100 = t;
    if (Math.abs(v - before) < 1e-5) break;
  }
  let s = 0, u = 100 / 3.6;
  while (u > 0) { u -= (BRAKE * m.brake + u * DRAG + ROLL) * dt; s += Math.max(0, u) * dt; }
  return { top: Math.round(v * 3.6), t100: t100 || null, stop: Math.round(s), handling: m.grip * m.steerK, mass: m.mass };
}
