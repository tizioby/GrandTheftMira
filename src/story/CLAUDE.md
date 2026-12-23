# Storia, missioni, soldi

Percorsi relativi a `src/`.

- `story/engine.ts` motore delle missioni (passi: scena, sali, guida, semina, gara, polizia; `cp` = punto di ripresa), parla col gioco solo tramite `MissionHost` (in `main.ts`); posizioni delle scene relative alla tappa (`local`: verso il marciapiede, in avanti); a schermo nero `aboard` rimette tutti in auto; `ui/mission.ts` sottotitoli, scelte, cartelli; `vehicle/racer.ts` rivali e inseguitori; attori = `Person.actor` (`people.addActor`). Si provano dal menu Cheat → Missioni
- `public/missions/index.json` elenco delle missioni con il punto di partenza (segnato su minimappa e mappa); `secondarie` = missioni facoltative (`sNN.json`, formato in `src/story/mission.ts`), che non toccano storia, debito e personaggi della trama
- Passi senza auto obbligatoria: `find` (indizio da trovare in una zona, oggetti in `story/things.ts`) e `geese` (`npc/geese.ts`: scappano da chi si avvicina, le auto veloci le fanno volare via). Nelle gare `path` = tracciato libero anche fuori strada, con giri e balle; `drive.until` = passa oltre dopo tot metri; `chase.must` = non si arriva con gli inseguitori addosso
- Missioni secondarie: elenco, stato, regole e fermate già controllate in `MISSIONI.md`; trama principale in `STORIA.md`
- `story/phonebook.ts` e `story/bank.ts` sono descritti in `src/ui/CLAUDE.md` (telefono); `story/progress.ts`, `income.ts` e `records.ts` in `src/npc/CLAUDE.md` (autisti)
