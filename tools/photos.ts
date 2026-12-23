// Foto per il telefono (concessionaria e immobiliare), scattate nel gioco vero: serve `npm run dev` acceso.
// node tools/photos.ts [auto|case]  →  public/assets/tex/telefono-auto.webp e telefono-case.webp (caselle da 320×180)
import { chromium } from 'playwright';
import sharp from 'sharp';
import { ESTATES } from '../src/world/estate.ts';

const W = 320, H = 180, what = process.argv[2];
const br = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const pg = await br.newPage({ viewport: { width: 960, height: 540 } });
await pg.addInitScript(() => localStorage.setItem('gtm-ora', '10'));
await pg.goto('http://localhost:5173/?gioca');
await pg.waitForFunction(() => (window as any).__gtm?.frames > 20, null, { timeout: 90000 });
const sheet = async (shots: string[], cols: number, name: string) => {
  const rows = Math.ceil(shots.length / cols), put = await Promise.all(shots.map(async (s, i) => ({ input: await sharp(Buffer.from(s.split(',')[1], 'base64')).resize(W, H).toBuffer(), left: (i % cols) * W, top: Math.floor(i / cols) * H })));
  await sharp({ create: { width: cols * W, height: rows * H, channels: 3, background: '#2b2c33' } }).composite(put).webp({ quality: 76 }).toFile(`public/assets/tex/${name}.webp`);
};
if (what !== 'case') {
  const shots = await pg.evaluate(async () => {
    const { PARKED, EXCLUSIVE } = await import('/src/vehicle/models.ts' as string), { shownPaint } = await import('/src/vehicle/prices.ts' as string), g = (window as any).__gtm.three, out: string[] = [];
    for (const m of [...PARKED, ...EXCLUSIVE]) { const c = document.createElement('canvas'); c.width = 640; c.height = 360; g.carPhoto.shoot(g.renderer, m, shownPaint(m), c); out.push(c.toDataURL('image/png')); await new Promise((r) => setTimeout(r, 30)); }
    return out;
  });
  await sheet(shots, 4, 'telefono-auto');
}
if (what !== 'auto') {
  // da dove si fotografa: distanza dalla porta, spostamento di lato, altezza
  const FROM: Record<string, [number, number, number]> = { dimora: [21, 7, 3.4], garage: [10, 4, 2.6], casa: [15, 6, 3], attivita: [11, 4, 2.6] };
  // eccezioni: alberi o fontane davanti
  const OWN: Record<string, [number, number, number]> = { taglio: [10, -3, 2.6], lanza: [21, 2, 3.4], swift: [21, 2, 3.4] };
  const shots: string[] = [];
  for (const e of ESTATES) {
    await pg.evaluate(([x, z]) => { const t = (window as any).__gtm.three; t.santiago.place(x, z, 0); }, [e.x, e.z]);
    await pg.waitForTimeout(400);
    await pg.waitForFunction(() => !(window as any).__gtm.three.world.pending, null, { timeout: 90000, polling: 200 });
    await pg.waitForTimeout(1500);
    shots.push(await pg.evaluate(([x, z, h, D, S, Y]) => {
      const t = (window as any).__gtm.three, d = [...t.world.chunks].flatMap((c: any) => c.shops).find((s: any) => Math.hypot(s.x - x, s.z - z) < 4), cam = t.camera, c = document.createElement('canvas');
      c.width = 960; c.height = 540; t.santiago.root.visible = false;
      cam.position.set(d.x + d.nx * D + d.nz * S, Y, d.z + d.nz * D - d.nx * S); cam.lookAt(d.x, Math.min(h * 0.42, 4), d.z);
      cam.updateMatrixWorld(); t.renderer.render(t.scene, cam); c.getContext('2d')!.drawImage(t.renderer.domElement, 0, 0, 960, 540);
      t.santiago.root.visible = true;
      return c.toDataURL('image/png');
    }, [e.x, e.z, e.b.h, ...(OWN[e.id] ?? FROM[e.t])]));
  }
  await sheet(shots, 3, 'telefono-case');
}
await br.close();
