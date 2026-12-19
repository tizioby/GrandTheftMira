// Cielo a gradiente con sole, luce del sole con ombre che seguono il giocatore, nebbia
// e luce ambientale (PMREM dallo stesso cielo, a intensità controllata).
import * as THREE from 'three';
import { settings } from '../settings';

export const FOG_COLOR = new THREE.Color(0xb9c9d6);
const ZENITH = new THREE.Color(0x3f78b8);
const HORIZON = FOG_COLOR;
const GROUND = new THREE.Color(0x6b6a5e);

function skyMaterial(sunDir: THREE.Vector3, sunStrength: number, clouds: number, time: { value: number }) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      zenith: { value: ZENITH }, horizon: { value: HORIZON }, ground: { value: GROUND },
      sunDir: { value: sunDir }, sunStrength: { value: sunStrength }, clouds: { value: clouds }, uTime: time,
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 zenith, horizon, ground, sunDir; uniform float sunStrength, clouds, uTime;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 5; k++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(horizon, ground, clamp(-h * 4.0, 0.0, 1.0));
        float s = max(dot(d, sunDir), 0.0);
        c += vec3(1.0, 0.9, 0.75) * (pow(s, 900.0) * 12.0 + pow(s, 12.0) * 0.25) * sunStrength;
        // nuvole: cumuli sparsi proiettati su un piano alto, che scorrono lentamente
        if (clouds > 0.0 && h > 0.0) {
          vec2 p = d.xz / (h + 0.12) * 1.6 + vec2(uTime * 0.004, uTime * 0.0015);
          float n = fbm(p);
          float dens = smoothstep(0.5, 0.78, n) * smoothstep(0.0, 0.18, h) * clouds;
          float lit = 0.75 + 0.35 * fbm(p * 1.7 + sunDir.xz * 0.6);
          vec3 cc = mix(vec3(0.62, 0.66, 0.72), vec3(1.0, 0.98, 0.95), lit) * (1.0 + pow(s, 8.0) * 0.6);
          c = mix(c, cc, dens * 0.9);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export class Environment {
  readonly sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
  readonly hemi = new THREE.HemisphereLight(0xbfd6ee, 0x6b6450, 0.5);
  readonly dome: THREE.Mesh;
  private sunDir = new THREE.Vector3();
  private time = { value: 0 };

  constructor(private scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    // sole del pomeriggio da sud-ovest
    this.sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 40), THREE.MathUtils.degToRad(215));
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), skyMaterial(this.sunDir, 1, 1, this.time));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1;
    scene.add(this.dome);

    // luce d'ambiente: cielo senza disco solare
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMaterial(this.sunDir, 0, 0, this.time)));
    scene.environment = pmrem.fromScene(envScene, 0.02).texture;
    scene.environmentIntensity = 0.6;
    pmrem.dispose();

    scene.add(this.hemi);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);
    this.apply(renderer);
  }

  /** applica le impostazioni grafiche (ombre, distanza visuale) */
  apply(renderer: THREE.WebGLRenderer) {
    const s = settings.shadows;
    renderer.shadowMap.enabled = s !== 'off';
    this.sun.castShadow = s !== 'off';
    const size = s === 'high' ? 2048 : 1024;
    const ext = s === 'high' ? 60 : 40;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as any).map = null;
    }
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -ext; cam.right = cam.top = ext;
    cam.near = 1; cam.far = 300;
    cam.updateProjectionMatrix();
    this.scene.fog = new THREE.Fog(FOG_COLOR, settings.viewDistance * 0.45, settings.viewDistance);
  }

  /** il cono d'ombra segue il punto osservato, agganciato alla griglia dei texel per evitare tremolii */
  follow(target: THREE.Vector3) {
    const cam = this.sun.shadow.camera;
    const texel = (cam.right - cam.left) / this.sun.shadow.mapSize.x;
    const x = Math.round(target.x / texel) * texel, z = Math.round(target.z / texel) * texel;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + this.sunDir.x * 150, this.sunDir.y * 150, z + this.sunDir.z * 150);
    this.dome.position.set(target.x, 0, target.z);
    this.time.value = performance.now() / 1000;
  }
}
