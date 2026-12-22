# Piano: polizia, banche, gioiellerie, telefono e storia da 20 missioni

Scritto il 19/12/2026. **Polizia, banche e gioiellerie sono già nel gioco** (fasi 1 e 2). Il resto è una proposta: `STORIA.md` resta la trama approvata finché non dici sì alle modifiche qui sotto.

## In breve

| Fase | Cosa | Perché in quest'ordine |
|---|---|---|
| 1 | Polizia e stelle (**fatta**, da provare su iPhone) | c'è sempre, dall'inizio: tra una missione e l'altra si esplora e si fanno crimini |
| 2 | Banche e gioiellerie (**fatta**, da provare su iPhone) | si appoggiano ai negozi appena rifatti |
| 3 | Telefono (**fatti due gruppi**, da provare su iPhone) | da qui arrivano le missioni |
| 4 | Motore delle missioni + missioni 1-3 | prima prova della storia |
| 5 | Missioni 4-8 | compagni di squadra, pedinamento, primi colpi |
| 6 | Missioni 9-13 | villa, banca, tradimento, barca |
| 7 | Mappa fino a Fusina + missioni 14-20 | scelta e due finali |

Ogni fase finisce allo stesso modo: prova nel gioco, `npm test` verde, commit locale, **la provi tu**, e si pubblica solo quando lo dici.

## Cosa ho trovato controllando

- **Banche:** nei dati ce n'è una sola (Banca Popolare, a Oriago), e oggi è un negozio qualsiasi.
- **Gioiellerie:** nei dati ce ne sono 8, tutte nel centro commerciale Nave de Vero, ma **nel gioco non ne arriva nessuna**. Gli ingressi del centro vengono occupati prima dai negozi di vestiti (27 su 36).
- **Caserma:** nei dati non c'è. Scelto un edificio a est di Piazza Nove Martiri, con l'insegna "Polizia" (non si entra).
- **Fusina e Dolo sono fuori dalla mappa.** Fusina è circa 2 km oltre il bordo est, Dolo circa 300 m oltre il bordo ovest. Servono per tre missioni già approvate (8, 9 e 10 della trama attuale).
- **Motore delle missioni:** non esiste ancora. C'è solo il segnalino della prima missione. Mancano anche notte, guida della barca, compagni di squadra e suoni.
- **Cose già pronte da riusare:** chi si ribella sa già mirare, sparare e inseguire; ci sono la cassa da svuotare, il percorso sulle strade, il traffico e gli interni sempre diversi.

---

## 1. Banche e gioiellerie (fatta)

Com'è venuta, rispetto al progetto qui sotto: 3 banche con **tre** guardie e 5 gioiellerie con **due**; il trapano si compra in armeria (€ 2.500), lavora 60 secondi e si inceppa una volta; le guardie sparano appena vedono un'arma in mano; gli agenti entrano 22-25 secondi dopo l'allarme. Il codice è in `npc/heist.ts`.

**Banche: 3.** Quella vera sulla mappa, più due inventate (centro di Mira e Malcontenta).
- Interno nuovo: sala, sportelli col vetro, ufficio, **caveau** con porta blindata. Guardie armate.
- **Sportelli:** minacci il cassiere e prendi i contanti, come adesso nei negozi. Bottino € 2.000-5.000.
- **Caveau:** serve il trapano, che lavora da solo per 60-90 secondi mentre tu tieni a bada la sala. Bottino € 15.000-30.000.

**Gioiellerie: 4-6.** Alcune al centro commerciale, le altre nei centri di Mira e Oriago, con nomi inventati.
- Vetrine da rompere con un pugno, col calcio dell'arma o sparando. Ogni vetrina dà € 300-1.200; l'allarme parte alla prima rotta.
- I gioielli diventano subito soldi. Un ricettatore a cui venderli si può aggiungere dopo, se ti piace l'idea.

**Regole comuni:** dopo un colpo il posto resta chiuso 30 minuti (i negozi normali 15). L'allarme porta sempre la polizia.

**Allarme e disturbatore (aggiunto il 20/12/2026, già nel gioco):** l'allarme suona solo quando si tocca una vetrina o si attacca il trapano al caveau. Se vedono un'arma, le guardie sparano ma l'allarme resta muto: la polizia arriva solo se un ostaggio telefona. In ogni banca e gioielleria c'è una **centralina** al muro: col **disturbatore**, tenendo premuto il tasto azione per 6 secondi senza farsi notare dalle guardie (meglio accovacciati), l'allarme si spegne. Il disturbatore lo dà Nicolò prima della missione 5; finché non ci sono le missioni si prende dal menu Cheat.

*File:* `tools/build-map.ts` (tipi `banca` e `gioielleria`, con posto riservato al centro commerciale), `world/interior.ts` (due arredi nuovi), `npc/people.ts` (guardia), `main.ts`.
*Fatto quando:* si entra in tutte, la rapina riesce e fallisce nei modi giusti, si arriva a piedi a caveau e vetrine in ogni variante.

## 2. Polizia (fatta)

Sempre attiva, dalla prima missione e fuori dalle missioni. Il codice è in `npc/police.ts` (anche la guida, al posto di `vehicle/chase.ts`), `vehicle/livery.ts` e `ui/wanted.ts`.

**Come prendi le stelle.** Conta solo se qualcuno ti vede o sente, oppure se suona un allarme: un passante testimone chiama dopo 4 secondi, e se lo fermi prima la chiamata non parte. Nei negozi gli ostaggi stanno in ginocchio: a volte uno telefona, altrimenti il reato viene segnalato solo quando esci.

| Cosa fai | Stelle |
|---|---|
| Pugni, auto rubata col guidatore dentro | 1 |
| Rapina in un negozio, sparo in strada | 2 |
| Uccisione, gioielleria | 3 |
| Banca, agente ucciso | 4 |
| Strage o più agenti uccisi | 5 |

**Cosa arriva.**

| Stelle | In strada |
|---|---|
| 1 | una pattuglia, prova ad arrestarti senza sparare |
| 2 | due pattuglie, sparano se sei armato |
| 3 | inseguimento vero, ti speronano |
| 4 | posti di blocco sui ponti, agenti con mitraglietta |
| 5 | furgone con squadra speciale |

**Come le perdi.** Esci dalla zona di ricerca (cerchio lampeggiante sulla minimappa) e resta nascosto 20-60 secondi. Aiutano cambiare auto senza farsi vedere, cambiare vestiti e l'officina di Nicolò (riverniciare).

**Arresto.** Se un agente ti sta addosso per 3 secondi e sei fermo: schermata "Arrestato", ti risvegli fuori dalla caserma, perdi il 10% dei contanti (massimo € 2.000) e le munizioni. Le armi restano.

**Limiti per iPhone.** Al massimo 3 auto (più 1-2 ferme nei posti di blocco) e 4 agenti a piedi (6 su PC). Da tre stelle calano traffico e passanti. Misurato sul PC a misura di telefono: nel caso peggiore circa 60 mila triangoli e 50 disegni in più. Va provato sull'iPhone vero. Gli agenti usano i corpi dei passanti con una divisa; sirene e lampeggianti senza nuove luci vere.

*File nuovi:* `npc/police.ts` (stelle, ricerca, agenti), `vehicle/chase.ts` (guida all'inseguimento sul percorso stradale). *Modifiche:* `people.ts`, `traffic.ts`, `models.ts` (pattuglia e furgone con livrea inventata), `hud.ts`, `minimap`, `garage.ts`, Cheat "togli le stelle".
*Fatto quando:* ogni reato dà le stelle della tabella, si riesce sempre a seminarli, nessuna pattuglia resta incastrata per 10 minuti di prova, e i fotogrammi non peggiorano sul tuo telefono.

## 3. Telefono (primo gruppo fatto)

Fatti: messaggi, chiamate, lavori, concessionaria, immobiliare (5 case, 3 ville, 3 garage), banca con debito a rate. Le missioni si accettano e si segnano sulla mappa, ma partono solo col motore della fase 4. 

Secondo gruppo (fatto): Nicolò porta una delle auto, taxi, tre attività da comprare con incasso ogni giorno di gioco, record. Contatti che si sbloccano con la storia: l'**avvocato Renier** finita la missione 5 (Vetrine), **il Merlo** (informatore) finita la 6 (Il mercato). Il motore delle missioni deve chiamare `story.finish('m05')` e `story.finish('m06')`; per provarli prima c'è il cheat "Sblocca i contatti". Restano da approvare il passaggio di Ciodo e gli altri contatti.

Si apre con un tasto su PC e con un'icona vicino alla minimappa su iPhone. Schermo grigio scuro e rosa neon, come il resto. Il gioco non si ferma, ma Santiago cammina soltanto.

- **Messaggi:** i personaggi scrivono; da qui partono e si ripetono le missioni.
- **Chiamate:** parlano gli altri. Santiago risponde e tace, coerente con la trama.
- **Contatti:**
  - Nicolò ti riporta l'auto;
  - Ciodo ti viene a prendere in barca (dopo la missione 13);
  - Rizzo o Ottavio, in base alla scelta.
- **Lavori:** missione attuale, obiettivi, quanto manca al debito.
- **Mappa:** apre quella che c'è già.

*File nuovi:* `ui/phone.ts`, icone in `ui/icons.ts`. *Salvataggio:* `gtm-telefono`.
*Fatto quando:* si usa con una mano in orizzontale, non copre vita e armi, e le notifiche non coprono i comandi.

## 4. Motore delle missioni

Le missioni sono file JSON, come previsto. Ogni missione è una lista di passi presi da un insieme fisso:

`vai a` · `prendi l'auto` · `consegna` · `elimina` · `proteggi` · `segui senza farti vedere` · `semina la polizia` · `rapina` · `entro un tempo` · `dialogo` · `scelta`

- Segnalino e percorso rosa sulla mappa (ci sono già), obiettivo scritto in alto, sottotitoli dei dialoghi.
- **Punto di controllo** a ogni passo importante: se muori o ti arrestano riprendi da lì.
- Alla fine: soldi guadagnati, debito rimasto, salvataggio (`gtm-storia`).
- **Compagni:** ti seguono, salgono in auto, sparano; se cadono hai 20 secondi per rialzarli.

*File nuovi:* `src/story/engine.ts`, `src/story/steps.ts`, `src/story/ally.ts`, `public/missions/m01.json` … `m20.json`.
*Test:* uno nuovo controlla che ogni JSON sia valido e che ogni punto sia raggiungibile a piedi o in auto.

---

## 5. La storia in 20 missioni

Restano uguali personaggi, gang, i due finali, il silenzio di Santiago e la sua unica frase. Le 10 missioni approvate ci sono tutte; ne aggiungo 9 e divido in due il finale.

**Il filo che le unisce è il debito:** € 80.000, sempre visibile sul telefono. Le rapine servono a pagarlo. Quando i soldi ci sono tutti, Elia tradisce.

### Atto 1: Il debito

**1. Ritorno** *(già approvata)*
Stazione, centro, officina di Nicolò. Auto e pistola. Furio: hai un mese.

**2. Il debito** *(già approvata)*
Recuperi il furgone dei Fusinati nel capannone di Oriago e semini gli inseguitori.

**3. Numero sconosciuto** *(nuova, rapina: tabaccheria)*
Furio ti lascia un telefono: "Quando suona, rispondi." La prima chiamata ti manda a rapinare un tabaccaio che non paga il pizzo. Se non hai ancora avuto guai con la polizia, qui impari a seminarla. Dopo il colpo il tabaccaio ti guarda: sei tornato quello di prima.

**4. Vecchi amici** *(già approvata)*
Ritrovi Ciodo ed Elia, rubate la merce, nasce la base sotto il ponte.

**5. Vetrine** *(nuova, rapina: gioielleria piccola)*
Prima di partire **Nicolò**, in officina, dà a Santiago il **disturbatore**, costruito da lui: spegne gli allarmi dalla centralina, e da qui in poi resta suo. Primo colpo dei Ragazzi del Ponte. Elia guida, tu rompi le vetrine: 45 secondi prima delle pattuglie. Elia sbaglia strada, quasi vi prendono. Primo sospetto su di lui.

**6. Il mercato** *(già approvata)*
Pedini lo spacciatore tra le bancarelle, vendi la merce, ti difendi.

**7. Auto su ordinazione** *(nuova)*
Per i colpi grossi servono auto pulite. Nicolò te ne chiede tre precise, da trovare e riportare intere. Una è di Furio, e va presa sotto casa sua. Le rivedrai nelle fughe delle missioni 8 e 11.

### Atto 2: Il colpo

**8. Il portavalori** *(nuova, rapina: furgone blindato)*
Lo segui per impararne il giro, lo blocchi su un ponte con un'auto di Nicolò, tieni lontane le guardie mentre Ciodo apre il retro. Fuga in auto, i sacchi finiscono in barca.

**9. Le ville** *(già approvata)*
Festa dal Guapo, abito elegante, cassaforte, registro dei carichi, fuga in barca.

**10. Il sopralluogo** *(nuova, preparazione)*
Nel registro c'è la banca dove il Guapo tiene i soldi: la **Cassa della Riviera** (nome inventato). Entri come cliente, guardi guardie e telecamere, rubi il trapano in un cantiere. Poi **scegli il piano**:
- *di notte:* dal retro, silenzioso, meno soldi;
- *di giorno:* armi in mano, più soldi, più polizia.

**11. La Cassa della Riviera** *(nuova, rapina: banca)*
Il colpo grosso, diverso secondo il piano scelto. Il trapano lavora, la polizia circonda l'edificio, si scappa con le auto della missione 7. Con questi soldi il debito è coperto.

**12. Tradimento** *(già approvata, cambia il motivo dell'appuntamento)*
Vai a pagare il Guapo e a chiudere la storia. Elia gli ha detto da dove vengono i soldi: sono i suoi. Fusinati da una parte, polizia dall'altra. Perdi quasi tutto, la base brucia, Nicolò è ferito.

### Atto 3: La Riviera

**13. Sul fiume** *(già approvata)*
Fuga con Ciodo, barchini, Elia: lo risparmi o lo uccidi.

**14. Latitante** *(nuova)*
La polizia ha la tua faccia e il telefono è controllato: lo butti e ne trovi un altro. Nicolò è ricoverato e piantonato. Entri travestito e lo porti via prima che arrivi Furio.

**15. Alleanze** *(già approvata)*
Ottavio o Rizzo: la scelta decide le prossime cinque missioni.

**16. Oro** *(nuova, rapina: gioielleria grande al centro commerciale)*
Per attaccare il Guapo servono mezzi.
- *Con Ottavio:* colpo a tutta forza, quattro uomini, fuga tra i parcheggi.
- *Con Rizzo:* la gioielleria ricicla i soldi del Guapo. Devi prendere solo i libri contabili, senza uccidere nessuno.

**17. Il deposito** *(nuova)*
Le armi dei Fusinati sono in un capannone a Malcontenta. Ti infili, piazzi le cariche, esci. Furio ti vede tra le fiamme e perde la testa: da qui in poi è una cosa personale.

**18. Fusina** *(già approvata)*
Assalto al porto di notte, versione Ottavio o Rizzo. Muore Furio.

**19. L'ultima corsa** *(prima metà del vecchio finale)*
Il Guapo scappa. Inseguimento da Fusina alla Riviera, di notte, contro i suoi SUV e i posti di blocco.

**20. Resa dei conti** *(seconda metà del vecchio finale)*
Assalto alla villa. **Finale A "Re della Riviera"** con l'unica frase di Santiago, oppure **Finale B "Fuori"**. Identici a quelli approvati.

**Rapine in totale: 5**, ognuna giocata in modo diverso: tabaccheria (3), gioielleria veloce (5), portavalori (8), banca con due piani (11), gioielleria grande (16).

**Cosa cambia rispetto alla trama approvata**
- La polizia c'è sempre, dalla missione 1, invece di comparire dalla 6.
- Nel Tradimento vai a pagare il debito, non a rubare un carico.
- Il finale è diviso in due missioni.
- Attività coinvolte: tutte inventate, come già deciso. Nessun negozio vero ha un ruolo nella storia.

---

## 6. Cosa serve per singole missioni

| Serve | Per le missioni |
|---|---|
| Notte | 4, 11, 18, 19 |
| Guida della barca | 9, 13 |
| Interno grande (villa) | 9, 20 |
| Interni di ospedale e deposito | 14, 17 |
| Mappa allargata a est fino a Fusina | 18, 19 |
| Mappa allargata a ovest verso Dolo | 15 |
| Territori delle gang | 6, 15 |

Per allargare la mappa serve scaricare altri dati gratuiti da OpenStreetMap. È l'unico download previsto.

## 7. Rischi

- **Fluidità su iPhone:** polizia, inseguimenti e compagni insieme sono la parte più pesante. Misuro dopo ogni fase e riduco il numero di agenti prima di togliere altro.
- **Guida della polizia:** è la parte più difficile da far sembrare intelligente. Fatta per prima: in 10 minuti simulati di inseguimento nessuna pattuglia è rimasta incastrata.
- **Molto lavoro in poche mani:** per questo le missioni arrivano a gruppi giocabili, non tutte alla fine.

## 8. Da decidere

Se non dici niente seguo la colonna "Consiglio".

| # | Domanda | Consiglio |
|---|---|---|
| 1 | Ti va bene la storia così, con i cambi elencati sopra? | aspetto il tuo sì prima di scrivere le missioni |
| 2 | Arresto: cosa perdi? | 10% dei contanti e le munizioni, non le armi |
| 3 | Fusina: allargare la mappa o porto finto al bordo? | allargare, così il porto è quello vero |
| 4 | Gioiellerie e banche aggiunte con nomi inventati? | sì, niente marchi veri da rapinare |
| 5 | Suoni (sirene, spari, telefono)? Oggi il gioco è muto | non previsti: dimmi se li vuoi |
