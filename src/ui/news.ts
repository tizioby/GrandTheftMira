// Novità: messaggio che si apre da solo sul menu principale la prima volta dopo un aggiornamento.
// Per mostrarne uno nuovo basta cambiare NEWS_ID e l'elenco.
export const NEWS_ID = '2026-12-20';

const NEWS: [string, string[]][] = [
  ['Una Mira nuova', [
    'Centro, 85 ville e palazzi, 14 chiese e 368 ponti rifatti',
    'Vetrine, supermercati, benzinai, scuole, campagna e porto di Marghera',
    'Giorno e notte: 24 ore in 20 minuti, con lampioni e finestre accese',
  ]],
  ['Si entra dentro', [
    'Municipio, chiesa di San Nicolò, Villa Widmann, caserma, Casa della salute, fabbrica Brentol, supermercato, capannone e centro commerciale',
    'Negozi più grandi e tutti diversi',
  ]],
  ['Polizia e rapine', [
    'Stelle da 1 a 5, inseguimenti, posti di blocco e arresto con risveglio in cella',
    'Da 2 stelle girano pattuglie anche fuori dal cerchio: se ti vedono, si sposta su di te',
    '3 banche e 5 gioiellerie: l\'allarme suona se tocchi vetrine o caveau, ma si può spegnere dalla centralina col disturbatore (Pausa → Cheat)',
    'Clienti e negozianti si arrendono, ma qualcuno telefona o reagisce',
  ]],
  ['Santiago', [
    'Accovacciarsi per non farsi notare: tasto C o Giù',
    'Scavalcare muretti, panchine e banconi: salta quando ci sei davanti',
    'Coltello e animazioni nuove per pugni, salto e capriola',
  ]],
  ['Sport e guida', [
    'Calcio, basket, tennis, corsa, nuoto, skate e parchi giochi: si usano davvero',
    'Guida migliorata, volante e pedali nuovi su telefono, trattori da rubare nei campi',
    'Gioco più fluido su iPhone',
  ]],
];

export const newsHtml = () => NEWS.map(([t, l]) => `<h3>${t}</h3><ul>${l.map((s) => `<li>${s}</li>`).join('')}</ul>`).join('');
export const newsUnread = () => localStorage.getItem('gtm-novita') !== NEWS_ID;
export const newsRead = () => localStorage.setItem('gtm-novita', NEWS_ID);
