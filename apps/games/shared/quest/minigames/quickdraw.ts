/**
 * Quick Draw (docs/quest.md, "Minigames"): everyone waits with a finger over their phone.
 * At a moment nobody knows, the TV and every phone say GO, and the first tap wins. Tapping
 * before GO is a false start: you come last. It works for everyone at once and for a duel.
 *
 * GO comes from the server, which puts everyone's own trip there and back on an even
 * footing: each phone hears GO as late as its taps arrive. No React.
 */
import { rankBy, type Minigame } from '../minigame';

/** "Get ready" plus a random wait of up to this long, then GO. */
export const DRAW_READY_MS = 3_000;
export const DRAW_WAIT_MS = 5_000;
/** How long GO stays up for anyone yet to tap. */
export const DRAW_GO_MS = 5_000;
export const DRAW_DONE_MS = 4_000;

export interface DrawData {
  players: string[];
  phase: 'wait' | 'go' | 'shown' | 'done';
  /** When the phase ends: GO, then everyone out of time, then the minigame over. */
  until: number;
  /** When GO came, so a tap's time can be shown. */
  goAt: number | null;
  /** Taps after GO, first first, with how long after GO each came. */
  taps: { seat: string; ms: number }[];
  /** Who tapped too soon. */
  early: string[];
}

export type DrawMessage = { t: 'tap' };

export interface DrawView {
  phase: DrawData['phase'];
  taps: { seat: string; ms: number }[];
  early: string[];
  /** You've tapped (or tapped too soon). */
  done: boolean;
  /** ms until GO is over (in 'go'), or the result shows (in 'shown'). */
  endsIn: number;
}

function settle(d: DrawData, now: number): DrawData {
  return { ...d, phase: 'shown', until: now + DRAW_DONE_MS };
}

const waiting = (d: DrawData) => d.players.filter((k) => !d.early.includes(k) && !d.taps.some((t) => t.seat === k));

export const quickdraw: Minigame<DrawData, DrawMessage> = {
  id: 'quickdraw',
  name: 'Quick Draw',
  how: 'Wait for GO, then tap first. Tap too soon and you’re last.',
  controls: 'Tap the big button on GO',
  tips: [
    'GO comes at a random moment. Don’t guess!',
    'A tap before GO is a false start: you come last.',
    'Rest your finger on the button so you’re ready.',
    'Everyone else places by how fast they tapped.',
  ],
  // One is enough (The Library): GO, and how quick you were.
  players: { min: 1, max: 24 },
  round: true,
  duel: true,
  runsOn: 'server',

  start(players, ctx) {
    const now = ctx.now.getTime();
    return {
      players: players.map((p) => p.key),
      phase: 'wait',
      until: now + DRAW_READY_MS + Math.floor(ctx.rand() * DRAW_WAIT_MS),
      goAt: null,
      taps: [],
      early: [],
    };
  },

  parse: (raw) => ((raw as { t?: unknown })?.t === 'tap' ? { t: 'tap' } : null),

  apply(d, seat, _msg, ctx) {
    const now = ctx.now.getTime();
    if (!d.players.includes(seat)) return { error: 'You’re not in this one.' };
    if (d.early.includes(seat) || d.taps.some((t) => t.seat === seat)) return { data: d };
    if (d.phase === 'wait') {
      const next = { ...d, early: [...d.early, seat] };
      return { data: waiting(next).length === 0 ? settle(next, now) : next };
    }
    if (d.phase !== 'go') return { data: d };
    const next = { ...d, taps: [...d.taps, { seat, ms: now - (d.goAt ?? now) }] };
    return { data: waiting(next).length === 0 ? settle(next, now) : next };
  },

  leave(d, seat, ctx) {
    const next = { ...d, players: d.players.filter((k) => k !== seat) };
    return (d.phase === 'wait' || d.phase === 'go') && waiting(next).length === 0 ? settle(next, ctx.now.getTime()) : next;
  },

  deadline: (d) => (d.phase === 'done' ? null : d.until),

  timeout(d, ctx) {
    const now = ctx.now.getTime();
    if (d.phase === 'done' || now < d.until) return null;
    if (d.phase === 'wait') return { ...d, phase: 'go', goAt: now, until: now + DRAW_GO_MS };
    if (d.phase === 'go') return settle(d, now);
    return { ...d, phase: 'done' };
  },

  view(d, looking): DrawView {
    const me = looking.seat;
    return {
      phase: d.phase,
      taps: d.taps,
      early: d.early,
      done: me !== null && (d.early.includes(me) || d.taps.some((t) => t.seat === me)),
      // The wait's end is GO: never shown, or phones could tap on time without looking.
      endsIn: d.phase === 'wait' ? 0 : Math.max(0, d.until - looking.now),
    };
  },

  result(d) {
    if (d.phase !== 'done') return null;
    const order = (k: string) => {
      const i = d.taps.findIndex((t) => t.seat === k);
      return i >= 0 ? i : d.early.includes(k) ? d.players.length + 1 : d.players.length;
    };
    const places = rankBy(d.players, (a, b) => order(a) - order(b));
    return { winners: d.taps.length ? [d.taps[0]!.seat] : [], places };
  },
};
