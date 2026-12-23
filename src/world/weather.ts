// Tempo: sereno, pioggia, nebbia. Cambia da solo ogni qualche minuto e sfuma; luce, cielo e nebbia li applica sky.ts (`Environment.set`),
// l'asfalto bagnato i materiali (materials.ts), leggendo le caselle libere di skyData: [7] bagnato, [11] coperto, [15] nebbia.
// La pioggia è un disegno solo: gocce che si ripetono in una scatola attorno alla telecamera, mosse dallo shader.
import * as THREE from 'three';
import { settings } from '../settings';
import { skyData } from './sky';

export type Sky = 'sereno' | 'pioggia' | 'nebbia';
const NAMES: Sky[] = ['sereno', 'pioggia', 'nebbia'];
/** scatola delle gocce, in metri, e quante sono */
const BOX = 22, TALL = 14, DROPS = 1100;
/** minuti di sereno e di brutto tempo */
const FINE = [5, 10], FOUL = [2.5, 5];
const span = ([a, b]: number[]) => (a + Math.random() * (b - a)) * 60;

export class Weather {
  now: Sky = 'sereno';
  private left = span(FINE);
  private rain = 0; private cover = 0; private wet = 0; private fog = 0;
  private drops: THREE.Mesh;
  private u = { uTime: { value: 0 }, uBox: { value: new THREE.Vector3(BOX, TALL, BOX) }, uAmount: { value: 0 }, gtmSky: { value: skyData } };

  constructor(scene: THREE.Scene) {
    const n = DROPS, seed = new Float32Array(n * 12), end = new Float32Array(n * 8), idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = [Math.random() * BOX, Math.random() * TALL, Math.random() * BOX];
      for (let k = 0; k < 4; k++) { seed.set(s, i * 12 + k * 3); end.set([k % 2 ? 1 : -1, k > 1 ? 1 : 0], i * 8 + k * 2); }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3)); g.setAttribute('end', new THREE.BufferAttribute(end, 2)); g.setIndex(idx);
    this.drops = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `uniform float uTime; uniform vec3 uBox; attribute vec2 end; varying float vA;
        void main() {
          float sp = 10.0 + 3.0 * fract(position.x * 7.31);
          vec3 fall = vec3(1.3, -sp, 0.5), p = mod(position + fall * uTime - cameraPosition, uBox) - uBox * 0.5 + cameraPosition;
          vec3 along = normalize(fall), side = normalize(cross(along, p - cameraPosition));
          float d = distance(p, cameraPosition);
          vA = (1.0 - end.y) * smoothstep(0.6, 2.0, d) * (1.0 - smoothstep(uBox.x * 0.3, uBox.x * 0.5, d));
          p += side * end.x * (0.005 + d * 0.0007) - along * end.y * 0.55;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          if (p.y < 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `uniform vec4 gtmSky[4]; uniform float uAmount; varying float vA;
        void main() { gl_FragColor = vec4(mix(vec3(0.80, 0.85, 0.90), vec3(0.42, 0.48, 0.60), gtmSky[0].w), vA * uAmount * 0.55); }`,
    }));
    this.drops.frustumCulled = false; this.drops.visible = false; this.drops.renderOrder = 5; this.drops.name = 'pioggia';
    scene.add(this.drops);
  }
  /** cambia subito (menu Cheat); senza argomento passa al prossimo */
  set(to: Sky = NAMES[(NAMES.indexOf(this.now) + 1) % 3], minutes?: number) { this.now = to; this.left = minutes ? minutes * 60 : span(to === 'sereno' ? FINE : FOUL); return to; }
  /** di colpo, senza sfumare (prove) */
  snap() { for (let i = 0; i < 200; i++) this.step(1); }

  /** hour: la nebbia viene di notte e al mattino, come sul Brenta */
  update(dt: number, hour: number, scene: THREE.Scene) {
    if ((this.left -= dt) <= 0) this.set(this.now !== 'sereno' ? 'sereno' : (hour < 9.5 || hour > 20.5) && Math.random() < 0.6 ? 'nebbia' : 'pioggia');
    this.step(dt);
    const f = scene.fog as THREE.Fog | null, v = settings.viewDistance;
    if (f) { const k = Math.max(this.fog, this.rain * 0.3); f.near = v * 0.45 * (1 - k * 0.95); f.far = v + (Math.min(v, 85) - v) * k; }
    this.drops.visible = this.rain > 0.02;
    this.u.uTime.value = (this.u.uTime.value + dt) % 3600; this.u.uAmount.value = this.rain;
  }
  private step(dt: number) {
    const go = (v: number, to: number, s: number) => v + Math.max(-dt / s, Math.min(dt / s, to - v)), r = this.now === 'pioggia', n = this.now === 'nebbia';
    this.cover = go(this.cover, r ? 1 : n ? 0.55 : 0, 25);
    this.rain = go(this.rain, r && this.cover > 0.6 ? 1 : 0, 12);
    this.wet = go(this.wet, this.rain > 0.2 ? 1 : 0, this.rain > 0.2 ? 20 : 70); // la strada si asciuga piano
    this.fog = go(this.fog, n ? 1 : 0, 30);
    skyData[7] = this.wet; skyData[11] = this.cover; skyData[15] = this.fog;
  }
}
