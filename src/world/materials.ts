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

export function createMaterials(renderer: THREE.WebGLRenderer) {
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const atlas = makeFacadeAtlas();
  atlas.map.anisotropy = aniso;
  return {
    // muri: intonaco chiaro colorato per edificio tramite vertex color
    wall: pbr('plaster', aniso, { vertexColors: true, normalScale: new THREE.Vector2(0.6, 0.6) }),
    roof: pbr('roof', aniso, { side: THREE.DoubleSide }),
    asphalt: pbr('asphalt', aniso, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    paving: pbr('paving', aniso, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    grass: Object.assign(pbr('grass', aniso, { alphaTest: 0.5, color: 0xb8c4a0, normalScale: new THREE.Vector2(0.4, 0.4) }), { roughnessMap: null, roughness: 1 }),
    rail: new THREE.MeshStandardMaterial({ color: 0x5a524a, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    // finestre, porte, persiane, davanzali: un solo materiale con atlante
    facade: new THREE.MeshStandardMaterial({ map: atlas.map, roughnessMap: atlas.rough, metalness: 0, roughness: 1 }),
    bank: pbr('plaster', aniso, { color: 0x8a8070 }),
    bed: new THREE.MeshBasicMaterial({ color: 0x1d2a22 }),
  };
}
