// Luci della notte senza luci vere (costerebbero a ogni pixel): chiazze sul suolo sotto i lampioni e davanti
// ai fari, aloni attorno alle lampade. Tre disegni in tutto, solo quando fa buio.
import * as THREE from 'three';
import { skyData } from './sky';
import type { Car } from '../vehicle/car';

const VERT = (body: string) => /* glsl */`
  varying vec2 vP; varying float vFar;
  void main() {
    vP = position.xy * 2.0;
    ${body}
    vFar = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const ground = (pos: string) => VERT(`vec4 mv = modelViewMatrix * instanceMatrix * vec4(${pos}, 1.0);`);
const material = (vertexShader: string, light: string, flat: boolean) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, toneMapped: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, // la luce si somma
  polygonOffset: flat, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  uniforms: { gtmSky: { value: skyData } },
  vertexShader,
  fragmentShader: `uniform vec4 gtmSky[4]; varying vec2 vP; varying float vFar;
    void main() { float a = 0.0; ${light} gl_FragColor = vec4(col * a * gtmSky[0].w * (1.0 - smoothstep(90.0, 160.0, vFar)), 1.0); }`,
});

/** chiazza tonda sotto un lampione */
export const poolMaterial = () => material(ground('position.x * 13.0 + 1.15, 0.0, -position.y * 13.0'), 'vec3 col = vec3(1.0, 0.70, 0.36); float r = min(dot(vP, vP), 1.0); a = (1.0 - r) * (1.0 - r) * (0.34 + 0.16 * (1.0 - r));', true);
/** alone attorno alla lampada, sempre rivolto alla telecamera */
export const haloMaterial = () => material(VERT('vec4 mv = modelViewMatrix * instanceMatrix * vec4(1.15, 5.08, 0.0, 1.0); mv.xy += position.xy * 2.4;'), 'vec3 col = vec3(1.0, 0.72, 0.40); float r = min(length(vP), 1.0); a = pow(1.0 - r, 3.0) * 0.75;', false);

/** campi illuminati dalle torri faro: schiarisce quello che c'è sotto (moltiplica invece di sommare, così i colori restano) */
export function fieldMaterial() {
  const m = material(ground('position.x, 0.0, -position.y'), 'vec3 col = vec3(0.80, 0.62, 0.36); vec2 e = 1.0 - smoothstep(0.8, 1.0, abs(vP)); a = e.x * e.y;', true);
  m.blendSrc = THREE.DstColorFactor; return m;
}

const MAX = 24;
/** fasci dei fari sull'asfalto, per le auto in marcia */
export class Beams {
  readonly mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material(ground('position.x, 0.0, -position.y'), `
    // due fari: si allargano e si spengono con la distanza (vP.y da -1, muso, a 1)
    vec3 col = vec3(1.0, 0.90, 0.70); float d = vP.y * 0.5 + 0.5, w = 0.12 + d * 0.42;
    float l = (abs(vP.x) - 0.17 - d * 0.12) / w;
    a = exp(-l * l * 2.0) * smoothstep(0.0, 0.12, d) * (1.0 - d) * (1.0 - d) * 0.5 * (1.0 - smoothstep(0.8, 1.0, abs(vP.x)));`, true), MAX);
  private m = new THREE.Matrix4();
  constructor() { this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = 'fari'; }
  update(cars: Iterable<Car>, x: number, z: number) {
    let n = 0;
    if (skyData[3] > 0) for (const c of cars) {
      if (n >= MAX || Math.hypot(c.pos.x - x, c.pos.z - z) > 150) continue;
      const s = Math.sin(c.heading), k = Math.cos(c.heading), W = 6, L = 15, d = c.model.L / 2 + L / 2 - 0.3;
      // la base della geometria guarda verso -z: qui si gira nel verso dell'auto
      this.m.set(-k * W, 0, -s * L, c.pos.x + s * d, 0, 1, 0, 0.09, s * W, 0, -k * L, c.pos.z + k * d, 0, 0, 0, 1);
      this.mesh.setMatrixAt(n++, this.m);
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
