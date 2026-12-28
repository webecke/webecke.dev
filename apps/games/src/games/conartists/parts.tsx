/** What Con Artists' phone and TV screens share: the clock, money, who's done, and when each thing in a reveal shows. */
import { Avatar, cn } from '@webecke/ui';
import { Check, Pencil, Timer } from 'lucide-react';
import { useMemo } from 'react';
import { REVEAL_MS, type GameView, type PlayerView } from '../../../shared/conartists/online';
import { screenNow, useScreenNow } from '../../party/clock';
import { revealTimes } from './reveal';

export const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;

/** Ms left on the view's clock now, on the screens' clock (it holds while the party is paused). Null without one. */
export function useTimeLeft(g: GameView): number | null {
  const got = useMemo(() => screenNow(), [g]);
  const now = useScreenNow(g.timeLeft !== null);
  return g.timeLeft === null ? null : Math.max(0, got + g.timeLeft - Math.max(now, got));
}

export function Clock({ left, className }: { left: number | null; className?: string }) {
  if (left === null) return null;
  const secs = Math.ceil(left / 1000);
  return (
    <span className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 5 && 'text-(--con-red)', className)} role="timer" aria-label={`${secs} seconds left`}>
      <Timer className="size-[1em]" aria-hidden />
      {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
    </span>
  );
}

export const ranked = (players: PlayerView[]) => [...players].sort((a, b) => b.score - a.score);
export const placeOf = (players: PlayerView[], p: PlayerView) => 1 + players.filter((q) => q.score > p.score).length;

/** Who's in, and who's still working. Never what. `skip` is the artist while the rest write. */
export function Working({ g, big, skip }: { g: GameView; big?: boolean; skip?: string }) {
  return (
    <ul className={cn('grid', big ? 'grid-cols-4 gap-4' : 'grid-cols-2 gap-2')}>
      {g.players
        .filter((p) => !p.gone && p.key !== skip)
        .map((p) => (
          <li
            key={p.key}
            className={cn(
              'flex min-w-0 items-center gap-2 rounded-lg border px-3',
              big ? 'border-white/15 bg-white/10 py-[0.5em] text-[1.25em]' : 'bg-muted/50 py-1.5',
              p.done && (big ? 'ring-2 ring-(--con-gold)' : 'border-primary'),
            )}
          >
            <Avatar name={p.name} src={p.picture} className={big ? 'size-[1.9em]' : 'size-7'} />
            <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
            {p.done ? (
              <Check className={cn('shrink-0', big ? 'size-7 text-(--con-gold)' : 'text-primary size-5')} aria-label="Done" />
            ) : (
              <Pencil className={cn('shrink-0 opacity-50', big ? 'size-7' : 'size-5')} aria-label="Working" />
            )}
          </li>
        ))}
    </ul>
  );
}

/** Which prompts a reveal has shown by now, and whether the real one is out. */
export function useReveal(g: GameView, left: number | null) {
  const options = g.phase === 'reveal' ? (g.ad?.options ?? []) : [];
  const { at, real } = revealTimes(options);
  const gone = REVEAL_MS - (left ?? 0);
  return { shown: (i: number) => g.phase === 'reveal' && gone >= at[i]!, out: g.phase === 'reveal' && gone >= real };
}

/** The scores to show: a reveal's money lands only once the real prompt is out. */
export const settled = (g: GameView, out: boolean): PlayerView[] =>
  g.phase !== 'reveal' || out ? g.players : g.players.map((p) => ({ ...p, score: p.score - (g.ad?.earned?.[p.key] ?? 0) }));

export const winnerLine = (g: GameView, you: string | null) => {
  if (g.ended) return 'Too few artists were left at the gallery. Nobody wins this one.';
  const list = ranked(g.players.filter((p) => !p.gone));
  const top = list[0];
  if (!top || top.score === 0) return 'No patrons, no sales, no winner.';
  const champs = list.filter((p) => p.score === top.score).map((p) => (p.key === you ? 'You' : p.name));
  return champs.length > 1 ? `${champs.join(' & ')} share a museum wing` : `${champs[0]} ${champs[0] === 'You' ? 'get' : 'gets'} a museum wing`;
};
