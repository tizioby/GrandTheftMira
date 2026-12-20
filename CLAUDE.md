# Grand Theft Mira

Open world 3D in terza persona ambientato a Mira (VE). Pagina web per iPhone (Safari, PWA sulla Home) e PC.
Rispondi sempre in italiano.

## Tecnologia
- three.js + Vite + TypeScript (Node 26, `node file.ts` esegue TS direttamente)
- Modelli GLB compressi con gltf-transform (Meshopt, texture max 1024 px, KTX2 se serve memoria)
- PWA offline (vite-plugin-pwa), pubblicata su GitHub Pages: https://tizioby.github.io/GrandTheftMira/ (repo pubblico tizioby/GrandTheftMira, si aggiorna a ogni push su main)

## Comandi
- `npm run dev` → server di sviluppo (http://localhost:5173, anche in rete locale per l'iPhone)
- `npm run map` → rigenera la mappa di tutta Mira da `data/mira.osm.gz` in `public/map/` e le immagini di minimappa e mappa intera (`tools/build-minimap.ts`, tasselli webp in `public/map/tiles/`)
- `node tools/textures.ts <cartella>` → ridimensiona le texture ambientCG scaricate (colore 1024, normal/roughness 512)
- `node tools/build-character.ts` → Santiago da Universal Base Characters (pacchetto estratto in `.downloads/ubc/x/`, non versionato): animazioni da `data/ual-animazioni.glb` (scelte dalla Universal Animation Library completa in `.downloads/ual/`, non versionata) trasferite sulle ossa nuove, viso del modello reso liscio (naso, labbra e orbite spianati per la foto), pelle intonata alla foto `data/santiago-volto.jpg` (copiata in `public/assets/tex/`), capigliature in `hair.glb`
- `node tools/build-furniture.ts` → mobili degli interni (`furniture.glb`) dal Furniture Kit di Kenney (estratto in `.downloads/kenney-furniture/x/`, non versionato)
- `node tools/fetch-polyhaven.ts` poi `node tools/build-decor.ts` → decorazioni dei negozi (`decor.glb` + `tex/decor.webp`, un solo materiale) dai modelli di Poly Haven elencati in `tools/decor-list.ts`
- `node tools/build-npc.ts` → corpi dei passanti (`npc_m.glb`, `npc_f.glb`) dallo stesso pacchetto, con viso del modello; parti comuni in `tools/rig.ts`
- `npx gltf-transform meshopt in.glb public/assets/models/out.glb` → comprime un modello
- `node tools/icons.ts` → icone della PWA e loghi da `data/logo.jpg` (`logo-dark.webp` trasparente con la scritta rosa, per caricamento e menu)
- `npm run build` → controllo tipi + build in `dist/` (con service worker per l'offline)
- `npm test` → Playwright: build, preview e controllo che il gioco si apra senza errori in console
  (progetti `desktop` e `iphone`, Chromium con SwiftShader; WebKit non gira su questo Windows)
- `PERF=1 npx playwright test tests/perf.spec.ts --project=desktop` → misura il costo del caricamento dei blocchi attraversando Mira
- rollup è installato come `@rollup/wasm-node`: Windows blocca il modulo nativo (criterio di controllo delle applicazioni)

## Cartelle
- `data/` dati sorgente: mira.osm.gz e mira-poi.json (negozi da Overpass); ODbL, citare "© OpenStreetMap contributors"
- `tools/` script offline (OSM → blocchi, texture, modelli, icone)
- `.github/workflows/deploy.yml` pubblicazione automatica su GitHub Pages a ogni push su main
- `public/map/` mappa generata: `index.json` + regioni `r_I_J.json` da 1 km² con i blocchi da 100 m (edifici, strade, acqua, aree di suolo, binari)
- `public/missions/index.json` elenco delle missioni con il punto di partenza (segnato su minimappa e mappa)
- `public/assets/` modelli GLB e texture (solo CC0, elencati in CREDITS.md)
- `src/` codice del gioco
  - `world/` caricamento blocchi, edifici, strade, acqua, cielo; suolo misto (prato, lastricato, cemento, terra) da una mappa per blocco, che decide anche dove si nuota
  - `player/` Santiago, controlli, nuoto; `face.ts` la foto del volto proiettata da davanti sulla testa (intera, non mescolata col viso del modello); `outfit.ts` guardaroba: capelli appesi all'osso Head e vestiti come gusci del corpo (nel menu pausa c'è il Guardaroba di prova); `clothes.ts` dettagli in rilievo di ogni capo (colletti, cerniere, tasche, cinture, lacci, suole) costruiti con `garments.ts`
  - `vehicle/` auto e fisica arcade (`car.ts`: curve limitate dall'aderenza, derapata col freno a mano, carrozzeria che si inclina; le ruote si disegnano dopo che l'auto guidata si è mossa); `models.ts` 27 modelli costruiti dal codice con nomi inventati; `traffic.ts` traffico su un grafo delle strade carrabili (non quelle strette, segnate `nr` in `props.ts`), auto parcheggiate che diventano vere quando si rubano
  - `npc/people.ts` passanti (marciapiedi, negozi): aspetto a caso vestito dal guardaroba di Santiago (`Wardrobe.dress`), fuga, mani alzate, caduta; `world/roadgraph.ts` grafo delle strade per traffico e passanti
  - `world/landmarks.ts` luoghi speciali modellati uno per uno dal codice (centro di Mira: municipio e piazza, chiesa di San Nicolò, Villa dei Leoni, parco, torre dell'acqua, fabbrica "Brentol", stazione, cimitero) coi pezzi di `kit.ts` (scatole, solidi di rotazione, travi, timpani, finestre dall'atlante di `facade.ts`): finiscono negli stessi disegni degli edifici del blocco. Gli edifici generici sostituiti si riconoscono dal primo vertice (`TAGS`) e restano come ingombro (`st: 'no'`); alberi, panchine, lampioni e ostacoli piccoli in `dressLandmarks`; vialetti nuovi (`AVENUES`) aggiunti alle strade del blocco. `k.fine` = da vicino: da lontano pochi dettagli
  - `world/bridges.ts` ponti: parapetti (e travate, archi, balaustre, caselli) disegnati coi pezzi di `kit.ts` e messi fra gli ostacoli piccoli; la strada resta piana. Le linee (`bridges`, `cabins` nei blocchi) le calcola `tools/bridges.ts` durante `build-map.ts` dalle strade intere di OSM: aperte dove passa un'altra strada, più indietro agli incroci col traffico; stile dei ponti importanti in `SPECIAL` (numero OSM → lettera). Il traffico incastrato contro un ostacolo piccolo lo ignora per 2,5 s (`soft` in `traffic.ts`)
  - `world/villas.ts` 85 ville, palazzi, barchesse, Forte Poerio e fornace Velluti, coi pezzi di `kit.ts`: Malcontenta (`M`) e Widmann (`W`) su misura, le altre un modello comune che varia col numero dell'edificio (`V` villa intera, `K` facciata appoggiata a una pianta irregolare, `B` barchessa con gli archi). Facciata, spazio davanti e giardino (`v` negli edifici, `clear` nei blocchi = zone senza decorazioni a caso) li calcola `tools/villas.ts` durante `build-map.ts` (`--ville` stampa l'elenco); muri e finestre di `K` e `B` restano in `buildings.ts` (`st: 'villa'`)
  - `world/churches.ts` 14 chiese modellate una per una (le foto vere servono solo da riferimento) coi campanili (`campanile`), oratori, cappelle e capitelli con un modello comune (`chapel`, sei stili); elenco in `CHURCHES`: facciata, primi vertici degli edifici sostituiti, ostacoli in più, spazio libero davanti. Cimiteri (`cem` nei blocchi): muro, cancello verso la strada, vialetti, tombe e cappelle li calcola `tools/cemeteries.ts` durante `build-map.ts`; quello di Mira è in `landmarks.ts`. Mattoni a vista: `BRICKS + colore` (kit.ts), la trama la disegna il materiale dei muri (`BRICKWORK` in `materials.ts`)
  - `world/sports.ts` stadio, campi, piscina, skatepark, parchi giochi e pallone coperto (`sp` nei blocchi: posto, verso, misure, scelti da `tools/sports.ts` durante `build-map.ts`, perché OSM non li ha); disegno, ostacoli in coordinate locali e misure dei campi (`PITCH`, `TRACK`, `skateHeight`)
  - `world/play.ts` si gioca davvero negli impianti: pallone con portieri, basket con la barra, tennis con avversario, 400 m e 50 m a tempo, skateboard, scivoli, altalena, giostrina (`Ride` = Santiago portato da qualcosa: `carried`/`seated` in `santiago.ts`); record in `gtm-sport`; tasto unico `prompt`; i compagni sono passanti (`people.addPlayer`)
  - `world/places.ts` posti fissi di Oriago: casa di Nicolò (appartamento in `interior.ts`: frigo, armadio, letto, sigarette; ci si risveglia da morti) e Officina Cozzi (`ui/garage.ts`: modifiche dell'auto da `vehicle/mods.ts` e registrazione, auto salvata in `gtm-mycar`); le altre officine di Mira modificano ma non registrano
  - danni a Santiago: investito, annegamento, lancio fuori dall'auto in corsa (E sopra i 3 m/s: rotola, l'auto va avanti da sola) (gli schianti in auto non fanno male); a vita zero "Morto" e risveglio a casa
  - `player/items.ts` oggetti (cibo, bevande, sigarette) in `gtm-items`; si usano con E o col tasto Usa (al posto di Spara); `ui/wheel.ts` ruota di armi e oggetti stile GTA (Tab o tocco sull'arma, rallentatore; frecce ai lati per cambiare arma nella categoria)
  - `player/weapons.ts` 17 armi da fuoco in 6 categorie più il coltello (`melee`, nello spicchio Corpo a corpo con le mani nude: usa il gesto del pugno destro) con statistiche (danno, cadenza, precisione, gittata, caricatore, ricarica, zoom), modelli e sagome fatti dal codice; si parte con la sola Vespa 9, le altre si comprano in armeria (`gtm-armi`); a mani nude pugni; scelta dalla ruota, Mira e Spara su telefono, 1-6/0/Q/R e mouse su PC; soldi in `gtm-money`; `bones.ts` pose fatte a mano
  - passanti: solo su marciapiedi e sentieri (al massimo 8), scappano se vedono un'arma entro 2,5 m (spari: entro 14 m), alzano le mani e danno i soldi solo se li punti da davanti entro 3,5 m; investiti muoiono e volano via di lato (`hitByCar`, ignorando la sagoma dell'auto che li ha presi); sangue con schizzi e pozze; minacciati o feriti, il 25% (nei negozi solo il negoziante, in armeria sempre) tira fuori un'arma corta e spara (`fightBack`, `fight`, stato `armed`; danno a Santiago in `people.onShot` di `main.ts`); ucciso il negoziante, da dietro il banco si prende l'incasso (`takeTill`), e si fruga il corpo di chi ha reagito (`loot`); testa colpita con pompa, precisione o pesanti: esplode (`blowHead`)
  - `npc/police.ts` polizia, sempre attiva: `crime(tipo, x, z, vittima)` dà le stelle (1-5) solo se un agente vede o se un testimone riesce a chiamare (4 s); pattuglie (`POLICE_CAR`/`POLICE_VAN` in `models.ts`, fuori da `MODELS`; livrea in `vehicle/livery.ts`) che inseguono col grafo di `traffic.ts` (`Car.controlled`), agenti a piedi (`Person` con `cop`, massimo 4 su telefono e 6 su PC), arresto (rilascio davanti alla caserma, `STATION` in `places.ts`), posti di blocco da 4 stelle, agenti che entrano nei negozi; si perde nascondendosi, cambiando vestiti o auto, riverniciando in officina; stelle in `ui/wanted.ts`
  - `npc/heist.ts` banche (3) e gioiellerie (5), con nomi inventati e posti scelti in fondo a `tools/build-map.ts`: guardie (`Person` con `guard`, `GUARD` in `people.ts`: giubbotto, sparano appena vedono un'arma, mai resa), allarme con stelle subito (`police.alarm`: banca 4, gioielleria 3) e agenti che entrano dopo 22-25 s; caveau col trapano (si compra in armeria, `gtm-trapano`, 60 s e si inceppa una volta), vetrine da rompere a pugni o spari; dopo l'allarme chiuso 30 min (`gtm-rapine`). Stanze in `interior.ts` (`bank`, `jeweller`): ciò che si muove o si rompe non passa da `bake`, e ogni posizione nuova va specchiata in `flip`
  - rapine nei negozi: clienti e negoziante (`captive` in `people.ts`) non scappano mai, si arrendono (`surrender`: stato `kneel`; il negoziante prima paga in piedi); si ribella solo il negoziante. In `police.ts` i reati dentro restano in sospeso (`pending`): nel 40% dei casi un ostaggio telefona in ginocchio (7 s, se muore non chiama più nessuno), se no si segnalano 4 s dopo l'uscita; con l'allarme (banche, gioiellerie) la polizia sa già tutto
  - `ui/icons.ts` icone SVG (niente emoji nell'interfaccia); `ui/carcard.ts` scheda con le statistiche dell'auto quando si sale (aderenza, sterzo, freni e peso per modello in `models.ts`)
  - `world/route.ts` percorso A* sulle strade fino al segnalino messo toccando la mappa intera (scarica le regioni lungo il tragitto); linea rosa su minimappa e mappa, "Sei arrivato" all'arrivo
  - stile dell'interfaccia: grigio scuro e rosa neon (`--pink` in `style.css`; colori della mappa in `tools/build-minimap.ts`)
  - `ui/mainmenu.ts` menu principale dopo il caricamento (Gioca/Continua, Nuova partita, Impostazioni, Comandi, Crediti) con la città che gira sullo sfondo; `?gioca` nell'indirizzo lo salta (test)
  - `ui/` minimappa con vita e stamina, mappa intera (`map.ts`), menu di pausa con impostazioni e Cheat (`pause.ts`, i trucchi sono definiti in `main.ts`), FPS
  - `input.ts` tastiera/mouse; touch: joystick e Scatto a piedi, volante e pedali in auto; `camera.ts` telecamera in terza persona
  - `world/sky.ts` luce e ciclo giorno/notte: 24 ore in 20 minuti (`DAY`), ora in `env.hour` (salvata in `gtm-ora`, partita nuova alle 17:30), colori per momento della giornata in `KEYS` (si sfuma fra uno e l'altro; a 4.7 e 21.4 il cielo dev'essere uguale da ogni lato, `EVEN`). Sole e luna sono la stessa luce direzionale. `skyData` è letto da tutti gli shader (`gtmSky`: direzione della luce, quanto è notte, foschia); nebbia e curva dei colori di three.js sono sostituite lì. Mappa d'ambiente sfumata un quadratino per fotogramma (`EnvMix`). `world/night.ts` lampioni e fari: chiazze di luce finte, niente luci vere in città; finestre accese con `litUV` in `facade.ts`
  - `world/interior.ts` interni (scena separata): mobili da `furniture.glb` e decorazioni da `decor.glb` uniti per materiale (`bake`); ogni negozio è diverso ma sempre uguale a sé stesso: la posizione a Mira fa da seme per misure, disposizione, specchiatura, colori, pavimento, arredi e quadri; cassa col cassetto: se punti il negoziante apre la cassa e ti dà l'incasso (rapina, poi vuota per 15 min, `gtm-rapine`)
  - `ui/store.ts` menu dei negozi, `ui/shops.ts` armeria, abbigliamento e parrucchiere (prova prima di comprare)
  - salto (Spazio o Salta), pugni e capriola uscendo dall'auto in corsa in `player/santiago.ts`, con animazioni vere (Jump_*, Punch_Jab/Cross, Roll) che bloccano la camminata finché non finiscono
  - `world/props.ts` decorazioni (alberi, lampioni, panchine, auto parcheggiate, barche) piazzate con regole fisse per blocco e disegnate in instancing; `near` = edifici dei blocchi accanto che sconfinano
- Debug: `window.__gtm` (fps, draw call, triangoli; `__gtm.three` per i test); `?prof` nell'indirizzo mostra il costo per parte a ogni fotogramma, gli scatti e il lavoro della scheda grafica (`ui/prof.ts`); col server di sviluppo aperto da un altro dispositivo (iPhone in rete locale) le misure arrivano da sole al PC in `.prof/log.jsonl` (e le richieste in `.prof/access.log`); la prova automatica (`ui/bench.ts`, solo sviluppo; parte solo da `/prova`) fa un giro in auto sempre uguale nelle strade più lente (riassunto `GIRO` nel log); con `?bench` la scena è ferma e spegne una cosa alla volta
- mai lavoro lungo in un solo fotogramma: la città si costruisce a pezzi (`ChunkManager.build`, 2 ms per fotogramma); ogni SkinnedMesh nuovo deve avere già la `boundingSphere` (senza, three.js passa tutti i vertici sulla CPU: 135 ms sull'iPhone a ogni passante)
- `world/lod.ts`: versioni leggere (un quarto dei triangoli, meshoptimizer in `lod.worker.ts`) di auto, corpi e vestiti, stessi vertici e seconda parte dell'indice: usate oltre 12-18 m e sempre nelle ombre. Sull'iPhone i ms per fotogramma seguono i triangoli: 60 fps stabili sotto i 300k circa
- `world/pool.ts`: suolo, strade, acqua ed edifici lontani di tutti i blocchi in un disegno solo per materiale (`Pool`, `GroundPool` con una texture a strati); solo gli edifici vicini hanno mesh proprie. Sull'iPhone, coi triangoli a posto, il costo è la CPU per ogni disegno: niente mesh o materiali nuovi per blocco
- il codice cambiato sul PC fa ricaricare da sole le pagine aperte sul telefono (versione nella risposta di `/__prof`)
- vestiti dei passanti: i gusci si calcolano in un Web Worker (`player/shell.worker.ts`, calcolo in `player/shellcore.ts`), mai sulla linea del gioco (sull'iPhone un guscio costava 170-575 ms); un passante nasce solo con vestiti già pronti. Santiago li calcola subito (`buildShell`)
- `tests/` test Playwright (uno alla volta: con più copie insieme la grafica emulata supera il tempo limite)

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
- Protagonista: Santiago Donini. Volto: chiedere la foto all'utente quando serve; fino ad allora modello provvisorio
