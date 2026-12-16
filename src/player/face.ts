// Volto di Santiago: la foto (public/assets/tex/santiago_volto.jpg) proiettata da davanti sulla testa,
// intera e senza deformazioni, come un proiettore puntato sul viso. Copre la pelle e gli occhi del modello;
// solo il bordo dell'ovale sfuma nella pelle. Le coordinate nella foto si calcolano una volta sulla posa di riposo
// e viaggiano con i vertici, quindi l'immagine segue le animazioni.
import * as THREE from 'three';

// nella foto (pixel dell'originale 249×297): centro degli occhi e ovale del viso
const PHOTO = { w: 249, h: 297, eyeL: [76.6, 93.8], eyeR: [162.5, 98.4], chin: 269, oval: { cx: 122, cy: 158, rx: 84, ry: 124 } };

export function photoFace(model: THREE.Object3D, url: string) {
  model.updateMatrixWorld(true);
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
  const eyes = meshes.find((m) => /eye/i.test(m.name));
  if (!eyes) return;
  const head = eyes.skeleton.bones.find((b) => b.name === 'Head')!;
  const toModel = model.matrixWorld.clone().invert();
  const v = new THREE.Vector3();
  const rest = (m: THREE.SkinnedMesh, i: number) => m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(toModel);

  // centri dei due occhi (vertici a sinistra e a destra del centro della testa)
  const headPos = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld).applyMatrix4(toModel);
  const sum = [new THREE.Vector3(), new THREE.Vector3()], cnt = [0, 0];
  const eyeCount = eyes.geometry.getAttribute('position').count;
  for (let i = 0; i < eyeCount; i++) { const p = rest(eyes, i); const k = p.x < headPos.x ? 0 : 1; sum[k].add(p); cnt[k]++; }
  const eyeA = sum[0].divideScalar(cnt[0]), eyeB = sum[1].divideScalar(cnt[1]);
  // assi della proiezione: avanti dalla testa verso gli occhi, destra dello spettatore
  const up = new THREE.Vector3(0, 1, 0);
  const fwd = eyeA.clone().add(eyeB).multiplyScalar(0.5).sub(headPos).setY(0).normalize();
  const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
  // la foto si adatta alla testa senza deformarsi dentro: larghezza dagli occhi, altezza dagli occhi al mento
  const scr = (p: THREE.Vector3) => new THREE.Vector2(p.dot(right), -p.dot(up));
  let [sl, sr] = [scr(eyeA), scr(eyeB)];
  if (sl.x > sr.x) [sl, sr] = [sr, sl];
  const headCenter = headPos.clone().addScaledVector(up, 0.08);
  // mento: il punto più basso della testa sul davanti, al centro
  const body = meshes.find((m) => m !== eyes && /hero|body/i.test(m.name))!;
  const midX = (sl.x + sr.x) / 2;
  let chinY = -Infinity;
  const bsi = body.geometry.getAttribute('skinIndex'), bsw = body.geometry.getAttribute('skinWeight');
  const bHead = body.skeleton.bones.indexOf(head);
  for (let i = 0, n = body.geometry.getAttribute('position').count; i < n; i++) {
    let wh = 0;
    for (let k = 0; k < 4; k++) if (bsi.getComponent(i, k) === bHead) wh += bsw.getComponent(i, k);
    if (wh < 0.6) continue; // la testa (sul mento il peso scende verso 0,7), non il collo
    const p = rest(body, i);
    if (p.clone().sub(headCenter).dot(fwd) < 0.075 || p.y < headPos.y - 0.25) continue;
    const q = scr(p);
    if (Math.abs(q.x - midX) < 0.012 && p.y < headPos.y + 0.05) chinY = Math.max(chinY, q.y);
  }
  const [pl, pr] = [PHOTO.eyeL, PHOTO.eyeR];
  const kx = (pr[0] - pl[0]) / (sr.x - sl.x);
  const eyeYm = (sl.y + sr.y) / 2, eyeYp = (pl[1] + pr[1]) / 2;
  const ky = (PHOTO.chin - eyeYp) / (chinY - eyeYm);
  const tilt = (pr[1] - pl[1]) / (pr[0] - pl[0]); // la testa nella foto è un po' inclinata
  const toPhoto = (p: THREE.Vector3) => {
    const q = scr(p);
    const u = pl[0] + (q.x - sl.x) * kx;
    return new THREE.Vector2(u, eyeYp + (q.y - eyeYm) * ky + (u - (pl[0] + pr[0]) / 2) * tilt);
  };
  const { cx, cy, rx, ry } = PHOTO.oval;

  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  for (const m of meshes) {
    if (m !== eyes && !/hero|body/i.test(m.name)) continue;
    const pos = m.geometry.getAttribute('position'), n = pos.count;
    const nrm = m.geometry.getAttribute('normal');
    const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight');
    const headIdx = m.skeleton.bones.indexOf(head);
    const neckIdx = m.skeleton.bones.findIndex((b) => b.name === 'neck_01');
    const attr = new Float32Array(n * 3);
    const nv = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      let wh = 0;
      for (let k = 0; k < 4; k++) { const b = si.getComponent(i, k); if (b === headIdx || b === neckIdx) wh += sw.getComponent(i, k); }
      if (m !== eyes && wh < 0.3) continue;
      const p = rest(m, i);
      const uv = toPhoto(p);
      const d = Math.hypot((uv.x - cx) / rx, (uv.y - cy) / ry);
      // solo la parte che guarda avanti: niente foto sulle orecchie e dietro la testa
      nv.fromBufferAttribute(nrm, i).transformDirection(m.matrixWorld);
      const facing = m === eyes ? 1 : THREE.MathUtils.smoothstep(nv.dot(fwd), -0.15, 0.3) * THREE.MathUtils.smoothstep(p.clone().sub(headCenter).dot(fwd), 0, 0.04);
      const w = (1 - THREE.MathUtils.smoothstep(d, 0.72, 1)) * facing * Math.min(1, wh * 1.5 + (m === eyes ? 1 : 0));
      // la texture ha l'origine in basso (flipY): la riga 0 della foto è v = 1
      attr[i * 3] = uv.x / PHOTO.w; attr[i * 3 + 1] = 1 - uv.y / PHOTO.h; attr[i * 3 + 2] = w;
    }
    m.geometry.setAttribute('faceUV', new THREE.BufferAttribute(attr, 3));
    const mat = (m.material as THREE.MeshStandardMaterial).clone();
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.facePhoto = { value: tex };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 faceUV;\nvarying vec3 vFace;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFace = faceUV;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D facePhoto;\nvarying vec3 vFace;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          if (vFace.z > 0.001) diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(facePhoto, vFace.xy).rgb, vFace.z);`)
        // dove c'è la foto, niente rilievi della pelle del modello (rughe, labbra disegnate)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = normalize(mix(normal, nonPerturbedNormal, vFace.z));`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.6, vFace.z);');
    };
    mat.customProgramCacheKey = () => 'face-photo';
    // gli occhi sono sfere lucide: con la foto sopra diventano pelle opaca
    if (m === eyes) { mat.roughness = 0.6; mat.metalness = 0; }
    m.material = mat;
  }
}
