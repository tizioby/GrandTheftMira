// Chi scrive e chiama al telefono. Santiago non parla mai: risponde, ascolta, riaggancia.
// `BEATS` arrivano da soli, in ordine, nei momenti tranquilli (`after` = secondi di gioco tranquillo dal precedente).
export const WHO = {
  nicolo: { n: 'Nicolò', c: '#ff8ac4' },
  furio: { n: 'Furio', c: '#ff5d5d' },
  auto: { n: 'Autosalone Laguna', c: '#4cc9f0' },
  case: { n: 'Immobiliare Brenta', c: '#ffc23d' },
  taxi: { n: 'Taxi Riviera', c: '#ffe14d' },
  conti: { n: 'Studio Contarin', c: '#7dd3a8' },
  avvocato: { n: 'Avvocato Renier', c: '#a99bff' },
  merlo: { n: 'Il Merlo', c: '#9aa4b2' },
} as const;
export type Who = keyof typeof WHO;

export interface Beat { id: string; who: Who; after: number; /** messaggio */ text?: string; /** missione proposta nel messaggio (public/missions/index.json) */ job?: string; /** telefonata: battute */ call?: string[] }
export const BEATS: Beat[] = [
  { id: 'nicolo-1', who: 'nicolo', after: 12, text: 'Sei tornato davvero. Ti ho tenuto da parte una cosa. Quando scendi dal treno passa da me in officina.', job: 'm01' },
  { id: 'nicolo-2', who: 'nicolo', after: 50, call: [
    'Santiago. Allora funziona, \'sto telefono.',
    'Ti ho messo due numeri: uno vende macchine, l\'altro case. Paghi e non fanno domande.',
    'In strada ti tengo d\'occhio una macchina sola. Se ne vuoi di più, comprati un garage.',
    'Vabbè. Ci sentiamo.',
  ] },
  { id: 'furio-1', who: 'furio', after: 90, text: 'Ottantamila, Donini. Si può pagare anche a rate, dalla banca del telefono. Il Guapo preferisce tutto insieme.' },
  { id: 'nicolo-3', who: 'nicolo', after: 60, text: 'Se resti a piedi guarda nei Contatti: una delle tue macchine te la porto io. Sennò c\'è il taxi.' },
];
/** contatti utili: quelli con `after` si sbloccano finita quella missione (numeri di PIANO.md) e si presentano con un messaggio */
export interface Contact { who: Who; does: string; s: 'bring' | 'taxi' | 'lawyer' | 'tips'; after?: string; hello?: string }
export const CONTACTS: Contact[] = [
  { who: 'nicolo', does: 'Ti porta una delle tue auto', s: 'bring' },
  { who: 'taxi', does: 'Ti porta dove vuoi', s: 'taxi' },
  { who: 'avvocato', does: 'Stelle e multe', s: 'lawyer', after: 'm05', hello: 'Avvocato Renier. Ho letto della gioielleria, complimenti per la discrezione. Quando la polizia la cerca, mi chiami: a pagamento, si parla con tutti.' },
  { who: 'merlo', does: 'Dove conviene colpire', s: 'tips', after: 'm06', hello: 'Al mercato mi hanno parlato di te. Io sto seduto e guardo chi porta i soldi dove. Se ti interessa, costa poco.' },
];
const eur = (n: number) => '€ ' + n.toLocaleString('it-IT', { useGrouping: 'always' } as object);
/** risposta di Furio a una rata */
export const debtText = (paid: number, left: number) => (left ? `Arrivati ${eur(paid)}. Ne mancano ${eur(left)}.` : 'Ottantamila. Tutti. Il Guapo li ha fatti contare due volte.');
