import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { settings } from './settings';
import { createMaterials } from './world/materials';
import { ChunkManager } from './world/chunks';
import { Environment } from './world/sky';
import { makeWaterNormals } from './world/terrain';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2000);
camera.position.set(60, 45, 80);

const env = new Environment(scene, renderer);
const mats = createMaterials(renderer);
const waterNormals = makeWaterNormals();
const waterMat = new THREE.MeshStandardMaterial({ color: 0x2c4a44, roughness: 0.06, metalness: 0.2, normalMap: waterNormals, normalScale: new THREE.Vector2(0.35, 0.35) });
waterNormals.repeat.set(1, 1);
const world = new ChunkManager(mats, waterMat);
scene.add(world.root);

// telecamera provvisoria (Passo 2): orbita sul quartiere
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0, 0);
controls.maxPolarAngle = Math.PI * 0.48;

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
Object.defineProperty(debug, 'three', { value: { camera, controls, scene, renderer }, enumerable: false });

await world.init();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  controls.update();
  world.update(controls.target.x, controls.target.z, settings.viewDistance);
  env.follow(controls.target);
  waterNormals.offset.x += dt * 0.02; waterNormals.offset.y += dt * 0.013;
  renderer.render(scene, camera);
  debug.frames++; debug.chunks = world.chunkCount;
  debug.calls = renderer.info.render.calls; debug.tris = renderer.info.render.triangles;
});
