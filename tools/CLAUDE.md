# Script che preparano mappa, modelli e immagini

- `npm run map` → rigenera la mappa di tutta Mira da `data/mira.osm.gz` in `public/map/` e le immagini di minimappa e mappa intera (`tools/build-minimap.ts`, tasselli webp in `public/map/tiles/`)
- `node tools/textures.ts <cartella>` → ridimensiona le texture ambientCG scaricate (colore 1024, normal/roughness 512)
- `node tools/build-character.ts` → Santiago da Universal Base Characters (pacchetto estratto in `.downloads/ubc/x/`, non versionato): animazioni da `data/ual-animazioni.glb` (scelte dalla Universal Animation Library completa in `.downloads/ual/`, non versionata) trasferite sulle ossa nuove, viso del modello reso liscio (naso, labbra e orbite spianati per la foto), pelle intonata alla foto `data/santiago-volto.jpg` (copiata in `public/assets/tex/`), capigliature in `hair.glb`
- `node tools/build-furniture.ts` → mobili degli interni (`furniture.glb`) dal Furniture Kit di Kenney (estratto in `.downloads/kenney-furniture/x/`, non versionato)
- `node tools/fetch-polyhaven.ts` poi `node tools/build-decor.ts` → decorazioni dei negozi (`decor.glb` + `tex/decor.webp`, un solo materiale) dai modelli di Poly Haven elencati in `tools/decor-list.ts`; `build-decor.ts 2`: l'elenco `DECOR2` delle stanze grandi (`decor2.glb`)
- `node tools/build-npc.ts` → corpi dei passanti (`npc_m.glb`, `npc_f.glb`) dallo stesso pacchetto, con viso del modello; parti comuni in `tools/rig.ts`
- `npx gltf-transform meshopt in.glb public/assets/models/out.glb` → comprime un modello
- `node tools/icons.ts` → icone della PWA e loghi da `data/logo.jpg` (`logo-dark.webp` trasparente con la scritta rosa, per caricamento e menu)
- `node tools/photos.ts [auto|case]` → foto del telefono (`telefono-auto.webp` nell'ordine di `PARKED` + `EXCLUSIVE`, `telefono-case.webp` nell'ordine di `ESTATES`), col server di sviluppo acceso: da rifare se cambiano auto o immobili
- `tools/nav.ts` rete stradale del navigatore (`public/map/nav.json`), fatta durante `npm run map`
