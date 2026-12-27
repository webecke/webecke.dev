/**
 * Troll Bridge (docs/quest.md, "Two sides"): one or two trolls against a herd of goats.
 *
 * - **The way:** the goats cross one ridge after another, and each has fewer bridges than the
 *   last (`bridgesAt`). They only ever go forward.
 * - **A ridge:** the troll hides under a bridge and every goat picks one, all in secret on
 *   their phones, while the room talks (and lies) out loud. Anyone can change their mind
 *   until time's up, which comes early once everyone has picked. Then the goats walk out,
 *   and the troll flings every goat on its bridge.
 * - **Two trolls** take turns, a ridge each.
 * - **The end:** the goats win if enough of them cross the last ridge (`goatsNeeded`), and the
 *   trolls as soon as that can't happen any more.
 * - **Out of time:** a pick is made at random.
 * - **Secrets:** nobody's pick is in any view before the reveal, except your own, to you.
 *
 * No React.
 */
import { sidePlaces, type Minigame } from '../minigame';

/** How long to talk it over and pick. The first ridge gives a little more. */
export const TROLL_PICK_MS = 14_000;
export const TROLL_FIRST_MS = 18_000;
/** Once everyone has picked, this long to change your mind. */
export const TROLL_CLOSE_MS = 3_000;
/** The goats walk out, the troll jumps, and who's left. */
export const TROLL_REVEAL_MS = 6_500;
/** Who won, before the payout. */
export const TROLL_END_MS = 5_000;

/** The bridges on each ridge, for this many goats: two goats alone get a ridge less. */
export const bridgesAt = (goats: number): number[] => (goats <= 2 ? [5, 4, 3] : [5, 4, 3, 2]);

/** How many goats must cross the last ridge. One in five gets through by luck alone, so that's about even. */
export const goatsNeeded = (goats: number): number => Math.max(1, Math.ceil(goats / 5));

export interface TrollData {
  trolls: string[];
  /** Every goat still here, flung or not. */
  goats: string[];
  /** The ridge each flung goat fell at (0 is the first). */
  out: Record<string, number>;
  /** Each ridge's bridges, fixed at the start. */
  bridges: number[];
  ridge: number;
  phase: 'pick' | 'reveal' | 'end' | 'done';
  until: number;
  /** This ridge's troll. */
  troll: string;
  /** This ridge's picks: secret until the reveal. */
  picks: Record<string, number>;
  winner: 'a' | 'b' | null;
}

export type TrollMessage = { t: 'pick'; bridge: number };

export interface TrollView {
  phase: TrollData['phase'];
  ridge: number;
  bridges: number[];
  /** Whose turn it is to hide. */
  troll: string;
  trolls: string[];
  goats: string[];
  out: Record<string, number>;
  /** Goats still crossing. */
  up: string[];
  need: number;
  /** Who has picked: never what. */
  picked: string[];
  /** Your own pick, to you alone. */
  mine: number | null;
  /** From the reveal on: the troll's bridge, and each goat's who set out. */
  shown: { troll: number; goats: Record<string, number> } | null;
  winner: 'a' | 'b' | null;
  endsIn: number;
}

const up = (d: TrollData) => d.goats.filter((k) => d.out[k] === undefined);
const pickers = (d: TrollData) => [d.troll, ...up(d)];

/** Who's up to: over if the goats can't make it any more, or have. */
function settle(d: TrollData, now: number): TrollData {
  if (d.phase === 'end' || d.phase === 'done') return d;
  const left = up(d).length;
  const crossed = d.phase === 'reveal' && d.ridge === d.bridges.length - 1;
  const winner = !d.trolls.length ? 'b' : left < goatsNeeded(d.goats.length) || !left ? 'a' : crossed ? 'b' : null;
  return winner ? { ...d, phase: 'end', until: now + TROLL_END_MS, winner } : d;
}

function reveal(d: TrollData, now: number, rand: () => number): TrollData {
  const n = d.bridges[d.ridge]!;
  const picks = Object.fromEntries(pickers(d).map((k) => [k, d.picks[k] ?? Math.min(n - 1, Math.floor(rand() * n))]));
  const out = { ...d.out };
  for (const k of up(d)) if (picks[k] === picks[d.troll]) out[k] = d.ridge;
  return { ...d, phase: 'reveal', until: now + TROLL_REVEAL_MS, picks, out };
}

/** Everyone has picked: a moment to change your mind, then the reveal. */
const closing = (d: TrollData, now: number): TrollData => (pickers(d).every((k) => d.picks[k] !== undefined) ? { ...d, until: Math.min(d.until, now + TROLL_CLOSE_MS) } : d);

export const trollbridge: Minigame<TrollData, TrollMessage> = {
  id: 'trollbridge',
  name: 'Troll Bridge',
  how: 'Goats, cross every ridge. Trolls, hide under a bridge and fling whoever walks over it. Each ridge has fewer bridges.',
  controls: 'Tap a bridge in secret',
  tips: [
    'Talk! Trolls, throw them off. Goats, don’t believe a word.',
    'Change your pick as often as you like until time’s up.',
    'Two trolls take turns, a ridge each.',
    'The goats win if enough of them cross the last ridge. The TV says how many.',
    'No pick in time? You get a bridge at random.',
  ],
  players: { min: 3, max: 24 },
  round: false,
  duel: false,
  sides: {
    shape: 'few',
    a: { one: 'Troll', many: 'Trolls', how: 'Hide under a bridge on each ridge. Any goat who walks over it is out.' },
    b: { one: 'Goat', many: 'Goats', how: 'Pick a bridge on each ridge. Stay off the troll’s.' },
  },
  runsOn: 'server',

  start(players, ctx, sides) {
    const keys = players.map((p) => p.key);
    const trolls = sides?.a ?? keys.slice(0, 1);
    const goats = sides?.b ?? keys.slice(1);
    return {
      trolls,
      goats,
      out: {},
      bridges: bridgesAt(goats.length),
      ridge: 0,
      phase: 'pick',
      until: ctx.now.getTime() + TROLL_FIRST_MS,
      troll: trolls[0]!,
      picks: {},
      winner: null,
    };
  },

  parse(raw) {
    const m = raw as { t?: unknown; bridge?: unknown } | null;
    return m?.t === 'pick' && Number.isInteger(m.bridge) && (m.bridge as number) >= 0 && (m.bridge as number) < 5 ? { t: 'pick', bridge: m.bridge as number } : null;
  },

  apply(d, seat, msg, ctx) {
    if (!d.trolls.includes(seat) && !d.goats.includes(seat)) return { error: 'You’re not in this one.' };
    // A tap just after time's up, or from someone not picking this ridge: let go quietly.
    if (d.phase !== 'pick' || !pickers(d).includes(seat) || msg.bridge >= d.bridges[d.ridge]!) return { data: d };
    return { data: closing({ ...d, picks: { ...d.picks, [seat]: msg.bridge } }, ctx.now.getTime()) };
  },

  leave(d, seat, ctx) {
    const now = ctx.now.getTime();
    const { [seat]: _pick, ...picks } = d.picks;
    const { [seat]: _out, ...out } = d.out;
    let next: TrollData = { ...d, trolls: d.trolls.filter((k) => k !== seat), goats: d.goats.filter((k) => k !== seat), out };
    if (d.phase !== 'pick') {
      // Mid-reveal the picks stay, so the TV finishes what it's showing; the end is checked after it.
      return next.trolls.length && next.goats.length ? next : settle(next, now);
    }
    next = { ...next, picks };
    // The one hiding left: the other troll takes over.
    if (d.troll === seat && next.trolls.length) next = { ...next, troll: next.trolls[0]! };
    next = settle(next, now);
    return next.phase === 'pick' ? closing(next, now) : next;
  },

  deadline: (d) => (d.phase === 'done' ? null : d.until),

  timeout(d, ctx) {
    const now = ctx.now.getTime();
    if (d.phase === 'done' || now < d.until) return null;
    if (d.phase === 'pick') return reveal(d, now, ctx.rand);
    if (d.phase === 'end') return { ...d, phase: 'done' };
    const over = settle(d, now);
    if (over.phase === 'end') return over;
    // The next ridge, and the next troll.
    const at = d.trolls.indexOf(d.troll);
    return { ...d, phase: 'pick', ridge: d.ridge + 1, troll: d.trolls[(at + 1) % d.trolls.length]!, picks: {}, until: now + TROLL_PICK_MS };
  },

  view(d, looking): TrollView {
    const secret = d.phase === 'pick';
    const { [d.troll]: troll, ...goats } = d.picks;
    return {
      phase: d.phase,
      ridge: d.ridge,
      bridges: d.bridges,
      troll: d.troll,
      trolls: d.trolls,
      goats: d.goats,
      out: d.out,
      up: up(d),
      need: goatsNeeded(d.goats.length),
      picked: secret ? Object.keys(d.picks) : [],
      mine: looking.seat === null ? null : (d.picks[looking.seat] ?? null),
      shown: secret || troll === undefined ? null : { troll, goats },
      winner: d.winner,
      endsIn: d.phase === 'done' ? 0 : Math.max(0, d.until - looking.now),
    };
  },

  result: (d) => (d.phase === 'done' && d.winner ? sidePlaces({ a: d.trolls, b: d.goats }, d.winner) : null),
};
