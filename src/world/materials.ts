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

/** scurisce la base dei muri (ombra di contatto col suolo, come l'occlusione ambientale) */
function groundAO(m: THREE.MeshStandardMaterial, key: string, extra = '') {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vWY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'varying float vWY;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.0, 1.6, vWY));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + extra);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

export function createMaterials(renderer: THREE.WebGLRenderer) {
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const atlas = makeFacadeAtlas();
  atlas.map.anisotropy = aniso;
  return {
    // muri: intonaco chiaro colorato per edificio tramite vertex color
    wall: groundAO(pbr('plaster', aniso, { vertexColors: true, normalScale: new THREE.Vector2(0.6, 0.6) }), 'muro'),
    roof: pbr('roof', aniso, { side: THREE.DoubleSide }),
    asphalt: pbr('asphalt', aniso, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    paving: pbr('paving', aniso, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    rail: new THREE.MeshStandardMaterial({ color: 0x5a524a, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    // finestre, porte, persiane, davanzali: un solo materiale con atlante
    facade: groundAO(new THREE.MeshStandardMaterial({ map: atlas.map, roughnessMap: atlas.rough, metalness: 0, roughness: 1 }), 'facciata', `
      // di notte si accendono alcune finestre (litUV): il vetro si riconosce perché è la parte liscia
      float lit = floor(vMapUv.x);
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
      sh.fragmentShader.replace('#include <map_fragment>', `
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
