// Aspetto di Santiago sul manichino provvisorio: vestiti e pelle colorati per osso (giacca, jeans, scarpe,
// pelle di testa e mani, capelli) e il volto dalla foto, steso sulla parte davanti della testa.
// Il volto è figlio dell'osso della testa, quindi segue tutte le animazioni.
import * as THREE from 'three';

const SKIN = new THREE.Color('#b28c78');
const HAIR = new THREE.Color('#4a3424');
const JACKET = new THREE.Color('#23272e');
const SHIRT = new THREE.Color('#2f3540');
const JEANS = new THREE.Color('#34445e');
const SHOES = new THREE.Color('#151515');

/** colore di un osso (per i vertici della testa decide poi l'altezza: capelli sopra la fronte) */
function boneColor(name: string) {
  if (/head|neck/.test(name)) return SKIN;
  if (/hand|f_|thumb/.test(name)) return SKIN;
  if (/thigh|shin/.test(name)) return JEANS;
  if (/foot|toe/.test(name)) return SHOES;
  if (/hips/.test(name)) return JEANS;
  if (/spine\.003|shoulder/.test(name)) return JACKET;
  if (/spine/.test(name)) return SHIRT;
  return JACKET;
}

export function dressSantiago(model: THREE.Object3D, faceUrl: string) {
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
  if (!meshes.length) return;
  model.updateMatrixWorld(true);
  const sk = meshes[0].skeleton;
  const headIdx = sk.bones.findIndex((b) => b.name === 'DEF-head');
  const colors = sk.bones.map((b) => boneColor(b.name));

  // spazio dell'osso della testa: da qui si decide dove finiscono i capelli e dove va il volto
  const toHead = new THREE.Matrix4().multiplyMatrices(sk.boneInverses[headIdx], meshes[0].bindMatrix);
  const headDir = (v: THREE.Vector3) => v.clone().transformDirection(toHead);
  const up = headDir(new THREE.Vector3(0, 1, 0)), fwd = headDir(new THREE.Vector3(0, 0, 1));
  const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
  fwd.crossVectors(right, up).normalize();

  // vertici della testa in spazio testa
  const headPts: THREE.Vector3[] = [];
  const v = new THREE.Vector3();
  for (const m of meshes) {
    const g = m.geometry, pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    for (let k = 0; k < pos.count; k++) {
      let wh = 0;
      for (let c = 0; c < 4; c++) if (si.getComponent(k, c) === headIdx) wh += sw.getComponent(k, c);
      if (wh > 0.6) headPts.push(v.fromBufferAttribute(pos, k).applyMatrix4(toHead).clone());
    }
  }
  const center = new THREE.Vector3();
  for (const p of headPts) center.add(p);
  center.divideScalar(Math.max(1, headPts.length));
  let top = -Infinity, bottom = Infinity;
  for (const p of headPts) { const h = p.clone().sub(center).dot(up); top = Math.max(top, h); bottom = Math.min(bottom, h); }
  const hairLine = bottom + (top - bottom) * 0.7;

  // colori per vertice: media dei colori degli ossi pesata con lo skinning, così i passaggi sono morbidi
  const c = new THREE.Color();
  for (const m of meshes) {
    const g = m.geometry, pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    const out = new Float32Array(pos.count * 3);
    for (let k = 0; k < pos.count; k++) {
      c.setRGB(0, 0, 0);
      let wh = 0;
      for (let q = 0; q < 4; q++) {
        const w = sw.getComponent(k, q), b = si.getComponent(k, q);
        if (!w) continue;
        c.r += colors[b].r * w; c.g += colors[b].g * w; c.b += colors[b].b * w;
        if (b === headIdx) wh += w;
      }
      if (wh > 0.5) {
        // capelli: sopra la fronte e dietro la testa
        const p = v.fromBufferAttribute(pos, k).applyMatrix4(toHead).sub(center);
        const h = p.dot(up), f = p.dot(fwd);
        const hair = THREE.MathUtils.smoothstep(h, hairLine - (top - bottom) * 0.05, hairLine + (top - bottom) * 0.05)
          + (f < 0 && h > bottom + (top - bottom) * 0.3 ? THREE.MathUtils.smoothstep(-f, 0, (top - bottom) * 0.25) : 0);
        c.lerp(HAIR, Math.min(1, hair));
      }
      out[3 * k] = c.r; out[3 * k + 1] = c.g; out[3 * k + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(out, 3));
    const mat = (m.material as THREE.MeshStandardMaterial).clone();
    mat.color.set(0xffffff); mat.vertexColors = true; mat.roughness = 0.75; mat.metalness = 0;
    m.material = mat;
  }

  // volto: superficie curva che ricalca il davanti della testa
  const dirs = headPts.map((p) => p.clone().sub(center));
  const lens = dirs.map((d) => d.length());
  dirs.forEach((d) => d.normalize());
  const A = THREE.MathUtils.degToRad(64), E0 = THREE.MathUtils.degToRad(-58), E1 = THREE.MathUtils.degToRad(38);
  const NX = 18, NY = 20;
  const verts: number[] = [], uvs: number[] = [], idx: number[] = [];
  const d = new THREE.Vector3();
  const radiusAlong = (dir: THREE.Vector3) => {
    // raggio della testa in quella direzione: i vertici più allineati, pesati
    let sw = 0, sr = 0;
    for (let k = 0; k < dirs.length; k++) {
      const dot = dirs[k].dot(dir);
      if (dot < 0.94) continue;
      const w = (dot - 0.94) ** 2;
      sw += w; sr += w * lens[k] * dot;
    }
    return sw ? sr / sw : 0;
  };
  let lastR = 0;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const a = -A + (2 * A * i) / NX, e = E0 + ((E1 - E0) * j) / NY;
    d.copy(fwd).multiplyScalar(Math.cos(e) * Math.cos(a)).addScaledVector(right, Math.cos(e) * Math.sin(a)).addScaledVector(up, Math.sin(e)).normalize();
    const r = radiusAlong(d) || lastR;
    lastR = r;
    const p = center.clone().addScaledVector(d, r * 1.025);
    verts.push(p.x, p.y, p.z);
    // i piccolo = lato destro del personaggio = sinistra della foto
    uvs.push(i / NX, j / NY);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + 1, cc = a + NX + 1, dd = cc + 1;
    idx.push(a, cc, b, b, cc, dd);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // le facce devono guardare fuori dalla testa
  const n0 = new THREE.Vector3().fromBufferAttribute(geo.getAttribute('normal') as THREE.BufferAttribute, (NY >> 1) * (NX + 1) + (NX >> 1));
  if (n0.dot(fwd) < 0) { for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]]; geo.setIndex(idx); geo.computeVertexNormals(); }
  const tex = new THREE.TextureLoader().load(faceUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const faceMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const face = new THREE.Mesh(geo, faceMat);
  face.name = 'volto';
  face.renderOrder = 1;
  face.frustumCulled = false;
  sk.bones[headIdx].add(face);
  return { face, faceMat };
}
