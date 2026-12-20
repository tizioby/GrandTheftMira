// Rapine difficili: banche e gioiellerie. Guardie armate, allarme che chiama subito la polizia (senza testimoni): suona
// solo toccando le vetrine o attaccando il trapano al caveau, e si spegne prima dalla centralina col disturbatore.
// Un'arma o degli spari fanno reagire le guardie, non l'allarme (tranne in caserma). Le stanze le costruisce interior.ts (vault, cases, posts).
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
/** secondi per spegnere l'allarme dalla centralina, e quanto ci mette una guardia a riconoscere chi sta accovacciato */
const JAM = 6, NOTICE_LOW = 1.4;
const CAN_DRILL = 'gtm-trapano', CAN_JAM = 'gtm-disturbatore';
/** il disturbatore lo dà Nicolò prima della prima gioielleria (missione "Vetrine") */
export const hasJammer = () => localStorage.getItem(CAN_JAM) === '1';
export const giveJammer = () => localStorage.setItem(CAN_JAM, '1');
export const DRILL_PRICE = 2500;
export const hasDrill = () => localStorage.getItem(CAN_DRILL) === '1';
export const buyDrill = () => localStorage.setItem(CAN_DRILL, '1');
/** chiude dopo il colpo (la caserma no) */
export const isSecure = (t?: string) => !!t && t in ALARM && t !== 'caserma';

const amount = ([a, b]: number[]) => Math.round((a + Math.random() * (b - a)) / 10) * 10;

export class Heist {
  alarm = false;
  /** allarme spento dalla centralina: vetrine e trapano non chiamano più nessuno */
  off = false;
  /** le guardie hanno reagito */
  private roused = false;
  /** secondi di lavoro sulla centralina; sta lavorando adesso */
  private jam = 0;
  jamming = false;
  /** scoperto mentre ci lavorava: bisogna lasciare e ripremere il tasto */
  private caught = false;
  private robbed = false;
  /** colpo cominciato (allarme, vetrina rotta, soldi presi): da adesso il negozio resta chiuso */
  onHit?: () => void;
  onMoney?: (n: number) => void;
  onToast?: (t: string) => void;
  private active = false;
  private t = 0;
  /** 0..1: quanto le guardie hanno notato Santiago */
  notice = 0;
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
    this.alarm = this.jammed = this.off = this.roused = this.jamming = this.robbed = this.caught = false; this.jam = 0; this.drill = -1; this.notice = 0; this.t = 0;
    this.jamAt = DRILL * (0.35 + Math.random() * 0.35);
  }
  leave() { this.active = this.jamming = false; this.notice = 0; this.el.classList.remove('on'); }

  trigger() {
    if (!this.active || this.alarm) return;
    const a = ALARM[this.room.shop!.shop.t];
    this.alarm = true; this.notice = 0;
    this.rouse(); this.struck();
    this.police.alarm(a.stars, a.delay);
    this.onToast?.('Allarme!');
  }
  /** le guardie impugnano le armi, gli altri in ginocchio: la polizia arriva solo se qualcuno telefona */
  private rouse() {
    if (this.roused) return;
    this.roused = true; this.notice = 0;
    this.people.alertGuards();
  }
  private struck() { if (!this.robbed && this.room.shop!.shop.t !== 'caserma') { this.robbed = true; this.onHit?.(); } }
  /** violenza vista da tutti (spari, feriti, cassa svuotata): in caserma è subito allarme, altrove reagiscono le guardie */
  provoke() {
    if (!this.active) return;
    if (this.room.shop!.shop.t === 'caserma') this.trigger(); else this.rouse();
  }
  /** vetrina colpita o trapano attaccato: il sensore suona, se non l'hanno spento */
  private sensor() { if (this.off) { this.rouse(); this.struck(); } else this.trigger(); }

  /** ogni fotogramma dentro un negozio; gun: Santiago ha un'arma in mano; held: sta tenendo premuto il tasto azione */
  update(dt: number, x: number, z: number, gun: boolean, held = false) {
    if (!this.active) return;
    this.t += dt;
    const box = this.room.panel, near = !!box && !this.alarm && !this.off && Math.hypot(box.x - x, box.z - z) < 1.15;
    if (!held) this.caught = false;
    this.jamming = near && held && !this.caught && hasJammer();
    if (this.jamming) {
      this.jam += dt;
      if (this.jam >= JAM) { this.off = true; this.jamming = false; this.dropBox(); this.onToast?.('Allarme disattivato'); }
    }
    if (box) (box.led.material as THREE.MeshBasicMaterial).color.setHex(this.off ? 0x35e06a : this.jamming ? (this.t % 0.3 < 0.15 ? 0xffc02d : 0x332200) : this.alarm && this.t % 0.4 < 0.2 ? 0x330008 : 0xff2d3c);
    // le guardie non aspettano: vista l'arma, o le mani sulla centralina, un attimo e sparano
    if (!this.alarm && !this.roused) {
      const k = gun || this.jamming ? this.people.guardsNotice(this.room) : 0;
      this.notice = k > 0 ? this.notice + (dt * k) / (this.people.foe.low ? NOTICE_LOW : NOTICE) : Math.max(0, this.notice - dt * 0.7);
      if (this.notice >= 1) { this.caught = true; this.jamming = false; this.provoke(); } // scoperto: lascia la centralina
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
    const work = near && hasJammer();
    const text = work ? (this.jamming ? 'Disattivo l\'allarme' : 'Tieni premuto per disattivare') : drilling ? (this.jammed ? 'Trapano inceppato: sbloccalo' : 'Trapano al lavoro') : this.alarm ? 'Allarme' : '';
    if (text !== this.last) {
      this.last = text; this.text.textContent = text;
      this.el.classList.toggle('bar', drilling || work); this.el.classList.toggle('bad', this.jammed && drilling && !work);
    }
    this.el.classList.toggle('on', !!text);
    if (drilling || work) this.bar.style.width = `${Math.round((work ? this.jam / JAM : this.drill / DRILL) * 100)}%`;
  }

  /** la centralina non serve più */
  private dropBox() { const p = this.room.points.find((q) => q.id === 'centralina'); if (p) this.room.removePoint(p); }

  /** tasto azione su un punto della stanza; vero se era roba della rapina */
  use(p: { id: string; i?: number }) {
    if (p.id === 'trapano') {
      if (this.drill < 0 && !hasDrill()) { this.onToast?.('Serve un trapano: lo vendono in armeria'); return true; }
      if (this.drill < 0) { this.drill = 0; this.sensor(); }
      this.jammed = false;
      this.room.removePoint(p);
    } else if (p.id === 'centralina') {
      if (this.alarm) this.onToast?.('Troppo tardi: sta già suonando');
      else if (!hasJammer()) this.onToast?.('Serve un disturbatore');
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
    this.sensor(); // anche solo colpirla fa partire il sensore
    this.room.damageCase(i, dmg);
  }
}
