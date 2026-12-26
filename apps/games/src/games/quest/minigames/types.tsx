/**
 * What every Quest minigame's screens get and give (src/games/quest/minigames/): each
 * minigame's own view, everyone's names and pictures, and `send` for its messages (Quest
 * wraps them as `{ t: 'mg', m }`).
 */
import { useState, type ComponentType, type ReactNode } from 'react';
import type { Minigame } from '../../../../shared/quest/minigame';
import { screenNow, useScreenNow } from '../../../party/clock';
import { MARKS, useCountdownAlerts } from '../countdown';
import { soundAhead } from '../ahead';
import { playCountdown } from '../sound';
import type { StreamPort } from '../../../party/stream';

export interface MinigameProps {
  view: unknown;
  people: Record<string, { name: string; picture: string | null }>;
  /** Who's playing, in order. */
  players: string[];
  you: string | null;
  send: (m: unknown) => void;
  disabled: boolean;
  /** Each player's team color, on the TV (their goat's). */
  colors?: Record<string, string>;
  /**
   * Live moves, many a second, never saved: a phone's go to the TVs, which hear them with
   * the sender's seat (only this minigame's). Missing where there's no room (a preview).
   */
  stream?: StreamPort;
}

/**
 * A practice run on one phone (src/games/quest/Practice.tsx): the minigame's own rules,
 * played right there with dice of its own, so it never sees the real one's. It gets no
 * `send` and no `stream`: nothing reaches the room, the TV or anyone else.
 */
export interface PracticeProps {
  /** The minigame's rules, to play by on this phone alone. */
  game: Minigame;
  you: string;
  people: MinigameProps['people'];
}

export interface MinigameScreens {
  Phone(props: MinigameProps): ReactNode;
  Tv(props: MinigameProps): ReactNode;
  /** A practice run, on this phone only (each kit has one: kits/practice.tsx). */
  Practice: ComponentType<PracticeProps>;
}

export const nameOf = (p: MinigameProps, k: string) => p.people[k]?.name ?? 'Someone';

/**
 * Seconds left, counting down on the page between updates, on the screens' clock: it holds
 * while the party's host has the game paused (src/party/clock.ts).
 */
export function useSecondsLeft(ms: number | null): number | null {
  const [base, setBase] = useState(() => ({ ms, at: screenNow() }));
  if (base.ms !== ms) setBase({ ms, at: screenNow() });
  const now = useScreenNow(ms !== null);
  return base.ms === null ? null : Math.max(0, Math.ceil((base.ms - (Math.max(now, base.at) - base.at)) / 1000));
}

export function Panel({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4">{children}</div>;
}

/**
 * A minigame's clock on the TV, ending at `endAt` on the screens' clock (null while none
 * runs): it beeps at 10 seconds, each of the last 5 and 0, like the board's (../countdown.ts),
 * when the TV's sound is on. `key` names the clock (a round, a phase), so a new one starts afresh.
 */
export function useClockBeeps(endAt: number | null, key: string) {
  useCountdownAlerts(endAt, key, playCountdown, MARKS, soundAhead);
}
