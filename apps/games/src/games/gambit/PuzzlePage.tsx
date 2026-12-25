/**
 * Gambit Grove's puzzles: today's (/gambit/today), the same for everyone, and the
 * trainer (/gambit/puzzles, or /gambit/puzzles/<theme>), which picks puzzles near your
 * rating. Each starts with the other side's slip; find the move that punishes it.
 */
import { Button, Container, cn } from '@webecke/ui';
import { ArrowRight, Check, Eye, Flame, Lightbulb } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { today } from '../../../shared/boards';
import { ideaOf } from '../../../shared/gambit/coach';
import { Position } from '../../../shared/gambit/engine';
import { dailyFor, isRight, newRating, pickPuzzle, solverSide, THEMES, type Puzzle, type Theme } from '../../../shared/gambit/puzzles';
import { streak } from '../../../shared/gambit/save';
import { isTheme } from '../../../shared/gambit/names';
import { Link, navigate } from '../../router';
import { trackPlay } from '../../plays';
import { Board, type BoardArrow } from './Board';
import { BackLink } from './parts';
import { loadPuzzles } from './puzzleData';
import { addSeen, loadSave, loadSeen, updateSave } from './storage';

export function GambitDaily() {
  const day = today();
  const puzzles = usePuzzles();
  if (!puzzles) return <Loading />;
  const puzzle = dailyFor(day, puzzles);
  return <PuzzleScreen key={puzzle.id} puzzle={puzzle} mode={{ kind: 'daily', day }} />;
}

export function GambitTrainer({ theme: asked }: { theme: string | null }) {
  const theme = asked && isTheme(asked) ? asked : null;
  const puzzles = usePuzzles();
  const [n, setN] = useState(0);
  const puzzle = useMemo(() => {
    if (!puzzles) return null;
    return pickPuzzle(puzzles, loadSave().rating, new Set(loadSeen()), theme, Math.random);
    // A new one each time n goes up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzles, theme, n]);
  if (!puzzles) return <Loading />;
  const themes = (Object.keys(THEMES) as Theme[]).filter((t) => puzzles.some((p) => p.themes.includes(t)));
  return (
    <PuzzleScreen
      key={`${puzzle?.id}:${n}`}
      puzzle={puzzle}
      mode={{ kind: 'trainer', theme, themes }}
      onNext={() => setN((x) => x + 1)}
    />
  );
}

function usePuzzles(): Puzzle[] | null {
  const [all, setAll] = useState<Puzzle[] | null>(null);
  useEffect(() => {
    let live = true;
    loadPuzzles().then((p) => live && setAll(p));
    return () => {
      live = false;
    };
  }, []);
  return all;
}

function Loading() {
  return (
    <Container className="flex flex-1 items-center justify-center py-16">
      <p className="text-muted-foreground" role="status">
        Setting up the board…
      </p>
    </Container>
  );
}

type Mode = { kind: 'daily'; day: string } | { kind: 'trainer'; theme: Theme | null; themes: Theme[] };

function PuzzleScreen({ puzzle, mode, onNext }: { puzzle: Puzzle | null; mode: Mode; onNext?(): void }) {
  const save = loadSave();
  const alreadyToday = mode.kind === 'daily' && save.days.includes(mode.day);
  const [played, setPlayed] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const [slipped, setSlipped] = useState(false);
  const [hint, setHint] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [solved, setSolved] = useState(false);
  const [rating, setRating] = useState(save.rating);
  const [change, setChange] = useState<number | null>(null);
  const counted = useRef(false);

  const you = puzzle ? solverSide(puzzle) : 'w';
  const fen = useMemo(() => {
    if (!puzzle) return '8/8/8/8/8/8/8/8 w - - 0 1';
    const p = new Position(puzzle.fen);
    for (let i = 0; i < played; i++) p.play(puzzle.moves[i]!);
    return p.fen();
  }, [puzzle, played]);
  const finished = solved || revealed;
  const yourTurn = !!puzzle && played % 2 === 1 && played < puzzle.moves.length && !finished;

  // The other side's slip, then each reply, a moment after.
  useEffect(() => {
    if (!puzzle || finished) return;
    if (played % 2 === 0 && played < puzzle.moves.length) {
      const t = setTimeout(() => setPlayed((n) => n + 1), played === 0 ? 800 : 500);
      return () => clearTimeout(t);
    }
  }, [puzzle, played, finished]);

  // Reveal: play the rest of the line slowly.
  useEffect(() => {
    if (!puzzle || !revealed || played >= puzzle.moves.length) return;
    const t = setTimeout(() => setPlayed((n) => n + 1), 700);
    return () => clearTimeout(t);
  }, [puzzle, revealed, played]);

  // Count a try for the trainer's rating, once.
  function count(win: boolean) {
    if (!puzzle || counted.current) return;
    counted.current = true;
    if (mode.kind === 'trainer') {
      addSeen(puzzle.id);
      const s = updateSave((x) => {
        const r = newRating(x.rating, puzzle.rating, win, x.tries);
        return { ...x, rating: r, tries: x.tries + 1, solved: x.solved + (win ? 1 : 0) };
      });
      setChange(s.rating - rating);
      setRating(s.rating);
    }
  }

  function onMove(uci: string) {
    if (!puzzle || !yourTurn) return;
    if (played === 1 && !counted.current && !slipped) trackPlay('gambit');
    if (isRight(puzzle, played, uci)) {
      setWrong(null);
      const matesNow = puzzle.moves[played] !== uci;
      if (matesNow || played + 1 >= puzzle.moves.length) {
        // Solved (a different mate counts too).
        if (matesNow) setPlayed(puzzle.moves.length);
        else setPlayed(played + 1);
        setSolved(true);
        count(!slipped && !hint);
        if (mode.kind === 'daily')
          updateSave((s) => ({
            ...s,
            days: s.days.includes(mode.day) ? s.days : [...s.days, mode.day],
            firstTry: !slipped && !hint && !s.firstTry.includes(mode.day) ? [...s.firstTry, mode.day] : s.firstTry,
          }));
        return;
      }
      setPlayed(played + 1);
    } else {
      setWrong(uci.slice(2, 4));
      setTimeout(() => setWrong(null), 700);
      if (!slipped) {
        setSlipped(true);
        count(false);
      }
    }
  }

  if (!puzzle)
    return (
      <Container className="flex flex-1 flex-col gap-4 py-6">
        <BackLink />
        <p>No puzzles in this theme yet.</p>
      </Container>
    );

  const solution = puzzle.moves[played];
  const arrows: BoardArrow[] = [];
  const marks = hint && yourTurn && solution ? [solution.slice(0, 2)] : [];
  const last = played > 0 ? puzzle.moves[Math.min(played, puzzle.moves.length) - 1] : null;
  if (revealed && played < puzzle.moves.length && solution) arrows.push({ from: solution.slice(0, 2), to: solution.slice(2, 4), color: 'good' });

  const idea = finished ? explain(puzzle) : null;
  const run = mode.kind === 'daily' ? streak(loadSave(), mode.day) : 0;
  const youName = you === 'w' ? 'White' : 'Black';

  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <BackLink />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold sm:text-3xl">{mode.kind === 'daily' ? 'Today’s puzzle' : 'Puzzle trainer'}</h2>
          <p className="text-muted-foreground text-sm">
            {mode.kind === 'daily' ? formatDay(mode.day) : `Your rating ${rating}${change !== null ? ` (${change >= 0 ? '+' : ''}${change})` : ''} · this one about ${puzzle.rating}`}
          </p>
        </div>
      </div>

      {mode.kind === 'trainer' && (
        <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Themes">
          <ThemeChip href="/gambit/puzzles" on={mode.theme === null}>
            All
          </ThemeChip>
          {mode.themes.map((t) => (
            <ThemeChip key={t} href={`/gambit/puzzles/${t}`} on={mode.theme === t}>
              {THEMES[t].name}
            </ThemeChip>
          ))}
        </nav>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,560px)_1fr] lg:items-start lg:gap-8">
        <Board fen={fen} orientation={you} canMove={yourTurn ? you : null} lastMove={last} arrows={arrows} marks={marks} wrong={wrong} onMove={onMove} label="Puzzle board" />

        <div className="flex flex-col gap-4">
          <section className="gambit-card flex flex-col gap-2 rounded-2xl p-4" aria-live="polite">
            {solved ? (
              <>
                <h3 className="flex items-center gap-2 text-xl font-bold">
                  <Check className="size-6 text-[var(--gg-good)]" aria-hidden /> {slipped || hint ? 'Solved' : 'Solved first try!'}
                </h3>
                {idea && <p>{idea}</p>}
              </>
            ) : revealed ? (
              <>
                <h3 className="text-xl font-bold">The answer</h3>
                {idea && <p>{idea}</p>}
              </>
            ) : played === 0 ? (
              <p className="text-muted-foreground">Watch the other side’s move…</p>
            ) : (
              <>
                <h3 className="text-xl font-bold">{played === 1 ? `${youName} to move` : 'Keep going'}</h3>
                <p>{played === 1 ? 'The other side just slipped. Find the best move.' : 'Good! Now finish it.'}</p>
                {slipped && <p className="text-sm font-semibold text-[var(--gg-bad)]">Not that one. Look again.</p>}
                {hint && <p className="text-muted-foreground text-sm">The lit-up piece makes the move.</p>}
              </>
            )}
            {finished && (
              <ul className="flex flex-wrap gap-1.5 pt-1">
                {puzzle.themes.map((t) => (
                  <li key={t} className="bg-muted rounded-full px-2.5 py-0.5 text-sm font-semibold">
                    {THEMES[t].name}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {!finished && played > 0 && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setHint(true)} disabled={hint || !yourTurn}>
                <Lightbulb /> Hint
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  count(false);
                  setRevealed(true);
                }}
              >
                <Eye /> Show the answer
              </Button>
            </div>
          )}

          {finished && mode.kind === 'trainer' && (
            <Button size="lg" className="self-start" onClick={onNext} autoFocus>
              Next puzzle <ArrowRight />
            </Button>
          )}
          {finished && mode.kind === 'daily' && (
            <div className="gambit-card flex flex-col gap-3 rounded-2xl p-4">
              <p className="flex items-center gap-2 font-semibold">
                <Flame className="size-5 text-[var(--gg-accent-ink)]" aria-hidden />
                {solved || alreadyToday ? `${run} day${run === 1 ? '' : 's'} in a row` : 'Try again tomorrow to start a streak.'}
              </p>
              <p className="text-muted-foreground text-sm">A new puzzle comes tomorrow. Want more now?</p>
              <Button className="self-start" onClick={() => navigate('/gambit/puzzles')} autoFocus>
                Puzzle trainer <ArrowRight />
              </Button>
            </div>
          )}
          {mode.kind === 'daily' && alreadyToday && !finished && (
            <p className="text-muted-foreground text-sm">You already solved today’s. Try it again if you like.</p>
          )}
        </div>
      </div>
    </Container>
  );
}

function ThemeChip({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? 'page' : undefined}
      className={cn(
        'focus-visible:ring-ring inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap focus-visible:ring-2 focus-visible:outline-none',
        on ? 'bg-primary text-primary-foreground border-transparent' : 'bg-card hover:bg-muted',
      )}
    >
      {children}
    </Link>
  );
}

/** What the first winning move did, in a sentence. */
function explain(p: Puzzle): string | null {
  try {
    const pos = new Position(p.fen);
    pos.play(p.moves[0]!);
    const side = pos.side;
    const san = pos.sanOf(p.moves[1]!);
    const idea = ideaOf(pos, p.moves[1]!, side, undefined, p.moves.slice(2));
    const end = new Position(p.fen);
    for (const m of p.moves) end.play(m);
    const mated = end.status() === 'checkmate';
    if (mated && p.moves.length > 2) return `${san} starts a forced checkmate.`;
    return `${san} ${idea.does}.`;
  } catch {
    return null;
  }
}

function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

