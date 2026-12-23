# Strumenti di prova

Servono il server di sviluppo acceso (porta 5173) e la scheda grafica. Le foto finiscono in `.prof/foto/`, i fogli in `.prof/` (non versionati). Massimo due comandi insieme.

- `guarda.mjs <nome> <x> <z> [h]` foto di un posto, con fps, triangoli e disegni; `ora=22`, `tel` (schermo iPhone), `da=x,y,z verso=x,y,z` (telecamera ferma), `js="…"` (codice nella pagina, stampa il risultato), `tocca=".a;.b"` (pulsanti da premere in ordine)
- `scene.mjs s01 0,3,7` foto di ogni inquadratura delle scene di una missione
- `missione.mjs s01 scelte=1,2 vel=12 x=3 lim=60` missione giocata dal pilota automatico, con registro di passi, tempi, botte, reati, memoria; opzioni in cima al file (cerca anche gli indizi, spinge le oche, scatta foto, origlia, ruba, fa a pugni e pedina)
- `foglio.mjs <uscita> <inizio dei nomi…> [col=2] [titolo="…"]` unisce le foto in un'immagine sola: si guarda e si manda quella
- `vestiti.mjs <nome> <filtro> [0/2]` (0/2 e 1/2 = metà ciascuno) foto di Santiago con ogni capo: filtro `top|legs|shoes|hat|face|back[:nome]` o `costumi[:nome]` → `.prof/v_<nome>.jpg`
- `base.mjs` `start()` → pagina, `go`, `enter`, `camera`, `foto`, `errori`: da usare se serve una prova particolare (script nuovi in `.prof/`; se servono due volte, si aggiungono qui)

x = est, z = SUD; direzione 0 = sud, avanti = (sen h, cos h). `window.__gtm.three` espone gli oggetti del gioco; `three.pilot = (dt, auto) => …` guida al posto del giocatore.
I test veri sono in `tests/` (`playwright.gpu.config.ts`; progetti `desktop` e `iphone`, sempre Chromium: WebKit non gira su questo Windows).
- `guida.mjs traffico|polizia|gara [min=] [stelle=] [v=] [bravo=]` misura come guidano gli altri simulando in fretta, senza disegnare (meno di un minuto)
