// Foto di un'auto per la concessionaria del telefono: si disegna in un angolo dello schermo prima del fotogramma vero, e si copia.
import * as THREE from 'three';
import { Car, WheelPool } from './car';
import type { CarModel } from './models';

export class CarPhoto {
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(24, 16 / 9, 0.1, 60);
  private pool = new WheelPool();
  constructor(env: THREE.Texture | null) {
    const S = this.scene;
    S.background = new THREE.Color(0x34363e); S.environment = env; S.environmentIntensity = 0.7;
    S.add(new THREE.HemisphereLight(0xf4f6ff, 0x4a4650, 1.5), this.pool.root);
    const l = new THREE.DirectionalLight(0xffffff, 2.4); l.position.set(3, 6, 4); S.add(l);
    const g = new THREE.Mesh(new THREE.CircleGeometry(30, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x55575f, roughness: 0.8 })); S.add(g);
    // ombra finta sotto l'auto
    const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d')!, r = q.createRadialGradient(32, 32, 8, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = r; q.fillRect(0, 0, 64, 64);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); s.position.y = 0.01; S.add(s);
  }
  shoot(R: THREE.WebGLRenderer, m: CarModel, paint: number, out: HTMLCanvasElement) {
    const car = new Car(m, paint), k = R.getPixelRatio(), w = Math.min(out.width, R.domElement.width), h = Math.min(Math.round((w * 9) / 16), R.domElement.height);
    this.scene.add(car.root); car.place(0, 0, 0);
    this.pool.begin(); car.drawWheels(this.pool); this.pool.end();
    const d = m.L * 1.62 + 1.3;
    this.cam.position.set(Math.sin(0.62) * d, 1.75, Math.cos(0.62) * d); this.cam.lookAt(0, m.L > 5 ? 0.9 : 0.68, 0);
    R.setViewport(0, 0, w / k, h / k); R.setScissor(0, 0, w / k, h / k); R.setScissorTest(true);
    R.render(this.scene, this.cam);
    out.getContext('2d')!.drawImage(R.domElement, 0, R.domElement.height - h, w, h, 0, 0, out.width, out.height);
    R.setScissorTest(false); R.setViewport(0, 0, R.domElement.width / k, R.domElement.height / k);
    car.dispose();
  }
}
