# Auto

Percorsi relativi a `src/`.

- `vehicle/` auto e fisica arcade (`car.ts`: curve limitate dall'aderenza, derapata col freno a mano, carrozzeria che si inclina; le ruote si disegnano dopo che l'auto guidata si è mossa); `models.ts` 30 modelli costruiti dal codice con nomi inventati (guida, colori, cerchi `STOCK`, officina, materiale), ognuno sulle forme di un'auto vera in `bodies.ts` (misure, vetri, fari, griglie; il modello vero è nel commento) fatte da `shell.ts` (due gusci su cui `cut` ritaglia vetri, fari, fessure e passaruota; `wing` = alettone di serie; il modello pieno si sfoltisce nel worker di `lod.ts`, `FINE`); `traffic.ts` traffico su un grafo delle strade carrabili (non quelle strette, segnate `nr` in `props.ts`), auto parcheggiate che diventano vere quando si rubano
