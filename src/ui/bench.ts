// Prova automatica (solo col server di sviluppo, ?bench nell'indirizzo): scena ferma, spegne una cosa alla volta e misura
// quanto scende il tempo per fotogramma. Dice quanto pesa ogni elemento sul telefono vero. Numeri in .prof/log.jsonl.
import * as THREE from 'three';

export interface BenchParts {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene;
  people: THREE.Object3D; props: THREE.Object3D; cars: THREE.Object3D; city: THREE.Object3D; santiago: THREE.Object3D; sky: THREE.Object3D; sun: THREE.DirectionalLight;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runBench(p: BenchParts) {
  const q = new URLSearchParams(location.search), aa = !q.has('noaa');
  const box = document.createElement('pre'); box.className = 'prof'; document.body.appendChild(box);
  const px = p.renderer.getPixelRatio(), shadows = p.sun.castShadow;
  const size = (r: number) => { p.renderer.setPixelRatio(r); p.renderer.setSize(innerWidth, innerHeight, false); };
  const hide = (...o: THREE.Object3D[]) => () => { for (const x of o) x.visible = false; return () => { for (const x of o) x.visible = true; }; };
  type Test = [string, () => () => void];
  const all: Test[] = [
    ['tutto', () => () => {}],
    ['senza passanti', hide(p.people)],
    ['senza decorazioni', hide(p.props)],
    ['senza auto', hide(p.cars)],
    ['senza città', hide(p.city)],
    ['senza cielo', hide(p.sky)],
    ['senza ombre', () => { p.sun.castShadow = false; return () => { p.sun.castShadow = shadows; }; }],
    ['metà pixel', () => { size(px * Math.SQRT1_2); return () => size(px); }],
    ['un quarto dei pixel', () => { size(px / 2); return () => size(px); }],
    ['solo cielo', hide(p.people, p.props, p.cars, p.city, p.santiago)],
    ['tutto (di nuovo)', () => () => {}],
  ];
  const tests = aa ? all : all.slice(0, 1);
  const res: Record<string, Record<string, number>> = {};
  for (const [i, [name, on]] of tests.entries()) {
    box.textContent = `Prova ${aa ? i + 1 : 12}/12: ${name}\nNon toccare lo schermo`;
    const off = on();
    await wait(1200); // shader ricompilati e assestamento
    const t: number[] = [];
    await new Promise<void>((done) => {
      let last = 0; const end = performance.now() + 2500;
      const f = (now: number) => { if (last) t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else done(); };
      requestAnimationFrame(f);
    });
    const avg = t.reduce((a, b) => a + b, 0) / t.length;
    t.sort((a, b) => a - b);
    const info = p.renderer.info.render;
    res[name] = { ms: +avg.toFixed(2), mediana: +t[t.length >> 1].toFixed(2), draw: info.calls, tri: info.triangles };
    off();
  }
  await fetch(import.meta.env.BASE_URL + '__prof', { method: 'POST', body: JSON.stringify({ bench: res, aa, px, w: innerWidth, h: innerHeight, ua: navigator.userAgent }) }).catch(() => {});
  if (aa) { q.set('noaa', ''); location.search = q.toString(); } else box.textContent = 'Prova finita, grazie!';
}
