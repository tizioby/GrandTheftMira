// Materiali PBR condivisi (texture ambientCG, CC0) e atlante delle facciate.
import * as THREE from 'three';
import { makeFacadeAtlas } from './facade';

const loader = new THREE.TextureLoader();
const base = import.meta.env.BASE_URL + 'assets/tex/';

function tex(name: string, srgb: boolean, maxAniso: number) {
  const t = loader.load(base + name);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function pbr(name: string, aniso: number, opts: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({
    map: tex(`${name}_c.jpg`, true, aniso),
    normalMap: tex(`${name}_n.jpg`, false, aniso),
    roughnessMap: tex(`${name}_r.jpg`, false, aniso),
    ...opts,
  });
}

export type Materials = ReturnType<typeof createMaterials>;

/** pioggia (weather.ts): superficie più scura e lucida, con pozzanghere piatte che riflettono il cielo; `at` = coordinate in metri circa, `on` = quanto vale qui */
export const WET_FN = `float gtmPuddle(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  #define GH(q) fract(sin(dot(q, vec2(12.99, 78.23))) * 437.58)
  return mix(mix(GH(i), GH(i + vec2(1, 0)), f.x), mix(GH(i + vec2(0, 1)), GH(i + vec2(1, 1)), f.x), f.y); }
`;
export const wetRough = (at: string, on = '1.0') => `#include <roughnessmap_fragment>
  float wetK = gtmSky[1].w * (${on}), wetPud = 0.0;
  if (wetK > 0.0) {
    vec2 wq = ${at};
    wetPud = smoothstep(0.6, 0.72, gtmPuddle(wq * 0.35) * 0.65 + gtmPuddle(wq * 1.1) * 0.35) * wetK;
    diffuseColor.rgb *= 1.0 - 0.38 * wetK - 0.2 * wetPud;
    roughnessFactor = mix(mix(roughnessFactor, 0.42, wetK), 0.05, wetPud);
  }`;
export const WET_FLAT = '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, wetPud));';
function wettable(m: THREE.MeshStandardMaterial, metres: number, key: string) {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + WET_FN).replace('#include <roughnessmap_fragment>', wetRough(`vMapUv * ${metres.toFixed(1)}`)).replace('#include <normal_fragment_maps>', WET_FLAT); };
  m.customProgramCacheKey = () => 'bagnato' + key;
  return m;
}

/** scurisce la base dei muri (ombra di contatto col suolo, come l'occlusione ambientale) */
function groundAO(m: THREE.MeshStandardMaterial, key: string, extra = '', color = '#include <color_fragment>') {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vWY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'varying float vWY;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.0, 1.6, vWY));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + extra).replace('#include <color_fragment>', color);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** colore dei muri; sopra 2 (BRICKS in kit.ts) ci disegna i mattoni, che sfumano in tinta unita quando diventano più piccoli dei pixel */
const BRICKWORK = `
  vec3 wc = vColor.rgb;
  if (wc.r > 1.5) {
    wc -= 2.0;
    vec2 q = vMapUv * vec2(10.0, 27.0), e = fwidth(q); // mattoni da 30 x 11 cm
    q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 f = abs(fract(q) - 0.5), id = floor(q);
    float joint = max(smoothstep(0.455 - e.x, 0.455 + e.x, f.x), smoothstep(0.4 - e.y, 0.4 + e.y, f.y)), near = 1.0 - smoothstep(0.35, 0.9, max(e.x, e.y));
    float tone = fract(sin(dot(mod(id, 64.0), vec2(12.99, 78.23))) * 437.58);
    wc *= mix(1.0, mix(0.72 + 0.5 * tone, 1.0, joint), near);
    wc = mix(wc, vec3(0.5, 0.44, 0.36), mix(0.2, joint * 0.8, near));
  }
  diffuseColor.rgb *= wc;`;

export function createMaterials(renderer: THREE.WebGLRenderer) {
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const atlas = makeFacadeAtlas();
  atlas.map.anisotropy = aniso;
  return {
    // muri: intonaco chiaro colorato per edificio tramite vertex color
    wall: groundAO(pbr('plaster', aniso, { vertexColors: true, normalScale: new THREE.Vector2(0.6, 0.6) }), 'muro', '\nroughnessFactor = max(roughnessFactor, vColor.r > 1.5 ? 1.0 : 0.82);', BRICKWORK),
    roof: pbr('roof', aniso, { side: THREE.DoubleSide }),
    asphalt: wettable(pbr('asphalt', aniso, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 6, 'a'),
    paving: wettable(pbr('paving', aniso, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 2.5, 'p'),
    rail: new THREE.MeshStandardMaterial({ color: 0x5a524a, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    // finestre, porte, persiane, davanzali: un solo materiale con atlante
    facade: groundAO(new THREE.MeshStandardMaterial({ map: atlas.map, roughnessMap: atlas.rough, metalness: 0, roughness: 1 }), 'facciata', `
      // di notte si accendono alcune finestre (litUV): il vetro si riconosce perché è la parte liscia
      float lit = floor(vMapUv.x);
      // vetrine e insegne (da 4 in su): si vede illuminato quello che c'è disegnato
      if (lit > 3.5) { totalEmissiveRadiance += texture2D(map, vMapUv).rgb * (1.0 - smoothstep(0.15, 0.4, roughnessFactor)) * gtmSky[0].w * 0.85; lit = 0.0; }
      if (lit > 0.5 && gtmSky[0].w > 0.0) totalEmissiveRadiance += (lit < 1.5 ? vec3(1.0, 0.47, 0.14) : lit < 2.5 ? vec3(0.9, 0.52, 0.22) : vec3(0.55, 0.58, 0.62) * 0.6) * (1.0 - smoothstep(0.1, 0.35, roughnessFactor)) * smoothstep(0.15 * lit, 0.15 * lit + 0.25, gtmSky[0].w) * 0.62;`),
    bank: pbr('plaster', aniso, { color: 0x8a8070 }),
    bed: new THREE.MeshBasicMaterial({ color: 0x1d2a22 }),
    groundTex: { grass: tex('grass_c.jpg', true, aniso), paving: tex('paving_c.jpg', true, aniso), concrete: tex('concrete_c.jpg', true, aniso), soil: tex('soil_c.jpg', true, aniso) },
  };
}

/** materiale del suolo: mescola prato, lastricato, cemento e terra secondo la mappa del suolo (uno strato per blocco, GroundPool) */
export function groundMaterial(t: Materials['groundTex'], splat: { value: THREE.Texture }, size: number) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uSplat: splat, uSize: { value: size },
      uGrass: { value: t.grass }, uPaving: { value: t.paving }, uConcrete: { value: t.concrete }, uSoil: { value: t.soil },
    });
    sh.vertexShader = 'varying vec3 vGW;\nattribute vec3 slot;\nflat varying vec3 vSlot;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlot = slot; vGW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vGW;\nflat varying vec3 vSlot;\nuniform highp sampler2DArray uSplat;\nuniform sampler2D uGrass, uPaving, uConcrete, uSoil;\nuniform float uSize;\n' +
      sh.fragmentShader.replace('#include <common>', '#include <common>\n' + WET_FN).replace('#include <roughnessmap_fragment>', wetRough('vGW.xz', '0.25 + 0.75 * clamp(sp.r + sp.g, 0.0, 1.0)').replace('* wetK;\n    diffuse', '* wetK * clamp(sp.r + sp.g, 0.0, 1.0);\n    diffuse')).replace('#include <map_fragment>', `
        vec4 sp = texture(uSplat, vec3((vGW.xz - vSlot.xy) / uSize, vSlot.z));
        if (sp.a < 0.5) discard;
        vec2 w = vGW.xz;
        // il prato varia a grande scala (zone più secche e più verdi) per non sembrare una moquette
        float macro = texture2D(uGrass, w / 53.0).g * 0.6 + texture2D(uSoil, w / 97.0).r * 0.4;
        vec3 cg = texture2D(uGrass, w / 4.0).rgb * mix(vec3(0.85, 0.8, 0.6), vec3(0.62, 0.78, 0.55), smoothstep(0.15, 0.45, macro));
        vec3 cp = texture2D(uPaving, w / 2.5).rgb;
        vec3 cc = texture2D(uConcrete, w / 6.0).rgb * 0.78;
        vec3 cs = texture2D(uSoil, w / 3.0).rgb * 1.25;
        float wg = clamp(1.0 - sp.r - sp.g - sp.b, 0.0, 1.0);
        diffuseColor.rgb *= (cg * wg + cp * sp.r + cc * sp.g + cs * sp.b) / max(wg + sp.r + sp.g + sp.b, 1e-3);
      `);
  };
  mat.customProgramCacheKey = () => 'suolo';
  return mat;
}
