/**
 * The speed duel kit's screens (shared/quest/kits/duel.ts). A game brings only its board
 * (`DuelBoard`: its own view, which seat you are, and a way to move); the kit lays out who's
 * playing whom, the move clock and the result.
 *
 * - **Phone:** your board, big, with a clock bar that empties over your 3 seconds.
 * - **TV:** a duel's one board, big, the two players either side; a round's boards in a
 *   grid, each with its two players.
 * - **Practice:** your board against the computer, on this phone only.
 */
import { Avatar, cn } from '@webecke/ui';
import { Bot, Crown } from 'lucide-react';
import type { ComponentType } from 'react';
import type { DuelTableView, DuelView } from '../../../../shared/quest/kits/duel';
import { nameOf, type MinigameProps, type MinigameScreens } from '../minigames/types';
import { RulesPractice } from './practice';

export interface DuelBoardProps {
  /** The game's own view of this board. */
  view: unknown;
  /** Your seat, or null on the TV and for anyone watching. */
  you: number | null;
  /** Seats to move now (empty once it's over). */
  toAct: number[];
  /** Each seat's player's name ('Computer' for a computer player). */
  names: string[];
  onMove?: (move: unknown) => void;
  disabled?: boolean;
}

export interface DuelLook {
  Board: ComponentType<DuelBoardProps>;
  /**
   * Each seat's own color, for the names (Connect 4's red and yellow), or the colors for a
   * board's view, for a game where they change as it goes (Filler's, Tack's).
   */
  seatColors: readonly string[] | ((view: unknown) => readonly string[]);
  /**
   * The board's width over its height, for a board taller than a little wider than square
   * (the TV makes it narrower, so it fits the screen). Left out: wide enough to fit as it is.
   */
  aspect?: number;
}

const colorsFor = (look: DuelLook, t: DuelTableView) => (typeof look.seatColors === 'function' ? look.seatColors(t.view) : look.seatColors);
const namesOf = (p: MinigameProps, t: DuelTableView) => t.seats.map((_, seat) => seatName(p, t, seat));

const COMPUTER = 'Computer';

export function speedDuelScreens(look: DuelLook): MinigameScreens {
  const Phone = (p: MinigameProps) => <DuelPhone p={p} look={look} />;
  return {
    Phone,
    Tv: (p) => <DuelTv p={p} look={look} />,
    // Practice: your board against the game's own computer player, on the same clock.
    Practice: (p) => <RulesPractice p={p} Phone={Phone} />,
  };
}

function seatName(p: MinigameProps, t: DuelTableView, seat: number) {
  const k = t.seats[seat];
  return k ? nameOf(p, k) : COMPUTER;
}

/** How it ended for a seat: won, drew or lost, or null while it's on. */
function outcome(t: DuelTableView, seat: number): 'won' | 'drew' | 'lost' | null {
  if (!t.places) return null;
  const best = Math.min(...t.places);
  if (t.places[seat] !== best) return 'lost';
  return t.places.filter((x) => x === best).length > 1 ? 'drew' : 'won';
}

/**
 * A bar that empties over the move's time, from what's left when the view came. Before the
 * first move (the moment everyone gets to see the board) more than a move's time is left:
 * the bar waits full until the move's own time starts.
 */
function MoveClock({ ms, total, className }: { ms: number | null; total: number; className?: string }) {
  if (ms === null) return <div className={cn('h-2 rounded-full bg-black/10 dark:bg-white/10', className)} />;
  const start = Math.min(1, ms / total);
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10', className)} role="timer" aria-label={`${Math.ceil(ms / 1000)} seconds to move`}>
      {/* Keyed by the time left, so each new move starts it full again. */}
      <div
        key={ms}
        className={cn('quest-duel-clock h-full rounded-full', ms < 1200 ? 'bg-rose-500' : 'bg-(--brand-accent)')}
        style={{ width: `${start * 100}%`, animationDuration: `${Math.min(ms, total)}ms`, animationDelay: `${Math.max(0, ms - total)}ms` }}
      />
    </div>
  );
}

function Face({ p, k, className }: { p: MinigameProps; k: string | null; className?: string }) {
  if (!k)
    return (
      <span className={cn('bg-muted text-muted-foreground flex items-center justify-center rounded-full', className)}>
        <Bot className="size-1/2" aria-hidden />
      </span>
    );
  return <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className={className} />;
}

function DuelPhone({ p, look }: { p: MinigameProps; look: DuelLook }) {
  const v = p.view as DuelView;
  const t = v.mine !== null ? v.tables[v.mine] : null;
  if (!t || t.you === null)
    return <p className="text-muted-foreground text-center text-lg">Watch the TV!</p>;
  const me = t.you;
  const them = 1 - me;
  const colors = colorsFor(look, t);
  const mine = t.toAct.includes(me);
  const end = outcome(t, me);
  const status = end
    ? end === 'won'
      ? 'You won!'
      : end === 'drew'
        ? 'A draw'
        : `${seatName(p, t, them)} won`
    : v.phase !== 'play'
      ? 'Time!'
      : mine
        ? 'Your move!'
        : `${seatName(p, t, them)}’s move`;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 font-semibold">
          <span className="size-3 shrink-0 rounded-full" style={{ background: colors[me] }} aria-hidden />
          You
        </span>
        <span className="text-muted-foreground">vs</span>
        <span className="flex min-w-0 items-center gap-2 font-semibold">
          <span className="truncate">{seatName(p, t, them)}</span>
          <span className="size-3 shrink-0 rounded-full" style={{ background: colors[them] }} aria-hidden />
        </span>
      </div>
      <p className={cn('font-heading text-center text-2xl font-bold', mine && 'text-(--brand-accent)')} role="status" aria-live="polite">
        {status}
      </p>
      {/* A round's boards end at different times: once yours is over, say why nothing's happening. */}
      {end && v.phase === 'play' && v.tables.some((x) => x.places === null) ? (
        <p className="text-muted-foreground -my-1.5 text-center">The others are still playing.</p>
      ) : (
        <MoveClock ms={mine ? t.moveEndsIn : null} total={v.moveMs} />
      )}
      <look.Board view={t.view} you={me} toAct={t.toAct} names={namesOf(p, t)} onMove={p.send} disabled={p.disabled || !mine} />
    </div>
  );
}

function DuelTv({ p, look }: { p: MinigameProps; look: DuelLook }) {
  const v = p.view as DuelView;
  const m = v.tables.length;
  const one = m === 1;
  // A round's boards side by side: one row up to 4, then rows of 4, then of 6.
  const cols = m <= 4 ? m : m <= 8 ? 4 : 6;
  const rows = Math.ceil(m / cols);
  return (
    <div className="flex h-full flex-col items-center justify-center px-10 pt-24 pb-8">
      <div className={cn('grid w-full items-start gap-6', one && 'max-w-6xl')} style={one ? undefined : { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {v.tables.map((t, i) => (
          <TvTable key={i} p={p} t={t} look={look} big={one} moveMs={v.moveMs} boardRem={rows === 1 ? 20 : rows === 2 ? 13 : 8} boardHeightRem={rows === 1 ? 26 : rows === 2 ? 12 : 7} />
        ))}
      </div>
    </div>
  );
}

function TvTable({ p, t, look, big, moveMs, boardRem, boardHeightRem }: { p: MinigameProps; t: DuelTableView; look: DuelLook; big: boolean; moveMs: number; boardRem: number; boardHeightRem: number }) {
  const colors = colorsFor(look, t);
  const names = namesOf(p, t);
  const side = (seat: number) => {
    const end = outcome(t, seat);
    const toMove = t.toAct.includes(seat);
    const k = t.seats[seat] ?? null;
    return (
      <div className={cn('flex min-w-0 flex-col items-center gap-2 transition-opacity', end === 'lost' && 'opacity-50')}>
        <span className="relative">
          {end === 'won' && <Crown className={cn('text-(--brand-accent) absolute left-1/2 -translate-x-1/2 drop-shadow-lg', big ? '-top-12 size-12' : '-top-6 size-6')} aria-hidden />}
          <span className="block rounded-full p-1.5" style={{ background: colors[seat], boxShadow: toMove ? `0 0 0 4px #fff, 0 0 28px 6px ${colors[seat]}` : undefined }}>
            <Face p={p} k={k} className={big ? 'size-32' : 'size-11'} />
          </span>
        </span>
        <span className={cn('font-heading max-w-full truncate font-bold', big ? 'text-4xl' : 'text-lg')}>{seatName(p, t, seat)}</span>
        {big && (
          <span className="text-2xl opacity-80">{end === 'won' ? 'Wins!' : end === 'drew' ? 'Draw' : toMove ? 'To move' : '\u00a0'}</span>
        )}
      </div>
    );
  };
  const clock = <MoveClock ms={t.moveEndsIn} total={moveMs} className={big ? 'h-3' : 'h-1.5'} />;
  if (big)
    return (
      <div
        className="grid grid-cols-[1fr_minmax(0,34rem)_1fr] items-center gap-10"
        // A tall board is as wide as the screen's height leaves room for, under the names and over the clock.
        style={look.aspect ? { gridTemplateColumns: `1fr minmax(0, min(34rem, calc((100svh - 19rem) * ${look.aspect}))) 1fr` } : undefined}
      >
        {side(0)}
        <div className="flex flex-col gap-4">
          <look.Board view={t.view} you={null} toAct={t.toAct} names={names} />
          {clock}
        </div>
        {side(1)}
      </div>
    );
  return (
    <div className="flex flex-col gap-2 rounded-3xl bg-white/5 p-3 pt-5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        {side(0)}
        <span className={cn('text-lg', outcome(t, 0) === 'drew' ? 'font-bold' : 'opacity-60')}>{outcome(t, 0) === 'drew' ? 'Draw' : 'vs'}</span>
        {side(1)}
      </div>
      <div className="mx-auto w-full" style={{ maxWidth: `${look.aspect ? Math.min(boardRem, boardHeightRem * look.aspect) : boardRem}rem` }}>
        <look.Board view={t.view} you={null} toAct={t.toAct} names={names} />
      </div>
      {clock}
    </div>
  );
}
