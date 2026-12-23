# Grand Theft Mira

Open world 3D in terza persona ambientato a Mira (VE). Pagina web per iPhone (Safari, PWA sulla Home) e PC.
Rispondi sempre in italiano.

## Dove sono i dettagli
Prima di lavorare in una cartella leggi il suo `CLAUDE.md` (aprendo i file dal terminale non si carica da solo), e solo quello:

| Cartella | Cosa c'è |
|---|---|
| `src/world/` | blocchi della città, edifici, ponti, ville, chiese, negozi, campagna, sport, interni, stanze grandi, case in vendita, cielo e luci, percorsi, arresto |
| `src/npc/` | passanti, polizia, banche e gioiellerie, ostaggi, taxi e Nicolò, vista e rumore |
| `src/player/` | Santiago, volto, vestiti, salti e pugni, danni, armi, oggetti, comandi e telecamera |
| `src/vehicle/` | modelli delle auto, guida, traffico, rivali e inseguitori |
| `src/ui/` | mappe, menu, Cheat, telefono, negozi, novità, misura delle prestazioni |
| `src/story/` | motore delle missioni, dialoghi, debito, progressi |
| `tools/` | mappa da OSM, modelli, texture, icone, foto del telefono |
| `tools/prova/` | strumenti per provare il gioco: usa questi, non scriverne di nuovi |

- `src/main.ts` collega tutto (host di telefono, missioni, autisti; trucchi del menu Cheat)
- `data/` dati sorgente: mira.osm.gz e mira-poi.json (negozi da Overpass); ODbL, citare "© OpenStreetMap contributors"
- `public/map/` mappa generata (regioni da 1 km², blocchi da 100 m); `public/missions/` missioni in JSON; `public/assets/` modelli e texture (solo CC0, elencati in CREDITS.md)
- `STORIA.md` trama approvata, `PIANO.md` fasi, `MISSIONI.md` missioni secondarie: da leggere solo se servono

## Tecnologia
- three.js + Vite + TypeScript (Node 26, `node file.ts` esegue TS direttamente)
- Modelli GLB compressi con gltf-transform (Meshopt, texture max 1024 px, KTX2 se serve memoria)
- PWA offline (vite-plugin-pwa; `src/update.ts` confronta il codice con `version.json` e, se il sito è più nuovo, butta la copia offline e ricarica), pubblicata su GitHub Pages: https://tizioby.github.io/GrandTheftMira/ (repo pubblico tizioby/GrandTheftMira, si aggiorna a ogni push su main)
- rollup è installato come `@rollup/wasm-node`: Windows blocca il modulo nativo (criterio di controllo delle applicazioni)

## Comandi
- `npm run dev` → server di sviluppo (http://localhost:5173, anche in rete locale per l'iPhone)
- `npm run build` → controllo tipi + build in `dist/`
- `npm run prova -- -g "polizia" --project=desktop` → build e solo i test della parte toccata (scheda grafica vera, 2 copie)
- `npm run prova` → build e tutti i test, circa 4 minuti
- `npm test` → gli stessi test con grafica emulata, 7 minuti: solo se non c'è scheda grafica
- `PERF=1 npx playwright test tests/perf.spec.ts --project=desktop` → misura il costo del caricamento dei blocchi attraversando Mira
- `node tools/prova/…` → foto di un posto, scene e missioni giocate da sole (vedi `tools/prova/CLAUDE.md`)

## Prove (per non sprecare tempo e token)
1. Mentre si lavora: `npx tsc --noEmit` e solo i test della parte toccata, su `desktop`
2. A lavoro finito, una volta sola prima del commit: `npm run prova` completo (PC e iPhone). Se poi si corregge qualcosa, si rifanno i test di quella parte; di nuovo tutti solo se la correzione tocca codice comune (`main.ts`, `people.ts`, `car.ts`, `chunks.ts`)
3. Foto: tutte in un foglio unico (`tools/prova/foglio.mjs`), guardate a lavoro finito; di nuovo solo quelle cambiate
4. Mai più di 2 pagine del gioco aperte insieme; script di prova sotto il minuto, limite del comando almeno 15 s più lungo di quello dello script (se scade, il browser chiuso a forza sembra un crash)
5. Non dire "fatto" senza averlo visto funzionare nel gioco

## Limiti per iPhone (vincoli, non suggerimenti)
- 60 fps obiettivo, 30 fps minimo su un iPhone recente
- città caricata a blocchi (chunk) attorno al giocatore, mai tutta insieme
- LOD e nebbia per nascondere la distanza
- menu Grafica con ombre, risoluzione e distanza visuale
- stile più realistico del low-poly: texture e materiali PBR, buona luce e cielo, ma poligoni contenuti
- pochi draw call: geometrie unite per blocco, instancing per elementi ripetuti
- mai lavoro lungo in un solo fotogramma: la città si costruisce a pezzi (`ChunkManager.build`, 2 ms per fotogramma); ogni SkinnedMesh nuovo deve avere già la `boundingSphere` (senza, three.js passa tutti i vertici sulla CPU: 135 ms sull'iPhone a ogni passante)
- 60 fps stabili sotto i 300 mila triangoli circa; niente mesh o materiali nuovi per blocco (`world/lod.ts`, `world/pool.ts`)

## Regole di lavoro
- Passi piccoli; a fine passo prove verdi (vedi sopra), poi commit Git in locale
- Mai `git push` finché l'utente non ha provato e detto di pubblicare; alla pubblicazione si aggiorna `src/ui/news.ts`
- Solo asset con licenza libera (CC0: Poly Haven, Kenney, Quaternius, ambientCG) → annotarli in CREDITS.md
- Niente servizi a pagamento o chiavi API senza chiedere
- Non aggiungere funzioni non richieste
- Storia ("Brenta Nera"): solo dopo l'MVP; trama in STORIA.md da far approvare; missioni come JSON
- Protagonista: Santiago Donini. Volto: chiedere la foto all'utente quando serve; fino ad allora modello provvisorio
- Quello che serve anche dopo (piani, decisioni, posizioni controllate) va scritto in questi file, non lasciato in chat
- Le istruzioni nuove vanno nel `CLAUDE.md` della cartella giusta; questo file resta sotto i 7 KB
