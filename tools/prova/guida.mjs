// Misura come guidano gli altri, simulando in fretta (senza disegnare). node tools/prova/guida.mjs traffico|polizia|gara [min=3] [stelle=3] [v=26] [bravo=0.9]
// traffico: auto ferme contro qualcosa, urti al minuto. polizia: fuga su strade vere a `v` m/s. gara: "Riviera di notte" con un pilota bravo `bravo` (1 = limite dell'auto)
import { start, opzioni } from './base.mjs';
const [modo, ...r] = process.argv.slice(2), A = opzioni(r), { br, pg } = await start({ w: 480, h: 270 });
const POSTI = [[28, 6], [503, -80], [1185, 620], [-500, -100], [1500, -900], [2990, -1680]];
const FUGHE = [[[28, 0], [1191, 629]], [[503, -84], [2990, -1680]], [[1191, 629], [-900, 0]]];
pg.setDefaultTimeout(0); // fps=60 di norma: a 30 la guida e' un po' diversa
await pg.evaluate((HZ) => {
  const t = __gtm.three; t.renderer.setAnimationLoop(null);
  /** un pezzo di simulazione: costruisce la città e lascia respirare la pagina ogni tanto */
  window.sim = async (sec, passo) => { const dt = 1 / HZ; for (let i = 0; i < sec * HZ; i++) { if (passo(dt, i * dt) === false) return i * dt; if (i % 10 === 9) await new Promise((f) => { const c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); }); } return sec; };
  window.citta = async (x, z) => { for (let i = 0; i < 400; i++) { t.world.update(x, z, 300, 30); if (i > 5 && !t.world.pending) return; await new Promise((f) => setTimeout(f, 5)); } };
}, +(A.fps ?? 60));
try {
  if (modo === 'traffico') {
    const tot = { min: 0, fermi: 0, urti: 0, spariti: 0 }, dove = {};
    for (const [x, z] of POSTI) {
      const q = await pg.evaluate(async ([x, z, S]) => {
        const t = __gtm.three, V = t.vehicles; await citta(x, z);
        for (const c of [...V.cars]) V.remove(c);
        const o = { min: 0, fermi: 0, urti: 0, spariti: 0, punti: {} }, fermo = new Map();
        const rm = V.remove.bind(V); V.remove = (c) => { if ((fermo.get(c) ?? 0) > 5) o.spariti++; rm(c); };
        await sim(S, (dt) => {
          const prima = new Map(V.cars.map((c) => [c, c.hits]));
          V.update(dt, x, z, null, []);
          for (const c of V.cars) if (V.isTraffic(c)) {
            o.min += dt / 60; if (c.hits - (prima.get(c) ?? c.hits) > 1) o.urti++;
            const f = Math.abs(c.speed) < 0.6 ? (fermo.get(c) ?? 0) + dt : 0; fermo.set(c, f);
            if (f > 4) { o.fermi += dt; const k = Math.round(c.pos.x / 4) * 4 + ',' + Math.round(c.pos.z / 4) * 4; o.punti[k] = (o.punti[k] ?? 0) + dt; }
          }
        });
        V.remove = rm; return o;
      }, [x, z, +(A.min ?? 1.5) * 60]);
      for (const k in tot) tot[k] += q[k]; Object.assign(dove, q.punti);
      console.log(`${x},${z}: auto-minuti ${q.min.toFixed(1)}, ferme ${(q.fermi / q.min / 0.6).toFixed(1)}%, urti/min ${(q.urti / q.min).toFixed(2)}, sparite ${q.spariti}`);
    }
    console.log(`TOTALE ferme ${(tot.fermi / tot.min / 0.6).toFixed(1)}%, urti/min ${(tot.urti / tot.min).toFixed(2)}, sparite ${tot.spariti}`);
    console.log('punti peggiori', Object.entries(dove).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, s]) => `${k} (${Math.round(s)}s)`).join(' '));
  } else if (modo === 'polizia') {
    for (const [a, b] of FUGHE) {
      await pg.evaluate(([x, z]) => citta(x, z), a);
      console.log(a.join() + ' → ' + b.join(), JSON.stringify(await pg.evaluate(async ([a, b, S, stelle, vmax]) => {
        const t = __gtm.three, V = t.vehicles, P = t.police, R = await import('/src/vehicle/racer.ts'), W = await import('/src/world/route.ts'), C = await import('/src/vehicle/car.ts'), M = await import('/src/vehicle/models.ts'), K = await import('/src/world/collide.ts');
        t.renderer.setAnimationLoop(null);
        const p = (await W.findDrive({ x: a[0], z: a[1] }, { x: b[0], z: b[1] })).p.map(([x, z]) => ({ x, z })), L = new R.Line(R.smooth(p)), g = L.point(3, 1.4);
        P.reset(); for (const c of [...V.cars]) V.remove(c);
        const c = V.add(new C.Car(M.MODELS[0], 0x336699)); c.place(g.x, g.z, g.h); const pilot = new R.Racer(c, L, 1.4), base = P.s;
        const o = { sec: 0, vicine: 0, viste: 0, seminata: 0, urtiPol: 0, tampona: 0, fermePol: 0, perPol: 0, comparse: [], contro: {}, bloccate: {}, nel: [] }; let was = 0, nota = new Set();
        const sh = c.shove.bind(c); c.shove = (...q) => { o.tampona++; sh(...q); };
        o.sec = await sim(S, (dt, s) => {
          t.world.update(c.pos.x, c.pos.z, 300, 12); t.camera.position.set(c.pos.x - Math.sin(c.heading) * 7, 3, c.pos.z - Math.cos(c.heading) * 7); t.camera.lookAt(c.pos); t.camera.updateMatrixWorld();
          pilot.step(dt, V, vmax, false); if (pilot.done) return false;
          const pr = new Map(P.units.map((u) => [u, u.car.hits]));
          if (s > 3 && !P.stars && was < 1) { P.raise(stelle, c.pos.x, c.pos.z); was = 1; }
          P.update(dt, { ...base, pos: c.pos, speed: Math.abs(c.speed), car: c, inside: null, off: false, armed: false, swimming: false, outfit: 'x', camera: t.camera, low: false });
          t.people.update(dt, c.pos.x, c.pos.z, null); V.update(dt, c.pos.x, c.pos.z, c, []);
          if (was && !P.stars) { o.seminata ||= Math.round(s); return false; }
          const m = Math.floor(s / 30), b = (o.nel[m] ??= [0, 0, 0]); b[0] += dt; if (P.seen) b[1] += dt; b[2] = o.tampona;
          let v = 99; for (const u of P.units) { if (!nota.has(u)) { nota.add(u); o.comparse.push(Math.round(Math.hypot(u.car.pos.x - c.pos.x, u.car.pos.z - c.pos.z))); }
            if (!u.crew || u.block) continue; v = Math.min(v, Math.hypot(u.car.pos.x - c.pos.x, u.car.pos.z - c.pos.z)); o.perPol += dt; if (Math.abs(u.car.speed) < 1) { o.fermePol += dt; const k = [u.car.pos.x, u.car.pos.z].map((n) => Math.round(n / 5) * 5).join(); o.bloccate[k] = (o.bloccate[k] ?? 0) + dt; }
            if (u.car.hits - (pr.get(u) ?? 1e9) > 4) { o.urtiPol++; const e = u.car, fx = Math.sin(e.heading), fz = Math.cos(e.heading), tocca = (l) => e.circles.some((k) => K.resolveCircle(e.pos.x + fx * k, e.pos.z + fz * k, e.radius + 0.25, l).hit), k = tocca([c.rect]) ? 'giocatore' : tocca(t.world.buildingsNear(e.pos.x, e.pos.z, 5).slice()) ? 'edificio' : tocca(V.cars.filter((q) => q !== e).map((q) => q.rect)) ? 'auto' : 'piccolo'; o.contro[k] = (o.contro[k] ?? 0) + 1; } }
          if (s > 13) { if (v < 25) o.vicine += dt; if (P.seen) o.viste += dt; }
        });
        const n = Math.max(1, o.sec - 13); return { secondi: Math.round(o.sec), 'entro 25 m %': Math.round(o.vicine / n * 100), 'visto %': Math.round(o.viste / n * 100), seminataDopo: o.seminata, colpiAlGiocatore: o.tampona, 'urti forti/min per auto': +(o.urtiPol / (o.perPol / 60 || 1)).toFixed(1), 'ferme %': Math.round(o.fermePol / (o.perPol || 1) * 100), comparseA: o.comparse.join(' '), 'ogni 30 s: visto %/colpi': o.nel.map((b, i) => Math.round(b[1] / b[0] * 100) + '/' + (b[2] - (o.nel[i - 1]?.[2] ?? 0))).join(' '), contro: o.contro, bloccate: Object.entries(o.bloccate).filter((e) => e[1] > 2).map(([k, n]) => k + ' ' + Math.round(n) + 's') };
      }, [a, b, +(A.min ?? 1.5) * 60, +(A.stelle ?? 3), +(A.v ?? 26)])));
    }
  } else {
    await pg.evaluate((k) => {
    }, +(A.bravo ?? 0.9));
    console.log(JSON.stringify(await pg.evaluate(async (bravo) => {
      const t = __gtm.three, V = t.vehicles, M = t.missions, R = await import('/src/vehicle/racer.ts');
      while (!M.list.length) await new Promise((f) => setTimeout(f, 50));
      void M.start('s04'); while (!M.m || M.hold) await new Promise((f) => setTimeout(f, 50));
      const k = M.m.steps.findIndex((s) => s.t === 'race'), s = M.m.steps[k]; M.endScene();
      const gira = setInterval(() => {}, 1e3); await M.restore(k, s.cp); while (M.hold || !M.line) await new Promise((f) => setTimeout(f, 50)); clearInterval(gira);
      const c = M.h.car(); await citta(c.pos.x, c.pos.z);
      const L = M.line, pilot = new R.Racer(c, L, 1.4), D = Object.getOwnPropertyDescriptor(R.Racer, 'limit').value;
      const K = await import('/src/world/collide.ts'), o = { gap: [], contro: {}, fermo: 0, sorpassi: 0, colpi: 0, urti: 0, esito: '' }; let pos = 0; const sh = c.shove.bind(c); c.shove = (...q) => { o.colpi++; sh(...q); };
      M.go = 0; let fine = null; const fail = M.fail.bind(M), adv = M.advance.bind(M); M.fail = (x) => { fine ??= 'PERSA: ' + x; }; M.advance = () => { fine ??= 'VINTA'; };
      const sec = await sim(200, (dt, x) => {
        t.world.update(c.pos.x, c.pos.z, 300, 12);
        const lim = D(L, pilot.s, c.model.grip, 99) * bravo;
        const hb = M.rivals.map((r) => r.car.hits); pilot.step(dt, V, Math.min(lim, 60 * bravo), false); M.stepT += dt; M.race(dt, c, s); V.update(dt, c.pos.x, c.pos.z, c, []);
        M.rivals.forEach((r, i) => { const e = r.car; if (e.hits - hb[i] > 4) { o.urti++; const fx = Math.sin(e.heading), fz = Math.cos(e.heading), tocca = (l) => e.circles.some((k) => K.resolveCircle(e.pos.x + fx * k, e.pos.z + fz * k, e.radius + 0.25, l).hit), k = (tocca([c.rect]) ? 'giocatore' : tocca(t.world.buildingsNear(e.pos.x, e.pos.z, 5).slice()) ? 'edificio' : 'auto') + ' ' + Math.round(r.s / 20) * 20; o.contro[k] = (o.contro[k] ?? 0) + 1; } });
        if (Math.abs(c.speed) < 2 && x > 3) o.fermo += dt;
        const p = 1 + M.rivals.filter((r) => r.s > M.myS).length; if (pos && p !== pos) o.sorpassi++; pos = p;
        if (Math.floor(x / 5) !== Math.floor((x - dt) / 5) && x - (o.ult ?? -9) > 2 && (o.ult = x)) o.gap.push(M.rivals.map((r) => Math.round(r.s - M.myS)).join('/') + ' @' + Math.round(M.myS));
        if (fine) return false;
      });
      return { ...o, esito: fine, secondi: Math.round(sec), lunga: Math.round(L.length), kmhMedi: Math.round(M.myS / sec * 3.6) };
    }, +(A.bravo ?? 0.9)), null, 0));
  }
} finally { await br.close(); }
