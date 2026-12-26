/**
 * The watch kit's screens (shared/quest/kits/watch.ts). A game brings what the TV shows
 * (`Show`) and how a phone answers (`Answer`); the kit does the rest:
 *
 * - **TV:** "Round 2 of 3", the show, then the reveal: the right answer (the game's `Show`
 *   again, with `truth`), everyone's answers and points, and the totals so far.
 * - **Phone:** "Watch the TV!" during the show (unless the game answers during it), the
 *   game's answer, then your points and place.
 * - **Practice:** the TV's screen, small, over the phone's, on this phone only. A game's
 *   `Answer` and `Show` can talk over a stream (Stop the Clock's who's holding): in a practice
 *   run that's a loop on this page (`PracticeLoop`), from your phone's screen to the small TV.
 */
import { Avatar, cn } from '@webecke/ui';
import { Check, Crown } from 'lucide-react';
import { createContext, useContext, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { WatchView } from '../../../../shared/quest/kits/watch';
import { screenNow, useScreenNow } from '../../../party/clock';
import { nameOf, useClockBeeps, type MinigameProps, type MinigameScreens } from '../minigames/types';
import { RulesPractice, useInPractice } from './practice';
import { showStartOf, steadyStart, type ShowStart } from './watch-clock';

/** The room's stream, as minigames get it (src/party/stream.ts). */
type StreamPort = NonNullable<MinigameProps['stream']>;
type Heard = Parameters<StreamPort['listen']>[0];

/** When the show starts and ends, on this page's clock. */
export interface ShowClock {
  startAt: number;
  endAt: number;
}

export interface ShowProps<C, T> extends ShowClock {
  clue: C;
  /** The right answer, at the reveal (null during the show). */
  truth: T | null;
  round: number;
  /** At the reveal: everyone's answers, for a game that draws them on its own show. */
  answers: { seat: string; answer: unknown; points: number }[] | null;
  /** When this phase ends, on this page's clock (at the reveal, when it goes). */
  phaseEndAt: number;
  /** What the players' `Answer`s stream, heard with their seats (missing where there's none). */
  stream?: StreamPort;
  p: MinigameProps;
}

export interface AnswerProps<C> extends ShowClock {
  clue: C;
  /** Answers are open (during the show for a game that answers then, after it otherwise). */
  open: boolean;
  /** Sends your answer: once a round. */
  answer(a: unknown): void;
  round: number;
  /** When answers close, on this page's clock. */
  answerEndAt: number;
  /** Live, never-saved messages to the TVs' `Show` (missing where there's none). */
  stream?: StreamPort;
}

/** `P`: what a phone's `clue` is, for a game whose phones get a `playerClue` of their own. */
export interface WatchScreens<C, T, P = C> {
  Show: ComponentType<ShowProps<C, T>>;
  Answer: ComponentType<AnswerProps<P>>;
  /** Someone's answer in a few characters, for the reveal ("7", "Left box", "9.84s"); `points`, what it got, for a game that says why. */
  label(answer: unknown, truth: T, points: number): ReactNode;
  /** The right answer in a few words, over the reveal ("12 goats"). */
  truthLabel(truth: T): string;
  /** Your own answer on your phone at the reveal ("You let go at 9.88"); left out, it isn't shown. */
  mine?(answer: unknown, truth: T, points: number): string;
  /** `false`: the TV's "Round 2 of 3" leaves out its 3, 2, 1, for a show that counts in itself. */
  readyCount?: false;
  /** `true`: the game's `Show` says who's answered itself, so the TV leaves out its list beside the show. */
  ownAnswered?: true;
}

/**
 * A practice run's stream: what this phone's `Answer` sends, its `Show` above hears, as from
 * you. A loop on this page; nothing leaves it.
 */
const PracticeStream = createContext<StreamPort | undefined>(undefined);

function PracticeLoop({ you, children }: { you: string; children: ReactNode }) {
  const port = useMemo<StreamPort>(() => {
    const heard = new Set<Heard>();
    return {
      send: (m) => heard.forEach((fn) => fn(you, m)),
      listen: (fn) => {
        heard.add(fn);
        return () => void heard.delete(fn);
      },
    };
  }, [you]);
  return <PracticeStream.Provider value={port}>{children}</PracticeStream.Provider>;
}

/**
 * The view's times, on this page's clock: the screens' clock, which holds while the party's
 * host has the game paused (src/party/clock.ts). A show's `Show` and `Answer` draw by it too.
 */
function useClock(v: WatchView): ShowClock & { answerEndAt: number; phaseEndAt: number } {
  const start = useRef<ShowStart | null>(null);
  return useMemo(() => {
    const now = screenNow();
    start.current = steadyStart(start.current, showStartOf(v, now));
    const startAt = start.current.at;
    return { startAt, endAt: startAt + v.showMs, answerEndAt: now + v.answerEndsIn, phaseEndAt: now + (v.endsIn ?? 0) };
    // A new view brings fresh times; only they matter.
  }, [v]);
}

/** The screens' time, every `every` ms while `on`. */
export const useNow = (on: boolean, every = 100) => useScreenNow(on, every);

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

export function watchScreens<C, T, P = C>(g: WatchScreens<C, T, P>): MinigameScreens {
  function Phone(p: MinigameProps) {
    const v = p.view as WatchView;
    const clock = useClock(v);
    const now = useNow(v.phase === 'answer' || v.phase === 'show', 250);
    const loop = useContext(PracticeStream);
    const stream = p.stream ?? loop;
    const [sent, setSent] = useState<number | null>(null);
    const answered = !!v.you?.answered || sent === v.round;
    const open = v.phase === 'answer' || (v.answerDuring && v.phase === 'show');
    // In a practice run the show is the small screen just above.
    const tv = useInPractice() ? 'the screen above' : 'the TV';
    if (!v.you) return <Big>Watch the TV!</Big>;
    if (v.phase === 'ready')
      return (
        <Big sub={`Round ${v.round + 1} of ${v.rounds}`}>
          <span className="quest-qd-pop inline-block">Eyes on {tv}…</span>
        </Big>
      );
    if (v.phase === 'final' || v.phase === 'done') {
      const place = v.totals.findIndex((t) => t.seat === p.you);
      const mine = v.totals[place]?.points ?? 0;
      return <Big sub={`${mine} point${mine === 1 ? '' : 's'}`}>{place >= 0 ? `You came ${ordinal(rankOf(v.totals, place))}` : 'All done'}</Big>;
    }
    if (v.phase === 'reveal') {
      const pts = v.you.points ?? 0;
      const yours = g.mine && v.truth !== null ? v.answers?.find((a) => a.seat === p.you) : undefined;
      return (
        <Big sub={v.truth !== null ? g.truthLabel(v.truth as T) : undefined} mine={yours && g.mine ? g.mine(yours.answer, v.truth as T, yours.points) : undefined}>
          <span className={cn('quest-qd-pop inline-block', pts > 0 ? 'text-emerald-500' : 'text-muted-foreground')}>{pts > 0 ? `+${pts}` : answered ? 'Missed it' : 'No answer'}</span>
        </Big>
      );
    }
    if (answered) return <Big sub={`Watch ${tv} for the answer`}>Locked in</Big>;
    if (!open || v.clue === null) return <Big sub="You answer here after">{tv === 'the TV' ? 'Watch the TV!' : 'Watch the screen above!'}</Big>;
    const left = Math.max(0, Math.ceil((clock.answerEndAt - now) / 1000));
    return (
      <div className="flex flex-col gap-3">
        {!v.answerDuring && (
          <p className="text-center font-semibold tabular-nums" role="status">
            {left}s left
          </p>
        )}
        <g.Answer
          clue={v.clue as P}
          open={!p.disabled}
          round={v.round}
          startAt={clock.startAt}
          endAt={clock.endAt}
          answerEndAt={clock.answerEndAt}
          stream={stream}
          answer={(a) => {
            if (answered) return;
            setSent(v.round);
            p.send({ t: 'answer', answer: a });
          }}
        />
      </div>
    );
  }

  function Tv(p: MinigameProps) {
    const v = p.view as WatchView;
    const clock = useClock(v);
    const now = useNow(v.phase === 'ready' || v.phase === 'answer', 250);
    // The answer time's alerts (useClockBeeps), on a real TV only: a practice run's "TV" is a phone.
    const practice = useInPractice();
    const loop = useContext(PracticeStream);
    const stream = p.stream ?? loop;
    useClockBeeps(v.phase === 'answer' && !practice ? clock.answerEndAt : null, String(v.round));
    if (v.phase === 'ready')
      return (
        <Center p={p}>
          {g.readyCount === false ? (
            <p key={v.round} className="quest-qd-pop font-heading text-7xl font-bold">
              Round {v.round + 1} of {v.rounds}
            </p>
          ) : (
            <>
              <p className="text-3xl font-semibold opacity-80">
                Round {v.round + 1} of {v.rounds}
              </p>
              <p key={v.round} className="quest-qd-pop font-heading text-8xl font-bold tabular-nums">
                {Math.max(1, Math.ceil((clock.startAt - now) / 1000))}
              </p>
            </>
          )}
          <Answered p={p} v={v} />
        </Center>
      );
    if (v.phase === 'final' || v.phase === 'done') return <Totals p={p} v={v} final />;
    const showing = v.clue !== null;
    const revealed = v.phase === 'reveal';
    return (
      <div className={cn('flex h-full flex-col items-center gap-4 px-12 pb-6', duelTop(p))}>
        <p className="font-heading text-4xl font-bold tabular-nums" role="status">
          {revealed && v.truth !== null
            ? g.truthLabel(v.truth as T)
            : v.phase === 'answer'
              ? `Answer on your phone! ${Math.max(0, Math.ceil((clock.answerEndAt - now) / 1000))}s`
              : `Round ${v.round + 1} of ${v.rounds}`}
        </p>
        <div className="flex min-h-0 w-full flex-1 gap-8">
          <div className="relative min-h-0 min-w-0 flex-1">
            {showing && <g.Show clue={v.clue as C} truth={revealed ? (v.truth as T) : null} round={v.round} answers={v.answers} startAt={clock.startAt} endAt={clock.endAt} phaseEndAt={clock.phaseEndAt} stream={stream} p={p} />}
          </div>
          {revealed ? <Reveal p={p} v={v} label={(a, pts) => g.label(a, v.truth as T, pts)} /> : v.phase === 'answer' || (v.answerDuring && !g.ownAnswered) ? <Answered p={p} v={v} side /> : null}
        </div>
      </div>
    );
  }

  // Practice: the show on a small TV above your phone's answer, all on this phone.
  return {
    Phone,
    Tv,
    Practice: (p) => (
      <PracticeLoop you={p.you}>
        <RulesPractice p={p} Phone={Phone} show={Tv} />
      </PracticeLoop>
    ),
  };
}

/** Competition rank: a tie shares the better place. */
function rankOf(totals: { points: number }[], i: number) {
  return totals.findIndex((t) => t.points === totals[i]!.points) + 1;
}

function Big({ children, sub, mine }: { children: ReactNode; sub?: string; mine?: string }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-2 text-center" role="status">
      <p className="font-heading text-4xl font-bold">{children}</p>
      {mine && <p className="text-xl font-semibold tabular-nums">{mine}</p>}
      {sub && <p className="text-muted-foreground text-lg">{sub}</p>}
    </div>
  );
}

/** Room at the top: in a duel, Quest's TV puts the two names and the stakes across it. */
const duelTop = (p: MinigameProps) => (p.players.length <= 2 ? 'pt-24' : 'pt-16');

function Center({ p, children }: { p: MinigameProps; children: ReactNode }) {
  return <div className={cn('flex h-full flex-col items-center justify-center gap-6 px-16 pb-8', duelTop(p))}>{children}</div>;
}

function Face({ p, k, size, dim }: { p: MinigameProps; k: string; size: string; dim?: boolean }) {
  return (
    <span className={cn('block shrink-0 rounded-full p-1 transition-opacity', dim && 'opacity-35')} style={{ background: p.colors?.[k] ?? '#64748b', width: size, height: size }}>
      <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className="size-full" />
    </span>
  );
}

/** Everyone's face, lit once they've answered. */
function Answered({ p, v, side }: { p: MinigameProps; v: WatchView; side?: boolean }) {
  const players = v.totals.map((t) => t.seat);
  const size = players.length <= 8 ? '4.5rem' : players.length <= 14 ? '3.5rem' : '2.75rem';
  return (
    <ul className={cn('flex flex-wrap justify-center gap-3', side && 'w-72 shrink-0 content-center')} aria-label="Who's answered">
      {players.map((k) => {
        const done = v.answered.includes(k);
        return (
          <li key={k} className="relative" title={nameOf(p, k)}>
            <Face p={p} k={k} size={size} dim={!done} />
            {done && <Check className="absolute -right-1 -bottom-1 size-7 rounded-full bg-emerald-500 p-1 text-white" aria-hidden />}
          </li>
        );
      })}
    </ul>
  );
}

/** The round's answers, best first, and the points they got. Over 12 players, two columns of faces and points. */
function Reveal({ p, v, label }: { p: MinigameProps; v: WatchView; label: (a: unknown, points: number) => ReactNode }) {
  const got = new Map((v.answers ?? []).map((a) => [a.seat, a]));
  const rows = v.totals.map((t) => ({ seat: t.seat, total: t.points, a: got.get(t.seat) ?? null })).sort((x, y) => (y.a?.points ?? -1) - (x.a?.points ?? -1) || y.total - x.total);
  const n = rows.length;
  // Up to 24 rows fit the TV's height: past 12 they're tighter.
  const text = n <= 6 ? 'text-2xl' : n <= 10 ? 'text-xl' : n <= 12 ? 'text-base' : 'text-base leading-none';
  const size = n <= 6 ? '3.25rem' : n <= 10 ? '2.5rem' : n <= 12 ? '1.75rem' : '1.3rem';
  return (
    <ol className={cn('flex w-[26rem] shrink-0 flex-col justify-center', n <= 12 ? 'gap-2' : 'gap-0.5')}>
      {rows.map((r, i) => (
        <li key={r.seat} className={cn('quest-rise flex min-w-0 items-center gap-3', text)} style={{ animationDelay: `${i * (n > 12 ? 45 : 90)}ms` }}>
          <Face p={p} k={r.seat} size={size} />
          <span className="font-heading min-w-0 flex-1 truncate font-bold">{nameOf(p, r.seat)}</span>
          <span className="min-w-28 shrink-0 text-right whitespace-nowrap tabular-nums opacity-80">{r.a ? label(r.a.answer, r.a.points) : '—'}</span>
          <span className={cn('shrink-0 text-right font-bold tabular-nums', 'w-14', r.a && r.a.points > 0 ? 'text-emerald-400' : 'opacity-50')}>{r.a && r.a.points > 0 ? `+${r.a.points}` : '0'}</span>
        </li>
      ))}
    </ol>
  );
}

/** Everyone's points, most first; at the end, the winner crowned. */
function Totals({ p, v, final }: { p: MinigameProps; v: WatchView; final?: boolean }) {
  const n = v.totals.length;
  const top = v.totals[0]?.points ?? 0;
  const winners = final && top > 0 ? v.totals.filter((t) => t.points === top).map((t) => t.seat) : [];
  // Over 12 players, two columns.
  const two = n > 12;
  const rows = two ? Math.ceil(n / 2) : n;
  const rowH = rows <= 4 ? 5 : rows <= 8 ? 3.6 : rows <= 10 ? 2.6 : 2.2;
  return (
    <Center p={p}>
      <p className={cn('font-heading font-bold', two ? 'text-6xl' : 'text-7xl')}>{winners.length === 0 ? 'Nobody scored!' : winners.length === 1 ? `${nameOf(p, winners[0]!)} wins!` : 'A tie at the top!'}</p>
      <ol
        className={cn('w-full', two ? 'grid max-w-6xl grid-flow-col grid-cols-2 gap-x-16 gap-y-2' : 'flex max-w-4xl flex-col gap-2')}
        style={two ? { gridTemplateRows: `repeat(${rows}, auto)` } : undefined}
      >
        {v.totals.map((t, i) => {
          const won = winners.includes(t.seat);
          return (
            <li key={t.seat} className={cn('flex items-center gap-4', !won && 'opacity-70')} style={{ height: `${rowH}rem` }}>
              <span className="w-10 text-right text-2xl font-bold tabular-nums opacity-70">{rankOf(v.totals, i)}</span>
              <span className="relative">
                {won && <Crown className="text-(--brand-accent) absolute top-1/2 -left-12 size-9 -translate-y-1/2" aria-hidden />}
                <Face p={p} k={t.seat} size={`${rowH}rem`} />
              </span>
              <span className={cn('font-heading min-w-0 flex-1 truncate font-bold', rowH >= 3.6 ? 'text-3xl' : 'text-xl')}>{nameOf(p, t.seat)}</span>
              <span className={cn('font-bold tabular-nums', rowH >= 3.6 ? 'text-3xl' : 'text-xl')}>{t.points}</span>
            </li>
          );
        })}
      </ol>
    </Center>
  );
}
