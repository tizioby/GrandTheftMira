// Santiago: personaggio in terza persona (modello provvisorio: manichino Quaternius, CC0).
// Cammina, corre, scatta, nuota; collide con gli edifici e resta dentro la mappa.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Input } from '../input';
import type { Collider } from '../world/collide';
import { resolveCircle } from '../world/collide';
import { Wardrobe } from './outfit';
import { photoFace } from './face';
import { pointBone } from './bones';

const WALK = 1.7, JOG = 3.6, SPRINT = 6.0, SWIM = 1.6, SWIM_FAST = 2.6;
const GRAVITY = 16, JUMP_V = 5.2;
/** pugni (Universal Animation Library): jab sinistro e diretto destro, accelerati; il colpo arriva quando il braccio è teso */
const PUNCHES = {
  left: { clip: 'Punch_Jab', from: 0.05, speed: 1.7, hit: 0.21 },
  right: { clip: 'Punch_Cross', from: 0.12, speed: 1.7, hit: 0.25 },
} as const;
const RADIUS = 0.35;
const SWIM_DEPTH = 0.95; // quanto il corpo sta sotto il pelo dell'acqua

type Anim = 'Idle_Loop' | 'Walk_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop' | 'Swim_Fwd_Loop' | 'Swim_Idle_Loop' | 'Driving_Loop' | 'Jump_Loop';
type Shot = 'Punch_Jab' | 'Punch_Cross' | 'Jump_Start' | 'Jump_Land' | 'Roll';

export class Santiago {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  heading = 0;
  speed = 0;
  swimming = false;
  /** vita e stamina, 0..100 */
  health = 100;
  stamina = 100;
  /** stamina finita: niente scatto finché non risale al 30% */
  tired = false;
  private restTime = 0;
  readonly wardrobe = new Wardrobe();
  private mixer!: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current?: THREE.AnimationAction;
  private near: number[][] = [];
  /** soldi in tasca (restano salvati) */
  money = Number(localStorage.getItem('gtm-money')) || 0;
  addMoney(n: number) { this.money += n; localStorage.setItem('gtm-money', String(this.money)); }
  /** in mira: direzione in cui punta l'arma (null = braccia libere) */
  aimDir: THREE.Vector3 | null = null;
  /** mano destra alla bocca (0..1: mangiare, bere, fumare) */
  useArm = 0;
  /** secondi in cui lo scatto non consuma stamina (caffè) */
  boost = 0;
  /** testa (per il fumo) */
  head!: THREE.Object3D;
  /** salto: velocità verticale, in aria */
  private vy = 0;
  airborne = false;
  /** ultimo pugno col sinistro (si alternano) */
  private punchLeft = false;
  /** ossa delle braccia: braccio, avambraccio, mano (destra poi sinistra) */
  private arms: THREE.Object3D[] = [];
  /** mano destra (per l'arma) */
  hand!: THREE.Object3D;

  async load() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(import.meta.env.BASE_URL + 'assets/models/santiago.glb');
    const model = gltf.scene;
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.frustumCulled = false;
      }
    });
    // volto: la foto proiettata da davanti; poi capelli e vestiti
    photoFace(model, import.meta.env.BASE_URL + 'assets/tex/santiago_volto.jpg');
    await this.wardrobe.init(model, import.meta.env.BASE_URL + 'assets/models/hair.glb');
    this.root.add(model);
    this.arms = ['upperarm_r', 'lowerarm_r', 'hand_r', 'upperarm_l', 'lowerarm_l', 'hand_l'].map((n) => model.getObjectByName(n)!);
    this.hand = this.arms[2];
    this.head = model.getObjectByName('Head')!;
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) this.actions.set(clip.name, this.mixer.clipAction(clip));
    this.play('Idle_Loop');
  }

  /** secondi in cui un'animazione singola (pugno, salto, capriola) non va interrotta dalla camminata */
  private lock = 0;
  /** force: da fuori (salire in auto, risveglio) interrompe pugni e salti */
  play(name: Anim, fade = 0.2, timeScale = 1, force = false) {
    const a = this.actions.get(name);
    if (!a || (this.lock > 0 && !force)) return;
    if (force) { this.lock = 0; this.punchT = -1; }
    a.timeScale = timeScale;
    if (a === this.current) return;
    a.reset().fadeIn(fade).play();
    this.current?.fadeOut(fade);
    this.current = a;
  }
  /** animazione da fare una volta, da `from` secondi in poi; blocca la camminata per `lock` secondi (di norma fino alla fine) */
  private shot(name: Shot, from: number, timeScale: number, fade = 0.08, lock?: number) {
    const a = this.actions.get(name);
    if (!a) return;
    a.reset().setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.time = from; a.timeScale = timeScale;
    a.fadeIn(fade).play();
    if (this.current && this.current !== a) this.current.fadeOut(fade);
    this.current = a;
    this.lock = lock ?? (a.getClip().duration - from) / timeScale - 0.06;
  }

  place(x: number, z: number, heading = 0) {
    this.pos.set(x, 0, z);
    this.heading = heading;
    this.sync();
  }

  /** movimento a piedi o a nuoto, relativo alla direzione della telecamera */
  /** aimYaw: in mira guarda sempre lì e si sposta di lato senza girarsi */
  update(dt: number, input: Input, camYaw: number, world: Collider, aimYaw: number | null = null) {
    this.lock = Math.max(0, this.lock - dt);
    if (this.tumbleT >= 0) { this.tumble(dt, world); return; }
    const mx = input.move.x, my = input.move.y;
    const mag = Math.min(1, Math.hypot(mx, my));
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    let wx = rx * mx + fx * my, wz = rz * mx + fz * my;
    const wl = Math.hypot(wx, wz);
    if (wl > 1e-3) { wx /= wl; wz /= wl; }

    // scatto e nuoto veloce consumano stamina; si ricarica dopo un attimo di riposo
    const sprinting = input.run && mag > 0.08 && !this.tired;
    if (sprinting) { if (this.boost <= 0) this.stamina = Math.max(0, this.stamina - dt * (this.swimming ? 14 : 11)); this.restTime = 0; }
    else { this.restTime += dt; if (this.restTime > 0.8) this.stamina = Math.min(100, this.stamina + dt * (mag > 0.08 ? 9 : 16)); }
    if (this.stamina <= 0) this.tired = true;
    if (this.tired && this.stamina >= 30) this.tired = false;

    let target = 0;
    if (mag > 0.08) {
      if (this.swimming) target = sprinting ? SWIM_FAST : SWIM;
      else if (sprinting) target = SPRINT;
      else target = input.touch ? (mag > 0.75 ? JOG : WALK) : WALK;
      if (aimYaw !== null && !this.swimming) target = WALK * Math.min(1, mag * 1.3);
    }
    if (this.punchT >= 0) target *= 0.25; // tirando un pugno quasi si ferma
    this.speed += (target - this.speed) * Math.min(1, dt * 8);
    // direzione del passo: in mira può essere diversa da quella in cui guarda
    let mdx = Math.sin(this.heading), mdz = Math.cos(this.heading);
    if (aimYaw !== null && !this.swimming) {
      let d = aimYaw - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 14);
      if (wl > 1e-3 && mag > 0.08) { mdx = wx; mdz = wz; this.strafe.set(wx, wz); } else { mdx = this.strafe.x; mdz = this.strafe.y; }
    } else if (wl > 1e-3 && mag > 0.08) {
      const want = Math.atan2(wx, wz);
      let d = want - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 10);
      mdx = Math.sin(this.heading); mdz = Math.cos(this.heading);
    }
    let nx = this.pos.x + mdx * this.speed * dt;
    let nz = this.pos.z + mdz * this.speed * dt;

    // edifici
    const r = resolveCircle(nx, nz, RADIUS, world.obstaclesNear(nx, nz, 2, this.near));
    nx = r.x; nz = r.z;
    // bordo della mappa (muro invisibile)
    const B = world.bounds;
    nx = THREE.MathUtils.clamp(nx, B[0] + 0.5, B[2] - 0.5); nz = THREE.MathUtils.clamp(nz, B[1] + 0.5, B[3] - 0.5);
    this.pos.x = nx; this.pos.z = nz;

    // acqua: nuoto
    const water = world.isWater(nx, nz);
    this.swimming = water;
    const groundY = water ? world.waterLevel - SWIM_DEPTH : 0;
    if (this.airborne) {
      // salto: parabola, si atterra a terra o in acqua
      this.pos.y += this.vy * dt; this.vy -= GRAVITY * dt;
      if (this.pos.y <= groundY && this.vy < 0) {
        this.airborne = false; this.pos.y = groundY;
        // atterraggio: si piega sulle gambe; correndo riparte subito
        if (!water) this.shot('Jump_Land', 0.06, 1.8, 0.05, target > 0 ? 0.18 : undefined);
      }
    } else {
      // si cade in acqua con la gravità, si risale sull'argine subito
      if (groundY < this.pos.y) this.pos.y = Math.max(groundY, this.pos.y - dt * 6);
      else this.pos.y = groundY;
      if (water) this.pos.y = groundY + Math.sin(performance.now() / 600) * 0.04;
    }

    // animazioni
    if (this.airborne) this.play('Jump_Loop', 0.15);
    else if (this.swimming) this.play(this.speed > 0.3 ? 'Swim_Fwd_Loop' : 'Swim_Idle_Loop', 0.3, this.speed > 0.3 ? this.speed / SWIM : 1);
    else if (this.speed < 0.25) this.play('Idle_Loop');
    else if (this.speed < 2.6) this.play('Walk_Loop', 0.2, this.speed / WALK * 0.9);
    else if (this.speed < 4.8) this.play('Jog_Fwd_Loop', 0.2, this.speed / JOG);
    else this.play('Sprint_Loop', 0.2, this.speed / SPRINT);
    this.mixer.update(dt);
    this.sync();
    this.pose();
    if (this.punchT >= 0) this.punchTick(dt);
  }
  private strafe = new THREE.Vector2();

  /** salta (non in acqua e non già in aria); spende un po' di stamina */
  jump() {
    if (this.airborne || this.swimming || this.dead || this.tumbleT >= 0) return false;
    this.airborne = true; this.vy = JUMP_V;
    this.shot('Jump_Start', 0.09, 1.25, 0.06);
    this.stamina = Math.max(0, this.stamina - 6);
    return true;
  }
  /** tira un pugno (alterna jab sinistro e diretto destro; right: sempre il destro, per il coltello); vero se è partito */
  punch(right = false) {
    if (this.punchT >= 0 && this.punchT < this.punchLen * 0.7) return false;
    if (this.airborne || this.swimming || this.tumbleT >= 0) return false;
    this.punchLeft = !right && !this.punchLeft;
    const p = this.punchLeft ? PUNCHES.left : PUNCHES.right;
    this.shot(p.clip, p.from, p.speed, 0.06);
    this.punchT = 0;
    this.punchLen = this.lock;
    this.punchAt = (p.hit - p.from) / p.speed;
    return true;
  }
  get punching() { return this.punchT >= 0; }
  /** il colpo arriva quando il braccio è teso: main controlla chi c'è davanti */
  get punchHit() { return this.punchT >= this.punchAt && this.punchT - this.lastDt < this.punchAt; }
  private punchT = -1;
  private punchLen = 0;
  private punchAt = 0;
  private lastDt = 0;
  private punchTick(dt: number) {
    this.lastDt = dt;
    this.punchT += dt;
    if (this.punchT > this.punchLen) this.punchT = -1;
  }

  /** braccia tese verso il bersaglio, la sinistra regge l'arma */
  private pose() {
    const d = this.aimDir;
    const right = new THREE.Vector3(-Math.cos(this.heading), 0, Math.sin(this.heading));
    const [ur, lr, hr, ul, ll, hl] = this.arms;
    if (!d && this.useArm > 0.01) {
      // gomito avanti e in basso, mano davanti alla bocca
      this.root.updateMatrixWorld(true);
      const fwd = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
      pointBone(ur, lr, fwd.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, -0.7, 0)).addScaledVector(right, 0.12).normalize(), this.useArm);
      pointBone(lr, hr, new THREE.Vector3(0, 1, 0).addScaledVector(fwd, 0.22).addScaledVector(right, -0.5).normalize(), this.useArm);
      return;
    }
    if (!d) return;
    this.root.updateMatrixWorld(true);
    pointBone(ur, lr, d);
    pointBone(lr, hr, d);
    pointBone(ul, ll, d.clone().addScaledVector(right, 0.9).normalize());
    pointBone(ll, hl, d.clone().addScaledVector(right, 0.55).normalize());
  }

  /** solo animazione (es. seduto in auto); intanto la stamina si ricarica */
  animate(dt: number) { this.mixer.update(dt); this.stamina = Math.min(100, this.stamina + dt * 16); if (this.stamina >= 30) this.tired = false; }

  // ---------- lancio fuori dall'auto in corsa ----------
  /** tempo dall'inizio del lancio (-1 = in piedi) */
  tumbleT = -1;
  private tumbleV = new THREE.Vector2();
  private tumbleLen = 0;
  /** si butta fuori dall'auto: si tuffa, fa la capriola scivolando nella direzione dell'auto e si rialza */
  bail(x: number, z: number, vx: number, vz: number) {
    this.pos.set(x, 0, z);
    this.tumbleV.set(vx, vz);
    this.heading = Math.atan2(vx, vz);
    this.speed = 0; this.airborne = false; this.punchT = -1;
    this.lock = 0;
    this.shot('Roll', 0.1, 1.05, 0.05);
    this.tumbleLen = this.lock;
    this.tumbleT = 0;
    this.sync();
  }
  private tumble(dt: number, world: Collider) {
    const t = (this.tumbleT += dt);
    // nel tuffo vola quasi alla velocità dell'auto, rotolando frena, rialzandosi si ferma
    const k = Math.exp(-(t < 0.35 ? 0.8 : t < 0.75 ? 2.5 : 7) * dt);
    this.tumbleV.multiplyScalar(k);
    const r = resolveCircle(this.pos.x + this.tumbleV.x * dt, this.pos.z + this.tumbleV.y * dt, RADIUS, world.obstaclesNear(this.pos.x, this.pos.z, 2, this.near));
    if (r.hit) this.tumbleV.multiplyScalar(0.3);
    const B = world.bounds;
    this.pos.x = THREE.MathUtils.clamp(r.x, B[0] + 0.5, B[2] - 0.5); this.pos.z = THREE.MathUtils.clamp(r.z, B[1] + 0.5, B[3] - 0.5);
    this.sync();
    this.mixer.update(dt);
    if (t >= this.tumbleLen) { this.tumbleT = -1; this.lock = 0; }
  }

  /** danni: incidenti, investimenti, annegamento */
  damage(n: number) { this.health = Math.max(0, this.health - n); }
  /** morto: a terra, finché non si risveglia a casa */
  dead = false;

  sync() {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
  }
}
