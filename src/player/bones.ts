// Pose fatte a mano sopra le animazioni (mani alzate, braccio che mira).
import * as THREE from 'three';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();

/** gira un osso perché punti (verso il figlio) nella direzione data, nello spazio del mondo */
export function pointBone(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3, weight = 1) {
  bone.updateWorldMatrix(true, true);
  const cur = child.getWorldPosition(v2).sub(bone.getWorldPosition(v1)).normalize();
  q3.setFromUnitVectors(cur, v1.copy(dir).normalize());
  const world = bone.getWorldQuaternion(q1);
  const parent = bone.parent!.getWorldQuaternion(q2).invert();
  const target = parent.multiply(q3.multiply(world));
  bone.quaternion.slerp(target, weight);
  bone.updateWorldMatrix(false, true);
}
