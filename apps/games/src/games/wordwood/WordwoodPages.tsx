/**
 * Wordwood's pages:
 * - /wordwood: carry on, today's search, its leaderboard and the furthest one, every level so far (stars and best time), the
 *   ways words run and when each opens, sound and vibrate, how to play.
 * - /wordwood/<n>: level n.  /wordwood/today: today's search, the same for everyone.
 *
 * The leaderboards' own pages are WordwoodLeaderboard.tsx.
 */
import { useUser } from '@webecke/sdk/react';
import { Button, Card, CardContent, CardHeader, CardTitle, Container, Dialog, cn } from '@webecke/ui';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  Infinity as InfinityIcon,
  Lightbulb,
  Lock,
  Pause,
  Play as PlayIcon,
  RotateCcw,
  Sparkles,
  Star,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { clock, today } from '../../../shared/boards';
import {
  DIR_STEPS,
  dailyPuzzle,
  levelPuzzle,
  recipeFor,
  sizeFor,
  starsFor,
  wordAt,
  wordCountFor,
  type Cell,
  type DirName,
  type Puzzle,
} from '../../../shared/wordwood';
import type { SolveResult } from '../../../shared/wordwood-board';
import type { ApiError } from '../../api';
import { Link, navigate } from '../../router';
import { trackPlay } from '../../plays';
import { useQuietFocus } from '../../components/PlayFrame';
import { asSwitch, haptic, hapticsAvailable } from '../waddle/haptics';
import { loadHaptics, saveHaptics } from '../waddle/storage';
import { Board, type Outcome } from './Board';
import { Stars } from './Stars';
import { DrawerBoard, FurthestLeaderboard, RoundLeaderboard, useShareProgress } from './WordwoodLeaderboard';
import { Woods, markFor } from './art';
import { rankingText } from './ranking';
import { wordwoodSounds } from './sound';
import { clearRound, isOpen, levelsListed, loadProgress, loadRound, loadSound, nextLevel, queueSolve, recordFinish, saveRound, saveSound, solveId, type Best, type Solve } from './storage';
import { sendRound, sendUnsent } from './sync';

const NAME = 'Wordwood';

const ARROWS: Record<DirName, LucideIcon> = {
  right: ArrowRight,
  down: ArrowDown,
  downRight: ArrowDownRight,
  upRight: ArrowUpRight,
  left: ArrowLeft,
  up: ArrowUp,
  upLeft: ArrowUpLeft,
  downLeft: ArrowDownLeft,
};

const DIR_WORDS: Record<DirName, string> = {
  right: 'Left to right',
  down: 'Top to bottom',
  downRight: 'Diagonal, down right',
  upRight: 'Diagonal, up right',
  left: 'Right to left',
  up: 'Bottom to top',
  upLeft: 'Diagonal, up left',
  downLeft: 'Diagonal, down left',
};

const secs = (ms: number) => clock(Math.floor(ms / 1000));

// ── The front page ─────────────────────────────────────────────────────────────────────

export function WordwoodHome() {
  const progress = loadProgress();
  const next = nextLevel(progress);
  const last = levelsListed(next);
  const day = today();
  // Goes up once this phone's finishes have gone up, so the boards load again with them.
  const shared = useShareProgress();
  const dailyBest = progress.best[`daily:${day}`];
  const started = (loadRound(`level:${next}`)?.found.length ?? 0) > 0;
  const stars = Object.entries(progress.best)
    .filter(([k]) => k.startsWith('level:'))
    .reduce((sum, [, b]) => sum + b.stars, 0);

  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <section className="wordwood-hero relative overflow-hidden rounded-3xl text-white">
        <Fireflies />
        <Woods className="absolute inset-x-0 bottom-0 h-24 w-full sm:h-20" />
        <div className="relative flex flex-col gap-2 p-5 pb-24 sm:p-8 sm:pb-20">
          <h2 className="text-4xl leading-none font-bold sm:text-5xl">{NAME}</h2>
          <p className="max-w-lg text-emerald-50/90 sm:text-lg">A word search that grows as you go: bigger grids, more words, longer words, and new ways for them to hide.</p>
          {progress.done > 0 && (
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-emerald-50">
              <span>{progress.done} {progress.done === 1 ? 'level' : 'levels'} cleared</span>
              <span className="inline-flex items-center gap-1">
                <Star className="size-4 fill-[#f6c445] text-[#f6c445]" aria-hidden /> {stars} stars
              </span>
            </p>
          )}
        </div>
      </section>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="w-full sm:flex-1" onClick={() => navigate(`/wordwood/${next}`)}>
          <PlayIcon /> {started ? 'Keep going' : 'Play'}: level {next}
        </Button>
        <Button size="lg" variant="outline" className="w-full sm:flex-1" onClick={() => navigate('/wordwood/today')}>
          {dailyBest ? <Check /> : <CalendarDays />}
          Today’s search{dailyBest && ` · ${secs(dailyBest.ms)}`}
        </Button>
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
            Grids grow from 6×6 to 12×12, and words from 4 to 16. There’s no last level: {last + 1}, {last + 2} and more keep coming.
          </p>
        </section>

        <aside className="flex flex-col gap-5">
          <Ways reached={next} />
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

function LevelTile({ n, best, open, current }: { n: number; best?: Best; open: boolean; current: boolean }) {
  const label = `Level ${n}${best ? `, ${best.stars} stars, best ${secs(best.ms)}` : open ? '' : ', locked'}`;
  const base = 'flex h-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-xl text-center tabular-nums';
  if (!open)
    return (
      <span aria-label={label} className={cn(base, 'bg-muted text-muted-foreground')}>
        <span className="text-base font-bold">{n}</span>
        <Lock className="size-3.5" aria-hidden />
      </span>
    );
  return (
    <Link
      href={`/wordwood/${n}`}
      aria-label={label}
      className={cn(
        base,
        'focus-visible:ring-ring transition-transform focus-visible:ring-2 focus-visible:outline-none active:scale-95',
        best ? 'ww-tile-done shadow-card' : current ? 'bg-primary text-primary-foreground shadow-card ww-tile-now' : 'bg-card shadow-card',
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
          {sizeFor(n)}×{sizeFor(n)} · {wordCountFor(n)}
        </span>
      )}
    </Link>
  );
}

/** The eight ways words run, and when each one opens. */
function Ways({ reached }: { reached: number }) {
  return (
    <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl p-4" aria-label="Ways words run">
      <h3 className="text-lg font-bold">Ways words run</h3>
      <ul className="grid grid-cols-2 gap-2">
        {DIR_STEPS.flatMap((step) =>
          step.dirs.map((d) => {
            const Icon = ARROWS[d];
            const open = reached >= step.from;
            return (
              <li key={d} className={cn('flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 text-sm', open ? 'bg-primary/10' : 'bg-muted text-muted-foreground')}>
                <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', open ? 'bg-primary text-primary-foreground' : 'bg-background')}>
                  {open ? <Icon className="size-4" aria-hidden /> : <Lock className="size-3.5" aria-hidden />}
                </span>
                <span className="leading-tight">
                  {DIR_WORDS[d]}
                  {!open && <span className="block text-xs">from level {step.from}</span>}
                </span>
              </li>
            );
          }),
        )}
      </ul>
    </section>
  );
}

function Settings() {
  const [sound, setSound] = useState(loadSound);
  const [buzz, setBuzz] = useState(loadHaptics);
  return (
    <section className="flex flex-col gap-2" aria-label="Settings">
      <label className="bg-muted flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2">
        <span className="font-medium">Sound</span>
        <input
          ref={asSwitch}
          type="checkbox"
          checked={sound}
          onChange={(e) => {
            setSound(e.target.checked);
            saveSound(e.target.checked);
          }}
          className="accent-primary size-6 shrink-0 cursor-pointer"
        />
      </label>
      {hapticsAvailable() && (
        <label className="bg-muted flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2">
          <span className="font-medium">Vibrate as you play</span>
          <input
            ref={asSwitch}
            type="checkbox"
            checked={buzz}
            onChange={(e) => {
              setBuzz(e.target.checked);
              saveHaptics(e.target.checked);
              if (e.target.checked) haptic('tick');
            }}
            className="accent-primary size-6 shrink-0 cursor-pointer"
          />
        </label>
      )}
    </section>
  );
}

function HowTo() {
  return (
    <ul className="text-muted-foreground flex list-disc flex-col gap-2 pl-5 text-sm sm:text-base">
      <li>Every word in the list is hidden in the grid, in a straight line.</li>
      <li>Drag across a word from its first letter to its last, either end first. Or tap its first letter, then its last.</li>
      <li>Words start out running across and down. Later they run diagonally, then backwards, and at last every way.</li>
      <li>Words can cross and share letters. Each one is in the grid exactly once.</li>
      <li>Stuck? A hint lights the first letter of a word. Clear a grid with no hints for 3 stars, one hint for 2.</li>
      <li>Only a finish without a hint gets a time on the leaderboards. Every finish counts as a try.</li>
      <li>On a keyboard: arrow keys move, Enter marks the first letter and then the last.</li>
    </ul>
  );
}

/** Fireflies drifting over the forest, still for people who reduce motion. */
function Fireflies() {
  const flies = [
    [12, 30, 0],
    [28, 62, 1.6],
    [46, 22, 3.1],
    [63, 48, 0.8],
    [78, 28, 2.4],
    [90, 58, 4],
    [36, 44, 5.2],
    [70, 14, 3.6],
  ];
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {flies.map(([x, y, d], i) => (
        <span key={i} className="ww-firefly" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${d}s` }} />
      ))}
    </div>
  );
}

// ── A round ────────────────────────────────────────────────────────────────────────────

export function WordwoodLevel({ n }: { n: number }) {
  const progress = loadProgress();
  if (!isOpen(progress, n))
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <Lock className="text-muted-foreground size-10" aria-hidden />
        <p className="text-lg">Level {n} isn’t open yet. Clear the levels before it first.</p>
        <Button onClick={() => navigate(`/wordwood/${nextLevel(progress)}`)}>
          <PlayIcon /> Play level {nextLevel(progress)}
        </Button>
        <Link href="/wordwood" className="text-primary underline underline-offset-4">
          All levels
        </Link>
      </Container>
    );
  return <PlayRound key={`level:${n}`} make={() => levelPuzzle(n)} title={`Level ${n}`} level={n} />;
}

export function WordwoodToday() {
  const day = today();
  return <PlayRound key={`daily:${day}`} make={() => dailyPuzzle(day)} title="Today’s search" />;
}

function PlayRound({ make, title, level }: { make: () => Puzzle; title: string; level?: number }) {
  const puzzle = useMemo(make, []); // eslint-disable-line react-hooks/exhaustive-deps
  const saved = useMemo(() => loadRound(puzzle.key), [puzzle.key]);
  const sounds = useMemo(() => wordwoodSounds(), []);

  const [found, setFound] = useState<Map<string, number>>(
    () => new Map((saved?.found ?? []).filter((w) => puzzle.words.some((p) => p.word === w)).map((w, i) => [w, i])),
  );
  const [hints, setHints] = useState(saved?.hints ?? 0);
  const [hinted, setHinted] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [ms, setMs] = useState(saved?.ms ?? 0);
  const [justFound, setJustFound] = useState<string | null>(null);
  const [result, setResult] = useState<{ ms: number; stars: number; before?: Best } | null>(null);
  const [drawer, setDrawer] = useState(false);
  const counted = useRef(false);
  const [askHint, setAskHint] = useState(false);
  /** This round's finish, once it's over, and what the leaderboard said about it. */
  const [solve, setSolve] = useState<Solve | null>(null);
  const { ranking, refresh } = useRanking(puzzle.key, solve);
  const total = puzzle.words.length;
  const done = found.size === total;

  // The clock: runs while the round is on screen and not paused or over.
  const msRef = useRef(ms);
  const running = !paused && !done;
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
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        tick();
        saveRound(puzzle.key, { found: [...found.keys()], hints, ms: msRef.current });
      } else last = performance.now();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      tick();
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [running, puzzle.key, found, hints]);

  // Keep the round (words, hints, clock) for a reload, until it's over.
  useEffect(() => {
    if (done) return;
    saveRound(puzzle.key, { found: [...found.keys()], hints, ms: msRef.current });
  }, [found, hints, done, puzzle.key]);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!done) saveRound(puzzle.key, { found: [...found.keys()], hints, ms: msRef.current });
    }, 5000);
    return () => window.clearInterval(id);
  }, [found, hints, done, puzzle.key]);

  const touch = useCallback(() => {
    sounds.wake();
    if (!counted.current) {
      counted.current = true;
      trackPlay('wordwood');
    }
  }, [sounds]);

  function finish(nextFound: Map<string, number>) {
    if (nextFound.size !== total) return;
    const time = msRef.current;
    const stars = starsFor(hints);
    const before = loadProgress().best[puzzle.key];
    recordFinish(puzzle.key, time, stars);
    clearRound(puzzle.key);
    // Queued on the phone first, so it reaches the leaderboard even if sending now fails.
    const finished: Solve = { key: puzzle.key, seconds: Math.max(1, Math.floor(time / 1000)), hints, playedAt: Date.now() };
    queueSolve(finished);
    setSolve(finished);
    setResult({ ms: time, stars, before });
    sounds.done();
    haptic('celebrate');
    window.setTimeout(() => setDrawer(true), 900);
  }

  function pick(line: Cell[]): Outcome {
    const p = wordAt(puzzle, line);
    if (!p) {
      if (line.length > 1) {
        sounds.miss();
        haptic('buzz');
      }
      return 'miss';
    }
    if (found.has(p.word)) return 'again';
    const next = new Map(found).set(p.word, found.size);
    setFound(next);
    if (hinted === p.word) setHinted(null);
    setJustFound(p.word);
    window.setTimeout(() => setJustFound((w) => (w === p.word ? null : w)), 900);
    if (next.size < total) {
      sounds.found(found.size);
      haptic('tick');
    }
    finish(next);
    return 'found';
  }

  /** The first hint of a round asks first, as it costs the round its time on the leaderboard. */
  function wantHint() {
    if (hints === 0) setAskHint(true);
    else hint();
  }

  function hint() {
    setAskHint(false);
    touch();
    if (done) return;
    const still = puzzle.words.filter((p) => !found.has(p.word));
    if (!still.length) return;
    // The same word stays lit until it's found; a second hint moves on to another.
    if (hinted && still.some((p) => p.word === hinted) && still.length > 1) {
      const others = still.filter((p) => p.word !== hinted);
      setHinted(others[Math.floor(Math.random() * others.length)]!.word);
    } else setHinted(still[Math.floor(Math.random() * still.length)]!.word);
    setHints((h) => h + 1);
    sounds.hint();
  }

  function restart() {
    clearRound(puzzle.key);
    msRef.current = 0;
    setMs(0);
    setFound(new Map());
    setHints(0);
    setHinted(null);
    setResult(null);
    setSolve(null);
    setDrawer(false);
    setPaused(false);
    counted.current = false;
  }

  const hintPlace = hinted ? puzzle.words.find((p) => p.word === hinted) : undefined;
  const hintCell = hintPlace ? { r: hintPlace.r, c: hintPlace.c } : null;
  const intro = level ? recipeFor(level).newDirs : [];
  const introNote = level ? DIR_STEPS.find((s) => s.from === level && level > 1)?.note : undefined;
  const nextHref = level ? `/wordwood/${level + 1}` : '/wordwood';

  return (
    <Container wide className="flex flex-1 flex-col gap-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-4 sm:py-6">
      <div className="flex items-center gap-1.5 sm:gap-2">
        <Link href="/wordwood" aria-label="All levels" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-muted-foreground truncate text-xs font-semibold tracking-wide uppercase sm:text-sm">{title}</p>
          <h2 className="truncate text-lg font-bold sm:text-xl">{puzzle.name}</h2>
        </div>
        <span className="bg-muted inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-sm font-semibold tabular-nums" aria-label={`Time ${secs(ms)}`}>
          <Timer className="size-4" aria-hidden /> {secs(result?.ms ?? ms)}
        </span>
        <Button variant="outline" className="min-h-11 min-w-11 px-3" onClick={wantHint} disabled={done || paused} aria-label={`Hint${hints ? `, ${hints} used` : ''}`}>
          <Lightbulb /> <span className="hidden sm:inline">Hint</span>
        </Button>
        <Button variant="outline" className="min-h-11 min-w-11 px-3" onClick={() => setPaused((p) => !p)} disabled={done} aria-label={paused ? 'Resume' : 'Pause'}>
          {paused ? <PlayIcon /> : <Pause />}
        </Button>
      </div>

      <Meter found={found.size} total={total} hints={hints} />

      {/* It stays the whole round: hiding it on the first touch would move the grid under the finger. */}
      {(introNote || level === 1) && (
        <div className="ww-note flex items-center gap-3 rounded-xl px-3 py-2 text-sm" role="status">
          <Sparkles className="size-5 shrink-0" aria-hidden />
          <span className="flex-1">{introNote ?? 'Drag across each word in the list, from its first letter to its last.'}</span>
          {intro.map((d) => {
            const Icon = ARROWS[d];
            return <Icon key={d} className="size-5 shrink-0" aria-label={DIR_WORDS[d]} />;
          })}
        </div>
      )}

      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,34rem)_minmax(14rem,1fr)] md:items-start md:gap-8">
        <div className="relative mx-auto w-full max-w-[max(18rem,min(34rem,calc(100svh_-_15rem)))]">
          <Board puzzle={puzzle} found={found} hint={hintCell} disabled={paused} done={done} onPick={pick} onStretch={(k) => sounds.tick(k)} onTouch={touch} />
          {paused && (
            <div className="absolute inset-0 top-7 flex flex-col items-center justify-center gap-3 rounded-2xl text-center">
              <p className="text-xl font-bold">Paused</p>
              <Button onClick={() => setPaused(false)}>
                <PlayIcon /> Resume
              </Button>
            </div>
          )}
        </div>

        <WordList puzzle={puzzle} found={found} hinted={hinted} justFound={justFound} paused={paused} />
      </div>

      {done && result && !drawer && (
        <div className="mx-auto flex w-full max-w-md flex-col gap-2 sm:flex-row sm:justify-center">
          <Button onClick={() => navigate(nextHref)}>
            <PlayIcon /> {level ? `Level ${level + 1}` : 'Back to Wordwood'}
          </Button>
          <Button variant="outline" onClick={() => setDrawer(true)}>
            See how it went
          </Button>
        </div>
      )}

      <div className="mx-auto w-full max-w-md pt-2 md:mx-0">
        <RoundLeaderboard board={puzzle.key} refresh={refresh} />
      </div>

      <Dialog
        open={askHint && !done}
        onClose={() => setAskHint(false)}
        title="Use a hint?"
        footer={
          <>
            <Button variant="outline" onClick={() => setAskHint(false)}>
              Keep looking
            </Button>
            <Button onClick={hint}>
              <Lightbulb /> Use a hint
            </Button>
          </>
        }
      >
        <p>This round won’t get a time on the leaderboard, though it still counts as a try{level ? ' and opens the next level' : ''}. It costs a star too.</p>
      </Dialog>

      <Dialog
        open={drawer && !!result}
        onClose={() => setDrawer(false)}
        title={level ? `Level ${level} cleared!` : 'Today’s search, done!'}
        description={`${puzzle.name}: all ${total} words found.`}
      >
        {result && <Finished result={result} level={level} nextHref={nextHref} onLook={() => setDrawer(false)} onAgain={restart} standing={solve && <Standing ranking={ranking} board={puzzle.key} />} />}
      </Dialog>
    </Container>
  );
}

/** What the leaderboard said about a finish: where it landed, or why it didn't go. */
interface Ranking {
  id: string;
  result?: SolveResult;
  error?: string;
}

/**
 * Sends a round's finish to the leaderboard, right away if signed in or once you are, and
 * says where it landed (null while it's going, or signed out). `refresh` goes up when a
 * board on the page should load again.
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

  // `user` changes each time the sign-in is checked again (useFreshSignIn), so a finish
  // that didn't go (no signal, say) is tried again then.
  useEffect(() => {
    if (!user || !solve || !id || settled || sending.current === id) return;
    sending.current = id;
    sendRound(solve)
      .then((result) => {
        setRanking({ id, result });
        setRefresh((n) => n + 1);
        // Anything else still waiting on this phone goes now too.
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

  // Signed in: whatever was waiting goes now, an earlier finish of this round too (signing
  // in reloads the page). A finish just made goes from the effect above.
  useEffect(() => {
    if (!user) return;
    void sendUnsent(solve ? key : undefined).then(
      (sent) => sent > 0 && setRefresh((n) => n + 1),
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

function Meter({ found, total, hints }: { found: number; total: number; hints: number }) {
  return (
    <div className="flex items-center gap-3">
      <div className="bg-muted h-2.5 flex-1 overflow-hidden rounded-full" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={found} aria-label="Words found">
        <div className="ww-meter h-full rounded-full transition-[width] duration-500" style={{ width: `${(found / total) * 100}%` }} />
      </div>
      <span className="text-sm font-semibold tabular-nums">
        {found} of {total}
      </span>
      <Stars n={starsFor(hints)} className="text-sm" />
    </div>
  );
}

function WordList({ puzzle, found, hinted, justFound, paused }: { puzzle: Puzzle; found: Map<string, number>; hinted: string | null; justFound: string | null; paused: boolean }) {
  return (
    <section aria-label="Words to find" className="flex flex-col gap-2">
      <h3 className="text-muted-foreground hidden text-sm font-semibold tracking-wide uppercase md:block">Words to find</h3>
      <ul className={cn('flex flex-wrap justify-center gap-1.5 md:justify-start md:gap-2', paused && 'opacity-40')}>
        {puzzle.words.map((p) => {
          const at = found.get(p.word);
          const isFound = at !== undefined;
          return (
            <li
              key={p.word}
              className={cn(
                'ww-chip inline-flex min-h-8 items-center rounded-full px-2.5 text-sm font-bold tracking-wide sm:min-h-9 sm:px-3',
                isFound && 'ww-chip-found',
                justFound === p.word && 'ww-chip-pop',
                hinted === p.word && !isFound && 'ww-chip-hint',
              )}
              style={isFound ? { ['--mark' as string]: markFor(at) } : undefined}
            >
              {isFound ? <span className="sr-only">Found: </span> : null}
              {p.word}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Finished({ result, level, nextHref, onLook, onAgain, standing }: { standing: ReactNode; result: { ms: number; stars: number; before?: Best }; level?: number; nextHref: string; onLook: () => void; onAgain: () => void }) {
  const go = useQuietFocus<HTMLButtonElement>(50);
  const { before } = result;
  const fastest = !before || result.ms < before.ms;
  const more = before && result.stars > before.stars;
  let note: ReactNode = 'First clear!';
  if (before) note = fastest && more ? 'New best time, and more stars!' : fastest ? `New best time! Before: ${secs(before.ms)}` : more ? 'More stars than before!' : `Your best: ${secs(before.ms)}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="ww-finish flex flex-col items-center gap-2 rounded-2xl p-4 text-center">
        <Stars n={result.stars} className="ww-finish-stars text-4xl" />
        <p className="text-3xl font-bold tabular-nums">{secs(result.ms)}</p>
        <p className="text-sm font-semibold">{note}</p>
        {result.stars < 3 && <p className="text-muted-foreground text-xs">Clear it with no hints for all 3 stars.</p>}
      </div>
      {standing}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button ref={go} className="sm:flex-1" onClick={() => navigate(nextHref)}>
          <PlayIcon /> {level ? `Next: level ${level + 1}` : 'Back to Wordwood'}
        </Button>
        <Button variant="outline" className="sm:flex-1" onClick={onLook}>
          Look at it
        </Button>
      </div>
      <button type="button" onClick={onAgain} className="text-muted-foreground hover:text-foreground focus-visible:ring-ring mx-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm focus-visible:ring-2 focus-visible:outline-none">
        <RotateCcw className="size-4" aria-hidden /> Play it again
      </button>
    </div>
  );
}
