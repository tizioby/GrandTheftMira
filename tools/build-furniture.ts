// Mobili per gli interni dal Furniture Kit di Kenney (CC0, https://kenney.nl/assets/furniture-kit, zip estratto in
// .downloads/kenney-furniture/x/, non versionato): prende i modelli che servono, li porta in metri (×2,1),
// li centra (base a terra, centro in pianta) e li mette tutti in public/assets/models/furniture.glb,
// un nodo per mobile col suo nome. Materiali a tinta unita resi PBR (il pacchetto li ha senza luce).
import { Document } from '@gltf-transform/core';
import { KHRMaterialsUnlit } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt, flatten, copyToDocument, transformMesh, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { getBounds } from '@gltf-transform/core';
import { io } from './rig.ts';
import * as THREE from 'three';

const SRC = '.downloads/kenney-furniture/x/Models/GLTF format';
const OUT = 'public/assets/models/furniture.glb';
const SCALE = 2.1;
export const FURNITURE = [
  // cucina e casa
  'kitchenFridge', 'kitchenCabinet', 'kitchenCabinetDrawer', 'kitchenCabinetUpper', 'kitchenSink', 'kitchenStove', 'kitchenMicrowave',
  'kitchenCoffeeMachine', 'toaster', 'bedDouble', 'sideTableDrawers', 'lampRoundTable', 'loungeSofa', 'loungeChair', 'tableCoffee',
  'cabinetTelevision', 'televisionModern', 'table', 'chair', 'chairCushion', 'rugRectangle', 'rugRound', 'pottedPlant', 'plantSmall1',
  'plantSmall2', 'bookcaseOpen', 'bookcaseClosedWide', 'books', 'coatRackStanding', 'lampRoundFloor', 'lampSquareCeiling', 'ceilingFan',
  'radio', 'trashcan', 'cardboardBoxClosed', 'cardboardBoxOpen', 'laptop',
  // bar, ristorante, negozi
  'kitchenBar', 'kitchenBarEnd', 'stoolBar', 'tableRound', 'tableCloth', 'chairModernCushion', 'bathroomMirror', 'chairDesk', 'desk',
  'computerScreen', 'speaker', 'washer',
  // varietà tra un negozio e l'altro
  'kitchenFridgeLarge', 'stoolBarSquare', 'loungeDesignSofa', 'loungeDesignChair', 'loungeSofaLong', 'benchCushion', 'bookcaseOpenLow', 'bookcaseClosedDoors',
  'tableGlass', 'tableCrossCloth', 'chairRounded', 'chairModernFrameCushion', 'rugRounded', 'rugSquare', 'lampSquareFloor', 'speakerSmall', 'plantSmall3',
  'sideTable', 'televisionVintage', 'lampWall', 'kitchenBlender', 'tableCoffeeGlass', 'kitchenStoveElectric', 'hoodModern',
];

const out = new Document();
out.createBuffer();
const scene = out.createScene('mobili');
for (const name of FURNITURE) {
  const src = await io.read(`${SRC}/${name}.glb`);
  src.getRoot().listExtensionsUsed().forEach((e) => { if (e.extensionName === KHRMaterialsUnlit.EXTENSION_NAME) e.dispose(); });
  await src.transform(flatten());
  const b = getBounds(src.getRoot().listScenes()[0]);
  const cx = ((b.min[0] + b.max[0]) / 2), cz = ((b.min[2] + b.max[2]) / 2), y0 = b.min[1];
  // ogni mesh nelle sue coordinate di mondo, poi portata in metri e centrata
  const m = new THREE.Matrix4().makeScale(SCALE, SCALE, SCALE).multiply(new THREE.Matrix4().makeTranslation(-cx, -y0, -cz));
  // mesh usata da più nodi (cuscini, cassetti...): ognuno la sua copia, fatta prima di spostare qualcosa
  const done = new Set<unknown>();
  for (const node of src.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    if (done.has(mesh)) node.setMesh(mesh.clone());
    done.add(mesh);
  }
  for (const node of src.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    // i modelli Kenney tengono i vertici di tutte le parti in un solo blocco: ogni parte il suo
    mesh.listPrimitives().forEach((p, i) => {
      const q = p.clone();
      for (const sem of q.listSemantics()) q.setAttribute(sem, q.getAttribute(sem)!.clone());
      const idx = q.getIndices(); if (idx) q.setIndices(idx.clone());
      mesh!.removePrimitive(p); mesh!.addPrimitive(q); void i;
    });
    const w = m.clone().multiply(new THREE.Matrix4().fromArray(node.getWorldMatrix()));
    transformMesh(mesh, w.elements as any);
    node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  for (const mat of src.getRoot().listMaterials()) {
    mat.setRoughnessFactor(/metal/i.test(mat.getName()) ? 0.35 : /glass/i.test(mat.getName()) ? 0.05 : 0.7);
    mat.setMetallicFactor(/metal/i.test(mat.getName()) ? 0.7 : 0);
  }
  const map = copyToDocument(out, src, src.getRoot().listNodes().filter((n) => n.getMesh()));
  const group = out.createNode(name);
  for (const n of map.values()) if (n.propertyType === 'Node') group.addChild(n as any);
  scene.addChild(group);
}
await out.transform(unpartition(), dedup(), weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(OUT, out);
console.log('scritto', OUT, FURNITURE.length, 'mobili');
