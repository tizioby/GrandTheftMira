// Luce della città e ciclo giorno/notte (24 ore in 20 minuti): cielo, sole e luna con ombre che seguono
// il giocatore, foschia, luce ambientale. Tutto sfuma fra i momenti della giornata in KEYS.
// Niente passaggi a tutto schermo: la resa da pellicola sta nella curva dei colori e nella foschia,
// dentro gli shader che girano comunque.
import * as THREE from 'three';
import { settings } from '../settings';

/** durata di un giorno intero, in secondi */
export const DAY = 20 * 60;
/** ora d'inizio di una partita nuova: pomeriggio dorato */
const START = 17.5;
const SUNRISE = 6, SUNSET = 20, KEY = 'gtm-ora';

const C = (hex: number) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }; // lineare
const S = (hex: number) => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]; // di schermo
type Look = Record<'sun' | 'sunI' | 'sky' | 'ground' | 'hemiI' | 'envI' | 'far' | 'mid' | 'core' | 'low' | 'lowSun' | 'zenith' | 'cloudDark' | 'cloudLit' | 'glow' | 'night', number[]>;

/** luce diretta (sole o luna) */ const dir = (c: number, i: number) => ({ sun: C(c), sunI: [i] });
/** luce diffusa: dal cielo, dal suolo, riflessi */ const amb = (sky: number, ground: number, i: number, env: number) => ({ sky: C(sky), ground: C(ground), hemiI: [i], envI: [env] });
/** foschia: lontano dal sole, verso il sole, nel sole */ const haze = (far: number, mid: number, core: number) => ({ far: S(far), mid: S(mid), core: S(core) });
/** cielo: orizzonte, orizzonte dal lato del sole, zenit, alone del sole */ const dome = (low: number, lowSun: number, zenith: number, glow: number[]) => ({ low: C(low), lowSun: C(lowSun), zenith: C(zenith), glow });
/** nuvole in ombra e in luce; quanto è notte (luci accese, stelle) */ const clouds = (dark: number, lit: number, k: number, night: number) => ({ cloudDark: C(dark), cloudLit: C(lit).map((v) => v * k), night: [night] });

const NIGHT = { ...dir(0x9db9ff, 1.8), ...amb(0x7f9ad2, 0x4c4f60, 0.85, 0.8), ...dome(0x2b3a5c, 0x34456a, 0x0b1430, [0.03, 0.05, 0.1]), ...clouds(0x18223c, 0x4c608c, 1, 1) };
/** cielo uguale da ogni lato: qui il chiarore passa dal sole alla luna (e viceversa) senza che si veda */
const EVEN = { ...NIGHT, ...haze(0x212d49, 0x212d49, 0x212d49), ...dome(0x2b3a5c, 0x2b3a5c, 0x0b1430, [0, 0, 0]), ...clouds(0x2c3a5c, 0x2c3a5c, 1, 1) };
const KEYS: [number, Look][] = [
  [0, { ...NIGHT, ...haze(0x1d2943, 0x233250, 0x31446a) }],
  [4.7, EVEN],
  [5.6, { ...dir(0xff9a6a, 0), ...amb(0xa9b2d8, 0x7a6a70, 1.0, 0.85), ...haze(0x66709a, 0xb98fa0, 0xeeb193), ...dome(0x8088ae, 0xf0a58c, 0x2b4276, [0.7, 0.36, 0.24]), ...clouds(0x5f668c, 0xe9a7a4, 1, 0.6) }],
  [6.8, { ...dir(0xffb27a, 3.2), ...amb(0xb6c2e2, 0x948070, 0.95, 0.8), ...haze(0xa3b1cf, 0xe9c0a9, 0xffd9a8), ...dome(0xb4b1c2, 0xffc29a, 0x476fa6, [1, 0.62, 0.36]), ...clouds(0x9a9ab4, 0xffd2b4, 1.2, 0.05) }],
  [9, { ...dir(0xffe0b8, 3.7), ...amb(0xaccbee, 0x8f7d5c, 0.55, 0.6), ...haze(0xb4cbe2, 0xdcdcd8, 0xfff0d2), ...dome(0xbccfe0, 0xf6e2c6, 0x3f78b8, [0.9, 0.75, 0.52]), ...clouds(0xb0bac8, 0xfff4e6, 1.25, 0) }],
  [13, { ...dir(0xffefd6, 3.5), ...amb(0xaccdf0, 0x8f8462, 0.55, 0.6), ...haze(0xb6d0e6, 0xcfdde6, 0xf6f1e2), ...dome(0xbcd4e8, 0xe4e6e2, 0x3a78c0, [0.7, 0.66, 0.54]), ...clouds(0xb4bfcd, 0xfffaf2, 1.25, 0) }],
  [16.2, { ...dir(0xffdcac, 4), ...amb(0xaac8ea, 0x8f7a56, 0.57, 0.6), ...haze(0xb2c6dc, 0xe4d6c4, 0xffecc6), ...dome(0xbec6d2, 0xfbdcb4, 0x4279b4, [1, 0.78, 0.5]), ...clouds(0xaeb0c0, 0xffecd2, 1.3, 0) }],
  [17.8, { ...dir(0xffc585, 4.5), ...amb(0xa8c0e2, 0x8f7450, 0.6, 0.6), ...haze(0xafbfd6, 0xefcdb0, 0xffe0b0), ...dome(0xbfb7bc, 0xffcd99, 0x507caf, [1, 0.72, 0.42]), ...clouds(0xaaa6b8, 0xffdfbb, 1.3, 0) }],
  [19.2, { ...dir(0xff9552, 4), ...amb(0xa6a8dc, 0x86645a, 0.68, 0.7), ...haze(0xa5a2c6, 0xeaae9c, 0xffbf82), ...dome(0xb097ae, 0xffa468, 0x425d9a, [1.15, 0.52, 0.22]), ...clouds(0x83789c, 0xffae88, 1.25, 0.25) }],
  [20.2, { ...dir(0xff7a4a, 0), ...amb(0xa6a8d6, 0x74646c, 0.95, 0.85), ...haze(0x70779f, 0xa98ba6, 0xeba58c), ...dome(0x837fa8, 0xe0967e, 0x2e4379, [0.5, 0.25, 0.18]), ...clouds(0x55547c, 0xd09aa4, 1, 0.8) }],
  [21.4, EVEN],
];
KEYS.push([24, KEYS[0][1]]);
const now = structuredClone(KEYS[0][1]);

const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3();
/** est all'alba, sud a metà percorso, ovest al tramonto; `f` 0..1 è il percorso sopra l'orizzonte (z = sud) */
const arc = (out: THREE.Vector3, f: number, top: number) => {
  const el = Math.sin(f * Math.PI) * THREE.MathUtils.degToRad(top), az = (0.5 - f) * Math.PI;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
};

/**
 * Dati del cielo letti da tutti gli shader: [0] direzione della luce e quanto è notte, [1-3] foschia.
 * Un Float32Array solo, condiviso per riferimento da ogni materiale: si scrive una volta per fotogramma.
 */
export const skyData = new Float32Array(16);
for (const lib of Object.values(THREE.ShaderLib)) (lib.uniforms as Record<string, THREE.IUniform>).gtmSky = { value: skyData };
THREE.ShaderChunk.common += '\nuniform vec4 gtmSky[4];\n';

/** foschia: colore di schermo, uguale per cielo e oggetti, così l'orizzonte non ha stacchi */
const HAZE = /* glsl */`
  vec3 gtmHaze(vec3 d) {
    float s = max(dot(d, gtmSky[0].xyz), 0.0);
    float s2 = s * s;
    return mix(mix(gtmSky[1].rgb, gtmSky[2].rgb, s), gtmSky[3].rgb, s2 * s2 * s2);
  }`;
// la nebbia di three.js, colorata secondo la direzione dello sguardo
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogView;\n#endif\n';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogView = mvPosition.xyz * mat3(viewMatrix);\n#endif\n';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform float fogNear, fogFar;
  varying vec3 vFogView;
  ${HAZE}
#endif\n`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogDist = length(vFogView), fogK = min(fogDist / fogNear, 1.0);
  // un velo d'aria già a media distanza, poi la nebbia che chiude la vista
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gtmHaze(vFogView / fogDist), max(smoothstep(fogNear, fogFar, fogDist), 0.3 * fogK * fogK));
#endif\n`;

// curva da pellicola: neri appena sollevati verso il blu, bianchi caldi (meno conti dell'ACES di three.js)
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  color = max( mix( vec3( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ), color, 1.08 ), 0.0 );
  color = saturate( ( color * ( 2.51 * color + 0.03 ) ) / ( color * ( 2.43 * color + 0.59 ) + 0.14 ) );
  return mix( vec3( 0.007, 0.007, 0.011 ), vec3( 1.0, 0.985, 0.955 ), color );
}`);

const skyUniforms = {
  uTime: { value: 0 }, gtmSky: { value: skyData }, sunDir: { value: sunDir }, moonDir: { value: moonDir },
  low: { value: now.low }, lowSun: { value: now.lowSun }, zenith: { value: now.zenith }, glow: { value: now.glow },
  cloudDark: { value: now.cloudDark }, cloudLit: { value: now.cloudLit },
};
/** `ambient`: versione per la luce d'ambiente (colori lineari, senza disco, stelle e nuvole) */
function skyMaterial(ambient: boolean) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, defines: ambient ? { AMBIENT: '' } : {}, uniforms: skyUniforms,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec4 gtmSky[4];
      uniform vec3 sunDir, moonDir, low, lowSun, zenith, glow, cloudDark, cloudLit;
      varying vec3 vDir;
      ${HAZE}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 5; k++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y, up = clamp(h, 0.0, 1.0);
        float s = max(dot(d, gtmSky[0].xyz), 0.0);
        // dall'orizzonte allo zenit, più caldo dal lato del sole
        vec3 c = mix(mix(low, lowSun, s), zenith, smoothstep(0.0, 0.62, pow(up, 0.75)));
        #ifdef AMBIENT
          if (h < 0.0) c = mix(c, c * vec3(0.34, 0.30, 0.25), clamp(-h * 4.0, 0.0, 1.0));
          gl_FragColor = vec4(c + glow * pow(s, 6.0) * 0.9, 1.0);
        #else
          float night = gtmSky[0].w;
          c += glow * (pow(s, 60.0) * 0.45 + pow(s, 7.0) * 0.28);
          c += glow * pow(max(dot(d, sunDir), 0.0), 1400.0) * 14.0;
          if (night > 0.0) {
            // luna col suo alone, stelle che tremolano appena
            float m = max(dot(d, moonDir), 0.0);
            c += vec3(0.80, 0.88, 1.0) * (smoothstep(0.99955, 0.9997, m) * 2.2 + pow(m, 400.0) * 0.22) * night;
            vec3 a = abs(d);
            vec2 g = (a.y > 0.5 ? d.xz / a.y : a.x > a.z ? d.zy / a.x + 7.0 : d.xy / a.z + 19.0) * 70.0, cell = floor(g);
            float r = hash(cell), big = fract(r * 91.7);
            vec2 o = fract(g) - 0.25 - 0.5 * vec2(fract(r * 37.3), fract(r * 71.9));
            c += vec3(0.85, 0.9, 1.0) * step(0.93, r) * smoothstep(0.012, 0.0, dot(o, o)) * (0.2 + 1.1 * big * big) * (0.8 + 0.2 * sin(uTime * 2.0 + r * 900.0)) * night * night * smoothstep(0.05, 0.35, h);
          }
          // nuvole stese, accese dal lato della luce, che scorrono piano
          if (h > 0.02) {
            vec2 p = d.xz / (h + 0.14) * vec2(1.15, 1.5) + vec2(uTime * 0.004, uTime * 0.0015);
            float n = fbm(p);
            float dens = smoothstep(0.46 - 0.5 * gtmSky[2].w, 0.8 - 0.35 * gtmSky[2].w, n) * smoothstep(0.02, 0.2, h);
            float lit = clamp(0.55 + (n - vnoise(p * 1.9 + gtmSky[0].xz * 0.5)) * 0.9 + s * 0.35, 0.0, 1.0);
            c = mix(c, mix(cloudDark, cloudLit, lit) * (1.0 + pow(s, 8.0) * 0.7), dens * 0.85);
          }
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb = mix(gtmHaze(d), gl_FragColor.rgb, smoothstep(0.0, 0.2 + 0.7 * gtmSky[3].w, h) * (1.0 - 0.75 * gtmSky[3].w));
        #endif
      }`,
  });
}

/** sfuma fra due mappe d'ambiente già filtrate, copiando una faccia di un livello alla volta */
class EnvMix {
  readonly target: THREE.WebGLRenderTarget;
  private maps: THREE.WebGLRenderTarget[] = [];
  private mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 }, lod: { value: 0 }, face: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform samplerCube a, b; uniform float k, lod; uniform int face; varying vec2 vP;
      void main() {
        float x = vP.x, y = vP.y;
        vec3 d = face == 0 ? vec3(1.0, -y, -x) : face == 1 ? vec3(-1.0, -y, x) : face == 2 ? vec3(x, 1.0, y) : face == 3 ? vec3(x, -1.0, -y) : face == 4 ? vec3(x, -y, 1.0) : vec3(-x, -y, -1.0);
        gl_FragColor = vec4(mix(textureLod(a, d, lod).rgb, textureLod(b, d, lod).rgb, k), 1.0);
      }`,
  });
  private scene = new THREE.Scene();
  private cam = new THREE.Camera();
  private step = 0;
  private readonly steps: number;
  /** mappa fissa del pomeriggio, per gli interni */
  readonly indoor: THREE.Texture;
  /** mappa fissa di mezzogiorno, per officina e foto delle auto (cromature neutre) */
  readonly noon: THREE.Texture;

  constructor(private renderer: THREE.WebGLRenderer, hour: (h: number) => void) {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
    // una mappa per ogni momento di KEYS, calcolata una volta sola al caricamento
    const pmrem = new THREE.PMREMGenerator(renderer), sky = new THREE.Scene();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial(true));
    sky.add(ball);
    const bake = () => pmrem.fromScene(sky, 0.02, 0.1, 100, { size: 64 });
    for (const [h] of KEYS.slice(0, -1)) { hour(h); this.maps.push(bake()); }
    this.maps.push(this.maps[0]);
    this.target = bake();
    this.indoor = this.maps[KEYS.findIndex(([h]) => h === 17.8)].texture;
    this.noon = this.maps[KEYS.reduce((b, [h], i) => (Math.abs(h - 12) < Math.abs(KEYS[b][0] - 12) ? i : b), 0)].texture;
    this.steps = this.target.texture.mipmaps!.length * 6;
    pmrem.dispose(); ball.geometry.dispose(); ball.material.dispose();
  }

  /** `all` rifà tutto subito (caricamento, salto d'orario); di norma un quadratino di 64 pixel al massimo per fotogramma */
  update(i: number, k: number, all: boolean) {
    const u = this.mat.uniforms, t = this.target;
    u.a.value = this.maps[i].texture; u.b.value = this.maps[i + 1].texture; u.k.value = k;
    const prev = this.renderer.getRenderTarget();
    for (let n = all ? this.steps : 1; n > 0; n--) {
      const lod = Math.floor(this.step / 6), size = t.width >> lod;
      u.lod.value = lod; u.face.value = this.step % 6;
      t.viewport.set(0, 0, size, size);
      this.renderer.setRenderTarget(t, this.step % 6, lod);
      this.renderer.render(this.scene, this.cam);
      this.step = (this.step + 1) % this.steps;
    }
    t.viewport.set(0, 0, t.width, t.height);
    this.renderer.setRenderTarget(prev);
  }
}

export class Environment {
  /** luce diretta: il sole di giorno, la luna di notte */
  readonly sun = new THREE.DirectionalLight();
  readonly hemi = new THREE.HemisphereLight();
  readonly dome: THREE.Mesh;
  readonly mix: EnvMix;
  /** ora del giorno, 0-24 */
  hour = Number(localStorage.getItem(KEY) ?? START) || START;
  private light = new THREE.Vector3(); // da dove arriva la luce diretta
  private seg = 0; private k = 0;
  private drawn = -1; // ora dell'ultimo disegno della mappa d'ambiente
  private saved = 0;

  constructor(private scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), skyMaterial(false));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1;
    scene.add(this.dome);
    this.mix = new EnvMix(renderer, (h) => this.set(h));
    scene.environment = this.mix.target.texture;
    scene.add(this.hemi);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.06;
    this.sun.shadow.radius = 1.8; // bordi morbidi, stessi campioni di prima
    scene.add(this.sun, this.sun.target);
    this.set(this.hour);
    this.apply(renderer);
  }

  /** quanto è notte: 0 giorno, 1 notte piena */
  get night() { return skyData[3]; }

  /** il tempo passa anche dentro i negozi; l'ora si salva ogni tanto */
  tick(dt: number) {
    this.hour = (this.hour + (dt / DAY) * 24) % 24;
    if ((this.saved += dt) > 10) { this.saved = 0; try { localStorage.setItem(KEY, this.hour.toFixed(3)); } catch { /* privato */ } }
  }

  /** calcola luci e colori per un'ora */
  private set(h: number) {
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
    const [h0, a] = KEYS[i], [h1, b] = KEYS[i + 1], k = (h - h0) / (h1 - h0);
    this.seg = i; this.k = k;
    for (const key in now) {
      const o = now[key as keyof Look], x = a[key as keyof Look], y = b[key as keyof Look];
      for (let j = 0; j < o.length; j++) o[j] = x[j] + (y[j] - x[j]) * k;
    }
    // coperto e nebbia: tutto verso il grigio, il sole si spegne
    const cover = skyData[11], foggy = skyData[15];
    if (cover > 0) {
      for (const key of ['far', 'mid', 'core', 'low', 'lowSun', 'zenith', 'cloudDark', 'cloudLit', 'sky'] as const) {
        const o = now[key], l = (o[0] * 0.3 + o[1] * 0.5 + o[2] * 0.2) * (key === 'zenith' ? 1.25 : key === 'cloudLit' ? 0.62 : key === 'cloudDark' ? 0.75 : 0.86);
        o[0] += (l * 0.95 - o[0]) * cover * 0.85; o[1] += (l - o[1]) * cover * 0.85; o[2] += (l * 1.06 - o[2]) * cover * 0.85;
      }
      if (cover > 0) for (let j = 0; j < 3; j++) { now.mid[j] += (now.far[j] - now.mid[j]) * cover; now.core[j] += (now.far[j] - now.core[j]) * cover; now.lowSun[j] += (now.low[j] - now.lowSun[j]) * cover; now.glow[j] *= 1 - cover; }
      now.sunI[0] *= 1 - cover * 0.82; now.hemiI[0] *= 1 + cover * 0.25; now.envI[0] *= 1 - cover * 0.1;
      if (foggy > 0) now.sunI[0] *= 1 - foggy * 0.5;
    }
    arc(sunDir, (h - SUNRISE) / (SUNSET - SUNRISE), 58);
    arc(moonDir, ((h - SUNSET + 24) % 24) / (SUNRISE - SUNSET + 24), 50);
    // di giorno comanda il sole, di notte la luna; al cambio entrambi sono spenti (bassi sull'orizzonte)
    const day = h > SUNRISE && h < SUNSET;
    this.light.copy(day ? sunDir : moonDir);
    this.sun.intensity = now.sunI[0] * THREE.MathUtils.smoothstep(this.light.y, 0, day ? 0.1 : 0.3);
    this.light.y = Math.max(this.light.y, 0.2); // sotto, le ombre sarebbero lunghe all'infinito
    this.light.normalize();
    this.sun.color.fromArray(now.sun); this.hemi.color.fromArray(now.sky); this.hemi.groundColor.fromArray(now.ground);
    this.hemi.intensity = now.hemiI[0]; this.scene.environmentIntensity = now.envI[0];
    // il chiarore segue il sole anche appena sotto l'orizzonte; passa alla luna quando la foschia è uguale ovunque
    (h > 4.7 && h < 21.4 ? sunDir : moonDir).toArray(skyData, 0);
    skyData[3] = now.night[0];
    skyData.set(now.far, 4); skyData.set(now.mid, 8); skyData.set(now.core, 12);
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
    this.scene.fog = new THREE.Fog(0x000000, settings.viewDistance * 0.45, settings.viewDistance); // il colore è in gtmHaze
  }

  private anchor = new THREE.Vector3(); private ax = new THREE.Vector3(); private ay = new THREE.Vector3(); private rel = new THREE.Vector3();
  /**
   * Da chiamare prima di disegnare la città. Il cono d'ombra segue il punto osservato, agganciato alla griglia
   * dei texel (vista dalla luce, contata da un punto vicino) per evitare tremolii mentre il sole si muove.
   */
  follow(target: THREE.Vector3) {
    this.set(this.hour);
    const jump = this.drawn < 0 || Math.abs(this.hour - this.drawn) > 0.2;
    this.mix.update(this.seg, this.k, jump);
    this.drawn = this.hour;
    const cam = this.sun.shadow.camera, texel = (cam.right - cam.left) / this.sun.shadow.mapSize.x, L = this.light;
    this.anchor.set(Math.round(target.x / 32) * 32, 0, Math.round(target.z / 32) * 32);
    this.ax.set(L.z, 0, -L.x).normalize(); this.ay.crossVectors(L, this.ax);
    this.rel.set(target.x, 0, target.z).sub(this.anchor);
    const u = Math.round(this.rel.dot(this.ax) / texel) * texel, v = Math.round(this.rel.dot(this.ay) / texel) * texel, w = this.rel.dot(L);
    const at = this.sun.target.position.copy(this.anchor).addScaledVector(this.ax, u).addScaledVector(this.ay, v).addScaledVector(L, w);
    this.sun.position.copy(at).addScaledVector(L, 150);
    this.dome.position.set(target.x, 0, target.z);
    skyUniforms.uTime.value = performance.now() / 1000;
  }
}
