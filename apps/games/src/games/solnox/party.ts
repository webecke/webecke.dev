/**
 * A Sol & Nox level in a Webecke Party room, on the page (no React): like `OnlineSession`,
 * but the room's rules own the world (shared/solnox/activity.ts), and it moves every
 * character this page has: one, or both of a team for someone playing alone (W A S D for
 * Sol, the arrows for Nox). None on a TV or for someone watching.
 *
 * It streams where its characters are (`{ i: slot, s }`, `POS_MS`) and asks the room for
 * levers, gems, flags and falls with `act` messages.
 */
import type { Level } from '../../../shared/solnox/level';
import { POS_MS, type Pos } from '../../../shared/solnox/online';
import type { SolnoxAct, StreamPos } from '../../../shared/solnox/activity';
import { STALE_MS } from '../../../shared/solnox/activity';
import type { WorldState } from '../../../shared/solnox/world';
import type { Figure } from './draw';
import { ONE_PLAYER_KEYS, Others, SHARED_KEYS, ServerClock, newPlayer, posOf, type Player, type Session } from './engine';

export interface PartyOut {
  act(m: SolnoxAct): void;
  pos(m: StreamPos): void;
}

export class PartySession implements Session {
  readonly players: Player[] = [];
  readonly taking = new Set<number>();
  #world: WorldState;
  #clock = new ServerClock();
  #others = new Others();
  #lastSent = -Infinity;
  #flagAsked = -1;

  constructor(
    readonly level: Level,
    world: WorldState,
    private readonly startedAt: number,
    mine: number[],
    private readonly names: (slot: number) => string,
    private readonly out: PartyOut,
  ) {
    this.#world = world;
    this.setSlots(mine);
  }

  /**
   * The characters this page moves. A player whose partner leaves gets theirs too: it
   * starts at the team's flag, and the keys split, W A S D for Sol and the arrows for Nox.
   */
  setSlots(mine: number[]) {
    const kept = this.players.filter((p) => mine.includes(p.slot));
    const added = mine.filter((slot) => !kept.some((p) => p.slot === slot)).map((slot) => newPlayer(this.level, this.#world, slot, '', ONE_PLAYER_KEYS));
    const all = [...kept, ...added].sort((a, b) => a.slot - b.slot);
    for (const p of all) {
      p.keys = all.length > 1 ? SHARED_KEYS[p.role] : ONE_PLAYER_KEYS;
      this.#others.forget(p.slot);
    }
    this.players.splice(0, this.players.length, ...all);
  }

  serverNow = () => this.#clock.now();
  now = () => this.serverNow() - this.startedAt;
  world = () => this.#world;

  /** The room's world, whenever it changes, with its clock. */
  takeWorld(w: WorldState, now: number) {
    this.#clock.sample(now);
    this.#world = w;
    this.taking.clear();
    if (this.#flagAsked <= (w.flags[this.players[0]?.team ?? 0] ?? -1)) this.#flagAsked = -1;
  }

  /** The room's clock, now and then. */
  takeNow(now: number) {
    this.#clock.sample(now);
  }

  /** The room's clock after a pause: it stood still, so it's behind where it was. */
  restartClock(now: number) {
    this.#clock.restart(now);
  }

  /** Where someone else is, as it arrives. */
  takePos(slot: number, s: Pos) {
    if (this.players.some((p) => p.slot === slot)) return;
    this.#others.take(slot, s, this.serverNow());
  }

  others(): Figure[] {
    return this.#others.figures(this.serverNow(), this.#world, this.names, STALE_MS);
  }

  #sendPos(p: Player) {
    this.out.pos({ i: p.slot, s: posOf(p) });
  }

  lever(p: Player, id: string) {
    this.#sendPos(p);
    this.out.act({ t: 'lever', slot: p.slot, id });
  }
  gem(p: Player, i: number) {
    this.taking.add(i);
    this.#sendPos(p);
    this.out.act({ t: 'gem', slot: p.slot, i });
  }
  flag(p: Player, i: number) {
    if (this.#flagAsked >= i) return;
    this.#flagAsked = i;
    this.#sendPos(p);
    this.out.act({ t: 'flag', slot: p.slot, i });
  }
  died(p: Player) {
    this.#sendPos(p);
    this.out.act({ t: 'died', slot: p.slot });
  }
  stepped() {
    const going = this.players.filter((p) => this.#world.done[p.team] === null);
    if (!going.length || Date.now() - this.#lastSent < POS_MS) return;
    for (const p of going) this.#sendPos(p);
    this.#lastSent = Date.now();
  }
}
