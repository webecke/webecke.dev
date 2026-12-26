/**
 * Dial, Tuned In cut to one dial (docs/quest.md, "Minigames"): one player sees where the
 * signal is on a channel's dial and gives a clue; everyone else tunes a needle to it. The
 * closest needle comes first. The one who gave the clue does as well as the room did: they
 * count as the middle needle's distance, so a good clue puts them near the top.
 *
 * It uses Tuned In's channels (shared/tuned/cards.ts) and its dial (0 to 100). No React.
 */
import { CARDS } from '../../tuned/cards';
import { CLUE_MAX, DIAL_MAX, pointsFor, tidyClue } from '../../tuned/online';
import { rankBy, type Minigame } from '../minigame';

export const DIAL_CLUE_MS = 45_000;
export const DIAL_TUNE_MS = 30_000;
export const DIAL_REVEAL_MS = 7_000;

export interface DialData {
  players: string[];
  giver: string;
  card: number;
  signal: number;
  clue: string | null;
  /** Locked needles, by seat. */
  needles: Record<string, number>;
  phase: 'clue' | 'tune' | 'reveal' | 'done';
  until: number;
}

export type DialMessage = { t: 'clue'; text: string } | { t: 'lock'; at: number } | { t: 'unlock' };

export interface DialView {
  phase: DialData['phase'];
  giver: string;
  card: { left: string; right: string };
  clue: string | null;
  /** The signal: for the giver until the reveal, then everyone. */
  signal: number | null;
  /** Who has locked a needle. */
  locked: string[];
  /** Your locked needle, if you have one. */
  needle: number | null;
  /** Every needle and its points, at the reveal. */
  needles: { seat: string; at: number; points: number }[] | null;
  endsIn: number;
}

/**
 * A plain clue for a signal, for a practice run on one phone (nobody else is there to give
 * one): how far toward either end it is, in the card's own words.
 */
export function computerClue(card: { left: string; right: string }, signal: number): string {
  const at = signal / DIAL_MAX;
  if (at < 0.2) return `Right at the ${card.left} end`;
  if (at < 0.4) return `Toward ${card.left}`;
  if (at < 0.47) return `A touch toward ${card.left}`;
  if (at <= 0.53) return 'Right in the middle';
  if (at <= 0.6) return `A touch toward ${card.right}`;
  if (at <= 0.8) return `Toward ${card.right}`;
  return `Right at the ${card.right} end`;
}

const tuners = (d: DialData) => d.players.filter((p) => p !== d.giver);

function toReveal(d: DialData, now: number): DialData {
  return { ...d, phase: 'reveal', until: now + DIAL_REVEAL_MS };
}

export const dial: Minigame<DialData, DialMessage> = {
  id: 'dial',
  name: 'Dial',
  how: 'One of you sees the signal and gives a clue. Everyone else tunes to it. Closest wins.',
  controls: 'Drag the needle, then lock it in',
  tips: [
    'The clue giver’s place depends on how close the room gets, so give a clue that helps.',
    'Closest needle wins. Right on scores 5, then 3, 2 and 1 further out.',
    'Clue giver: think about how far along the dial it is, not just which end.',
    'You can unlock and move your needle again until time’s up.',
  ],
  players: { min: 3, max: 24 },
  round: true,
  duel: false,
  runsOn: 'server',

  start(players, ctx) {
    const keys = players.map((p) => p.key);
    return {
      players: keys,
      giver: keys[Math.floor(ctx.rand() * keys.length)]!,
      card: Math.floor(ctx.rand() * CARDS.length),
      // Not right at either end, so a clue has room both ways.
      signal: 5 + Math.floor(ctx.rand() * (DIAL_MAX - 9)),
      clue: null,
      needles: {},
      phase: 'clue',
      until: ctx.now.getTime() + DIAL_CLUE_MS,
    };
  },

  parse(raw) {
    const m = raw as { t?: unknown; text?: unknown; at?: unknown };
    if (m?.t === 'clue' && typeof m.text === 'string') return { t: 'clue', text: m.text };
    if (m?.t === 'lock' && typeof m.at === 'number' && Number.isInteger(m.at) && m.at >= 0 && m.at <= DIAL_MAX) return { t: 'lock', at: m.at };
    if (m?.t === 'unlock') return { t: 'unlock' };
    return null;
  },

  apply(d, seat, msg, ctx) {
    const now = ctx.now.getTime();
    if (msg.t === 'clue') {
      if (d.phase !== 'clue' || seat !== d.giver) return { error: 'It’s not your clue to give.' };
      const text = tidyClue(msg.text);
      if (!text) return { error: 'Type a clue first.' };
      if (text.length > CLUE_MAX) return { error: `Keep it to ${CLUE_MAX} characters.` };
      if (/\d/.test(text)) return { error: 'No numbers in a clue.' };
      return { data: { ...d, clue: text, phase: 'tune', until: now + DIAL_TUNE_MS } };
    }
    if (d.phase !== 'tune') return { error: 'Wait for the clue.' };
    if (seat === d.giver) return { error: 'You gave the clue: watch them tune.' };
    if (!d.players.includes(seat)) return { error: 'You’re not in this one.' };
    if (msg.t === 'unlock') {
      const { [seat]: _, ...rest } = d.needles;
      return { data: { ...d, needles: rest } };
    }
    const next = { ...d, needles: { ...d.needles, [seat]: msg.at } };
    return { data: tuners(next).every((k) => k in next.needles) ? toReveal(next, now) : next };
  },

  leave(d, seat, ctx) {
    const players = d.players.filter((p) => p !== seat);
    const { [seat]: _, ...needles } = d.needles;
    const next = { ...d, players, needles };
    if (seat === d.giver && d.phase === 'clue') return { ...next, phase: 'done' };
    if (d.phase === 'tune' && tuners(next).every((k) => k in needles)) return toReveal(next, ctx.now.getTime());
    return next;
  },

  deadline: (d) => (d.phase === 'done' ? null : d.until),

  timeout(d, ctx) {
    const now = ctx.now.getTime();
    if (d.phase === 'done' || now < d.until) return null;
    // No clue in time: everyone tunes to an empty clue, and the giver comes last.
    if (d.phase === 'clue') return { ...d, clue: '', phase: 'tune', until: now + DIAL_TUNE_MS };
    if (d.phase === 'tune') return toReveal(d, now);
    return { ...d, phase: 'done' };
  },

  view(d, looking): DialView {
    const card = CARDS[d.card]!;
    const shown = d.phase === 'reveal' || d.phase === 'done';
    return {
      phase: d.phase,
      giver: d.giver,
      card: { left: card.left, right: card.right },
      clue: d.clue,
      signal: shown || looking.seat === d.giver ? d.signal : null,
      locked: Object.keys(d.needles),
      needle: looking.seat !== null ? (d.needles[looking.seat] ?? null) : null,
      needles: shown ? Object.entries(d.needles).map(([seat, at]) => ({ seat, at, points: pointsFor(at, d.signal) })) : null,
      endsIn: Math.max(0, d.until - looking.now),
    };
  },

  result(d) {
    if (d.phase !== 'done') return null;
    const off = (k: string) => (k in d.needles ? Math.abs(d.needles[k]! - d.signal) : Infinity);
    const offs = tuners(d)
      .map(off)
      .filter((o) => o < Infinity)
      .sort((a, b) => a - b);
    // The giver: the middle needle's distance (the nearer of the two middles), or last with no clue or no needles.
    const giver = d.clue && offs.length ? offs[Math.floor((offs.length - 1) / 2)]! : Infinity;
    const dist = (k: string) => (k === d.giver ? giver : off(k));
    const places = rankBy(d.players, (a, b) => {
      const x = dist(a);
      const y = dist(b);
      return x === y ? 0 : x < y ? -1 : 1;
    });
    return { winners: places[0] && dist(places[0][0]!) < Infinity ? places[0] : [], places };
  },
};
