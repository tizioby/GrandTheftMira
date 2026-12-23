// Rubare un'auto parcheggiata: è chiusa, si uniscono i fili dell'accensione (minigioco `accensione`) prima che torni il proprietario,
// che arriva a piedi da una ventina di metri. Una scintilla sbagliata lo fa correre. Se arriva, chiama la polizia o reagisce.
import type { ChunkManager } from '../world/chunks';
import type { Santiago } from '../player/santiago';
import type { People, Person } from '../npc/people';
import type { Police } from '../npc/police';
import type { MiniGames } from '../ui/minigame';
import type { Vehicles } from './traffic';
import type { Props } from '../world/props';
import type { Car } from './car';
import { PARKED } from './models';
import { resolveCircle } from '../world/collide';
import { hidden } from '../npc/sight';

/** metri da cui arriva; passo normale e corsa dopo una scintilla (m/s); a quanti metri da Santiago lo scopre */
const FROM = 27, WALK = 1.9, RUN = 4.2, CAUGHT = 2.3;

export class HotWire {
  /** auto su cui sta lavorando */
  private at: { x: number; z: number } | null = null;
  owner: Person | null = null;
  constructor(private mini: MiniGames, private world: ChunkManager, private vehicles: Vehicles, private people: People, private police: Police, private me: Santiago,
    private h: { toast(t: string): void; drive(c: Car): void; /** verso in cui guarda la telecamera */ look(): number }) {}
  get on() { return !!this.at; }

  start(props: Props, i: number) {
    if (this.mini.open) return;
    const x = props.cars[i], z = props.cars[i + 1];
    const take = () => { const p = this.vehicles.nearestParked(x, z, 1); if (p) this.h.drive(this.vehicles.takeParked(p.props, p.i)); };
    if (PARKED[props.cars[i + 4]].tractor) { take(); return; } // il trattore non ha portiere
    this.at = { x, z };
    if (!this.owner || !this.coming(this.owner) || Math.hypot(this.owner.pos.x - x, this.owner.pos.z - z) > 45) this.owner = this.call(x, z);
    if (this.owner) this.send(this.owner, WALK);
    const far = this.dist();
    this.mini.play('accensione', {
      done: () => { this.leave(); take(); },
      miss: () => { if (this.owner && this.coming(this.owner)) this.send(this.owner, RUN); },
      closed: () => { this.at = null; },
      danger: () => (this.owner && this.coming(this.owner) ? 1 - Math.max(0, this.dist() - CAUGHT) / Math.max(1, far - CAUGHT) : 0),
    });
  }
  private dist() { const o = this.owner; return o ? Math.hypot(o.pos.x - this.me.pos.x, o.pos.z - this.me.pos.z) : Infinity; }
  private coming(p: Person) { return p.alive && (p.state === 'go' || p.state === 'walk' || p.state === 'idle') && this.people.street.includes(p); }
  private send(p: Person, v: number) { p.state = 'go'; p.goal = { x: this.me.pos.x, z: this.me.pos.z, v }; }
  /** torna a farsi i fatti suoi */
  private leave() { const o = this.owner; this.owner = null; if (o && o.alive && o.state === 'go') { o.goal = null; o.state = 'walk'; o.lost = true; } }

  /** fa comparire il proprietario dove Santiago non guarda, con la strada libera fino all'auto */
  private call(x: number, z: number) {
    const back = this.h.look() + Math.PI, W = this.world;
    for (const r of [FROM, FROM - 6, FROM + 7]) for (let k = 0; k < 14; k++) {
      const a = back + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.42, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (resolveCircle(px, pz, 0.4, W.obstaclesNear(px, pz, 1.5)).hit || hidden(W, px, pz, x, z)) continue;
      let wet = false; for (let t = 0; t <= 1 && !wet; t += 0.05) wet = W.isWater(px + (x - px) * t, pz + (z - pz) * t);
      if (wet) continue;
      return this.people.arrive(px, pz, Math.atan2(x - px, z - pz));
    }
    return null;
  }

  update(dt: number) {
    const o = this.owner;
    if (this.at) this.me.face(this.at.x, this.at.z, dt);
    if (!o) return;
    if (!o.alive || o.state !== 'go') { this.owner = null; return; } // spaventato, colpito: non torna più
    if (this.at && this.dist() < CAUGHT) {
      this.owner = null; this.mini.close();
      this.h.toast('Il proprietario ti ha scoperto');
      const { x, z } = this.me.pos; o.goal = null; o.state = 'walk'; o.lost = true;
      this.police.crime('furto', x, z, o);
      if (!o.fightBack(x, z, this.people.fx)) o.flee(x, z, 8);
    } else if (!this.at && o.goal && Math.hypot(o.goal.x - o.pos.x, o.goal.z - o.pos.z) < 1.2) this.leave();
  }
}
