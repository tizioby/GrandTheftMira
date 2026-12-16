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
import { Interior } from './world/interior';
import { PropRenderer } from './world/props';
import type { ShopDoor } from './world/chunks';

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
  const p = driving ? car.pos : santiago.pos;
  fullMap.show_(p.x, p.z, driving ? car.heading : santiago.heading, driving ? null : { x: car.pos.x, z: car.pos.z });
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
Object.defineProperty(debug, 'three', { value: { camera, scene, renderer, santiago, world, props, input, get car() { return car; }, get interior() { return interior; } }, enumerable: false });

const car = new Car();
scene.add(car.root);
// schermata di caricamento: la barra avanza a ogni pezzo pronto e sparisce quando Mira è disegnata
const loading = document.getElementById('loading');
const loadBar = loading?.querySelector<HTMLElement>('.ld-bar i');
const loadSteps = [mapData.load(), world.init(), santiago.load(), car.load(), props.loadCar(import.meta.env.BASE_URL + 'assets/models/sedan.glb', 1.75)];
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
const ENTER_DIST = 3.2;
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
    inside = true;
    interior.scene.add(santiago.root);
    santiago.place(interior.door.x, interior.door.z - 0.6, Math.PI);
    follow.yaw = 0; follow.snap();
    showToast(shop.shop.n || SHOP_NAME[shop.shop.t] || 'Negozio');
  });
}
function exitShop() {
  const s = interior.shop!;
  transition(() => {
    inside = false;
    scene.add(santiago.root);
    santiago.place(s.x + s.nx * 1.4, s.z + s.nz * 1.4, Math.atan2(s.nx, s.nz));
    follow.yaw = santiago.heading + Math.PI; follow.snap();
  });
}

function toggleCar() {
  if (!driving) {
    driving = true;
    car.root.add(santiago.root);
    santiago.root.position.copy(car.seat);
    santiago.root.rotation.set(0, 0, 0);
    santiago.play('Driving_Loop', 0.15);
  } else {
    driving = false;
    const p = car.exitPoint();
    scene.add(santiago.root);
    santiago.place(p.x, p.z, car.heading);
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
  const dt = Math.min(timer.getDelta(), 0.1);
  input.update();
  if (input.mapPressed) { input.mapPressed = false; openMap(); }
  if (driving) input.driveTouch(dt);
  const action = input.consumeAction() && !busy;

  if (inside) {
    santiago.update(dt, input, follow.yaw, interior);
    focus.copy(santiago.pos);
    follow.update(dt, focus, santiago.heading, santiago.speed, input.consumeLook(), interior);
    const atDoor = interior.nearDoor(santiago.pos.x, santiago.pos.z);
    input.setContext(false, atDoor, 'Esci');
    if (action && atDoor) exitShop();
    renderer.render(interior.scene, camera);
  } else {
    const here = driving ? car.pos : santiago.pos;
    world.update(here.x, here.z, settings.viewDistance);
    if (!carPlaced) {
      const spot = world.findRoadSpot(santiago.pos.x, santiago.pos.z);
      if (spot) { car.place(spot.x, spot.z, spot.heading); carPlaced = true; }
    }
    // cosa si può fare qui: salire/scendere dall'auto o entrare in un negozio
    const carDist = carPlaced ? santiago.pos.distanceTo(car.pos) : Infinity;
    const shop = !driving && !santiago.swimming ? world.nearestShop(santiago.pos.x, santiago.pos.z, 2.2) : null;
    const nearCar = !driving && !santiago.swimming && carDist < ENTER_DIST;
    const shopFirst = shop && (!nearCar || Math.hypot(santiago.pos.x - shop.x, santiago.pos.z - shop.z) < carDist - 1);
    if (driving) input.setContext(true, Math.abs(car.speed) <= 3, 'Esci');
    else input.setContext(false, nearCar || !!shop, 'Entra');
    if (action) {
      if (driving) { if (Math.abs(car.speed) <= 3) toggleCar(); }
      else if (shopFirst && shop) enterShop(shop);
      else if (nearCar) toggleCar();
    }
    insideCar = driving;
    if (driving) {
      car.update(dt, { throttle: input.move.y, steer: input.move.x, handbrake: input.brake }, world);
      santiago.animate(dt);
      focus.copy(car.pos);
      follow.update(dt, focus, car.heading, Math.abs(car.speed), input.consumeLook(), world);
    } else {
      car.update(dt, null, world);
      santiago.update(dt, input, follow.yaw, world);
      focus.copy(santiago.pos);
      if (santiago.swimming) focus.y = world.waterLevel - 1;
      follow.update(dt, focus, santiago.heading, santiago.speed, input.consumeLook(), world);
    }
    props.update(dt, focus.x, focus.z, world.chunks, world.version, settings.viewDistance);
    env.follow(focus);
    waterNormals.offset.x += dt * 0.02; waterNormals.offset.y += dt * 0.013;
    renderer.render(scene, camera);
  }
  // minimappa: la direzione della telecamera è in alto
  camera.getWorldDirection(camDir);
  const mp = inside && interior.shop ? interior.shop : driving ? car.pos : santiago.pos;
  minimap.update(dt, mp.x, mp.z, Math.atan2(camDir.x, camDir.z), driving ? car.heading : santiago.heading, driving ? Math.abs(car.speed) : 0, driving || !carPlaced ? null : car.pos);
  minimap.setStatus(santiago.health / 100, santiago.stamina / 100, santiago.tired);
  fps.tick();
  if (debug.frames >= 8 && debug.chunks > 0) hideLoading(); // i primi blocchi della città ci sono
  debug.frames++; debug.fps = fps.value; debug.chunks = world.chunkCount; debug.inside = inside; debug.driving = insideCar;
  debug.calls = renderer.info.render.calls; debug.tris = renderer.info.render.triangles;
});
