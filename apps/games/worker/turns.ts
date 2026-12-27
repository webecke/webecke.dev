/**
 * Turn notifications for every online game where people take turns: "Steve played, it's
 * your turn in Chess" when a seat gets the move, who won when the game ends, "Steve wants
 * another game of Chess" when someone asks to play again, and "Steve said yes to another
 * game of Chess" when the last one does and it starts. The words
 * are the same in every game, here; when a seat hears about it is each game's
 * (`notifyTurn` in a table game's rules). Only people who turned notifications on get
 * them (the SDK's `notify()` skips the rest), and never someone who has the game open:
 * their page already shows it. A tap opens the game (`seatPath`).
 */
import { NOTIFY_MAX_TITLE } from '@webecke/sdk';
import { notify, type NotifyEnv } from '@webecke/sdk/notify';
import type { GameId } from '../shared/games';
import { SEAT_NAMES, seatPath } from '../shared/seats';

/** One game at one moment, as its notifications see it. */
export interface TurnTable {
  phase: 'waiting' | 'playing' | 'over' | 'cancelled';
  /** Every seat, computer players too (no `userId`). */
  seats: { userId: string | null; name: string; toAct: boolean; place: number | null }[];
  /** Over: the account ids that have asked to play again. */
  again?: string[];
}

export interface TurnNotice {
  userId: string;
  title: string;
}

/** A game's notifications for one change, ready to send. */
export interface TurnNotices {
  game: GameId;
  ref: string;
  notices: TurnNotice[];
}

export interface TurnChange {
  game: GameId;
  before: TurnTable | null;
  after: TurnTable;
  /** The first name of whoever's message made the change, or null (the game's clock). */
  mover: string | null;
  /**
   * A game just started by invite (`before` null): the account id of who started it. They
   * hear nothing; everyone they invited hears that they did.
   */
  startedBy?: string;
  /** The account ids with the game open now. */
  online: Set<string>;
  /** The game's say on a seat that just got the move (`notifyTurn`); left out, always. */
  wants?: (seat: number) => boolean;
}

/** Who to tell what about this change. */
export function turnNotices(c: TurnChange): TurnNotice[] {
  const name = SEAT_NAMES[c.game] ?? 'your game';
  const { before, after } = c;
  const away = (userId: string | null): userId is string => userId !== null && !c.online.has(userId);
  const out: TurnNotice[] = [];

  if (before === null && c.startedBy !== undefined) {
    // Started by invite: "Ann started a game of Chess with you", and whether it's their move.
    for (const s of after.seats) {
      if (!away(s.userId) || s.userId === c.startedBy) continue;
      const yours = after.phase === 'playing' && s.toAct;
      out.push({
        userId: s.userId,
        title: fit(
          c.mover ? `${c.mover} started a game of ${name} with you${yours ? ': your turn' : ''}` : null,
          yours ? `A new game of ${name}: your turn` : `You're in a new game of ${name}`,
        ),
      });
    }
  } else if (after.phase === 'playing' && before?.phase === 'over') {
    // Play again: the last one said yes and the next game is on. Everyone hears, the one to move first that it's their turn.
    for (const s of after.seats) {
      if (!away(s.userId)) continue;
      const yours = s.toAct && !(c.wants && !c.wants(after.seats.indexOf(s)));
      out.push({
        userId: s.userId,
        title: fit(
          c.mover ? `${c.mover} said yes to another game of ${name}${yours ? ': your turn' : ''}` : null,
          yours ? `Another game of ${name}: your turn` : `Another game of ${name} has started`,
        ),
      });
    }
  } else if (after.phase === 'over' && before?.phase === 'over') {
    // Someone asked to play again: tell whoever hasn't yet.
    const asked = new Set(after.again ?? []);
    const fresh = [...asked].some((id) => !(before.again ?? []).includes(id));
    if (fresh) {
      for (const s of after.seats) {
        if (!away(s.userId) || asked.has(s.userId)) continue;
        out.push({ userId: s.userId, title: fit(c.mover ? `${c.mover} wants another game of ${name}` : null, `Someone wants another game of ${name}`) });
      }
    }
  } else if (after.phase === 'playing') {
    const started = before?.phase !== 'playing';
    after.seats.forEach((s, i) => {
      if (!s.toAct || !away(s.userId)) return;
      const had = !started && before!.seats[i]?.userId === s.userId && before!.seats[i]!.toAct;
      if (had || (c.wants && !c.wants(i))) return;
      out.push({ userId: s.userId, title: fit(!started && c.mover ? `${c.mover} played, it's your turn in ${name}` : null, `It's your turn in ${name}`) });
    });
  } else if (after.phase === 'over' && before?.phase === 'playing') {
    const firsts = after.seats.filter((s) => s.place === 1);
    const allTied = after.seats.every((s) => s.place === after.seats[0]?.place);
    for (const s of after.seats) {
      if (!away(s.userId)) continue;
      const title = allTied
        ? after.seats.length === 2
          ? `${name} ended in a draw`
          : `${name} is over`
        : firsts.length === 1
          ? firsts[0] === s
            ? `You won ${name}`
            : fit(`${firsts[0]!.name} won ${name}`, `${name} is over`)
          : s.place === 1
            ? `You tied for first in ${name}`
            : `${name} is over`;
      out.push({ userId: s.userId, title });
    }
  }
  return out;
}

/** The words with a name in them, or the plain ones when a long name makes them too long for a notification. */
export const fit = (named: string | null, plain: string) => (named !== null && [...named].length <= NOTIFY_MAX_TITLE ? named : plain);

/**
 * Sends them: one `notify()` per wording, each opening the game. Every notification for
 * one game shares a tag, so a newer one replaces the last instead of piling up. It never
 * throws: a game carries on whether or not the notification went.
 */
export async function sendTurnNotices(env: NotifyEnv, n: TurnNotices, log: (m: string, e: unknown) => void = console.error): Promise<void> {
  const byTitle = new Map<string, string[]>();
  for (const { userId, title } of n.notices) byTitle.set(title, [...(byTitle.get(title) ?? []), userId]);
  for (const [title, to] of byTitle) {
    try {
      await notify(env, { to, title, path: seatPath(n.game, n.ref), tag: `turn:${n.game}:${n.ref}` });
    } catch (error) {
      log(`Turn notifications for ${n.game} ${n.ref} weren't sent`, error);
    }
  }
}
