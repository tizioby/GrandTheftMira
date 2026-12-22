// Santiago: personaggio in terza persona (modello provvisorio: manichino Quaternius, CC0).
// Cammina, corre, scatta, nuota; collide con gli edifici e resta dentro la mappa.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Input } from '../input';
import type { Collider } from '../world/collide';
import { resolveCircle, segmentHitsPoly } from '../world/collide';
import { pointInPoly } from '../world/geo';
import { Wardrobe } from './outfit';
import { photoFace } from './face';
import { pointBone, racketSwing } from './bones';

const WALK = 1.7, JOG = 3.6, SPRINT = 6.0, SWIM = 1.6, SWIM_FAST = 2.6, CROUCH = 1.55, CROUCH_FAST = 2.1;
/** ostacoli che si scavalcano: altezza da, a, e spessore massimo */
const VAULT = [0.3, 1.3], VAULT_DEEP = 2.3;
const GRAVITY = 16, JUMP_V = 5.2;
/** pugni (Universal Animation Library): jab sinistro e diretto destro, accelerati; il colpo arriva quando il braccio è teso */
const PUNCHES = {
  left: { clip: 'Punch_Jab', from: 0.05, speed: 1.7, hit: 0.21 },
  right: { clip: 'Punch_Cross', from: 0.12, speed: 1.7, hit: 0.25 },
} as const;
const RADIUS = 0.35;
const SWIM_DEPTH = 0.95; // quanto il corpo sta sotto il pelo dell'acqua

type Anim = 'Sitting_Idle_Loop' | 'Idle_Loop' | 'Walk_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop' | 'Swim_Fwd_Loop' | 'Swim_Idle_Loop' | 'Driving_Loop' | 'Jump_Loop' | 'Crouch_Idle_Loop' | 'Crouch_Fwd_Loop';
type Shot = 'Sitting_Exit' | 'Punch_Jab' | 'Punch_Cross' | 'Jump_Start' | 'Jump_Land' | 'Roll';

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
  addMoney(n: number, why = 'Contanti') { this.money += n; localStorage.setItem('gtm-money', String(this.money)); this.onMoney(n, why); }
  /** movimento di soldi (li annota la banca) */
  onMoney: (n: number, why: string) => void = () => {};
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
    this.legs = ['thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'].map((n) => model.getObjectByName(n)!);
    this.pelvis = model.getObjectByName('pelvis')!;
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
    if (force) { this.lock = 0; this.punchT = -1; this.crouching = false; this.over = null; }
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

  /** quota del pavimento sotto i piedi (0 all'aperto) */
  floor = 0;
  place(x: number, z: number, heading = 0, y = 0) {
    this.pos.set(x, y, z); this.floor = y; this.over = null;
    this.heading = heading;
    this.sync();
  }

  /** movimento a piedi o a nuoto, relativo alla direzione della telecamera */
  /** aimYaw: in mira guarda sempre lì e si sposta di lato senza girarsi */
  update(dt: number, input: Input, camYaw: number, world: Collider, aimYaw: number | null = null) {
    this.lock = Math.max(0, this.lock - dt);
    if (this.tumbleT >= 0) { this.tumble(dt, world); return; }
    if (this.over) { this.vaulting(dt); return; }
    const mx = input.move.x, my = input.move.y;
    const mag = Math.min(1, Math.hypot(mx, my));
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    let wx = rx * mx + fx * my, wz = rz * mx + fz * my;
    const wl = Math.hypot(wx, wz);
    if (wl > 1e-3) { wx /= wl; wz /= wl; }

    // scatto e nuoto veloce consumano stamina; si ricarica dopo un attimo di riposo
    const sprinting = input.run && mag > 0.08 && !this.tired;
    if (sprinting || this.swimming) this.crouching = false; // scattando ci si rialza
    if (sprinting) { if (this.boost <= 0) this.stamina = Math.max(0, this.stamina - dt * (this.swimming ? 14 : 11)); this.restTime = 0; }
    else { this.restTime += dt; if (this.restTime > 0.8) this.stamina = Math.min(100, this.stamina + dt * (mag > 0.08 ? 9 : 16)); }
    if (this.stamina <= 0) this.tired = true;
    if (this.tired && this.stamina >= 30) this.tired = false;

    let target = 0;
    if (mag > 0.08) {
      if (this.swimming) target = sprinting ? SWIM_FAST : SWIM;
      else if (sprinting) target = SPRINT;
      else target = input.touch ? (mag > 0.75 ? JOG : WALK) : WALK;
      if (this.crouching) target = input.touch && mag > 0.75 ? CROUCH_FAST : CROUCH;
      if (aimYaw !== null && !this.swimming) target = (this.crouching ? CROUCH : WALK) * Math.min(1, mag * 1.3);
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
    const r = resolveCircle(nx, nz, RADIUS, world.obstaclesNear(nx, nz, 2, this.near, this.floor));
    nx = r.x; nz = r.z;
    // bordo della mappa (muro invisibile)
    const B = world.bounds;
    nx = THREE.MathUtils.clamp(nx, B[0] + 0.5, B[2] - 0.5); nz = THREE.MathUtils.clamp(nz, B[1] + 0.5, B[3] - 0.5);
    this.pos.x = nx; this.pos.z = nz;

    // acqua: nuoto
    const water = world.isWater(nx, nz);
    this.swimming = water;
    this.floor = world.groundAt?.(nx, nz, this.floor) ?? 0;
    const groundY = water ? world.waterLevel - SWIM_DEPTH : this.floor;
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
    else if (this.crouching) this.play(this.speed > 0.25 ? 'Crouch_Fwd_Loop' : 'Crouch_Idle_Loop', 0.25, this.speed > 0.25 ? this.speed / CROUCH : 1);
    else if (this.speed < 0.25) this.play('Idle_Loop');
    else if (this.speed < 2.6) this.play('Walk_Loop', 0.2, this.speed / WALK * 0.9);
    else if (this.speed < 4.8) this.play('Jog_Fwd_Loop', 0.2, this.speed / JOG);
    else this.play('Sprint_Loop', 0.2, this.speed / SPRINT);
    this.mixer.update(dt);
    this.sync();
    this.pose(); this.sport(dt);
    if (this.punchT >= 0) this.punchTick(dt);
  }
  private strafe = new THREE.Vector2();

  /** si gira piano verso un punto (centralina) */
  face(x: number, z: number, dt: number) { const d = Math.atan2(x - this.pos.x, z - this.pos.z) - this.heading; this.heading += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 8); }
  /** accovacciato: meno visibile e silenzioso (npc/sight.ts) */
  crouching = false;
  toggleCrouch() { if (!this.airborne && !this.swimming && !this.dead && this.tumbleT < 0 && !this.over) this.crouching = !this.crouching; }

  // ---------- scavalcare ----------
  /** ostacolo che sta scavalcando: da dove, verso, quanta strada, altezza dell'ostacolo, dove comincia e finisce */
  private over: { x: number; z: number; dx: number; dz: number; /** spostamento fino all'arrivo */ ex: number; ez: number; len: number; h: number; a: number; b: number; t: number; dur: number } | null = null;
  get isVaulting() { return !!this.over; }
  /** chi c'è attorno: non gli si atterra addosso */
  crowd: { pos: THREE.Vector3; alive: boolean }[] = [];
  /** c'è davanti un ostacolo basso con posto libero dall'altra parte? */
  private vaultSpot(world: Collider) {
    const dx = Math.sin(this.heading), dz = Math.cos(this.heading), { x, z } = this.pos, F = this.floor;
    const list = [...world.obstaclesNear(x + dx * 1.6, z + dz * 1.6, 2.8, [], F)], top = (p: number[]) => (world.climbable?.(p) === false ? Infinity : (world.topOf?.(p) ?? Infinity) - (F - (world.levelOf?.(p) ?? 0)));
    let a = Infinity;
    for (const p of list) a = Math.min(a, segmentHitsPoly(x, z, x + dx * 1.15, z + dz * 1.15, p) * 1.15);
    if (a > 1.15) return null;
    let h = 0, b = a;
    const tall = list.filter((p) => { const t = top(p); return t < VAULT[0] || t > VAULT[1]; });
    for (let s = a + 0.02; s < a + VAULT_DEEP + 0.5; s += 0.08) {
      const px = x + dx * s, pz = z + dz * s;
      if (resolveCircle(px, pz, 0.15, tall).hit) return null; // un muro, una ringhiera alta, un'auto
      const under = list.filter((p) => pointInPoly(px, pz, p));
      if (under.length) { h = Math.max(h, ...under.map(top)); b = s; if (b - a > VAULT_DEEP) return null; continue; }
      if (resolveCircle(px, pz, RADIUS + 0.04, list).hit) continue;
      const B = world.bounds;
      if (!h || world.isWater(px, pz) || px < B[0] + 1 || px > B[2] - 1 || pz < B[1] + 1 || pz > B[3] - 1) return null;
      if (Math.abs((world.groundAt?.(px, pz, F) ?? 0) - F) > 0.3) return null; // dall'altra parte c'è il vuoto
      // se lì c'è qualcuno si atterra di fianco
      for (const q of [0, 0.75, -0.75, 1.05, -1.05]) {
        const ex = px + dz * q, ez = pz - dx * q;
        if (this.crowd.some((p) => p.alive && Math.hypot(p.pos.x - ex, p.pos.z - ez) < 0.65 && Math.abs(p.pos.y - F) < 1)) continue;
        if (q && (world.isWater(ex, ez) || resolveCircle(ex, ez, RADIUS + 0.02, list).hit)) continue;
        return { x, z, dx, dz, ex: ex - x, ez: ez - z, len: s, h, a, b, t: 0, dur: 0.62 + s * 0.12 };
      }
      return null;
    }
    return null;
  }
  private vaulting(dt: number) {
    const o = this.over!, u = Math.min(1, (o.t += dt) / o.dur), k = u < 0.12 ? u * 0.5 : 0.06 + (u - 0.12) * (0.94 / 0.88);
    this.pos.x = o.x + o.ex * k; this.pos.z = o.z + o.ez * k;
    const w = Math.sin(Math.PI * u) ** 0.6;
    this.mixer.update(dt); this.sync();
    // busto piegato in avanti, mano sinistra piantata sull'ostacolo, gambe raccolte che passano di lato
    // (il corpo gira attorno al bacino, che passa una spanna sopra l'ostacolo)
    const HIP = 0.95, f = new THREE.Vector3(o.dx, 0, o.dz), r = new THREE.Vector3(-o.dz, 0, o.dx), [ur, lr, hr, ul, ll, hl] = this.arms;
    this.root.rotation.set(0.5 * w, this.heading, -0.6 * w, 'YXZ');
    this.root.position.y = this.floor + HIP + (Math.max(0.9, o.h + 0.34) - HIP) * w;
    this.root.position.sub(new THREE.Vector3(0, HIP, 0).applyQuaternion(this.root.quaternion));
    this.root.updateMatrixWorld(true);
    const [tl, cl, fl, tr, cr, fr] = this.legs;
    const side = Math.sin(Math.PI * Math.min(1, Math.max(0, u * 1.15 - 0.05)));
    for (const [t, c, g, q] of [[tl, cl, fl, 0.75], [tr, cr, fr, 1.05]] as const) {
      pointBone(t, c, new THREE.Vector3(0, -1 + 0.95 * side, 0).addScaledVector(f, 0.15 + 0.65 * side).addScaledVector(r, q * side), w);
      pointBone(c, g, new THREE.Vector3(0, -1 + 0.8 * side, 0).addScaledVector(f, -0.35 * side).addScaledVector(r, 0.9 * q * side), w);
    }
    const mid = (o.a + o.b) / 2, hand = new THREE.Vector3(o.x + o.dx * mid, this.floor + o.h + 0.06, o.z + o.dz * mid).addScaledVector(r, -0.36);
    const grip = Math.min(1, Math.max(0, u * 6)) * Math.min(1, Math.max(0, (0.78 - u) * 7));
    if (grip > 0) { const to = hand.clone().sub(ul.getWorldPosition(new THREE.Vector3())).normalize(); pointBone(ul, ll, to, grip); pointBone(ll, hl, hand.clone().sub(ll.getWorldPosition(new THREE.Vector3())).normalize(), grip); }
    pointBone(ur, lr, new THREE.Vector3(0, 0.15, 0).addScaledVector(r, 0.9).addScaledVector(f, 0.15), w * 0.8); pointBone(lr, hr, new THREE.Vector3(0, 0.2, 0).addScaledVector(r, 0.6).addScaledVector(f, 0.7), w * 0.8);
    if (u >= 1) {
      this.over = null; this.root.rotation.set(0, this.heading, 0);
      this.lock = 0; this.sync();
      if (this.speed < 1) this.shot('Jump_Land', 0.1, 1.9, 0.08, 0.2);
    }
  }

  /** salta, o scavalca se davanti c'è un muretto (non in acqua e non già in aria); spende un po' di stamina */
  jump(world?: Collider) {
    if (this.airborne || this.swimming || this.dead || this.tumbleT >= 0 || this.over) return false;
    const over = world && this.punchT < 0 ? this.vaultSpot(world) : null;
    if (over) {
      this.over = over; this.lock = 0;
      this.play('Jump_Loop', 0.12); this.lock = over.dur;
      this.stamina = Math.max(0, this.stamina - 5); this.restTime = 0;
      return true;
    }
    if (this.crouching) { this.crouching = false; return true; } // da accovacciati prima ci si rialza
    this.airborne = true; this.vy = JUMP_V;
    this.shot('Jump_Start', 0.09, 1.25, 0.06);
    this.stamina = Math.max(0, this.stamina - 6);
    return true;
  }
  /** tira un pugno (alterna jab sinistro e diretto destro; right: sempre il destro, per il coltello); vero se è partito */
  punch(right = false) {
    if (this.punchT >= 0 && this.punchT < this.punchLen * 0.7) return false;
    if (this.airborne || this.swimming || this.tumbleT >= 0 || this.over) return false;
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
    this.speed = 0; this.airborne = this.crouching = false; this.over = null; this.punchT = -1;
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

  // ---------- sport e giochi (world/play.ts) ----------
  private legs: THREE.Object3D[] = []; private pelvis!: THREE.Object3D;
  /** pallone in mano: braccia verso quel punto (tutte e due, e in alto per il tiro) */
  reach: { p: THREE.Vector3; both: boolean; up: boolean } | null = null;
  /** secondi dall'inizio di colpo di racchetta, tiro a canestro, calcio (-1: fermo) */
  swingT = -1; throwT = -1; private kickT = -1;
  kick() { this.kickT = 0; }
  private sport(dt: number) {
    if (!this.reach && this.swingT < 0 && this.throwT < 0 && this.kickT < 0) return;
    this.root.updateMatrixWorld(true);
    const h = this.heading, f = new THREE.Vector3(Math.sin(h), 0, Math.cos(h)), r = new THREE.Vector3(-Math.cos(h), 0, Math.sin(h)), [ur, lr, hr, ul, ll, hl] = this.arms;
    if (this.kickT >= 0) {
      // la gamba destra carica indietro e calcia in avanti
      const t = (this.kickT += dt) / 0.42, a = t < 0.35 ? -0.7 * Math.sin((t / 0.35) * 1.57) : -0.7 + 1.9 * Math.sin(Math.min(1, (t - 0.35) / 0.3) * 1.57), w = t > 0.75 ? Math.max(0, 1 - (t - 0.75) * 4) : Math.min(1, t * 8), [, , , tr, cr, fr] = this.legs;
      pointBone(tr, cr, new THREE.Vector3(0, -Math.cos(a), 0).addScaledVector(f, Math.sin(a)), w); const b = a - (t < 0.45 ? 1.1 : 0.1); pointBone(cr, fr, new THREE.Vector3(0, -Math.cos(b), 0).addScaledVector(f, Math.sin(b)), w);
      if (t >= 1) this.kickT = -1;
    }
    if (this.reach) {
      const { p, both, up } = this.reach, aim = (u: THREE.Object3D, l: THREE.Object3D, hd: THREE.Object3D, s: number) => {
        const to = p.clone().addScaledVector(r, s * 0.1).sub(u.getWorldPosition(new THREE.Vector3())).normalize();
        pointBone(u, l, to.clone().multiplyScalar(0.7).addScaledVector(r, s * 0.5).add(new THREE.Vector3(0, up ? 0 : -0.6, 0)).normalize()); pointBone(l, hd, p.clone().addScaledVector(r, s * 0.1).sub(l.getWorldPosition(new THREE.Vector3())).normalize());
      };
      aim(ur, lr, hr, 1); if (both) aim(ul, ll, hl, -1);
    }
    if (this.throwT >= 0) { this.throwT += dt; const w = Math.min(1, (0.6 - this.throwT) * 5), d = new THREE.Vector3(0, 1, 0).addScaledVector(f, 0.45).normalize(); if (w > 0) { pointBone(ur, lr, d, w); pointBone(lr, hr, d, w); pointBone(ul, ll, d, w * 0.7); } else this.throwT = -1; }
    if (this.swingT >= 0) { this.swingT += dt; racketSwing(ur, lr, hr, h, this.swingT / 0.45); if (this.swingT > 0.45) this.swingT = -1; }
  }
  /** portato da qualcosa (scivolo, skateboard, tuffo): la posizione la decide chi lo porta */
  carried(dt: number, anim: Anim, pitch = 0, roll = 0, crouch = 0) {
    this.speed = 0; this.airborne = this.swimming = false; this.play(anim, 0.15, 1, true); this.mixer.update(dt);
    this.root.rotation.set(pitch, this.heading, roll, 'YXZ'); this.root.position.copy(this.pos);
    if (crouch > 0) {
      const a = crouch * 1.5, q = this.root.getWorldQuaternion(new THREE.Quaternion()); this.root.position.y -= 0.8 * (1 - Math.cos(a)) * 0.95; this.root.updateMatrixWorld(true);
      for (const i of [0, 3]) { const s = i ? -1 : 1; pointBone(this.legs[i], this.legs[i + 1], new THREE.Vector3(s * 0.28, -Math.cos(a), Math.sin(a)).applyQuaternion(q)); pointBone(this.legs[i + 1], this.legs[i + 2], new THREE.Vector3(s * 0.05, -Math.cos(a), -Math.sin(a)).applyQuaternion(q)); }
    }
  }
  /** seduto col bacino in `at`, inclinato avanti o indietro di `pitch` */
  seated(dt: number, at: THREE.Vector3, pitch = 0) {
    this.speed = 0; this.airborne = this.swimming = false; this.play('Driving_Loop', 0.15, 1, true); this.mixer.update(dt);
    const r = this.root; r.rotation.set(pitch, this.heading, 0, 'YXZ'); r.position.set(0, 0, 0); r.updateMatrixWorld(true);
    const hip = this.pelvis.getWorldPosition(new THREE.Vector3()); r.position.copy(at).sub(hip); r.position.y += 0.1; this.pos.copy(r.position);
  }

  // ---------- arresto (world/arrest.ts) ----------
  /** mani in alto ('su') o ammanettate dietro la schiena ('manette'), sopra l'animazione appena calcolata */
  gesture(kind: 'su' | 'manette', w = 1) {
    if (w <= 0) return;
    this.root.updateMatrixWorld(true);
    const f = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)), r = new THREE.Vector3(-f.z, 0, f.x), [ur, lr, hr, ul, ll, hl] = this.arms;
    for (const [u, l, h, s] of [[ur, lr, hr, 1], [ul, ll, hl, -1]] as const) {
      if (kind === 'su') {
        pointBone(u, l, new THREE.Vector3(0, 0.7, 0).addScaledVector(r, s * 0.8).addScaledVector(f, 0.15), w);
        pointBone(l, h, new THREE.Vector3(0, 1, 0).addScaledVector(r, -s * 0.15), w);
      } else {
        pointBone(u, l, new THREE.Vector3(0, -1, 0).addScaledVector(f, -0.45).addScaledVector(r, s * 0.18), w);
        pointBone(l, h, new THREE.Vector3(0, -0.75, 0).addScaledVector(f, -0.35).addScaledVector(r, -s * 0.75), w);
      }
    }
  }
  /** in una scena: cammina da solo (o sta fermo) nella direzione in cui guarda */
  stroll(dt: number, speed: number) {
    this.speed = speed;
    this.pos.x += Math.sin(this.heading) * speed * dt; this.pos.z += Math.cos(this.heading) * speed * dt;
    this.play(speed > 0.2 ? 'Walk_Loop' : 'Idle_Loop', 0.25, speed > 0.2 ? (speed / WALK) * 0.9 : 1, true);
    this.mixer.update(dt); this.sync();
  }
  /** steso sulla schiena (la testa dalla parte opposta a dove guarda), con la schiena a quota y */
  lie(dt: number, x: number, y: number, z: number, heading: number) {
    this.pos.set(x, 0, z); this.heading = heading; this.speed = 0;
    this.play('Idle_Loop', 0, 0.5, true); this.mixer.update(dt);
    this.root.rotation.set(-Math.PI / 2, heading, 0, 'YXZ'); this.root.position.set(x, y + 0.12, z);
  }
  /** seduto davvero (gambe giù, mani sulle cosce) col bacino in `at` */
  sit(dt: number, at: THREE.Vector3, heading: number) {
    this.heading = heading; this.speed = 0; this.play('Sitting_Idle_Loop', 0, 1, true); this.mixer.update(dt);
    const r = this.root; r.rotation.set(0, heading, 0, 'YXZ'); r.position.set(0, 0, 0); r.updateMatrixWorld(true);
    const hip = this.pelvis.getWorldPosition(new THREE.Vector3()); // prima di spostarlo
    r.position.copy(at).sub(hip);
  }
  /** si alza da seduto; restituisce quanti secondi ci mette */
  stand(x: number, z: number, heading: number) { this.place(x, z, heading); this.root.rotation.set(0, heading, 0); this.lock = 0; this.shot('Sitting_Exit', 0, 1, 0); return this.lock; }

  /** danni: incidenti, investimenti, annegamento */
  damage(n: number) { this.health = Math.max(0, this.health - n); }
  /** morto: a terra, finché non si risveglia a casa */
  dead = false;

  sync() {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
  }
}
