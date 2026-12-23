// Auto con fisica arcade 2D (modello a bicicletta con aderenza laterale).
// Il modello (carrozzeria e ruote) viene da models.ts; le ruote di tutte le auto si disegnano insieme (WheelPool).
import * as THREE from 'three';
import { addLod, shareGeometry, useLod } from '../world/lod';
import type { ChunkManager } from '../world/chunks';
import { resolveCircle } from '../world/collide';
import { carBody, carExtras, carMaterial, carWheel, carWheelFar, rimStyle, wheelSpots, TRACTOR_RIM, type CarModel, type CarLook } from './models';
import { PoliceKit } from './livery';
import { FINISHES, COLORS_RIM, COLORS_STRIPE, HEADS, NEONS, PAINTS, rideHeight, tuning, type Mods } from './mods';

// la berlina arriva a circa 39 m/s (140 km/h); da 0 a 100 km/h in circa 3 secondi
const MAX_FWD = 45; // m/s: la spinta del motore si annulla qui
const MAX_REV = 8;
const ACCEL = 14, BRAKE = 20, DRAG = 0.06, ROLL = 1.2;
/** freno motore quando si lascia il gas */
const ENGINE_BRAKE = 1.6;
/** aderenza laterale (quanto in fretta sparisce lo scivolamento) e accelerazione laterale massima in curva */
const GRIP = 11, GRIP_HANDBRAKE = 1.2, LAT_MAX = 15;

export interface DriveInput { throttle: number; steer: number; handbrake: boolean }

/** ruote di tutte le auto in movimento: un solo InstancedMesh per raggio */
const DEFAULT_RIM = new THREE.Color(0.62, 0.64, 0.67);
let neonTex: THREE.Texture | null = null;
/** alone morbido per il neon sotto l'auto */
function neonTexture() {
  if (neonTex) return neonTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 64, 4, 32, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  return (neonTex = new THREE.CanvasTexture(c));
}

/** carrozzerie con la versione leggera per quando sono lontane */
/** scostamento accettato sfoltendo le carrozzerie (frazione della lunghezza) */
export const FINE = 0.0012;
const bodyLods = new Map<string, THREE.BufferGeometry>();
function bodyLod(model: CarModel, wing: boolean) {
  const key = wing || !model.spec.wing ? model.id : model.id + '-';
  let geo = bodyLods.get(key);
  if (!geo) bodyLods.set(key, (geo = addLod(shareGeometry(carBody(model, wing)), 0.13, 'cb', FINE)));
  return geo;
}

/** raggio delle ruote modello: una sola geometria per disegno di cerchio, ingrandita o rimpicciolita */
const WHEEL_R = 0.34;

export class WheelPool {
  readonly root = new THREE.Group();
  private meshes = new Map<string, THREE.InstancedMesh>();
  private used = new Map<string, number>();
  private mat = carMaterial();
  constructor() { const l = this.mat.userData.look as CarLook; l.rim.setRGB(1, 1, 1); l.rimInst.value = 1; }
  begin() { this.used.clear(); }
  /** ruota con cerchio di disegno style e colore rim: la matrice la porta dal raggio WHEEL_R a quello vero */
  add(m: THREE.Matrix4, style = 0, rim = DEFAULT_RIM, far = false) {
    const key = far ? 'lontana' : `${style}`;
    let mesh = this.meshes.get(key);
    if (!mesh) {
      mesh = new THREE.InstancedMesh(far ? carWheelFar(WHEEL_R) : carWheel(WHEEL_R, style), this.mat, far ? 128 : 48);
      mesh.castShadow = !far; mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count * 3), 3);
      this.meshes.set(key, mesh); this.root.add(mesh);
    }
    const n = this.used.get(key) ?? 0;
    if (n >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(n, m);
    mesh.setColorAt(n, rim);
    this.used.set(key, n + 1);
  }
  end() {
    for (const [r, mesh] of this.meshes) { mesh.count = this.used.get(r) ?? 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; }
  }
}

export class Car {
  private static last = 0;
  /** numero progressivo: decide chi passa quando due si danno la precedenza a vicenda */
  readonly id = ++Car.last;
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  heading = 0;
  readonly vel = new THREE.Vector2(); // x, z
  steer = 0;
  /** velocità di rotazione (rad/s): segue lo sterzo con un attimo di inerzia */
  private yawRate = 0;
  private lastVf = 0;
  private pitch = 0;
  private roll = 0;
  private body: THREE.Mesh;
  private spin = 0;
  private near: number[][] = [];
  private wheels: ReturnType<typeof wheelSpots>;
  private circles: number[];
  private radius: number;
  /** ingombro attuale (rettangolo in pianta) per le collisioni degli altri */
  readonly rect: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  /** posto di guida (coordinate locali dell'auto) */
  readonly seat: THREE.Vector3;
  readonly paint: THREE.Color;
  /** modifiche dell'officina (null = di serie) */
  mods: Mods | null = null;
  /** vernice di fabbrica */
  readonly basePaint: number;
  /** lasciata in corsa: va avanti da sola finché non si ferma */
  coasting = false;
  /** guidata dalla polizia (npc/police.ts) */
  controlled = false;
  /** auto di una missione: non sparisce da lontano */
  keep = false;
  /** spinta e tenuta in più dei piloti (rivali, pattuglie) quando sono rimasti indietro */
  boost = 1;
  /** livrea e lampeggianti delle auto di servizio */
  readonly kit: PoliceKit | null = null;
  /** auto di Santiago (registrata in officina) */
  owned = false;
  private tune = tuning(null);
  private extras: THREE.Mesh | null = null;
  private neon: THREE.Mesh | null = null;
  private rimColor = DEFAULT_RIM;

  constructor(readonly model: CarModel, paint: number) {
    this.paint = new THREE.Color(paint);
    this.basePaint = this.paint.getHex();
    this.body = new THREE.Mesh(bodyLod(model, true), carMaterial(this.paint));
    useLod(this.body, 18);
    this.body.castShadow = true; this.body.receiveShadow = true;
    this.root.add(this.body);
    if (model.police) { this.kit = new PoliceKit(model); this.body.add(this.kit.root); }
    this.wheels = wheelSpots(model);
    if (model.tractor || model.rimPaint) this.rimColor = new THREE.Color(model.rimPaint ?? TRACTOR_RIM);
    this.radius = model.W / 2 - 0.08;
    const off = model.L / 2 - this.radius;
    this.circles = [off, 0, -off];
    this.seat = new THREE.Vector3(...model.seat);
  }

  lights(on: boolean) { ((this.body.material as THREE.Material).userData.look as CarLook).on.value = on ? 1 : 0; }
  place(x: number, z: number, heading: number) {
    this.pos.set(x, 0, z); this.heading = heading; this.vel.set(0, 0); this.yawRate = 0;
    this.sync(0);
  }

  /** spostata da un autista (npc/rides.ts): niente fisica, ma ruote, sterzo e ingombro si aggiornano */
  glide(x: number, z: number, heading: number, v: number, dt: number) {
    this.yawRate = dt > 0 ? (heading - this.heading) / dt : 0;
    this.pos.x = x; this.pos.z = z; this.heading = heading;
    this.vel.set(Math.sin(heading) * v, Math.cos(heading) * v);
    const st = v > 0.5 ? Math.atan((this.yawRate * (this.model.axles[1] - this.model.axles[0])) / v) : 0;
    this.steer += (THREE.MathUtils.clamp(st, -0.6, 0.6) - this.steer) * Math.min(1, dt * 8);
    this.sync(dt);
  }

  get speed() { return this.vel.x * Math.sin(this.heading) + this.vel.y * Math.cos(this.heading); }

  update(dt: number, input: DriveInput | null, world: ChunkManager) {
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = fz, rz = -fx; // lato sinistro (+x locale)
    const grip = this.model.grip * this.tune.grip * (1 + (this.boost - 1) * 0.6);
    let vf = this.vel.x * fx + this.vel.y * fz;
    let vl = this.vel.x * rx + this.vel.y * rz;
    const th = input?.throttle ?? 0;
    const st = input?.steer ?? 0;
    if (this.coasting && Math.abs(this.speed) < 0.5) this.coasting = false;
    const hb = input?.handbrake ?? !(input || this.coasting);
    const t = this.tune, vmax = MAX_FWD * this.model.vmax * t.vmax * this.boost, acc = ACCEL * this.model.power * t.power * this.boost;

    // motore, freno, retromarcia
    const brake = BRAKE * this.model.brake * t.brake;
    if (th > 0) vf += (vf < -0.3 ? brake : acc * (1 - (Math.max(0, vf) / vmax) ** 2)) * th * dt;
    else if (th < 0) vf += (vf > 0.3 ? -brake : -ACCEL * 0.6 * (1 - Math.max(0, -vf) / MAX_REV)) * -th * dt;
    vf -= vf * DRAG * dt + Math.sign(vf) * Math.min(Math.abs(vf), (ROLL + (th === 0 && input ? ENGINE_BRAKE : 0)) * dt);
    if (hb) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (input ? 5 : 12) * dt);

    // sterzo: meno angolo alle alte velocità
    const wb = this.model.axles[1] - this.model.axles[0];
    const sp = Math.abs(vf);
    const maxSteer = (0.6 * this.model.steerK) / (1 + sp / (18 * grip));
    const want = -st * maxSteer;
    // il volante torna dritto più in fretta di quanto si giri
    const back = Math.abs(want) < Math.abs(this.steer) || want * this.steer < 0;
    this.steer += (want - this.steer) * Math.min(1, dt * (back ? 11 : 7));
    // rotazione voluta dallo sterzo, limitata da quanto tengono le gomme (niente curve a gomito a 120 all'ora)
    const drift = hb && !!input && sp > 6;
    let yaw = (vf / wb) * Math.tan(this.steer);
    const lim = (LAT_MAX * grip) / Math.max(sp, 1) * (drift ? 1.9 : 1);
    yaw = THREE.MathUtils.clamp(drift ? yaw * 1.6 : yaw, -lim, lim);
    this.yawRate += (yaw - this.yawRate) * Math.min(1, dt * (drift ? 4 : 10));
    this.heading += this.yawRate * dt;

    // la velocità resta dov'era: girando l'auto, una parte diventa scivolamento laterale che le gomme smorzano
    // (con il freno a mano tengono poco e si va di traverso)
    const vx = fx * vf + rx * vl, vz = fz * vf + rz * vl;
    const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
    const nrx = nfz, nrz = -nfx;
    vf = vx * nfx + vz * nfz;
    vl = (vx * nrx + vz * nrz) * Math.exp(-(drift ? GRIP_HANDBRAKE : GRIP) * grip * dt);
    // di traverso si perde un po' di velocità
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), Math.abs(vl) * 0.25 * dt);
    this.vel.set(nfx * vf + nrx * vl, nfz * vf + nrz * vl);

    // movimento e collisioni con edifici, decorazioni e altre auto (non con sé stessa)
    let x = this.pos.x + this.vel.x * dt, z = this.pos.z + this.vel.y * dt;
    // una ricerca sola che copre tutta l'auto (prima una per cerchio: con 15 auto pesava sull'iPhone)
    const obs = world.obstaclesNear(x, z, 3 + this.circles[0], this.near);
    const own = obs.indexOf(this.rect);
    if (own >= 0) obs.splice(own, 1);
    if (obs.length) for (const off of this.circles) {
      const cx = x + nfx * off, cz = z + nfz * off;
      const r = resolveCircle(cx, cz, this.radius, obs);
      if (r.hit) {
        x += r.x - cx; z += r.z - cz;
        const into = this.vel.x * r.nx + this.vel.y * r.nz;
        if (into < 0) { this.yawRate *= 0.5; this.vel.x -= r.nx * into * 1.35; this.vel.y -= r.nz * into * 1.35; this.vel.multiplyScalar(THREE.MathUtils.clamp(0.68 + this.model.mass / 12000, 0.7, 0.9)); this.hits += -into; }
      }
    }
    // acqua e bordo mappa: muro invisibile
    const B = world.bounds, h = this.model.L / 2 - 0.6;
    let blocked = x < B[0] + 1.5 || x > B[2] - 1.5 || z < B[1] + 1.5 || z > B[3] - 1.5;
    for (const off of [h, -h]) if (!blocked && world.isWater(x + nfx * off, z + nfz * off)) blocked = true;
    if (blocked) { this.vel.multiplyScalar(-0.25); this.yawRate = 0; }
    else { this.pos.x = x; this.pos.z = z; }
    this.sync(dt);
  }
  /** botta presa da un'altra auto */
  shove(vx: number, vz: number, yaw: number) { this.vel.x += vx; this.vel.y += vz; this.yawRate += yaw; }
  /** somma delle velocità d'urto (per i passanti e i danni futuri) */
  hits = 0;

  private sync(dt: number) {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
    this.spin += (this.speed / this.model.r) * dt;
    // la carrozzeria si inclina in curva e si abbassa davanti in frenata
    if (dt > 0) {
      const vf = this.speed, acc = (vf - this.lastVf) / dt;
      this.lastVf = vf;
      const k = Math.min(1, dt * 6);
      this.pitch += (THREE.MathUtils.clamp(-acc * 0.004, -0.035, 0.045) - this.pitch) * k;
      this.roll += (THREE.MathUtils.clamp(vf * this.yawRate * 0.004, -0.06, 0.06) - this.roll) * k;
      this.body.rotation.set(this.pitch, 0, this.roll);
    }
    // ingombro
    const s = Math.sin(this.heading), c = Math.cos(this.heading), hw = this.model.W / 2, hl = this.model.L / 2;
    let k = 0;
    for (const [a, b] of [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]]) { this.rect[k++] = this.pos.x + a * c + b * s; this.rect[k++] = this.pos.z - a * s + b * c; }
  }

  private static m = new THREE.Matrix4();
  private static q = new THREE.Quaternion();
  private static e = new THREE.Euler(0, 0, 0, 'YXZ');
  private static p = new THREE.Vector3();
  private static size = new THREE.Vector3(1, 1, 1);
  /** mette le quattro ruote nel disegno comune */
  drawWheels(pool: WheelPool, far = false) {
    this.root.updateMatrixWorld();
    for (const w of this.wheels) {
      const spin = (this.spin * this.model.r) / w.r;
      Car.e.set(w.x < 0 ? -spin : spin, (w.front ? this.steer : 0) + (w.x < 0 ? Math.PI : 0), 0);
      Car.m.compose(Car.p.set(w.x, w.r, w.z), Car.q.setFromEuler(Car.e), Car.size.set(w.k, w.r / WHEEL_R, w.r / WHEEL_R)).premultiply(this.root.matrixWorld);
      pool.add(Car.m, this.model.tractor ? 5 : rimStyle(this.model, this.mods?.rim), this.rimColor, far);
    }
  }

  /** punto dove scendere: accanto alla portiera del guidatore (o dall'altra parte) */
  exitPoint(side = 1) {
    const lx = Math.cos(this.heading) * side, lz = -Math.sin(this.heading) * side, d = this.model.W / 2 + 0.75;
    return { x: this.pos.x + lx * d, z: this.pos.z + lz * d };
  }

  /** applica le modifiche: colori e materiali, pezzi aggiunti, assetto, neon, fisica */
  applyMods(m: Mods | null) {
    this.mods = m ? { ...m } : null;
    this.tune = tuning(m);
    const look = (this.body.material as THREE.Material).userData.look as CarLook;
    if (this.extras) { this.extras.geometry.dispose(); this.extras.removeFromParent(); this.extras = null; }
    if (this.neon) { (this.neon.material as THREE.Material).dispose(); this.neon.geometry.dispose(); this.neon.removeFromParent(); this.neon = null; }
    this.body.position.y = rideHeight(m);
    this.body.geometry = bodyLod(this.model, !m?.spoiler); // l'alettone comprato prende il posto di quello di serie
    this.rimColor = this.model.rimPaint && !m?.rimColor ? new THREE.Color(this.model.rimPaint) : m ? new THREE.Color(COLORS_RIM[m.rimColor].c) : DEFAULT_RIM;
    look.rim.copy(this.rimColor);
    this.paint.setHex(m ? PAINTS[m.paint]?.c ?? this.basePaint : this.basePaint);
    if (!m) { look.finish.set(0.32, 0.35); look.stripe.w = 0; look.tint.value = 0.45; look.head.setRGB(0.25, 0.25, 0.22); return; }
    const fin = FINISHES[m.finish];
    look.finish.set(fin.r, fin.m);
    look.stripe.set(...new THREE.Color(COLORS_STRIPE[m.stripeColor].c).toArray() as [number, number, number], [0, 0.07, 0.16][m.stripe]);
    look.tint.value = [0.45, 0.7, 0.88, 1][m.tint];
    look.head.setRGB(...(HEADS[m.head].c as [number, number, number]));
    const ex = carExtras(this.model, m.spoiler, m.skirts > 0);
    if (ex) { this.extras = new THREE.Mesh(ex, this.body.material); this.extras.castShadow = true; this.body.add(this.extras); }
    if (m.neon) {
      this.neon = new THREE.Mesh(new THREE.PlaneGeometry(this.model.W + 1.2, this.model.L + 1.4).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: neonTexture(), color: NEONS[m.neon].c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.neon.position.y = 0.04; this.neon.renderOrder = 1;
      this.root.add(this.neon);
    }
  }

  dispose() { (this.body.material as THREE.Material).dispose(); this.neon?.geometry.dispose(); this.root.removeFromParent(); }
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
  let s = 0, u = Math.min(v, 100 / 3.6); // chi non arriva a 100 frena dalla sua velocità massima
  while (u > 0) { u -= (BRAKE * m.brake + u * DRAG + ROLL) * dt; s += Math.max(0, u) * dt; }
  return { top: Math.round(v * 3.6), t100: t100 || null, stop: Math.round(s), handling: m.grip * m.steerK, mass: m.mass };
}
