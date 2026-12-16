# Grand Theft Mira

Open world 3D in terza persona ambientato a Mira (VE). Pagina web per iPhone (Safari, PWA sulla Home) e PC.
Rispondi sempre in italiano.

## Tecnologia
- three.js + Vite + TypeScript (Node 26, `node file.ts` esegue TS direttamente)
- Modelli GLB compressi con gltf-transform (Meshopt, texture max 1024 px, KTX2 se serve memoria)
- PWA offline (vite-plugin-pwa), pubblicazione su GitHub Pages (repo pubblico `GrandTheftMira`)

## Comandi
- `npm run dev` → server di sviluppo (http://localhost:5173, anche in rete locale per l'iPhone)
- `npm run map` → rigenera i blocchi della mappa da `data/mira.osm.gz` in `public/map/`
- `npm run build` → controllo tipi + build in `dist/`
- `npm test` → Playwright: build, preview e controllo che il gioco si apra senza errori in console
  (progetti `desktop` e `iphone`, Chromium con SwiftShader; WebKit non gira su questo Windows)

## Cartelle
- `data/` dati sorgente: mira.osm.gz e mira-poi.json (negozi da Overpass); ODbL, citare "© OpenStreetMap contributors"
- `tools/` script offline (OSM → blocchi)
- `public/map/` blocchi generati (JSON per blocco da 100 m)
- `public/assets/` modelli GLB e texture (solo CC0, elencati in CREDITS.md)
- `src/` codice del gioco
  - `world/` caricamento blocchi, edifici, strade, acqua, cielo
  - `player/` Santiago, controlli, nuoto
  - `vehicle/` auto e fisica arcade
  - `ui/` HUD, FPS, joystick, menu Grafica
- `tests/` test Playwright

## Limiti per iPhone (vincoli, non suggerimenti)
- 60 fps obiettivo, 30 fps minimo su un iPhone recente
- città caricata a blocchi (chunk) attorno al giocatore, mai tutta insieme
- LOD e nebbia per nascondere la distanza
- menu Grafica con ombre, risoluzione e distanza visuale
- stile più realistico del low-poly: texture e materiali PBR, buona luce e cielo, ma poligoni contenuti
- pochi draw call: geometrie unite per blocco, instancing per elementi ripetuti

## Regole di lavoro
- Passi piccoli; a fine passo: `npm test` verde, poi commit Git
- Solo asset con licenza libera (CC0: Poly Haven, Kenney, Quaternius, ambientCG) → annotarli in CREDITS.md
- Niente servizi a pagamento o chiavi API senza chiedere
- Non aggiungere funzioni non richieste
- Storia ("Brenta Nera"): solo dopo l'MVP; trama in STORIA.md da far approvare; missioni come JSON
- Volto di Santiago: chiedere la foto all'utente quando serve; fino ad allora modello provvisorio
