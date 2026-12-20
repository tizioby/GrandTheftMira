// Rapine difficili: banche e gioiellerie. Guardie armate, allarme che chiama subito la polizia (senza testimoni),
// caveau da aprire col trapano, vetrine da rompere. Le stanze le costruisce interior.ts (vault, cases, posts).
import * as THREE from 'three';
import type { Interior } from '../world/interior';
import type { Police } from './police';
import type { People } from './people';

/** allarme: stelle, e secondi prima che gli agenti entrino */
const ALARM: Record<string, { stars: number; delay: number }> = { banca: { stars: 4, delay: 25 }, gioielleria: { stars: 3, delay: 22 }, caserma: { stars: 3, delay: 12 } };
/** minuti di chiusura dopo il colpo */
export const CLOSED_MIN = 30;
/** secondi di lavoro del trapano, e quanto ci mette una guardia ad accorgersi di un'arma in mano */
const DRILL = 60, NOTICE = 0.9;
/** soldi: ogni mucchio del caveau (sono quattro), ogni vetrina (sono dieci) */
const STACK = [4000, 7500], CASE = [300, 1200];
const CAN_DRILL = 'gtm-trapano';
export const DRILL_PRICE = 2500;
export const hasDrill = () => localStorage.getItem(CAN_DRILL) === '1';
export const buyDrill = () => localStorage.setItem(CAN_DRILL, '1');
/** chiude dopo il colpo (la caserma no) */
export const isSecure = (t?: string) => !!t && t in ALARM && t !== 'caserma';

const amount = ([a, b]: number[]) => Math.round((a + Math.random() * (b - a)) / 10) * 10;

export class Heist {
  alarm = false;
  /** allarme partito in questo negozio: da adesso resta chiuso */
  onAlarm?: () => void;
  onMoney?: (n: number) => void;
  onToast?: (t: string) => void;
  private active = false;
  private t = 0;
  private notice = 0;
  /** trapano: secondi fatti (-1 = non montato), quando si inceppa, se è fermo */
  private drill = -1;
  private jamAt = 0;
  private jammed = false;
  private el = document.createElement('div');
  private text: HTMLElement;
  private bar: HTMLElement;
  private last = '';

  constructor(hud: HTMLElement, private room: Interior, private people: People, private police: Police) {
    this.el.className = 'heist';
    this.el.innerHTML = '<span></span><u><b></b></u>';
    this.text = this.el.querySelector('span')!; this.bar = this.el.querySelector('b')!;
    hud.appendChild(this.el);
  }

  /** appena entrati in un negozio */
  enter() {
    this.active = (this.room.shop?.shop.t ?? '') in ALARM;
    this.alarm = this.jammed = false; this.drill = -1; this.notice = 0; this.t = 0;
    this.jamAt = DRILL * (0.35 + Math.random() * 0.35);
  }
  leave() { this.active = false; this.el.classList.remove('on'); }

  trigger() {
    if (!this.active || this.alarm) return;
    const a = ALARM[this.room.shop!.shop.t];
    this.alarm = true;
    this.people.alertGuards();
    this.police.alarm(a.stars, a.delay);
    this.onToast?.('Allarme!');
    this.onAlarm?.();
  }

  /** ogni fotogramma dentro un negozio; gun: Santiago ha un'arma in mano */
  update(dt: number, x: number, z: number, gun: boolean) {
    if (!this.active) return;
    this.t += dt;
    // le guardie non aspettano: vista l'arma, un attimo e sparano
    if (!this.alarm) {
      this.notice = gun && this.people.guardSees(x, z, this.room) ? this.notice + dt : Math.max(0, this.notice - dt);
      if (this.notice > NOTICE) this.trigger();
    }
    this.room.alarmLight(this.alarm, this.t);
    if (this.drill >= 0 && this.drill < DRILL && !this.jammed) {
      const before = this.drill;
      this.drill += dt;
      if (before < this.jamAt && this.drill >= this.jamAt) { this.jammed = true; this.room.addPoint('trapano', 'Sblocca'); this.onToast?.('Il trapano si è inceppato'); }
      if (this.drill >= DRILL) { this.room.openVault(); this.onToast?.('Caveau aperto'); }
    }
    const drilling = this.drill >= 0 && this.drill < DRILL;
    this.room.animateVault(dt, drilling, !this.jammed, this.t);
    const text = drilling ? (this.jammed ? 'Trapano inceppato: sbloccalo' : 'Trapano al lavoro') : this.alarm ? 'Allarme' : '';
    if (text !== this.last) {
      this.last = text; this.text.textContent = text;
      this.el.classList.toggle('bar', drilling); this.el.classList.toggle('bad', this.jammed && drilling);
    }
    this.el.classList.toggle('on', !!text);
    if (drilling) this.bar.style.width = `${Math.round((this.drill / DRILL) * 100)}%`;
  }

  /** tasto azione su un punto della stanza; vero se era roba della rapina */
  use(p: { id: string; i?: number }) {
    if (p.id === 'trapano') {
      if (this.drill < 0 && !hasDrill()) { this.onToast?.('Serve un trapano: lo vendono in armeria'); return true; }
      if (this.drill < 0) { this.drill = 0; this.trigger(); }
      this.jammed = false;
      this.room.removePoint(p);
    } else if (p.id === 'caveau') { this.room.takeStack(p); this.onMoney?.(amount(STACK)); }
    else if (p.id === 'gioielli') { this.room.takeJewels(p); this.onMoney?.(amount(CASE)); }
    else return false;
    return true;
  }

  /** proiettile da a a b contro le vetrine */
  shot(a: THREE.Vector3, b: THREE.Vector3, dmg: number) { this.hit(this.room.caseOnLine(a, b), dmg); }
  /** pugno o coltellata alla vetrina che si ha davanti */
  punch(x: number, z: number, heading: number, dmg: number) { this.hit(this.room.caseAhead(x, z, heading), dmg); }
  private hit(i: number, dmg: number) {
    if (i < 0) return;
    this.trigger(); // anche solo colpirla fa partire il sensore
    this.room.damageCase(i, dmg);
  }
}
