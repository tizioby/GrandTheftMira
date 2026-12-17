// Passanti: camminano sui marciapiedi e sui sentieri dei blocchi caricati, stanno nei negozi (negoziante e clienti),
// ognuno con un aspetto diverso (corpo da uomo o da donna, pelle, capelli, vestiti e colori a caso, altezza).
// Reagiscono alle armi: scappano se vedono una pistola, alzano le mani e danno soldi se gliela punti addosso,
// cadono se colpiti (da un proiettile o da un'auto).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { Wardrobe, COLORS, type Look } from '../player/outfit';
import { resolveCircle, type Collider } from '../world/collide';
import { buildRoadGraph, nodeKey, type RoadNode } from '../world/roadgraph';
import type { ChunkManager } from '../world/chunks';
import type { LineData } from '../world/terrain';
import type { Interior } from '../world/interior';

type Anim = 'Idle_Loop' | 'Walk_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop';
type State = 'walk' | 'idle' | 'flee' | 'hands' | 'down' | 'stand' | 'wander';

interface Template { scene: THREE.Object3D; clips: THREE.AnimationClip[]; wardrobe: Wardrobe; female: boolean }

const SKIN = ['#f3d6c1', '#e8be9c', '#d6a47e', '#bb845c', '#8f5c3c', '#603b27'];
const HAIR_M = ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_SimpleParted', 'Hair_Buzzed', 'none'];
const HAIR_F = ['Hair_Long', 'Hair_Buns', 'Hair_BuzzedFemale', 'Hair_Long', 'Hair_SimpleParted'];
const TOPS = ['tshirt', 'polo', 'shirt', 'hoodie', 'tracktop', 'jacket', 'leather', 'tank'];
const LEGS = ['jeans', 'cargo', 'chino', 'track', 'shorts', 'jeans', 'chino'];
const SHOES = ['sneakers', 'hightop', 'boots', 'dress', 'sneakers'];
const NO_WALK = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'steps']);
const PATHS = new Set(['footway', 'path', 'pedestrian', 'cycleway', 'track']);

const MAX_STREET = 14;
const SPAWN_MIN = 22, SPAWN_MAX = 70, DESPAWN = 95;
const RADIUS = 0.3;

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();

/** gira un osso perché punti (verso il figlio) nella direzione data, nello spazio del mondo */
export function pointBone(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3, weight = 1) {
  bone.updateWorldMatrix(true, true);
  const cur = child.getWorldPosition(v2).sub(bone.getWorldPosition(v1)).normalize();
  q3.setFromUnitVectors(cur, v1.copy(dir).normalize());
  const world = bone.getWorldQuaternion(q1);
  const parent = bone.parent!.getWorldQuaternion(q2).invert();
  const target = parent.multiply(q3.multiply(world));
  bone.quaternion.slerp(target, weight);
  bone.updateWorldMatrix(false, true);
}

export class Person {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  heading = 0;
  speed = 0;
  state: State = 'walk';
  timer = 0;
  /** ha già dato i soldi */
  robbed = false;
  from: RoadNode | null = null;
  to: RoadNode | null = null;
  side = 1;
  readonly threat = new THREE.Vector2();
  readonly height: number;
  private walkSpeed = 1.1 + Math.random() * 0.5;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current?: THREE.AnimationAction;
  private arms: THREE.Object3D[];
  private meshes: THREE.Mesh[] = [];
  private near: number[][] = [];
  private fallen = 0;
  private stuck = 0;
  private skip = 0;
  /** posto fisso (negoziante) */
  home: { x: number; z: number; heading: number } | null = null;

  constructor(t: Template, look: Look, skin: string) {
    const model = cloneSkinned(t.scene);
    t.wardrobe.dress(model, look, skin);
    this.height = (t.female ? 0.93 : 0.97) + Math.random() * 0.08;
    model.scale.setScalar(this.height);
    this.root.add(model);
    model.traverse((o) => { if ((o as THREE.Mesh).isMesh) { this.meshes.push(o as THREE.Mesh); o.frustumCulled = false; } });
    this.mixer = new THREE.AnimationMixer(model);
    for (const c of t.clips) this.actions.set(c.name, this.mixer.clipAction(c));
    const bone = (n: string) => model.getObjectByName(n)!;
    this.arms = ['upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r'].map(bone);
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
  get alive() { return this.state !== 'down'; }

  /** scappa da (x, z) */
  flee(x: number, z: number, time = 12) {
    if (this.state === 'down') return;
    this.state = 'flee'; this.timer = time; this.threat.set(x, z);
    this.heading = Math.atan2(this.pos.x - x, this.pos.z - z);
  }
  /** colpito: cade */
  knockDown(fromX: number, fromZ: number) {
    if (this.state === 'down') return;
    this.state = 'down'; this.timer = 0; this.fallen = 0;
    this.heading = Math.atan2(fromX - this.pos.x, fromZ - this.pos.z); // cade all'indietro, lontano da chi colpisce
    this.play('Idle_Loop', 0);
  }

  /** dove punta il marciapiede verso il prossimo nodo */
  private lanePoint() {
    const a = this.from!, b = this.to!;
    const i = a.links.indexOf(b), r = a.roads[i];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    const off = !r || PATHS.has(r.t ?? '') ? 0 : r.w / 2 + (r.sw ? 1.0 : 0.6);
    return { x: b.x - (dz / l) * off * this.side, z: b.z + (dx / l) * off * this.side };
  }
  private nextNode() {
    const opts = this.to!.links.filter((n, i) => n !== this.from && !NO_WALK.has(this.to!.roads[i].t ?? ''));
    const n = opts.length ? pick(opts) : this.from!;
    this.from = this.to; this.to = n;
  }

  update(dt: number, world: Collider, cheap: boolean) {
    let want = 0, turnTo: number | null = null;
    this.timer -= dt;
    switch (this.state) {
      case 'walk': {
        if (!this.from || !this.to) { this.state = 'idle'; this.timer = 3; break; }
        let p = this.lanePoint();
        if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.2) { this.nextNode(); p = this.lanePoint(); }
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
        want = 4.6;
        if (this.timer <= 0) this.state = this.home ? 'stand' : this.from ? 'walk' : 'idle';
        break;
      }
      case 'hands':
        turnTo = Math.atan2(this.threat.x - this.pos.x, this.threat.y - this.pos.z);
        break;
      case 'down':
        this.fallen = Math.min(1, this.fallen + dt * 2.5);
        this.timer += dt * 2; // conta il tempo da a terra (timer cresce)
        break;
    }
    if (turnTo !== null) {
      const d = Math.atan2(Math.sin(turnTo - this.heading), Math.cos(turnTo - this.heading));
      this.heading += d * Math.min(1, dt * (this.state === 'flee' ? 8 : 5));
    }
    this.speed += (want - this.speed) * Math.min(1, dt * 6);
    if (this.speed > 0.01) {
      const nx = this.pos.x + Math.sin(this.heading) * this.speed * dt, nz = this.pos.z + Math.cos(this.heading) * this.speed * dt;
      const r = resolveCircle(nx, nz, RADIUS, world.obstaclesNear(nx, nz, 1.5, this.near));
      const moved = Math.hypot(r.x - this.pos.x, r.z - this.pos.z);
      this.stuck = moved < this.speed * dt * 0.3 ? this.stuck + dt : Math.max(0, this.stuck - dt);
      if (!world.isWater(r.x, r.z)) { this.pos.x = r.x; this.pos.z = r.z; }
      else this.stuck += dt;
      // camminando: bloccato contro un muro → torna indietro dall'altra parte della strada
      if (this.state === 'walk' && this.stuck > 1.5 && this.from && this.to) { [this.from, this.to] = [this.to, this.from]; this.side = -this.side; this.stuck = 0; }
      if (this.state === 'wander' && this.stuck > 1.5) { this.state = 'stand'; this.timer = 2; this.stuck = 0; }
    }
    // animazione
    if (this.state !== 'down') {
      if (this.speed < 0.2) this.play('Idle_Loop');
      else if (this.speed < 2.4) this.play('Walk_Loop', this.speed / 1.7 * 0.9);
      else this.play('Sprint_Loop', this.speed / 6);
    }
    this.skip = (this.skip + 1) % 2;
    if (!cheap || this.skip === 0) this.mixer.update(cheap ? dt * 2 : dt);
    this.sync();
    if (this.state === 'hands') this.handsUp();
  }

  private handsUp() {
    const h = this.heading, left = new THREE.Vector3(Math.cos(h), 0, -Math.sin(h)), fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
    const [ul, ll, hl, ur, lr, hr] = this.arms;
    pointBone(ul, ll, new THREE.Vector3(0, 0.75, 0).addScaledVector(left, 0.75).addScaledVector(fwd, 0.15));
    pointBone(ll, hl, new THREE.Vector3(0, 1, 0).addScaledVector(fwd, 0.1));
    pointBone(ur, lr, new THREE.Vector3(0, 0.75, 0).addScaledVector(left, -0.75).addScaledVector(fwd, 0.15));
    pointBone(lr, hr, new THREE.Vector3(0, 1, 0).addScaledVector(fwd, 0.1));
  }

  private sync() {
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.heading, 0);
    if (this.state === 'down') {
      // all'indietro, steso a terra
      const f = 1 - (1 - this.fallen) ** 2;
      this.root.rotation.set(0, this.heading, 0);
      this.root.rotateX(-f * Math.PI / 2);
      this.root.position.y = f * 0.12;
    }
  }

  dispose() {
    this.mixer.stopAllAction();
    this.root.removeFromParent();
    // le geometrie dei vestiti e i materiali sono condivisi; l'indice del corpo è in cache
  }
}

export class People {
  readonly root = new THREE.Group();
  readonly street: Person[] = [];
  readonly shop: Person[] = [];
  private templates: Template[] = [];
  private graph: { edges: [RoadNode, RoadNode, LineData][]; map: Map<string, RoadNode> } = { edges: [], map: new Map() };
  private graphVersion = -1;
  /** chi ha dato i soldi */
  onMoney?: (amount: number, p: Person) => void;

  constructor(private world: ChunkManager) { this.root.name = 'passanti'; }

  async load() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const base = import.meta.env.BASE_URL + 'assets/models/';
    for (const [file, female] of [['npc_m.glb', false], ['npc_f.glb', true]] as const) {
      const g = await loader.loadAsync(base + file);
      g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; });
      const wardrobe = new Wardrobe();
      // i capelli sono fatti per la testa di Santiago (uomo): quella della donna è 5 cm più in basso
      await wardrobe.init(g.scene, base + 'hair.glb', { persist: false, hairOffset: female ? new THREE.Vector3(0, -0.05, 0.0065) : undefined, hemLift: 0.06 });
      this.templates.push({ scene: g.scene, clips: g.animations, wardrobe, female });
    }
  }

  /** un passante nuovo con un aspetto a caso */
  create() {
    const t = pick(this.templates);
    const look: Look = {
      hair: pick(t.female ? HAIR_F : HAIR_M), hairColor: pick(COLORS.hair), beard: !t.female && Math.random() < 0.3,
      top: pick(TOPS), topColor: pick(COLORS.top), legs: pick(LEGS), legsColor: pick(COLORS.legs), shoes: pick(SHOES), shoesColor: pick(COLORS.shoes),
    };
    return new Person(t, look, pick(SKIN));
  }

  private spawnStreet(px: number, pz: number, minD: number) {
    const E = this.graph.edges;
    if (!E.length) return;
    for (let tries = 0; tries < 10; tries++) {
      const [a, b, r] = E[Math.floor(Math.random() * E.length)];
      if (NO_WALK.has(r.t ?? '')) continue;
      const fwd = Math.random() < 0.5, side = Math.random() < 0.5 ? 1 : -1;
      const from = fwd ? a : b, to = fwd ? b : a;
      const f = Math.random(), dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
      const off = PATHS.has(r.t ?? '') ? 0 : r.w / 2 + (r.sw ? 1.0 : 0.6);
      const x = from.x + dx * f - (dz / l) * off * side, z = from.z + dz * f + (dx / l) * off * side;
      const d = Math.hypot(x - px, z - pz);
      if (d < minD || d > SPAWN_MAX || this.world.isWater(x, z)) continue;
      if (resolveCircle(x, z, 0.4, this.world.obstaclesNear(x, z, 1.5)).hit) continue;
      const p = this.create();
      p.from = from; p.to = to; p.side = side;
      p.place(x, z, Math.atan2(dx, dz));
      this.street.push(p); this.root.add(p.root);
      return p;
    }
    return null;
  }

  /** il guidatore di un'auto rubata scende e scappa */
  driverOut(x: number, z: number, heading: number, fromX: number, fromZ: number) {
    const p = this.create();
    p.place(x, z, heading);
    this.street.push(p); this.root.add(p.root);
    p.flee(fromX, fromZ, 14);
    // dopo la fuga riprende a camminare dal nodo più vicino
    let best: RoadNode | null = null, bd = 40;
    for (const n of this.graph.map.values()) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd && n.links.length) { bd = d; best = n; } }
    if (best) { p.from = best; p.to = best.links[0]; }
    return p;
  }

  // ---------- negozi ----------
  enterShop(interior: Interior) {
    this.leaveShop();
    const add = (p: Person) => { this.shop.push(p); interior.scene.add(p.root); return p; };
    const k = add(this.create());
    k.home = interior.keeper;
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
  leaveShop() { for (const p of this.shop) p.dispose(); this.shop.length = 0; }

  // ---------- reazioni ----------
  /** tutti quelli entro r metri da (x, z) che vedono o sentono: scappano */
  scare(x: number, z: number, r: number, list = this.street) {
    for (const p of list) {
      if (!p.alive || p.state === 'hands') continue;
      const d = Math.hypot(p.pos.x - x, p.pos.z - z);
      if (d < r) p.flee(x, z);
    }
  }
  /** chi vede un'arma in mano a qualcuno in (x, z): scappa se la vede (davanti a sé o molto vicino) */
  seeGun(x: number, z: number, list: Person[]) {
    for (const p of list) {
      if (!p.alive || p.state === 'flee' || p.state === 'hands' || p.home) continue;
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 16) continue;
      const facing = (dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / (d || 1);
      if (d < 5 || facing > 0.2) p.flee(x, z);
    }
  }
  /** pistola puntata addosso: mani alzate e soldi (una volta sola); finita la minaccia scappa */
  aimedAt(target: Person | null, x: number, z: number, list: Person[]) {
    for (const p of list) {
      if (p === target && p.alive) {
        if (p.state !== 'hands') { p.state = 'hands'; p.timer = 0; }
        p.threat.set(x, z);
        if (!p.robbed) { p.robbed = true; this.onMoney?.(10 + Math.floor(Math.random() * 12) * 10, p); }
      } else if (p.state === 'hands') {
        if (p.home) { p.state = 'stand'; } else p.flee(x, z);
      }
    }
  }

  /** la persona più vicina lungo un raggio (per mirare e sparare), entro maxD metri */
  pick(origin: THREE.Vector3, dir: THREE.Vector3, maxD: number, list: Person[]) {
    let best: Person | null = null, bt = maxD;
    for (const p of list) {
      if (!p.alive) continue;
      // cilindro verticale del corpo
      const ox = origin.x - p.pos.x, oz = origin.z - p.pos.z;
      const a = dir.x * dir.x + dir.z * dir.z, b = 2 * (ox * dir.x + oz * dir.z), c = ox * ox + oz * oz - 0.36 * 0.36;
      const disc = b * b - 4 * a * c;
      if (disc < 0 || a < 1e-6) continue;
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t < 0 || t > bt) continue;
      const y = origin.y + dir.y * t;
      if (y < 0 || y > 1.85 * p.height) continue;
      bt = t; best = p;
    }
    return best ? { person: best, t: bt } : null;
  }

  // ---------- ogni frame ----------
  update(dt: number, px: number, pz: number, inside: Interior | null) {
    if (inside) {
      for (const p of this.shop) {
        if (p.state === 'stand' && !p.home && p.timer <= 0 && this.shopSpots.length) { const s = pick(this.shopSpots); p.threat.set(s[0], s[1]); p.state = 'wander'; }
        // nel negozio chi scappa va verso la porta ed esce
        if (p.state === 'flee' && !p.home) { p.threat.set(p.pos.x * 2 - inside.door.x, p.pos.z * 2 - inside.door.z); if (inside.nearDoor(p.pos.x, p.pos.z)) p.root.visible = false; }
        p.update(dt, inside, false);
        p.shadows = false;
      }
      return;
    }
    if (this.world.version !== this.graphVersion) {
      this.graphVersion = this.world.version;
      this.graph = buildRoadGraph(this.world.chunks, (r) => !NO_WALK.has(r.t ?? ''));
      for (const p of this.street) {
        if (!p.from || !p.to) continue;
        const a = this.graph.map.get(nodeKey(p.from.x, p.from.z)), b = this.graph.map.get(nodeKey(p.to.x, p.to.z));
        if (a && b) { p.from = a; p.to = b; } else { p.from = p.to = null; }
      }
    }
    for (let i = this.street.length - 1; i >= 0; i--) {
      const p = this.street[i], d = Math.hypot(p.pos.x - px, p.pos.z - pz);
      if (d > DESPAWN || (p.state === 'down' && p.timer > 60 && d > 30)) { p.dispose(); this.street.splice(i, 1); continue; }
      p.update(dt, this.world, d > 45);
      p.shadows = d < 22;
    }
    const alive = this.street.filter((p) => p.state !== 'down').length;
    if (alive < MAX_STREET) this.spawnStreet(px, pz, alive < MAX_STREET / 2 ? 10 : SPAWN_MIN);
  }

  /** posizioni da non investire (per il traffico) */
  positions() { return this.street.filter((p) => p.alive).map((p) => p.pos); }
}
