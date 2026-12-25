/**
 * A minigame played on one phone alone, for practice (src/games/quest/Practice.tsx): its
 * own rules (shared/quest/minigame.ts), run right here the way the room runs them, with
 * this phone's clock and dice. Nothing here can reach the room: it has no `send` and no
 * stream, only the rules' plain functions. It knows no game. No React.
 *
 * The real minigame's dice are the room's, rolled when it starts (after the intro), so a
 * practice run's seed (its course, puzzle or show) is never a preview of the real one.
 */
import type { ActivityChange, ActivityCtx, ActivitySeat, Looking } from '../../../../shared/party/activity';
import type { Minigame } from '../../../../shared/quest/minigame';

/** The seat of the computer, for a practice that needs someone else (Dial's clue). */
export const PRACTICE_COMPUTER = 'practice:computer';

/** This phone's own dice for a practice run. */
export const practiceRand = (): number => Math.random();

const ctxAt = (now: number, rand: () => number): ActivityCtx => ({ now: new Date(now), rand });

/** What a practice page looks at: you (or the TV, for a show on the TV). */
export function practiceLooking(seat: string | null, players: string[], now: number, tv = false): Looking {
  return { seat, host: { key: players[0] ?? '', name: '' }, online: new Set(players), tv, runner: false, now };
}

/** A practice run's start: just these players (a speed duel gives you its computer player). */
export function practiceStart<D>(game: Minigame<D>, players: string[], now: number, rand: () => number = practiceRand): D {
  const seats: ActivitySeat[] = players.map((key) => ({ key, name: '', picture: null }));
  return game.start(seats, ctxAt(now, rand));
}

/** Every one of the rules' deadlines that has passed by `now`, in order. */
export function practiceTick<D>(game: Minigame<D>, d: D, now: number, rand: () => number = practiceRand): D {
  for (let i = 0; i < 50; i++) {
    const due = game.deadline(d);
    if (due === null || due > now) break;
    const next = game.timeout(d, ctxAt(now, rand));
    if (next === null) break;
    d = next;
  }
  return d;
}

/** A message from a player, as the room would take it: parsed, then applied. */
export function practiceSend<D>(game: Minigame<D>, d: D, seat: string, raw: unknown, now: number, rand: () => number = practiceRand): ActivityChange<D> {
  const m = game.parse(raw);
  if (m === null) return { error: 'That didn’t make sense.' };
  return game.apply(practiceTick(game, d, now, rand), seat, m, ctxAt(now, rand));
}
