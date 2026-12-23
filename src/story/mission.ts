// Formato delle missioni (public/missions/<id>.json): fermate sulla strada, attori, auto e una lista di passi.
// Le posizioni delle scene sono relative a una fermata: [verso il marciapiede, altezza, avanti lungo la strada].
import type { Look } from '../player/outfit';
import type { Clue } from './things';

/** auto accostata (x, z, h): il marciapiede è alla sua destra */
export interface Stop { x: number; z: number; h: number }
export type V3 = [number, number, number];
/** una battuta: chi parla, e cosa dice */
export type LineOf = [string, string];
/** cose che succedono all'inizio di un'inquadratura; `a` = direzione rispetto alla strada (0 avanti, -1.57 verso il marciapiede) */
export type Act =
  | ['put', string, number, number, number] // chi, lato, avanti, a
  | ['walk', string, number, number, number, number?] // chi, lato, avanti, velocità, a
  | ['face', string, string]
  | ['sit', string, string, 'davanti' | 'dietro'] // chi, auto
  | ['off', string]
  | ['car', string, number, number, number] // auto, lato, avanti, a
  | ['uncar', string];
export interface Shot { c: V3; c2?: V3; l: V3 | string; lines?: LineOf[]; s?: number; big?: [string, string]; do?: Act[] }
export interface Option { label: string; sub?: string; set: string; /** soldi che servono per sceglierla */ min?: number; /** soldi che si pagano subito */ pay?: number }
export interface Point { at: string; car?: string; riders?: [string, 'davanti' | 'dietro'][]; hour?: number }
export interface Base {
  /** solo se è vera (o falsa, con !) la scelta fatta prima */
  if?: string;
  /** punto da cui si riprende dopo un fallimento */
  cp?: Point;
}
export interface Chase { cars: { id: string; model: string; paint: number }[]; /** m/s */ max: number; ram?: boolean; /** inseguono come la polizia a tre stelle (npc/hunt.ts): si seminano nascondendosi; max e ram non contano */ cops?: boolean; /** posti relativi alla fermata di partenza; se no arrivano da dietro */ from?: { at: string; put: [number, number, number][] }; /** metri da fare prima che arrivino */ after?: number; text: string; lost?: LineOf[]; caught?: string; /** non si arriva con loro addosso */ must?: boolean }
export type Step = Base & (
  | { t: 'scene'; at: string; shots: Shot[]; choice?: { ask: string; options: Option[] }; hour?: number; /** scena finale: l'auto della missione resta dov'è */ keep?: boolean }
  | { t: 'enter'; car: string; text: string; /** va bene anche l'auto di Santiago, se è qui vicino */ own?: boolean }
  | { t: 'drive'; to: string; text: string; say?: LineOf[]; time?: number; /** il tempo continua dal passo prima */ sameTime?: boolean; late?: string; chase?: Chase; toFoot?: boolean; /** metri: poi si passa al passo dopo, anche senza essere arrivati */ until?: number }
  | { t: 'pull'; text: string }
  | { t: 'lose'; text: string; say?: LineOf[]; chase: Chase }
  | { t: 'race'; to: string; text: string; rivals: { id: string; who?: string; model: string; paint: number; side: number; max: number }[]; say?: LineOf[]; /** tracciato libero (x, z), anche fuori strada: niente percorso automatico, tutti in riga alla partenza */ path?: [number, number][]; laps?: number; /** metri fra una colonna e l'altra */ gap?: number; /** balle ai bordi */ bales?: [number, number][]; /** in fondo al cartello di chi perde */ lost?: string }
  /** cerca una cosa nascosta, a piedi o con qualsiasi auto: (x, z, verso), e la zona da frugare sulla minimappa */
  | { t: 'find'; text: string; thing: Clue; at: [number, number, number]; zone: [number, number, number]; found?: LineOf[]; say?: LineOf[] }
  /** riporta le oche nel recinto (x, z, verso dell'apertura) prima che scada il tempo */
  | { t: 'geese'; text: string; at: [number, number][]; pen: [number, number, number]; time: number; /** quante se ne possono perdere */ spare: number; late: string; say?: LineOf[] }
  | { t: 'cops'; stars: number; text: string; say?: LineOf[] }
);
export interface Mission {
  id: string; numero: number; titolo: string;
  /** chi la dà */
  da: string;
  dopo?: string;
  stops: Record<string, Stop>;
  /** aspetto degli attori */
  cast: Record<string, { n: string; f: boolean; skin: number; look: Look; k?: number; /** ha una borsa in mano */ bag?: boolean }>;
  cars: Record<string, { model: string; paint: number; taxi?: boolean }>;
  /** auto già ferme dove aspetta chi dà la missione, e dove sta lui */
  start: { at: string; car?: string; put: [number, number, number] };
  /** barra in alto: calma della passeggera, o carrozzeria */
  meter?: { k: 'calma' | 'auto'; n: string; fail: string; /** attore che deve essere a bordo */ who?: string; car?: string };
  steps: Step[];
  /** paga: base, e aggiunte secondo le scelte o la barra */
  pay: { why: string; base: number; if?: Record<string, number>; /** la paga scende con la barra */ byMeter?: number; perfect?: number };
  gift?: { k: 'auto'; model: string; paint: number; text: string; cash: number; if?: string } | { k: 'nota'; text: string };
  end: Record<string, string>;
}
/** punto di una scena → mondo */
export function local(s: Stop, side: number, fwd: number) { const a = Math.sin(s.h), b = Math.cos(s.h); return { x: s.x - b * side + a * fwd, z: s.z + a * side + b * fwd }; }
/** voce dell'elenco (index.json) */
export interface Entry { id: string; numero: number; titolo: string; da: string; dopo?: string; x: number; z: number; luogo: string }
