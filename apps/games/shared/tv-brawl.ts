/**
 * A brawl the lead TV runs in a Webecke Party room (Goat Royale, Rang Riot): the parts of
 * an activity (shared/party/activity.ts) both games share. No React.
 *
 * - **Slots.** Each player gets a slot (a goat, a critter), in the order the room lists
 *   them; computers fill the rest when the settings say so (`lineup`). A slot is a seat
 *   key, or null for a computer. A newcomer takes over the first computer's slot, and a
 *   player who leaves hands theirs back to a computer. With nobody left, it ends with no
 *   winner.
 * - **The runner** (the lead TV) runs the match with the game's own loop and draws it. It
 *   says what the phones show (`{ t: 'run', m }`, checked by the game's `hud`), and, once
 *   it's over, which slots won. Those slots' players get the win; a computer's win is
 *   nobody's. If the lead TV goes, the next TV starts the match over with the same slots.
 * - **The stream.** A player's controls go to the runner only, as `{ from: <seat>, m }`;
 *   anyone else's are dropped by the room. The runner may stream snapshots to the other
 *   TVs, so they can show the match too.
 */
import type { GameId } from './games';
import type { Activity, ActivityChange } from './party/activity';

export interface BrawlData<S, H> {
  code: string;
  game: number;
  settings: S;
  /** Who plays each slot: a seat key, or null for a computer. Its length is how many are in the match. */
  slots: (string | null)[];
  /** The match's seed, so whichever TV runs it starts the same arena. */
  seed: number;
  /** What the runner last said the phones show, or null before it has. */
  hud: H | null;
  /** Once it's over: the slots that won (a computer's too), or [] for nobody. */
  won: number[] | null;
}

/** What every page sees: all of it (a brawl has no secrets). */
export type BrawlView<S, H> = Omit<BrawlData<S, H>, 'code' | 'game'>;

export interface BrawlRules<S, H> {
  id: GameId;
  name: string;
  /** The most slots a match has (people and computers). */
  slots: number;
  settings: { initial: S; parse(raw: unknown): S | null };
  /** How many slots a match has for this many people, or why it can't start. */
  lineup(people: number, settings: S): number | { error: string };
  /** A phone's controls, or null to drop them. */
  input(raw: unknown): unknown | null;
  /**
   * The runner's word (already JSON), checked against how many slots the match has and its
   * settings: what the phones show, and once it's over, the slots that won ([] for nobody).
   * Null to refuse it.
   */
  hud(raw: unknown, slots: number, settings: S): { hud: H; won: number[] | null } | null;
  /** A snapshot of the match from the runner, for the other TVs to draw, or null to drop it. */
  snapshot?(raw: unknown): unknown | null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function brawlActivity<S, H>(rules: BrawlRules<S, H>): Activity<BrawlData<S, H>, S, never> {
  return {
    id: rules.id,
    name: rules.name,
    players: { min: 1, max: rules.slots },
    needsTv: true,
    joinMidway: true,
    runsOn: 'tv',
    settings: rules.settings,

    start({ code, game, players, settings }, ctx) {
      const n = rules.lineup(players.length, settings);
      if (typeof n !== 'number') return n;
      if (n < players.length || n > rules.slots) return { error: `${rules.name} takes at most ${rules.slots} players.` };
      const slots = Array.from({ length: n }, (_, i) => players[i]?.key ?? null);
      return { data: { code, game, settings, slots, seed: Math.floor(ctx.rand() * 2 ** 31), hud: null, won: null } };
    },

    // Phones send nothing but their controls (the stream); starting, Play again and ending are the room's.
    parse: () => null,
    apply: () => ({ error: 'That message didn’t make sense.' }),

    join(d, seat): ActivityChange<BrawlData<S, H>> {
      if (d.won) return { error: 'This match is over.' };
      const free = d.slots.indexOf(null);
      if (free < 0) return { error: 'Every spot is taken.' };
      return { data: { ...d, slots: d.slots.map((k, i) => (i === free ? seat.key : k)) } };
    },

    leave(d, seat) {
      if (!d.slots.includes(seat)) return { data: d };
      const slots = d.slots.map((k) => (k === seat ? null : k));
      // Nobody left playing: it's over, and nobody won.
      return { data: { ...d, slots, won: d.won ?? (slots.some((k) => k !== null) ? null : []) } };
    },

    deadline: () => null,
    timeout: () => null,

    view: (d): BrawlView<S, H> => ({ settings: d.settings, slots: d.slots, seed: d.seed, hud: d.hud, won: d.won }),

    result: (d) => (d.won ? { winners: d.won.flatMap((i) => d.slots[i] ?? []) } : null),

    runner(d, raw) {
      if (d.won) return { data: d };
      const got = rules.hud(raw, d.slots.length, d.settings);
      if (!got) return { error: 'That message didn’t make sense.' };
      if (got.won === null && same(got.hud, d.hud)) return { data: d };
      return { data: { ...d, hud: got.hud, won: got.won } };
    },

    stream: {
      player: { parse: rules.input, to: 'runner' },
      runner: rules.snapshot ? { parse: rules.snapshot, to: 'tvs' } : undefined,
    },
  };
}
