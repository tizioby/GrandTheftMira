# Santiago: corpo, vestiti, movimenti, armi, oggetti, comandi

Percorsi relativi a `src/`.

- `player/` Santiago, controlli, nuoto; `face.ts` la foto del volto proiettata da davanti sulla testa (intera, non mescolata col viso del modello); `outfit.ts` guardaroba: capelli appesi all'osso Head e vestiti come gusci del corpo (nel menu pausa c'è il Guardaroba di prova); `clothes.ts` dettagli in rilievo di ogni capo (colletti, cerniere, tasche, cinture, lacci, suole) costruiti con `garments.ts`
- salto (Spazio o Salta), pugni e capriola uscendo dall'auto in corsa in `player/santiago.ts`, con animazioni vere (Jump_*, Punch_Jab/Cross, Roll) che bloccano la camminata finché non finiscono
- danni a Santiago: investito, annegamento, lancio fuori dall'auto in corsa (E sopra i 3 m/s: rotola, l'auto va avanti da sola) (gli schianti in auto non fanno male); a vita zero la scritta "and nothing" (anche all'arresto), poi la scena dell'ospedale (`world/hospital.ts`)
- `player/weapons.ts` 17 armi da fuoco in 6 categorie più il coltello (`melee`, nello spicchio Corpo a corpo con le mani nude: usa il gesto del pugno destro) con statistiche (danno, cadenza, precisione, gittata, caricatore, ricarica, zoom), modelli e sagome fatti dal codice; si parte con la sola Vespa 9, le altre si comprano in armeria (`gtm-armi`); a mani nude pugni; scelta dalla ruota, Mira e Spara su telefono, 1-6/0/Q/R e mouse su PC; soldi in `gtm-money`; `bones.ts` pose fatte a mano
- `player/dining.ts` mangiare seduti al bar e al ristorante (punti `siediti` di `interior.ts`): si ordina da `GROCERY`, si consuma lì (`items.serve`)
- `player/items.ts` oggetti (cibo, bevande, cure, sigarette, 14 puff di gusti diversi: 1 = un tiro) con prezzi e reparti per negozio (`GROCERY`) in `gtm-items`; si usano con E o col tasto Usa (al posto di Spara); `ui/wheel.ts` ruota di armi e oggetti stile GTA (Tab o tocco sull'arma, rallentatore; frecce ai lati per cambiare arma nella categoria)
- `input.ts` tastiera/mouse; touch: joystick e Scatto a piedi, volante e pedali in auto; `camera.ts` telecamera in terza persona
- `player/catalog.ts` elenco dei vestiti (`GARMENTS`: forma, fantasia, colori, prezzo, stili dei negozi), stili (`STYLES`, `styleOf` dal nome del negozio o dalla posizione) e 30 costumi (`COSTUMES`, capi `z-*`, tutti nell'armadio dall'inizio: decisione dell'utente). Un capo nuovo è quasi sempre solo una riga qui
- forme: `shellcore.ts` (`SPECS`, gusci calcolati nel worker) e `clothes.ts` (`DETAILS`); le maglie fuori dai pantaloni hanno da sole un orlo dritto (`skirt`, tranne `SKIRTED`), i `gloves` coprono le mani; `pattern.ts` fantasie e stampe disegnate nello shader; `headgear.ts` cappelli, occhiali e maschere
- `player/closet.ts` armadio (`gtm-vestiti`): capi comprati, com'era vestito prima del costume. `wardrobe.preview` prova senza salvare
- foto di tutti i capi: `node tools/prova/vestiti.mjs`
