/** Pieces Tack's pages share: the page frame, pickers, the players bar, and how to play. */
import { Avatar, Button, Container, cn } from '@webecke/ui';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Level } from '../../../shared/tack/ai';
import type { Tally } from '../../../shared/tack/online';
import type { Mark, Variant } from '../../../shared/tack/rules';
import { Link } from '../../router';
import { MarkIcon } from './Board';

export const VARIANT_NAMES: Record<Variant, string> = { classic: 'Classic', ultimate: 'Ultimate' };
export const LEVEL_NAMES: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

/** A Tack page: a back link, a title, and the page. */
export function TackPage({ title, back = '/tack', backLabel = 'Back to Tack', children, action }: { title: ReactNode; back?: string; backLabel?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Container className="flex flex-1 flex-col items-center gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-5 sm:py-8">
      <div className="flex w-full max-w-sm items-center gap-2 sm:max-w-[30rem]">
        <Link href={back} aria-label={backLabel} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </Container>
  );
}

/** A row of buttons where one is picked (like a segmented control). */
export function Picker<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cn('bg-muted grid gap-1 rounded-lg p-1', options.length === 2 ? 'grid-cols-2' : 'grid-cols-3', className)} role="group" aria-label={label}>
      {options.map((o) => (
        <Button key={o.value} variant={value === o.value ? 'default' : 'ghost'} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </Button>
      ))}
    </div>
  );
}

export interface Side {
  name: string;
  picture?: string | null;
  /** Show a goat (people) rather than nothing (the computer, a friend on this phone). */
  person?: boolean;
  score: number;
}

/** Who plays X and O, the score between them, and whose turn it is. */
export function PlayersBar({ x, o, turn, draws, you }: { x: Side; o: Side; turn: Mark | null; draws: number; you?: Mark | null }) {
  const one = (mark: Mark, side: Side) => (
    <div
      className={cn(
        'bg-card shadow-card flex min-w-0 flex-1 items-center gap-2 rounded-lg border p-2 transition-shadow',
        turn === mark && (mark === 'X' ? 'ring-tack-x ring-2' : 'ring-tack-o ring-2'),
        mark === 'O' && 'flex-row-reverse text-right',
      )}
    >
      <MarkIcon mark={mark} className="size-7 shrink-0" />
      {side.person && <Avatar name={side.name} src={side.picture} className="size-8 shrink-0" />}
      <div className="min-w-0 flex-1">
        <p className="truncate leading-tight font-semibold">{side.name}</p>
        {you === mark && <p className="text-muted-foreground text-sm">You</p>}
      </div>
    </div>
  );
  return (
    <div className="flex w-full max-w-sm items-stretch gap-2 sm:max-w-[30rem]" aria-label="Players">
      {one('X', x)}
      <div className="text-muted-foreground flex shrink-0 flex-col items-center justify-center px-1 text-center text-xs" aria-label={`Score ${x.score} to ${o.score}, ${draws} ${draws === 1 ? 'draw' : 'draws'}`}>
        <span className="text-foreground text-lg leading-tight font-bold tabular-nums">
          {x.score}–{o.score}
        </span>
        <span className="tabular-nums">
          {draws} {draws === 1 ? 'draw' : 'draws'}
        </span>
      </div>
      {one('O', o)}
    </div>
  );
}

/** "3 wins · 1 loss · 0 draws". */
export function tallyText(t: Tally): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return `${n(t.wins, 'win', 'wins')} · ${n(t.losses, 'loss', 'losses')} · ${n(t.draws, 'draw', 'draws')}`;
}

/** How to play, folded away. */
export function HowToPlay({ variant }: { variant: Variant }) {
  return (
    <details className="bg-card shadow-card w-full max-w-sm rounded-lg border sm:max-w-[30rem]">
      <summary className="flex min-h-11 cursor-pointer items-center px-4 font-semibold">How to play {VARIANT_NAMES[variant].toLowerCase()}</summary>
      <div className="text-muted-foreground flex flex-col gap-2 px-4 pb-4">
        {variant === 'classic' ? (
          <p>Take turns putting your mark in a square. Three in a row (across, down or corner to corner) wins. X goes first.</p>
        ) : (
          <>
            <p>Nine small tic-tac-toe boards make one big one. Win three small boards in a row to win the game.</p>
            <p>
              Where you play sends the other player: play the <strong className="text-foreground">top-right square</strong> of any board, and their next move
              must go in the <strong className="text-foreground">top-right board</strong>. The board they’re sent to glows.
            </p>
            <p>Three in a row wins a small board, and then it’s closed: nobody plays there again. A full board with no winner counts for nobody.</p>
            <p>If you’re sent to a closed board, you can play in any open board.</p>
          </>
        )}
      </div>
    </details>
  );
}
