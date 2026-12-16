import * as THREE from 'three';
import { settings } from './settings';
import { createMaterials } from './world/materials';
import { ChunkManager } from './world/chunks';
import { Environment } from './world/sky';
import { makeWaterNormals } from './world/terrain';
import { Input } from './input';
import { Santiago } from './player/santiago';
import { FollowCamera } from './camera';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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
Object.defineProperty(debug, 'three', { value: { camera, scene, renderer, santiago, world, input }, enumerable: false });

await Promise.all([world.init(), santiago.load()]);
santiago.place(0, 0, Math.PI);
follow.yaw = santiago.heading + Math.PI;

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  input.update();
  world.update(santiago.pos.x, santiago.pos.z, settings.viewDistance);
  santiago.update(dt, input, follow.yaw, world);
  follow.update(dt, santiago.pos, santiago.heading, santiago.speed, input.consumeLook(), world);
  env.follow(santiago.pos);
  waterNormals.offset.x += dt * 0.02; waterNormals.offset.y += dt * 0.013;
  renderer.render(scene, camera);
  debug.frames++; debug.chunks = world.chunkCount;
  debug.calls = renderer.info.render.calls; debug.tris = renderer.info.render.triangles;
});
