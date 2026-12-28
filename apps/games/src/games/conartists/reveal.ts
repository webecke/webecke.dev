/** The timing of Con Artists' reveals. No React, so the tests can check it. */
import type { OptionView } from '../../../shared/conartists/online';

const FIRST_MS = 900;
const EACH_MS = 1300;

/**
 * When a reveal shows each prompt, in ms from its start, by its place: the made-up ones
 * people fell for, one at a time, then the real one. The ones nobody picked show with the
 * first. The same on every screen, so no phone gives away what the TV is about to say.
 */
export function revealTimes(options: OptionView[]): { at: number[]; real: number } {
  const fooled = options.filter((o) => !o.real && !o.struck && o.voters?.length).sort((a, b) => a.voters!.length - b.voters!.length);
  const real = FIRST_MS + fooled.length * EACH_MS + 700;
  return { real, at: options.map((o) => (o.real ? real : fooled.includes(o) ? FIRST_MS + fooled.indexOf(o) * EACH_MS : FIRST_MS)) };
}
