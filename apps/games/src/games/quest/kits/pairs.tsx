/**
 * Half against half, by pairs (shared/quest/kits/pairs.ts), on the screens every minigame
 * played that way shares: the two sides' count, on the TV and on a phone. Each game draws its
 * own matches.
 * Red is always on the left with its triangle, blue on the right with its circle.
 */
import { cn } from '@webecke/ui';
import type { ReactNode } from 'react';
import type { PairsView, Side } from '../../../../shared/quest/kits/pairs';
import type { MinigameProps } from '../minigames/types';
import { SIDE_LOOK, SideMark, sideWins } from '../moments/sideLook';

/** In halves side `a` is always red. */
export const COLOR = { a: 'red', b: 'blue' } as const;
export const sideWord = (side: Side) => SIDE_LOOK[COLOR[side]].word;
export const sideBg = (side: Side) => SIDE_LOOK[COLOR[side]].bg;

export const sideOf = (pairs: PairsView, seat: string | null): Side | null => (seat === null ? null : pairs.a.includes(seat) ? 'a' : pairs.b.includes(seat) ? 'b' : null);

/** Why a side won: "3 matches to 1", or what settled it. `what`: what a match is called ("board"). */
export function whyWon(pairs: PairsView, what = 'match'): string {
  const { won, wins } = pairs;
  if (!won) return '';
  if (won.by === 'left') return 'Everyone on the other side left.';
  const [more, less] = [Math.max(wins.a, wins.b), Math.min(wins.a, wins.b)];
  if (won.by === 'matches') return `${more} ${more === 1 ? what : what === 'match' ? 'matches' : `${what}s`} to ${less}`;
  return won.by === 'first' ? `Level at ${more} each, and ${sideWord(won.side)} got there first.` : `Level at ${more} each. A coin toss gives it to ${sideWord(won.side)}!`;
}

/** The sides' count across the top of the TV, with what's going on between them, or who won. */
export function TvSides({ pairs, what, children }: { pairs: PairsView; what?: string; children?: ReactNode }) {
  const count = (side: Side) => {
    const lost = pairs.won && pairs.won.side !== side;
    return (
      <div className={cn('flex items-center gap-4 rounded-2xl px-5 py-2 text-white transition-opacity', side === 'b' && 'flex-row-reverse', lost && 'opacity-55')} style={{ background: sideBg(side) }}>
        <span className="font-heading flex items-center gap-2 text-3xl font-bold">
          <SideMark side={COLOR[side]} className="size-7" /> {sideWord(side)}
        </span>
        {/* Keyed, so each match won pops. */}
        <span key={pairs.wins[side]} className="quest-qd-pop font-heading min-w-12 text-center text-6xl leading-none font-bold tabular-nums" aria-label={`${sideWord(side)}: ${pairs.wins[side]} won`}>
          {pairs.wins[side]}
        </span>
      </div>
    );
  };
  return (
    <div className="grid w-full shrink-0 grid-cols-[auto_1fr_auto] items-center gap-6">
      {count('a')}
      <div className="flex min-w-0 flex-col items-center text-center" role="status" aria-live="polite">
        {pairs.won ? (
          <>
            <span className="font-heading text-5xl leading-tight font-bold">{sideWins(COLOR[pairs.won.side])}</span>
            <span className="text-2xl opacity-85">{whyWon(pairs, what)}</span>
          </>
        ) : (
          children
        )}
      </div>
      {count('b')}
    </div>
  );
}

/** The count on a phone, with your side marked, and once it's over, how your side did. */
export function PhoneSides({ p, pairs, what }: { p: MinigameProps; pairs: PairsView; what?: string }) {
  const mine = sideOf(pairs, p.you);
  const half = (side: Side) => (
    <span className={cn('flex min-w-0 flex-1 items-center gap-2 px-3 py-2', side === 'b' && 'flex-row-reverse')} style={{ background: sideBg(side) }}>
      <SideMark side={COLOR[side]} />
      <span className="truncate">
        {sideWord(side)}
        {mine === side && <span className="font-normal"> (you)</span>}
      </span>
      <span className={cn('font-heading text-2xl leading-none tabular-nums', side === 'a' ? 'ml-auto' : 'mr-auto')}>{pairs.wins[side]}</span>
    </span>
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-0.5 overflow-hidden rounded-2xl font-semibold text-white" role="group" aria-label={`Red ${pairs.wins.a}, Blue ${pairs.wins.b}`}>
        {half('a')}
        {half('b')}
      </div>
      {pairs.won && (
        <p className="text-center" role="status">
          <span className="font-heading block text-2xl font-bold">{mine === null ? sideWins(COLOR[pairs.won.side]) : pairs.won.side === mine ? 'Your side wins!' : `${sideWord(pairs.won.side)} side wins`}</span>
          <span className="text-muted-foreground">{whyWon(pairs, what)}</span>
        </p>
      )}
    </div>
  );
}
