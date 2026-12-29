/**
 * How to play a minigame, line by line (docs/quest.md, "Practice"): its `how` (a long one in
 * parts), its `controls`, how it scores in Quest, then each of its `tips`. The phone's ? on
 * the intro card shows them all (`HowToPlay` in Practice.tsx); the TV's intro shows one at a
 * time, moving on every `HOWTO_STEP_MS` on the screens' clock (`HowToBox` in
 * moments/MinigameIntro.tsx), so it holds while the party is paused. No React.
 */
import type { Minigame } from '../../../shared/quest/minigame';
import { DUEL_MARBLES, PAYOUT, PAYOUT_REST, type Stakes } from '../../../shared/quest/rules';
import { SIDE_PAYOUT } from '../../../shared/quest/sides';

export interface HowToLine {
  /** What kind of line: "How to play", "Controls", "Scoring" or "Tip". */
  label: string;
  text: string;
}

/** How long each line stays on the TV. */
export const HOWTO_STEP_MS = 5_000;

/** What the scoring depends on. `duel`: the stakes, when it's a duel. */
export interface ScoringOpts {
  double: boolean;
  teams: boolean;
  duel?: Stakes;
}

/** How places pay in Quest: the same for every minigame, doubled in the last rounds. One with two sides pays by side, and a duel its stakes. */
export function scoringLine({ double, teams, duel }: ScoringOpts, sides?: Minigame['sides']): string {
  if (duel) return duel === 'box' ? 'The winner takes a Box from the loser. A tie changes nothing.' : `The winner takes up to ${DUEL_MARBLES} marbles from the loser. A tie changes nothing.`;
  if (sides) {
    const pay = SIDE_PAYOUT[sides.shape];
    const [a, b, lost] = [pay.a, pay.b, pay.lost].map((n) => (double ? n * 2 : n));
    let line = a === b ? `The winning side gets ${a} marbles each.` : `Winning pays ${a} marbles each for the ${sides.a.many}, ${b} each for the ${sides.b.many}.`;
    line += ` The losing side gets ${lost} each.`;
    if (double) line += ' Double marbles this round!';
    if (teams) line += ' Each team is paid once.';
    return line;
  }
  const pays = [...PAYOUT, PAYOUT_REST].map((n) => (double ? n * 2 : n));
  const middle = pays.slice(1, -1);
  let line = `Your place pays marbles: ${pays[0]} for 1st, then ${middle.slice(0, -1).join(', ')} and ${middle.at(-1)}, and ${pays.at(-1)} for everyone else.`;
  if (double) line += ' Double marbles this round!';
  if (teams) line += ' Your team gets its best player’s place.';
  return line;
}

/** The longest line the TV's box shows: a longer `how` is shown a few sentences at a time. */
export const HOWTO_MAX_CHARS = 140;

/** Whole sentences, joined while they fit in `max` characters (a sentence longer than that stands alone). */
export function inParts(text: string, max = HOWTO_MAX_CHARS): string[] {
  const parts: string[] = [];
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const last = parts.at(-1);
    if (last !== undefined && last.length + 1 + sentence.length <= max) parts[parts.length - 1] = `${last} ${sentence}`;
    else parts.push(sentence);
  }
  return parts;
}

/** Every line, in the order the TV shows them. */
export function howToLines(game: Pick<Minigame, 'how' | 'controls' | 'tips' | 'sides'>, opts: ScoringOpts): HowToLine[] {
  return [
    ...inParts(game.how).map((text) => ({ label: 'How to play', text })),
    { label: 'Controls', text: game.controls },
    { label: 'Scoring', text: scoringLine(opts, game.sides) },
    ...(game.tips ?? []).map((text) => ({ label: 'Tip', text })),
  ];
}

/** Which of `n` lines is up `elapsed` ms after the box first showed: round and round. */
export function howToAt(elapsed: number, n: number): number {
  if (n <= 0) return 0;
  return Math.floor(Math.max(0, elapsed) / HOWTO_STEP_MS) % n;
}
