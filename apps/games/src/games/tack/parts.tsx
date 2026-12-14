/**
 * Pieces Tack's pages share: the chalkboard page frame, big choice tiles, the players
 * bar, the end-of-game panel, the game screen's layout, and how to play.
 */
import { Avatar, Container, cn } from '@webecke/ui';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Level } from '../../../shared/tack/ai';
import type { Tally } from '../../../shared/tack/online';
import type { Mark, Variant } from '../../../shared/tack/rules';
import { Link } from '../../router';
import { ChalkDefs, ChalkMark, Confetti } from './chalk';
import { ComputerFace } from './computers';

export const VARIANT_NAMES: Record<Variant, string> = { classic: 'Classic', ultimate: 'Ultimate' };
export const VARIANT_BLURBS: Record<Variant, string> = {
  classic: 'Tic-tac-toe. Three in a row wins.',
  ultimate: 'Nine boards in one. Where you play sends the other player.',
};

/**
 * A Tack page, on the chalkboard: a back link, a title, and the page. `wide` for pages
 * that use a desktop's room (the hub, a game).
 */
export function TackPage({
  title,
  back = '/tack',
  backLabel = 'Back to Tack',
  children,
  action,
  wide = false,
}: {
  title: ReactNode;
  back?: string;
  backLabel?: string;
  children: ReactNode;
  action?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="chalk flex flex-1 flex-col">
      <ChalkDefs />
      <Container wide={wide} className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-8">
        <div className="flex items-center gap-2">
          <Link href={back} aria-label={backLabel} className="focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 focus-visible:ring-2 focus-visible:outline-none">
            <ArrowLeft className="size-5" />
          </Link>
          <h2 className="chalk-text font-heading min-w-0 flex-1 truncate text-2xl font-bold">{title}</h2>
          {action}
        </div>
        {children}
      </Container>
    </div>
  );
}

/** A section's heading, in chalk. */
export function ChalkHeading({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cn('chalk-text font-heading text-lg font-bold', className)}>{children}</h3>;
}

/** "Step 2 of 3", as dots. */
export function Steps({ at, of }: { at: number; of: number }) {
  return (
    <div className="flex items-center gap-2" role="img" aria-label={`Step ${at} of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={cn('h-1.5 rounded-full transition-all', i + 1 === at ? 'bg-chalk-yellow w-8' : i + 1 < at ? 'bg-foreground/60 w-4' : 'bg-foreground/20 w-4')} />
      ))}
    </div>
  );
}

/**
 * A big choice drawn on the board: a picture, a title, a line about it. A link with
 * `href`, a button with `onClick`. `picked` outlines it in yellow chalk.
 */
export function ChoiceTile({
  href,
  onClick,
  picture,
  title,
  detail,
  aside,
  picked,
  className,
}: {
  href?: string;
  onClick?: () => void;
  picture?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  aside?: ReactNode;
  picked?: boolean;
  className?: string;
}) {
  const cls = cn(
    'chalk-card flex min-h-20 w-full items-center gap-4 p-4 text-left transition-colors',
    'hover:bg-white/6 active:bg-white/10 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none cursor-pointer',
    picked && 'chalk-card-active',
    className,
  );
  const inner = (
    <>
      {picture}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="chalk-text font-heading text-xl leading-tight font-bold">{title}</span>
        {detail && <span className="text-muted-foreground text-sm">{detail}</span>}
      </span>
      {aside ?? (href && <ChevronRight className="text-muted-foreground size-5 shrink-0" />)}
    </>
  );
  if (href)
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} aria-pressed={picked} className={cls}>
      {inner}
    </button>
  );
}

export interface Side {
  name: string;
  /** A person's goat picture. */
  picture?: string | null;
  /** Show the person's goat. */
  person?: boolean;
  /** Show this computer's face. */
  computer?: Level;
  /** A line under the name ("You", "Easy"). */
  note?: string;
  score: number;
}

/** Who plays X and O, the score between them, and whose turn it is. */
export function PlayersBar({ x, o, turn, draws }: { x: Side; o: Side; turn: Mark | null; draws: number }) {
  const one = (mark: Mark, side: Side) => (
    <div
      className={cn(
        'chalk-card flex min-w-0 flex-1 items-center gap-1.5 p-2 transition-shadow sm:gap-2',
        turn === mark && (mark === 'X' ? 'border-tack-x shadow-[0_0_16px_-4px_var(--tack-x)]' : 'border-tack-o shadow-[0_0_16px_-4px_var(--tack-o)]'),
        mark === 'O' && 'flex-row-reverse text-right',
      )}
    >
      {/* Their picture with their mark on its corner; just the mark if there's no picture. */}
      <span className="relative shrink-0">
        {side.person ? (
          <Avatar name={side.name} src={side.picture} className="size-8 sm:size-9" />
        ) : side.computer ? (
          <ComputerFace level={side.computer} className="size-8 sm:size-9" />
        ) : (
          <ChalkMark mark={mark} className="size-8 sm:size-9" />
        )}
        {(side.person || side.computer) && (
          <span className={cn('bg-background absolute -bottom-1 flex size-5 items-center justify-center rounded-full', mark === 'X' ? '-right-1' : '-left-1')}>
            <ChalkMark mark={mark} className="size-4" />
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm leading-tight font-semibold [overflow-wrap:normal] sm:text-base">{side.name}</p>
        {side.note && <p className="text-muted-foreground truncate text-sm">{side.note}</p>}
      </div>
    </div>
  );
  return (
    <div className="flex w-full items-stretch gap-2" aria-label="Players">
      {one('X', x)}
      <div className="text-muted-foreground flex shrink-0 flex-col items-center justify-center px-1 text-center text-xs" aria-label={`Score ${x.score} to ${o.score}, ${draws} ${draws === 1 ? 'draw' : 'draws'}`}>
        <span className="chalk-text text-foreground font-heading text-xl leading-tight font-bold tabular-nums">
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

/** Whose turn, or how it ended, big; and a line under it. */
export function Status({ title, detail }: { title: ReactNode; detail?: ReactNode }) {
  return (
    <div className="flex min-h-16 flex-col items-center justify-center text-center lg:items-start lg:text-left" aria-live="polite">
      <p className="chalk-text font-heading text-3xl font-bold">{title}</p>
      {detail && <p className="text-muted-foreground">{detail}</p>}
    </div>
  );
}

/**
 * What to do when a game is over (`children`, the buttons), with confetti when it's
 * worth celebrating. `burst` names the game, so confetti falls once for each.
 */
export function ResultPanel({ title, celebrate, burst, children }: { title?: ReactNode; celebrate: boolean; burst: string | number; children: ReactNode }) {
  return (
    <div className="chalk-card chalk-card-active step-in flex w-full flex-col gap-3 p-4">
      {celebrate && <Confetti burst={burst} />}
      {title && <p className="chalk-text font-heading text-xl font-bold">{title}</p>}
      {children}
    </div>
  );
}

/**
 * A game screen: on phones, top to bottom (players, status, board, the rest); from
 * `lg` up, the board on the left and the rest beside it.
 */
export function GameLayout({ players, status, board, children }: { players: ReactNode; status: ReactNode; board: ReactNode; children: ReactNode }) {
  return (
    <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_auto_1fr] lg:gap-x-10">
      <div className="lg:col-start-2">{players}</div>
      <div className="lg:col-start-2">{status}</div>
      <div className="flex justify-center lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:items-start">{board}</div>
      <div className="flex flex-col gap-3 lg:col-start-2">{children}</div>
    </div>
  );
}

/** "3 wins · 1 loss · 0 draws". */
export function tallyText(t: Tally): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return `${n(t.wins, 'win', 'wins')} · ${n(t.losses, 'loss', 'losses')} · ${n(t.draws, 'draw', 'draws')}`;
}

/** A tally, short: "3 W  1 L  0 D". */
export function TallyLine({ tally, className }: { tally: Tally; className?: string }) {
  return (
    <span className={cn('text-muted-foreground flex gap-3 text-sm tabular-nums', className)} aria-label={tallyText(tally)}>
      <span aria-hidden>
        <strong className="text-foreground">{tally.wins}</strong> W
      </span>
      <span aria-hidden>
        <strong className="text-foreground">{tally.losses}</strong> L
      </span>
      <span aria-hidden>
        <strong className="text-foreground">{tally.draws}</strong> D
      </span>
    </span>
  );
}

/** How to play, folded away. */
export function HowToPlay({ variant }: { variant: Variant }) {
  return (
    <details className="chalk-card w-full">
      <summary className="flex min-h-11 cursor-pointer items-center px-4 font-semibold">How to play {VARIANT_NAMES[variant].toLowerCase()}</summary>
      <div className="text-muted-foreground flex flex-col gap-2 px-4 pb-4">
        {variant === 'classic' ? (
          <p>Take turns putting your mark in a square. Three in a row (across, down or corner to corner) wins. X goes first.</p>
        ) : (
          <>
            <p>Nine small tic-tac-toe boards make one big one. Win three small boards in a row to win the game.</p>
            <p>
              Where you play sends the other player: play the <strong className="text-foreground">top-right square</strong> of any board, and their next move
              must go in the <strong className="text-foreground">top-right board</strong>. The board they’re sent to glows yellow.
            </p>
            <p>Three in a row wins a small board, and then it’s closed: nobody plays there again. A full board with no winner counts for nobody.</p>
            <p>If you’re sent to a closed board, you can play in any open board.</p>
          </>
        )}
      </div>
    </details>
  );
}

/** A little chalk picture of each game, for choosing between them. */
export function VariantPicture({ variant, className }: { variant: Variant; className?: string }) {
  const small = (x: number, y: number) => `M${x + 7} ${y + 2} V${y + 20} M${x + 14} ${y + 2} V${y + 20} M${x + 1} ${y + 8} H${x + 20} M${x + 1} ${y + 15} H${x + 20}`;
  return (
    <svg viewBox="0 0 100 100" className={cn('size-16 shrink-0', className)} aria-hidden fill="none" stroke="currentColor" strokeLinecap="round">
      <g filter="url(#tack-chalk)">
        {variant === 'classic' ? (
          <>
            <path d="M36 10 C35 40 37 70 36 90 M65 10 C66 40 64 70 65 90 M10 36 C40 35 70 37 90 36 M10 65 C40 66 70 64 90 65" strokeWidth="4" className="text-foreground/80" />
            <path d="M14 14 L29 29 M29 14 L14 29" strokeWidth="6" className="text-tack-x" />
            <circle cx="50" cy="50" r="8" strokeWidth="6" className="text-tack-o" />
            <path d="M72 72 L86 86 M86 72 L72 86" strokeWidth="6" className="text-tack-x" />
          </>
        ) : (
          <>
            <path d="M34 4 C33 40 35 70 34 96 M66 4 C67 40 65 70 66 96 M4 34 C40 33 70 35 96 34 M4 66 C40 67 70 65 96 66" strokeWidth="4" className="text-foreground/85" />
            {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <path key={`${r}${c}`} d={small(6 + c * 32, 6 + r * 32)} strokeWidth="1.6" className="text-foreground/50" />))}
            <path d="M8 8 L22 22 M22 8 L8 22" strokeWidth="4" className="text-tack-x" />
            <circle cx="49" cy="49" r="9" strokeWidth="4" className="text-tack-o" />
            <path d="M72 72 L88 88 M88 72 L72 88" strokeWidth="4" className="text-tack-x" />
          </>
        )}
      </g>
    </svg>
  );
}
