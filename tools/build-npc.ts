// Corpi dei passanti (uomo e donna) da Universal Base Characters (Quaternius, CC0), con il viso del modello e le stesse
// animazioni di Santiago. Il colore della pelle lo dà il gioco (texture chiara moltiplicata per un tono).
// Scrive public/assets/models/npc_m.glb e npc_f.glb.
// Uso: node tools/build-npc.ts [cartella del pacchetto Standard estratto]
import { prune, dedup, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bodyDir, texDir, io, copyTextures, restOf, transferAnimations, shrink } from './rig.ts';

const KEEP = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Driving_Loop', 'Sitting_Idle_Loop', 'Idle_Talking_Loop'];
const heads: Record<string, THREE.Vector3> = {};
for (const [sex, file, light] of [
  ['m', 'Superhero_Male_FullBody.gltf', 'T_Superhero_Male_Ligh.png'],
  ['f', 'Superhero_Female_FullBody.gltf', 'T_Superhero_Female_Light_BaseColor.png'],
] as const) {
  const path = join(bodyDir, file);
  copyTextures(path);
  const doc = await io.read(path);
  const root = doc.getRoot();
  await transferAnimations(doc, KEEP);
  // pelle chiara per tutti: il tono lo sceglie il gioco
  const body = root.listMaterials().find((m) => /Superhero/i.test(m.getName()))!;
  body.getBaseColorTexture()!.setImage(readFileSync(join(texDir, light))).setMimeType('image/png');
  heads[sex] = new THREE.Vector3().setFromMatrixPosition(restOf(doc).get('Head')!.world);
  await shrink(doc, 512, 256);
  await doc.transform(resample(), dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`public/assets/models/npc_${sex}.glb`, doc);
}
// i capelli (hair.glb) sono messi sulla testa dell'uomo: per la donna si spostano di questo
console.log('testa donna - testa uomo:', heads.f.clone().sub(heads.m).toArray().map((v) => +v.toFixed(4)));
