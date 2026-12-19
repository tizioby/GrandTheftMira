// Passanti: camminano sui marciapiedi e sui sentieri dei blocchi caricati, stanno nei negozi (negoziante e clienti),
// ognuno con un aspetto diverso (corpo da uomo o da donna, pelle, capelli, vestiti e colori a caso, altezza).
// Reagiscono alle armi: scappano se vedono una pistola, alzano le mani e danno soldi se gliela punti addosso,
// cadono se colpiti (da un proiettile o da un'auto), con schizzi e pozze di sangue.
import * as THREE from 'three';
import { useLod } from '../world/lod';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { Wardrobe, COLORS, type Look } from '../player/outfit';
import { resolveCircle, type Collider } from '../world/collide';
import { buildRoadGraph, nodeKey, type RoadNode } from '../world/roadgraph';
import type { ChunkManager } from '../world/chunks';
import type { LineData } from '../world/terrain';
import type { Interior } from '../world/interior';
import { pointBone } from '../player/bones';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_Y } from '../world/terrain';

type Anim = 'Idle_Loop' | 'Walk_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop';
type State = 'walk' | 'idle' | 'flee' | 'hands' | 'down' | 'stand' | 'wander';

interface Template { scene: THREE.Object3D; clips: THREE.AnimationClip[]; wardrobe: Wardrobe; female: boolean; starters: Look[] }

const SKIN = ['#f3d6c1', '#e8be9c', '#d6a47e', '#bb845c', '#8f5c3c', '#603b27'];
const HAIR_M = ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_SimpleParted', 'Hair_Buzzed', 'none'];
const HAIR_F = ['Hair_Long', 'Hair_Buns', 'Hair_BuzzedFemale', 'Hair_Long', 'Hair_SimpleParted'];
const TOPS = ['tshirt', 'polo', 'shirt', 'hoodie', 'tracktop', 'jacket', 'leather', 'tank'];
const LEGS = ['jeans', 'cargo', 'chino', 'track', 'shorts', 'jeans', 'chino'];
const SHOES = ['sneakers', 'hightop', 'boots', 'dress', 'sneakers'];
/** aspetti preparati durante il caricamento, per ognuno dei due corpi */
const STARTERS = 4;
function randomLook(female: boolean): Look {
  return {
    hair: pick(female ? HAIR_F : HAIR_M), hairColor: pick(COLORS.hair), beard: !female && Math.random() < 0.3,
    top: pick(TOPS), topColor: pick(COLORS.top), legs: pick(LEGS), legsColor: pick(COLORS.legs), shoes: pick(SHOES), shoesColor: pick(COLORS.shoes),
  };
}
const NO_WALK = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'steps']);
const PATHS = new Set(['footway', 'path', 'pedestrian', 'cycleway', 'track']);

const MAX_STREET = 8;
const SPAWN_MIN = 22, SPAWN_MAX = 70, DESPAWN = 95;
const RADIUS = 0.3;
/** metri entro cui un passante si accorge dell'arma che ha davanti, ed entro cui si arrende se gliela si punta */
const SEE_GUN = 2.5, GIVE_UP = 3.5;

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const UP = new THREE.Vector3(0, 1, 0);
const _hit = new THREE.Vector3(), _dir = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const lerpDir = (out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, t: number) => out.copy(a).lerp(b, t).normalize();

export class Person {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  heading = 0;
  speed = 0;
  state: State = 'walk';
  timer = 0;
  hp = 100;
  /** ha già dato i soldi */
  robbed = false;
  /** negoziante: in una rapina apre la cassa (register) prima di dare i soldi */
  register: { x: number; z: number } | null = null;
  /** consegna dei soldi in corso (secondi che restano) */
  giveT = 0;
  /** finita la fuga: va rimesso su un marciapiede */
  lost = false;
  from: RoadNode | null = null;
  to: RoadNode | null = null;
  /** il nodo dopo "to": serve per tagliare l'angolo sul marciapiede giusto */
  next: RoadNode | null = null;
  side = 1;
  readonly threat = new THREE.Vector2();
  readonly height: number;
  /** mano destra (per i soldi) */
  readonly hand: THREE.Object3D;
  /** chiamata quando tocca terra cadendo (per la pozza di sangue) */
  onLand?: (p: Person) => void;
  private walkSpeed = 1.1 + Math.random() * 0.5;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current?: THREE.AnimationAction;
  private arms: THREE.Object3D[];
  private legs: THREE.Object3D[];
  private neck: THREE.Object3D[];
  private meshes: THREE.Mesh[] = [];
  private details: THREE.Mesh[] = [];
  private near: number[][] = [];
  private stuck = 0;
  private skip = 0;
  // caduta: il corpo ruota attorno ai piedi come un palo che cade (con un piccolo rimbalzo a terra)
  readonly fallDir = new THREE.Vector2(0, 1);
  private tilt = 0;
  private tiltV = 0;
  private push = 0;
  private spinV = 0;
  private landed = false;
  private landT = 0;
  /** sbalzato da un'auto: altezza da terra e velocità verticale */
  private air = 0;
  private vy = 0;
  private ignore: number[] | null = null;
  private bled = false;
  private limbs = [0, 0, 0, 0, 0];
  private flinch = 0;
  private flinchDir = new THREE.Vector2();
  /** posto fisso (negoziante) */
  home: { x: number; z: number; heading: number } | null = null;

  constructor(t: Template, look: Look, skin: string) {
    const model = cloneSkinned(t.scene);
    t.wardrobe.dress(model, look, skin);
    this.height = (t.female ? 0.93 : 0.97) + Math.random() * 0.08;
    model.scale.setScalar(this.height);
    this.root.add(model);
    model.traverse((o) => { if ((o as THREE.Mesh).isMesh) { this.meshes.push(o as THREE.Mesh); o.frustumCulled = true; if ((o as THREE.SkinnedMesh).isSkinnedMesh) useLod(o as THREE.Mesh, 12); } });
    this.details = this.meshes.filter((m) => m.name === 'Eyes' || m.name === 'Eyebrows');
    this.mixer = new THREE.AnimationMixer(model);
    for (const c of t.clips) this.actions.set(c.name, this.mixer.clipAction(c));
    const bone = (n: string) => model.getObjectByName(n)!;
    this.arms = ['upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r'].map(bone);
    this.legs = ['thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'].map(bone);
    this.neck = ['neck_01', 'Head'].map(bone);
    this.hand = this.arms[5];
    this.play('Idle_Loop');
    this.mixer.update(Math.random() * 2);
  }

  play(name: Anim, timeScale = 1) {
    const a = this.actions.get(name);
    if (!a) return;
    a.timeScale = timeScale;
    if (a === this.current) return;
    a.reset().fadeIn(0.25).play();
    this.current?.fadeOut(0.25);
    this.current = a;
  }

  place(x: number, z: number, heading: number) { this.pos.set(x, 0, z); this.heading = heading; this.sync(); }
  set shadows(on: boolean) { for (const m of this.meshes) m.castShadow = on; }
  /** occhi e sopracciglia: inutili da lontano (due disegni in meno a testa) */
  set face(on: boolean) { for (const m of this.details) m.visible = on; }
  get alive() { return this.state !== 'down'; }

  /** scappa da (x, z) */
  flee(x: number, z: number, time = 12) {
    if (this.state === 'down') return;
    this.state = 'flee'; this.timer = time; this.threat.set(x, z); this.giveT = 0;
    this.heading = Math.atan2(this.pos.x - x, this.pos.z - z);
  }
  /** colpito da un proiettile (dir: direzione del colpo). Vero se muore. */
  hit(damage: number, dir: THREE.Vector3) {
    if (!this.alive) { this.spinV += (Math.random() - 0.5) * 2; return false; }
    this.hp -= damage;
    if (this.hp <= 0) { this.die(dir.x, dir.z, 1.2 + damage / 60); return true; }
    // ferito: sobbalza e scappa via dal tiratore
    this.flinch = 0.3; this.flinchDir.set(dir.x, dir.z).normalize();
    this.flee(this.pos.x - dir.x * 10, this.pos.z - dir.z * 10, 18);
    this.speed = 0;
    return false;
  }
  /**
   * Investito: muore e viene sbalzato con velocità (vx, vz), staccandosi da terra.
   * rect: ingombro dell'auto che l'ha preso, da ignorare nella caduta (altrimenti se lo trascina davanti).
   */
  runOver(vx: number, vz: number, rect: number[]) {
    if (!this.alive) return;
    const v = Math.hypot(vx, vz);
    this.die(vx, vz, v);
    this.ignore = rect;
    this.vy = 2.6 + Math.min(2.4, v * 0.09);
  }
  private die(dx: number, dz: number, push: number) {
    const l = Math.hypot(dx, dz) || 1;
    this.state = 'down'; this.timer = 0; this.hp = 0; this.giveT = 0;
    this.fallDir.set(dx / l, dz / l);
    this.push = push; this.tilt = 0.12; this.tiltV = 0.8 + push * 0.45;
    this.spinV = (Math.random() - 0.5) * 2.5;
    this.landed = false; this.landT = 0; this.bled = false;
    this.air = this.vy = 0; this.ignore = null;
    this.limbs = this.limbs.map(() => Math.random() * 2 - 1);
    this.speed = 0;
    this.play('Idle_Loop', 0);
  }

  // ---------- percorso sul marciapiede ----------
  /** direzione verso il lato del marciapiede e distanza dalla mezzeria, per il tratto a→b */
  private offsetOf(a: RoadNode, b: RoadNode) {
    const r = a.roads[a.links.indexOf(b)];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    const off = !r || PATHS.has(r.t ?? '') ? 0 : r.w / 2 + (r.sw ? 1.0 : 0.6);
    return { nx: (-dz / l) * this.side, nz: (dx / l) * this.side, off };
  }
  /** punto da raggiungere: la fine del tratto sul proprio marciapiede, o l'angolo con il tratto dopo */
  private target() {
    const a = this.from!, b = this.to!, c = this.next;
    const A = this.offsetOf(a, b);
    const px = b.x + A.nx * A.off, pz = b.z + A.nz * A.off;
    if (!c || c === a) return { x: px, z: pz };
    const C = this.offsetOf(b, c);
    const det = A.nx * C.nz - A.nz * C.nx;
    if (Math.abs(det) < 0.25) return { x: px, z: pz };
    let cx = (A.off * C.nz - C.off * A.nz) / det, cz = (A.nx * C.off - C.nx * A.off) / det;
    const l = Math.hypot(cx, cz);
    if (l > 8) { cx *= 8 / l; cz *= 8 / l; }
    return { x: b.x + cx, z: b.z + cz };
  }
  pickNext() {
    const b = this.to!;
    const opts = b.links.filter((n, i) => n !== this.from && !NO_WALK.has(b.roads[i].t ?? ''));
    this.next = opts.length ? pick(opts) : this.from;
  }
  private advance() {
    const uturn = this.next === this.from;
    this.from = this.to; this.to = this.next;
    if (uturn) this.side = -this.side; // tornando indietro resta sullo stesso marciapiede
    this.pickNext();
  }

  update(dt: number, world: Collider, cheap: boolean) {
    let want = 0, turnTo: number | null = null;
    this.timer -= dt;
    switch (this.state) {
      case 'walk': {
        if (!this.from || !this.to) { this.state = 'idle'; this.timer = 3; break; }
        if (!this.next) this.pickNext();
        let p = this.target();
        if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.0) { this.advance(); p = this.target(); }
        turnTo = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
        want = this.walkSpeed;
        if (Math.random() < dt * 0.01) { this.state = 'idle'; this.timer = 2 + Math.random() * 5; }
        break;
      }
      case 'idle': if (this.timer <= 0) this.state = this.from ? 'walk' : 'idle'; break;
      case 'wander': {
        // nei negozi: da un punto all'altro (threat fa da destinazione)
        const d = Math.hypot(this.threat.x - this.pos.x, this.threat.y - this.pos.z);
        if (d > 0.5) { turnTo = Math.atan2(this.threat.x - this.pos.x, this.threat.y - this.pos.z); want = 0.9; }
        else if (this.timer <= 0) { this.state = 'stand'; this.timer = 3 + Math.random() * 6; }
        break;
      }
      case 'stand':
        if (this.home) { turnTo = this.home.heading; }
        else if (this.timer <= 0) this.state = 'wander';
        break;
      case 'flee': {
        const away = Math.atan2(this.pos.x - this.threat.x, this.pos.z - this.threat.y);
        // se sbatte contro qualcosa, prova un po' di lato
        turnTo = away + (this.stuck > 0.3 ? (this.side * Math.PI) / 2.5 : 0);
        want = this.flinch > 0 ? 0 : 4.6;
        if (this.timer <= 0) { this.state = this.home ? 'stand' : 'walk'; this.lost = !this.home; }
        break;
      }
      case 'hands':
        // il negoziante prima si gira verso la cassa e la apre
        turnTo = this.register && this.giveT > GIVE_TIME
          ? Math.atan2(this.register.x - this.pos.x, this.register.z - this.pos.z)
          : Math.atan2(this.threat.x - this.pos.x, this.threat.y - this.pos.z);
        this.giveT = Math.max(0, this.giveT - dt);
        break;
      case 'down': {
        this.timer += dt * 2; // conta il tempo da a terra (timer cresce)
        this.fall(dt, world);
        break;
      }
    }
    if (this.flinch > 0) this.flinch -= dt;
    if (turnTo !== null) {
      const d = Math.atan2(Math.sin(turnTo - this.heading), Math.cos(turnTo - this.heading));
      this.heading += d * Math.min(1, dt * (this.state === 'flee' ? 8 : 5));
    }
    this.speed += (want - this.speed) * Math.min(1, dt * 6);
    if (this.speed > 0.01 && this.state !== 'down') {
      const nx = this.pos.x + Math.sin(this.heading) * this.speed * dt, nz = this.pos.z + Math.cos(this.heading) * this.speed * dt;
      const r = resolveCircle(nx, nz, RADIUS, world.obstaclesNear(nx, nz, 1.5, this.near));
      const moved = Math.hypot(r.x - this.pos.x, r.z - this.pos.z);
      this.stuck = moved < this.speed * dt * 0.3 ? this.stuck + dt : Math.max(0, this.stuck - dt);
      if (!world.isWater(r.x, r.z)) { this.pos.x = r.x; this.pos.z = r.z; }
      else this.stuck += dt;
      // camminando: bloccato contro un muro → torna indietro sullo stesso marciapiede
      if (this.state === 'walk' && this.stuck > 1.5 && this.from && this.to) { [this.from, this.to] = [this.to, this.from]; this.side = -this.side; this.pickNext(); this.stuck = 0; }
      if (this.state === 'wander' && this.stuck > 1.5) { this.state = 'stand'; this.timer = 2; this.stuck = 0; }
    }
    // animazione
    if (this.state !== 'down') {
      if (this.speed < 0.2) this.play('Idle_Loop');
      else if (this.speed < 2.4) this.play('Walk_Loop', this.speed / 1.7 * 0.9);
      else this.play('Sprint_Loop', this.speed / 6);
    }
    this.skip = (this.skip + 1) % 2;
    // chi è a terra si muove ancora (braccia e gambe) e va aggiornato ogni volta
    if (!cheap || this.skip === 0 || (this.state === 'down' && !this.landed)) this.mixer.update(cheap ? dt * 2 : dt);
    this.sync();
    if (this.state === 'hands') this.handsUp();
    else if (this.state === 'down') this.deathPose();
  }

  /** caduta: spinta del colpo, rotazione attorno ai piedi che accelera, urto a terra e assestamento */
  private fall(dt: number, world: Collider) {
    if (this.push > 0.05) {
      const nx = this.pos.x + this.fallDir.x * this.push * dt, nz = this.pos.z + this.fallDir.y * this.push * dt;
      const obs = world.obstaclesNear(nx, nz, 1.5, this.near), own = this.ignore ? obs.indexOf(this.ignore) : -1;
      if (own >= 0) obs.splice(own, 1);
      const r = resolveCircle(nx, nz, RADIUS, obs);
      if (!world.isWater(r.x, r.z)) { this.pos.x = r.x; this.pos.z = r.z; }
      this.push *= Math.exp(-dt * (this.landed ? 9 : this.air > 0 ? 0.8 : 2.5));
    }
    if (this.air > 0 || this.vy > 0) {
      this.vy -= 13 * dt;
      this.air = Math.max(0, this.air + this.vy * dt);
      if (this.air === 0) this.vy = 0;
    }
    // la pozza di sangue dove il corpo si ferma
    if (this.landT > 0 && !this.bled && this.push < 1.5) { this.bled = true; this.onLand?.(this); }
    this.heading += this.spinV * dt;
    this.spinV *= Math.exp(-dt * 2.5);
    if (this.landed) { this.landT += dt; return; }
    this.tiltV += 9 * Math.sin(this.tilt) * dt;
    this.tilt += this.tiltV * dt;
    if (this.tilt >= Math.PI / 2) {
      this.tilt = Math.PI / 2;
      if (this.air > 0) { this.tiltV = 0; return; } // steso in volo: tocca terra dopo
      if (this.landT === 0) this.landT = 1e-3;
      this.tiltV = -this.tiltV * 0.25;
      if (Math.abs(this.tiltV) < 0.5) { this.landed = true; this.tiltV = 0; }
    }
  }

  /** braccia, gambe e testa mentre cade e da steso (sopra la posa ferma dell'animazione) */
  private deathPose() {
    const q = this.root.quaternion;
    const left = _a.set(1, 0, 0).applyQuaternion(q).clone(), up = _b.set(0, 1, 0).applyQuaternion(q).clone(), fwd = _c.set(0, 0, 1).applyQuaternion(q).clone();
    const fall = new THREE.Vector3(this.fallDir.x, 0, this.fallDir.y);
    const k = Math.min(1, this.landT * 3); // 0 in volo, 1 assestato
    const g = (v: THREE.Vector3) => { if (k > 0) v.y = THREE.MathUtils.lerp(v.y, Math.min(v.y, -0.08), k); return v.normalize(); };
    const L = this.limbs;
    const [ul, ll, hl, ur, lr, hr] = this.arms;
    for (const [u, l2, h, s, r] of [[ul, ll, hl, 1, L[0]], [ur, lr, hr, -1, L[1]]] as const) {
      // in volo le braccia restano indietro e in alto; a terra si allargano scomposte
      const air = new THREE.Vector3().addScaledVector(left, s * 0.6).addScaledVector(UP, 0.7).addScaledVector(fall, -0.6);
      const ground = new THREE.Vector3().addScaledVector(left, s * (0.75 + r * 0.25)).addScaledVector(up, r * 0.7 - 0.1).addScaledVector(fwd, 0.1);
      const d = g(lerpDir(new THREE.Vector3(), air.normalize(), ground.normalize(), k));
      pointBone(u, l2, d);
      pointBone(l2, h, g(d.clone().addScaledVector(up, 0.4 + r * 0.3).normalize()));
    }
    const [tl, cl, fl, tr, cr, fr] = this.legs;
    for (const [t, c, f, s, r] of [[tl, cl, fl, 1, L[2]], [tr, cr, fr, -1, L[3]]] as const) {
      // ginocchia piegate in volo, gambe distese e un po' aperte a terra
      const thigh = g(new THREE.Vector3().addScaledVector(up, -1).addScaledVector(fwd, (1 - k) * 0.45 + k * r * 0.15).addScaledVector(left, s * (0.08 + k * 0.18)).normalize());
      pointBone(t, c, thigh);
      pointBone(c, f, g(thigh.clone().addScaledVector(fwd, -(1 - k) * 0.7 - k * Math.max(0, r) * 0.4).normalize()));
    }
    // la testa si gira da un lato
    pointBone(this.neck[0], this.neck[1], g(new THREE.Vector3().addScaledVector(up, 1).addScaledVector(left, L[4] * 0.8 * k).normalize()));
  }

  private handsUp() {
    const h = this.heading, left = new THREE.Vector3(Math.cos(h), 0, -Math.sin(h)), fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
    const [ul, ll, hl, ur, lr, hr] = this.arms;
    if (this.register && this.giveT > GIVE_TIME) {
      // tutte e due le mani giù sulla cassa
      const down = fwd.clone().multiplyScalar(0.8).add(new THREE.Vector3(0, -0.6, 0)).normalize();
      pointBone(ul, ll, down.clone().addScaledVector(left, 0.15).normalize());
      pointBone(ll, hl, fwd.clone().add(new THREE.Vector3(0, -0.3, 0)).normalize());
      pointBone(ur, lr, down.clone().addScaledVector(left, -0.15).normalize());
      pointBone(lr, hr, fwd.clone().add(new THREE.Vector3(0, -0.3, 0)).normalize());
      return;
    }
    pointBone(ul, ll, new THREE.Vector3(0, 0.75, 0).addScaledVector(left, 0.75).addScaledVector(fwd, 0.15));
    pointBone(ll, hl, new THREE.Vector3(0, 1, 0).addScaledVector(fwd, 0.1));
    if (this.giveT > GIVE_HOLD) {
      // prende i soldi dalla tasca
      pointBone(ur, lr, new THREE.Vector3(0, -1, 0).addScaledVector(left, -0.35).addScaledVector(fwd, 0.1));
      pointBone(lr, hr, new THREE.Vector3(0, -0.2, 0).addScaledVector(fwd, 1).addScaledVector(left, 0.3));
    } else if (this.giveT > 0) {
      // allunga i soldi verso chi lo minaccia
      const to = new THREE.Vector3(this.threat.x - this.pos.x, 0, this.threat.y - this.pos.z).normalize();
      pointBone(ur, lr, to.clone().add(new THREE.Vector3(0, -0.15, 0)).addScaledVector(left, -0.15));
      pointBone(lr, hr, to.clone().add(new THREE.Vector3(0, 0.05, 0)));
    } else {
      pointBone(ur, lr, new THREE.Vector3(0, 0.75, 0).addScaledVector(left, -0.75).addScaledVector(fwd, 0.15));
      pointBone(lr, hr, new THREE.Vector3(0, 1, 0).addScaledVector(fwd, 0.1));
    }
  }

  private sync() {
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.heading, 0);
    if (this.state === 'down') {
      // ruota attorno ai piedi verso la direzione del colpo
      _q.setFromAxisAngle(_a.set(this.fallDir.y, 0, -this.fallDir.x), this.tilt);
      this.root.quaternion.premultiply(_q);
      this.root.position.y = (this.tilt / (Math.PI / 2)) * 0.13 + this.air;
    } else if (this.flinch > 0) {
      // sobbalzo del colpo
      _q2.setFromAxisAngle(_a.set(this.flinchDir.y, 0, -this.flinchDir.x), Math.sin((this.flinch / 0.3) * Math.PI) * 0.25);
      this.root.quaternion.premultiply(_q2);
    }
  }

  dispose() {
    this.mixer.stopAllAction();
    this.root.removeFromParent();
    // ogni scheletro ha una texture delle ossa sulla scheda grafica: va liberata
    for (const m of this.meshes) (m as THREE.SkinnedMesh).skeleton?.dispose();
    // le geometrie dei vestiti e i materiali sono condivisi; l'indice del corpo è in cache
  }
}

// ---------- sangue: schizzi (un solo oggetto di punti) e pozze sotto i corpi ----------
const DROPS = 260, MAX_POOLS = 10;
function bloodTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  // macchia irregolare: tanti cerchi sovrapposti attorno al centro
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * 6.28, d = Math.random() * 30, r = 14 + Math.random() * 22;
    const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(92,4,6,.95)'); gr.addColorStop(0.7, 'rgba(80,2,4,.85)'); gr.addColorStop(1, 'rgba(70,0,2,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class Blood {
  readonly root = new THREE.Group();
  private pts: THREE.Points;
  private pos = new Float32Array(DROPS * 3);
  private vel = new Float32Array(DROPS * 3);
  private life = new Float32Array(DROPS);
  private next = 0;
  private pools: { mesh: THREE.Mesh; t: number; size: number }[] = [];
  private poolMat = new THREE.MeshBasicMaterial({ map: bloodTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  constructor() {
    this.pos.fill(-1000);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x7a0508, size: 0.05, sizeAttenuation: true }));
    this.pts.frustumCulled = false;
    this.root.add(this.pts);
  }
  /** schizzo nel punto colpito, verso la direzione del colpo */
  spray(p: THREE.Vector3, dir: THREE.Vector3, n = 16) {
    for (let k = 0; k < n; k++) {
      const i = this.next; this.next = (this.next + 1) % DROPS;
      this.pos.set([p.x, p.y, p.z], i * 3);
      const s = 1 + Math.random() * 2.5;
      this.vel.set([dir.x * s + (Math.random() - 0.5) * 1.6, dir.y * s + Math.random() * 1.4, dir.z * s + (Math.random() - 0.5) * 1.6], i * 3);
      this.life[i] = 0.5 + Math.random() * 0.4;
    }
  }
  /** pozza che si allarga sotto un corpo */
  pool(x: number, z: number, y = ROAD_Y + 0.02) {
    if (this.pools.length >= MAX_POOLS) { const old = this.pools.shift()!; this.root.remove(old.mesh); }
    const mesh = new THREE.Mesh(this.poolGeo, this.poolMat);
    mesh.position.set(x, y, z); mesh.rotation.y = Math.random() * 6.28; mesh.scale.setScalar(0.01);
    mesh.renderOrder = 1;
    this.root.add(mesh);
    this.pools.push({ mesh, t: 0, size: 1.3 + Math.random() * 0.6 });
  }
  clear() { for (const p of this.pools) this.root.remove(p.mesh); this.pools.length = 0; this.life.fill(0); this.pos.fill(-1000); }
  update(dt: number) {
    let any = false;
    for (let i = 0; i < DROPS; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= 9.8 * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.pos[j + 1] < ROAD_Y + 0.01 || this.life[i] <= 0) { this.life[i] = 0; this.pos[j + 1] = -1000; }
    }
    if (any || this.wasAny) this.pts.geometry.attributes.position.needsUpdate = true;
    this.wasAny = any;
    for (const p of this.pools) {
      if (p.t >= 1) continue;
      p.t = Math.min(1, p.t + dt / 7);
      p.mesh.scale.setScalar(p.size * (1 - (1 - p.t) ** 2));
    }
  }
  private wasAny = false;
}

// ---------- banconote che passano dal passante a Santiago ----------
const NOTE_GEO = (() => {
  const parts = [0, 1, 2].map((i) => new THREE.BoxGeometry(0.15, 0.004, 0.07).translate(0, i * 0.005, (i - 1) * 0.006).rotateY((i - 1) * 0.12));
  return mergeGeometries(parts)!;
})();
const NOTE_MAT = new THREE.MeshStandardMaterial({ color: 0x7fb07a, roughness: 0.8 });
const GIVE_TIME = 1.9, GIVE_HOLD = 1.15, GIVE_RELEASE = 0.45;
/** rapina: secondi in più per girarsi verso la cassa e aprirla */
const ROB_EXTRA = 1.8;

export class People {
  readonly root = new THREE.Group();
  readonly street: Person[] = [];
  readonly shop: Person[] = [];
  /** sangue e banconote: main lo mette nella scena attiva (strada o negozio) */
  readonly fx = new THREE.Group();
  private blood = new Blood();
  private notes: { mesh: THREE.Mesh; from: THREE.Vector3; t: number; amount: number; p: Person | null }[] = [];
  private templates: Template[] = [];
  private graph: { edges: [RoadNode, RoadNode, LineData][]; map: Map<string, RoadNode> } = { edges: [], map: new Map() };
  private graphVersion = -1;
  private player = new THREE.Vector3();
  /** chi ha dato i soldi (quando arrivano in mano a Santiago) */
  onMoney?: (amount: number, p: Person) => void;
  /** incasso del negozio in cui si è (0 = già rapinato) */
  till = 0;
  /** il negoziante punta la pistola ma la cassa è vuota */
  onEmptyTill?: () => void;
  /** il negoziante (primo della lista nei negozi) */
  get keeper() { return this.shop.find((p) => p.register) ?? null; }
  /** cassa aperta? (il negoziante l'ha aperta per la rapina) */
  get tillOpen() { const k = this.keeper; return !!k && k.robbed && k.alive && (k.giveT < GIVE_TIME + ROB_EXTRA - 0.9); }

  constructor(private world: ChunkManager) { this.root.name = 'passanti'; this.fx.add(this.blood.root); }

  async load() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    Wardrobe.startWorker();
    const base = import.meta.env.BASE_URL + 'assets/models/';
    for (const [file, female] of [['npc_m.glb', false], ['npc_f.glb', true]] as const) {
      const g = await loader.loadAsync(base + file);
      g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; });
      const wardrobe = new Wardrobe();
      // i capelli sono fatti per la testa di Santiago (uomo): quella della donna è 5 cm più in basso
      await wardrobe.init(g.scene, base + 'hair.glb', { persist: false, hairOffset: female ? new THREE.Vector3(0, -0.05, 0.0065) : undefined, hemLift: 0.06 });
      const tp: Template = { scene: g.scene, clips: g.animations, wardrobe, female, starters: [] };
      this.templates.push(tp);
      // alcuni aspetti pronti subito (durante il caricamento), così i primi passanti sono già vari
      for (let i = 0; i < STARTERS; i++) { const l = randomLook(female); tp.starters.push(l); wardrobe.prepare(l); }
      // nel worker (in parallelo al caricamento); senza worker qui, tutto insieme
      while (wardrobe.warming) wardrobe.warm(1000);
      await wardrobe.whenReady();
      // tutti gli altri vestiti si preparano poi in sottofondo nel worker, senza toccare i fotogrammi
      for (const top of new Set(TOPS)) for (const legs of new Set(LEGS)) for (const shoes of new Set(SHOES)) wardrobe.prepare({ ...tp.starters[0], top, legs, shoes });
    }
  }

  /** un passante nuovo con un aspetto a caso */
  create() {
    const t = pick(this.templates);
    // solo vestiti già calcolati: così nascere costa meno di un millisecondo (prima 20-60 ms, gli scatti in giro)
    let look = randomLook(t.female);
    for (let i = 0; i < 30 && !t.wardrobe.ready(look); i++) look = randomLook(t.female);
    if (!t.wardrobe.ready(look)) look = { ...pick(t.starters), hairColor: pick(COLORS.hair), topColor: pick(COLORS.top), legsColor: pick(COLORS.legs), shoesColor: pick(COLORS.shoes) };
    const p = new Person(t, look, pick(SKIN));
    // la pozza sotto il busto (il corpo cade ruotando attorno ai piedi)
    p.onLand = (q) => this.blood.pool(q.pos.x + q.fallDir.x * 0.95 * q.height, q.pos.z + q.fallDir.y * 0.95 * q.height, this.shop.includes(q) ? 0.02 : undefined);
    return p;
  }

  private spawnStreet(px: number, pz: number, minD: number) {
    const E = this.graph.edges;
    if (!E.length) return;
    for (let tries = 0; tries < 10; tries++) {
      const [a, b, r] = E[Math.floor(Math.random() * E.length)];
      const fwd = Math.random() < 0.5, side = Math.random() < 0.5 ? 1 : -1;
      const from = fwd ? a : b, to = fwd ? b : a;
      const f = Math.random(), dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
      const off = PATHS.has(r.t ?? '') ? 0 : r.w / 2 + 1.0;
      const x = from.x + dx * f - (dz / l) * off * side, z = from.z + dz * f + (dx / l) * off * side;
      const d = Math.hypot(x - px, z - pz);
      if (d < minD || d > SPAWN_MAX || this.world.isWater(x, z)) continue;
      if (resolveCircle(x, z, 0.4, this.world.obstaclesNear(x, z, 1.5)).hit) continue;
      const p = this.create();
      p.from = from; p.to = to; p.side = side; p.pickNext();
      p.place(x, z, Math.atan2(dx, dz));
      this.street.push(p); this.root.add(p.root);
      return p;
    }
    return null;
  }

  /** rimette sul marciapiede più vicino chi ha smesso di scappare (dal lato in cui si trova) */
  private anchor(p: Person) {
    let best: [RoadNode, RoadNode] | null = null, bd = 30;
    for (const [a, b] of this.graph.edges) {
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((p.pos.x - a.x) * dx + (p.pos.z - a.z) * dz) / l2));
      const d = Math.hypot(p.pos.x - a.x - dx * t, p.pos.z - a.z - dz * t);
      if (d < bd) { bd = d; best = [a, b]; }
    }
    if (!best) { p.from = p.to = p.next = null; return; }
    const [a, b] = best;
    const fwd = (b.x - a.x) * Math.sin(p.heading) + (b.z - a.z) * Math.cos(p.heading) >= 0;
    p.from = fwd ? a : b; p.to = fwd ? b : a;
    const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z;
    p.side = (p.pos.x - p.from.x) * -dz + (p.pos.z - p.from.z) * dx >= 0 ? 1 : -1;
    p.pickNext();
  }

  /** il guidatore di un'auto rubata scende e scappa */
  driverOut(x: number, z: number, heading: number, fromX: number, fromZ: number) {
    const p = this.create();
    p.place(x, z, heading);
    this.street.push(p); this.root.add(p.root);
    p.flee(fromX, fromZ, 14);
    return p;
  }

  // ---------- negozi ----------
  enterShop(interior: Interior) {
    this.leaveShop();
    this.blood.clear();
    const add = (p: Person) => { this.shop.push(p); interior.scene.add(p.root); return p; };
    this.shopSpots = interior.spots;
    if (interior.kind === 'home') return; // a casa non c'è nessuno
    const k = add(this.create());
    k.home = interior.keeper;
    k.register = interior.register ? { x: interior.register.x, z: interior.register.z } : null;
    k.place(interior.keeper.x, interior.keeper.z, interior.keeper.heading);
    k.state = 'stand';
    const n = Math.floor(Math.random() * 3);
    const spots = [...interior.spots].sort(() => Math.random() - 0.5);
    for (let i = 0; i < n && i < spots.length; i++) {
      const c = add(this.create());
      c.place(spots[i][0], spots[i][1], Math.random() * 6.28);
      c.state = 'stand'; c.timer = Math.random() * 4;
      c.threat.set(...(spots[(i + 1) % spots.length] as [number, number]));
    }
    this.shopSpots = interior.spots;
  }
  private shopSpots: [number, number][] = [];
  leaveShop() {
    for (const p of this.shop) p.dispose();
    this.shop.length = 0;
    for (const n of this.notes) this.fx.remove(n.mesh);
    this.notes.length = 0;
    this.blood.clear();
  }

  // ---------- reazioni ----------
  /** tutti quelli entro r metri da (x, z) che vedono o sentono: scappano */
  scare(x: number, z: number, r: number, list = this.street) {
    for (const p of list) {
      if (!p.alive || p.state === 'hands' || p.home) continue;
      const d = Math.hypot(p.pos.x - x, p.pos.z - z);
      if (d < r) p.flee(x, z);
    }
  }
  /** chi vede un'arma in mano a qualcuno in (x, z): scappa solo se è a pochi passi e guarda da quella parte (o se gli è addosso) */
  seeGun(x: number, z: number, list: Person[]) {
    for (const p of list) {
      if (!p.alive || p.state === 'flee' || p.state === 'hands' || p.home) continue;
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > SEE_GUN) continue;
      const facing = (dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / (d || 1);
      if (d < 1.2 || facing > 0.5) p.flee(x, z);
    }
  }
  /** si arrende solo se ha Santiago davanti, a un paio di passi (chi è già con le mani alzate resta fermo finché è sotto tiro) */
  private givesUp(p: Person, x: number, z: number) {
    const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
    if (p.state === 'hands') return d < GIVE_UP + 1.5;
    if (d > (p.home ? GIVE_UP + 0.5 : GIVE_UP)) return false; // il negoziante sta dietro il banco
    return (dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / (d || 1) > 0.4;
  }
  /** pistola puntata addosso da vicino: mani alzate e consegna dei soldi (una volta sola); finita la minaccia scappa */
  aimedAt(target: Person | null, x: number, z: number, list: Person[]) {
    if (target && target.alive && !this.givesUp(target, x, z)) target = null;
    for (const p of list) {
      if (p === target && p.alive) {
        if (p.state !== 'hands') { p.state = 'hands'; p.timer = 0; }
        p.threat.set(x, z);
        if (!p.robbed) {
          p.robbed = true;
          if (p.register && this.till <= 0) { this.onEmptyTill?.(); continue; }
          p.giveT = GIVE_TIME + (p.register ? ROB_EXTRA : 0);
          const note = new THREE.Mesh(NOTE_GEO, NOTE_MAT);
          note.visible = false;
          // dalla cassa: una mazzetta
          if (p.register) note.scale.set(1.4, 6, 1.4);
          this.fx.add(note);
          this.notes.push({ mesh: note, from: new THREE.Vector3(), t: -1, amount: p.register ? this.till : 10 + Math.floor(Math.random() * 12) * 10, p });
          if (p.register) this.till = 0;
        }
      } else if (p.state === 'hands' && p.giveT <= 0) {
        if (p.home) { p.state = 'stand'; } else p.flee(x, z);
      }
    }
  }

  /** un'auto in corsa prende chi ha davanti o di fianco: muore, vola avanti e di lato (fuori dalla traiettoria) */
  hitByCar(c: { pos: THREE.Vector3; heading: number; vel: THREE.Vector2; rect: number[]; model: { L: number; W: number } }) {
    const v = c.vel.length();
    if (v < 0.5) return;
    const s = Math.sin(c.heading), k = Math.cos(c.heading);
    for (const p of this.street) {
      if (!p.alive) continue;
      const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z;
      const lx = dx * k - dz * s, lz = dx * s + dz * k;
      // un po' oltre l'ingombro: chi sta a piedi viene già tenuto fuori dalla sagoma dell'auto
      if (Math.abs(lx) > c.model.W / 2 + RADIUS + 0.1 || Math.abs(lz) > c.model.L / 2 + RADIUS + 0.15) continue;
      // quasi ferma: lo urta appena, si sposta e scappa
      if (v < 3) { p.flee(c.pos.x, c.pos.z, 6); continue; }
      const side = Math.abs(lx) < 0.1 ? (Math.random() < 0.5 ? 1 : -1) : Math.sign(lx);
      // colpito dal muso (o dalla coda in retromarcia) parte più veloce dell'auto; strisciato dal fianco va soprattutto di lato
      const front = lz * (c.vel.x * s + c.vel.y * k) > 0 && Math.abs(lz) > c.model.L / 2 - 1;
      const f = front ? (Math.min(26, v * 1.05 + 1.5)) / v : 0.45, lat = 4.5 * side;
      p.runOver(c.vel.x * f + k * lat, c.vel.y * f - s * lat, c.rect);
      this.blood.spray(_hit.set(p.pos.x, 1, p.pos.z), _dir.set(c.vel.x / v, 0.2, c.vel.y / v), 18);
    }
  }

  /** proiettile che colpisce un passante: danno (alla testa vale il triplo) e sangue. Vero se muore. */
  shoot(p: Person, point: THREE.Vector3, dir: THREE.Vector3, damage: number) {
    const head = point.y > 1.5 * p.height;
    const killed = p.hit(head ? damage * 3 : damage, dir);
    this.blood.spray(point, dir, head ? 26 : 16);
    return killed;
  }

  /** la persona più vicina lungo un raggio (per mirare e sparare), entro maxD metri */
  /** assist: tolleranza in più per metro di distanza (per mirare col pollice) */
  pick(origin: THREE.Vector3, dir: THREE.Vector3, maxD: number, list: Person[], assist = 0, dead = false) {
    let best: Person | null = null, bt = maxD;
    for (const p of list) {
      if (!p.alive && !dead) continue;
      // cilindro verticale del corpo (a terra: basso)
      const ox = origin.x - p.pos.x, oz = origin.z - p.pos.z;
      const rr = (p.alive ? 0.36 : 0.8) + assist * Math.hypot(ox, oz);
      const a = dir.x * dir.x + dir.z * dir.z, b = 2 * (ox * dir.x + oz * dir.z), c = ox * ox + oz * oz - rr * rr;
      const disc = b * b - 4 * a * c;
      if (disc < 0 || a < 1e-6) continue;
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t < 0 || t > bt) continue;
      const y = origin.y + dir.y * t, top = p.alive ? 1.85 * p.height : 0.35;
      if (y < -assist * t * 2 || y > top + assist * t * 2) continue;
      bt = t; best = p;
    }
    return best ? { person: best, t: bt } : null;
  }

  /** banconote: in mano mentre le porge, poi volano verso Santiago */
  private updateNotes(dt: number) {
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const n = this.notes[i], p = n.p;
      if (n.t < 0) {
        // ancora in mano: compare quando la tira fuori di tasca
        if (!p || !p.alive || p.state !== 'hands') { this.fx.remove(n.mesh); this.notes.splice(i, 1); continue; }
        n.mesh.visible = p.giveT < GIVE_TIME - 0.45;
        p.hand.getWorldPosition(n.mesh.position);
        n.mesh.rotation.set(0, p.heading, 0.3);
        if (p.giveT <= GIVE_RELEASE) { n.t = 0; n.from.copy(n.mesh.position); n.mesh.visible = true; }
        continue;
      }
      n.t += dt / 0.45;
      const to = this.player, k = Math.min(1, n.t);
      n.mesh.position.lerpVectors(n.from, to, k);
      n.mesh.position.y += Math.sin(k * Math.PI) * 0.35;
      n.mesh.rotation.y += dt * 9;
      if (n.t >= 1) { this.fx.remove(n.mesh); this.notes.splice(i, 1); this.onMoney?.(n.amount, p!); }
    }
  }

  // ---------- ogni frame ----------
  update(dt: number, px: number, pz: number, inside: Interior | null) {
    // solo se il browser non ha il worker: vestiti dei passanti qui, al massimo 1,5 ms per fotogramma
    for (const tp of this.templates) if (tp.wardrobe.warming) { tp.wardrobe.warm(1.5); break; }
    this.player.set(px, 1.05, pz);
    this.blood.update(dt);
    this.updateNotes(dt);
    if (inside) {
      for (const p of this.shop) {
        if (p.state === 'stand' && !p.home && p.timer <= 0 && this.shopSpots.length) { const s = pick(this.shopSpots); p.threat.set(s[0], s[1]); p.state = 'wander'; }
        // nel negozio chi scappa va verso la porta ed esce
        if (p.state === 'flee' && !p.home) { p.threat.set(p.pos.x * 2 - inside.door.x, p.pos.z * 2 - inside.door.z); if (inside.nearDoor(p.pos.x, p.pos.z)) p.root.visible = false; }
        p.lost = false;
        p.update(dt, inside, false);
        p.shadows = false;
      }
      return;
    }
    if (this.world.version !== this.graphVersion) {
      this.graphVersion = this.world.version;
      // solo marciapiedi e sentieri: niente strade senza marciapiede
      this.graph = buildRoadGraph(this.world.chunks, (r) => !NO_WALK.has(r.t ?? '') && (!!r.sw || PATHS.has(r.t ?? '')));
      const at = (n: RoadNode | null) => (n ? this.graph.map.get(nodeKey(n.x, n.z)) ?? null : null);
      for (const p of this.street) {
        if (!p.from || !p.to) continue;
        const a = at(p.from), b = at(p.to);
        if (a && b && a.links.includes(b)) { p.from = a; p.to = b; p.next = at(p.next); if (!p.next || !b.links.includes(p.next)) p.pickNext(); }
        else p.lost = true;
      }
    }
    for (let i = this.street.length - 1; i >= 0; i--) {
      const p = this.street[i], d = Math.hypot(p.pos.x - px, p.pos.z - pz);
      if (d > DESPAWN || (p.state === 'down' && p.timer > 60 && d > 30)) { p.dispose(); this.street.splice(i, 1); continue; }
      if (p.lost) { p.lost = false; this.anchor(p); }
      p.update(dt, this.world, d > 30);
      p.shadows = d < 15;
      p.face = d < 40;
    }
    const alive = this.street.filter((p) => p.state !== 'down').length;
    if (alive < MAX_STREET) this.spawnStreet(px, pz, alive < MAX_STREET / 2 ? 12 : SPAWN_MIN);
  }

  /** posizioni da non investire (per il traffico) */
  positions() { return this.street.filter((p) => p.alive).map((p) => p.pos); }
}
