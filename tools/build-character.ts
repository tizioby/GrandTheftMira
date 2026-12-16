// Costruisce Santiago dal corpo "Superhero Male" di Universal Base Characters (Quaternius, CC0):
// - trasferisce le animazioni della Universal Animation Library (data/ual-animazioni.glb) sulle ossa del corpo
// - intona la pelle al colore della foto (data/santiago-volto.jpg) e copia la foto in public/assets/tex/
// - toglie le sopracciglia 3D (ci sono già nella foto)
// - scrive public/assets/models/santiago.glb e hair.glb (capigliature, barba e sopracciglia, da appendere all'osso Head)
// Uso: node tools/build-character.ts [cartella del pacchetto Standard estratto]
import { NodeIO, Document, type Node, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, meshopt, resample, textureCompress, transformPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { readFileSync, existsSync, copyFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const PACK = process.argv[2] ?? '.downloads/ubc/x/Universal Base Characters[Standard]';
const BODY = join(PACK, 'Base Characters/Godot - UE/Superhero_Male_FullBody.gltf');
const HAIRS = join(PACK, 'Hairstyles/Origin at 0/glTF (Godot)');
const KEEP = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Swim_Fwd_Loop', 'Swim_Idle_Loop', 'Driving_Loop'];

// ossa UAL (Rigify) → ossa del corpo (stile Unreal)
const BONES: Record<string, string> = { root: 'root', 'DEF-hips': 'pelvis', 'DEF-spine.001': 'spine_01', 'DEF-spine.002': 'spine_02', 'DEF-spine.003': 'spine_03', 'DEF-neck': 'neck_01', 'DEF-head': 'Head' };
for (const [s, t] of [['L', 'l'], ['R', 'r']]) {
  Object.assign(BONES, {
    [`DEF-shoulder.${s}`]: `clavicle_${t}`, [`DEF-upper_arm.${s}`]: `upperarm_${t}`, [`DEF-forearm.${s}`]: `lowerarm_${t}`, [`DEF-hand.${s}`]: `hand_${t}`,
    [`DEF-thigh.${s}`]: `thigh_${t}`, [`DEF-shin.${s}`]: `calf_${t}`, [`DEF-foot.${s}`]: `foot_${t}`, [`DEF-toe.${s}`]: `ball_${t}`,
  });
  for (const f of ['index', 'middle', 'pinky', 'ring']) for (const k of [1, 2, 3]) BONES[`DEF-f_${f}.0${k}.${s}`] = `${f}_0${k}_${t}`;
  for (const k of [1, 2, 3]) BONES[`DEF-thumb.0${k}.${s}`] = `thumb_0${k}_${t}`;
}


await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// le texture del pacchetto stanno in un'altra cartella: copiale accanto al glTF con i nomi che usa
const bodyDir = join(PACK, 'Base Characters/Godot - UE');
const texDir = join(PACK, 'Base Characters/Textures');
for (const uri of JSON.parse(readFileSync(BODY, 'utf8')).images.map((i: { uri: string }) => i.uri) as string[]) {
  const dst = join(bodyDir, uri);
  if (existsSync(dst)) continue;
  const base = uri.replace('_png.png', '.png');
  const src = [join(texDir, 'Normals Unity - Godot', base), join(texDir, base)].find(existsSync);
  if (src) copyFileSync(src, dst);
}

// sistema lineare (eliminazione di Gauss con pivot)
function solveLinear(M: number[][], b: number[]) {
  const n = b.length, a = M.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = a[r][c] / a[c][c]; for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k]; }
  }
  return a.map((r, i) => r[n] / r[i]);
}

// ---------- matrici di riposo ----------
type Rest = Map<string, { world: THREE.Matrix4; parentWorld: THREE.Matrix4 }>;
function restOf(doc: Document): Rest {
  const out: Rest = new Map();
  const walk = (n: Node, parent: THREE.Matrix4) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...n.getTranslation()), new THREE.Quaternion(...n.getRotation()), new THREE.Vector3(...n.getScale()));
    const w = parent.clone().multiply(m);
    out.set(n.getName(), { world: w, parentWorld: parent });
    for (const c of n.listChildren()) walk(c, w);
  };
  for (const n of doc.getRoot().getDefaultScene()!.listChildren()) walk(n, new THREE.Matrix4());
  return out;
}
const rotOf = (m: THREE.Matrix4) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(m));

// ---------- corpo ----------
const doc = await io.read(BODY);
const root = doc.getRoot();
const buffer = root.listBuffers()[0];
// via le sopracciglia 3D
for (const n of root.listNodes()) if (n.getName() === 'Eyebrows') { n.getMesh()?.dispose(); n.dispose(); }

// ---------- viso liscio ----------
// Naso, labbra e orbite litigano con la foto proiettata. Il davanti della testa diventa una mappa di profondità
// (griglia da 1,5 mm vista da davanti); un'apertura e una chiusura morfologica con un disco di 2 cm tolgono quello
// che sporge (naso, labbra, sopracciglia) e riempiono quello che rientra (orbite), poi una sfocatura la rende liscia.
// Restano la rotondità di fronte, guance e mento. Gli occhi vengono spianati a filo della pelle nuova.
{
  const restB = restOf(doc);
  const headZ = new THREE.Vector3().setFromMatrixPosition(restB.get('Head')!.world).z;
  const bodyNode = root.listNodes().find((n) => n.getName() === 'SuperHero_Male')!;
  const eyesNode = root.listNodes().find((n) => n.getName() === 'Eyes')!;
  const bodyPrim = bodyNode.getMesh()!.listPrimitives()[0], eyesPrim = eyesNode.getMesh()!.listPrimitives()[0];
  const hIdx = bodyNode.getSkin()!.listJoints().findIndex((j) => j.getName() === 'Head');
  const pos = bodyPrim.getAttribute('POSITION')!;
  const joints = bodyPrim.getAttribute('JOINTS_0')!, weights = bodyPrim.getAttribute('WEIGHTS_0')!;
  const n = pos.getCount(), P: number[][] = [], wHead: number[] = [];
  const j4: number[] = [], w4: number[] = [];
  for (let i = 0; i < n; i++) {
    P.push(pos.getElement(i, []));
    joints.getElement(i, j4); weights.getElement(i, w4);
    let w = 0;
    for (let k = 0; k < 4; k++) if (j4[k] === hIdx) w += w4[k];
    wHead.push(w);
  }
  // mappa di profondità: per ogni cella la superficie più avanti (triangoli della testa rivolti in avanti)
  const X0 = -0.1, Y0 = 1.52, C = 0.0015, GW = Math.round(0.2 / C), GH = Math.round(0.3 / C);
  const H = new Float32Array(GW * GH).fill(NaN);
  const idx = bodyPrim.getIndices()!.getArray()!;
  for (let t = 0; t < idx.length; t += 3) {
    const [A, B, Cc] = [P[idx[t]], P[idx[t + 1]], P[idx[t + 2]]];
    if ([idx[t], idx[t + 1], idx[t + 2]].some((i) => wHead[i] < 0.3 || P[i][2] < headZ)) continue;
    const nz = (B[0] - A[0]) * (Cc[1] - A[1]) - (B[1] - A[1]) * (Cc[0] - A[0]);
    if (nz <= 0) continue; // rivolto all'indietro
    const gx = (p: number[]) => (p[0] - X0) / C, gy = (p: number[]) => (p[1] - Y0) / C;
    const minX = Math.max(0, Math.floor(Math.min(gx(A), gx(B), gx(Cc)))), maxX = Math.min(GW - 1, Math.ceil(Math.max(gx(A), gx(B), gx(Cc))));
    const minY = Math.max(0, Math.floor(Math.min(gy(A), gy(B), gy(Cc)))), maxY = Math.min(GH - 1, Math.ceil(Math.max(gy(A), gy(B), gy(Cc))));
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const px = X0 + x * C, py = Y0 + y * C;
      const d = (B[1] - Cc[1]) * (A[0] - Cc[0]) + (Cc[0] - B[0]) * (A[1] - Cc[1]);
      const l1 = ((B[1] - Cc[1]) * (px - Cc[0]) + (Cc[0] - B[0]) * (py - Cc[1])) / d;
      const l2 = ((Cc[1] - A[1]) * (px - Cc[0]) + (A[0] - Cc[0]) * (py - Cc[1])) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
      const z = l1 * A[2] + l2 * B[2] + l3 * Cc[2], k = y * GW + x;
      if (!(H[k] >= z)) H[k] = z;
    }
  }
  // disco piatto: erosione/dilatazione (minimo/massimo dentro il disco), le celle vuote non contano
  const R = Math.round(0.02 / C), disk: [number, number][] = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R) disk.push([dx, dy]);
  const morph = (src: Float32Array, max: boolean) => {
    const out = new Float32Array(src.length).fill(NaN);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (Number.isNaN(src[y * GW + x])) continue;
      let v = max ? -Infinity : Infinity;
      for (const [dx, dy] of disk) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue;
        const s = src[yy * GW + xx];
        if (!Number.isNaN(s)) v = max ? Math.max(v, s) : Math.min(v, s);
      }
      out[y * GW + x] = v;
    }
    return out;
  };
  const blur = (src: Float32Array, sigma: number) => {
    const r = Math.ceil(sigma * 3), ker = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
    const pass = (a: Float32Array, horiz: boolean) => {
      const out = new Float32Array(a.length).fill(NaN);
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        if (Number.isNaN(a[y * GW + x])) continue;
        let s = 0, sw = 0;
        for (let i = -r; i <= r; i++) {
          const xx = horiz ? x + i : x, yy = horiz ? y : y + i;
          if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue;
          const v = a[yy * GW + xx];
          if (!Number.isNaN(v)) { s += v * ker[i + r]; sw += ker[i + r]; }
        }
        out[y * GW + x] = s / sw;
      }
      return out;
    };
    return pass(pass(src, true), false);
  };
  const opened = morph(morph(H, false), true);
  const closed = morph(morph(opened, true), false);
  const S = blur(closed, 0.006 / C);
  const sample = (x: number, y: number) => {
    const fx = (x - X0) / C, fy = (y - Y0) / C, x0 = Math.floor(fx), y0 = Math.floor(fy);
    let s = 0, sw = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const xx = x0 + dx, yy = y0 + dy;
      if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue;
      const v = S[yy * GW + xx];
      if (Number.isNaN(v)) continue;
      const w = (1 - Math.abs(fx - xx)) * (1 - Math.abs(fy - yy));
      s += v * w; sw += w;
    }
    return sw > 0.05 ? s / sw : NaN;
  };
  // zona del viso: dall'attaccatura dei capelli al mento, da tempia a tempia; sfuma verso il bordo
  const top = 1.775, chin = 1.575, cy = (top + chin) / 2, ry = (top - chin) / 2 + 0.01, rx = 0.068;
  const dist = (p: number[]) => Math.hypot(p[0] / rx, (p[1] - cy) / ry);
  const changed = new Set<number>();
  for (let i = 0; i < n; i++) {
    const p = P[i];
    if (wHead[i] < 0.3 || p[2] < headZ + 0.01) continue;
    const w = (1 - THREE.MathUtils.smoothstep(dist(p), 0.75, 1.1)) * Math.min(1, wHead[i] * 2);
    const z = sample(p[0], p[1]);
    if (w <= 0 || Number.isNaN(z)) continue;
    p[2] = p[2] * (1 - w) + z * w;
    pos.setElement(i, p);
    changed.add(i);
  }
  // occhi spianati a filo della pelle nuova
  const eyesPos = eyesPrim.getAttribute('POSITION')!;
  for (let i = 0; i < eyesPos.getCount(); i++) {
    const p = eyesPos.getElement(i, []);
    const z = sample(p[0], p[1]);
    if (!Number.isNaN(z) && p[2] > z - 0.02) { p[2] = z - 0.0008; eyesPos.setElement(i, p); }
  }
  // normali ricalcolate (saldate sulle cuciture) dove la forma è cambiata
  for (const prim of [bodyPrim, eyesPrim]) {
    const pa = prim.getAttribute('POSITION')!, na = prim.getAttribute('NORMAL')!, ix = prim.getIndices()!.getArray()!;
    const m = pa.getCount(), key = (p: number[]) => p.map((v) => Math.round(v * 5000)).join(',');
    const acc = new Map<string, THREE.Vector3>(), pts: number[][] = [];
    for (let i = 0; i < m; i++) pts.push(pa.getElement(i, []));
    const A = new THREE.Vector3(), B = new THREE.Vector3(), Cv = new THREE.Vector3();
    for (let t = 0; t < ix.length; t += 3) {
      A.fromArray(pts[ix[t]]); B.fromArray(pts[ix[t + 1]]); Cv.fromArray(pts[ix[t + 2]]);
      const fn = B.sub(A).cross(Cv.sub(A));
      for (let k = 0; k < 3; k++) { const kk = key(pts[ix[t + k]]); (acc.get(kk) ?? acc.set(kk, new THREE.Vector3()).get(kk)!).add(fn); }
    }
    for (let i = 0; i < m; i++) {
      if (prim === bodyPrim && !changed.has(i)) continue;
      if (prim === eyesPrim) { const z = sample(pts[i][0], pts[i][1]); if (Number.isNaN(z) || pts[i][2] < z - 0.002) continue; }
      na.setElement(i, acc.get(key(pts[i]))!.clone().normalize().toArray());
    }
  }
  const prof = [1.76, 1.72, 1.7, 1.68, 1.66, 1.64, 1.62, 1.6, 1.58].map((y) => sample(0, y).toFixed(3));
  console.log('viso liscio: vertici spostati', changed.size, 'profilo al centro', prof.join(' '));
}

// ---------- animazioni ----------
const src = await io.read('data/ual-animazioni.glb');
const rs = restOf(src), rt = restOf(doc);
const nodesByName = new Map(root.listNodes().map((n) => [n.getName(), n]));
const k = rt.get('pelvis')!.world.elements[13] / rs.get('DEF-hips')!.world.elements[13]; // rapporto delle altezze del bacino
for (const a of src.getRoot().listAnimations()) {
  if (!KEEP.includes(a.getName())) continue;
  const anim = doc.createAnimation(a.getName());
  for (const ch of a.listChannels()) {
    const sName = ch.getTargetNode()!.getName(), tName = BONES[sName];
    const path = ch.getTargetPath();
    const target = tName && nodesByName.get(tName);
    if (!target) continue;
    if (path === 'scale' || (path === 'translation' && sName !== 'DEF-hips')) continue;
    const smp = ch.getSampler()!;
    const input = smp.getInput()!, output = smp.getOutput()!;
    const n = output.getCount();
    const s = rs.get(sName)!, t = rt.get(tName)!;
    const out = new Float32Array(n * (path === 'rotation' ? 4 : 3));
    const e: number[] = [];
    if (path === 'rotation') {
      // stessa rotazione nel mondo rispetto alla posa di riposo: q_t = inv(Cp) * q_s * Cb
      const Cb = rotOf(s.world).invert().multiply(rotOf(t.world));
      const CpInv = rotOf(s.parentWorld).invert().multiply(rotOf(t.parentWorld)).invert();
      const q = new THREE.Quaternion();
      for (let i = 0; i < n; i++) {
        output.getElement(i, e);
        q.set(e[0], e[1], e[2], e[3]);
        q.premultiply(CpInv).multiply(Cb).normalize();
        out.set([q.x, q.y, q.z, q.w], i * 4);
      }
    } else {
      // bacino: posizione nel mondo scalata con l'altezza, riportata nello spazio del genitore nuovo
      const toT = t.parentWorld.clone().invert();
      const v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        output.getElement(i, e);
        v.set(e[0], e[1], e[2]).applyMatrix4(s.parentWorld).multiplyScalar(k).applyMatrix4(toT);
        out.set([v.x, v.y, v.z], i * 3);
      }
    }
    const inArr = new Float32Array(input.getCount());
    for (let i = 0; i < inArr.length; i++) inArr[i] = input.getScalar(i);
    const inAcc = doc.createAccessor().setType('SCALAR').setArray(inArr).setBuffer(buffer);
    const outAcc = doc.createAccessor().setType(path === 'rotation' ? 'VEC4' : 'VEC3').setArray(out).setBuffer(buffer);
    const sampler = doc.createAnimationSampler().setInput(inAcc).setOutput(outAcc).setInterpolation(smp.getInterpolation());
    anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(target).setTargetPath(path).setSampler(sampler));
  }
}

// ---------- pelle intonata alla foto (il volto lo proietta il gioco: src/player/face.ts) ----------
async function raw(input: string | Buffer) {
  const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}
const skinTex = await raw(join(texDir, 'T_Superhero_Male_Ligh.png'));
const photo = await raw('data/santiago-volto.jpg');
const mean = (img: { data: Buffer; w: number }, x0: number, y0: number, x1: number, y1: number) => {
  const m = [0, 0, 0]; let c = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * img.w + x) * 3; m[0] += img.data[i]; m[1] += img.data[i + 1]; m[2] += img.data[i + 2]; c++; }
  return m.map((v) => v / c);
};
// pelle: guance della foto contro guance della texture
const photoSkin = mean(photo, 60, 120, 90, 150);
const texSkin = mean(skinTex, 250, 430, 320, 470);
const gain = photoSkin.map((v, i) => v / texSkin[i]);
console.log('pelle foto', photoSkin.map(Math.round), 'guadagno', gain.map((g) => g.toFixed(2)));
const px = skinTex.data;
for (let i = 0; i < px.length; i += 3) {
  // la stoffa grigia dei boxer resta grigia
  const r = px[i], g = px[i + 1], b = px[i + 2];
  if (Math.max(r, g, b) - Math.min(r, g, b) < 14) continue;
  for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, px[i + c] * gain[c]);
}
copyFileSync('data/santiago-volto.jpg', 'public/assets/tex/santiago_volto.jpg');
const baked = await sharp(px, { raw: { width: skinTex.w, height: skinTex.h, channels: 3 } }).png().toBuffer();
const bodyMat = root.listMaterials().find((m) => m.getName() === 'MI_Superhero_Male')!;
bodyMat.getBaseColorTexture()!.setImage(baked).setMimeType('image/png').setURI('santiago_skin.png');
await sharp(baked).resize(1024).toFile('.downloads/santiago_skin_preview.png');

// ---------- texture: colore 1024, normal e roughness 512, tutto webp ----------
async function shrink(d: Document) {
  await d.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], slots: /baseColor/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], slots: /normal|metallicRoughness|occlusion/ }),
  );
}
await shrink(doc);
await doc.transform(resample(), dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write('public/assets/models/santiago.glb', doc);
console.log('animazioni:', root.listAnimations().map((a) => a.getName()).join(', '));

// ---------- capelli: tutti i modelli "Origin at 0" in un file, un nodo per stile ----------
const hairDoc = new Document();
const hairBuf = hairDoc.createBuffer();
const scene = hairDoc.createScene();
const texCache = new Map<string, Texture>();
// le capigliature femminili sono fatte per la testa della donna: si spostano su quella di Santiago
const female = restOf(await io.read(join(PACK, 'Base Characters/Godot - UE/Superhero_Female_FullBody.gltf')));
const headPos = (r: Rest) => new THREE.Vector3().setFromMatrixPosition(r.get('Head')!.world);
const toMale = new THREE.Matrix4().makeTranslation(headPos(rt).sub(headPos(female)));
for (const f of readdirSync(HAIRS).filter((f) => f.endsWith('.gltf'))) {
  // le texture dei capelli stanno in Hairstyles/Textures
  for (const uri of JSON.parse(readFileSync(join(HAIRS, f), 'utf8')).images?.map((i: { uri: string }) => i.uri) ?? []) {
    const dst = join(HAIRS, uri);
    if (existsSync(dst)) continue;
    const base = uri.replace('_png.png', '.png');
    const s = [join(PACK, 'Hairstyles/Textures/Normals Unity - Godot', base), join(PACK, 'Hairstyles/Textures', base)].find(existsSync);
    if (s) copyFileSync(s, dst);
  }
  const d = await io.read(join(HAIRS, f));
  const name = f.replace('.gltf', '');
  for (const srcNode of d.getRoot().listNodes()) {
    const srcMesh = srcNode.getMesh();
    if (!srcMesh) continue;
    // la trasformazione del nodo (alcuni file sono in centimetri e con l'asse Z in alto) va dentro ai vertici
    const m = new THREE.Matrix4().fromArray(srcNode.getWorldMatrix());
    if (/Female|Buns|Long/.test(name)) m.premultiply(toMale);
    for (const p of srcMesh.listPrimitives()) transformPrimitive(p, m.toArray() as any);
    const mesh = hairDoc.createMesh(name);
    for (const p of srcMesh.listPrimitives()) {
      const prim = hairDoc.createPrimitive();
      for (const sem of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'TANGENT']) {
        const acc = p.getAttribute(sem);
        if (acc) prim.setAttribute(sem, hairDoc.createAccessor().setType(acc.getType()).setArray(acc.getArray()!.slice()).setBuffer(hairBuf));
      }
      const idx = p.getIndices();
      if (idx) prim.setIndices(hairDoc.createAccessor().setType('SCALAR').setArray(idx.getArray()!.slice()).setBuffer(hairBuf));
      const sm = p.getMaterial();
      if (sm) {
        const mat = hairDoc.createMaterial(sm.getName()).setRoughnessFactor(sm.getRoughnessFactor()).setMetallicFactor(0)
          .setAlphaMode(sm.getAlphaMode()).setAlphaCutoff(sm.getAlphaCutoff()).setDoubleSided(true);
        for (const [get, set] of [['getBaseColorTexture', 'setBaseColorTexture'], ['getNormalTexture', 'setNormalTexture']] as const) {
          const t = sm[get]();
          if (!t) continue;
          const key = t.getURI() || t.getName();
          if (!texCache.has(key)) texCache.set(key, hairDoc.createTexture(key).setImage(t.getImage()!).setMimeType(t.getMimeType()).setURI(t.getURI()));
          mat[set](texCache.get(key)!);
        }
        prim.setMaterial(mat);
      }
      mesh.addPrimitive(prim);
    }
    scene.addChild(hairDoc.createNode(name).setMesh(mesh));
  }
}
await shrink(hairDoc);
await hairDoc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write('public/assets/models/hair.glb', hairDoc);
console.log('capelli:', scene.listChildren().map((n) => n.getName()).join(', '));
