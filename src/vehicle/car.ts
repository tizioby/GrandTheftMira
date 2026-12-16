// Auto con fisica arcade 2D (modello a bicicletta con aderenza laterale).
// Modello provvisorio: Kenney Car Kit "sedan" (CC0), scalato a dimensioni reali.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { ChunkManager } from '../world/chunks';
import { resolveCircle } from '../world/collide';

const SCALE = 1.75;
const WHEELBASE = 1.32 * SCALE;
const WHEEL_R = 0.3 * SCALE;
// in piano arriva a circa 39 m/s (140 km/h); da 0 a 100 km/h in circa 3 secondi
const MAX_FWD = 45; // m/s: la spinta del motore si annulla qui
const MAX_REV = 8;
const ACCEL = 14, BRAKE = 20, DRAG = 0.06, ROLL = 1.2;
const GRIP = 9, GRIP_HANDBRAKE = 1.4;
const CIRCLES = [1.25, 0, -1.25]; // centri dei cerchi di collisione lungo l'asse
const CAR_R = 0.92;

export interface DriveInput { throttle: number; steer: number; handbrake: boolean }

export class Car {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  heading = 0;
  readonly vel = new THREE.Vector2(); // x, z
  steer = 0;
  private body!: THREE.Object3D;
  private wheels: { node: THREE.Object3D; front: boolean }[] = [];
  private spin = 0;
  private near: number[][] = [];
  /** posto di guida (coordinate locali dell'auto) */
  readonly seat = new THREE.Vector3(0.36, 0.25, -0.15);

  async load() {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + 'assets/models/sedan.glb');
    const model = gltf.scene;
    model.scale.setScalar(SCALE);
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true; o.receiveShadow = true;
        const m = o.material as THREE.MeshStandardMaterial;
        m.roughness = 0.45; m.metalness = 0.15;
      }
      if (o.name.startsWith('wheel-')) this.wheels.push({ node: o, front: o.name.includes('front') });
      if (o.name === 'body') this.body = o;
    });
    this.root.add(model);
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

    // motore, freno, retromarcia
    if (th > 0) vf += (vf < -0.3 ? BRAKE : ACCEL * (1 - (Math.max(0, vf) / MAX_FWD) ** 2)) * th * dt;
    else if (th < 0) vf += (vf > 0.3 ? -BRAKE : -ACCEL * 0.6 * (1 - Math.max(0, -vf) / MAX_REV)) * -th * dt;
    vf -= vf * DRAG * dt + Math.sign(vf) * Math.min(Math.abs(vf), ROLL * dt);
    if (hb) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (input ? 5 : 12) * dt);

    // sterzo: meno angolo alle alte velocità
    const maxSteer = 0.62 / (1 + Math.abs(vf) / 14);
    this.steer += (-st * maxSteer - this.steer) * Math.min(1, dt * 7);
    this.heading += (vf / WHEELBASE) * Math.tan(this.steer) * dt;

    // aderenza laterale (con il freno a mano si scivola)
    vl *= Math.exp(-(hb && input ? GRIP_HANDBRAKE : GRIP) * dt);
    const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
    const nrx = nfz, nrz = -nfx;
    this.vel.set(nfx * vf + nrx * vl, nfz * vf + nrz * vl);

    // movimento e collisioni con gli edifici
    let x = this.pos.x + this.vel.x * dt, z = this.pos.z + this.vel.y * dt;
    for (const off of CIRCLES) {
      const cx = x + nfx * off, cz = z + nfz * off;
      const r = resolveCircle(cx, cz, CAR_R, world.obstaclesNear(cx, cz, 3, this.near));
      if (r.hit) {
        x += r.x - cx; z += r.z - cz;
        const into = this.vel.x * r.nx + this.vel.y * r.nz;
        if (into < 0) { this.vel.x -= r.nx * into * 1.35; this.vel.y -= r.nz * into * 1.35; this.vel.multiplyScalar(0.8); }
      }
    }
    // acqua e bordo mappa: muro invisibile
    const B = world.bounds;
    let blocked = x < B[0] + 1.5 || x > B[2] - 1.5 || z < B[1] + 1.5 || z > B[3] - 1.5;
    for (const off of [1.6, -1.6]) if (!blocked && world.isWater(x + nfx * off, z + nfz * off)) blocked = true;
    if (blocked) { this.vel.multiplyScalar(-0.25); }
    else { this.pos.x = x; this.pos.z = z; }
    this.sync(dt);
  }

  private sync(dt: number) {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
    const vf = this.speed;
    this.spin += (vf / WHEEL_R) * dt;
    for (const w of this.wheels) {
      w.node.rotation.set(this.spin, w.front ? this.steer : 0, 0, 'YXZ');
    }
    // leggero beccheggio e rollio della carrozzeria
    if (this.body) {
      const lat = this.vel.x * Math.cos(this.heading) - this.vel.y * Math.sin(this.heading);
      this.body.rotation.z = THREE.MathUtils.clamp(-lat * this.steer * 0.02, -0.05, 0.05);
    }
  }

  /** punto dove scendere: accanto alla portiera del guidatore */
  exitPoint() {
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading);
    return { x: this.pos.x + lx * 1.9, z: this.pos.z + lz * 1.9 };
  }
}
