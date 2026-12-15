/**
 * One round of Waddles: the board, the clock, lives, undo, clear and hints. The board,
 * clock and lives are saved as you go, so you can leave and come back, until the browser
 * closes or you've been away an hour (see loadGame). A fresh round gets a new look: the
 * board turned or flipped and the floes recolored (view.ts), the same puzzle underneath.
 *
 * In lives mode (the default) every penguin is checked as it's placed: a wrong one
 * slips off, the square gets a ×, and it costs one of three lives. Run out and the
 * level starts over. Relaxed mode has no lives; rule breaks show in red instead.
 *
 * Super penguin (a switch on Waddles' page) marks × on every square a new penguin rules
 * out. It's on for every level, rounds already started included, until it's turned off;
 * a round it was on for at any point goes to the leaderboard as a super penguin run.
 *
 * Solved rounds go to the leaderboard when you're signed in, or as soon
 * as you sign in. Only your first solve of a round counts there, one with super penguin
 * and one organic, and it gets a time only in 3-lives mode without a hint, so Hint asks
 * first. Replays are for fun. The round's leaderboard shows under the board.
 */
import { useUser } from '@webecke/sdk/react';
import { Button, Container, Dialog } from '@webecke/ui';
import { ArrowLeft, Asterisk, Eraser, Lightbulb, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EMPTY, LIVES, MARK, PENGUIN, QUESTION, answerCells, turnPuzzle, checkPlacement, clashes as findClashes, emptyBoard, feelFor, hint as findHint, isSolved, superMarks, type Square } from '../../../shared/waddle';
import type { SolveResult } from '../../../shared/waddle-board';
import type { ApiError } from '../../api';
import { Link, navigate } from '../../router';
import { Board } from './Board';
import { haptic } from './haptics';
import { Lives } from './Lives';
import { levelRound, puzzleFor, type Round } from './levels';
import { Penguin } from './Penguin';
import { Scene } from './Scene';
import { Snow } from './Snow';
import { RoundLeaderboard, boardPath } from './LeaderboardPage';
import { clock } from '../../../shared/boards';
import { loadGame, loadMode, loadProgress, loadSuperPenguin, queueSolve, recordSolve, saveGame, type Mode } from './storage';
import { randomView, type View } from './view';
import { goesByEdmund } from './edmund';
import { sendRound, sendUnsent } from './sync';

const HINT_TEXT = {
  'wrong-penguin': 'That penguin is in the wrong spot.',
  'wrong-mark': 'A penguin belongs on that marked square.',
  'penguin-here': 'A penguin goes there.',
} as const;

export function WaddlePlay({ round }: { round: Round }) {
  const saved = useMemo(() => loadGame(round.key, round.size), [round]);
  // A fresh round gets a new look (turned, recolored); a round you come back to keeps its own.
  const [view, setView] = useState<View>(() => saved?.view ?? randomView(round.size));
  const puzzle = useMemo(() => turnPuzzle(puzzleFor(round), view.turn), [round, view.turn]);
  // An unfinished round keeps the mode it started in; anything else uses today's choice.
  const [mode, setMode] = useState<Mode>(saved && !saved.done ? saved.mode : loadMode());
  // Super penguin follows the switch on Waddles' page, on every level (one already started
  // too), until it's turned off there.
  const [superOn, setSuperOn] = useState(loadSuperPenguin);
  // Whether this round is a super penguin run, for the leaderboard: on at any point in it.
  const [superPenguin, setSuperPenguin] = useState(() => (saved?.done ? saved.superPenguin : superOn || saved?.superPenguin === true));
  const [board, setBoard] = useState<Square[]>(() => {
    const start = saved?.board ?? emptyBoard(round.size);
    // Turned on since this round began: the penguins already down get their ×s too.
    return superOn && !saved?.done ? superMarks(puzzle, start.map((s) => (s === PENGUIN ? EMPTY : s)), start) : start;
  });
  const [seconds, setSeconds] = useState(saved?.seconds ?? 0);
  const [done, setDone] = useState(saved?.done ?? false);
  const [lives, setLives] = useState(saved && !saved.done ? saved.lives : LIVES);
  const [history, setHistory] = useState<Square[][]>([]);
  const [won, setWon] = useState(false);
  const [best, setBest] = useState<number | undefined>(() => loadProgress().best[round.key]);
  const [flash, setFlash] = useState<number | null>(null);
  const [oops, setOops] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const timers = useRef<{ flash?: ReturnType<typeof setTimeout>; oops?: ReturnType<typeof setTimeout> }>({});
  // The latest board, for checking a placement before React has re-rendered.
  const latest = useRef(board);
  latest.current = board;
  // Set when a tap just cost a life, so finishing that tap keeps the "Splash!" message.
  const splashed = useRef(false);
  // The undo step the last tap or drag added, so a double tap's second tap can join it.
  const lastStep = useRef<Square[] | null>(null);
  const [outOpen, setOutOpen] = useState(false);
  const { user, login, refresh } = useUser();
  const [hinted, setHinted] = useState(saved?.hinted ?? false);
  const [posted, setPosted] = useState(saved?.posted ?? false);
  /** When it was solved, by the phone's clock: which of two solves of a round came first. */
  const [playedAt, setPlayedAt] = useState(saved?.playedAt);
  const [askHint, setAskHint] = useState(false);
  /** Supers Penguin (only for Edmunds): asterisks on the squares where the penguins go, and whether it asks first. */
  const [stars, setStars] = useState(false);
  const [askStars, setAskStars] = useState(false);
  /** What the leaderboard said about this solve. */
  const [ranking, setRanking] = useState<{ result?: SolveResult; error?: string } | null>(null);
  const posting = useRef(false);
  // A 401 checks the sign-in again once; a second one shows the error instead of looping.
  const rechecked = useRef(false);

  const withLives = mode === 'lives';
  const out = withLives && lives === 0 && !done;
  const clashes = useMemo(() => findClashes(puzzle, board), [puzzle, board]);
  const placed = board.filter((s) => s === PENGUIN).length;

  // The clock runs while you play and the page is on screen.
  useEffect(() => {
    if (done || out) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') setSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [done, out]);

  useEffect(
    () => saveGame(round.key, { board, seconds, done, mode, lives, hinted, posted, superPenguin, view, ...(playedAt !== undefined && { playedAt }) }),
    [round.key, board, seconds, done, mode, lives, hinted, posted, superPenguin, view, playedAt],
  );

  // Tell the leaderboard about a solve: right away if signed in, or once you sign in.
  // `user` changes each time the sign-in is checked again (useFreshSignIn), so a solve
  // that didn't go (no signal, say) is tried again then.
  useEffect(() => {
    if (!user || !done || posted || posting.current) return;
    posting.current = true;
    sendRound(round.key, { seconds, mode, lives, hinted, superPenguin, playedAt })
      .then((result) => {
        setRanking({ result });
        setPosted(true);
        // Anything else still waiting on this phone goes now too.
        void sendUnsent(round.key);
      })
      .catch((e: ApiError) => {
        // A report the leaderboard refuses won't do better next time.
        if (e.status === 400) setPosted(true);
        // Turned away as nobody: the sign-in ran out. Check again, so the page offers
        // Sign in; the solve goes once you're back.
        if (e.status === 401 && !rechecked.current) {
          rechecked.current = true;
          void refresh();
        } else setRanking({ error: e.message });
      })
      .finally(() => (posting.current = false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, done, posted]);

  // Signed in: any solve still waiting on this phone (from another round) goes now. This
  // round's own goes from the effect above, so the two can't race.
  useEffect(() => {
    if (user) void sendUnsent(round.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!user]);

  // Solved: stop the clock, keep the time, unlock the next level.
  useEffect(() => {
    if (done || !isSolved(puzzle, board)) return;
    const at = Date.now();
    setDone(true);
    setPlayedAt(at);
    setWon(true);
    setFlash(null);
    setMessage(null);
    setBest(recordSolve(round.key, seconds, round.level).best[round.key]);
    // Queued on the phone first, so it reaches the leaderboard even if sending now fails.
    queueSolve(round.key, { seconds, mode, lives, hinted, superPenguin, playedAt: at });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  function change(next: Square[]) {
    const before = latest.current;
    const { board: placed, wrong } = withLives ? checkPlacement(puzzle, before, next) : { board: next, wrong: [] };
    const checked = superOn ? superMarks(puzzle, before, placed) : placed;
    latest.current = checked;
    setBoard(checked);
    // Buzz here, while the tap is being handled: phones only allow it then.
    const feel = feelFor(before, checked, { wrong: wrong.length, solved: !done && isSolved(puzzle, checked) });
    if (feel) haptic(feel);
    if (wrong.length === 0) return;
    const left = Math.max(0, lives - wrong.length);
    setLives(left);
    if (left === 0) setOutOpen(true);
    splashed.current = true;
    setOops(wrong[0]!);
    clearTimeout(timers.current.oops);
    timers.current.oops = setTimeout(() => setOops(null), 900);
    setMessage(left > 0 ? `Splash! No penguin goes there. ${left === 1 ? '1 life' : `${left} lives`} left.` : 'Splash! That was your last life.');
  }

  /**
   * A tap or drag finished: add an undo step if the board changed. The second tap of a
   * double tap joins the first tap's step, so Undo takes the penguin and the × before it
   * off together. (`after` is the board as the Board made it; lives mode may have changed
   * it since, so compare with the board as it is.)
   */
  function commit(before: Square[], _after: Square[], double = false) {
    const join = double && lastStep.current !== null && history.at(-1) === lastStep.current;
    const from = join ? lastStep.current! : before;
    const base = join ? history.slice(0, -1) : history;
    const changed = latest.current.some((s, i) => s !== from[i]);
    lastStep.current = changed ? from : null;
    if (join || changed) setHistory(changed ? [...base.slice(-199), from] : base);
    if (splashed.current) splashed.current = false;
    else setMessage(null);
  }

  /**
   * In lives mode, penguins on the board are all right ones, so they stay put (and with
   * super penguin, so do the ×s they put down).
   */
  function keepPenguins(next: Square[]): Square[] {
    if (!withLives) return next;
    const kept = next.map((s, i) => (board[i] === PENGUIN ? PENGUIN : s));
    return superOn ? superMarks(puzzle, next, kept) : kept;
  }

  function undo() {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    lastStep.current = null;
    setBoard(keepPenguins(last));
    setMessage(null);
  }

  const clearable = withLives ? board.some((s) => s === MARK || s === QUESTION) : board.some(Boolean);

  function clear() {
    if (!clearable) return;
    setHistory((h) => [...h, board]);
    lastStep.current = null;
    setBoard(keepPenguins(emptyBoard(round.size)));
    setMessage(null);
  }

  function playAgain() {
    setView(randomView(round.size));
    setMode(loadMode());
    const on = loadSuperPenguin();
    setSuperOn(on);
    setSuperPenguin(on);
    setBoard(emptyBoard(round.size));
    setHistory([]);
    lastStep.current = null;
    setSeconds(0);
    setLives(LIVES);
    setDone(false);
    setWon(false);
    setOutOpen(false);
    setMessage(null);
    setHinted(false);
    setStars(false);
    setPosted(false);
    setPlayedAt(undefined);
    setRanking(null);
  }

  /** A hint takes a 3-lives round off the leaderboard, so the first one asks. */
  const hintCosts = withLives && !hinted;

  function showHint() {
    if (hintCosts && !askHint) return setAskHint(true);
    setAskHint(false);
    setHinted(true);
    const h = findHint(puzzle, board);
    if (!h) return;
    setFlash(h.cell);
    setMessage(HINT_TEXT[h.kind]);
    clearTimeout(timers.current.flash);
    timers.current.flash = setTimeout(() => setFlash(null), 2400);
  }

  const edmund = goesByEdmund(user?.name);
  const starCells = useMemo(() => (edmund && stars && !done ? answerCells(puzzle) : undefined), [edmund, stars, done, puzzle]);

  /** Shows or hides the asterisks. Like a hint, showing them takes a 3-lives round off the leader bird, so the first time asks. */
  function toggleStars() {
    if (stars) return setStars(false);
    if (hintCosts && !askStars) return setAskStars(true);
    setAskStars(false);
    setHinted(true);
    setStars(true);
  }

  const next = round.level !== undefined ? levelRound(round.level + 1) : null;
  const status = done
    ? `Solved in ${clock(seconds)}`
    : out
      ? 'Out of lives.'
      : (message ?? (clashes.size > 0 ? 'Those penguins are squabbling!' : `${placed} of ${round.size} penguins`));
  const livesLeft = withLives ? ` with ${lives === 1 ? '1 life' : `${lives} lives`} left` : '';

  return (
    <Container className="flex flex-1 flex-col items-center gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="flex w-full max-w-md items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Back to Waddles" onClick={() => navigate('/waddles')}>
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-bold">{round.title}</h2>
          <p className="text-muted-foreground text-sm">
            {round.size}×{round.size}
            {!withLives && ' · relaxed'}
            {superPenguin && ' · super penguin'}
            {withLives && hinted && ' · hint used'}
            {best !== undefined && ` · best ${clock(best)}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <p className="bg-muted rounded-md px-2.5 py-1 text-lg leading-tight font-semibold tabular-nums" aria-label={`Time ${clock(seconds)}`}>
            {clock(seconds)}
          </p>
          {withLives && <Lives left={lives} />}
        </div>
      </div>

      <div className="w-full max-w-md">
        <Board puzzle={puzzle} colors={view.colors} board={board} clashes={clashes} flash={flash} stars={starCells} oops={oops} done={done} locked={out} onChange={change} onCommit={commit} />
      </div>

      <p
        className={`min-h-6 text-center font-medium ${(clashes.size > 0 && !done && !message) || message?.startsWith('Splash') || out ? 'text-destructive' : ''}`}
        aria-live="polite"
      >
        {status}
      </p>

      {done || out ? (
        <div className="grid w-full max-w-md grid-cols-2 gap-2">
          <Button variant={out ? 'default' : 'outline'} onClick={playAgain}>
            <RotateCcw /> {out ? 'Try again' : 'Play again'}
          </Button>
          {out ? (
            <Button variant="outline" onClick={() => navigate('/waddles')}>
              All levels
            </Button>
          ) : next ? (
            <Button onClick={() => navigate(`/waddles/${next.level}`)}>Next level</Button>
          ) : (
            <Button onClick={() => navigate('/waddles')}>More puzzles</Button>
          )}
        </div>
      ) : (
        <div className="grid w-full max-w-md grid-cols-3 gap-2">
          <Button variant="outline" onClick={undo} disabled={history.length === 0}>
            <Undo2 /> Undo
          </Button>
          <Button variant="outline" onClick={clear} disabled={!clearable}>
            <Eraser /> Clear
          </Button>
          <Button variant="outline" onClick={showHint}>
            <Lightbulb /> Hint
          </Button>
          {edmund && (
            <Button variant={stars ? 'default' : 'outline'} className="col-span-3" aria-pressed={stars} onClick={toggleStars}>
              <Asterisk /> {stars ? 'Hide the asterisks' : 'Supers Penguin: show where penguins go'}
            </Button>
          )}
        </div>
      )}

      <p className="text-muted-foreground max-w-md text-center text-sm">
        One penguin in every row, column and color. Penguins can’t touch, not even corners. Tap for ×, tap again to
        clear it, double-tap for a penguin, hold for a ? (just a note); drag to mark lots of squares.
        {withLives && ' A wrong penguin costs a life.'}
        {superOn && ' Super penguin marks the squares each penguin rules out.'}
      </p>

      <div className="w-full max-w-md pt-2">
        <RoundLeaderboard key={`${round.key}:${posted}`} board={round.key} />
      </div>

      <Dialog
        open={askHint}
        onClose={() => setAskHint(false)}
        title="Use a hint?"
        footer={
          <>
            <Button variant="outline" onClick={() => setAskHint(false)}>
              Keep going
            </Button>
            <Button onClick={showHint}>
              <Lightbulb /> Use a hint
            </Button>
          </>
        }
      >
        <p>This solve won’t get a time on the leader bird, and only your first solve of a level counts there, so a replay won’t either. It still opens the next level.</p>
      </Dialog>

      <Dialog
        open={askStars}
        onClose={() => setAskStars(false)}
        title="Use Supers Penguin?"
        footer={
          <>
            <Button variant="outline" onClick={() => setAskStars(false)}>
              Keep going
            </Button>
            <Button onClick={toggleStars}>
              <Asterisk /> Show them
            </Button>
          </>
        }
      >
        <p>An asterisk goes on every square where a penguin belongs. It counts as a hint: this solve won’t get a time on the leader bird. It still opens the next level.</p>
      </Dialog>

      <Dialog
        open={won}
        onClose={() => setWon(false)}
        title="You did it!"
        description={`${round.title} in ${clock(seconds)}${livesLeft}${best !== undefined && best < seconds ? ` (best ${clock(best)})` : best === seconds ? ', your best yet' : ''}.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setWon(false)}>
              Look at it
            </Button>
            {next ? <Button onClick={() => navigate(`/waddles/${next.level}`)}>Next level</Button> : <Button onClick={() => navigate('/waddles')}>Done</Button>}
          </>
        }
      >
        <Scene className="h-44">
          <Snow count={30} />
        </Scene>
        <Ranking result={ranking?.result} error={ranking?.error} signedIn={!!user} posting={!!user && !posted && !ranking} onSignIn={() => login()} board={round.key} />
      </Dialog>

      <Dialog
        open={outOpen && out}
        onClose={() => setOutOpen(false)}
        title="Out of lives"
        description="Three penguins slipped into the sea. Have another go: it’s the same board."
        footer={
          <>
            <Button variant="outline" onClick={() => navigate('/waddles')}>
              All levels
            </Button>
            <Button onClick={playAgain}>
              <RotateCcw /> Try again
            </Button>
          </>
        }
      >
        <div className="floe-5 flex h-36 items-center justify-center rounded-2xl" aria-hidden>
          <Penguin className="size-24" mood="cross" />
        </div>
      </Dialog>
    </Container>
  );
}

const NOT_COUNTED = {
  relaxed: 'Relaxed rounds don’t get a time on the leader bird.',
  hinted: 'A hint was used, so this time isn’t on the leader bird.',
  closed: 'That day’s puzzle is closed, so this time isn’t on the leader bird.',
  repeat: 'Only your first solve counts on the leader bird (one with super penguin, one organic), so this replay doesn’t.',
} as const;

/** Under the win scene: where this solve landed on the leaderboard. */
function Ranking({ result, error, signedIn, posting, onSignIn, board }: { result?: SolveResult; error?: string; signedIn: boolean; posting: boolean; onSignIn: () => void; board: string }) {
  if (!signedIn) {
    return (
      <div className="mt-3 flex flex-col items-center gap-2 text-center">
        <p className="text-muted-foreground text-sm">Sign in to put your time on the leader bird.</p>
        <Button variant="outline" size="sm" onClick={onSignIn}>
          <Trophy /> Sign in
        </Button>
      </div>
    );
  }
  let text: string;
  if (posting) text = 'Saving to the leader bird…';
  else if (error) text = error;
  else if (!result) return null;
  else if (!result.counted) text = NOT_COUNTED[result.reason ?? 'relaxed'];
  else {
    const place = result.rank === 1 ? 'You’re #1 on the leader bird!' : `You’re #${result.rank} on the leader bird.`;
    // Organic (without super penguin), you may place higher among organic runs.
    text = result.rankWithout !== undefined && result.rankWithout !== result.rank ? `${place} #${result.rankWithout} among organic runs.` : place;
  }
  return (
    <div className="mt-3 flex flex-col items-center gap-1 text-center">
      <p className={result?.rank === 1 && result.counted ? 'font-semibold' : 'text-muted-foreground text-sm'} aria-live="polite">
        {text}
      </p>
      {!posting && (
        <Link href={boardPath(board)} className="text-primary text-sm font-semibold underline-offset-4 hover:underline">
          See the leader bird
        </Link>
      )}
    </div>
  );
}
