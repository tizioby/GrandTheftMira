import * as THREE from 'three';
import { settings, onSettingsChange } from './settings';
import { FpsCounter } from './ui/hud';
import { MapData, Minimap, FullMap } from './ui/map';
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
import { MODELS } from './vehicle/models';
import { pickModel } from './world/props';
import { People, type Person } from './npc/people';
import { Weapons } from './player/weapons';
import { CarCard } from './ui/carcard';
import type { Collider } from './world/collide';
import { Interior } from './world/interior';
import { PropRenderer } from './world/props';
import type { ShopDoor } from './world/chunks';
import { pointInPoly as insidePoly } from './world/geo';
import { Items, itemById, ITEMS } from './player/items';
import { Wheel, ITEM_ICON } from './ui/wheel';
import { Garage } from './ui/garage';
import { HOME, GARAGE, placeDoor } from './world/places';
import { icon } from './ui/icons';
import type { Mods } from './vehicle/mods';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 2000);

const env = new Environment(scene, renderer);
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
const minimap = new Minimap(hud, mapData);
const fullMap = new FullMap(mapData);
const pause = new PauseMenu(hud, input.touch, santiago.wardrobe);
function openMap() {
  if (fullMap.open || inside) return;
  const p = car ? car.pos : santiago.pos;
  const mine = ownCar ?? myCar;
  fullMap.show_(p.x, p.z, car ? car.heading : santiago.heading, car || !mine ? null : { x: mine.pos.x, z: mine.pos.z });
  document.body.classList.add('map-open');
}
fullMap.onClose = () => document.body.classList.remove('map-open');
minimap.onOpen = openMap;
pause.onMap = openMap;
pause.onChange = (open) => document.body.classList.toggle('paused', open);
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
Object.defineProperty(debug, 'three', { value: { camera, scene, renderer, santiago, world, props, input, get car() { return car ?? myCar; }, get vehicles() { return vehicles; }, get people() { return people; }, get weapons() { return weapons; }, get interior() { return interior; } }, enumerable: false });

// auto: quella guidata (car), l'ultima guidata (myCar, segnata sulla minimappa), traffico e parcheggiate
const vehicles = new Vehicles(world, props);
scene.add(vehicles.root);
props.loadCars();
// passanti
const people = new People(world);
scene.add(people.root);
// armi e soldi
const weapons = new Weapons(hud, canvas, input.touch);
scene.add(weapons.fx, people.fx);
weapons.setMoney(santiago.money);
people.onMoney = (n) => { santiago.addMoney(n); weapons.setMoney(santiago.money, n); };
// oggetti (cibo, bevande, sigarette) e ruota delle armi
const items = new Items();
scene.add(items.fx);
const wheel = new Wheel(hud, weapons, items, canvas);
weapons.onSelect = () => (wheel.open ? wheel.hide(true) : wheel.show());
function syncItem() {
  const it = items.current ? itemById(items.current) : null;
  weapons.item = it ? { name: it.name, count: items.count(it.id), icon: icon(ITEM_ICON[it.id]) } : null;
  weapons.updateSel();
}
items.onChange = syncItem;
syncItem();
const aimTmp = new THREE.Vector3();
/** a piedi: arma in mano, mira, spari; i passanti reagiscono */
function combat(dt: number, collider: Collider, list: Person[], rects: number[][]) {
  const onFoot = !car && !santiago.swimming && !busy && !santiago.dead;
  weapons.blocked = wheel.open;
  wheel.enabled = onFoot;
  if (!onFoot && wheel.open) wheel.hide(false);
  weapons.personAt = (o, d, max) => people.pick(o, d, max, list, 0.01)?.t ?? null;
  weapons.update(dt, onFoot, santiago.hand, santiago.heading, camera, collider, rects);
  if (weapons.armed && items.current) items.equip(null);
  if (weapons.usePressed && items.start()) syncItem();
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
    for (const sh of weapons.shots) {
      const h = people.pick(sh.from, sh.dir, sh.from.distanceTo(sh.to), list, 0, true);
      if (h) people.shoot(h.person, sh.from.clone().addScaledVector(sh.dir, h.t), sh.dir, sh.dmg);
    }
    people.scare(sx, sz, 45, list);
    follow.pitch -= weapons.kick;
  }
  if (weapons.armed) people.seeGun(sx, sz, list);
  const target = weapons.aiming ? people.pick(camera.position, camera.getWorldDirection(aimTmp), 35, list, 0.03)?.person ?? null : null;
  people.aimedAt(target, sx, sz, list);
}
/** prima di muovere Santiago: in mira guarda dove punta la telecamera */
function aimSetup() {
  follow.aim = weapons.aiming;
  follow.aimSens = 0.55 / weapons.weapon.zoom;
  santiago.aimDir = weapons.aiming ? camera.getWorldDirection(new THREE.Vector3()) : null;
  return weapons.aiming ? follow.yaw + Math.PI : null;
}
vehicles.onDriverOut = (c) => {
  const p = c.exitPoint(1);
  people.driverOut(p.x, p.z, c.heading + Math.PI / 2, santiago.pos.x, santiago.pos.z);
};
let car: Car | null = null;
let myCar: Car | null = null;
// schermata di caricamento: la barra avanza a ogni pezzo pronto e sparisce quando Mira è disegnata
const loading = document.getElementById('loading');
const loadBar = loading?.querySelector<HTMLElement>('.ld-bar i');
const loadSteps = [mapData.load(), world.init(), santiago.load(), people.load()];
let loadDone = 0;
for (const p of loadSteps) p.then(() => { loadDone++; if (loadBar) loadBar.style.width = `${10 + (80 * loadDone) / loadSteps.length}%`; }, () => {});
await Promise.all(loadSteps);
function hideLoading() {
  if (!loading || loading.classList.contains('off')) return;
  if (loadBar) loadBar.style.width = '100%';
  loading.classList.add('off');
  setTimeout(() => loading.remove(), 700);
}
setTimeout(hideLoading, 8000); // non resta mai appesa
santiago.place(0, 0, Math.PI);
follow.yaw = santiago.heading + Math.PI;

// l'auto viene posata sulla strada più vicina appena il blocco è caricato
let carPlaced = false;
let driving = false;
const ENTER_DIST = 1.6; // dal fianco dell'auto
const focus = new THREE.Vector3();

// negozi: interno in una scena separata
const interior = new Interior(mats, scene.environment);
let inside = false;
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
const SHOP_NAME: Record<string, string> = { bar: 'Bar', ristorante: 'Ristorante', alimentari: 'Alimentari', farmacia: 'Farmacia', tabacchi: 'Tabacchi', negozio: 'Negozio' };
function enterShop(shop: ShopDoor) {
  transition(() => {
    interior.build(shop);
    people.enterShop(interior);
    inside = true;
    interior.scene.add(santiago.root);
    interior.scene.add(weapons.fx, people.fx, items.fx);
    santiago.place(interior.door.x, interior.door.z - 0.6, Math.PI);
    follow.yaw = 0; follow.snap();
    showToast(shop.shop.n || SHOP_NAME[shop.shop.t] || 'Negozio');
  });
}
function exitShop() {
  const s = interior.shop!;
  transition(() => {
    inside = false;
    people.leaveShop();
    scene.add(santiago.root);
    scene.add(weapons.fx, people.fx, items.fx);
    santiago.place(s.x + s.nx * 1.4, s.z + s.nz * 1.4, Math.atan2(s.nx, s.nz));
    follow.yaw = santiago.heading + Math.PI; follow.snap();
  });
}

// ---------- casa di Nicolò (dove vive Santiago), officina, auto registrata, morte ----------
const homeDoor = placeDoor(HOME), garageDoor = placeDoor(GARAGE);
let ownCar: Car | null = null;
let inGarage = false;
interface SavedCar { id: string; paint: number; mods: Mods | null; x: number; z: number; h: number }
function saveOwnCar() {
  const c = ownCar;
  if (c) localStorage.setItem('gtm-mycar', JSON.stringify({ id: c.model.id, paint: c.basePaint, mods: c.mods, x: c.pos.x, z: c.pos.z, h: c.heading } satisfies SavedCar));
}
const garage = new Garage(hud, { get money() { return santiago.money; }, addMoney: (n: number) => { santiago.addMoney(n); weapons.setMoney(santiago.money, n); } }, scene.environment);
garage.onRegister = (c) => { if (ownCar && ownCar !== c) ownCar.owned = false; ownCar = c; saveOwnCar(); };
garage.onBuy = (c) => { if (c.owned) saveOwnCar(); };
// auto registrata in officina: torna dove era stata lasciata
try {
  const d = JSON.parse(localStorage.getItem('gtm-mycar') || 'null') as SavedCar | null;
  const mo = d && MODELS.find((m) => m.id === d.id);
  if (d && mo) { const c = vehicles.add(new Car(mo, d.paint)); c.owned = true; c.applyMods(d.mods); c.place(d.x, d.z, d.h); ownCar = c; }
} catch { /* salvataggio rovinato: si ignora */ }
/** punto davanti alla serranda dell'officina dove si ferma l'auto */
const garageSpot = () => ({ x: garageDoor.x + garageDoor.nx * 4.5, z: garageDoor.z + garageDoor.nz * 4.5, h: Math.atan2(garageDoor.nx, garageDoor.nz) });
function nearGarage(c: Car) { const g = garageSpot(); return Math.hypot(c.pos.x - g.x, c.pos.z - g.z) < 6; }
function enterGarage() {
  const c = car!;
  transition(() => { inGarage = true; document.body.classList.add('garage-open'); carCard.hide(); c.root.removeFromParent(); garage.show(c, true); });
}
garage.onClose = () => {
  const c = car!;
  transition(() => {
    inGarage = false;
    document.body.classList.remove('garage-open');
    vehicles.root.add(c.root);
    const g = garageSpot();
    c.place(g.x, g.z, g.h);
    carCard.show(c.model);
    if (c.owned) saveOwnCar();
    follow.yaw = c.heading + Math.PI; follow.snap();
  });
};
/** frigo, armadio, letto e sigarette di casa */
function useHome(id: string) {
  if (id === 'armadio') { pause.openWardrobe(); return; }
  if (id === 'letto') {
    transition(() => { santiago.health = 100; santiago.stamina = 100; santiago.tired = false; showToast('Hai dormito: vita piena'); });
    return;
  }
  const take = id === 'frigo' ? ITEMS.filter((i) => i.kind !== 'smoke').map((i) => [i.id, 2] as const) : [['sigarette', 20] as const];
  const got = take.map(([k, n]) => [k, items.add(k, n)] as const).filter(([, n]) => n > 0);
  showToast(got.length ? `Hai preso: ${got.map(([k, n]) => `${itemById(k).name} ×${n}`).join(', ')}` : 'Ne hai già abbastanza');
}
/** risveglio a casa, accanto al letto (dopo la morte) */
function wakeAtHome() {
  transition(() => {
    if (car) { carCard.hide(); santiago.root.removeFromParent(); car = null; driving = false; follow.setMode(false); }
    if (inside) people.leaveShop();
    interior.build(homeDoor);
    people.enterShop(interior);
    inside = true;
    interior.scene.add(santiago.root, weapons.fx, people.fx, items.fx);
    santiago.root.rotation.set(0, 0, 0);
    santiago.dead = false; santiago.health = 100; santiago.stamina = 100; santiago.tired = false;
    santiago.place(interior.bedSpot.x, interior.bedSpot.z, interior.bedSpot.heading);
    follow.yaw = santiago.heading + Math.PI; follow.snap();
    deathEl.classList.remove('on');
    showToast('Casa di Nicolò');
  });
}
const deathEl = document.createElement('div'); deathEl.className = 'death'; deathEl.innerHTML = '<b>Morto</b>'; hud.appendChild(deathEl);
let deadT = 0, hurtCool = 0, lastHits = 0;
/** danni: incidenti in auto, investito dal traffico, annegamento */
function hazards(dt: number) {
  hurtCool = Math.max(0, hurtCool - dt);
  if (car) {
    const hit = car.hits - lastHits;
    if (hit > 9) santiago.damage((hit - 9) * 3);
  } else if (!inside) {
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
  if (car) lastHits = car.hits;
  if (santiago.health <= 0 && !santiago.dead) {
    santiago.dead = true; deadT = 0;
    deathEl.classList.add('on');
    if (wheel.open) wheel.hide(false);
  }
}
/** Santiago cade all'indietro; dopo qualche secondo si risveglia a casa */
function dying(dt: number) {
  deadT += dt;
  if (!car) { santiago.root.rotation.order = 'YXZ'; santiago.root.rotation.x = -Math.min(1, (deadT / 0.7) ** 2) * Math.PI / 2 * 0.97; santiago.root.position.y = santiago.pos.y + Math.min(1, deadT / 0.7) * 0.12; }
  if (deadT > 3.2 && !busy) { deadT = -100; wakeAtHome(); }
}

const carCard = new CarCard(hud);
function toggleCar(target?: Car) {
  if (!driving && target) {
    lastHits = target.hits;
    driving = true;
    car = myCar = target;
    vehicles.takeOver(target);
    car.root.add(santiago.root);
    santiago.root.position.copy(car.seat);
    carCard.show(car.model);
    santiago.root.rotation.set(0, 0, 0);
    santiago.play('Driving_Loop', 0.15);
  } else {
    driving = false;
    carCard.hide();
    const c = car!;
    car = null;
    if (c.owned) saveOwnCar();
    // si scende dal lato del guidatore, o dall'altro se lì c'è un muro
    let p = c.exitPoint(1);
    if (world.obstaclesNear(p.x, p.z, 0.4).some((o) => o !== c.rect && insidePoly(p.x, p.z, o))) p = c.exitPoint(-1);
    scene.add(santiago.root);
    santiago.place(p.x, p.z, c.heading);
  }
  follow.setMode(driving);
}

const camDir = new THREE.Vector3();
const timer = new THREE.Timer();
timer.connect(document);
// su telefono si gioca in orizzontale: in verticale il gioco resta in pausa sotto l'avviso "Ruota il telefono"
const portrait = matchMedia('(orientation: portrait) and (pointer: coarse)');
// dove il browser lo permette (Android a schermo intero) blocca l'orientamento; Safari su iPhone lo ignora
addEventListener('pointerdown', () => { (screen.orientation as any)?.lock?.('landscape')?.catch?.(() => {}); }, { once: true });

// guardaroba di prova: Santiago fermo, inquadrato da davanti a destra dello schermo
const dressCam = new THREE.Vector3(), dressLook = new THREE.Vector3(), dressSide = new THREE.Vector3();
function dressingView() {
  const dt = Math.min(timer.getDelta(), 0.1);
  santiago.play('Idle_Loop');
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

renderer.setAnimationLoop(() => {
  timer.update();
  if (pause.open && pause.dressing && !driving) { dressingView(); return; }
  if (portrait.matches || pause.open || fullMap.open) { input.consumeAction(); input.mapPressed = false; return; }
  // con la ruota delle armi aperta il gioco va al rallentatore
  const dt = Math.min(timer.getDelta(), 0.1) * (wheel.open ? 0.25 : 1);
  if (inGarage) {
    input.consumeAction(); input.consumeLook();
    garage.frame(dt, camera);
    renderer.render(garage.scene, camera);
    fps.tick();
    return;
  }
  input.update();
  if (input.mapPressed) { input.mapPressed = false; openMap(); }
  if (driving) input.driveTouch(dt);
  const action = input.consumeAction() && !busy && !santiago.dead;
  const look = () => { const l = input.consumeLook(); if (wheel.open) l.x = l.y = 0; return l; };
  if (!santiago.dead) hazards(dt); else dying(dt);

  if (inside) {
    if (santiago.dead) santiago.animate(dt); else santiago.update(dt, input, follow.yaw, interior, aimSetup());
    people.update(dt, santiago.pos.x, santiago.pos.z, interior);
    focus.copy(santiago.pos);
    follow.update(dt, focus, santiago.heading, santiago.speed, look(), interior);
    combat(dt, interior, people.shop, []);
    const atDoor = interior.nearDoor(santiago.pos.x, santiago.pos.z);
    const spot = interior.kind === 'home' && !atDoor ? interior.nearPoint(santiago.pos.x, santiago.pos.z) : null;
    input.setContext(false, atDoor || !!spot, spot ? spot.label : 'Esci');
    if (action && spot) useHome(spot.id);
    else if (action && atDoor) exitShop();
    renderer.render(interior.scene, camera);
  } else {
    const here = car ? car.pos : santiago.pos;
    world.update(here.x, here.z, settings.viewDistance);
    if (!carPlaced) {
      const spot = world.findRoadSpot(santiago.pos.x, santiago.pos.z);
      if (spot) {
        const mo = MODELS[pickModel(Math.random())];
        myCar = vehicles.add(new Car(mo, mo.paints[Math.floor(Math.random() * mo.paints.length)]));
        myCar.place(spot.x, spot.z, spot.heading); carPlaced = true;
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
    const atGarage = !!car && nearGarage(car) && Math.abs(car.speed) <= 3;
    if (car) input.setContext(true, Math.abs(car.speed) <= 3, atGarage ? 'Officina' : 'Esci');
    else input.setContext(false, nearCar || !!shop, 'Entra');
    if (action) {
      if (atGarage) enterGarage();
      else if (car) { if (Math.abs(car.speed) <= 3) toggleCar(); }
      else if (shopFirst && shop && shop.shop.t === 'casa') enterShop(homeDoor);
      else if (shopFirst && shop && shop.shop.t === 'officina') showToast('In officina si entra con l\'auto');
      else if (shopFirst && shop) enterShop(shop);
      else if (real && real.d <= carDist) toggleCar(real.car);
      else if (parked) toggleCar(vehicles.takeParked(parked.props, parked.i));
    }
    insideCar = driving;
    people.update(dt, here.x, here.z, null);
    vehicles.update(dt, here.x, here.z, car, people.positions());
    if (car) {
      car.update(dt, { throttle: input.move.y, steer: input.move.x, handbrake: input.brake }, world);
      // chi viene investito cade
      if (Math.abs(car.speed) > 4) for (const p of people.street) if (p.alive && Math.hypot(p.pos.x - car.pos.x, p.pos.z - car.pos.z) < car.model.L / 2) {
        const lx = (p.pos.x - car.pos.x) * Math.cos(car.heading) - (p.pos.z - car.pos.z) * Math.sin(car.heading);
        if (Math.abs(lx) < car.model.W / 2 + 0.3) p.knockDown(car.pos.x, car.pos.z, Math.abs(car.speed));
      }
      santiago.animate(dt);
      focus.copy(car.pos);
      follow.aim = false;
      follow.update(dt, focus, car.heading, Math.abs(car.speed), look(), world);
      combat(dt, world, people.street, []);
    } else {
      if (santiago.dead) santiago.animate(dt); else santiago.update(dt, input, follow.yaw, world, aimSetup());
      focus.copy(santiago.pos);
      if (santiago.swimming) focus.y = world.waterLevel - 1;
      follow.update(dt, focus, santiago.heading, santiago.speed, look(), world);
      combat(dt, world, people.street, vehicles.cars.map((c) => c.rect));
    }
    props.update(dt, focus.x, focus.z, world.chunks, world.version, settings.viewDistance);
    env.follow(focus);
    waterNormals.offset.x += dt * 0.02; waterNormals.offset.y += dt * 0.013;
    renderer.render(scene, camera);
  }
  // minimappa: la direzione della telecamera è in alto
  camera.getWorldDirection(camDir);
  const mp = inside && interior.shop ? interior.shop : car ? car.pos : santiago.pos;
  minimap.update(dt, mp.x, mp.z, Math.atan2(camDir.x, camDir.z), car ? car.heading : santiago.heading, car ? Math.abs(car.speed) : 0, car || !(ownCar ?? myCar) ? null : (ownCar ?? myCar)!.pos);
  minimap.setStatus(santiago.health / 100, santiago.stamina / 100, santiago.tired);
  fps.tick();
  if (debug.frames >= 8 && debug.chunks > 0) hideLoading(); // i primi blocchi della città ci sono
  debug.frames++; debug.fps = fps.value; debug.chunks = world.chunkCount; debug.inside = inside; debug.driving = insideCar;
  debug.calls = renderer.info.render.calls; debug.tris = renderer.info.render.triangles;
});
