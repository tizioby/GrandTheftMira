// Pezzi comuni per i personaggi da Universal Base Characters (Quaternius, CC0):
// lettura/scrittura glTF, matrici di riposo, animazioni della Universal Animation Library trasferite sulle ossa del corpo.
import { NodeIO, Document, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { readFileSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

export const PACK = process.argv[2] ?? '.downloads/ubc/x/Universal Base Characters[Standard]';
export const bodyDir = join(PACK, 'Base Characters/Godot - UE');
export const texDir = join(PACK, 'Base Characters/Textures');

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
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

/** le texture del pacchetto stanno in un'altra cartella: copiale accanto al glTF con i nomi che usa */
export function copyTextures(gltf: string) {
  for (const uri of JSON.parse(readFileSync(gltf, 'utf8')).images.map((i: { uri: string }) => i.uri) as string[]) {
    const dst = join(bodyDir, uri);
    if (existsSync(dst)) continue;
    const base = uri.replace('_png.png', '.png');
    const src = [join(texDir, 'Normals Unity - Godot', base), join(texDir, base)].find(existsSync);
    if (src) copyFileSync(src, dst);
  }
}

// ---------- matrici di riposo ----------
export type Rest = Map<string, { world: THREE.Matrix4; parentWorld: THREE.Matrix4 }>;
export function restOf(doc: Document): Rest {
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

/** copia le animazioni scelte di data/ual-animazioni.glb sulle ossa di doc */
export async function transferAnimations(doc: Document, keep: string[]) {
  const root = doc.getRoot(), buffer = root.listBuffers()[0];
  const src = await io.read('data/ual-animazioni.glb');
  const rs = restOf(src), rt = restOf(doc);
  const nodesByName = new Map(root.listNodes().map((n) => [n.getName(), n]));
  const k = rt.get('pelvis')!.world.elements[13] / rs.get('DEF-hips')!.world.elements[13]; // rapporto delle altezze del bacino
  for (const a of src.getRoot().listAnimations()) {
    if (!keep.includes(a.getName())) continue;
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
}

/** texture: colore 1024, normal e roughness 512, tutto webp */
export async function shrink(d: Document, color = 1024, other = 512) {
  await d.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [color, color], slots: /baseColor/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [other, other], slots: /normal|metallicRoughness|occlusion/ }),
  );
}
