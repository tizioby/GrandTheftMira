// Livrea della polizia (inventata): barra dei lampeggianti sul tetto e fasce sulle fiancate.
// Materiali condivisi da tutte le pattuglie: lampeggiano insieme, senza luci vere (costerebbero troppo sull'iPhone).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { carBody, type CarModel } from './models';

const lens = () => new THREE.MeshBasicMaterial({ color: 0x10244f, toneMapped: false });
const LEFT = lens(), RIGHT = lens(), OFF = lens();
let decal: THREE.MeshStandardMaterial | null = null;
function decalMat() {
  if (decal) return decal;
  const c = document.createElement('canvas'); c.width = 512; c.height = 80;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f2f4f7'; g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#14161a'; g.fillRect(0, 64, 512, 16); // nero della barra sul tetto
  g.fillStyle = '#1b4f9c'; g.font = '900 50px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('P O L I Z I A', 256, 35);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (decal = new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 }));
}

/** fa lampeggiare tutte le barre accese (t in secondi) */
export function flashLights(t: number) {
  const k = (t * 1.9) % 1, quick = (t * 11) % 1 < 0.6;
  LEFT.color.set(k < 0.5 && quick ? 0x5aa0ff : 0x10244f);
  RIGHT.color.set(k >= 0.5 && quick ? 0x5aa0ff : 0x10244f);
}

const barGeo = new THREE.BoxGeometry(1.15, 0.05, 0.26), lensGeo = new THREE.BoxGeometry(0.48, 0.11, 0.22);

const kitGeos = new Map<string, THREE.BufferGeometry>();

export class PoliceKit {
  readonly root = new THREE.Group();
  private l: THREE.Mesh; private r: THREE.Mesh;
  constructor(mo: CarModel) {
    const geo = carBody(mo);
    geo.computeBoundingBox();
    const top = geo.boundingBox!.max.y, front = mo.windshield[1];
    const z = mo.L / 2 - (mo.rear[0] ? (front + Math.min(mo.rear[0], front + 1.6)) / 2 : front + 0.6);
    // barra e scritte in un disegno solo: la barra usa la striscia nera in fondo alla texture
    const bar = barGeo.clone().translate(0, top + 0.02, z), uv = bar.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.06);
    const parts: THREE.BufferGeometry[] = [bar];
    this.l = new THREE.Mesh(lensGeo, OFF); this.l.position.set(0.31, top + 0.09, z);
    this.r = new THREE.Mesh(lensGeo, OFF); this.r.position.set(-0.31, top + 0.09, z);
    this.root.add(this.l, this.r);
    const len = Math.min(2.2, mo.axles[1] - mo.axles[0] - mo.r * 2 - 0.3), mid = mo.L / 2 - (mo.axles[0] + mo.axles[1]) / 2;
    for (const s of [1, -1]) {
      const m = new THREE.PlaneGeometry(len, 0.24), q = m.attributes.uv;
      for (let i = 0; i < q.count; i++) q.setY(i, 0.2 + q.getY(i) * 0.8);
      parts.push(m.rotateY((s * Math.PI) / 2).translate(s * (mo.W / 2 + 0.012), mo.r * 2 + 0.06, mid));
    }
    let g = kitGeos.get(mo.id);
    if (!g) kitGeos.set(mo.id, (g = mergeGeometries(parts)!));
    this.root.add(new THREE.Mesh(g, decalMat()));
  }
  set on(v: boolean) { this.l.material = v ? LEFT : OFF; this.r.material = v ? RIGHT : OFF; }
}
