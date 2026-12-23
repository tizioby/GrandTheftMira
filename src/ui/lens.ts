// Mirino della macchina fotografica (missioni): cornice, cosa serve nella foto, pulsante per chiudere, stampa della foto appena fatta.
export class Lens {
  open = false;
  onShoot: () => void = () => {};
  onClose: () => void = () => {};
  private el = document.createElement('div');
  private out = document.createElement('div');
  private t = 0;
  constructor(touch: boolean) {
    this.el.className = 'lens'; this.out.className = 'lens-out';
    this.el.innerHTML = `<i></i><i></i><i></i><i></i><u></u><p></p><button>${touch ? 'Metti via' : 'Q: metti via'}</button>`;
    document.body.append(this.el, this.out);
    this.el.querySelector('button')!.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.onClose(); });
    addEventListener('keydown', (e) => { if (this.open && e.code === 'KeyQ') { e.stopImmediatePropagation(); this.onClose(); } }, true);
    if (!touch) addEventListener('mousedown', (e) => { if (this.open && e.button === 0 && document.pointerLockElement) this.onShoot(); });
  }
  show(on: boolean) { if (on === this.open) return; this.open = on; this.el.classList.toggle('on', on); document.body.classList.toggle('lens-on', on); }
  /** cosa si vede: `ok` = la foto verrebbe buona */
  hint(t: string, ok: boolean) { const p = this.el.querySelector('p')!; if (p.textContent !== t) p.textContent = t; this.el.classList.toggle('ok', ok); }
  flash() { this.el.classList.remove('shot'); void this.el.offsetWidth; this.el.classList.add('shot'); }
  /** la foto stampata, in un angolo per qualche secondo */
  print(img: string, label: string) { this.out.innerHTML = ''; const i = new Image(), b = document.createElement('b'); i.src = img; b.textContent = label; this.out.append(i, b); this.out.classList.add('on'); this.t = 2.6; }
  tick(dt: number) { if (this.t > 0 && (this.t -= dt) <= 0) this.out.classList.remove('on'); }
}
