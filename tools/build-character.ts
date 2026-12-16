// Costruisce Santiago dal corpo "Superhero Male" di Universal Base Characters (Quaternius, CC0):
// - trasferisce le animazioni della Universal Animation Library (data/ual-animazioni.glb) sulle ossa del corpo
// - stampa il volto dalla foto (data/santiago-volto.jpg) sulla texture della faccia e intona la pelle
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

// punti del volto: occhi e punta del naso, nella foto (pixel dell'originale) e nella texture del corpo (2048 px)
const PHOTO_PTS = [[76, 94], [162, 100], [113, 158]];
const TEX_PTS = [[282, 365], [480, 365], [380, 478]];
const FACE_ELLIPSE = { cx: 381, cy: 440, rx: 215, ry: 290 }; // zona della texture coperta dalla foto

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

// ---------- volto dalla foto ----------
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
// trasformazione affine texture → foto dai tre punti
function affine(from: number[][], to: number[][]) {
  const [[x1, y1], [x2, y2], [x3, y3]] = from;
  const m = new THREE.Matrix3().set(x1, y1, 1, x2, y2, 1, x3, y3, 1).invert();
  const solve = (vals: number[]) => new THREE.Vector3(...vals).applyMatrix3(m);
  return { a: solve(to.map((p) => p[0])), b: solve(to.map((p) => p[1])) };
}
const A = affine(TEX_PTS, PHOTO_PTS);
const sample = (x: number, y: number, out: number[]) => {
  x = Math.max(0, Math.min(photo.w - 1.001, x)); y = Math.max(0, Math.min(photo.h - 1.001, y));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  for (let c = 0; c < 3; c++) {
    const p = (xx: number, yy: number) => photo.data[(yy * photo.w + xx) * 3 + c];
    out[c] = (p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx) * (1 - fy) + (p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx) * fy;
  }
};
const col = [0, 0, 0];
const { cx, cy, rx, ry } = FACE_ELLIPSE;
for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
  const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
  if (d >= 1) continue;
  const w = 1 - THREE.MathUtils.smoothstep(d, 0.72, 1);
  const sx = A.a.x * x + A.a.y * y + A.a.z, sy = A.b.x * x + A.b.y * y + A.b.z;
  sample(sx, sy, col);
  const i = (y * skinTex.w + x) * 3;
  for (let c = 0; c < 3; c++) px[i + c] = px[i + c] * (1 - w) + col[c] * w;
}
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
