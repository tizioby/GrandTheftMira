// Prepara il modello provvisorio di Santiago dal manichino della Universal Animation Library
// di Quaternius (CC0): tiene solo le animazioni usate e comprime con Meshopt.
// Uso: node tools/build-character.ts <file.gltf>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { mkdirSync } from 'node:fs';

const KEEP = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Swim_Fwd_Loop', 'Swim_Idle_Loop', 'Driving_Loop'];
const src = process.argv[2];
if (!src) throw new Error('indica il file .gltf');

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
for (const a of doc.getRoot().listAnimations()) if (!KEEP.includes(a.getName())) a.dispose();
await doc.transform(resample(), dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
mkdirSync('public/assets/models', { recursive: true });
await io.write('public/assets/models/santiago.glb', doc);
console.log('animazioni:', doc.getRoot().listAnimations().map((a) => a.getName()).join(', '));
