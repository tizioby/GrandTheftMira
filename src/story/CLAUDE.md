# Storia, missioni, soldi

Percorsi relativi a `src/`.

- `story/engine.ts` motore delle missioni (passi: scena, sali, guida, semina, gara, polizia; `cp` = punto di ripresa), parla col gioco solo tramite `MissionHost` (in `main.ts`); posizioni delle scene relative alla tappa (`local`: verso il marciapiede, in avanti); a schermo nero `aboard` rimette tutti in auto; `ui/mission.ts` sottotitoli, scelte, cartelli; `vehicle/racer.ts` rivali e inseguitori; attori = `Person.actor` (`people.addActor`). Si provano dal menu Cheat → Missioni
- `public/missions/index.json` elenco delle missioni con il punto di partenza (segnato su minimappa e mappa); `secondarie` = missioni facoltative (`sNN.json`, formato in `src/story/mission.ts`), che non toccano storia, debito e personaggi della trama
- Passi senza auto obbligatoria: `find` (indizio da trovare in una zona, oggetti in `story/things.ts`) e `geese` (`npc/geese.ts`: scappano da chi si avvicina, le auto veloci le fanno volare via). Nelle gare `path` = tracciato libero anche fuori strada, con giri e balle; `drive.until` = passa oltre dopo tot metri; `chase.must` = non si arriva con gli inseguitori addosso
- Passi a piedi con una scena montata sul posto (`stage`, `guards`, `sight`, `seen`; attori e oggetti restano finché il passo dopo non li toglie): `photo` (`ui/lens.ts`; `judge` dice cosa manca: inquadratura, distanza, muri, cespugli con `ChunkManager.leafy`, di spalle, momento giusto con `swap`), `spy` (stare entro `near` finché finiscono le battute), `take` (oggetto da prendere), `brawl` (a pugni, `police.truce`: nessuno chiama). Scoperti = fallita, si riprende dal `cp`
- `tail` = pedinamento in auto: `Copertura` scende sotto `near` metri, si perde oltre `far`. `cargo` = oggetto sul tetto dell'auto. Con `time` e `chase.must` insieme l'orologio sta fermo finché non si semina
- `page` in un'inquadratura = prima pagina del giornale: usa la foto scattata dal giocatore (`localStorage` `gtm-prima`, salvata da `pics[].save`), altrimenti `public/missions/prima.jpg`
- Missioni secondarie: elenco, stato, regole e fermate già controllate in `MISSIONI.md`; trama principale in `STORIA.md`
- `story/phonebook.ts` e `story/bank.ts` sono descritti in `src/ui/CLAUDE.md` (telefono); `story/progress.ts`, `income.ts` e `records.ts` in `src/npc/CLAUDE.md` (autisti)
- fra due missioni dello stesso personaggio (`da`) passano 10 minuti veri dalla fine (`REST_MIN`, `Story.rested`): intanto non c'è né lui né il segnalino. Cheat → Missioni non aspetta
- premi: `gift` nel JSON (auto = modello di `EXCLUSIVE`; `cash` = quanto vale se la si vende). Alla partenza delle gare chi sta in strada si sposta sul marciapiede
