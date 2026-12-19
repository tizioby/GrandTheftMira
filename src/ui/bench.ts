// Prova automatica (solo col server di sviluppo): scena congelata, spegne una cosa alla volta e misura quanto scende il
// tempo per fotogramma. Parte da sola la prima volta che un altro dispositivo (il telefono) apre il gioco, o con ?bench.
// Numeri in .prof/log.jsonl, un invio per prova: se si interrompe, quelli fatti restano.
import * as THREE from 'three';

/** da cambiare quando si vuole rifare la prova su ogni dispositivo */
const VERSION = '3';
const KEY = 'gtm-bench';
const q = new URLSearchParams(location.search);
/** indirizzo dedicato (/prova): Safari completa gli indirizzi già visitati e perde i parametri */
export const benchWanted = () => q.has('bench') || location.pathname.endsWith('/prova') || (!['localhost', '127.0.0.1'].includes(location.hostname) && !q.has('gioca') && !q.has('prof') && localStorage.getItem(KEY) !== VERSION);

export interface BenchParts {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; hud: HTMLElement;
  people: THREE.Object3D; props: THREE.Object3D; cars: THREE.Object3D; city: THREE.Object3D; santiago: THREE.Object3D; sky: THREE.Mesh; sun: THREE.DirectionalLight;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runBench(p: BenchParts) {
  const aa = !q.has('noaa');
  const box = document.createElement('pre'); box.className = 'prof'; box.style.fontSize = '15px'; document.body.appendChild(box);
  // velo trasparente: si può toccare lo schermo (per non farlo spegnere) senza muovere il gioco
  const veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;z-index:399;touch-action:none'; document.body.appendChild(veil);
  for (const e of ['pointerdown', 'touchstart']) veil.addEventListener(e, (ev) => ev.stopPropagation());
  const { renderer, scene, sun } = p;
  const px = renderer.getPixelRatio(), shadows = sun.castShadow;
  const size = (r: number) => { renderer.setPixelRatio(r); renderer.setSize(innerWidth, innerHeight, false); };
  type Off = () => void;
  const hide = (...o: THREE.Object3D[]) => (): Off => { for (const x of o) x.visible = false; return () => { for (const x of o) x.visible = true; }; };
  const meshes = (root: THREE.Object3D, ok: (m: THREE.Material) => boolean) => {
    const out: THREE.Mesh[] = [];
    root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !Array.isArray(m.material) && ok(m.material)) out.push(m); });
    return out;
  };
  const swap = (list: THREE.Mesh[], make: (m: THREE.Material) => THREE.Material) => (): Off => {
    const old = list.map((m) => m.material as THREE.Material), cache = new Map<THREE.Material, THREE.Material>();
    list.forEach((m, i) => { let n = cache.get(old[i]); if (!n) cache.set(old[i], (n = make(old[i]))); m.material = n; });
    return () => { list.forEach((m, i) => (m.material = old[i])); cache.forEach((m) => m.dispose()); };
  };
  const ground = meshes(p.city, (m) => m.customProgramCacheKey() === 'suolo');
  const leaves = meshes(p.props, (m) => m.alphaTest > 0);
  const std = meshes(p.city, (m) => (m as THREE.MeshStandardMaterial).isMeshStandardMaterial && m.customProgramCacheKey() !== 'suolo');
  const lambert = (m: THREE.Material) => { const s = m as THREE.MeshStandardMaterial; return new THREE.MeshLambertMaterial({ map: s.map, color: s.color, vertexColors: s.vertexColors, side: s.side }); };
  const sky = (p.sky.material as THREE.ShaderMaterial).uniforms.clouds;
  const nothing = (): Off => () => {};
  const all: [string, () => Off][] = [
    ['tutto 1', nothing],
    ['senza sfocature interfaccia', () => { const s = document.createElement('style'); s.textContent = '*{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'; document.head.appendChild(s); return () => s.remove(); }],
    ['senza interfaccia', () => { p.hud.style.display = 'none'; return () => { p.hud.style.display = ''; }; }],
    ['senza nuvole', () => { const v = sky.value; sky.value = 0; return () => { sky.value = v; }; }],
    ['senza foglie', hide(...leaves)],
    ['suolo semplice', swap(ground, () => new THREE.MeshLambertMaterial({ color: 0x5a6a3a }))],
    ['tutto 2', nothing],
    ['città semplice', swap(std, lambert)],
    ['mappa ombre ferma', () => { renderer.shadowMap.autoUpdate = false; return () => { renderer.shadowMap.autoUpdate = true; }; }],
    ['senza ombre', () => { sun.castShadow = false; return () => { sun.castShadow = shadows; }; }],
    ['senza riflessi ambiente', () => { const e = scene.environment; scene.environment = null; return () => { scene.environment = e; }; }],
    ['senza passanti', hide(p.people)],
    ['senza decorazioni', hide(p.props)],
    ['senza auto', hide(p.cars)],
    ['senza città', hide(p.city)],
    ['metà pixel', () => { size(px * Math.SQRT1_2); return () => size(px); }],
    ['un quarto dei pixel', () => { size(px / 2); return () => size(px); }],
    ['materiali minimi', () => { const o = scene.overrideMaterial; scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0x888888 }); return () => { scene.overrideMaterial = o; }; }],
    ['niente 3D', hide(p.people, p.props, p.cars, p.city, p.santiago, p.sky)],
    ['niente 3D né interfaccia', () => { const a = hide(p.people, p.props, p.cars, p.city, p.santiago, p.sky)(); p.hud.style.display = 'none'; return () => { a(); p.hud.style.display = ''; }; }],
    ['tutto 3', nothing],
  ];
  const tests: typeof all = aa ? all : [['senza antialias', nothing]];
  const send = (o: object) => fetch(import.meta.env.BASE_URL + '__prof', { method: 'POST', body: JSON.stringify(o) }).catch(() => {});
  for (const [i, [name, on]] of tests.entries()) {
    box.textContent = `Prova automatica ${aa ? i + 1 : all.length + 1} di ${all.length + 1}\ntocca lo schermo ogni tanto, così non si spegne`;
    const off = on();
    await wait(600); // shader ricompilati e assestamento
    let t: number[] = [];
    // una pausa lunga (schermo spento, altra app) rovina la misura: si ripete
    for (let k = 0; k < 20; k++) {
      t = [];
      await new Promise<void>((done) => {
        let last = 0; const end = performance.now() + 1300;
        const f = () => { const now = performance.now(); if (last) t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else done(); };
        requestAnimationFrame(f);
      });
      if (t.length > 5 && Math.max(...t) < 400) break;
    }
    const avg = t.reduce((a, b) => a + b, 0) / t.length;
    t.sort((a, b) => a - b);
    const info = renderer.info.render;
    await send({ bench: name, ms: +avg.toFixed(2), p95: Math.round(t[Math.floor(t.length * 0.95)]), n: t.length, draw: info.calls, tri: info.triangles, px, w: innerWidth, h: innerHeight });
    off();
  }
  if (aa) { q.delete('bench'); location.search = `?bench&noaa`; return; }
  localStorage.setItem(KEY, VERSION);
  await send({ bench: 'FINE' });
  veil.remove();
  box.textContent = 'Prova finita! Ora puoi giocare.';
  await wait(1500);
  location.href = '/?gioca';
}
