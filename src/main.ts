import './update';
import * as THREE from 'three';
import { Wardrobe } from './player/outfit';
import { settings, onSettingsChange } from './settings';
import { FpsCounter } from './ui/hud';
import { MapData, Minimap, FullMap } from './ui/map';
import { STYLES, styleOf } from './player/catalog';
import { closet } from './player/closet';
import { NavCard } from './ui/navcard';
import { PauseMenu } from './ui/pause';
import { createMaterials } from './world/materials';
import { ChunkManager } from './world/chunks';
import { Environment } from './world/sky';
import { makeWaterNormals } from './world/terrain';
import { Input } from './input';
import { Santiago } from './player/santiago';
import { FollowCamera } from './camera';
import { Car } from './vehicle/car';
import { Vehicles } from './vehicle/traffic';
import { MODELS, modelById } from './vehicle/models';
import type { Mods } from './vehicle/mods';
import { Police } from './npc/police';
import { Play } from './world/play';
import { Eye } from './ui/eye';
import { Speedo } from './ui/speedo';
import { Dining } from './player/dining';
import { Street } from './world/street';
import { Weather } from './world/weather';
import { HotWire } from './vehicle/hotwire';
import { MiniGames, SCRATCH, drawPrize } from './ui/minigame';
import { CLOSED_MIN, Heist, buyDrill, giveJammer, isSecure } from './npc/heist';
import { WantedHud } from './ui/wanted';
import { pickModel } from './world/props';
import { People, type Person } from './npc/people';
import { Weapons, WEAPONS, type Weapon } from './player/weapons';
import { CarCard } from './ui/carcard';
import type { Collider } from './world/collide';
import { Interior } from './world/interior';
import { PropRenderer } from './world/props';
import type { ShopDoor } from './world/chunks';
import { pointInPoly as insidePoly } from './world/geo';
import { Items, itemById, ITEMS } from './player/items';
import { Wheel, itemIcon } from './ui/wheel';
import { Garage } from './ui/garage';
import { HOME, GARAGE, STATION, CLINIC, placeDoor } from './world/places';
import { Arrest } from './world/arrest';
import { Discharge } from './world/hospital';
import { ESTATES, Estates, estateById } from './world/estate';
import { Fleet } from './vehicle/fleet';
import { CarPhoto } from './vehicle/photo';
import { Phone } from './ui/phone';
import { Bank } from './story/bank';
import { Story } from './story/progress';
import { Income } from './story/income';
import { Records } from './story/records';
import { BRING, Rides } from './npc/rides';
import { Missions } from './story/engine';
import { icon } from './ui/icons';
import { StoreMenu } from './ui/store';
import { MainMenu } from './ui/mainmenu';
import { Profiler } from './ui/prof';
import { openArmeria, openVestiti, openParrucchiere, openSpesa } from './ui/shops';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLElement;
const params = new URLSearchParams(location.search);
// prova automatica sul telefono, solo col server di sviluppo (ui/bench.ts)
const bench = import.meta.env.DEV ? await import('./ui/bench') : null;
const benching = !!bench?.benchWanted();
let frozen = false;
/** giro in auto automatico della prova: muove l'auto al posto del giocatore */
let pilot: ((dt: number, c: Car) => void) | null = null;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !(benching && params.has('noaa')), powerPreference: 'high-performance' });
renderer.toneMapping = THREE.CustomToneMapping; // curva in world/sky.ts
renderer.toneMappingExposure = 0.8;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 2000);

const env = new Environment(scene, renderer), weather = new Weather(scene);
const mats = createMaterials(renderer);
const waterNormals = makeWaterNormals();
const waterMat = new THREE.MeshStandardMaterial({ color: 0x2c4a44, roughness: 0.06, metalness: 0.2, normalMap: waterNormals, normalScale: new THREE.Vector2(0.35, 0.35) });
const world = new ChunkManager(mats, waterMat);
scene.add(world.root);
const props = new PropRenderer();
scene.add(props.root);
props.setShadows(settings.shadows);

const input = new Input(hud, canvas);
const santiago = new Santiago();
scene.add(santiago.root);
const follow = new FollowCamera(camera);

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * settings.resolution);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const fps = new FpsCounter(hud);
// interfaccia: minimappa con vita e stamina, mappa intera, pausa
const mapData = new MapData();
const minimap = new Minimap(hud, mapData), navCard = new NavCard(hud);
mapData.onArrive = () => { if (!missions.active) showToast('Sei arrivato'); };
const fullMap = new FullMap(mapData);
const pause = new PauseMenu(hud, input.touch, santiago.wardrobe);
function openMap() {
  if (fullMap.open || inside) return;
  phone.close();
  const p = car ? car.pos : santiago.pos;
  fullMap.show_(p.x, p.z, car ? car.heading : santiago.heading, myCars());
  document.body.classList.add('map-open');
}
fullMap.onClose = () => document.body.classList.remove('map-open');
minimap.onOpen = openMap;
pause.onMap = openMap;
pause.onChange = (open) => { if (open) phone.close(); document.body.classList.toggle('paused', open); };
onSettingsChange(() => {
  resize();
  props.setShadows(settings.shadows);
  env.apply(renderer);
  // attivare/disattivare le ombre richiede di ricompilare i materiali
  for (const sc of [scene, interior.scene]) sc.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true));
  });
});

const debug = { frames: 0, chunks: 0, calls: 0, tris: 0, inside: false, driving: false, fps: 0 };
(window as any).__gtm = debug;
Object.defineProperty(debug, 'three', { value: { camera, env, get follow() { return follow; }, scene, renderer, santiago, world, props, input, weather, get street() { return street; }, get dining() { return dining; }, get mini() { return mini; }, get hotwire() { return hotwire; }, get car() { return car ?? myCar; }, get vehicles() { return vehicles; }, get people() { return people; }, get police() { return police; }, get play() { return play; }, get heist() { return heist; }, get weapons() { return weapons; }, get interior() { return interior; }, get items() { return items; }, get arrest() { return arrest; }, get store() { return store; }, get phone() { return phone; }, get fleet() { return fleet; }, get estates() { return estates; }, get bank() { return bank; }, get rides() { return rides; }, get missions() { return missions; }, get driving() { return car; }, set pilot(f: typeof pilot) { pilot = f; }, get story() { return story; }, get records() { return records; }, get mapData() { return mapData; }, get inside() { return inside; }, get carPhoto() { return carPhoto; } }, enumerable: false });

// auto: quella guidata (car), l'ultima guidata (myCar, segnata sulla minimappa), traffico e parcheggiate
const vehicles = new Vehicles(world, props);
scene.add(vehicles.root);
vehicles.eye = camera;
props.loadCars();
// passanti
const people = new People(world);
scene.add(people.root);
// armi e soldi
// polizia: reati, testimoni, stelle, pattuglie
const police = new Police(world, vehicles, people);
const wanted = new WantedHud(hud);
const eye = new Eye(hud);
const speedo = new Speedo(hud);
people.onDeath = (p) => { if (car) missions.shock(); heist.provoke(); police.crime(p.cop || p.officer ? 'agente ucciso' : 'omicidio', p.pos.x, p.pos.z); };
people.onHurt = (p) => { if (car) missions.shock(); heist.provoke(); police.crime(p.cop || p.officer ? 'agente' : 'aggressione', p.pos.x, p.pos.z, p); };
police.onClear = () => { showToast('Li hai seminati'); records.add('escapes'); };
police.onBusted = () => busted();
const weapons = new Weapons(hud, canvas, input.touch);
scene.add(weapons.fx, people.fx);
weapons.setMoney(santiago.money);
/** soldi che entrano o escono: contatore e movimenti della banca */
const bank = new Bank(), story = new Story(), records = new Records();
santiago.onMoney = (n, why) => bank.log(n, why, env.hour);
const cash = (n: number, why: string) => { santiago.addMoney(n, why); weapons.setMoney(santiago.money, n); };
const shopName = () => (interior.shop ? interior.shop.shop.n || SHOP_NAME[interior.shop.shop.t] || 'Negozio' : 'Negozio');
people.onMoney = (n, p) => {
  cash(n, inside && p.register ? `Cassa: ${shopName()}` : 'Contanti presi');
  if (p.register) { heist.provoke(); records.take(n); }
  if (p.alive) police.crime(p.register ? 'rapina' : 'aggressione', p.pos.x, p.pos.z, p);
  // il negoziante ha svuotato la cassa
  if (p.register && interior.shop) { robbed[shopKey(interior.shop)] = Date.now(); localStorage.setItem('gtm-rapine', JSON.stringify(robbed)); showToast(`Rapina: € ${n.toLocaleString('it-IT')}`); }
};
// rapina cominciata: anche solo minacciare è un reato
people.onRobbery = () => police.crime('aggressione', santiago.pos.x, santiago.pos.z);
// chi reagisce spara a Santiago: danno, schizzo e bordo rosso
const hurtEl = document.createElement('div'); hurtEl.className = 'hurt'; hud.appendChild(hurtEl);
people.onShot = (s) => {
  weapons.foreignShot(s.from, s.to);
  if (!s.hit || santiago.dead) return;
  santiago.damage(s.dmg);
  people.bleed(s.to, s.to.clone().sub(s.from).normalize());
  hurtEl.classList.remove('on'); void hurtEl.offsetWidth; hurtEl.classList.add('on');
};
// oggetti (cibo, bevande, sigarette) e ruota delle armi
const items = new Items();
scene.add(items.fx);
const wheel = new Wheel(hud, weapons, items, canvas);
weapons.onSelect = () => (wheel.open ? wheel.hide(true) : wheel.show());
function syncItem() {
  const it = items.current ? itemById(items.current) : null;
  weapons.item = it ? { name: it.name, count: items.count(it.id), icon: icon(itemIcon(it.id)) } : null;
  weapons.updateSel();
}
items.onChange = syncItem;
syncItem();
// impianti sportivi e parchi giochi
const play = new Play(hud, world, santiago, people, mats.wall, input.touch, (t) => showToast(t));
scene.add(play.root);
const aimTmp = new THREE.Vector3();
// il disturbatore: scatolina con antenna e spia, in mano solo mentre si spegne l'allarme
const jammer = new THREE.Group(), jammerLed = new THREE.MeshBasicMaterial({ color: 0xff2d95 });
{
  const black = new THREE.MeshStandardMaterial({ color: 0x1b1c21, roughness: 0.5 }), put = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); jammer.add(b); };
  put(0.08, 0.14, 0.035, 0, 0, 0, black); put(0.008, 0.16, 0.008, 0.028, 0.14, 0, black); put(0.05, 0.035, 0.004, 0, 0.03, -0.019, jammerLed);
  jammer.visible = false; people.fx.add(jammer);
}
/** coltello usato nel gesto in corso (null: pugno) */
let stab: Weapon | null = null;
/** a piedi: arma in mano, mira, spari; i passanti reagiscono */
function combat(dt: number, collider: Collider, list: Person[], rects: number[][]) {
  const onFoot = !phone.open && !dining.on && !car && !santiago.swimming && !busy && !santiago.dead && !play.riding && !play.hands && !santiago.isVaulting && !mini.open && !missions.cine && !missions.zooming;
  if (!inside && (play.hands || (play.canFire && !weapons.armed)) && weapons.takeFire()) play.fire();
  weapons.blocked = wheel.open;
  wheel.enabled = onFoot;
  if (!onFoot && wheel.open) wheel.hide(false);
  weapons.personAt = (o, d, max) => people.pick(o, d, max, list, 0.01)?.t ?? null;
  weapons.update(dt, onFoot, santiago.hand, santiago.heading, camera, collider, rects);
  if (weapons.armed && items.current) items.equip(null);
  if (weapons.usePressed && items.start()) syncItem();
  // a mani nude pugni, col coltello un affondo (il colpo arriva a metà del gesto, a chi è davanti a un passo)
  if (weapons.punchPressed && onFoot && santiago.punch(weapons.weapon.melee)) stab = weapons.weapon.melee ? weapons.weapon : null;
  weapons.thrust = santiago.punching && !!stab;
  if (santiago.punchHit && onFoot) {
    if (inside) heist.punch(santiago.pos.x, santiago.pos.z, santiago.heading, stab?.dmg ?? 25);
    const fx = Math.sin(santiago.heading), fz = Math.cos(santiago.heading);
    for (const p of list) {
      if (!p.alive) continue;
      if (Math.abs(p.pos.y - santiago.pos.y) > 1.2) continue;
      const dx = p.pos.x - santiago.pos.x, dz = p.pos.z - santiago.pos.z, d = Math.hypot(dx, dz);
      if (d > (stab?.range ?? 1.25) || (dx * fx + dz * fz) / (d || 1) < 0.55) continue;
      const dir = new THREE.Vector3(fx, 0, fz);
      if (stab) people.shoot(p, new THREE.Vector3(p.pos.x - fx * 0.2, p.pos.y + 1.15 - p.sunk, p.pos.z - fz * 0.2), dir, stab.dmg);
      else if (p.cop || p.officer) { if (!p.hit(25, dir)) people.onHurt?.(p); }
      else { if (!p.hit(25, dir)) people.onHurt?.(p); p.fightBack(santiago.pos.x, santiago.pos.z, people.fx); }
      people.scare(santiago.pos.x, santiago.pos.z, 5, list);
      break;
    }
  }
  items.update(dt, !car && !santiago.dead, santiago.hand, santiago.head, santiago.heading, (heal, st) => {
    santiago.health = Math.min(100, santiago.health + heal);
    santiago.stamina = Math.min(100, santiago.stamina + st);
    if (st > 0) santiago.tired = false;
  });
  santiago.useArm = items.arm;
  santiago.boost = items.boost;
  if (!onFoot) return;
  const sx = santiago.pos.x, sz = santiago.pos.z;
  if (weapons.shots.length) {
    const heads = new Map<Person, number>(), hits: [Person, THREE.Vector3, (typeof weapons.shots)[number]][] = [];
    for (const sh of weapons.shots) {
      const h = people.pick(sh.from, sh.dir, sh.from.distanceTo(sh.to), list, 0, true);
      if (!h) continue;
      const at = sh.from.clone().addScaledVector(sh.dir, h.t);
      if (weapons.heavy && people.isHead(h.person, at.y)) heads.set(h.person, (heads.get(h.person) ?? 0) + 1);
      hits.push([h.person, at, sh]);
    }
    // armi pesanti: la testa esplode (coi pallini ne servono almeno tre a segno, cioè da vicino)
    for (const [p, n] of heads) if (n >= Math.min(3, weapons.weapon.pellets)) people.blowHead(p, weapons.shots[0].dir);
    for (const [p, at, sh] of hits) people.shoot(p, at, sh.dir, sh.dmg);
    if (inside) { people.alarm(sx, sz); heist.provoke(); for (const sh of weapons.shots) heist.shot(sh.from, sh.to, sh.dmg); }
    people.scare(sx, sz, 14, list);
    police.crime('spari', sx, sz);
    follow.pitch -= weapons.kick;
  }
  // prima chi è sotto tiro (si arrende), poi gli altri che vedono l'arma (scappano)
  const target = weapons.aiming ? people.pick(camera.position, camera.getWorldDirection(aimTmp), 35, list, 0.03)?.person ?? null : null;
  people.aimedAt(target, sx, sz, list);
  if (weapons.armed) people.seeGun(sx, sz, list);
}
/** prima di muovere Santiago: in mira guarda dove punta la telecamera */
function aimSetup() {
  follow.aim = weapons.aiming || missions.zooming;
  follow.aimSens = missions.zooming ? 0.3 : 0.55 / weapons.weapon.zoom;
  santiago.aimDir = weapons.aiming ? camera.getWorldDirection(new THREE.Vector3()) : null;
  return follow.aim ? follow.yaw + Math.PI : null;
}
vehicles.onDriverOut = (c) => {
  const p = c.exitPoint(1);
  if (c.model.police) { people.addCop(p.x, p.z, c.heading + Math.PI / 2); police.crime('agente', p.x, p.z); return; }
  const q = people.driverOut(p.x, p.z, c.heading + Math.PI / 2, santiago.pos.x, santiago.pos.z);
  police.crime('furto', p.x, p.z, q);
};
let car: Car | null = null;
let myCar: Car | null = null;
// schermata di caricamento: la barra avanza a ogni pezzo pronto e sparisce quando Mira è disegnata
const loading = document.getElementById('loading');
const loadBar = loading?.querySelector<HTMLElement>('.ld-bar i');
const loadPct = loading?.querySelector<HTMLElement>('.ld-pct');
const setLoad = (v: number) => { if (loadBar) loadBar.style.width = `${v}%`; if (loadPct) loadPct.textContent = `${Math.round(v)}%`; };
const loadSteps = [mapData.load(), world.init(), santiago.load(), people.load()];
let loadDone = 0;
setLoad(6);
for (const p of loadSteps) p.then(() => { loadDone++; setLoad(10 + (80 * loadDone) / loadSteps.length); }, () => {});
await Promise.all(loadSteps);
let ready = false;
/** ms per fotogramma per costruire la città: tanti finché c'è la schermata di caricamento, pochi in gioco */
const buildBudget = () => (ready && !rushing ? 2 : 30);
/** schermo nero durante un arresto: la città si costruisce in fretta */
let rushing = false;
function hideLoading() {
  ready = true;
  if (!loading || loading.classList.contains('off')) return;
  setLoad(100);
  loading.classList.add('off');
  setTimeout(() => loading.remove(), 700);
}
setTimeout(hideLoading, 8000); // non resta mai appesa
santiago.place(0, 0, Math.PI);
follow.yaw = santiago.heading + Math.PI;

// l'auto viene posata sulla strada più vicina appena il blocco è caricato
let carPlaced = false;
/** ultima auto guidata non registrata: al rientro la si ritrova (quelle di Santiago le salva fleet) */
const LAST = 'gtm-ultima';
function keepLast(c: Car) { if (!c.owned && !c.model.police && !c.model.only && !missions.active) localStorage.setItem(LAST, JSON.stringify({ id: c.model.id, paint: c.basePaint, mods: c.mods })); }
/** l'auto accanto a Santiago quando si entra nel gioco: la sua in strada, se no l'ultima messa in garage, se no l'ultima guidata; a caso solo la prima volta */
function returnCar(s: { x: number; z: number; heading: number }) {
  const g = fleet.parked[fleet.parked.length - 1], mine = fleet.last ?? (g && fleet.take(g.g!, g.s!, s.x, s.z, s.heading));
  if (mine) { mine.place(s.x, s.z, s.heading); fleet.save(); return mine; }
  let d: { id: string; paint: number; mods: Mods | null } | null = null;
  try { d = JSON.parse(localStorage.getItem(LAST) || 'null'); } catch { /* salvataggio rovinato: una a caso */ }
  const old = d && modelById(d.id), mo = old || MODELS[pickModel(Math.random())];
  const c = vehicles.add(new Car(mo, old ? d!.paint : mo.paints[Math.floor(Math.random() * mo.paints.length)]));
  if (old && d!.mods) c.applyMods(d!.mods);
  c.place(s.x, s.z, s.heading); return c;
}
let driving = false;
const ENTER_DIST = 1.6; // dal fianco dell'auto
const focus = new THREE.Vector3();

// negozi: interno in una scena separata
const interior = new Interior(mats, env.mix.indoor);
await interior.load().catch((e) => console.error("mobili non caricati", e));
let inside = false;
// banche e gioiellerie: guardie, allarme, caveau, vetrine
const mini = new MiniGames(input.touch);
const heist = new Heist(hud, interior, people, police, mini);
heist.onToast = (t) => showToast(t);
heist.onMoney = (m) => { const n = Math.round(m * story.bonus(interior.shop!.x, interior.shop!.z)); cash(n, `Colpo: ${shopName()}`); records.take(n); };
heist.onHit = () => { robbed[shopKey(interior.shop!)] = Date.now(); localStorage.setItem('gtm-rapine', JSON.stringify(robbed)); };
let insideCar = false;
const fade = document.createElement('div'); fade.className = 'fade'; document.body.appendChild(fade);
const toast = document.createElement('div'); toast.className = 'toast'; hud.appendChild(toast);
let busy = false;
function showToast(text: string) {
  toast.textContent = text; toast.classList.add('on');
  setTimeout(() => toast.classList.remove('on'), 2500);
}
async function transition(change: () => void) {
  busy = true;
  fade.classList.add('on');
  await new Promise((r) => setTimeout(r, 280));
  try { change(); }
  catch (e) { console.error('cambio di scena non riuscito', e); }
  finally { fade.classList.remove('on'); busy = false; }
}
const SHOP_NAME: Record<string, string> = { bar: 'Bar', ristorante: 'Ristorante', alimentari: 'Alimentari', farmacia: 'Farmacia', tabacchi: 'Tabacchi', negozio: 'Negozio', vestiti: 'Abbigliamento', parrucchiere: 'Parrucchiere', armeria: 'Armeria', officina: 'Officina', banca: 'Banca', gioielleria: 'Gioielleria', lavanderia: 'Lavanderia' };
/** negozio dentro la galleria: dove si torna uscendo */
let mall: { shop: ShopDoor; x: number; y: number; z: number; heading: number } | null = null;
function enterShop(shop: ShopDoor, fromMall = false) {
  if (missions.active) { showToast('Prima finisci la missione'); return; }
  // dopo un colpo banche e gioiellerie restano chiuse
  const shut = isSecure(shop.shop.t) ? CLOSED_MIN - (Date.now() - (robbed[shopKey(shop)] ?? 0)) / 60000 : 0;
  if (shut > 0) { showToast(`Chiuso dopo la rapina: riapre tra ${Math.ceil(shut)} min`); return; }
  if (shop.shop.e && !estates.has(shop.shop.e)) { showToast(`In vendita a € ${estateById(shop.shop.e)!.price.toLocaleString('it-IT')}: si compra dal telefono`); return; }
  play.stop();
  const back = fromMall ? { shop: interior.shop!, x: santiago.pos.x, y: santiago.pos.y, z: santiago.pos.z, heading: santiago.heading + Math.PI } : null;
  transition(() => {
    mall = back;
    // dall'altro portale si entra dalla parte opposta
    goInside(shop);
  });
}
/** cambia scena: dentro il negozio, la casa o il garage */
function goInside(shop: ShopDoor) {
    const other = () => interior.exits.find((e) => Math.hypot(e.out.x - shop.x, e.out.z - shop.z) < 3 && e.at === interior.door2);
    if (shop.shop.e) interior.nextCars = fleet.show(shop.shop.e);
    interior.build(shop, shop.shop.n || SHOP_NAME[shop.shop.t] || 'Negozio');
    people.till = tillFor(shop);
    people.enterShop(interior);
    heist.enter();
    inside = true;
    interior.scene.add(santiago.root);
    interior.scene.add(weapons.fx, people.fx, items.fx);
    const d2 = other();
    if (d2) santiago.place(d2.at.x, d2.at.z + 0.6, 0); else santiago.place(interior.door.x, interior.door.z - 0.6, Math.PI);
    follow.yaw = d2 ? Math.PI : 0; follow.snap();
    showToast(shop.shop.n || SHOP_NAME[shop.shop.t] || 'Negozio');
}
/** da che parte si esce: la porta più vicina */
function exitDoor() {
  const d = (e: { at: THREE.Vector3 }) => Math.hypot(e.at.x - santiago.pos.x, e.at.z - santiago.pos.z);
  return interior.exits.length ? interior.exits.reduce((a, b) => (d(b) < d(a) ? b : a)).out : interior.shop!;
}
function exitShop() {
  records.out(interior.shop?.shop.t ?? '');
  if (mall) {
    const m = mall;
    mall = null;
    transition(() => {
      interior.build(m.shop, m.shop.shop.n);
      people.till = 0; people.enterShop(interior); heist.leave(); heist.enter();
      santiago.place(m.x, m.z, m.heading, m.y);
      follow.yaw = santiago.heading + Math.PI; follow.snap();
    });
    return;
  }
  const s = exitDoor();
  transition(() => {
    inside = false;
    people.leaveShop(); heist.leave();
    scene.add(santiago.root);
    scene.add(weapons.fx, people.fx, items.fx);
    santiago.place(s.x + s.nx * 1.4, s.z + s.nz * 1.4, Math.atan2(s.nx, s.nz));
    follow.yaw = santiago.heading + Math.PI; follow.snap();
  });
}

// ---------- casa di Nicolò (dove vive Santiago), officina, auto registrata, morte ----------
const homeDoor = placeDoor(HOME), garageDoor = placeDoor(GARAGE), stationDoor = placeDoor(STATION);
let inGarage = false;
// immobili comprati e auto di Santiago (in strada e nei garage): tornano dove erano state lasciate
const estates = new Estates(), fleet = new Fleet(vehicles, estates);
const syncEstates = () => mapData.setEstates((id) => estates.has(id), estates.live);
syncEstates();
fleet.leaving = (c) => { if (car === c) { const p = c.exitPoint(1); car = null; driving = false; carCard.hide(); scene.add(santiago.root); santiago.place(p.x, p.z, c.heading); follow.setMode(false); } };
/** auto da segnare sulle mappe: quelle di Santiago in strada, o l'ultima guidata se non ne ha */
const myCars = () => (fleet.street.length ? fleet.street : myCar ? [myCar] : []).filter((c) => c !== car).map((c) => ({ x: c.pos.x, z: c.pos.z }));
const garage = new Garage(hud, { get money() { return santiago.money; }, addMoney: (n: number) => cash(n, garageNow.shop.n || 'Officina') }, env.mix.noon);
garage.registerNote = () => { const o = fleet.outgoing; return o?.model.only ? `Diventa tua, e ${o.model.name} passa a Nicolò finché non hai un garage` : o ? `Diventa tua, ma prende il posto della ${o.model.name}: per tenerle tutte e due serve un garage` : 'Diventa tua: resta salvata e la ritrovi sempre'; };
garage.discount = () => (story.has('s04') ? 0.8 : 1);
garage.onRegister = (c) => fleet.adopt(c);
garage.onBuy = (c) => { if (c.owned) fleet.save(); else keepLast(c); };
/** officina in cui si è entrati (quella di Nicolò o un'altra di Mira) */
let garageNow: ShopDoor = garageDoor;
/** punto davanti alla serranda dell'officina dove si ferma l'auto */
const garageSpot = (d: ShopDoor = garageNow) => ({ x: d.x + d.nx * 4.5, z: d.z + d.nz * 4.5, h: Math.atan2(d.nx, d.nz) });
/** officina o garage davanti all'auto (entro 6 m dal punto davanti alla serranda) */
function nearGarage(c: Car) {
  const d = world.nearestShopOf(c.pos.x, c.pos.z, 11, 'officina') ?? world.nearestShopOf(c.pos.x, c.pos.z, 11, 'garage');
  if (!d) return null;
  const g = garageSpot(d);
  return Math.hypot(c.pos.x - g.x, c.pos.z - g.z) < 6 ? d : null;
}
/** garage comprato: l'auto resta dentro, Santiago pure */
function storeCar(d: ShopDoor) {
  if (missions.active) { showToast('Prima finisci la missione'); return; }
  const c = car!, id = d.shop.e!;
  if (!estates.has(id)) { showToast(`In vendita a € ${estateById(id)!.price.toLocaleString('it-IT')}: si compra dal telefono`); return; }
  if (police.stars) { showToast('Prima semina la polizia'); return; }
  if (!c.owned) { showToast('Qui solo le tue: registrala da Nicolò'); return; }
  if (fleet.free(id) < 0) { showToast('Garage pieno'); return; }
  transition(() => {
    car = null; driving = false; carCard.hide(); follow.setMode(false);
    if (myCar === c) myCar = null;
    scene.add(santiago.root);
    fleet.park(c, id);
    goInside(d);
  });
}
/** dal garage alla strada, al volante */
function driveOut(slot: number) {
  const d = interior.shop!, g = garageSpot(d);
  // davanti alla serranda: chi passa si toglie, un'auto ferma no
  for (const c of vehicles.cars.filter((o) => Math.hypot(o.pos.x - g.x, o.pos.z - g.z) < 5)) {
    if (c.owned || c.controlled) { showToast('C\'è un\'auto davanti alla serranda'); return; }
    if (c === myCar) myCar = null;
    vehicles.remove(c);
  }
  transition(() => {
    inside = false;
    people.leaveShop(); heist.leave();
    scene.add(santiago.root, weapons.fx, people.fx, items.fx);
    santiago.place(d.x + d.nx * 1.4, d.z + d.nz * 1.4, g.h);
    const c = fleet.take(d.shop.e!, slot, g.x, g.z, g.h);
    if (c) toggleCar(c);
    follow.yaw = g.h + Math.PI; follow.snap();
  });
}
let paintBefore = 0;
function enterGarage(d: ShopDoor) {
  const c = car!;
  if (missions.active) { showToast('Prima finisci la missione'); return; }
  if (police.stars && police.seen) { showToast('Prima semina la polizia'); return; }
  if (c.model.tractor) { showToast('Qui i trattori non li prendono'); return; }
  paintBefore = c.paint.getHex();
  garageNow = d;
  // si registra solo da Nicolò
  const cozzi = Math.hypot(d.x - GARAGE.x, d.z - GARAGE.z) < 8;
  transition(() => { inGarage = true; document.body.classList.add('garage-open'); carCard.hide(); c.root.removeFromParent(); garage.show(c, cozzi, cozzi ? 'Officina Cozzi' : d.shop.n || 'Officina'); });
}
garage.onClose = () => {
  const c = car!;
  transition(() => {
    inGarage = false;
    document.body.classList.remove('garage-open');
    vehicles.root.add(c.root);
    const g = garageSpot();
    c.place(g.x, g.z, g.h);
    if (!missions.active) carCard.show(c.model);
    if (c.owned) fleet.touch(c);
    follow.yaw = c.heading + Math.PI; follow.snap();
    // auto riverniciata: la polizia non la riconosce più
    if (police.stars && c.paint.getHex() !== paintBefore) { police.clear(); showToast('Auto riverniciata: non ti cercano più'); }
  });
};
// negozi con il menu: armeria, abbigliamento, parrucchiere
const store = new StoreMenu(hud, { get money() { return santiago.money; }, addMoney: (n: number) => cash(n, shopName()) });
store.onClose = () => syncItem();
const dining = new Dining(santiago, items, store);
const street = new Street(world, santiago, play, items, { cash: (n, why) => cash(n, why), toast: (t) => showToast(t), shop: () => openSpesa(store, items, 'Distributore', 'distributore') });
/** trucchi del menu pausa */
const cheat = { god: false, stamina: false };
function teleport(x: number, z: number, heading: number) {
  if (inside) { showToast('Esci prima dal negozio'); return; }
  rides.end();
  play.stop();
  pause.toggle(false);
  if (car) car.place(x, z, heading); else santiago.place(x, z, heading);
  follow.yaw = heading + Math.PI; follow.snap();
}
pause.setCheats([
  { label: 'Missioni', sub: 'ti porta dove comincia e la fa partire', run: () => {}, list: () => missions.list.map((e) => ({ label: `${e.numero}. ${e.titolo}`, sub: story.has(e.id) ? 'già finita' : e.luogo, run: () => { pause.toggle(false); void missions.start(e.id); } })) },
  { label: '+ € 10.000', run: () => cash(10000, 'Regalo') },
  { label: 'Cura e riposa', sub: 'vita e stamina al massimo', run: () => { santiago.health = 100; santiago.stamina = 100; santiago.tired = false; } },
  { label: 'Invincibile', sub: 'la vita non scende', on: () => cheat.god, run: () => { cheat.god = !cheat.god; } },
  { label: 'Stamina infinita', on: () => cheat.stamina, run: () => { cheat.stamina = !cheat.stamina; } },
  { label: 'Tutte le armi', run: () => { for (const w of WEAPONS) weapons.own(w.id); showToast('Armi sbloccate'); } },
  { label: 'Tutti i vestiti', sub: 'tutti i capi dei negozi nell\'armadio', run: () => { closet.all(); showToast('Armadio pieno: aprilo dal Guardaroba'); } },
  { label: 'Tutti gli oggetti', sub: '+10 di ognuno', run: () => { for (const it of ITEMS) items.add(it.id, 10); showToast('Oggetti aggiunti'); } },
  { label: 'Auto qui davanti', sub: 'un modello a caso', run: () => {
    if (inside || car) { showToast(inside ? 'Esci prima dal negozio' : 'Scendi dall\'auto'); return; }
    const mo = MODELS[pickModel(Math.random())], c = vehicles.add(new Car(mo, mo.paints[Math.floor(Math.random() * mo.paints.length)]));
    c.place(santiago.pos.x + Math.sin(santiago.heading) * 6, santiago.pos.z + Math.cos(santiago.heading) * 6, santiago.heading + Math.PI / 2);
    pause.toggle(false);
  } },
  { label: 'Vai a casa di Nicolò', run: () => teleport(homeDoor.x + homeDoor.nx * 2.5, homeDoor.z + homeDoor.nz * 2.5, Math.atan2(-homeDoor.nx, -homeDoor.nz)) },
  { label: 'Vai all\'Officina Cozzi', run: () => { const g = garageSpot(garageDoor); teleport(g.x, g.z, g.h + Math.PI); } },
  { label: 'Vai in piazza', sub: 'Piazza Nove Martiri', run: () => teleport(0, 0, 0) },
  { label: 'Cambia il tempo', sub: 'sereno, pioggia, nebbia', run: () => { const t = weather.set(); weather.snap(); showToast(t[0].toUpperCase() + t.slice(1)); } },
  { label: 'Togli le stelle', sub: 'la polizia smette di cercarti', run: () => { police.clear(); showToast('Non sei più ricercato'); } },
  { label: 'Trapano', sub: 'per i caveau delle banche', run: () => { buyDrill(); showToast('Hai il trapano'); } },
  { label: 'Disturbatore', sub: 'spegne gli allarmi dalla centralina', run: () => { giveJammer(); showToast('Hai il disturbatore'); } },
  { label: 'Sblocca i contatti', sub: 'avvocato e informatore, nella storia dopo le missioni 5 e 6', run: () => { story.finish('m05'); story.finish('m06'); showToast('Contatti sbloccati'); } },
  { label: 'Azzera le rapine', sub: 'le casse tornano piene', run: () => { for (const k of Object.keys(robbed)) delete robbed[k]; localStorage.removeItem('gtm-rapine'); showToast('Casse riempite'); } },
]);
/** cose con cui si interagisce negli interni */
/** negoziante morto: la cassa da dietro il banco; corpo di chi ha reagito: i soldi in tasca */
let hinted = false;
function lootHere(list: Person[]): { label: string; run: () => void } | null {
  const { x, z } = santiago.pos;
  let o: { label: string; run: () => void } | null = null;
  if (!car && !santiago.dead && !busy) {
    const p = people.lootable(x, z, list);
    if (inside && interior.kind === 'shop' && people.canTakeTill(x, z, interior.keeper)) o = { label: 'Prendi', run: () => people.takeTill() };
    else if (p) o = { label: 'Fruga', run: () => people.loot(p) };
  }
  // sul PC non c'è il tasto a schermo: lo dice una scritta
  if (o && !hinted && !input.touch) showToast(o.label === 'Prendi' ? 'E: prendi i soldi dalla cassa' : 'E: fruga il corpo');
  hinted = !!o;
  return o;
}
/** alla cassa c'è qualcuno che serve? */
function served() {
  const k = people.keeper;
  if (!k?.alive || k.robbed || k.state === 'hands' || k.state === 'flee') { showToast('Alla cassa non c\'è nessuno'); return false; }
  return true;
}
function sitDown(p: { x: number; z: number; h?: number; sy?: number }) {
  if (!served()) return;
  const t = interior.shop!.shop.t;
  weapons.select(0); if (santiago.crouching) santiago.toggleCrouch();
  dining.sit({ x: p.x, z: p.z, h: p.h ?? 0, y: p.sy ?? 0.5 }, interior.shop!.shop.n || SHOP_NAME[t], t);
  follow.yaw = santiago.heading + Math.PI * 0.62; follow.snap();
}
/** su PC non c'è il pulsante: la prima volta davanti a una cosa nuova lo dice un avviso */
const told = new Set<string>();
function tell(label: string) { if (input.touch || told.has(label)) return; told.add(label); showToast(`E: ${label.toLowerCase()}`); }
function usePoint(id: string, i = 0) {
  if (id === 'auto') { driveOut(i); return; }
  if (id === 'negozio') { const d = interior.inside[i]; if (d) enterShop(d, true); return; }
  const name = interior.shop?.shop.n || SHOP_NAME[interior.shop?.shop.t ?? ''] || '';
  if (id === 'armi') openArmeria(store, weapons, name || 'Armeria');
  else if (id === 'vestiti') openVestiti(store, santiago.wardrobe, interior.shop?.shop.n || STYLES[styleOf(interior.shop!.shop)].title, styleOf(interior.shop!.shop));
  else if (id === 'capelli') openParrucchiere(store, santiago.wardrobe, name || 'Parrucchiere');
  else if (id === 'compra') {
    if (!served()) return;
    const t = interior.shop!.shop.t;
    openSpesa(store, items, name, t, t !== 'tabacchi' ? [] : [{ label: 'Gratta e vinci', sub: 'Riviera d\'Oro, fino a € 1.000', price: SCRATCH, act: scratchCard }]);
  } else useHome(id);
}
/** gratta e vinci del tabaccaio: il premio si paga appena si vede, o chiudendo il biglietto a metà */
function scratchCard() {
  if (mini.open || !store.pay(SCRATCH)) return;
  const prize = drawPrize(); let paid = false;
  const settle = () => { if (paid) return; paid = true; if (prize) cash(prize, 'Gratta e vinci'); store.flash(prize ? `Hai vinto € ${prize.toLocaleString('it-IT')}` : 'Niente, ritenta', !prize); };
  store.flash('Gratta il biglietto');
  mini.play('gratta', { done: settle, closed: settle }, prize);
}
// rapine: ogni negozio ha un incasso; rapinato, la cassa resta vuota per 15 minuti
const TILL: Record<string, [number, number]> = { bar: [150, 350], ristorante: [200, 500], alimentari: [300, 700], farmacia: [400, 900], tabacchi: [300, 800], vestiti: [400, 1000], armeria: [800, 1500], parrucchiere: [150, 300], lavanderia: [150, 350], banca: [2000, 5000], gioielleria: [800, 1500], negozio: [250, 600] };
const robbed: Record<string, number> = JSON.parse(localStorage.getItem('gtm-rapine') || '{}');
const shopKey = (d: ShopDoor) => `${Math.round(d.x)},${Math.round(d.z)}`;
/** attività di Santiago in questo negozio */
const myShop = (d: ShopDoor) => ESTATES.find((e) => e.day && estates.has(e.id) && Math.hypot(e.x - d.x, e.z - d.z) < 6);
function tillFor(d: ShopDoor) {
  if (myShop(d)) return 0;
  if (Date.now() - (robbed[shopKey(d)] ?? 0) < 15 * 60 * 1000) return 0;
  const [a, b] = TILL[d.shop.t] ?? TILL.negozio;
  return Math.round(((a + Math.random() * (b - a)) * story.bonus(d.x, d.z)) / 10) * 10;
}
people.onEmptyTill = () => showToast(interior.shop && myShop(interior.shop) ? 'È il tuo locale: gli incassi ti arrivano sul conto' : 'La cassa è vuota: torna più tardi');
/** frigo, armadio, letto e sigarette di casa */
function useHome(id: string) {
  if (id === 'armadio') { pause.openWardrobe(); return; }
  if (id === 'letto') {
    transition(() => { santiago.health = 100; santiago.stamina = 100; santiago.tired = false; showToast('Hai dormito: vita piena'); });
    return;
  }
  const take = id === 'frigo' ? ['panino', 'pizza', 'mela', 'acqua', 'caffe', 'birra'].map((k) => [k, 2] as const) : [['sigarette', 20] as const];
  const got = take.map(([k, n]) => [k, items.add(k, n)] as const).filter(([, n]) => n > 0);
  showToast(got.length ? `Hai preso: ${got.map(([k, n]) => `${itemById(k).name} ×${n}`).join(', ')}` : 'Ne hai già abbastanza');
}
/** arrestato: scena animata, notte in cella, multa; poi si esce dalla caserma a piedi */
let jailed = false;
const arrest = new Arrest(santiago, people, interior, input.touch);
function busted() {
  if (santiago.dead) return;
  rides.reset(); records.add('arrests'); records.fail();
  jailed = true; santiago.dead = true; deadT = 0;
  if (wheel.open) wheel.hide(false);
  // in auto: lo tirano giù accanto alla portiera
  if (car) { const c = car; car = null; driving = false; carCard.hide(); if (c.owned) fleet.touch(c); const p = c.exitPoint(1); scene.add(santiago.root); santiago.place(p.x, p.z, c.heading); follow.setMode(false); }
  santiago.root.rotation.set(0, santiago.heading, 0); santiago.play('Idle_Loop', 0.15, 1, true);
  document.body.classList.add('cine-on');
  arrest.start(inside ? people.shop : people.street, inside ? interior : world);
}
/** stanza della caserma con Santiago dentro */
function buildStation() {
  if (inside) people.leaveShop();
  heist.leave(); mall = null;
  police.reset();
  interior.build(stationDoor, 'Caserma');
  people.till = 0; people.enterShop(interior);
  interior.scene.add(santiago.root, weapons.fx, people.fx, items.fx);
  inside = true;
}
/** cambio di scena a schermo nero, più lungo di quello delle porte */
async function cut(change: () => void, black = 250) {
  busy = true; fade.classList.add('on');
  await new Promise((r) => setTimeout(r, 300));
  rushing = true;
  try { change(); } catch (e) { console.error('cambio di scena non riuscito', e); }
  await new Promise((r) => setTimeout(r, black));
  rushing = false;
  fade.classList.remove('on'); busy = false;
}
arrest.onJail = () => void cut(() => { buildStation(); weapons.seize(); arrest.jail(); });
arrest.onWake = () => void cut(() => {
  env.hour = (env.hour + 8) % 24;
  buildStation(); weapons.seize();
  santiago.health = Math.max(50, santiago.health); santiago.stamina = 100; santiago.tired = false;
  arrest.wake();
}, 500);
arrest.onFree = () => {
  jailed = false; santiago.dead = false; heist.enter();
  document.body.classList.remove('cine-on');
  follow.yaw = 0.6 + Math.PI; /* verso la porta della cella */ follow.snap();
  const full = Math.min(2000, Math.round(santiago.money * 0.1)), helped = story.shield && full > 0, fine = helped ? Math.round(full / 4) : full;
  if (helped) { story.shield = false; story.save(); }
  setTimeout(() => {
    if (!inside || interior.shop !== stationDoor) return;
    arrest.open();
    if (fine > 0) cash(-fine, 'Multa');
    showToast(fine > 0 ? `Puoi andare: multa di € ${fine.toLocaleString('it-IT')}${helped ? ', ridotta dall\'avvocato' : ''}` : 'Puoi andare');
  }, 1600);
};
/** dopo la morte: risveglio in infermeria, poi si esce dalla Casa della salute (world/hospital.ts) */
const clinicDoor = placeDoor(CLINIC), discharge = new Discharge(santiago, clinicDoor, input.touch);
function hospital() {
  void cut(() => {
    rides.reset();
    if (car) { const c = car; carCard.hide(); santiago.root.removeFromParent(); car = null; driving = false; if (c.owned) fleet.touch(c); follow.setMode(false); }
    if (inside) people.leaveShop();
    heist.leave(); mall = null;
    police.reset(); weapons.select(0);
    interior.build(clinicDoor, CLINIC.n);
    people.till = 0; people.enterShop(interior);
    inside = true;
    interior.scene.add(santiago.root, weapons.fx, people.fx, items.fx);
    santiago.health = 100; santiago.stamina = 100; santiago.tired = santiago.swimming = false;
    deathEl.classList.remove('on'); document.body.classList.add('cine-on');
    discharge.start();
  });
}
discharge.onOut = () => void veil(() => {
  inside = false; people.leaveShop(); heist.leave();
  scene.add(santiago.root, weapons.fx, people.fx, items.fx);
  discharge.outside();
});
discharge.onEnd = () => {
  santiago.dead = false; document.body.classList.remove('cine-on');
  follow.yaw = santiago.heading + Math.PI; follow.snap();
  // conto dell'ospedale: il 5% di quello che si ha, al massimo 500 €
  const bill = Math.min(500, Math.round(santiago.money * 0.05));
  if (bill > 0) { cash(-bill, 'Ospedale'); showToast(`Conto dell'ospedale: € ${bill}`); }
};
const deathEl = document.createElement('div'); deathEl.className = 'death'; deathEl.innerHTML = '<b>and nothing</b>'; hud.appendChild(deathEl);
let deadT = 0, hurtCool = 0;
/** danni: investito dal traffico, annegamento */
function hazards(dt: number) {
  hurtCool = Math.max(0, hurtCool - dt);
  if (missions.cine) return;
  if (cheat.god) { santiago.health = 100; }
  if (cheat.stamina) { santiago.stamina = 100; santiago.tired = false; }
  // gli schianti in auto non fanno più male a Santiago
  if (!car && !inside) {
    if (santiago.swimming && santiago.tired) santiago.damage(dt * 9);
    if (hurtCool <= 0) for (const c of vehicles.cars) {
      const sp = Math.abs(c.speed);
      if (sp < 4 || Math.hypot(c.pos.x - santiago.pos.x, c.pos.z - santiago.pos.z) > c.model.L / 2 + 0.4) continue;
      const lx = (santiago.pos.x - c.pos.x) * Math.cos(c.heading) - (santiago.pos.z - c.pos.z) * Math.sin(c.heading);
      if (Math.abs(lx) > c.model.W / 2 + 0.3) continue;
      santiago.damage(sp * 3.2); hurtCool = 1; showToast('Investito!');
      break;
    }
  }
  if (santiago.health <= 0 && !santiago.dead) {
    santiago.dead = true; deadT = 0; records.add('deaths'); records.fail();
    deathEl.innerHTML = '<b>and nothing</b>'; deathEl.classList.add('on');
    if (wheel.open) wheel.hide(false);
  }
}
/** Santiago cade all'indietro; dopo qualche secondo si risveglia in ospedale */
function dying(dt: number) {
  deadT += dt;
  if (jailed || discharge.on) return; // ci pensano arrest.ts e hospital.ts
  if (!car) { santiago.root.rotation.order = 'YXZ'; santiago.root.rotation.x = -Math.min(1, (deadT / 0.7) ** 2) * Math.PI / 2 * 0.97; santiago.root.position.y = santiago.pos.y + Math.min(1, deadT / 0.7) * 0.12; }
  if (deadT > 3.2 && !busy) { deadT = -100; hospital(); }
}

const carCard = new CarCard(hud);
/** in corsa: Santiago si butta fuori, l'auto va avanti da sola */
function bailOut() {
  const c = car!;
  const sp = Math.abs(c.speed);
  driving = false; car = null;
  carCard.hide();
  if (c.owned) fleet.touch(c);
  c.coasting = true;
  let side = 1, p = c.exitPoint(1);
  if (world.obstaclesNear(p.x, p.z, 0.4).some((o) => o !== c.rect && insidePoly(p.x, p.z, o))) { side = -1; p = c.exitPoint(-1); }
  // esce con la velocità dell'auto, un po' rallentato, più una spinta verso il lato della portiera
  const lx = Math.cos(c.heading) * side, lz = -Math.sin(c.heading) * side;
  scene.add(santiago.root);
  santiago.bail(p.x, p.z, c.vel.x * 0.55 + lx * 2.5, c.vel.y * 0.55 + lz * 2.5);
  santiago.damage(Math.min(45, 4 + sp * 1.1));
  hurtCool = 2; // l'auto che se ne va non lo investe
  follow.setMode(false);
}
/** auto già usate: il furto si conta una volta sola */
const used = new WeakSet<Car>();
function toggleCar(target?: Car) {
  if (target && missions.refuses(target)) { showToast('Non è il momento'); return; }
  if (target && rides.enter(target)) return;
  if (!driving && target) {
    if (santiago.tumbleT >= 0) return; // prima si rialza
    driving = true;
    if (!target.owned && !used.has(target)) records.add('stolen');
    used.add(target);
    car = myCar = target; keepLast(target);
    // auto di servizio ferma, con la polizia in giro
    if (target.controlled) police.stolen(target);
    vehicles.takeOver(target);
    car.root.add(santiago.root);
    santiago.root.position.copy(car.seat);
    if (!missions.active) carCard.show(car.model);
    santiago.root.rotation.set(0, 0, 0);
    santiago.play('Driving_Loop', 0.15, 1, true);
  } else {
    driving = false;
    carCard.hide();
    const c = car!;
    car = null;
    if (c.owned) fleet.touch(c);
    // si scende dal lato del guidatore, o dall'altro se lì c'è un muro
    let p = c.exitPoint(1);
    if (world.obstaclesNear(p.x, p.z, 0.4).some((o) => o !== c.rect && insidePoly(p.x, p.z, o))) p = c.exitPoint(-1);
    scene.add(santiago.root);
    santiago.place(p.x, p.z, c.heading);
  }
  follow.setMode(driving);
}

/** auto parcheggiate: chiuse, si accendono coi fili */
const hotwire = new HotWire(mini, world, vehicles, people, police, santiago, { toast: (t) => showToast(t), drive: (c) => toggleCar(c), look: () => follow.yaw + Math.PI });

// autisti chiamati dal telefono: Nicolò con un'auto, e il taxi
const rides = new Rides({
  vehicles, world, pos: () => santiago.pos, people: () => people.positions(),
  toast: (t) => showToast(t), text: (w, t) => phone.message(w, t),
  handOver: (c) => {
    const p = c.exitPoint(1);
    people.addNicolo(p.x, p.z, c.heading + Math.PI / 2);
    fleet.touch(c); showToast(`Nicolò ti ha portato la ${c.model.name}`);
  },
  spot: () => { const s = world.findRoadSpot(santiago.pos.x, santiago.pos.z, 9); return s && s.d < 90 ? s : null; },
  board: (c) => {
    phone.close();
    driving = true; car = c;
    c.root.add(santiago.root);
    // passeggero: accanto al posto di guida
    santiago.root.position.set(-c.seat.x, c.seat.y, c.seat.z); santiago.root.rotation.set(0, 0, 0);
    santiago.play('Sitting_Idle_Loop', 0.15, 1, true);
    follow.setMode(true); records.add('rides');
    showToast(input.touch ? 'In viaggio' : 'In viaggio. E: salta il tragitto');
  },
  leave: (c) => {
    driving = false; car = null; carCard.hide(); follow.setMode(false);
    // scende dal lato del marciapiede
    let p = c.exitPoint(-1);
    if (world.obstaclesNear(p.x, p.z, 0.4).some((o) => o !== c.rect && insidePoly(p.x, p.z, o))) p = c.exitPoint(1);
    scene.add(santiago.root); santiago.place(p.x, p.z, c.heading);
  },
  pay: (n, why) => { if (!n) return true; if (n > santiago.money) return false; cash(-n, why); return true; },
  // schermo nero finché la zona d'arrivo non è costruita
  cut: (change) => void (async () => {
    busy = rushing = true; fade.classList.add('on');
    await new Promise((r) => setTimeout(r, 300));
    change(); follow.snap();
    const t0 = performance.now();
    do await new Promise((r) => setTimeout(r, 200)); while (world.pending && performance.now() - t0 < 6000);
    rushing = false; follow.snap(); fade.classList.remove('on'); busy = false;
  })(),
});
/** schermo nero mentre le cose cambiano, finché la zona nuova non è costruita */
async function veil(change: () => void) {
  busy = rushing = true; fade.classList.add('on');
  await new Promise((r) => setTimeout(r, 300));
  try { change(); } catch (e) { console.error('missione: cambio di scena non riuscito', e); }
  follow.snap();
  const t0 = performance.now();
  do await new Promise((r) => setTimeout(r, 120)); while (world.pending && performance.now() - t0 < 8000);
  rushing = false; follow.snap(); fade.classList.remove('on'); busy = false;
}
/** foto della missione: copia ridotta del fotogramma appena disegnato */
let shutter: ((img: string) => void) | null = null;
function develop() {
  const f = shutter!, c = document.createElement('canvas'), s = renderer.domElement, k = Math.min(s.width, (s.height * 16) / 9) * 0.6; shutter = null;
  c.width = 640; c.height = 360; c.getContext('2d')!.drawImage(s, (s.width - k) / 2, (s.height - (k * 9) / 16) / 2, k, (k * 9) / 16, 0, 0, 640, 360);
  f(c.toDataURL('image/jpeg', 0.8));
}
// missioni secondarie (story/engine.ts)
const missions = new Missions(hud, input.touch, {
  world, vehicles, people, me: santiago, env, map: mapData, story, police,
  car: () => car, last: () => myCar,
  onFoot: (x, z, h) => {
    rides.reset(); play.stop();
    if (inside) { mall = null; inside = false; people.leaveShop(); heist.leave(); }
    if (car) { const c = car; driving = false; car = null; carCard.hide(); if (c.owned) fleet.touch(c); follow.setMode(false); }
    scene.add(santiago.root, weapons.fx, people.fx, items.fx);
    santiago.root.rotation.set(0, h, 0); santiago.play('Idle_Loop', 0.15, 1, true); santiago.place(x, z, h);
    santiago.health = Math.max(60, santiago.health);
    follow.yaw = h + Math.PI; follow.snap();
  },
  drive: (c) => { used.add(c); if (car !== c) toggleCar(c); follow.yaw = c.heading + Math.PI; follow.snap(); },
  free: () => ready && !inside && !busy && !santiago.dead,
  dead: () => santiago.dead || jailed || arrest.on,
  veil,
  cash, toast: (t) => showToast(t),
  hold: (id, paint) => fleet.hold(id, paint), drop: (id) => fleet.drop(id),
  give: (id, paint, at, mine) => {
    if (fleet.size >= fleet.capacity) return false;
    if (mine) { mine.controlled = mine.keep = false; fleet.adopt(mine); return true; }
    const s = world.findRoadSpot(at.x, at.z, 9), m = modelById(id)!; if (!s) return false;
    const o = Math.max(0, s.w / 2 - 1.2); fleet.buyStreet(m, paint, s.x - Math.cos(s.heading) * o, s.z + Math.sin(s.heading) * o, s.heading);
    return true;
  },
  lookAt: (x, z) => { follow.yaw = Math.atan2(x - santiago.pos.x, z - santiago.pos.z) + Math.PI; follow.pitch = 0.03; },
  view: () => follow,
  shoot: (done) => { shutter = done; },
  hurt: (n) => { santiago.damage(n); hurtEl.classList.remove('on'); void hurtEl.offsetWidth; hurtEl.classList.add('on'); },
  cine: (on) => { document.body.classList.toggle('cine-on', on); if (on) { phone.close(); if (wheel.open) wheel.hide(false); weapons.select(0); items.equip(null); syncItem(); if (santiago.crouching) santiago.toggleCrouch(); } else { follow.yaw = (car ? car.heading : santiago.heading) + Math.PI; follow.snap(); } },
});
scene.add(missions.root);
void missions.load();
pause.inMission = () => missions.active; pause.onQuit = () => missions.abort();
// incassi delle attività: ogni 24 ore di gioco, col messaggio dello studio
const income = new Income(estates);
const collect = () => income.update(story.now, (e, n) => { cash(n, `Incasso: ${e.n}`); phone.message('conti', `${e.n}: incasso di oggi € ${n.toLocaleString('it-IT', { useGrouping: 'always' } as object)}, già sul conto.`); });
/** l'informatore sceglie un posto non rapinato da poco: metà delle volte una banca o una gioielleria */
function newTip() {
  const p = inside && interior.shop ? interior.shop : santiago.pos, hit = Object.entries(robbed).filter(([, t]) => Date.now() - t < CLOSED_MIN * 60000).map(([k]) => k.split(',').map(Number));
  const all = mapData.shops.filter((s) => s.t in TILL && !hit.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 8) && !ESTATES.some((e) => e.day && Math.hypot(e.x - s.x, e.z - s.z) < 8));
  const rich = all.filter((s) => isSecure(s.t)), near = all.filter((s) => !isSecure(s.t) && Math.hypot(s.x - p.x, s.z - p.z) < 2500);
  const list = rich.length && (!near.length || Math.random() < 0.5) ? rich : near;
  if (!list.length) return null;
  const s = list[Math.floor(Math.random() * list.length)];
  story.tip = { n: s.n || SHOP_NAME[s.t] || 'Negozio', t: s.t, x: s.x, z: s.z, until: story.now + 24 }; story.save();
  return story.tip;
}

const camDir = new THREE.Vector3();
const timer = new THREE.Timer();
// menu principale: all'avvio (tranne ?gioca nei test o dopo Nuova partita) e dal menu pausa
const menu = new MainMenu(input.touch, () => ({ money: santiago.money, weapons: weapons.owned.size - 1, car: fleet.last?.model.name ?? null }));
if (benching) env.hour = 17.5; // misure sempre con la stessa luce
const skipMenu = params.has('gioca') || benching || sessionStorage.getItem('gtm-gioca') !== null;
sessionStorage.removeItem('gtm-gioca');
if (!skipMenu) menu.show();
menu.onPlay = () => { timer.getDelta(); follow.snap(); input.consumeAction(); input.consumeLook(); };
pause.onMenu = () => { pause.toggle(false); if (wheel.open) wheel.hide(false); menu.show(); };
// telefono
const carPhoto = new CarPhoto(env.mix.noon);
let snap: (() => void) | null = null;
const phone = new Phone(hud, {
  touch: input.touch, bank, estates, fleet, map: mapData, story, income, records,
  money: () => santiago.money,
  pay: (n, why) => cash(-n, why),
  hour: () => env.hour,
  pos: () => (inside && interior.shop ? interior.shop : car ? car.pos : santiago.pos),
  ready: () => ready && !santiago.dead && !busy && !arrest.on && !menu.open && !pause.open && !fullMap.open && !store.open && !inGarage && !play.riding && !dining.on && !santiago.swimming && !mini.open && !missions.cine && !portrait.matches && !(car && car !== rides.taxi && Math.abs(car.speed) > 3),
  denied: () => { if (car && car !== rides.taxi && Math.abs(car.speed) > 3) showToast('Fermati per usare il telefono'); },
  openMap: () => (inside ? showToast('Esci per aprire la mappa') : openMap()),
  photo: (m, paint, out) => { snap = () => carPhoto.shoot(renderer, m, paint, out); },
  deliver: (m, paint) => {
    const p = inside ? exitDoor() : santiago.pos, s = world.findRoadSpot(car ? car.pos.x : p.x, car ? car.pos.z : p.z, 9);
    if (!s || s.d > 90) return 'Qui non c\'è una strada vicina: spostati e riprova.';
    // accostata a destra
    const o = Math.max(0, s.w / 2 - 1.3);
    fleet.buyStreet(m, paint, s.x - Math.cos(s.heading) * o, s.z + Math.sin(s.heading) * o, s.heading);
    return null;
  },
  bring: (from, i) => {
    if (missions.active) return 'Prima finisci la missione.';
    if (inside) return 'Esci in strada, poi chiamalo.';
    if (car) return 'Scendi dall\'auto, poi chiamalo.';
    if (police.stars) return 'Con la polizia in giro Nicolò non si muove.';
    const c = from === 'street' ? fleet.street[i] : null, d = from === 'parked' ? fleet.parked[i] : null;
    if (!c && !d) return 'Questa auto non c\'è più.';
    if (c && Math.hypot(c.pos.x - santiago.pos.x, c.pos.z - santiago.pos.z) < 60) return 'È già qui vicino: guarda sulla mappa.';
    cash(-BRING, 'Nicolò ti porta l\'auto');
    rides.bring(() => (c ? (fleet.street.includes(c) ? c : null) : fleet.parked.includes(d!) ? fleet.take(d!.g!, d!.s!, santiago.pos.x, santiago.pos.z, 0) : null));
    return null;
  },
  taxi: (dest) => {
    if (missions.active) return 'Prima finisci la missione.';
    if (inside) return 'Esci in strada, poi chiamalo.';
    if (car) return 'Scendi dall\'auto, poi chiamalo.';
    if (police.stars) return 'Con la polizia in giro i taxi non si fermano.';
    rides.order(dest);
    return null;
  },
  waiting: () => rides.waiting, cancelTaxi: () => rides.cancel(),
  stars: () => police.stars, soften: () => police.soften(), askTip: newTip,
  moved: syncEstates,
});
phone.onJob = () => showToast('Ci sei: la missione arriva con la storia');
// il telefono in mano a Santiago, con lo schermo acceso verso di lui
const handset = new THREE.Group();
{
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.012), new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.3 })), s = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.138), new THREE.MeshBasicMaterial({ color: 0xffb3d6 }));
  s.rotation.y = Math.PI; s.position.z = -0.0065; handset.add(b, s); handset.visible = false; people.fx.add(handset);
}
let phoneArm = false;
/** braccio col telefono: davanti al viso, o all'orecchio in una chiamata */
function holdPhone() {
  const on = phone.open && !car && !santiago.dead && !play.hands;
  if (on) {
    const h = santiago.heading, f = [Math.sin(h), Math.cos(h)], r = [-Math.cos(h), Math.sin(h)], talk = phone.talking, a = talk ? 0.05 : 0.42, b = talk ? 0.13 : 0.02;
    santiago.reach = { p: new THREE.Vector3(santiago.pos.x + f[0] * a + r[0] * b, santiago.pos.y + (talk ? 1.62 : 1.38) - (santiago.crouching ? 0.45 : 0), santiago.pos.z + f[1] * a + r[1] * b), both: false, up: false };
    santiago.hand.getWorldPosition(handset.position).y += 0.05; handset.rotation.set(talk ? 0 : -0.35, h + (talk ? Math.PI / 2 : 0), 0, 'YXZ');
  } else if (phoneArm) santiago.reach = null;
  handset.visible = phoneArm = on;
}
let menuT = 0;
const menuCam = new THREE.Vector3();
/** sotto il menu: la città gira lenta attorno a Santiago, col traffico che passa */
function menuFrame() {
  const dt = Math.min(timer.getDelta(), 0.1);
  menuT += dt;
  const c = inside && interior.shop ? interior.shop : car ? car.pos : santiago.pos;
  world.update(c.x, c.z, settings.viewDistance, buildBudget());
  people.update(dt, c.x, c.z, null);
  vehicles.update(dt, c.x, c.z, car, people.positions());
  if (!inside && !car) santiago.animate(dt);
  const a = menuT * 0.05 + 0.6, R = 30;
  camera.position.set(c.x + Math.sin(a) * R, 9 + Math.sin(menuT * 0.11) * 1.5, c.z + Math.cos(a) * R);
  // il centro dell'inquadratura sta un po' a destra: a sinistra c'è il menu
  camera.lookAt(menuCam.set(c.x - Math.cos(a) * 9, 4, c.z + Math.sin(a) * 9));
  props.update(dt, c.x, c.z, world.chunks, world.version, settings.viewDistance);
  env.follow(menuCam.set(c.x, 0, c.z));
  waterNormals.offset.x += dt * 0.02; waterNormals.offset.y += dt * 0.013;
  renderer.render(scene, camera);
  fps.tick();
  if (debug.frames >= 8 && debug.chunks > 0 && !world.pending) hideLoading();
  debug.frames++; debug.fps = fps.value; debug.chunks = world.chunkCount;
}
timer.connect(document);
// su telefono si gioca in orizzontale: in verticale il gioco resta in pausa sotto l'avviso "Ruota il telefono"
const portrait = matchMedia('(orientation: portrait) and (pointer: coarse)');
// dove il browser lo permette (Android a schermo intero) blocca l'orientamento; Safari su iPhone lo ignora
addEventListener('pointerdown', () => { (screen.orientation as any)?.lock?.('landscape')?.catch?.(() => {}); }, { once: true });

// guardaroba di prova: Santiago fermo, inquadrato da davanti a destra dello schermo
const dressCam = new THREE.Vector3(), dressLook = new THREE.Vector3(), dressSide = new THREE.Vector3();
function dressingView() {
  const dt = Math.min(timer.getDelta(), 0.1);
  santiago.play('Idle_Loop', 0.2, 1, true);
  santiago.animate(dt);
  const h = santiago.heading, p = santiago.pos;
  const fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
  dressSide.set(fwd.z, 0, -fwd.x);
  dressLook.copy(p).addScaledVector(dressSide, -0.6).setY(p.y + 1.15);
  dressCam.copy(p).addScaledVector(fwd, 2.3).addScaledVector(dressSide, -0.6).setY(p.y + 1.4);
  camera.position.copy(dressCam);
  camera.lookAt(dressLook);
  renderer.render(inside ? interior.scene : scene, camera);
}

// misura delle prestazioni (?prof): quanto costa ogni parte a ogni fotogramma
const prof = new Profiler(renderer);
// in sviluppo: ogni pagina aperta (anche dal telefono) dice al server indirizzo e dispositivo, per capire cosa sta girando
if (import.meta.env.DEV) fetch(import.meta.env.BASE_URL + '__prof', { method: 'POST', body: JSON.stringify({ ciao: location.href, prof: prof.on, ua: navigator.userAgent, standalone: (navigator as unknown as { standalone?: boolean }).standalone ?? false }) }).catch(() => {});
if (prof.on) {
  prof.wrap(world, 'update', 'città (blocchi)');
  prof.wrap(props, 'update', 'decorazioni');
  prof.wrap(vehicles, 'update', 'traffico');
  prof.wrap(Car.prototype, 'update', 'fisica auto');
  prof.wrap(people, 'update', 'passanti');
  prof.wrap(santiago, 'update', 'Santiago');
  prof.wrap(follow, 'update', 'telecamera');
  prof.wrap(minimap, 'update', 'minimappa');
  prof.wrap(mapData, 'track', 'percorso');
  prof.wrap(env, 'follow', 'cielo/ombre');
  prof.wrap(renderer, 'render', 'render');
  prof.wrap(weapons, 'update', 'armi');
  prof.wrap(input, 'update', 'comandi');
  Object.defineProperty(debug, 'prof', { get: () => prof.report });
  prof.state = () => ({ auto: driving, dentro: inside, x: Math.round((car ?? santiago).pos.x), z: Math.round((car ?? santiago).pos.z), blocchi: world.chunkCount, passanti: people.street.length, traffico: vehicles.cars.length, ombre: settings.shadows, vista: settings.viewDistance, ris: settings.resolution, pezzi: (() => { const w = world.worst; world.worst = {}; return w; })(), worker: Wardrobe.lastMs ? Math.round(Wardrobe.lastMs) : 'no' });
}
function frame() {
  timer.update();
  if (menu.open) { input.consumeAction(); input.consumeLook(); input.consumeJump(); input.mapPressed = false; menuFrame(); return; }
  if (pause.open && pause.dressing && !driving) { dressingView(); return; }
  if (store.open) { input.consumeAction(); input.consumeLook(); if (store.dressing) dressingView(); else { timer.getDelta(); renderer.render(inside ? interior.scene : scene, camera); } return; }
  if (portrait.matches || pause.open || fullMap.open || (missions.modal && !missions.cine)) { input.consumeAction(); input.consumeJump(); input.consumeCrouch(); input.mapPressed = false; return; }
  // con la ruota delle armi aperta il gioco va al rallentatore
  const dt = frozen ? 1e-5 : Math.min(timer.getDelta(), 0.1) * (wheel.open ? 0.25 : 1);
  if (inGarage) {
    input.consumeAction(); input.consumeLook();
    garage.frame(dt, camera);
    renderer.render(garage.scene, camera);
    fps.tick();
    return;
  }
  env.tick(dt); story.tick(env.hour); collect();
  input.update();
  if (mini.open) { input.move.x = input.move.y = 0; if (santiago.dead || busy || car) mini.close(); }
  if (phone.open) input.run = false; // col telefono in mano si cammina
  if (input.mapPressed) { input.mapPressed = false; openMap(); }
  const cab = rides.taxi;
  if (driving && !cab) input.driveTouch(dt);
  const pressed = input.consumeAction();
  if (pressed && !car) phone.close();
  if (pressed) { arrest.hurry(); discharge.hurry(); }
  const action = pressed && !busy && !santiago.dead && !arrest.on && !missions.cine;
  const look = () => { const l = input.consumeLook(); if (wheel.open) l.x = l.y = 0; return l; };
  if (input.consumeJump() && !dining.on && !missions.cine && !car && !busy && !wheel.open && !phone.open) { if (play.riding) play.jump(); else if (!arrest.on && !discharge.on) { santiago.crowd = inside ? people.shop : people.street; santiago.jump(inside ? interior : world); } }
  if (input.consumeCrouch() && !dining.on && !missions.cine && !car && !busy && !wheel.open && !phone.open && !play.riding && !arrest.on) santiago.toggleCrouch();
  const low = santiago.crouching && !car;
  input.crouched = low; follow.low = low;
  if (!santiago.dead) hazards(dt); else dying(dt);

  people.foe.pos.copy(santiago.pos).y += low ? 0.75 : 1.25; people.foe.speed = santiago.speed; people.foe.low = low;
  people.foe.ok = !car && !santiago.dead && !busy && !santiago.swimming;
  // la polizia prima di passanti e auto: decide dove vanno agenti e pattuglie in questo fotogramma
  const look_ = santiago.wardrobe.look, here_ = car ? car.pos : santiago.pos;
  police.truce = missions.racing || missions.brawling;
  police.update(dt, { pos: here_, speed: car ? Math.abs(car.speed) : santiago.speed, car, inside: inside ? interior : null, off: santiago.dead || busy || missions.cine, armed: weapons.armed, swimming: santiago.swimming, outfit: [look_.top, look_.topColor, look_.legs, look_.legsColor, look_.hair, look_.hat, look_.face, look_.back].join(), camera, low });
  phone.update(dt, !missions.active && !police.stars && !santiago.dead && !busy && !arrest.on && !weapons.armed && !play.riding && !dining.on && !(inside && interior.panel));
  if (snap) { snap(); snap = null; }
  wanted.update(police);
  speedo.update(car && car !== cab && !missions.cine ? car : null);
  records.update(dt, here_, inside || cab || busy || santiago.dead || play.riding ? null : car ? 'drive' : 'walk', car ? car.speed : 0, police.stars);
  eye.update(dt, low, Math.max(police.notice, missions.notice, inside ? heist.notice : 0), low && police.stars > 0 && police.seen);
  missions.update(dt, inside);
  minimap.police = { blips: inside ? [] : [...police.blips(), ...missions.blips], area: police.stars && !inside ? { x: police.last.x, z: police.last.y, r: police.radius, hot: !police.seen } : inside ? null : missions.area };
  if (inside) {
    if (dining.on && (santiago.dead || busy)) dining.clear();
    if (santiago.dead) santiago.animate(dt); else if (dining.on) dining.update(dt); else santiago.update(dt, input, follow.yaw, interior, aimSetup());
    people.update(dt, santiago.pos.x, santiago.pos.z, interior);
    focus.copy(santiago.pos);
    follow.update(dt, focus, santiago.heading, santiago.speed, look(), interior);
    combat(dt, interior, people.shop, []);
    const atDoor = santiago.pos.y < 1 && interior.nearDoor(santiago.pos.x, santiago.pos.z);
    const spot = dining.on ? null : !atDoor ? interior.nearPoint(santiago.pos.x, santiago.pos.z, santiago.pos.y) : null;
    const loot = lootHere(people.shop);
    input.setContext(false, atDoor || !!spot || !!loot, loot ? loot.label : spot ? spot.label : 'Esci');
    if (spot && !busy) tell(spot.label);
    if (dining.on) input.setContext(false, true, 'Alzati');
    if (dining.on) { if (action) dining.up(); }
    else if (action && loot) loot.run();
    else if (action && spot) { if (spot.id === 'siediti') sitDown(spot); else if (!heist.use(spot)) usePoint(spot.id, spot.i); }
    else if (action && atDoor) exitShop();
    else if (action && items.current && items.start()) syncItem();
    heist.update(dt, santiago.pos.x, santiago.pos.z, weapons.armed);
    // mani sulla centralina, col disturbatore nella destra
    const box = heist.jamming ? interior.panel : null;
    santiago.reach = box ? { p: aimTmp.set(box.x - Math.cos(santiago.heading) * 0.2, santiago.crouching ? 1.25 : 1.4, box.z + Math.sin(santiago.heading) * 0.2).clone(), both: !santiago.crouching, up: false } : null;
    if (!box) holdPhone();
    if (box) santiago.face(box.x, box.z, dt);
    jammer.visible = !!box;
    if (box) { santiago.hand.getWorldPosition(jammer.position).y += 0.06; jammer.rotation.y = santiago.heading; jammerLed.color.setHex(performance.now() % 300 < 150 ? 0xff2d95 : 0x400a22); }
    interior.setDrawer(people.tillOpen ? 1 : 0, dt);
    for (const f of interior.ticks) f(dt, santiago);
    // fuori si prepara la zona dell'uscita più vicina (dopo un arresto, in ospedale, o dall'altro portale della galleria)
    if (interior.exits.length || interior.shop === stationDoor || discharge.on) { const q = exitDoor(); world.update(q.x, q.z, settings.viewDistance, buildBudget()); }
    arrest.update(dt, camera); discharge.update(busy ? 0 : dt, camera);
    renderer.render(interior.scene, camera);
  } else {
    const here = car ? car.pos : santiago.pos;
    world.update(here.x, here.z, settings.viewDistance, buildBudget());
    if (!carPlaced) {
      // solo a zona pronta: coi primi blocchi la strada "più vicina" può essere a duecento metri
      const spot = world.settled(santiago.pos.x, santiago.pos.z) ? world.findRoadSpot(santiago.pos.x, santiago.pos.z) : null;
      if (spot) {
        myCar = returnCar(spot); used.add(myCar); carPlaced = true;
      }
    }
    // cosa si può fare qui: salire/scendere da un'auto (vera o parcheggiata) o entrare in un negozio
    const sx = santiago.pos.x, sz = santiago.pos.z, onFoot = !driving && !santiago.swimming;
    const real = onFoot ? vehicles.nearestCar(sx, sz, ENTER_DIST) : null;
    const parked = onFoot ? vehicles.nearestParked(sx, sz, ENTER_DIST) : null;
    const carDist = Math.min(real?.d ?? Infinity, parked?.d ?? Infinity);
    const shop = onFoot ? world.nearestShop(sx, sz, 2.2) : null;
    const nearCar = carDist < ENTER_DIST;
    const shopFirst = shop && (!nearCar || Math.hypot(sx - shop.x, sz - shop.z) < carDist + 0.5);
    const atGarage = car && !cab && Math.abs(car.speed) <= 3 ? nearGarage(car) : null;
    if (cab) input.setContext(false, !busy, 'Salta');
    else if (car) input.setContext(true, Math.abs(car.speed) <= 3, atGarage ? (atGarage.shop.t === 'garage' ? 'Parcheggia' : 'Officina') : 'Esci');
    const loot = lootHere(people.street);
    if (!car) input.setContext(false, nearCar || !!shop || !!loot || !!play.prompt || !!street.prompt || !!rides.prompt || !!missions.prompt, loot ? loot.label : missions.prompt ? missions.prompt.label : rides.prompt ? rides.prompt.label : play.prompt ? play.prompt.label : street.prompt && !nearCar && !shop ? street.prompt.label : 'Entra');
    if (action) {
      if (cab) rides.skip();
      else if (loot) loot.run();
      else if (missions.prompt && !car) missions.prompt.run();
      else if (rides.prompt && !car) rides.prompt.run();
      else if (play.prompt && !car) play.prompt.run();
      else if (atGarage) (atGarage.shop.t === 'garage' ? storeCar : enterGarage)(atGarage);
      else if (car) { if (Math.abs(car.speed) <= 3) toggleCar(); else bailOut(); }
      else if (shopFirst && shop && shop.shop.t === 'casa' && !shop.shop.e) enterShop(homeDoor);
      else if (shopFirst && shop && shop.shop.t === 'caserma' && police.stars) showToast('Meglio non entrare');
      else if (shopFirst && shop && shop.shop.t === 'officina') showToast('In officina si entra con l\'auto');
      else if (shopFirst && shop) enterShop(shop);
      else if (real && real.d <= carDist) toggleCar(real.car);
      else if (parked) hotwire.start(parked.props, parked.i);
      else if (street.prompt && !car) street.prompt.run();
      else if (items.current && items.start()) syncItem();
    }
    insideCar = driving;
    // l'auto guidata si muove prima del traffico, che poi disegna le ruote di tutte (prima restavano indietro di un fotogramma)
    if (!busy) rides.update(dt, police.stars > 0);
    if (cab) { if (!busy && car === cab) rides.drive(dt, police.stars > 0); }
    else if (car && pilot) pilot(dt, car);
    else if (car) car.update(dt, santiago.dead || missions.cine || missions.locked ? { throttle: 0, steer: 0, handbrake: true } : { throttle: input.move.y, steer: input.move.x, handbrake: input.brake }, world);
    // gli investimenti prima di muovere i passanti (che altrimenti si scansano dalla sagoma dell'auto e non vengono mai presi)
    for (const c of vehicles.cars) if ((c === car && c !== cab) || c.coasting) people.hitByCar(c);
    people.update(dt, here.x, here.z, null);
    vehicles.update(dt, here.x, here.z, car, people.positions());
    if (car) {
      santiago.animate(dt);
      play.update(dt, false, input, follow.yaw);
      focus.copy(car.pos);
      follow.aim = false;
      follow.update(dt, focus, car.heading, Math.abs(car.speed), look(), world);
      combat(dt, world, people.street, []);
    } else {
      holdPhone();
      if (santiago.dead) santiago.animate(dt); else if (missions.cine) { /* la muove la scena */ } else if (!play.riding) santiago.update(dt, input, follow.yaw, world, aimSetup());
      hotwire.update(dt);
      play.update(dt, !santiago.dead && !busy, input, follow.yaw);
      street.update(!santiago.dead && !busy && !missions.cine);
      if (street.prompt) tell(street.prompt.label);
      focus.copy(santiago.pos);
      if (santiago.swimming) focus.y = world.waterLevel - 1;
      follow.update(dt, focus, play.riding ? play.view : santiago.heading, santiago.speed, look(), world);
      combat(dt, world, people.street, vehicles.cars.map((c) => c.rect));
    }
    props.update(dt, focus.x, focus.z, world.chunks, world.version, settings.viewDistance);
    weather.update(dt, env.hour, scene); env.follow(focus);
    waterNormals.offset.x += dt * 0.02; waterNormals.offset.y += dt * 0.013;
    arrest.update(dt, camera); discharge.update(busy ? 0 : dt, camera); missions.camera(camera);
    renderer.render(scene, camera); if (shutter) develop();
  }
  // minimappa: la direzione della telecamera è in alto
  camera.getWorldDirection(camDir);
  const mp = inside && interior.shop ? interior.shop : car ? car.pos : santiago.pos;
  minimap.update(dt, mp.x, mp.z, Math.atan2(camDir.x, camDir.z), car ? car.heading : santiago.heading, car ? Math.abs(car.speed) : 0, rides.coming ? [...myCars(), { x: rides.coming.pos.x, z: rides.coming.pos.z }] : myCars(), !!car);
  minimap.setStatus(santiago.health / 100, santiago.stamina / 100, santiago.tired);
  mapData.track(dt, mp.x, mp.z, car, santiago.heading);
  navCard.update(mapData, !inside && !missions.cine && !santiago.dead, !!car);
  fps.tick();
  if (debug.frames >= 8 && debug.chunks > 0 && !world.pending) hideLoading(); // i primi blocchi della città ci sono
  debug.frames++; debug.fps = fps.value; debug.chunks = world.chunkCount; debug.inside = inside; debug.driving = insideCar;
  debug.calls = renderer.info.render.calls; debug.tris = renderer.info.render.triangles;
}
renderer.setAnimationLoop(() => { prof.begin(); frame(); prof.end(); });
if (bench && benching) {
  // con ?bench la scena ferma nel punto più lento misurato sull'iPhone, altrimenti il giro in auto
  const [x0, z0] = bench.benchStill ? [880, -87] : bench.TOUR[0];
  santiago.place(x0, z0, Math.PI / 2); follow.yaw = santiago.heading + Math.PI; follow.snap();
  const t0 = performance.now(), go = setInterval(() => {
    if (!ready || portrait.matches || performance.now() - t0 < 6000 || world.pending || people.street.length < 8) return;
    clearInterval(go);
    if (!bench.benchStill) {
      void (async () => {
        const { findRoute, routeLength } = await import('./world/route'), r: number[] = [];
        for (let i = 1; i < bench.TOUR.length; i++) { const [a, b] = [bench.TOUR[i - 1], bench.TOUR[i]]; r.push(...((await findRoute({ x: a[0], z: a[1] }, { x: b[0], z: b[1] })) ?? [])); }
        const mo = MODELS[0], c = vehicles.add(new Car(mo, mo.paints[0]));
        c.place(r[0], r[1], 0); toggleCar(c); follow.snap();
        pilot = bench.startTour(r, routeLength(r));
      })();
      return;
    }
    frozen = true;
    void bench.runBench({ renderer, scene, hud, people: people.root, props: props.root, cars: vehicles.root, city: world.root, santiago: santiago.root, sky: env.dome, sun: env.sun });
  }, 500);
}
