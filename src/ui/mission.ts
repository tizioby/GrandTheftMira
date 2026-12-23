// Interfaccia delle missioni: obiettivo con tempo e barra, sottotitoli, scelte, bande nere delle scene, cartelli di inizio e fine.
import type { Option } from '../story/mission';

const el = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const eur = (n: number) => '€ ' + n.toLocaleString('it-IT', { useGrouping: 'always' } as object);
/** secondi per leggere una battuta */
export const readTime = (t: string) => Math.max(1.8, 1.1 + t.length * 0.052);

export class MissionUi {
  private top = el('mi-top', '<b></b><div class="mi-info"><span class="mi-time"></span><span class="mi-pos"></span></div><div class="mi-meter"><small></small><i><u></u></i></div>');
  private sub = el('mi-sub');
  private cine = el('cine mi-cine', '<div class="mi-big"><b></b><small></small></div><button class="mi-skip">Salta scena</button>');
  private box = el('mi-choice');
  private card = el('mi-card');
  private cardT = 0;
  private picks: (() => void)[] = [];
  onNext: () => void = () => {};
  onSkip: () => void = () => {};
  /** una finestra con dei bottoni è aperta: il gioco sta fermo */
  modal = false;

  constructor(hud: HTMLElement, private touch: boolean) {
    hud.append(this.top); document.body.append(this.cine, this.sub, this.box, this.card);
    this.cine.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (!(e.target as HTMLElement).closest('button')) this.onNext(); });
    const skip = this.cine.querySelector('button')!; if (!touch) skip.textContent = 'X: salta scena';
    skip.addEventListener('click', () => this.onSkip());
    for (const b of [this.box, this.card]) b.addEventListener('pointerdown', (e) => e.stopPropagation());
    addEventListener('keydown', (e) => {
      if (this.picks.length) {
        const i = e.code === 'Enter' || e.code === 'NumpadEnter' ? 0 : ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].indexOf(e.code) % 3;
        if (i >= 0 && this.picks[i]) { e.stopImmediatePropagation(); this.picks[i](); }
        else if (e.code !== 'Escape' && e.code !== 'KeyP') e.stopImmediatePropagation();
      } else if (this.cine.classList.contains('on')) {
        if (e.code === 'KeyX') { e.stopImmediatePropagation(); this.onSkip(); }
        else if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') { e.stopImmediatePropagation(); if (!e.repeat) this.onNext(); }
      }
    }, true);
  }
  objective(t: string) { const b = this.top.querySelector('b')!; if (b.textContent !== t) { b.textContent = t; this.top.classList.toggle('on', !!t); this.top.classList.remove('new'); void this.top.offsetWidth; this.top.classList.add('new'); } }
  time(s: number | null) { const e = this.top.querySelector<HTMLElement>('.mi-time')!, t = s === null ? '' : mmss(Math.max(0, Math.ceil(s))); if (e.textContent !== t) e.textContent = t; e.classList.toggle('low', s !== null && s < 20); }
  place(t: string) { const e = this.top.querySelector('.mi-pos')!; if (e.innerHTML !== t) e.innerHTML = t; }
  private lastMeter = '';
  meter(name: string | null, v = 0) {
    const k = name === null ? '' : `${name}${Math.round(v)}`; if (k === this.lastMeter) return; this.lastMeter = k;
    const m = this.top.querySelector<HTMLElement>('.mi-meter')!; m.classList.toggle('on', name !== null); if (name === null) return;
    m.querySelector('small')!.textContent = name; const u = m.querySelector('u')!; u.style.width = `${Math.max(0, v)}%`; u.className = v < 30 ? 'low' : v < 60 ? 'mid' : '';
  }
  say(who: string, text: string) { this.sub.innerHTML = text ? `<span>${who ? `<b>${who}</b>` : ''}${text}</span>` : ''; }
  scene(on: boolean) { this.cine.classList.toggle('on', on); this.sub.classList.toggle('low', on); if (!on) { this.big(null); this.page(null); } }
  big(t: [string, string] | null) { const b = this.cine.querySelector<HTMLElement>('.mi-big')!; b.classList.toggle('on', !!t); if (t) { b.querySelector('b')!.textContent = t[0]; b.querySelector('small')!.textContent = t[1]; } }
  /** prima pagina del giornale */
  page(p: { title: string; sub: string; img: string } | null) {
    let e = this.cine.querySelector<HTMLElement>('.mi-page'); if (!p) { e?.remove(); return; }
    if (!e) { e = el('mi-page'); this.cine.append(e); }
    e.innerHTML = '<h1>La Voce del Brenta</h1><h2></h2><img alt=""><p></p>'; e.querySelector('h2')!.textContent = p.title; e.querySelector('p')!.textContent = p.sub; e.querySelector('img')!.src = p.img;
  }
  private free() { if (document.pointerLockElement) document.exitPointerLock(); }
  choose(ask: string, options: Option[], money: number): Promise<Option> {
    this.free(); this.modal = true;
    return new Promise((done) => {
      const list = options.filter((o) => (o.min ?? 0) <= money);
      this.box.innerHTML = `<p>${ask}</p>` + list.map((o, i) => `<button><b>${this.touch ? '' : `<em>${i + 1}</em>`}${o.label}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</button>`).join('');
      const go = (o: Option) => { this.picks = []; this.box.classList.remove('on'); this.modal = false; done(o); };
      this.picks = list.map((o) => () => go(o));
      this.box.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => this.picks[i]?.()));
      this.box.classList.add('on');
    });
  }
  /** cartello che se ne va da solo: titolo della missione, o missione compiuta */
  title(small: string, big: string, rows: [string, string][] = [], secs = 4) {
    this.card.className = `mi-card on${rows.length ? ' done' : ''}`; this.cardT = secs;
    this.card.innerHTML = `<small>${small}</small><b>${big}</b>${rows.map(([a, b]) => `<p><span>${a}</span><em>${b}</em></p>`).join('')}`;
  }
  /** fallita: riprova o lascia */
  failed(title: string, why: string): Promise<boolean> {
    this.free(); this.modal = true; this.cardT = 0;
    return new Promise((done) => {
      this.card.className = 'mi-card on fail';
      this.card.innerHTML = `<small>${title}</small><b>Missione fallita</b><i>${why}</i><div><button>${this.touch ? '' : '<em>1</em>'}Riprova</button><button class="dim">${this.touch ? '' : '<em>2</em>'}Lascia stare</button></div>`;
      const go = (v: boolean) => { this.picks = []; this.modal = false; this.card.classList.remove('on'); done(v); };
      this.picks = [() => go(true), () => go(false)];
      this.card.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => this.picks[i]?.()));
    });
  }
  tick(dt: number) { if (this.cardT > 0 && (this.cardT -= dt) <= 0) this.card.classList.remove('on'); }
  clear() { this.picks = []; this.modal = false; this.box.classList.remove('on'); this.card.classList.remove('on'); this.objective(''); this.time(null); this.place(''); this.meter(null); this.say('', ''); this.scene(false); }
}
