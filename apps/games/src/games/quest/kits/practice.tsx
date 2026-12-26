/**
 * Practice runs, for every kit (src/games/quest/Practice.tsx is the frame round them): a
 * minigame's own rules run on this phone alone (`practice-run.ts`), shown with its own
 * screens. Nothing goes to the room: the screens' `send` lands here, and there's no stream.
 *
 * - `usePracticeRun`: the rules here, their clock run by this page's timers.
 * - `RulesPractice`: the minigame's phone screen played by those rules (a speed duel's
 *   board against its computer player, Quick Draw), with what the TV shows above it,
 *   small, for a game whose show is on the TV (the watch kit).
 * - `TvFrame`: a TV screen drawn small on a phone.
 *
 * It knows no game.
 */
import { cn } from '@webecke/ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { ActivityCtx } from '../../../../shared/party/activity';
import type { Minigame } from '../../../../shared/quest/minigame';
import type { MinigameProps, PracticeProps } from '../minigames/types';
import { screenNow, screenTimeout } from '../../../party/clock';
import { PRACTICE_COMPUTER, practiceLooking, practiceRand, practiceSend, practiceStart, practiceTick } from './practice-run';

export interface PracticeRun {
  /** What you see, and what the TV would. */
  view: unknown;
  tvView: unknown;
  /** Plays your message by the rules, here; says why if they refuse it. */
  send(raw: unknown): string | null;
}

/**
 * A minigame's rules on this phone: `players` start it (you first), `setup` can change the
 * start (Dial's computer clue), and the rules' clock runs on this page's timers, on the
 * screens' clock, so a practice run holds while the party's host has the game paused.
 */
export function usePracticeRun<D>(game: Minigame<D>, players: string[], setup?: (d: D, ctx: ActivityCtx) => D): PracticeRun {
  const [d, setD] = useState(() => {
    const now = screenNow();
    const first = practiceStart(game, players, now);
    return setup ? setup(first, { now: new Date(now), rand: practiceRand }) : first;
  });
  const current = useRef(d);
  current.current = d;

  useEffect(() => {
    const due = game.deadline(d);
    if (due === null) return;
    // A timer may come a moment early: it counts as its deadline, so the run never stalls.
    return screenTimeout(() => setD((x) => practiceTick(game, x, Math.max(screenNow(), due))), Math.max(0, due - screenNow()));
  }, [game, d]);

  const you = players[0]!;
  const send = useCallback(
    (raw: unknown) => {
      const c = practiceSend(game, current.current, you, raw, screenNow());
      if ('error' in c) return c.error;
      current.current = c.data;
      setD(c.data);
      return null;
    },
    [game, you],
  );
  // A view for each change, as the room sends one: its times are from then.
  const views = useMemo(() => {
    const now = screenNow();
    return { view: game.view(d, practiceLooking(you, players, now)), tvView: game.view(d, practiceLooking(null, players, now, true)) };
    // `players` is fixed for a run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, d, you]);
  return { ...views, send };
}

/** Everyone a practice run shows: you, and the computer where there is one. */
export const practicePeople = (p: PracticeProps): MinigameProps['people'] => ({ ...p.people, [PRACTICE_COMPUTER]: { name: 'Computer', picture: null } });

/**
 * The minigame's own phone screen, played by its rules here. `show`: the TV's screen above
 * it, small, for a game whose show is on the TV. `others` start the run with you (Dial's
 * clue giver); a speed duel brings its own computer player.
 */
/** True inside a practice run, where the "TV" is the small screen above, on this phone (in it, too: no TV sounds there). */
const InPractice = createContext(false);
export const useInPractice = () => useContext(InPractice);

export function RulesPractice<D>({
  p,
  Phone,
  show,
  others = [],
  setup,
}: {
  p: PracticeProps;
  Phone: ComponentType<MinigameProps>;
  show?: ComponentType<MinigameProps>;
  others?: string[];
  setup?: (d: D, ctx: ActivityCtx) => D;
}) {
  const [players] = useState(() => [p.you, ...others]);
  const run = usePracticeRun(p.game as Minigame<D>, players, setup);
  const people = practicePeople(p);
  const [error, setError] = useState<string | null>(null);
  const Show = show;
  return (
    <div className="flex flex-col gap-3">
      {Show && (
        <InPractice.Provider value>
          <TvFrame>
            <Show view={run.tvView} people={people} players={players} you={null} send={() => {}} disabled />
          </TvFrame>
        </InPractice.Provider>
      )}
      <InPractice.Provider value={!!Show}>
        <Phone view={run.view} people={people} players={players} you={p.you} send={(m) => setError(run.send(m))} disabled={false} />
      </InPractice.Provider>
      {error && (
        <p className="text-muted-foreground text-center text-sm" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** The TV's screens are drawn for this size, then shrunk to fit. */
const TV_W = 1280;
const TV_H = 720;

/** A TV screen, small: drawn at a TV's size and scaled down to the phone's width. */
export function TvFrame({ children, className }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <figure ref={box} className={cn('relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-950 text-white shadow-lg', className)} aria-label="What the TV shows">
      <div className="absolute top-0 left-0 origin-top-left" style={{ width: TV_W, height: TV_H, transform: `scale(${w / TV_W})`, visibility: w ? 'visible' : 'hidden' }}>
        {children}
      </div>
    </figure>
  );
}
