// Novità: messaggio che si apre da solo sul menu principale la prima volta dopo un aggiornamento.
// Per mostrarne uno nuovo basta cambiare NEWS_ID e l'elenco.
export const NEWS_ID = '2026-12-23';

const NEWS: [string, string[]][] = [
  ['Missioni secondarie', [
    '14 missioni da cinque personaggi che ti aspettano in giro per Mira (segnalini azzurri)',
    'Gare, pedinamenti, foto di nascosto, trattori e oche in autostrada, con tre veicoli unici in premio',
    'Finita una missione, lo stesso personaggio ne ha un\'altra dopo 10 minuti',
  ]],
  ['Telefono', [
    'Messaggi, chiamate, lavori, taxi, e Nicolò che ti riporta l\'auto',
    'Case, ville, garage e attività da comprare, concessionaria e banca col debito a rate',
  ]],
  ['Auto e strade', [
    '30 auto rifatte da zero, con tre supercar nuove e il tachimetro',
    'Traffico e inseguimenti più credibili, polizia più calma',
    'Navigatore con svolte e nomi delle vie',
    'Le auto parcheggiate sono chiuse: unisci i fili prima che torni il proprietario',
    'Quando rientri nel gioco trovi la tua auto accanto',
  ]],
  ['Negozi e vestiti', [
    '177 capi in 9 stili di negozi e 30 costumi già nell\'armadio',
    'Nei negozi si comprano cibo e oggetti; dal tabaccaio 14 puff e il gratta e vinci',
    'Al bar e al ristorante ci si siede e si mangia',
  ]],
  ['In giro per Mira', [
    'Pioggia e nebbia, con l\'asfalto bagnato',
    'Panchine per riposarsi, cestini da frugare, distributori automatici',
    'Minigiochi per la centralina e il trapano nelle rapine',
    'Uscita dall\'ospedale dopo la morte, col conto da pagare',
  ]],
];

export const newsHtml = () => NEWS.map(([t, l]) => `<h3>${t}</h3><ul>${l.map((s) => `<li>${s}</li>`).join('')}</ul>`).join('');
export const newsUnread = () => localStorage.getItem('gtm-novita') !== NEWS_ID;
export const newsRead = () => localStorage.setItem('gtm-novita', NEWS_ID);
