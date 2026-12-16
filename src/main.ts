import * as THREE from 'three';
import { settings } from './settings';
import { createMaterials } from './world/materials';
import { ChunkManager } from './world/chunks';
import { Environment } from './world/sky';
import { makeWaterNormals } from './world/terrain';
import { Input } from './input';
import { Santiago } from './player/santiago';
import { FollowCamera } from './camera';
import { Car } from './vehicle/car';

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

const debug = { frames: 0, chunks: 0, calls: 0, tris: 0 };
(window as any).__gtm = debug;
Object.defineProperty(debug, 'three', { value: { camera, scene, renderer, santiago, world, input, get car() { return car; } }, enumerable: false });

const car = new Car();
scene.add(car.root);
await Promise.all([world.init(), santiago.load(), car.load()]);
santiago.place(0, 0, Math.PI);
follow.yaw = santiago.heading + Math.PI;

// l'auto viene posata sulla strada più vicina appena il blocco è caricato
let carPlaced = false;
let driving = false;
const ENTER_DIST = 3.2;
const focus = new THREE.Vector3();

function toggleCar() {
  if (!driving) {
    if (!carPlaced || santiago.pos.distanceTo(car.pos) > ENTER_DIST || santiago.swimming) return;
    driving = true;
    car.root.add(santiago.root);
    santiago.root.position.copy(car.seat);
    santiago.root.rotation.set(0, 0, 0);
    santiago.play('Driving_Loop', 0.15);
  } else {
    if (Math.abs(car.speed) > 3) return; // si scende solo quasi fermi
    driving = false;
    const p = car.exitPoint();
    scene.add(santiago.root);
    santiago.place(p.x, p.z, car.heading);
  }
  follow.setMode(driving);
}

const timer = new THREE.Timer();
timer.connect(document);
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);
  input.update();
  const here = driving ? car.pos : santiago.pos;
  world.update(here.x, here.z, settings.viewDistance);
  if (!carPlaced) {
    const spot = world.findRoadSpot(santiago.pos.x, santiago.pos.z);
    if (spot) { car.place(spot.x, spot.z, spot.heading); carPlaced = true; }
  }
  if (input.consumeAction()) toggleCar();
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
  const near = carPlaced && !santiago.swimming && santiago.pos.distanceTo(car.pos) < ENTER_DIST;
  input.setContext(driving, driving ? Math.abs(car.speed) <= 3 : near, driving ? 'Esci' : 'Entra');
  env.follow(focus);
  waterNormals.offset.x += dt * 0.02; waterNormals.offset.y += dt * 0.013;
  renderer.render(scene, camera);
  debug.frames++; debug.chunks = world.chunkCount;
  debug.calls = renderer.info.render.calls; debug.tris = renderer.info.render.triangles;
});
