/**
 * Sudoku's pages:
 * - /sudoku: carry on, today's puzzle, quick play and classic at each difficulty, its
 *   leaderboards, every level so far, settings and how to play.
 * - /sudoku/<n>: level n.  /sudoku/today: today's puzzle, the same for everyone.
 * - /sudoku/quick/<difficulty>: a 6×6 mini.  /sudoku/classic/<difficulty>: a 9×9.
 *   Each keeps the puzzle you're partway through until it's solved or you ask for a new one.
 *
 * The leaderboards' own pages are NinefoldLeaderboard.tsx.
 */
import { useUser } from '@webecke/sdk/react';
import { Button, Card, CardContent, CardHeader, CardTitle, Container, Dialog, cn } from '@webecke/ui';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Eraser,
  Grid2x2,
  Grid3x3,
  Infinity as InfinityIcon,
  Lightbulb,
  Lock,
  Pause,
  Pencil,
  Play as PlayIcon,
  RotateCcw,
  Shuffle,
  Star,
  Timer,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { clock, today } from '../../../shared/boards';
import {
  DIFFICULTIES,
  DIFFICULTY_NAMES,
  LEVEL_STEPS,
  MAX_MISTAKES,
  SHAPES,
  clashes as findClashes,
  dailyDifficulty,
  dailyPuzzle,
  doneUnits,
  freshKey,
  hintCell,
  layoutOf,
  levelPuzzle,
  levelRecipe,
  makePuzzle,
  starsFor,
  type Difficulty,
  type Puzzle,
  type Size,
} from '../../../shared/ninefold';
import type { SolveResult } from '../../../shared/ninefold-board';
import type { ApiError } from '../../api';
import { useQuietFocus } from '../../components/PlayFrame';
import { trackPlay } from '../../plays';
import { Link, navigate } from '../../router';
import { asSwitch, haptic, hapticsAvailable } from '../waddle/haptics';
import { loadHaptics, saveHaptics } from '../waddle/storage';
import { Grid } from './Grid';
import { DrawerBoard, FurthestLeaderboard, RoundLeaderboard, useShareProgress } from './NinefoldLeaderboard';
import { rankingText } from './ranking';
import { ninefoldSounds } from './sound';
import {
  clearRound,
  isOpen,
  levelsListed,
  loadLimit,
  loadProgress,
  loadRound,
  loadSound,
  modeOf,
  nextLevel,
  queueSolve,
  recordFinish,
  recordSolve,
  saveLimit,
  saveRound,
  saveSound,
  solveId,
  type Best,
  type Round,
  type Slot,
  type Solve,
} from './storage';
import { Stars } from './Stars';
import { sendRound, sendUnsent } from './sync';

const NAME = 'Sudoku';
const secs = (ms: number) => clock(Math.floor(ms / 1000));
const SIZE_NAMES: Record<Size, string> = { mini: 'Quick play', classic: 'Classic' };
const pathFor = (size: Size, d: Difficulty) => `/sudoku/${size === 'mini' ? 'quick' : 'classic'}/${d}`;

// ── The front page ─────────────────────────────────────────────────────────────────────

export function NinefoldHome() {
  const progress = loadProgress();
  const next = nextLevel(progress);
  const last = levelsListed(next);
  const day = today();
  const shared = useShareProgress();
  const dailyBest = progress.best[`daily:${day}`];
  const levelRound = loadRound('level');
  const started = levelRound?.key === `level:${next}` && levelRound.values !== levelRound.givens;
  const stars = Object.entries(progress.best)
    .filter(([k]) => k.startsWith('level:'))
    .reduce((sum, [, b]) => sum + b.stars, 0);
  const solved = Object.values(progress.play).reduce((sum, r) => sum + (r?.solved ?? 0), 0);

  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <section className="ninefold-hero relative overflow-hidden rounded-3xl text-white">
        <HeroGrid />
        <div className="relative flex flex-col gap-2 p-5 sm:p-8">
          <h2 className="text-4xl leading-none font-bold sm:text-5xl">{NAME}</h2>
          <p className="max-w-lg text-blue-50/90 sm:text-lg">Made fresh every time: quick 6×6 minis, classic 9×9s, endless levels and a new puzzle every day.</p>
          {(progress.done > 0 || solved > 0) && (
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-blue-50">
              {progress.done > 0 && (
                <span>
                  {progress.done} {progress.done === 1 ? 'level' : 'levels'} solved
                </span>
              )}
              {stars > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Star className="size-4 fill-[#ffc857] text-[#ffc857]" aria-hidden /> {stars} stars
                </span>
              )}
              {solved > 0 && <span>{solved} quick and classic solved</span>}
            </p>
          )}
        </div>
      </section>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="w-full sm:flex-1" onClick={() => navigate(`/sudoku/${next}`)}>
          <PlayIcon /> {started ? 'Keep going' : 'Play'}: level {next}
        </Button>
        <Button size="lg" variant="outline" className="w-full sm:flex-1" onClick={() => navigate('/sudoku/today')}>
          {dailyBest ? <Check /> : <CalendarDays />}
          Today’s puzzle · {dailyBest ? secs(dailyBest.ms) : DIFFICULTY_NAMES[dailyDifficulty(day)]}
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <ModeCard size="mini" icon={<Zap className="size-5" aria-hidden />} blurb="A 6×6 mini, done in a few minutes." />
        <ModeCard size="classic" icon={<Grid3x3 className="size-5" aria-hidden />} blurb="The full 9×9, from gentle to fiendish." />
      </div>

      <div className="grid gap-5 md:grid-cols-2 md:items-start md:gap-8">
        <RoundLeaderboard board={`daily:${day}`} refresh={shared} />
        <FurthestLeaderboard refresh={shared} />
      </div>

      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8">
        <section className="flex flex-col gap-3" aria-label="Levels">
          <div className="flex flex-wrap items-baseline gap-3">
            <h3 className="text-xl font-bold">Levels</h3>
            <span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold">
              <InfinityIcon className="size-4" aria-hidden /> Endless
            </span>
          </div>
          <ol className="grid grid-cols-4 gap-2 min-[420px]:grid-cols-5 sm:grid-cols-8 lg:grid-cols-7 xl:grid-cols-8">
            {Array.from({ length: last }, (_, i) => i + 1).map((n) => (
              <li key={n}>
                <LevelTile n={n} best={progress.best[`level:${n}`]} open={isOpen(progress, n)} current={n === next} />
              </li>
            ))}
          </ol>
          <p className="text-muted-foreground text-sm">
            Minis first, then 9×9s from easy to expert. There’s no last level: {last + 1}, {last + 2} and more keep coming.
          </p>
        </section>

        <aside className="flex flex-col gap-5">
          <Steps reached={next} />
          <Settings />
        </aside>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>How to play</CardTitle>
        </CardHeader>
        <CardContent>
          <HowTo />
        </CardContent>
      </Card>
    </Container>
  );
}

function ModeCard({ size, icon, blurb }: { size: Size; icon: ReactNode; blurb: string }) {
  const { play } = loadProgress();
  return (
    <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl p-4" aria-label={SIZE_NAMES[size]}>
      <div className="flex items-center gap-2">
        <span className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-full">{icon}</span>
        <div className="leading-tight">
          <h3 className="text-lg font-bold">
            {SIZE_NAMES[size]} <span className="text-muted-foreground text-sm font-semibold">{size === 'mini' ? '6×6' : '9×9'}</span>
          </h3>
          <p className="text-muted-foreground text-sm">{blurb}</p>
        </div>
      </div>
      <ul className={cn('grid gap-2', size === 'mini' ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4')}>
        {DIFFICULTIES[size].map((d) => {
          const rec = play[modeOf(size, d)];
          const going = loadRound(modeOf(size, d));
          const midway = going && !going.lost && going.values !== going.givens;
          return (
            <li key={d}>
              <Link
                href={pathFor(size, d)}
                className="nf-mode focus-visible:ring-ring flex min-h-[4.5rem] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-center transition-transform focus-visible:ring-2 focus-visible:outline-none active:scale-95"
                aria-label={`${SIZE_NAMES[size]}, ${DIFFICULTY_NAMES[d]}${midway ? ', in progress' : ''}${rec ? `, ${rec.solved} solved, best ${secs(rec.ms)}` : ''}`}
              >
                <span className="font-bold">{DIFFICULTY_NAMES[d]}</span>
                <span className="text-muted-foreground text-xs tabular-nums">{midway ? 'Keep going' : rec ? `${rec.solved} · best ${secs(rec.ms)}` : 'New'}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function LevelTile({ n, best, open, current }: { n: number; best?: Best; open: boolean; current: boolean }) {
  const label = `Level ${n}${best ? `, ${best.stars} stars, best ${secs(best.ms)}` : open ? '' : ', locked'}`;
  const base = 'flex h-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-xl text-center tabular-nums';
  const { size, difficulty } = levelRecipe(n);
  if (!open)
    return (
      <span aria-label={label} className={cn(base, 'bg-muted text-muted-foreground')}>
        <span className="text-base font-bold">{n}</span>
        <Lock className="size-3.5" aria-hidden />
      </span>
    );
  return (
    <Link
      href={`/sudoku/${n}`}
      aria-label={label}
      className={cn(
        base,
        'focus-visible:ring-ring transition-transform focus-visible:ring-2 focus-visible:outline-none active:scale-95',
        best ? 'nf-tile-done shadow-card' : current ? 'bg-primary text-primary-foreground shadow-card nf-tile-now' : 'bg-card shadow-card',
      )}
    >
      <span className="text-lg leading-none font-bold">{n}</span>
      {best ? (
        <>
          <Stars n={best.stars} className="text-[0.7rem]" />
          <span className="text-[0.65rem] leading-none opacity-75">{secs(best.ms)}</span>
        </>
      ) : (
        <span className="text-[0.65rem] leading-none opacity-80">
          {size === 'mini' ? '6×6' : '9×9'} · {DIFFICULTY_NAMES[difficulty]}
        </span>
      )}
    </Link>
  );
}

/** Where the levels step up. */
function Steps({ reached }: { reached: number }) {
  return (
    <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl p-4" aria-label="How the levels go">
      <h3 className="text-lg font-bold">How the levels go</h3>
      <ul className="flex flex-col gap-1.5">
        {LEVEL_STEPS.map((s, k) => {
          const to = LEVEL_STEPS[k + 1]?.from;
          const open = reached >= s.from;
          return (
            <li key={s.from} className={cn('flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 text-sm', open ? 'bg-primary/10' : 'bg-muted text-muted-foreground')}>
              <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', open ? 'bg-primary text-primary-foreground' : 'bg-background')}>
                {!open ? <Lock className="size-3.5" aria-hidden /> : s.size === 'mini' ? <Grid2x2 className="size-4" aria-hidden /> : <Grid3x3 className="size-4" aria-hidden />}
              </span>
              <span className="flex-1 leading-tight">
                {s.size === 'mini' ? '6×6' : '9×9'}, {DIFFICULTY_NAMES[s.difficulty].toLowerCase()}
              </span>
              <span className="text-xs tabular-nums">{to ? (to - 1 === s.from ? `level ${s.from}` : `${s.from}–${to - 1}`) : `${s.from} on`}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Toggle({ label, note, checked, onChange }: { label: string; note?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="bg-muted flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2">
      <span className="leading-tight">
        <span className="font-medium">{label}</span>
        {note && <span className="text-muted-foreground block text-xs">{note}</span>}
      </span>
      <input ref={asSwitch} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-primary size-6 shrink-0 cursor-pointer" />
    </label>
  );
}

function Settings() {
  const [sound, setSound] = useState(loadSound);
  const [buzz, setBuzz] = useState(loadHaptics);
  const [limit, setLimit] = useState(loadLimit);
  return (
    <section className="flex flex-col gap-2" aria-label="Settings">
      <Toggle
        label="Mistake limit"
        note={`${MAX_MISTAKES} wrong numbers and the puzzle starts over`}
        checked={limit}
        onChange={(on) => {
          setLimit(on);
          saveLimit(on);
        }}
      />
      <Toggle
        label="Sound"
        checked={sound}
        onChange={(on) => {
          setSound(on);
          saveSound(on);
        }}
      />
      {hapticsAvailable() && (
        <Toggle
          label="Vibrate as you play"
          checked={buzz}
          onChange={(on) => {
            setBuzz(on);
            saveHaptics(on);
            if (on) haptic('tick');
          }}
        />
      )}
    </section>
  );
}

function HowTo() {
  return (
    <ul className="text-muted-foreground flex list-disc flex-col gap-2 pl-5 text-sm sm:text-base">
      <li>Fill every empty cell so each row, column and box holds every number once: 1 to 9 on a 9×9, 1 to 6 on a 6×6.</li>
      <li>Tap a cell, then a number. Notes (the pencil) jot small numbers you’re not sure of yet; putting a number in clears it from the notes around it.</li>
      <li>A wrong number turns red and counts as a mistake. With the mistake limit on, {MAX_MISTAKES} mistakes starts the puzzle over.</li>
      <li>Stuck? A hint fills in a cell for you. Solve with no hints or mistakes for 3 stars; one of either gets 2.</li>
      <li>Levels and today’s puzzle have leaderboards. A solve without a hint gets a time; every solve counts as a try.</li>
      <li>Every puzzle has exactly one answer, and you never need to guess.</li>
      <li>On a keyboard: arrow keys move, numbers fill, Shift and a number or N for notes, Backspace erases, Ctrl+Z undoes.</li>
    </ul>
  );
}

/** A faint grid of numbers over the front page's banner. */
function HeroGrid() {
  const cells = useMemo(() => {
    const p = makePuzzle('hero', 'classic', 'easy');
    return p.givens;
  }, []);
  return (
    <div className="nf-hero-grid pointer-events-none absolute -top-8 -right-12 grid w-56 grid-cols-9 opacity-10 sm:-top-10 sm:-right-6 sm:w-96 sm:opacity-25" aria-hidden>
      {cells.map((d, i) => (
        <span key={i} className="flex aspect-square items-center justify-center text-sm font-bold sm:text-lg">
          {d || ''}
        </span>
      ))}
    </div>
  );
}

// ── Getting a puzzle ready ──────────────────────────────────────────────────────────────

const asDigits = (cells: number[]) => cells.join('');
const fromDigits = (s: string) => [...s].map(Number);

function freshRound(p: Puzzle): Round {
  const given = asDigits(p.givens);
  return { key: p.key, size: p.size, difficulty: p.difficulty, givens: given, solution: asDigits(p.solution), values: given, notes: new Array<number>(p.givens.length).fill(0), mistakes: 0, hints: 0, ms: 0 };
}

/**
 * The round a page plays: the one kept in its slot if it's for the same puzzle, or else a
 * new one. Making a puzzle can take a moment on a phone, so it's made after the page
 * has drawn ("Making your puzzle…").
 */
function useRound(slot: Slot, make: () => Puzzle, matches: (r: Round) => boolean, enabled = true): [Round | null, (r: Round | null) => void] {
  const [round, setRound] = useState<Round | null>(() => {
    const kept = loadRound(slot);
    return kept && matches(kept) ? kept : null;
  });
  useEffect(() => {
    if (round || !enabled) return;
    const t = window.setTimeout(() => {
      const r = freshRound(make());
      saveRound(slot, r);
      setRound(r);
    }, 30);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, enabled]);
  return [round, setRound];
}

function Making({ back }: { back: string }) {
  return (
    <Container wide className="flex flex-1 flex-col gap-3 py-3 sm:py-6">
      <div className="flex items-center gap-2">
        <Link href={back} aria-label="Back" className="hover:bg-muted -ml-2 flex size-11 items-center justify-center rounded-full">
          <ArrowLeft className="size-5" />
        </Link>
        <p className="text-muted-foreground font-semibold" role="status">
          Making your puzzle…
        </p>
      </div>
      <div className="mx-auto w-full max-w-[min(34rem,calc(100svh_-_16rem))] md:mx-0">
        <div className="nf-board nf-making aspect-square w-full animate-pulse rounded-2xl" />
      </div>
    </Container>
  );
}

export function NinefoldLevel({ n }: { n: number }) {
  const progress = loadProgress();
  const open = isOpen(progress, n);
  const [round, setRound] = useRound(
    'level',
    () => levelPuzzle(n),
    (r) => r.key === `level:${n}`,
    open,
  );
  if (!open)
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <Lock className="text-muted-foreground size-10" aria-hidden />
        <p className="text-lg">Level {n} isn’t open yet. Solve the levels before it first.</p>
        <Button onClick={() => navigate(`/sudoku/${nextLevel(progress)}`)}>
          <PlayIcon /> Play level {nextLevel(progress)}
        </Button>
        <Link href="/sudoku" className="text-primary underline underline-offset-4">
          All levels
        </Link>
      </Container>
    );
  if (!round) return <Making back="/sudoku" />;
  return <PlayRound key={round.key} slot="level" round={round} onFresh={setRound} title={`Level ${n}`} level={n} boarded />;
}

export function NinefoldToday() {
  const day = today();
  const [round, setRound] = useRound(
    'daily',
    () => dailyPuzzle(day),
    (r) => r.key === `daily:${day}`,
  );
  if (!round) return <Making back="/sudoku" />;
  return <PlayRound key={round.key} slot="daily" round={round} onFresh={setRound} title="Today’s puzzle" boarded />;
}

export function NinefoldPlay({ size, difficulty }: { size: Size; difficulty: Difficulty }) {
  const slot = modeOf(size, difficulty);
  const [round, setRound] = useRound(
    slot,
    () => makePuzzle(freshKey(size, difficulty), size, difficulty),
    (r) => r.size === size && r.difficulty === difficulty,
  );
  const fresh = useCallback(() => {
    // A new puzzle: made after the page shows it's coming.
    clearRound(slot);
    setRound(null);
  }, [slot, setRound]);
  if (!round) return <Making back="/sudoku" />;
  return <PlayRound key={round.key} slot={slot} round={round} onFresh={setRound} onNew={fresh} title={`${SIZE_NAMES[size]} · ${DIFFICULTY_NAMES[difficulty]}`} />;
}

// ── A round ────────────────────────────────────────────────────────────────────────────

interface Snapshot {
  values: number[];
  notes: number[];
}

interface Props {
  slot: Slot;
  round: Round;
  onFresh: (r: Round | null) => void;
  /** Quick and classic: a fresh puzzle at the same difficulty. */
  onNew?: () => void;
  title: string;
  level?: number;
  /** Levels and days: the finish goes to a leaderboard. */
  boarded?: boolean;
}

function PlayRound({ slot, round, onFresh, onNew, title, level, boarded }: Props) {
  const puzzle = useMemo<Puzzle>(
    () => ({ key: round.key, size: round.size, difficulty: round.difficulty, shape: SHAPES[round.size], givens: fromDigits(round.givens), solution: fromDigits(round.solution) }),
    [round],
  );
  const { shape } = puzzle;
  const n = shape.n;
  const sounds = useMemo(() => ninefoldSounds(), []);
  const limitOn = useMemo(loadLimit, []);

  const [values, setValues] = useState(() => fromDigits(round.values));
  const [notes, setNotes] = useState(() => round.notes.slice());
  const [mistakes, setMistakes] = useState(round.mistakes);
  const [hints, setHints] = useState(round.hints);
  const [lost, setLost] = useState(!!round.lost);
  const [picked, setPicked] = useState<number | null>(() => {
    const at = fromDigits(round.values).findIndex((v, i) => v !== puzzle.solution[i]);
    return at < 0 ? null : at;
  });
  const [noting, setNoting] = useState(false);
  const [paused, setPaused] = useState(false);
  const [ms, setMs] = useState(round.ms);
  const [glow, setGlow] = useState<Set<number>>(new Set());
  const [hinted, setHinted] = useState<number | null>(null);
  const [shook, setShook] = useState<number | null>(null);
  const [askHint, setAskHint] = useState(false);
  const [result, setResult] = useState<{ ms: number; stars: number; before?: Best; bestMs?: number } | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [solve, setSolve] = useState<Solve | null>(null);
  const { ranking, refresh } = useRanking(round.key, boarded ? solve : null);
  const history = useRef<Snapshot[]>([]);
  const counted = useRef(false);
  const unitsDone = useRef(new Set(doneUnits(fromDigits(round.values), puzzle.solution, shape)));

  const done = values.every((v, i) => v === puzzle.solution[i]);
  const clashes = useMemo(() => findClashes(values, shape), [values, shape]);

  // The clock: runs while the puzzle is on screen and not paused, solved or lost.
  const msRef = useRef(ms);
  const running = !paused && !done && !lost;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      if (document.visibilityState === 'visible') msRef.current += now - last;
      last = now;
      setMs(msRef.current);
    };
    const id = window.setInterval(tick, 250);
    const onVis = () => {
      if (document.visibilityState === 'visible') last = performance.now();
      else tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      tick();
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [running]);

  // Keep the puzzle as it stands, for a reload or coming back later.
  const keep = useCallback(
    (over: Partial<Round> = {}) => {
      saveRound(slot, { ...round, values: asDigits(values), notes, mistakes, hints, ms: msRef.current, ...(lost && { lost: true }), ...over });
    },
    [slot, round, values, notes, mistakes, hints, lost],
  );
  useEffect(() => {
    if (!done) keep();
  }, [keep, done]);
  useEffect(() => {
    const id = window.setInterval(() => !done && keep(), 5000);
    const onHide = () => document.visibilityState === 'hidden' && !done && keep();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [keep, done]);

  const touch = useCallback(() => {
    sounds.wake();
    if (!counted.current) {
      counted.current = true;
      trackPlay('ninefold');
    }
  }, [sounds]);

  function remember() {
    history.current.push({ values: values.slice(), notes: notes.slice() });
    if (history.current.length > 200) history.current.shift();
  }

  /** Clears a number from the notes of every cell that shares a row, column or box. */
  function clearNotes(next: number[], i: number, d: number): number[] {
    const out = next.slice();
    out[i] = 0;
    for (const p of layoutOf(shape).peers[i]!) out[p]! &= ~(1 << (d - 1));
    return out;
  }

  function finish(hintsNow: number, mistakesNow: number) {
    const time = msRef.current;
    const stars = starsFor(hintsNow, mistakesNow);
    const progress = loadProgress();
    clearRound(slot);
    if (level !== undefined || round.key.startsWith('daily:')) {
      const before = progress.best[round.key];
      recordFinish(round.key, time, stars);
      // Queued on the phone first, so it reaches the leaderboard even if sending now fails.
      const finished: Solve = { key: round.key, seconds: Math.max(1, Math.floor(time / 1000)), hints: hintsNow, mistakes: mistakesNow, playedAt: Date.now() };
      queueSolve(finished);
      setSolve(finished);
      setResult({ ms: time, stars, before });
    } else {
      const mode = modeOf(round.size, round.difficulty);
      const bestMs = progress.play[mode]?.ms || undefined;
      recordSolve(mode, time);
      setResult({ ms: time, stars, bestMs });
    }
    sounds.done();
    haptic('celebrate');
    window.setTimeout(() => setDrawer(true), 1100);
  }

  /** Lights up rows, columns and boxes this move finished. */
  function checkUnits(nextValues: number[]) {
    const now = doneUnits(nextValues, puzzle.solution, shape);
    const fresh = now.filter((u) => !unitsDone.current.has(u));
    unitsDone.current = new Set(now);
    if (!fresh.length) return false;
    const L = layoutOf(shape);
    setGlow(new Set(fresh.flatMap((u) => L.units[u]!)));
    window.setTimeout(() => setGlow(new Set()), 700);
    sounds.unit(now.length);
    return true;
  }

  function enter(d: number, asNote = noting) {
    touch();
    if (picked === null || done || lost || paused || d < 1 || d > n) return;
    const i = picked;
    if (puzzle.givens[i]) return;
    if (asNote) {
      if (values[i]) return;
      remember();
      const next = notes.slice();
      next[i]! ^= 1 << (d - 1);
      setNotes(next);
      sounds.note();
      return;
    }
    if (values[i] === d) return;
    remember();
    const nextValues = values.slice();
    nextValues[i] = d;
    setValues(nextValues);
    if (d !== puzzle.solution[i]) {
      const m = mistakes + 1;
      setMistakes(m);
      setShook(i);
      window.setTimeout(() => setShook((s) => (s === i ? null : s)), 450);
      sounds.mistake();
      haptic('buzz');
      if (limitOn && m >= MAX_MISTAKES) {
        setLost(true);
        saveRound(slot, { ...round, values: asDigits(nextValues), notes, mistakes: m, hints, ms: msRef.current, lost: true });
      }
      return;
    }
    setNotes(clearNotes(notes, i, d));
    const lit = checkUnits(nextValues);
    if (nextValues.every((v, k) => v === puzzle.solution[k])) finish(hints, mistakes);
    else if (!lit) {
      sounds.place();
      haptic('tick');
    }
  }

  function erase() {
    touch();
    if (picked === null || done || lost || paused || puzzle.givens[picked]) return;
    const i = picked;
    if (!values[i] && !notes[i]) return;
    remember();
    if (values[i]) {
      const next = values.slice();
      next[i] = 0;
      setValues(next);
      unitsDone.current = new Set(doneUnits(next, puzzle.solution, shape));
    } else {
      const next = notes.slice();
      next[i] = 0;
      setNotes(next);
    }
    sounds.erase();
  }

  function undo() {
    touch();
    if (done || lost || paused) return;
    const snap = history.current.pop();
    if (!snap) return;
    setValues(snap.values);
    setNotes(snap.notes);
    unitsDone.current = new Set(doneUnits(snap.values, puzzle.solution, shape));
    sounds.erase();
  }

  /** The first hint on a level or day asks first, as it costs the round its time on the leaderboard. */
  function wantHint() {
    if (boarded && hints === 0) setAskHint(true);
    else hint();
  }

  function hint() {
    setAskHint(false);
    touch();
    if (done || lost || paused) return;
    const i = hintCell(values, puzzle, picked);
    if (i === null) return;
    remember();
    const d = puzzle.solution[i]!;
    const nextValues = values.slice();
    nextValues[i] = d;
    const h = hints + 1;
    setValues(nextValues);
    setNotes(clearNotes(notes, i, d));
    setHints(h);
    setPicked(i);
    setHinted(i);
    window.setTimeout(() => setHinted((x) => (x === i ? null : x)), 1200);
    const lit = checkUnits(nextValues);
    if (nextValues.every((v, k) => v === puzzle.solution[k])) finish(h, mistakes);
    else if (!lit) sounds.hint();
  }

  /** The same puzzle from the start. */
  function restart() {
    const r = { ...freshRound(puzzle), key: round.key };
    saveRound(slot, r);
    history.current = [];
    msRef.current = 0;
    setMs(0);
    setValues(fromDigits(r.values));
    setNotes(r.notes.slice());
    setMistakes(0);
    setHints(0);
    setLost(false);
    setResult(null);
    setSolve(null);
    setDrawer(false);
    setPaused(false);
    unitsDone.current = new Set(doneUnits(fromDigits(r.values), puzzle.solution, shape));
    counted.current = false;
    onFresh(r);
  }

  function move(dr: number, dc: number) {
    const at = picked ?? 0;
    const r = (Math.floor(at / n) + dr + n) % n;
    const c = ((at % n) + dc + n) % n;
    setPicked(r * n + c);
  }

  // Keys, anywhere on the page (not while a dialog is open or something else takes typing).
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    if (askHint || drawer || lost || e.altKey) return;
    const el = e.target instanceof HTMLElement ? e.target : null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
    if (el?.closest('[role=dialog]')) return;
    const digit = /^Digit([0-9])$|^Numpad([0-9])$/.exec(e.code);
    const d = digit ? Number(digit[1] ?? digit[2]) : NaN;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    if (d >= 1 && d <= 9) {
      e.preventDefault();
      enter(d, noting !== e.shiftKey);
    } else if (e.key === 'Backspace' || e.key === 'Delete' || d === 0) {
      e.preventDefault();
      erase();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      move(-1, 0);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      move(1, 0);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      move(0, -1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      move(0, 1);
    } else if (e.key.toLowerCase() === 'n') {
      setNoting((x) => !x);
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const counts = useMemo(() => {
    const c = new Array<number>(n + 1).fill(0);
    values.forEach((v, i) => v && v === puzzle.solution[i] && c[v]!++);
    return c;
  }, [values, n, puzzle.solution]);

  /** What to do next, said in words under the grid. */
  const guide = paused
    ? 'Paused.'
    : picked === null
      ? 'Tap an empty cell to start.'
      : puzzle.givens[picked]
        ? 'That number came with the puzzle. Pick an empty cell.'
        : noting
          ? values[picked]
            ? 'Notes are on. Erase this number to write notes here.'
            : 'Notes are on: numbers go in small, as reminders.'
          : values[picked]
            ? values[picked] === puzzle.solution[picked]
              ? 'That one’s right. Pick an empty cell.'
              : 'That one’s wrong. Pick another number, or erase it.'
            : `Tap a cell, then a number from 1 to ${n}.`;

  const nextHref = level !== undefined ? `/sudoku/${level + 1}` : '/sudoku';
  const stars = starsFor(hints, mistakes);

  return (
    <Container wide className="flex flex-1 flex-col gap-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-4 sm:py-6">
      <div className="flex items-center gap-1.5 sm:gap-2">
        <Link href="/sudoku" aria-label="Back to Sudoku" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-muted-foreground truncate text-xs font-semibold tracking-wide uppercase sm:text-sm">{level !== undefined || round.key.startsWith('daily:') ? `${round.size === 'mini' ? '6×6' : '9×9'} · ${DIFFICULTY_NAMES[round.difficulty]}` : round.size === 'mini' ? '6×6 mini' : '9×9'}</p>
          <h2 className="truncate text-lg font-bold sm:text-xl">{title}</h2>
        </div>
        <span className="bg-muted inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-sm font-semibold tabular-nums" aria-label={`Time ${secs(result?.ms ?? ms)}`}>
          <Timer className="size-4" aria-hidden /> {secs(result?.ms ?? ms)}
        </span>
        <Button variant="outline" className="min-h-11 min-w-11 px-3" onClick={() => setPaused((p) => !p)} disabled={done || lost} aria-label={paused ? 'Resume' : 'Pause'}>
          {paused ? <PlayIcon /> : <Pause />}
        </Button>
      </div>

      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,34rem)_minmax(16rem,1fr)] md:items-start md:gap-8">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className={cn('inline-flex items-center gap-1.5 font-semibold tabular-nums', mistakes > 0 && 'text-destructive')} aria-label={`Mistakes: ${mistakes}${limitOn ? ` of ${MAX_MISTAKES}` : ''}`}>
              {limitOn ? (
                <span className="inline-flex gap-0.5" aria-hidden>
                  {Array.from({ length: MAX_MISTAKES }, (_, k) => (
                    <X key={k} className={cn('size-4', k < mistakes ? 'text-destructive' : 'text-muted-foreground opacity-40')} strokeWidth={3} />
                  ))}
                </span>
              ) : (
                <X className="size-4" aria-hidden strokeWidth={3} />
              )}
              Mistakes {mistakes}
              {limitOn && `/${MAX_MISTAKES}`}
            </span>
            {hints > 0 && (
              <span className="text-muted-foreground inline-flex items-center gap-1">
                <Lightbulb className="size-4" aria-hidden /> {hints}
              </span>
            )}
            <Stars n={stars} className="text-sm" />
          </div>

          <div className="relative mx-auto w-full max-w-[max(17rem,min(34rem,calc(100svh_-_19rem)))] md:max-w-[min(34rem,calc(100svh_-_12rem))]">
            <Grid
              shape={shape}
              givens={puzzle.givens}
              values={values}
              notes={notes}
              solution={puzzle.solution}
              picked={done ? null : picked}
              onPick={(i) => {
                touch();
                if (!paused) setPicked(i);
              }}
              clashes={clashes}
              glow={glow}
              hinted={hinted}
              shook={shook}
              hidden={paused}
              done={done}
            />
            {paused && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl text-center">
                <p className="text-xl font-bold">Paused</p>
                <Button onClick={() => setPaused(false)}>
                  <PlayIcon /> Resume
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 md:pt-7">
          {done && result && !drawer ? (
            <div className="flex flex-col gap-2">
              <Button onClick={() => (onNew && level === undefined && !round.key.startsWith('daily:') ? onNew() : navigate(nextHref))}>
                <PlayIcon /> {level !== undefined ? `Level ${level + 1}` : onNew ? 'New puzzle' : 'Back to Sudoku'}
              </Button>
              <Button variant="outline" onClick={() => setDrawer(true)}>
                See how it went
              </Button>
            </div>
          ) : (
            <>
              <p className="text-center text-sm font-medium md:text-left">{guide}</p>
              <div className="grid grid-cols-4 gap-2">
                <Tool label="Undo" onClick={undo} disabled={done || lost || paused}>
                  <Undo2 />
                </Tool>
                <Tool label="Erase" onClick={erase} disabled={done || lost || paused}>
                  <Eraser />
                </Tool>
                <Tool label="Notes" onClick={() => setNoting((x) => !x)} pressed={noting} disabled={done || lost || paused} badge={noting ? 'On' : 'Off'}>
                  <Pencil />
                </Tool>
                <Tool label="Hint" onClick={wantHint} disabled={done || lost || paused} badge={hints ? String(hints) : undefined}>
                  <Lightbulb />
                </Tool>
              </div>
              <div className={cn('nf-pad grid gap-1 sm:gap-2', n === 9 ? 'grid-cols-9 md:grid-cols-3' : 'grid-cols-6 md:grid-cols-3')}>
                {Array.from({ length: n }, (_, k) => k + 1).map((d) => {
                  const left = n - counts[d]!;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => enter(d)}
                      disabled={done || lost || paused || left === 0}
                      aria-label={`${noting ? 'Note' : 'Put in'} ${d}${left ? `, ${left} left` : ', all placed'}`}
                      className={cn(
                        'nf-key focus-visible:ring-ring flex min-h-14 flex-col items-center justify-center rounded-xl transition-transform focus-visible:ring-2 focus-visible:outline-none active:scale-95 disabled:opacity-30 md:min-h-16',
                        noting && 'nf-key-note',
                      )}
                    >
                      <span className="text-2xl leading-none font-bold sm:text-3xl">{d}</span>
                      <span className="text-[0.65rem] leading-none opacity-60 tabular-nums">{left || ''}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-muted-foreground hidden text-xs md:block">Keys: arrows move, numbers fill, Shift+number or N for notes, Backspace erases, Ctrl+Z undoes.</p>
            </>
          )}

          {boarded && (
            <div className="pt-2">
              <RoundLeaderboard board={round.key} refresh={refresh} />
            </div>
          )}
          {onNew && !done && (
            <button type="button" onClick={onNew} className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-sm focus-visible:ring-2 focus-visible:outline-none md:justify-start">
              <Shuffle className="size-4" aria-hidden /> New puzzle
            </button>
          )}
        </div>
      </div>

      <Dialog
        open={askHint && !done}
        onClose={() => setAskHint(false)}
        title="Use a hint?"
        footer={
          <>
            <Button variant="outline" onClick={() => setAskHint(false)}>
              Keep trying
            </Button>
            <Button onClick={hint}>
              <Lightbulb /> Use a hint
            </Button>
          </>
        }
      >
        <p>A hint fills in a cell. This puzzle won’t get a time on the leaderboard, though it still counts as a try{level !== undefined ? ' and opens the next level' : ''}. It costs a star too.</p>
      </Dialog>

      <Dialog
        open={lost}
        onClose={() => navigate('/sudoku')}
        title="Out of mistakes"
        description={`That’s ${MAX_MISTAKES} wrong numbers. You can turn the mistake limit off on Sudoku’s page.`}
        footer={
          <>
            {onNew && (
              <Button variant="outline" onClick={onNew}>
                <Shuffle /> New puzzle
              </Button>
            )}
            <Button onClick={restart}>
              <RotateCcw /> Start over
            </Button>
          </>
        }
      >
        <p className="text-muted-foreground text-sm">Starting over keeps the same puzzle and resets the clock.</p>
      </Dialog>

      <Dialog
        open={drawer && !!result}
        onClose={() => setDrawer(false)}
        title={level !== undefined ? `Level ${level} solved!` : round.key.startsWith('daily:') ? 'Today’s puzzle, solved!' : 'Solved!'}
        description={`${round.size === 'mini' ? '6×6' : '9×9'}, ${DIFFICULTY_NAMES[round.difficulty].toLowerCase()}${mistakes ? `, ${mistakes} ${mistakes === 1 ? 'mistake' : 'mistakes'}` : ', no mistakes'}${hints ? `, ${hints} ${hints === 1 ? 'hint' : 'hints'}` : ''}.`}
      >
        {result && (
          <Finished
            result={result}
            go={
              level !== undefined
                ? { label: `Next: level ${level + 1}`, run: () => navigate(nextHref) }
                : onNew
                  ? { label: 'New puzzle', run: onNew }
                  : { label: 'Back to Sudoku', run: () => navigate('/sudoku') }
            }
            onLook={() => setDrawer(false)}
            onAgain={boarded ? restart : undefined}
            standing={boarded && solve && <Standing ranking={ranking} board={round.key} />}
          />
        )}
      </Dialog>
    </Container>
  );
}

function Tool({ label, onClick, disabled, pressed, badge, children }: { label: string; onClick: () => void; disabled?: boolean; pressed?: boolean; badge?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      className={cn(
        'nf-tool focus-visible:ring-ring relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold transition-transform focus-visible:ring-2 focus-visible:outline-none active:scale-95 disabled:opacity-40 [&_svg]:size-5',
        pressed && 'nf-tool-on',
      )}
    >
      {children}
      <span>{label}</span>
      {badge && <span className={cn('absolute top-1 right-1 rounded-full px-1.5 text-[0.6rem] leading-4', pressed ? 'bg-primary-foreground text-primary' : 'bg-muted-foreground/15')}>{badge}</span>}
    </button>
  );
}

/** What the leaderboard said about a finish: where it landed, or why it didn't go. */
interface Ranking {
  id: string;
  result?: SolveResult;
  error?: string;
}

/**
 * Sends a level's or day's finish to the leaderboard, right away if signed in or once you
 * are, and says where it landed (null while it's going, or signed out). `refresh` goes up
 * when a board on the page should load again.
 */
function useRanking(key: string, solve: Solve | null): { ranking: Ranking | null; refresh: number } {
  const { user, refresh: checkSignIn } = useUser();
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [refresh, setRefresh] = useState(0);
  const sending = useRef<string | null>(null);
  // A 401 checks the sign-in again once; a second one shows the error instead of looping.
  const rechecked = useRef(false);
  const id = solve && solveId(solve);
  const mine = ranking?.id === id ? ranking : null;
  const settled = !!mine?.result;

  useEffect(() => {
    if (!user || !solve || !id || settled || sending.current === id) return;
    sending.current = id;
    sendRound(solve)
      .then((result) => {
        setRanking({ id, result });
        setRefresh((x) => x + 1);
        void sendUnsent(key).catch(() => {});
      })
      .catch((e: ApiError) => {
        if (e.status === 401 && !rechecked.current) {
          rechecked.current = true;
          void checkSignIn();
        } else setRanking({ id, error: e.message });
      })
      .finally(() => {
        if (sending.current === id) sending.current = null;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, id, settled]);

  useEffect(() => {
    if (!user) return;
    void sendUnsent(solve ? key : undefined).then(
      (sent) => sent > 0 && setRefresh((x) => x + 1),
      () => {},
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!user]);

  return { ranking: mine, refresh };
}

/** In the drawer: where this finish landed, then the top 3 on its board and you (once it's there). */
function Standing({ ranking, board }: { ranking: Ranking | null; board: string }) {
  const { user } = useUser();
  if (user && !ranking) return <p className="text-muted-foreground text-center text-sm">Saving to the leaderboard…</p>;
  const { result, error } = ranking ?? {};
  const text = error ?? (result && rankingText(result));
  return (
    <div className="flex flex-col gap-3">
      {user && text && (
        <p className={cn('text-center', result?.counted && result.rank === 1 ? 'font-semibold' : 'text-muted-foreground text-sm')} aria-live="polite">
          {text}
        </p>
      )}
      <DrawerBoard board={board} />
    </div>
  );
}

function Finished({
  result,
  go,
  onLook,
  onAgain,
  standing,
}: {
  result: { ms: number; stars: number; before?: Best; bestMs?: number };
  go: { label: string; run: () => void };
  onLook: () => void;
  onAgain?: () => void;
  standing: ReactNode;
}) {
  const goRef = useQuietFocus<HTMLButtonElement>(50);
  const { before, bestMs } = result;
  let note: ReactNode;
  if (before) {
    const fastest = result.ms < before.ms;
    const more = result.stars > before.stars;
    note = fastest && more ? 'New best time, and more stars!' : fastest ? `New best time! Before: ${secs(before.ms)}` : more ? 'More stars than before!' : `Your best: ${secs(before.ms)}`;
  } else if (bestMs) note = result.ms < bestMs ? `New best time! Before: ${secs(bestMs)}` : `Your best: ${secs(bestMs)}`;
  else note = 'First solve!';
  return (
    <div className="flex flex-col gap-4">
      <div className="nf-finish flex flex-col items-center gap-2 rounded-2xl p-4 text-center">
        <Stars n={result.stars} className="nf-finish-stars text-4xl" />
        <p className="text-3xl font-bold tabular-nums">{secs(result.ms)}</p>
        <p className="text-sm font-semibold">{note}</p>
        {result.stars < 3 && <p className="text-muted-foreground text-xs">Solve it with no hints or mistakes for all 3 stars.</p>}
      </div>
      {standing}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button ref={goRef} className="sm:flex-1" onClick={go.run}>
          <PlayIcon /> {go.label}
        </Button>
        <Button variant="outline" className="sm:flex-1" onClick={onLook}>
          Look at it
        </Button>
      </div>
      {onAgain && (
        <button type="button" onClick={onAgain} className="text-muted-foreground hover:text-foreground focus-visible:ring-ring mx-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm focus-visible:ring-2 focus-visible:outline-none">
          <RotateCcw className="size-4" aria-hidden /> Play it again
        </button>
      )}
    </div>
  );
}
