# Interfaccia, telefono, menu, strumenti di misura

Percorsi relativi a `src/`.

- stile dell'interfaccia: grigio scuro e rosa neon (`--pink` in `style.css`; colori della mappa in `tools/build-minimap.ts`)
- `ui/` minimappa con vita e stamina, mappa intera (`map.ts`), menu di pausa con impostazioni e Cheat (`pause.ts`, i trucchi sono definiti in `main.ts`), FPS
- `ui/icons.ts` icone SVG (niente emoji nell'interfaccia); `ui/carcard.ts` scheda con le statistiche dell'auto quando si sale (aderenza, sterzo, freni e peso per modello in `models.ts`)
- `ui/mainmenu.ts` menu principale dopo il caricamento (Gioca/Continua, Nuova partita, Impostazioni, Comandi, Crediti) con la città che gira sullo sfondo; `?gioca` nell'indirizzo lo salta (test); `ui/news.ts` = messaggio delle novità, aperto da solo una volta per aggiornamento (`NEWS_ID` in `gtm-novita`): da aggiornare a ogni pubblicazione
- `ui/phone.ts` telefono (T o icona accanto alla minimappa; il gioco va avanti, a piedi si cammina soltanto): messaggi, chiamate, lavori, concessionaria (prezzi in `vehicle/prices.ts`), immobiliare, banca; parla col gioco solo tramite `PhoneHost` (in `main.ts`), si salva in `gtm-telefono`. Testi e lavori in `story/phonebook.ts` (`BEATS`), debito e movimenti in `story/bank.ts` (`gtm-banca`): ogni entrata o spesa passa da `cash(n, motivo)`
- `ui/store.ts` menu dei negozi, `ui/shops.ts` armeria, abbigliamento e parrucchiere (prova prima di comprare)
- Debug: `window.__gtm` (fps, draw call, triangoli; `__gtm.three` per i test); `?prof` nell'indirizzo mostra il costo per parte a ogni fotogramma, gli scatti e il lavoro della scheda grafica (`ui/prof.ts`); col server di sviluppo aperto da un altro dispositivo (iPhone in rete locale) le misure arrivano da sole al PC in `.prof/log.jsonl` (e le richieste in `.prof/access.log`); la prova automatica (`ui/bench.ts`, solo sviluppo; parte solo da `/prova`) fa un giro in auto sempre uguale nelle strade più lente (riassunto `GIRO` nel log); con `?bench` la scena è ferma e spegne una cosa alla volta
- il codice cambiato sul PC fa ricaricare da sole le pagine aperte sul telefono (versione nella risposta di `/__prof`)
- `ui/speedo.ts` tachimetro in km/h, solo mentre si guida; col touch sta a sinistra del freno a mano, sopra i sottotitoli

- `ui/lens.ts` macchina fotografica delle missioni: mirino, suggerimento, lampo e foto stampata; la foto vera la copia `develop()` in `main.ts` subito dopo il disegno
- vestiti: `openVestiti` in `ui/shops.ts` vende solo lo stile del negozio (si prova scorrendo, comprato = tuo in tutti i colori); il Guardaroba (`pause.ts`) mostra i capi di partenza, quelli comprati e i 30 costumi; Cheat → Tutti i vestiti
- spesa: `openSpesa` in `ui/shops.ts`, dal punto "Compra" davanti alla cassa (`buyPoint` in `world/interior.ts`); chiusa se il negoziante è morto, in fuga o rapinato
- `ui/minigame.ts` minigiochi (`MiniGames.play(tipo, { done, miss, closed })`): fili, taratura, trucioli, accensione (auto), gratta e vinci; `danger` = barra di chi sta arrivando; canvas 480x270 unico, il gioco dietro non si ferma e Santiago sta fermo; E o Esc chiude. Uno nuovo = una funzione che restituisce `draw/down/move/up`
- `ui/navcard.ts` cartello del navigatore (svolta, distanza, via, metri che restano); la linea e le svolte le segue `Follow` in `ui/map.ts`
