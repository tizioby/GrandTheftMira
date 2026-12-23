# Missioni secondarie

Piano approvato il 22/12/2026: 34 missioni in 10 filoni, 14 con cutscene (🎬). Si fanno un gruppo alla volta, solo quando l'utente lo chiede.

## Stato

| Gruppo | Missioni | Cosa va costruito | Stato |
|---|---|---|---|
| 1 | 1, 2, 4, 5 | motore, dialoghi, cutscene, gare | fatto, da provare dall'utente |
| 2 | 3, 6, 7, 14, 16 | indizi, oche, gara nei campi | fatto, da provare dall'utente |
| 3 | 8, 9, 10, 11, 12 | macchina fotografica, pedinamento, guardie, pugni | fatto, da provare dall'utente |
| 4 | 13, 15, 17, 18, 19, 20 | furti silenziosi, interni nuovi | |
| 5 | 21-28 | set del film, scorta, interrogatori | |
| 6 | 29-34 | ambulanza, barche da guidare (servono anche alla storia), pesca, immersione | |

## Regole
- Non toccano la storia, il debito, i Fusinati né i personaggi della trama (Nicolò, Furio, Ciodo, Elia, Guapo…). Nomi inventati. Santiago non parla mai
- Facoltative: si ignorano, si rifiutano, si abbandonano. Personaggio che aspetta sul posto, segnalino azzurro; alcune dal telefono. Dentro un filone si sbloccano in ordine (`dopo`)
- 4-8 minuti, con un imprevisto o una scelta; si riprende dall'ultimo punto (`cp`). Cutscene di 15-40 s con sottotitoli, saltabili. Niente audio
- Premio: soldi e qualcosa di unico
- Personaggi = corpi dei passanti con aspetto fisso (nel `cast` del JSON: riusare quello di Wanda e Tullio). Ogni missione nuova va anche in `secondarie` di `public/missions/index.json`: così compare in Cheat → Missioni
- Il tempo del gioco corre (5 minuti = 6 ore): si fissa `hour` nelle scene e non si dicono orari nei dialoghi

## Premi unici
- Veicoli esclusivi: 1 La Rondine di Aldo · 7 Corsara di Rocco · 14 Il Bue di Bepi. Ogni auto regalata in futuro dev'essere un modello nuovo in `EXCLUSIVE`
- Costumi (`COSTUMES` in `src/player/catalog.ts`): 3 La Banda in Rosso · 8 Il Clown · 9 Il Chimico · 10 L'Eroe Volante · 11 Il Mercenario Rosso · 12 L'Acchiappaspettri · 16 L'Allenatore; da fare: 13 Il Pugile · 15 Il Signore Oscuro · 18 Il Rivoluzionario · 21 L'Uomo Corazzato · 24 Il Re del Pop · 34 Il Palombaro. Gli altri 17 sono nei bauli nascosti (`src/world/trunks.ts`)

## I filoni
**Wanda, tassista in pensione:** 1 🎬 L'ultima corsa · 2 Sposo in fuga · 3 Il cliente sbagliato: sale un uomo con una borsa, la polizia cerca lui; lo aiuti o lo consegni?
**Tullio, meccanico fissato con le corse:** 4 🎬 Riviera di notte · 5 Senza un graffio · 6 Il fienile: auto d'epoca da trovare con tre indizi in campagna · 7 🎬 La rivincita: contro il campione, chi perde lascia l'auto
**Ines, fotoreporter:** 8 Paparazzo: di nascosto in villa a fotografare un politico inventato · 9 Rifiuti: seguire un camion fino allo scarico abusivo senza farsi notare · 10 🎬 Prima pagina: soldi per far sparire le foto; li prendi o fai pubblicare?
**Don Eugenio, parroco poco ortodosso:** 11 La statua rubata: da un ricettatore, la compri, la rubi o maniere forti · 12 🎬 Notte al cimitero: qualcuno scava tra le tombe, ti apposti · 13 La partita: calcio allo stadio contro la parrocchia rivale
**Bepi, contadino che vede complotti:** 14 Trattore contro trattore: corsa nei campi col vicino · 15 🎬 Luci nel campo: è sicuro che siano alieni; non sono alieni · 16 Oche in autostrada: recuperarle prima che le investano
**Vera, ladra di classe:** 17 Mano leggera: svuotare una villa di notte senza svegliare nessuno · 18 Il quadro falso: scambiarne uno in un museo, senza armi · 19 🎬 La cena: vestito elegante, distrai gli ospiti mentre lei lavora · 20 🎬 Due ladri: l'ultimo colpo, si divide o uno frega l'altro
**Amedeo, regista senza soldi:** 21 🎬 Controfigura: ti butti da un'auto in corsa davanti alla cinepresa, nel punto sbagliato si rigira · 22 Buona la prima: inseguimento con poliziotti finti, poi arrivano quelli veri · 23 Oggetti di scena: un'auto precisa, un vestito e un trattore entro sera · 24 🎬 La prima: proiezione in piazza con le scene girate, errori compresi
**Nives, investigatrice privata:** 25 Il marito: pedinamento per tutta Mira, il segreto non è un'amante · 26 Scomparso: un ragazzo da trovare fra stazione, skatepark e campagna; decidi se dire dov'è · 27 🎬 Il testimone: portarlo in municipio mentre cercano di fermarvi · 28 🎬 Chi è stato?: furto a una festa in villa, quattro sospettati; si può accusare la persona sbagliata, e il finale cambia
**Livia, dottoressa di turno:** 29 Codice rosso: ambulanza contro il tempo, con le botte il paziente peggiora · 30 La medicina: l'ultima scatola è su un furgone; la compri, la rubi o convinci l'autista · 31 🎬 Non c'è tempo: donna che sta per partorire nel traffico, il bambino può nascere in auto
**Gino, pescatore del Naviglio:** 32 Il pesce più grosso: gara con un rivale che bara; lo smascheri o bari anche tu? · 33 Regata: in barca sotto i ponti · 34 🎬 Cosa c'è sul fondo: cassaforte affondata, non sei l'unico a volerla

## Fermate già controllate (x, z, h)
Libere da ostacoli, con spazio sul marciapiede (sempre verso il lato destro dell'auto):
piazza di Mira 28.5, 0, -1.476 · casa di Elvira 288.7, -175, 3.041 · Villa dei Leoni 503.6, -84.8, -1.435 · fabbrica Brentol 512, 124.5, 1.65 · San Nicolò 700.7, -109.6, -1.451 · stazione 1191, 629.3, -2.344 · Riviera (via della gara) 426.3, -169.1, 2.338 · Oriago 3012.9, -1688, -1.172 · caserma 84.12, -6.08, -1.46 · accanto all'autostrada -222.36, -2451.05, 1.72
Fuori strada: campo libero di 240 m attorno a -664, 496 (tracciato dei trattori in s14) · torre dell'acqua 468.5, 67 · silos 1251, -960 · fienile di mattoni 853.7, -1617.5 (verso 2.739, si apre sul campo)
Gruppo 3: Villa Widmann, dalla Riviera 1791.15, -938.56, -1.06 (nel parco si fotografa bene da 1764.6, -975 e 1776.6, -976) · scarico nel campo -664, -118, dalla strada -637.16, -103.26, 0.08 · chiesa di Porte 1315.96, -691.9, 1.16 · piazzale di Gualtiero 866, 930, ingresso 832, 944, -1.3 (la gru e il container stanno a 876, 917) · cimitero 939.64, -392.03, -0.04, tombe 905, -392
s16 viene `dopo` s14 finché non c'è la 15

## Decisioni dell'utente
- L'ultima corsa: Elvira si ricorda della foto solo in stazione e aspetta lì; si va a prenderla da soli, senza limite di velocità, 4 minuti andata e ritorno
- Sposo in fuga: i parenti inseguono come la polizia a tre stelle (`cops: true`)
