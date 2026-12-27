/**
 * What the arcade games' pages share: the page frame (title, best, how to play, the all-time
 * leaderboard), hearts, the 1-of-3 boon pick, the end of a run, and keyboard handling.
 */
import { Button, Container, Dialog, cn } from '@webecke/ui';
import { ArrowLeft, Heart, RotateCcw, Trophy } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ARCADE_NAMES, arcadePath, reachedLabel, type ArcadeGame, type Boon } from '../../../shared/arcade';
import { Link } from '../../router';
import { clock, today } from '../../../shared/boards';
import { FullScreenButton, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { AllTimeLeaderboard, RunLeaderboard } from './Leaderboard';
import { loadBest, queueRun, saveIfBest, type Best } from './storage';

/**
 * The page: the game on the left (on top on phones), how to play and the leaderboard beside
 * it. The button by the title plays full screen: the score, the game and its controls fill
 * the screen and nothing scrolls (src/components/PlayFrame.tsx).
 */
export function ArcadePage({ game, best, status, stage, howTo, refresh, back = { href: '/', label: 'All games' } }: { back?: { href: string; label: string }; game: ArcadeGame; best: Best | null; status?: ReactNode; stage: ReactNode; howTo: ReactNode; refresh: number }) {
  const play = useFullScreenPlay();
  return (
    <Container className="flex flex-1 flex-col gap-4 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href={back.href} aria-label={back.label} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{ARCADE_NAMES[game]}</h2>
        {best && (
          <span className="text-muted-foreground shrink-0 text-sm">
            Best <span className="text-foreground font-semibold tabular-nums">{best.score.toLocaleString()}</span>
          </span>
        )}
        <FullScreenButton play={play} className="shrink-0" />
        <Link
          href={`/${arcadePath(game)}/leaderboard`}
          aria-label="Leaderboards"
          className="hover:bg-muted focus-visible:ring-ring -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <Trophy className="size-5 text-[#f59e0b]" />
        </Link>
      </div>
      <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:items-start">
        <PlayFrame
          play={play}
          bar={
            <>
              <FullScreenButton play={play} className="-ml-2 shrink-0" />
              <span className="min-w-0 flex-1 truncate font-bold">{ARCADE_NAMES[game]}</span>
              {best && (
                <span className="text-muted-foreground shrink-0 text-sm">
                  Best <span className="text-foreground font-semibold tabular-nums">{best.score.toLocaleString()}</span>
                </span>
              )}
            </>
          }
          className={play.on ? '[&>*]:mx-auto [&>*]:w-full [&>*]:max-w-xl' : undefined}
        >
          {status}
          {stage}
        </PlayFrame>
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-2" aria-label="How to play">
            <h3 className="text-lg font-bold">How to play</h3>
            <div className="text-muted-foreground flex flex-col gap-2 text-sm [&_b]:text-foreground [&_kbd]:bg-muted [&_kbd]:text-foreground [&_kbd]:rounded [&_kbd]:px-1.5 [&_kbd]:py-0.5 [&_kbd]:font-mono [&_kbd]:text-xs">{howTo}</div>
          </section>
          <AllTimeLeaderboard game={game} refresh={refresh} />
        </div>
      </div>
    </Container>
  );
}

/** The bar above a game: hearts on the left, the score and how far you've got on the right. */
export function RunStatus({ hearts, maxHearts, score, detail, extra }: { hearts: number; maxHearts: number; score: number; detail: string; extra?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Hearts hearts={hearts} max={maxHearts} />
      {extra}
      <span className="ml-auto flex items-baseline gap-2">
        <span className="text-muted-foreground text-sm">{detail}</span>
        <span className="text-xl font-bold tabular-nums" aria-label={`Score ${score}`}>
          {score.toLocaleString()}
        </span>
      </span>
    </div>
  );
}

export function Hearts({ hearts, max }: { hearts: number; max: number }) {
  return (
    <span className="flex items-center gap-0.5" role="img" aria-label={`${hearts} of ${max} hearts`}>
      {Array.from({ length: max }, (_, i) => (
        <Heart key={i} className={cn('size-5', i < hearts ? 'fill-[#e5484d] text-[#e5484d]' : 'text-muted-foreground/40')} aria-hidden />
      ))}
    </span>
  );
}

/** Over the game: pick one of three boons. 1, 2 or 3 on a keyboard picks too. */
export function BoonPick({ title, boons, onPick }: { title: string; boons: Boon[]; onPick: (id: string) => void }) {
  // Focused for the keyboard, without scrolling the page to it.
  const first = useQuietFocus<HTMLButtonElement>(0, [boons]);
  useKeys((e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= boons.length) {
      e.preventDefault();
      onPick(boons[n - 1]!.id);
    }
  });
  return (
    <Overlay>
      <p className="text-center text-lg font-bold text-white">{title}</p>
      <div className="flex w-full flex-col gap-2">
        {boons.map((b, i) => (
          <button
            key={b.id}
            ref={i === 0 ? first : undefined}
            type="button"
            onClick={() => onPick(b.id)}
            className="bg-card text-card-foreground shadow-card focus-visible:ring-ring active:bg-muted hover:bg-muted flex min-h-14 w-full items-center gap-3 rounded-xl border p-3 text-left focus-visible:ring-2 focus-visible:outline-none"
          >
            <span className="bg-highlight text-highlight-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold" aria-hidden>
              {i + 1}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="font-bold">{b.name}</span>
              <span className="text-muted-foreground text-sm">{b.text}</span>
            </span>
          </button>
        ))}
      </div>
    </Overlay>
  );
}

/**
 * When a run ends: a drawer with the score, the all-time leaderboard's top 3 and you, and
 * Play again (Enter), as every game with a leaderboard ends a round. Closing it (Look at
 * it) leaves the same score over the game, with Play again.
 */
export function RunOver({ game, run, newBest, onAgain }: { game: ArcadeGame; run: FinishedRun; newBest: boolean; onAgain: () => void }) {
  // A moment's pause, so a tap or key meant for the game doesn't start the next run; and
  // no scrolling the page to it.
  const again = useQuietFocus<HTMLButtonElement>(400);
  const againInDrawer = useQuietFocus<HTMLButtonElement>(400);
  const [drawer, setDrawer] = useState(true);
  const best = loadBest(game);
  const how = `${reachedLabel(game, run.reached)} · ${clock(Math.max(1, Math.round(run.seconds)))}`;
  // Closed: Enter plays again from the card over the game, as it did in the drawer.
  const close = () => {
    setDrawer(false);
    setTimeout(() => again.current?.focus({ preventScroll: true }), 0);
  };
  return (
    <>
      <Dialog
        open={drawer}
        onClose={close}
        title="Run over"
        description={how}
        footer={
          <>
            <Button variant="outline" onClick={close}>
              Look at it
            </Button>
            <Button ref={againInDrawer} onClick={onAgain}>
              <RotateCcw /> Play again
            </Button>
          </>
        }
      >
        <div className="mb-4 flex flex-col items-center gap-1">
          <p className="text-5xl font-bold tabular-nums">{run.score.toLocaleString()}</p>
          {newBest ? (
            <p className="bg-highlight text-highlight-foreground rounded-full px-3 py-1 text-sm font-bold">New best!</p>
          ) : (
            best && <p className="text-muted-foreground text-sm">Your best: {best.score.toLocaleString()}</p>
          )}
        </div>
        <RunLeaderboard game={game} />
      </Dialog>
      <RunOverCard run={run} newBest={newBest} best={best} how={how} again={again} onAgain={onAgain} />
    </>
  );
}

/** What's left over the game once the drawer is closed: the score, your best, and Play again. */
function RunOverCard({ run, newBest, best, how, again, onAgain }: { run: FinishedRun; newBest: boolean; best: Best | null; how: string; again: RefObject<HTMLButtonElement | null>; onAgain: () => void }) {
  return (
    <Overlay>
      <p className="text-sm font-semibold tracking-widest text-white/70 uppercase">Run over</p>
      <p className="text-5xl font-bold text-white tabular-nums">{run.score.toLocaleString()}</p>
      {newBest ? (
        <p className="bg-highlight text-highlight-foreground rounded-full px-3 py-1 text-sm font-bold">New best!</p>
      ) : (
        best && <p className="text-sm text-white/80">Your best: {best.score.toLocaleString()}</p>
      )}
      <p className="text-white/80">{how}</p>
      <Button ref={again} size="lg" className="mt-2" onClick={onAgain}>
        <RotateCcw /> Play again
      </Button>
    </Overlay>
  );
}

/** A big button over the game (Start, Carry on), focused for the keyboard without scrolling the page to it. */
export function OverlayButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  const ref = useQuietFocus<HTMLButtonElement>();
  return (
    <Button ref={ref} size="lg" onClick={onClick}>
      {children}
    </Button>
  );
}

/** A dark sheet over the game, for picks, pauses and the end of a run. */
export function Overlay({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-2xl bg-[#05101a]/80 p-4 backdrop-blur-[2px]', className)} role="dialog" aria-modal="false">
      {children}
    </div>
  );
}

export interface FinishedRun {
  score: number;
  reached: number;
  seconds: number;
}

/**
 * A run has ended: keep it if it's your best, and queue it for the leaderboards. True if
 * it's a new best. A run that scored nothing isn't worth either.
 */
export function finishRun(game: ArcadeGame, run: FinishedRun): boolean {
  if (run.score <= 0) return false;
  const seconds = Math.max(1, Math.round(run.seconds));
  queueRun({ game, day: today(), score: run.score, reached: run.reached, seconds, playedAt: Date.now() });
  return saveIfBest(game, { score: run.score, reached: run.reached });
}

/** Calls `handler` for keys pressed anywhere on the page, but not while typing in a field. */
export function useKeys(handler: (e: KeyboardEvent) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      ref.current(e);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
}

/** Arrow keys, WASD and hjkl, as a direction: 0 up, 1 right, 2 down, 3 left. */
export function keyDirection(key: string): 0 | 1 | 2 | 3 | null {
  switch (key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
    case 'k':
      return 0;
    case 'ArrowRight':
    case 'd':
    case 'D':
    case 'l':
      return 1;
    case 'ArrowDown':
    case 's':
    case 'S':
    case 'j':
      return 2;
    case 'ArrowLeft':
    case 'a':
    case 'A':
    case 'h':
      return 3;
    default:
      return null;
  }
}
