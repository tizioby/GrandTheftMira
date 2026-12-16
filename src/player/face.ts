// Volto di Santiago: la foto (public/assets/tex/santiago_volto.jpg) proiettata da davanti sulla testa,
// intera e senza deformazioni (una sola scala), come un proiettore puntato sul viso: il viso della foto,
// dall'attaccatura dei capelli al mento, copre tutto il davanti della testa, occhi del modello compresi.
// Il viso del modello è già liscio (tools/build-character.ts), quindi niente lineamenti sotto la foto.
// Le coordinate nella foto si calcolano sulla posa di riposo e viaggiano con i vertici: l'immagine segue le animazioni.
import * as THREE from 'three';

// nella foto (pixel dell'originale 249×297): attaccatura dei capelli, mento, centro del viso, ovale da mostrare
const PHOTO = { w: 249, h: 297, top: 40, chin: 269, midX: 116 };
// contorno del viso nella foto (attaccatura, tempie, guance, mascella, mento): fuori c'è sfondo, orecchie o maglia
const OUTLINE = [[62, 38], [118, 30], [178, 40], [208, 72], [214, 112], [208, 158], [194, 200], [172, 238], [138, 264], [104, 270], [76, 254], [54, 216], [42, 168], [36, 112], [44, 70]];
const FEATHER = 9; // pixel di sfumatura verso l'interno
/** distanza dal bordo del contorno, positiva dentro */
function insideOutline(x: number, y: number) {
  let inside = false, best = Infinity;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [xi, yi] = OUTLINE[i], [xj, yj] = OUTLINE[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - xi - t * dx, y - yi - t * dy));
  }
  return inside ? best : -best;
}
// sul modello (metri): attaccatura dei capelli sul davanti e mento
const MODEL = { top: 1.765, chin: 1.577 };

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
  const headCenter = headPos.clone().addScaledVector(up, 0.08);
  // una sola scala: l'altezza del viso della foto diventa l'altezza del viso del modello
  const k = (PHOTO.chin - PHOTO.top) / (MODEL.top - MODEL.chin);
  const toPhoto = (p: THREE.Vector3) => new THREE.Vector2(PHOTO.midX + p.dot(right) * k, PHOTO.top + (MODEL.top - p.y) * k);

  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // i bulbi oculari del modello non servono: gli occhi sono quelli della foto, e spunterebbero come righe scure
  eyes.visible = false;
  for (const m of meshes) {
    if (!/hero|body/i.test(m.name)) continue;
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
      if (wh < 0.3) continue;
      const p = rest(m, i);
      const uv = toPhoto(p);
      // solo la parte che guarda avanti: niente foto sulle orecchie e dietro la testa
      nv.fromBufferAttribute(nrm, i).transformDirection(m.matrixWorld);
      const facing = THREE.MathUtils.smoothstep(nv.dot(fwd), -0.3, 0.1) * THREE.MathUtils.smoothstep(p.clone().sub(headCenter).dot(fwd), -0.01, 0.03);
      const w = THREE.MathUtils.smoothstep(insideOutline(uv.x, uv.y), 0, FEATHER) * facing * Math.min(1, wh * 1.5);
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
    m.material = mat;
  }
}
