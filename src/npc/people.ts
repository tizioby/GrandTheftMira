// Passanti: camminano sui marciapiedi e sui sentieri dei blocchi caricati, stanno nei negozi (negoziante e clienti),
// ognuno con un aspetto diverso (corpo da uomo o da donna, pelle, capelli, vestiti e colori a caso, altezza).
// Reagiscono alle armi: scappano se vedono una pistola, alzano le mani e danno soldi se gliela punti addosso,
// cadono se colpiti (da un proiettile o da un'auto), con schizzi e pozze di sangue. Uno su quattro (nell'armeria tutti),
// se minacciato, tira fuori un'arma corta e spara a Santiago. Un colpo alla testa con un'arma pesante la fa esplodere.
import * as THREE from 'three';
import { useLod } from '../world/lod';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { Wardrobe, COLORS, type Look } from '../player/outfit';
import { gunGeometry } from '../player/weapons';
import { hidden, noticing } from './sight';
import { resolveCircle, segmentHitsPoly, type Collider } from '../world/collide';
import { buildRoadGraph, nodeKey, type RoadNode } from '../world/roadgraph';
import type { ChunkManager } from '../world/chunks';
import type { LineData } from '../world/terrain';
import type { Interior } from '../world/interior';
import { pointBone, racketSwing } from '../player/bones';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_Y } from '../world/terrain';

type Anim = 'Sitting_Idle_Loop' | 'Idle_Talking_Loop' | 'Idle_Loop' | 'Walk_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop';
type State = 'walk' | 'idle' | 'flee' | 'hands' | 'down' | 'stand' | 'wander' | 'armed' | 'go' | 'kneel';

interface Template { scene: THREE.Object3D; clips: THREE.AnimationClip[]; wardrobe: Wardrobe; female: boolean; starters: Look[] }

const SKIN = ['#f3d6c1', '#e8be9c', '#d6a47e', '#bb845c', '#8f5c3c', '#603b27'];
/** toni finiti per gli attori delle missioni, dal più chiaro */
const ACTOR_SKIN = ['=#dcb096', '=#d09c7c', '=#b98262', '=#8a583a'];
const HAIR_M = ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_SimpleParted', 'Hair_Buzzed', 'none'];
const HAIR_F = ['Hair_Long', 'Hair_Buns', 'Hair_BuzzedFemale', 'Hair_Long', 'Hair_SimpleParted'];
const TOPS = ['tshirt', 'polo', 'shirt', 'hoodie', 'tracktop', 'jacket', 'leather', 'tank'];
const LEGS = ['jeans', 'cargo', 'chino', 'track', 'shorts', 'jeans', 'chino'];
const SHOES = ['sneakers', 'hightop', 'boots', 'dress', 'sneakers'];
/** divisa degli agenti, e quella della squadra speciale */
const UNIFORM: Look = { hair: 'Hair_Buzzed', hairColor: '#1a1a1a', beard: false, top: 'jacket', topColor: '#1c2f57', legs: 'cargo', legsColor: '#2a3550', shoes: 'boots', shoesColor: '#151515' };
const SQUAD: Look = { ...UNIFORM, topColor: '#17181c', legsColor: '#17181c' };
/** guardie giurate di banche e gioiellerie: divisa, arma, vita (hanno il giubbotto: i colpi non le bloccano) */
const GUARD: Look = { ...UNIFORM, topColor: '#4a4f3c', legsColor: '#26282c' };
/** chi lavora negli interni grandi */
const CASHIER: Look = { hair: 'Hair_SimpleParted', hairColor: '#2a1c14', beard: false, top: 'polo', topColor: '#2f8a4c', legs: 'chino', legsColor: '#2b2d33', shoes: 'sneakers', shoesColor: '#e8e8e8' };
export type LookId = 'agente' | 'commessa' | 'operaio' | 'maggiordomo' | 'ispettore' | 'prete' | 'medico' | 'infermiere';
const LOOKS: Record<LookId, Look> = {
  agente: UNIFORM, commessa: CASHIER, operaio: { ...UNIFORM, topColor: '#e8641c', legsColor: '#33415c', shoesColor: '#5a4632' },
  maggiordomo: { ...CASHIER, topColor: '#17181c', legsColor: '#17181c', shoesColor: '#101010' }, ispettore: { ...CASHIER, topColor: '#d8d4c8', legsColor: '#3a3128', shoesColor: '#2a1c14' },
  prete: { ...CASHIER, top: 'shirt', topColor: '#141417', legsColor: '#141417', shoes: 'dress', shoesColor: '#0e0e10' }, medico: { ...CASHIER, top: 'jacket', topColor: '#f2f5f5', legsColor: '#3d4a5c' },
  infermiere: { ...CASHIER, top: 'tshirt', topColor: '#3f9aa0', legsColor: '#3f9aa0' },
};
const GUARD_GUN = { id: 'vespa', dmg: 9, rps: 1.6 }, GUARD_HP = 220;
/** berretto d'ordinanza: calotta, fascia e visiera (colori nei vertici), uno per colore */
const capGeos = new Map<number, THREE.BufferGeometry>();
const CAP_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
function cap(top: number, band: number) {
  const had = capGeos.get(top);
  if (had) return had;
  const part = (g: THREE.BufferGeometry, hex: number) => {
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
    return g;
  };
  const geo = mergeGeometries([
    part(new THREE.CylinderGeometry(0.108, 0.106, 0.05, 18).scale(1, 1, 1.18), band),
    part(new THREE.CylinderGeometry(0.135, 0.112, 0.055, 18).scale(1, 1, 1.15).translate(0, 0.05, 0.004), top),
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 18, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 0.95).rotateX(0.28).translate(0, -0.03, 0.085), 0x101116),
    part(new THREE.BoxGeometry(0.035, 0.035, 0.012).translate(0, 0.02, 0.13), 0xd9b23a),
  ])!;
  capGeos.set(top, geo);
  return geo;
}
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
/** probabilità che chi è minacciato reagisca sparando (nell'armeria è sempre) */
const BRAVE = 0.25;
/** armi corte di chi reagisce: danno per colpo, colpi al secondo */
const SIDEARMS = [{ id: 'vespa', dmg: 8, rps: 1.7 }, { id: 'vespa', dmg: 8, rps: 1.7 }, { id: 'toro', dmg: 17, rps: 0.8 }, { id: 'calabrone', dmg: 5, rps: 3.2 }, { id: 'furetto', dmg: 5, rps: 3.6 }];
/** secondi per tirarla fuori, e secondi senza vedere Santiago dopo cui lascia perdere */
const DRAW = 0.65, GIVE_UP_FIGHT = 7;
const GUN_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.45 });
const gunGeos = new Map<string, THREE.BufferGeometry>();
const gunGeo = (id: string) => { let g = gunGeos.get(id); if (!g) gunGeos.set(id, (g = gunGeometry(id))); return g; };
/** colpo sparato da un passante: main fa danno a Santiago, traccia e lampo */
export interface NpcShot { from: THREE.Vector3; to: THREE.Vector3; dmg: number; hit: boolean }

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
  /** attore di una missione: lo muove story/engine.ts, non scappa e non sparisce da lontano */
  actor = false;
  /** chiamata quando tocca terra cadendo (per la pozza di sangue) */
  onLand?: (p: Person) => void;
  private walkSpeed = 1.1 + Math.random() * 0.5;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current?: THREE.AnimationAction;
  private arms: THREE.Object3D[];
  private legs: THREE.Object3D[];
  private balls: THREE.Object3D[];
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
  landed = false;
  private landT = 0;
  /** sbalzato da un'auto: altezza da terra e velocità verticale */
  private air = 0;
  private vy = 0;
  private ignore: number[] | null = null;
  private bled = false;
  private limbs = [0, 0, 0, 0, 0];
  private flinch = 0;
  private flinchDir = new THREE.Vector2();
  /** reagisce se minacciato? Si decide una volta sola, alla prima minaccia */
  brave: boolean | null = null;
  braveP = BRAVE;
  /** arma di chi reagisce (messa nella scena degli effetti, nella mano destra) */
  gun: { mesh: THREE.Mesh; dmg: number; rps: number } | null = null;
  /** secondi da quando ha reagito, al prossimo colpo, da quando non vede il bersaglio */
  private armT = 0;
  private shotT = 0;
  private blindT = 0;
  private aimAt = new THREE.Vector3();
  /** testa esplosa */
  headless = false;
  /** agente di polizia: si muove come dice police.ts */
  cop = false;
  /** guardia giurata: sta al suo posto finché non scatta l'allarme, poi spara e non si arrende */
  guard = false;
  /** di ronda al suo posto: gira la testa piano a destra e a sinistra (secondi); se sospetta qualcosa guarda lì */
  watch = -1;
  suspect: { x: number; z: number; t: number } | null = null;
  /** quanto ha già notato Santiago (agenti che lo cercano) */
  spot = 0;
  /** agente: dove va (v = velocità, 0 = fermo e girato da quella parte), se vede Santiago, prossima occhiata */
  goal: { x: number; z: number; /** quota di chi insegue (interni a più piani) */ y?: number; v: number; /** dove guardare una volta arrivato */ h?: number } | null = null;
  /** rissa di una missione: incassa i pugni senza scappare, e si arrende quando ne ha abbastanza */
  fists = false; beaten = false;
  /** secondi che restano del pugno; braccio teso a porgere qualcosa (0..1) */
  jab = 0; offer = 0;
  /** secondi che restano del colpo di racchetta */
  swing = 0;
  sees = false;
  lookT = 0;
  /** cliente o negoziante: in una rapina si arrende sul posto invece di scappare */
  captive = false;
  /** in ginocchio: quanto è sceso (0..1), metri di cui si abbassa il bacino, secondi prima di muoversi */
  low = 0;
  private drop = 0;
  private lowWait = 0;
  /** sta telefonando alla polizia */
  phoning = false;
  /** di quanto è più basso del solito (in ginocchio): per mirare e colpire */
  get sunk() { return this.low * this.drop; }
  /** muore (lo sa la polizia) */
  onDeath?: (p: Person) => void;
  /** posto fisso (negoziante) */
  home: { x: number; z: number; heading: number } | null = null;

  constructor(t: Template, look: Look, skin: string, height?: number) {
    const model = cloneSkinned(t.scene);
    t.wardrobe.dress(model, look, skin);
    this.height = height ?? (t.female ? 0.93 : 0.97) + Math.random() * 0.08;
    model.scale.setScalar(this.height);
    this.root.add(model);
    model.traverse((o) => { if ((o as THREE.Mesh).isMesh) { this.meshes.push(o as THREE.Mesh); o.frustumCulled = true; if ((o as THREE.SkinnedMesh).isSkinnedMesh) useLod(o as THREE.Mesh, 12); } });
    this.details = this.meshes.filter((m) => m.name === 'Eyes' || m.name === 'Eyebrows');
    this.mixer = new THREE.AnimationMixer(model);
    for (const c of t.clips) this.actions.set(c.name, this.mixer.clipAction(c));
    const bone = (n: string) => model.getObjectByName(n)!;
    this.balls = ['ball_l', 'ball_r'].map(bone);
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

  place(x: number, z: number, heading: number, y = 0) { this.pos.set(x, y, z); this.heading = heading; this.sync(); }
  /** braccio destro teso in avanti (pugno, busta che passa di mano) */
  private reach(w: number, up: number) {
    this.root.updateMatrixWorld(true);
    const d = new THREE.Vector3(Math.sin(this.heading), up, Math.cos(this.heading)).normalize(), [, , , ur, lr, hr] = this.arms;
    pointBone(ur, lr, d, w); pointBone(lr, hr, d, w);
  }
  /** mani avanti, sui polsi di chi ha davanti (arresto) */
  reachOut(w: number) {
    this.root.updateMatrixWorld(true);
    const f = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)), r = new THREE.Vector3(-f.z, 0, f.x), [ur, lr, hr, ul, ll, hl] = this.arms;
    for (const [u, l, h, s] of [[ur, lr, hr, 1], [ul, ll, hl, -1]] as const) { pointBone(u, l, new THREE.Vector3(0, -0.85, 0).addScaledVector(f, 0.5).addScaledVector(r, s * 0.1), w); pointBone(l, h, new THREE.Vector3(0, -0.25, 0).addScaledVector(f, 1).addScaledVector(r, -s * 0.2), w); }
  }
  headPos(out: THREE.Vector3) { return this.neck[1].getWorldPosition(out).add(_a.set(0, 0.1, 0)); }
  set shadows(on: boolean) { for (const m of this.meshes) m.castShadow = on && !((this.cop || this.guard) && this.details.includes(m)); }
  /** occhi e sopracciglia: inutili da lontano (due disegni in meno a testa) */
  set face(on: boolean) { for (const m of this.details) m.visible = on; }
  get alive() { return this.state !== 'down'; }

  /** minacciato: se è uno di quelli che reagiscono tira fuori l'arma. Vero se reagisce. */
  fightBack(x: number, z: number, fx: THREE.Group) {
    if (!this.alive) return false;
    if (this.state === 'armed') return true;
    this.brave ??= Math.random() < this.braveP;
    if (!this.brave) return false;
    if (this.guard) this.home = null; // lascia il posto
    this.draw(this.guard ? GUARD_GUN : pick(SIDEARMS), fx);
    this.threat.set(x, z);
    return true;
  }
  /** tira fuori l'arma */
  draw(g: { id: string; dmg: number; rps: number }, fx: THREE.Group) {
    if (!this.gun) {
      const mesh = new THREE.Mesh(gunGeo(g.id), GUN_MAT);
      mesh.castShadow = true; mesh.visible = false;
      this.gun = { mesh, dmg: g.dmg, rps: g.rps };
    }
    this.gun.mesh.geometry = gunGeo(g.id); this.gun.dmg = g.dmg; this.gun.rps = g.rps;
    fx.add(this.gun.mesh);
    this.state = 'armed'; this.giveT = 0; this.armT = 0; this.blindT = 0; this.shotT = DRAW + 0.15 + Math.random() * 0.3;
  }
  /** agente: mette via l'arma */
  holster() { this.chase = false; this.state = 'go'; }
  /** mette il berretto sull'osso della testa */
  wearCap() {
    this.root.updateMatrixWorld(true);
    const h = this.neck[1], m = new THREE.Mesh(this.guard && !this.officer ? cap(0x3a3f2f, 0x17181c) : cap(0x1c2f57, 0xf2f4f7), CAP_MAT);
    // in un inseguimento ce ne sono sei vicini: modello leggero già da 6 m, e da lontano niente occhi né capelli
    for (const q of this.meshes) {
      if ((q as THREE.SkinnedMesh).isSkinnedMesh) useLod(q, 6);
      else if (!this.details.includes(q)) { q.castShadow = false; this.details.push(q); }
    }
    m.position.copy(this.headPos(new THREE.Vector3())).y += 0.075 * this.height;
    m.position.z += 0.012;
    m.scale.setScalar(this.height);
    m.updateMatrix();
    m.applyMatrix4(h.matrixWorld.clone().invert());
    h.add(m);
    this.meshes.push(m);
  }
  /** ogni frame mentre combatte: sta di fronte al bersaglio e spara se lo vede. Ritorna il colpo sparato. */
  fight(dt: number, target: THREE.Vector3, moving: number, canHit: boolean, world: Collider, low = false): NpcShot | null {
    const g = this.gun!;
    this.armT += dt; this.shotT -= dt;
    this.threat.set(target.x, target.z);
    const dx = target.x - this.pos.x, dz = target.z - this.pos.z, d = Math.hypot(dx, dz) || 0.001;
    // banconi e tavoli non coprono chi sta in piedi: si spara ad altezza petto
    const sees = canHit && d < 40 && !hidden(world, this.pos.x, this.pos.z, target.x, target.z, this.pos.y, low);
    this.blindT = sees ? 0 : this.blindT + dt;
    this.chase = !this.home && this.armT > DRAW && (!sees || d > 14) && d > 3;
    if (this.blindT > GIVE_UP_FIGHT && !this.cop && !this.guard) { this.calm(); return null; }
    this.aimAt.copy(target);
    if (!sees || this.shotT > 0 || this.armT < DRAW) return null;
    this.shotT = (1 / g.rps) * (0.8 + Math.random() * 0.5);
    // da vicino prende spesso, da lontano o se Santiago corre molto meno
    const hit = Math.random() < Math.max(0.12, 0.7 - d * 0.03) * (this.cop ? 0.55 : this.guard ? 0.8 : 1) * (moving > 4.5 ? 0.5 : moving > 2.5 ? 0.75 : 1);
    const from = g.mesh.localToWorld(new THREE.Vector3(0, 0.06, 0.2)), to = target.clone();
    if (!hit) to.add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 1.6)).addScaledVector(new THREE.Vector3(dx / d, 0, dz / d), 4);
    return { from, to, dmg: g.dmg, hit };
  }
  private chase = false;
  /** come sta al suo posto: seduto, a chiacchierare */
  pose: Anim | null = null;
  /** agente della caserma (per la polizia vale come gli altri) */
  officer = false;
  private via: { x: number; z: number } | null = null;
  private viaT = 0;
  /** stanze grandi: il prossimo punto della strada verso (x, z); altrove si va dritti */
  private steer(world: Collider, x: number, z: number, y: number, dt: number) {
    if (!world.toward) return { x, z };
    this.viaT -= dt;
    if (this.viaT <= 0) { this.viaT = 0.18 + Math.random() * 0.08; this.via = world.toward(this.pos, x, z, y); }
    return this.via ?? { x, z };
  }
  /** mette via l'arma e torna a quello che faceva */
  calm() {
    if (this.state !== 'armed') return;
    this.chase = false;
    if (this.home) this.state = 'stand'; else this.flee(this.threat.x, this.threat.y, 8);
  }

  /** si arrende: in ginocchio con le mani alzate (il negoziante solo dopo aver svuotato la cassa, prima resta in piedi) */
  surrender(x: number, z: number) {
    if (!this.alive || this.state === 'armed' || this.state === 'kneel' || this.giveT > 0) return;
    this.threat.set(x, z);
    if (this.register && !this.robbed) { this.state = 'hands'; return; }
    this.state = 'kneel'; this.lowWait = this.register ? 0 : Math.random() * 0.5;
    // il ginocchio arriva a terra: si scende della lunghezza dello stinco (non dell'altezza di adesso, che cambia a ogni passo)
    this.root.updateMatrixWorld(true);
    this.drop = this.legs[1].getWorldPosition(_a).distanceTo(this.legs[2].getWorldPosition(_b)) - 0.035;
  }
  /** scappa da (x, z) (chi è in un negozio non scappa: si arrende) */
  flee(x: number, z: number, time = 12) {
    if (this.state === 'down') return;
    if (this.captive) { this.surrender(x, z); return; }
    this.state = 'flee'; this.timer = time; this.threat.set(x, z); this.giveT = 0;
    this.heading = Math.atan2(this.pos.x - x, this.pos.z - z);
  }
  /** colpito da un proiettile (dir: direzione del colpo). Vero se muore. */
  hit(damage: number, dir: THREE.Vector3) {
    if (!this.alive) { this.spinV += (Math.random() - 0.5) * 2; return false; }
    if (this.beaten && damage <= 45) return false; // si è già arreso: un pugno di troppo non lo ammazza
    if (this.fists && damage <= 45) {
      this.hp = Math.max(1, this.hp - damage); this.flinch = 0.3; this.flinchDir.set(dir.x, dir.z).normalize(); this.jab = 0;
      if (this.hp <= 1) { this.fists = false; this.beaten = true; this.goal = null; this.speed = 0; this.surrender(this.pos.x - dir.x, this.pos.z - dir.z); }
      return false;
    }
    this.hp -= damage;
    if (this.hp <= 0) { this.die(dir.x, dir.z, 1.2 + damage / 60); return true; }
    if (this.state === 'armed' || this.cop || this.guard) { this.flinch = 0.3; this.flinchDir.set(dir.x, dir.z).normalize(); if (!this.guard) this.shotT = Math.max(this.shotT, 0.35); return false; }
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
  /** la testa esplode: l'osso si rimpicciolisce (viso e capelli compresi) e resta il moncone */
  loseHead() {
    this.headless = true;
    const stump = new THREE.Mesh(STUMP_GEO, STUMP_MAT);
    stump.position.copy(this.neck[1].position);
    this.neck[0].add(stump);
  }
  private die(dx: number, dz: number, push: number) {
    const l = Math.hypot(dx, dz) || 1;
    this.state = 'down'; this.timer = 0; this.hp = 0; this.giveT = 0; this.phoning = false;
    this.sees = false; this.goal = null;
    this.onDeath?.(this);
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
        if (d > 0.5) { const g = this.steer(world, this.threat.x, this.threat.y, this.pos.y, dt); turnTo = Math.atan2(g.x - this.pos.x, g.z - this.pos.z); want = 0.9; }
        else if (this.timer <= 0) { this.state = 'stand'; this.timer = 3 + Math.random() * 6; }
        break;
      }
      case 'stand':
        if (this.suspect) { turnTo = Math.atan2(this.suspect.x - this.pos.x, this.suspect.z - this.pos.z); if ((this.suspect.t -= dt) <= 0) this.suspect = null; }
        else if (this.home) { turnTo = this.home.heading; if (this.watch >= 0) turnTo += Math.sin((this.watch += dt) * 0.45) * 0.75; }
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
      case 'kneel':
        if (this.low < 0.5) turnTo = Math.atan2(this.threat.x - this.pos.x, this.threat.y - this.pos.z);
        this.lowWait -= dt;
        if (this.lowWait <= 0) this.low = Math.min(1, this.low + dt * 1.9);
        this.giveT = Math.max(0, this.giveT - dt);
        break;
      case 'armed':
        const aim = this.chase ? this.steer(world, this.threat.x, this.threat.y, this.aimAt.y - 1.25, dt) : { x: this.threat.x, z: this.threat.y };
        turnTo = Math.atan2(aim.x - this.pos.x, aim.z - this.pos.z) + (this.chase && this.stuck > 0.3 ? (this.side * Math.PI) / 2.5 : 0);
        want = this.chase ? (this.cop ? 4.4 : this.guard ? 3.6 : 3) : 0;
        break;
      case 'go': {
        // agente: verso dove gli dice police.ts, girando attorno agli ostacoli
        const g = this.goal;
        if (!g) break;
        const to = g.v ? this.steer(world, g.x, g.z, g.y ?? this.pos.y, dt) : g;
        turnTo = Math.atan2(to.x - this.pos.x, to.z - this.pos.z) + (g.v && this.stuck > 0.25 ? (this.side * Math.PI) / 2.3 : 0);
        want = Math.hypot(g.x - this.pos.x, g.z - this.pos.z) < (g.h === undefined ? 0.6 : 0.25) ? 0 : g.v;
        if (!want && g.h !== undefined) turnTo = g.h;
        if (this.stuck > 1.6) { this.side = -this.side; this.stuck = 0.3; }
        break;
      }
      case 'down': {
        this.timer += dt * 2; // conta il tempo da a terra (timer cresce)
        this.fall(dt, world);
        break;
      }
    }
    if (this.low > 0 && this.state !== 'kneel' && this.state !== 'down') this.low = Math.max(0, this.low - dt * 2.5);
    if (this.flinch > 0) this.flinch -= dt;
    if (turnTo !== null) {
      const d = Math.atan2(Math.sin(turnTo - this.heading), Math.cos(turnTo - this.heading));
      this.heading += d * Math.min(1, dt * (this.state === 'flee' || this.state === 'armed' || this.state === 'go' ? 8 : 5));
    }
    this.speed += (want - this.speed) * Math.min(1, dt * 6);
    if (this.speed > 0.01 && this.state !== 'down') {
      const nx = this.pos.x + Math.sin(this.heading) * this.speed * dt, nz = this.pos.z + Math.cos(this.heading) * this.speed * dt;
      const r = resolveCircle(nx, nz, RADIUS, world.obstaclesNear(nx, nz, 1.5, this.near, this.pos.y));
      const moved = Math.hypot(r.x - this.pos.x, r.z - this.pos.z);
      this.stuck = moved < this.speed * dt * 0.3 ? this.stuck + dt : Math.max(0, this.stuck - dt);
      if (!world.isWater(r.x, r.z)) { this.pos.x = r.x; this.pos.z = r.z; if (world.groundAt) this.pos.y = world.groundAt(r.x, r.z, this.pos.y); }
      else this.stuck += dt;
      // camminando: bloccato contro un muro → torna indietro sullo stesso marciapiede
      if (this.state === 'walk' && this.stuck > 1.5 && this.from && this.to) { [this.from, this.to] = [this.to, this.from]; this.side = -this.side; this.pickNext(); this.stuck = 0; }
      if (this.state === 'wander' && this.stuck > 1.5) { this.state = 'stand'; this.timer = 2; this.stuck = 0; }
    }
    // animazione
    if (this.state !== 'down') {
      if (this.speed < 0.2) this.play(this.pose && (this.state === 'stand' || this.actor) ? this.pose : 'Idle_Loop');
      else if (this.speed < 2.4) this.play('Walk_Loop', this.speed / 1.7 * 0.9);
      else this.play('Sprint_Loop', this.speed / 6);
    }
    this.skip = (this.skip + 1) % 2;
    // chi è a terra si muove ancora (braccia e gambe) e va aggiornato ogni volta
    if (!cheap || this.skip === 0 || (this.state === 'down' && !this.landed)) this.mixer.update(cheap ? dt * 2 : dt);
    this.sync();
    if (this.low > 0 && this.state !== 'down') this.kneelPose();
    if (this.state === 'kneel' && this.phoning && this.giveT <= 0) this.phonePose();
    else if (this.state === 'hands' || this.state === 'kneel') this.handsUp();
    else if (this.state === 'armed') this.aimPose();
    else if (this.state === 'down') this.deathPose();
    else if (this.jab > 0) { this.jab -= dt; this.reach(Math.sin(Math.min(1, Math.max(0, this.jab) / 0.4) * Math.PI), 0.1); }
    else if (this.offer > 0.02) this.reach(this.offer, -0.12);
    else if (this.swing > 0) { this.swing -= dt; racketSwing(this.arms[3], this.arms[4], this.arms[5], this.heading, 1 - Math.max(0, this.swing) / 0.45); }
    if (this.gun) this.gun.mesh.visible = this.state === 'armed' && this.armT > DRAW * 0.45;
    if (this.headless) { this.neck[1].scale.setScalar(0.001); this.neck[1].updateMatrixWorld(true); }
  }

  /** caduta: spinta del colpo, rotazione attorno ai piedi che accelera, urto a terra e assestamento */
  private fall(dt: number, world: Collider) {
    if (this.push > 0.05) {
      // a passi corti: scagliato forte non deve saltare oltre un muro
      const steps = Math.ceil((this.push * dt) / 0.2), step = (this.push * dt) / steps;
      for (let i = 0; i < steps; i++) {
        const nx = this.pos.x + this.fallDir.x * step, nz = this.pos.z + this.fallDir.y * step;
        const obs = world.obstaclesNear(nx, nz, 1.5, this.near, this.pos.y), own = this.ignore ? obs.indexOf(this.ignore) : -1;
        if (own >= 0) obs.splice(own, 1);
        const r = resolveCircle(nx, nz, RADIUS, obs);
        if (!world.isWater(r.x, r.z)) { this.pos.x = r.x; this.pos.z = r.z; }
      }
      this.push *= Math.exp(-dt * (this.landed ? 9 : this.air > 0 ? 0.8 : 2.5));
    }
    if (!this.landed || this.push > 0.05) {
      // cadendo lungo disteso la testa non entra nei muri (sotto banconi e tavoli invece può finire)
      // (la linea piedi-testa e non un punto: cadendo forte la testa passerebbe il muro in un fotogramma)
      const l = 1.65 * this.height * Math.sin(this.tilt) + 0.14, { x: fx, y: fz } = this.fallDir, { x, z } = this.pos;
      const tall = world.buildingsNear(x + fx * l * 0.5, z + fz * l * 0.5, l + 0.5, this.near, this.pos.y).filter((p) => (world.topOf?.(p) ?? Infinity) > 1.5);
      const free = (dx: number, dz: number) => Math.min(1, ...tall.map((p) => segmentHitsPoly(x, z, x + dx, z + dz, p)));
      const back = l * (1 - free(fx * l, fz * l));
      if (back > 0) { const k = back * free(-fx * (back + RADIUS), -fz * (back + RADIUS)); this.pos.x -= fx * k; this.pos.z -= fz * k; }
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
      // (chi era in ginocchio cade con le gambe ancora piegate)
      pointBone(c, f, g(thigh.clone().addScaledVector(fwd, -(1 - k) * (0.7 + this.low * 3) - k * Math.max(0, r) * 0.4).normalize()));
    }
    // la testa si gira da un lato
    pointBone(this.neck[0], this.neck[1], g(new THREE.Vector3().addScaledVector(up, 1).addScaledVector(left, L[4] * 0.8 * k).normalize()));
  }

  /** tira fuori l'arma dal fianco e la punta con tutte e due le mani */
  private aimPose() {
    const h = this.heading, left = new THREE.Vector3(Math.cos(h), 0, -Math.sin(h)), [ul, ll, hl, ur, lr, hr] = this.arms, mesh = this.gun!.mesh;
    this.root.updateMatrixWorld(true);
    const shoulder = ur.getWorldPosition(new THREE.Vector3()), dir = this.aimAt.clone().sub(shoulder).normalize();
    const k = Math.min(1, Math.max(0, (this.armT - DRAW * 0.45) / (DRAW * 0.55))), down = new THREE.Vector3(0, -1, 0).addScaledVector(left, -0.25).normalize();
    const d = lerpDir(new THREE.Vector3(), down, dir, k * k * (3 - 2 * k));
    pointBone(ur, lr, d); pointBone(lr, hr, d);
    if (k > 0.6) {
      const hand = hr.getWorldPosition(new THREE.Vector3());
      pointBone(ul, ll, hand.clone().sub(ul.getWorldPosition(new THREE.Vector3())).addScaledVector(left, 0.12).add(new THREE.Vector3(0, -0.12, 0)).normalize());
      pointBone(ll, hl, hand.clone().sub(ll.getWorldPosition(new THREE.Vector3())).normalize());
    }
    hr.getWorldPosition(mesh.position).addScaledVector(d, 0.05);
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), d, UP).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
    mesh.updateMatrixWorld();
  }

  /** gambe in ginocchio: cosce dritte, stinchi e piedi stesi all'indietro sul pavimento */
  private kneelPose() {
    const h = this.heading, left = new THREE.Vector3(Math.cos(h), 0, -Math.sin(h)), fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h)), k = this.low * this.low * (3 - 2 * this.low);
    const [tl, cl, fl, tr, cr, fr] = this.legs;
    for (const [t, c, f, b, s] of [[tl, cl, fl, this.balls[0], 1], [tr, cr, fr, this.balls[1], -1]] as const) {
      const thigh = new THREE.Vector3(0, -1, 0).addScaledVector(left, s * 0.1).addScaledVector(fwd, 0.5 * Math.sin(k * Math.PI)).normalize();
      pointBone(t, c, thigh, Math.min(1, k * 4));
      const shin = new THREE.Vector3(0, -Math.cos(k * 1.5), 0).addScaledVector(fwd, -Math.sin(k * 1.5)).addScaledVector(left, s * 0.05).normalize();
      pointBone(c, f, shin, Math.min(1, k * 4));
      pointBone(f, b, new THREE.Vector3(0, -0.1, 0).addScaledVector(fwd, -1), k);
    }
  }
  /** telefono all'orecchio, l'altra mano alzata, testa china */
  private phonePose() {
    const h = this.heading, left = new THREE.Vector3(Math.cos(h), 0, -Math.sin(h)), fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
    const [ul, ll, hl, ur, lr, hr] = this.arms;
    pointBone(this.neck[0], this.neck[1], new THREE.Vector3(0, 1, 0).addScaledVector(fwd, 0.45).addScaledVector(left, -0.15).normalize());
    pointBone(ul, ll, new THREE.Vector3(0, 0.3, 0).addScaledVector(left, 0.8).addScaledVector(fwd, 0.4));
    pointBone(ll, hl, new THREE.Vector3(0, 1, 0).addScaledVector(fwd, 0.15));
    pointBone(ur, lr, new THREE.Vector3(0, -0.55, 0).addScaledVector(left, -0.55).addScaledVector(fwd, 0.55));
    const ear = this.neck[1].getWorldPosition(new THREE.Vector3()).addScaledVector(left, -0.13).addScaledVector(fwd, 0.03).add(new THREE.Vector3(0, 0.05, 0));
    pointBone(lr, hr, ear.sub(lr.getWorldPosition(new THREE.Vector3())).normalize());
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
      this.root.position.y = this.pos.y + (this.tilt / (Math.PI / 2)) * 0.13 + this.air - this.sunk * Math.cos(this.tilt);
    } else if (this.flinch > 0 || this.low > 0) {
      this.root.position.y -= this.sunk;
      if (this.flinch <= 0) return;
      // sobbalzo del colpo
      _q2.setFromAxisAngle(_a.set(this.flinchDir.y, 0, -this.flinchDir.x), Math.sin((this.flinch / 0.3) * Math.PI) * 0.25);
      this.root.quaternion.premultiply(_q2);
    }
  }

  /** seduto in un'auto (root appesa alla carrozzeria) */
  ride(dt: number) { this.speed = 0; this.play('Sitting_Idle_Loop'); this.mixer.update(dt); }

  dispose() {
    this.mixer.stopAllAction();
    this.root.removeFromParent();
    this.gun?.mesh.removeFromParent();
    // ogni scheletro ha una texture delle ossa sulla scheda grafica: va liberata
    for (const m of this.meshes) (m as THREE.SkinnedMesh).skeleton?.dispose?.();
    // le geometrie dei vestiti e i materiali sono condivisi; l'indice del corpo è in cache
  }
}

// ---------- sangue: schizzi (un solo oggetto di punti) e pozze sotto i corpi ----------
const DROPS = 420, MAX_POOLS = 10, GIBS = 48;
const STUMP_GEO = new THREE.SphereGeometry(0.06, 10, 8).scale(1, 0.55, 1), STUMP_MAT = new THREE.MeshStandardMaterial({ color: 0x6a0407, roughness: 0.35 });
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _s = new THREE.Vector3();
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
    this.gibs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.4 }), GIBS);
    for (let i = 0; i < GIBS; i++) { this.gibs.setMatrixAt(i, _m.makeScale(0, 0, 0)); this.gibs.setColorAt(i, new THREE.Color(i % 5 ? (i % 2 ? 0x7a0508 : 0x540204) : 0xc9a79a)); }
    this.gibs.frustumCulled = false; this.gibs.visible = false;
    this.root.add(this.gibs);
  }
  /** pezzetti di una testa esplosa: volano, cadono e restano a terra per un po' */
  private gibs: THREE.InstancedMesh;
  private bits: { p: THREE.Vector3; v: THREE.Vector3; s: number; r: number; t: number; i: number }[] = [];
  private nextBit = 0;
  /** esplosione di sangue in ogni direzione, più forte verso dir */
  burst(p: THREE.Vector3, dir: THREE.Vector3) {
    for (let k = 0; k < 170; k++) {
      const i = this.next; this.next = (this.next + 1) % DROPS;
      const a = Math.random() * 6.28, u = Math.random() * 2 - 1, w = Math.sqrt(1 - u * u), s = 1 + Math.random() * 3.2, f = Math.random() * 3;
      this.pos.set([p.x + Math.cos(a) * w * 0.08, p.y + u * 0.08, p.z + Math.sin(a) * w * 0.08], i * 3);
      this.vel.set([Math.cos(a) * w * s + dir.x * f, u * s + 1.6, Math.sin(a) * w * s + dir.z * f], i * 3);
      this.life[i] = 0.7 + Math.random() * 0.7;
    }
    for (let k = 0; k < 16; k++) {
      const i = this.nextBit; this.nextBit = (this.nextBit + 1) % GIBS;
      this.bits = this.bits.filter((b) => b.i !== i);
      const a = Math.random() * 6.28, s = 0.8 + Math.random() * 2.2;
      this.bits.push({ p: p.clone(), v: new THREE.Vector3(Math.cos(a) * s + dir.x * 2 * Math.random(), 1 + Math.random() * 3, Math.sin(a) * s + dir.z * 2 * Math.random()), s: 0.012 + Math.random() * 0.026, r: Math.random() * 6, t: 0, i });
    }
    this.gibs.visible = true;
  }
  private moveBits(dt: number) {
    if (!this.bits.length) return;
    for (const b of this.bits) {
      b.t += dt;
      if (b.v.lengthSq() > 0) {
        b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); b.r += dt * 9;
        if (b.p.y < ROAD_Y + b.s * 0.6 && b.v.y < 0) { b.p.y = ROAD_Y + b.s * 0.6; if (b.v.y < -1.5) { b.v.y *= -0.3; b.v.x *= 0.5; b.v.z *= 0.5; } else b.v.set(0, 0, 0); }
      } else if (b.t < 24) continue;
      // dopo 25 secondi spariscono rimpicciolendosi
      const k = b.s * Math.min(1, Math.max(0, 26 - b.t));
      this.gibs.setMatrixAt(b.i, _m.compose(b.p, _q.setFromEuler(_e.set(b.r, b.r * 0.7, 0)), _s.set(k, k * 0.7, k * 1.2)));
      this.gibs.instanceMatrix.needsUpdate = true;
    }
    this.bits = this.bits.filter((b) => b.t < 26);
    if (!this.bits.length) this.gibs.visible = false;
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
  clear() { this.bits.length = 0; this.gibs.visible = false; for (const p of this.pools) this.root.remove(p.mesh); this.pools.length = 0; this.life.fill(0); this.pos.fill(-1000); }
  update(dt: number) {
    this.moveBits(dt);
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

/** soldi in tasca a un passante */
const pocketMoney = () => 10 + Math.floor(Math.random() * 12) * 10;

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
  /** dove sta Santiago, quanto corre e se lo si può colpire (non in auto, non morto): lo dice main */
  readonly foe = { pos: new THREE.Vector3(), speed: 0, ok: false, /** accovacciato */ low: false };
  /** quanti passanti al massimo (meno durante un inseguimento) */
  maxStreet = MAX_STREET;
  /** qualcuno è morto, o è stato ferito ma è vivo (per la polizia) */
  onDeath?: (p: Person) => void;
  onHurt?: (p: Person) => void;
  /** un passante ha sparato */
  onShot?: (s: NpcShot) => void;
  /** il negoziante (primo della lista nei negozi) */
  get keeper() { return this.shop.find((p) => p.register) ?? null; }
  /** cassa aperta? (il negoziante l'ha aperta per la rapina) */
  get tillOpen() { const k = this.keeper; return this.tillTaken || !!k && k.robbed && k.alive && (k.giveT < GIVE_TIME + ROB_EXTRA - 0.9); }

  /** cassa svuotata da Santiago (il cassetto resta aperto) */
  private tillTaken = false;
  /** negoziante morto: da dietro il bancone (spot, il suo posto) si può prendere l'incasso */
  canTakeTill(x: number, z: number, spot: { x: number; z: number }) {
    const k = this.keeper;
    return !!k && !k.alive && this.till > 0 && Math.hypot(x - spot.x, z - spot.z) < 1;
  }
  takeTill() {
    const k = this.keeper!, n = this.till;
    this.till = 0; this.tillTaken = true;
    this.flyNote(new THREE.Vector3(k.register!.x, 1.15, k.register!.z), n, k);
  }
  /** corpo di chi ha reagito sparando, a portata di mano e non ancora frugato */
  lootable(x: number, z: number, list: Person[]) {
    return list.find((p) => !p.alive && p.gun && !p.robbed && !p.register && p.landed
      && Math.hypot(p.pos.x + p.fallDir.x * 0.8 - x, p.pos.z + p.fallDir.y * 0.8 - z) < 1.4) ?? null;
  }
  loot(p: Person) {
    p.robbed = true;
    this.flyNote(new THREE.Vector3(p.pos.x + p.fallDir.x * 0.8, 0.25, p.pos.z + p.fallDir.y * 0.8), pocketMoney(), p);
  }
  private flyNote(from: THREE.Vector3, amount: number, p: Person) {
    const mesh = new THREE.Mesh(NOTE_GEO, NOTE_MAT);
    if (p.register) mesh.scale.set(1.4, 6, 1.4);
    mesh.position.copy(from);
    this.fx.add(mesh);
    this.notes.push({ mesh, from, t: 0, amount, p });
  }

  constructor(private world: ChunkManager) { this.root.name = 'passanti'; this.phone.visible = false; this.fx.add(this.blood.root, this.phone); }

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
      wardrobe.prepare(UNIFORM); wardrobe.prepare(GUARD); wardrobe.prepare(CASHIER);
      while (wardrobe.warming) wardrobe.warm(1000);
      await wardrobe.whenReady();
      // tutti gli altri vestiti si preparano poi in sottofondo nel worker, senza toccare i fotogrammi
      for (const top of new Set(TOPS)) for (const legs of new Set(LEGS)) for (const shoes of new Set(SHOES)) wardrobe.prepare({ ...tp.starters[0], top, legs, shoes });
    }
  }

  /** un passante nuovo con un aspetto a caso */
  create(dressed?: Look) {
    const t = pick(this.templates);
    // solo vestiti già calcolati: così nascere costa meno di un millisecondo (prima 20-60 ms, gli scatti in giro)
    let look = randomLook(t.female);
    for (let i = 0; i < 30 && !t.wardrobe.ready(look); i++) look = randomLook(t.female);
    if (!t.wardrobe.ready(look)) look = { ...pick(t.starters), hairColor: pick(COLORS.hair), topColor: pick(COLORS.top), legsColor: pick(COLORS.legs), shoesColor: pick(COLORS.shoes) };
    if (dressed) look = { ...dressed, hair: t.female ? 'Hair_BuzzedFemale' : dressed.hair, hairColor: pick(COLORS.hair.filter((c) => c !== '#8c2f22')) /* il rosso tinto stona su chi lavora */ };
    const p = new Person(t, look, pick(SKIN));
    p.onDeath = (q) => this.onDeath?.(q);
    // la pozza sotto il busto (il corpo cade ruotando attorno ai piedi)
    p.onLand = (q) => this.blood.pool(q.pos.x + q.fallDir.x * 0.95 * q.height, q.pos.z + q.fallDir.y * 0.95 * q.height, this.shop.includes(q) ? q.pos.y + 0.02 : undefined);
    return p;
  }

  /** un agente in (x, z): in strada, o dentro un negozio */
  addCop(x: number, z: number, heading: number, special = false, room?: Interior) {
    const p = this.create(special ? SQUAD : UNIFORM);
    p.cop = true; p.hp = special ? 170 : 120; p.state = 'go';
    p.wearCap();
    p.place(x, z, heading);
    if (room) { this.shop.push(p); room.scene.add(p.root); } else { this.street.push(p); this.root.add(p.root); }
    return p;
  }
  /** un compagno di gioco negli impianti sportivi (play.ts): va dove gli si dice, ma scappa come tutti */
  addPlayer(x: number, z: number, heading: number) {
    const p = this.create(); p.state = 'go'; p.place(x, z, heading); this.street.push(p); this.root.add(p.root);
    return p;
  }
  /** Nicolò che scende dall'auto riportata: sempre uguale, poi se ne va per la sua strada */
  addNicolo(x: number, z: number, heading: number) {
    const t = this.templates.find((q) => !q.female) ?? this.templates[0], p = new Person(t, { ...t.starters[0], hairColor: '#2a211c', topColor: '#34506b', legsColor: '#2b3242' }, SKIN[0]);
    p.onDeath = (q) => this.onDeath?.(q); p.state = 'go'; p.place(x, z, heading); this.street.push(p); this.root.add(p.root);
    this.releaseCop(p);
    return p;
  }
  /** attore di una missione, col suo aspetto fisso; null se i vestiti non sono ancora pronti */
  addActor(look: Look, female: boolean, skin: number, x: number, z: number, heading: number, height?: number) {
    const t = this.templates.find((q) => q.female === female)!;
    if (!t.wardrobe.ready(look)) { t.wardrobe.prepare(look); return null; }
    const p = new Person(t, look, ACTOR_SKIN[skin], height ?? (female ? 0.97 : 1.01));
    p.onDeath = (q) => this.onDeath?.(q); p.onLand = (q) => this.blood.pool(q.pos.x + q.fallDir.x * 0.95 * q.height, q.pos.z + q.fallDir.y * 0.95 * q.height);
    p.actor = true; p.brave = false; p.state = 'go'; p.place(x, z, heading); this.street.push(p); this.root.add(p.root);
    return p;
  }
  /** l'attore sale: seduto nel punto `seat` dell'auto */
  board(p: Person, car: THREE.Group, seat: THREE.Vector3) {
    const i = this.street.indexOf(p); if (i >= 0) this.street.splice(i, 1);
    car.add(p.root); p.root.position.copy(seat); p.root.rotation.set(0, 0, 0); p.shadows = false; p.face = true; p.ride(0.3);
  }
  /** e scende */
  alight(p: Person, x: number, z: number, heading: number) { this.root.add(p.root); if (!this.street.includes(p)) this.street.push(p); p.place(x, z, heading); p.goal = null; }
  /** fine della missione: torna un passante, o sparisce */
  dropActor(p: Person, gone: boolean) {
    if (!gone && p.alive && this.street.includes(p)) { p.actor = false; p.pose = null; this.releaseCop(p); return; }
    if (p.alive || gone) { const i = this.street.indexOf(p); if (i >= 0) this.street.splice(i, 1); p.dispose(); } else p.actor = false;
  }
  /** toglie subito un agente (risalito in auto, o non serve più) */
  dropCop(p: Person) {
    const i = this.street.indexOf(p);
    if (i >= 0) { this.street.splice(i, 1); p.dispose(); }
  }
  /** caccia finita: l'agente rimasto a piedi se ne va sul marciapiede come un passante */
  releaseCop(p: Person) { if (p.alive) { p.goal = null; p.sees = false; p.state = 'walk'; p.lost = true; } }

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

  /** qualcuno che arriva a piedi in (x, z) (il proprietario di un'auto: vehicle/hotwire.ts) */
  arrive(x: number, z: number, heading: number) {
    const p = this.create(); p.place(x, z, heading); p.state = 'go';
    this.street.push(p); this.root.add(p.root); return p;
  }

  // ---------- negozi ----------
  enterShop(interior: Interior) {
    this.leaveShop();
    this.blood.clear();
    const add = (p: Person) => { this.shop.push(p); interior.scene.add(p.root); return p; };
    this.shopSpots = interior.spots;
    if (interior.kind === 'home') return; // a casa non c'è nessuno
    this.tillTaken = false; this.robbing = false;
    for (const s of interior.staff) {
      const p = add(this.create(s.look && LOOKS[s.look]));
      p.home = s; p.state = 'stand'; p.pose = s.pose ?? null;
      if (s.look === 'agente') { p.officer = p.guard = p.brave = true; p.hp = 140; p.wearCap(); } else { p.captive = true; p.brave = false; }
      p.place(s.x, s.z, s.heading, s.y ?? 0);
    }
    const spotsOf = () => [...interior.spots].sort(() => Math.random() - 0.5);
    const customers = (n: number) => {
      const spots = spotsOf();
      for (let i = 0; i < n && i < spots.length; i++) {
        const c = add(this.create());
        c.place(spots[i][0], spots[i][1], Math.random() * 6.28);
        c.state = 'stand'; c.timer = Math.random() * 4; c.brave = false; c.captive = true; // si ribella solo il negoziante
        c.threat.set(...(spots[(i + 1) % spots.length] as [number, number]));
      }
    };
    if (!interior.register) { customers(interior.crowd); return; }
    const k = add(this.create(interior.keeperLook ? LOOKS[interior.keeperLook] : undefined));
    k.home = interior.keeper;
    k.register = interior.register ? { x: interior.register.x, z: interior.register.z } : null;
    k.place(interior.keeper.x, interior.keeper.z, interior.keeper.heading);
    k.state = 'stand';
    const braveP = interior.shop?.shop.t === 'armeria' ? 1 : BRAVE;
    k.braveP = braveP; k.captive = true;
    for (const g of interior.posts) {
      const p = add(this.create(GUARD));
      p.guard = true; p.brave = true; p.hp = GUARD_HP; p.home = g; p.state = 'stand'; p.watch = Math.random() * 14;
      p.wearCap(); p.place(g.x, g.z, g.heading);
    }
    // con le guardie ci sono meno clienti: il telefono non regge troppa gente da vicino
    customers(interior.crowd || 1 + Math.floor(Math.random() * (interior.posts.length ? 2 : 4)));
  }
  private shopSpots: [number, number][] = [];
  private phone = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.15, 0.075), new THREE.MeshStandardMaterial({ color: 0x15161a, emissive: 0xff2d8a, emissiveIntensity: 0.25, roughness: 0.3 }));
  leaveShop() {
    for (const p of this.shop) p.dispose();
    this.shop.length = 0;
    for (const n of this.notes) this.fx.remove(n.mesh);
    this.notes.length = 0;
    this.blood.clear();
    this.phone.visible = false;
  }

  // ---------- reazioni ----------
  /** rapina in corso in questo negozio (si resta in ginocchio finché Santiago non esce) */
  robbing = false;
  onRobbery?: () => void;
  /** comincia la rapina: il negoziante si ribella o alza le mani, i clienti in ginocchio */
  private robbery(x: number, z: number) {
    if (this.robbing || !this.shop.length) return;
    this.robbing = true;
    for (const p of this.shop) if (p.captive && p.alive && !(p.register && p.fightBack(x, z, this.fx))) p.surrender(x, z);
    this.onRobbery?.();
  }
  /** chi può telefonare: un ostaggio già in ginocchio */
  kneeling() { return this.shop.filter((p) => p.alive && p.state === 'kneel' && p.low >= 1 && p.giveT <= 0); }
  /** tutti quelli entro r metri da (x, z) che vedono o sentono: scappano */
  scare(x: number, z: number, r: number, list = this.street) {
    for (const p of list) {
      if (!p.alive || p.cop || p.actor || p.state === 'hands' || p.state === 'armed' || p.home) continue;
      const d = Math.hypot(p.pos.x - x, p.pos.z - z);
      if (d < r) p.flee(x, z);
    }
    if (list === this.shop) this.robbery(x, z);
  }
  /** chi vede un'arma in mano a qualcuno in (x, z): scappa solo se è a pochi passi e guarda da quella parte (o se gli è addosso) */
  seeGun(x: number, z: number, list: Person[]) {
    for (const p of list) {
      if (!p.alive || p.cop || p.actor || p.state === 'flee' || p.state === 'hands' || p.state === 'armed' || p.home) continue;
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > (this.foe.low ? SEE_GUN * 0.5 : SEE_GUN)) continue; // accovacciati ci si avvicina di più
      const facing = (dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / (d || 1);
      // chi corre si sente anche alle spalle; accovacciati alle spalle non se ne accorge nessuno
      if (facing > 0.5 || (!this.foe.low && (d < 1.2 || this.foe.speed > 4.5))) p.flee(x, z);
    }
  }
  /** si arrende solo se ha Santiago davanti, a un paio di passi (chi è già con le mani alzate resta fermo finché è sotto tiro) */
  private givesUp(p: Person, x: number, z: number) {
    const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
    if (p.state === 'hands') return d < GIVE_UP + 1.5;
    if (p.state === 'kneel') return d < GIVE_UP;
    if (d > (p.home ? GIVE_UP + 0.5 : GIVE_UP)) return false; // il negoziante sta dietro il banco
    return (dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / (d || 1) > 0.4;
  }
  /** allarme: tutte le guardie impugnano l'arma */
  alertGuards() {
    for (const p of this.shop) if (p.guard && p.alive) p.fightBack(this.foe.pos.x, this.foe.pos.z, this.fx);
    this.robbery(this.foe.pos.x, this.foe.pos.z);
  }
  /** quanto le guardie notano Santiago che fa qualcosa di sospetto (0 = niente); chi lo nota si gira verso di lui */
  guardsNotice(room: Interior) {
    let best = 0;
    const { x, z } = this.foe.pos;
    for (const p of this.shop) {
      if (!p.guard || !p.alive) continue;
      const k = noticing(room, p.pos.x, p.pos.z, p.heading, x, z, this.foe, this.foe.low ? 14 : 24, 2, p.pos.y);
      if (k > 0) { p.suspect = { x, z, t: 1.5 }; best = Math.max(best, k); }
    }
    return best;
  }
  /** spari in un negozio: il negoziante che reagisce tira fuori l'arma */
  alarm(x: number, z: number) { for (const p of this.shop) if (p.home && p.alive) p.fightBack(x, z, this.fx); }
  /** pistola puntata addosso da vicino: chi reagisce tira fuori l'arma, gli altri mani alzate e consegna dei soldi (una volta sola); finita la minaccia scappa. Nei negozi basta puntarla a uno e si arrendono tutti */
  aimedAt(target: Person | null, x: number, z: number, list: Person[]) {
    const robs = list === this.shop && !!target?.alive && !target.cop;
    if (target && target.alive && !this.givesUp(target, x, z)) target = null;
    for (const p of list) {
      if (p.state === 'armed' || p.cop || p.actor) continue;
      if (p === target && p.alive) {
        if (p.state !== 'hands' && p.state !== 'kneel' && p.fightBack(x, z, this.fx)) continue;
        if (p.captive) p.surrender(x, z);
        else if (p.state !== 'hands') { p.state = 'hands'; p.timer = 0; }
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
          this.notes.push({ mesh: note, from: new THREE.Vector3(), t: -1, amount: p.register ? this.till : pocketMoney(), p });
          if (p.register) this.till = 0;
        }
      } else if (p.state === 'hands' && p.giveT <= 0) {
        p.flee(x, z);
      }
    }
    if (robs) this.robbery(x, z);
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
      if (v < 3 && p.cop) continue;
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
    const head = point.y - p.pos.y > 1.5 * p.height - p.sunk;
    const killed = p.hit(head ? damage * 3 : damage, dir);
    if (!killed) this.onHurt?.(p);
    if (!killed && !p.cop) p.fightBack(this.foe.pos.x, this.foe.pos.z, this.fx); // ferito: c'è chi risponde al fuoco
    this.blood.spray(point, dir, head ? 26 : 16);
    return killed;
  }

  /** schizzo di sangue (Santiago colpito) */
  bleed(at: THREE.Vector3, dir: THREE.Vector3) { this.blood.spray(at, dir, 10); }
  /** vero se un colpo all'altezza y prende la testa */
  isHead(p: Person, y: number) { return p.alive && y - p.pos.y > 1.5 * p.height - p.sunk; }
  /** colpo alla testa con un'arma pesante: esplode in sangue e pezzetti */
  blowHead(p: Person, dir: THREE.Vector3) {
    if (p.headless) return;
    const at = p.headPos(new THREE.Vector3());
    if (p.alive) p.hit(Math.max(p.hp, 150), dir);
    p.loseHead();
    this.blood.burst(at, dir);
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
      const y = origin.y + dir.y * t - p.pos.y, top = p.alive ? 1.85 * p.height - p.sunk : 0.35;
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
        if (!p || !p.alive || (p.state !== 'hands' && p.state !== 'kneel')) {
          if (p?.register) this.till += n.amount; // interrotto: l'incasso resta in cassa
          this.fx.remove(n.mesh); this.notes.splice(i, 1); continue; }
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
        p.lost = false;
        this.fighting(p, dt, inside);
        p.update(dt, inside, false);
        p.shadows = false;
        if (p.cop || p.guard) p.face = Math.hypot(p.pos.x - px, p.pos.z - pz) < 5;
      }
      // telefono nella mano di chi chiama
      const c = this.shop.find((p) => p.phoning && p.giveT <= 0);
      this.phone.visible = !!c;
      if (c) { c.hand.getWorldPosition(this.phone.position).y += 0.07; this.phone.rotation.set(0.25, c.heading, 0.1); }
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
      if ((d > (p.cop ? 170 : DESPAWN) && !p.actor) || (p.state === 'down' && p.timer > 60 && d > 30)) { p.dispose(); this.street.splice(i, 1); continue; }
      if (p.lost) { p.lost = false; this.anchor(p); }
      this.fighting(p, dt, this.world);
      p.update(dt, this.world, d > 30);
      p.shadows = d < 15;
      p.face = d < (p.cop ? 5 : 40);
    }
    const alive = this.street.filter((p) => p.state !== 'down' && !p.cop && !p.actor).length;
    if (alive < this.maxStreet) this.spawnStreet(px, pz, alive < MAX_STREET / 2 ? 12 : SPAWN_MIN);
  }

  private fighting(p: Person, dt: number, world: Collider) {
    if (p.state !== 'armed' || p.cop) return; // gli agenti li muove police.ts
    const s = p.fight(dt, this.foe.pos, this.foe.speed, this.foe.ok, world, this.foe.low);
    if (s) this.onShot?.(s);
  }

  /** posizioni da non investire (per il traffico) */
  positions() { return this.street.filter((p) => p.alive).map((p) => p.pos); }
}
