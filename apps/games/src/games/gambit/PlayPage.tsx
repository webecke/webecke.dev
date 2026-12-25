/**
 * A game against one of Gambit Grove's coaches (/gambit/play/<coach>). Pick a side and
 * how chatty the coach should be, then play: after each of your moves the coach grades
 * it and says why. Hints come in steps; "What's the plan?" suggests where to go next.
 * The game is kept on the phone until it ends.
 */
import { Button, Container, cn } from '@webecke/ui';
import { Eye, Flag, Lightbulb, ListChecks, RotateCcw, Undo2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { botById, type Bot } from '../../../shared/gambit/bots';
import { GRADE_INFO, moveAccuracy, positionOf, scoreWords, type Grade, type Hint, type MoveReview } from '../../../shared/gambit/coach';
import { START_FEN, Position } from '../../../shared/gambit/engine';
import { navigate } from '../../router';
import { trackPlay } from '../../plays';
import { BotFace } from './art';
import { Board, type BoardArrow } from './Board';
import { BackLink, GradeChip, MoveList, Speech, ThinkingDots } from './parts';
import { loadGame, loadSettings, saveGame, saveSettings, updateSave, type SavedGame, type Settings } from './storage';
import { atLeast, useEngine } from './useEngine';

export function GambitPlay({ botId: id }: { botId: string }) {
  const bot = botById(id)!;
  const botId = bot.id;
  const [game, setGame] = useState<SavedGame | null>(() => loadGame(botId));
  const [round, setRound] = useState(0);
  if (!game)
    return (
      <Setup
        bot={bot}
        onStart={(g) => {
          trackPlay('gambit');
          saveGame(botId, g);
          setGame(g);
        }}
      />
    );
  return (
    <Game
      key={round}
      bot={bot}
      initial={game}
      onNew={() => {
        saveGame(botId, null);
        setGame(null);
      }}
      onRematch={(you) => {
        const g: SavedGame = { bot: botId, you, start: START_FEN, moves: [], reviews: {}, hints: 0, takebacks: 0 };
        trackPlay('gambit');
        saveGame(botId, g);
        setGame(g);
        setRound((r) => r + 1);
      }}
    />
  );
}

// ------------------------------------------------------------------ setup

function Setup({ bot, onStart }: { bot: Bot; onStart(g: SavedGame): void }) {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const set = (s: Partial<Settings>) => {
    const next = { ...settings, ...s };
    setSettings(next);
    saveSettings(next);
  };
  return (
    <Container className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <BackLink />
      <div className="gambit-card flex flex-col gap-4 rounded-2xl p-5">
        <div className="flex items-center gap-4">
          <BotFace bot={bot} className="size-16" />
          <div>
            <h2 className="text-2xl font-bold">{bot.name}</h2>
            <p className="text-muted-foreground">
              Level {bot.level} · {bot.strength}
            </p>
          </div>
        </div>
        <p>{bot.blurb}</p>
        <Speech bot={bot}>{bot.hello}</Speech>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-bold">Play as</legend>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['w', 'White'],
              ['b', 'Black'],
              ['random', 'Random'],
            ] as const
          ).map(([v, label]) => (
            <Choice key={v} on={settings.side === v} onClick={() => set({ side: v })}>
              {label}
            </Choice>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-bold">Coach talks about</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {(
            [
              ['every', 'Every move', 'Good moves and slips, with tips.'],
              ['mistakes', 'Only slips', 'Quiet unless something went wrong.'],
              ['off', 'Nothing', 'Just play. No grades.'],
            ] as const
          ).map(([v, label, about]) => (
            <Choice key={v} on={settings.coach === v} onClick={() => set({ coach: v })}>
              <span className="font-semibold">{label}</span>
              <span className="text-muted-foreground text-sm font-normal">{about}</span>
            </Choice>
          ))}
        </div>
      </fieldset>

      <Button
        size="lg"
        className="w-full sm:w-auto sm:self-start"
        onClick={() => {
          const you = settings.side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.side;
          onStart({ bot: bot.id, you, start: START_FEN, moves: [], reviews: {}, hints: 0, takebacks: 0 });
        }}
      >
        Start the game
      </Button>
    </Container>
  );
}

function Choice({ on, onClick, children }: { on: boolean; onClick(): void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'focus-visible:ring-ring flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl border px-3 py-2 text-center font-semibold focus-visible:ring-2 focus-visible:outline-none',
        on ? 'border-primary bg-primary text-primary-foreground [&_.text-muted-foreground]:text-primary-foreground/80' : 'bg-card hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ the game

type Busy = null | 'review' | 'bot' | 'hint' | 'plan';

interface GameProps {
  bot: Bot;
  initial: SavedGame;
  onNew(): void;
  onRematch(you: 'w' | 'b'): void;
}

function Game({ bot, initial, onNew, onRematch }: GameProps) {
  const ask = useEngine();
  const [game, setGameState] = useState<SavedGame>(initial);
  const [busy, setBusy] = useState<Busy>(null);
  const [hint, setHint] = useState<{ hint: Hint; step: number } | null>(null);
  const [plan, setPlan] = useState<string[] | null>(null);
  const [view, setView] = useState<number | null>(null);
  const [sureResign, setSureResign] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const settings = useMemo(loadSettings, []);
  const gameRef = useRef(game);
  gameRef.current = game;
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const setGame = (g: SavedGame) => {
    gameRef.current = g;
    setGameState(g);
    saveGame(bot.id, g);
  };

  const line = useMemo(() => ({ start: game.start, moves: game.moves }), [game.start, game.moves]);
  const { fens, sans, lasts } = useMemo(() => {
    const p = new Position(game.start);
    const fens = [p.fen()];
    const sans: string[] = [];
    const lasts: (string | null)[] = [null];
    for (const m of game.moves) {
      sans.push(p.sanOf(m));
      p.play(m);
      fens.push(p.fen());
      lasts.push(m);
    }
    return { fens, sans, lasts };
  }, [game.start, game.moves]);
  const pos = useMemo(() => positionOf(line), [line]);
  const status = pos.status();
  const toMove = pos.side === 0 ? 'w' : 'b';
  const startsWhite = game.start.split(' ')[1] === 'w';
  /** Is move i (in game.moves) yours? */
  const isMine = (i: number) => ((i % 2 === 0) === startsWhite ? 'w' : 'b') === game.you;
  const over = !!game.result || status !== 'playing';

  // The game ended on the board: record it once.
  useEffect(() => {
    if (game.result || status === 'playing') return;
    let result: SavedGame['result'];
    let reason: string;
    if (status === 'checkmate') {
      result = toMove === game.you ? 'loss' : 'win';
      reason = 'Checkmate';
    } else {
      result = 'draw';
      reason = { stalemate: 'Stalemate', repetition: 'Same position three times', fifty: 'Fifty moves without a capture or pawn move', material: 'Not enough pieces left to mate' }[status];
    }
    finish(result, reason);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, game.result]);

  function finish(result: 'win' | 'loss' | 'draw', reason: string) {
    const g = { ...gameRef.current, result, reason, counted: true };
    if (!gameRef.current.counted) {
      updateSave((s) => {
        const rec = s.bots[bot.id] ?? { win: 0, draw: 0, loss: 0 };
        return { ...s, bots: { ...s.bots, [bot.id]: { ...rec, [result]: rec[result] + 1 } } };
      });
    }
    setGame(g);
  }

  // The coach's turn.
  useEffect(() => {
    if (over || busy || toMove === game.you) return;
    (async () => {
      setBusy('bot');
      const started = performance.now();
      const move = await ask({ kind: 'bot', line, bot: bot.id });
      await atLeast(started, 500);
      if (!alive.current) return;
      setBusy(null);
      const g = gameRef.current;
      // Something changed while it thought (a take-back): it moves again from there.
      if (!move || g.moves.length !== line.moves.length || g.result) return;
      setGame({ ...g, moves: [...g.moves, move] });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line, over, toMove, busy]);

  async function onMove(uci: string) {
    if (busy || over || view !== null) return;
    const index = game.moves.length;
    const before = { start: game.start, moves: game.moves };
    setHint(null);
    setPlan(null);
    setNote(null);
    // Show the move at once; the coach looks at it before replying.
    const moved = { ...game, moves: [...game.moves, uci] };
    gameRef.current = moved;
    setGameState(moved);
    if (settings.coach !== 'off') {
      setBusy('review');
      const review = await ask({ kind: 'review', line: before, move: uci, them: bot.name });
      if (!alive.current) return;
      const g = gameRef.current;
      setBusy(null);
      if (review && g.moves.length > index && g.moves[index] === uci) setGame({ ...g, reviews: { ...g.reviews, [index]: review } });
      else setGame(g);
    } else setGame(moved);
  }

  function takeBack() {
    if (busy || game.result) return;
    // Back to just before your last move.
    let n = game.moves.length;
    while (n > 0 && !isMine(n - 1)) n--;
    if (n === 0) return;
    n--;
    const reviews: Record<number, MoveReview> = {};
    for (const [k, v] of Object.entries(game.reviews)) if (Number(k) < n) reviews[Number(k)] = v;
    setHint(null);
    setPlan(null);
    setView(null);
    setNote('Taken back. Try another move.');
    setGame({ ...game, moves: game.moves.slice(0, n), reviews, takebacks: game.takebacks + 1 });
  }

  async function askHint() {
    if (busy || over) return;
    if (hint && hint.step < 3) {
      setHint({ ...hint, step: hint.step + 1 });
      return;
    }
    setBusy('hint');
    setPlan(null);
    const h = await ask({ kind: 'hint', line });
    if (!alive.current) return;
    setBusy(null);
    if (h) {
      setHint({ hint: h, step: 1 });
      setGame({ ...gameRef.current, hints: gameRef.current.hints + 1 });
    }
  }

  async function askPlan() {
    if (busy || over) return;
    setBusy('plan');
    setHint(null);
    const p = await ask({ kind: 'plan', line });
    if (!alive.current) return;
    setBusy(null);
    setPlan(p?.plan ?? ['Find your least active piece and give it a better square.']);
  }

  // What the coach says now: the review of your latest move, while it's the newest news.
  const myLast = (() => {
    for (let i = game.moves.length - 1; i >= 0; i--) if (isMine(i)) return i;
    return -1;
  })();
  const latest = myLast >= 0 ? game.reviews[myLast] : undefined;
  const showLatest = latest && (settings.coach === 'every' || !['best', 'excellent', 'good'].includes(latest.grade));

  // Viewing a past move.
  const viewing = view !== null;
  const viewReview = view !== null ? game.reviews[view] : undefined;
  const boardFen = view === null ? fens[fens.length - 1]! : viewReview ? fens[view]! : fens[view + 1]!;
  const arrows: BoardArrow[] = [];
  let marks: string[] = [];
  if (view !== null && viewReview) {
    if (viewReview.best !== viewReview.uci) arrows.push({ from: viewReview.best.slice(0, 2), to: viewReview.best.slice(2, 4), color: 'good' });
    arrows.push({ from: viewReview.uci.slice(0, 2), to: viewReview.uci.slice(2, 4), color: ['mistake', 'blunder', 'inaccuracy'].includes(viewReview.grade) ? 'bad' : 'info' });
  } else if (!viewing && hint) {
    if (hint.step >= 2) marks = [hint.hint.piece];
    if (hint.step >= 3) arrows.push({ from: hint.hint.move.slice(0, 2), to: hint.hint.move.slice(2, 4), color: 'hint' });
  }
  const boardLast = view === null ? lasts[lasts.length - 1] : viewReview ? lasts[view] : lasts[view + 1];

  const marksByMove: Record<number, Grade> = {};
  for (const [k, v] of Object.entries(game.reviews)) marksByMove[Number(k)] = v.grade;

  const mineReviews = Object.values(game.reviews);
  const accuracy = mineReviews.length ? Math.round(mineReviews.reduce((a, r) => a + moveAccuracy(r.drop), 0) / mineReviews.length) : null;

  const youName = game.you === 'w' ? 'White' : 'Black';
  const turnText = over ? null : busy === 'bot' ? `${bot.name} is thinking…` : toMove === game.you ? `Your move (${youName})` : `${bot.name}’s move`;

  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="flex items-center justify-between gap-2">
        <BackLink />
        {!over && (
          <span className="text-muted-foreground text-sm font-semibold" aria-live="polite">
            {turnText}
          </span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,560px)_1fr] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-3">
          <PlayerBar bot={bot} label={`${bot.name} · ${bot.strength}`} thinking={busy === 'bot'} />
          <Board
            fen={boardFen}
            orientation={game.you}
            canMove={viewing || over || busy ? null : game.you}
            lastMove={boardLast}
            arrows={arrows}
            marks={marks}
            onMove={onMove}
            premoveAs={viewing || over ? undefined : game.you}
            label="Gambit Grove board"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">You · {youName}</span>
            {latest && !over && !viewing && <span className="text-muted-foreground text-sm">{scoreWords(latest.score)}</span>}
          </div>
          {viewing ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setView((v) => (v !== null && v > 0 ? v - 1 : v))} disabled={view === 0}>
                Earlier
              </Button>
              <Button variant="outline" onClick={() => setView((v) => (v !== null && v < game.moves.length - 1 ? v + 1 : v))} disabled={view === game.moves.length - 1}>
                Later
              </Button>
              <Button onClick={() => setView(null)}>
                <X /> Back to the game
              </Button>
            </div>
          ) : (
            !over && (
              <div className="grid grid-cols-3 gap-2">
                <Button variant="outline" onClick={askHint} disabled={!!busy || toMove !== game.you}>
                  <Lightbulb /> {hint && hint.step < 3 ? 'More' : 'Hint'}
                </Button>
                <Button variant="outline" onClick={askPlan} disabled={!!busy || toMove !== game.you}>
                  <ListChecks /> Plan
                </Button>
                <Button variant="outline" onClick={takeBack} disabled={!!busy || myLast < 0}>
                  <Undo2 /> Undo
                </Button>
              </div>
            )
          )}
        </div>

        <div className="flex flex-col gap-4">
          {over ? (
            <Result bot={bot} game={game} accuracy={accuracy} onView={(i) => setView(i)} onRematch={() => onRematch(game.you === 'w' ? 'b' : 'w')} onNew={onNew} />
          ) : viewing ? (
            <ViewPanel bot={bot} index={view!} san={sans[view!]!} review={viewReview} mine={isMine(view!)} />
          ) : (
            <CoachPanel
              bot={bot}
              busy={busy}
              review={showLatest ? latest : undefined}
              hint={hint}
              plan={plan}
              note={note}
              coachOff={settings.coach === 'off'}
              moveCount={game.moves.length}
              onLook={() => myLast >= 0 && setView(myLast)}
            />
          )}

          <section className="gambit-card flex flex-col gap-2 rounded-2xl p-4" aria-label="Moves">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Moves</h3>
              {game.moves.length > 0 && <span className="text-muted-foreground text-xs">Tap a move to look back</span>}
            </div>
            <div className="max-h-64 overflow-y-auto lg:max-h-80">
              <MoveList sans={sans} startPly={startsWhite ? 0 : 1} marks={marksByMove} current={view} onPick={(i) => setView(i)} />
            </div>
          </section>

          {!over && !viewing && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant={sureResign ? 'destructive' : 'ghost'}
                onClick={() => {
                  if (!sureResign) {
                    setSureResign(true);
                    setTimeout(() => setSureResign(false), 4000);
                    return;
                  }
                  setSureResign(false);
                  finish('loss', 'You resigned');
                }}
                disabled={!!busy}
              >
                <Flag /> {sureResign ? 'Tap again to resign' : 'Resign'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </Container>
  );
}

function PlayerBar({ bot, label, thinking }: { bot: Bot; label: string; thinking: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <BotFace bot={bot} className="size-9" />
      <span className="font-semibold">{label}</span>
      {thinking && <ThinkingDots label={`${bot.name} is thinking`} />}
    </div>
  );
}

function CoachPanel({
  bot,
  busy,
  review,
  hint,
  plan,
  note,
  coachOff,
  moveCount,
  onLook,
}: {
  bot: Bot;
  busy: Busy;
  review?: MoveReview;
  hint: { hint: Hint; step: number } | null;
  plan: string[] | null;
  note: string | null;
  coachOff: boolean;
  moveCount: number;
  onLook(): void;
}) {
  if (busy === 'review' || busy === 'hint' || busy === 'plan')
    return (
      <section className="gambit-card rounded-2xl p-4" aria-label="Coach">
        <Speech bot={bot} busy>
          {''}
        </Speech>
      </section>
    );
  let body: React.ReactNode;
  if (hint) {
    body = (
      <div className="flex flex-col gap-1">
        <span className="text-sm font-bold text-[var(--gg-accent-ink)]">Hint {hint.step} of 3</span>
        <span>{hint.step === 1 ? hint.hint.nudge : hint.step === 2 ? `${hint.hint.nudge} Look at the lit-up piece.` : `${hint.hint.nudge} Try ${hint.hint.san}: the arrow shows it.`}</span>
      </div>
    );
  } else if (plan) {
    body = (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-[var(--gg-accent-ink)]">What’s the plan?</span>
        <ul className="flex list-disc flex-col gap-1 pl-4">
          {plan.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    );
  } else if (note) body = note;
  else if (review) {
    const bad = GRADE_INFO[review.grade].tone !== 'good';
    body = (
      <div className="flex flex-col gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-bold">{review.san}</span>
          <GradeChip grade={review.grade} />
        </span>
        <span>{review.why}</span>
        {review.better && <span className="font-medium">{review.better}</span>}
        {review.tip && <span className="text-muted-foreground text-sm">Tip: {review.tip}</span>}
        {bad && review.best !== review.uci && (
          <Button size="sm" variant="outline" className="self-start" onClick={onLook}>
            <Eye /> Show me
          </Button>
        )}
      </div>
    );
  } else if (moveCount === 0) body = bot.hello;
  else if (coachOff) body = 'Coach is quiet this game. Hint and Plan still work.';
  else body = 'Your move. Take your time.';
  return (
    <section className="gambit-card rounded-2xl p-4" aria-label="Coach">
      <Speech bot={bot}>{body}</Speech>
    </section>
  );
}

function ViewPanel({ bot, index, san, review, mine }: { bot: Bot; index: number; san: string; review?: MoveReview; mine: boolean }) {
  const moveNo = Math.floor(index / 2) + 1;
  return (
    <section className="gambit-card flex flex-col gap-2 rounded-2xl p-4" aria-label="Looking back">
      <span className="text-sm font-bold text-[var(--gg-accent-ink)]">
        Move {moveNo}: {san}
      </span>
      {review ? (
        <Speech bot={bot}>
          <div className="flex flex-col gap-2">
            <GradeChip grade={review.grade} className="self-start" />
            <span>{review.why}</span>
            {review.better && <span className="font-medium">{review.better}</span>}
            {review.best !== review.uci && (
              <span className="text-muted-foreground text-sm">The green arrow is {review.bestSan}. The red one is what was played.</span>
            )}
          </div>
        </Speech>
      ) : (
        <p className="text-muted-foreground text-sm">{mine ? 'The coach didn’t look at this one.' : `${bot.name}’s move.`}</p>
      )}
    </section>
  );
}

function Result({
  bot,
  game,
  accuracy,
  onView,
  onRematch,
  onNew,
}: {
  bot: Bot;
  game: SavedGame;
  accuracy: number | null;
  onView(i: number): void;
  onRematch(): void;
  onNew(): void;
}) {
  const title = game.result === 'win' ? 'You won!' : game.result === 'loss' ? `${bot.name} won` : 'A draw';
  const line = game.result === 'win' ? bot.lose : game.result === 'loss' ? bot.win : 'Evenly matched. Well played.';
  const counts: Partial<Record<Grade, number>> = {};
  for (const r of Object.values(game.reviews)) counts[r.grade] = (counts[r.grade] ?? 0) + 1;
  const key = Object.entries(game.reviews)
    .filter(([, r]) => r.grade === 'mistake' || r.grade === 'blunder')
    .map(([k, r]) => ({ i: Number(k), r }))
    .sort((a, b) => a.i - b.i);
  return (
    <section className={cn('gambit-card gambit-pop flex flex-col gap-3 rounded-2xl p-4', game.result === 'win' && 'gambit-win')} aria-label="Game over">
      <div>
        <h3 className="text-2xl font-bold">{title}</h3>
        <p className="text-muted-foreground text-sm">{game.reason}</p>
      </div>
      <Speech bot={bot}>{line}</Speech>
      {accuracy !== null && (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <span className="font-semibold">Your accuracy</span>
            <span className="text-2xl font-bold tabular-nums">{accuracy}%</span>
          </div>
          <div className="bg-muted h-2 overflow-hidden rounded-full">
            <div className="gambit-meter h-full rounded-full" style={{ width: `${accuracy}%` }} />
          </div>
          <ul className="flex flex-wrap gap-1.5">
            {(['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'] as Grade[]).map((g) =>
              counts[g] ? (
                <li key={g} className="flex items-center gap-1">
                  <GradeChip grade={g} className="text-xs" />
                  <span className="text-sm font-semibold tabular-nums">×{counts[g]}</span>
                </li>
              ) : null,
            )}
          </ul>
        </div>
      )}
      {key.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="font-semibold">Key moments</span>
          <ul className="flex flex-col gap-1">
            {key.slice(0, 5).map(({ i, r }) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => onView(i)}
                  className="hover:bg-muted focus-visible:ring-ring flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left focus-visible:ring-2 focus-visible:outline-none"
                >
                  <span className="text-muted-foreground w-10 shrink-0 text-sm tabular-nums">{Math.floor(i / 2) + 1}.</span>
                  <span className="font-semibold">{r.san}</span>
                  <GradeChip grade={r.grade} className="text-xs" />
                  <span className="text-muted-foreground ml-auto truncate text-sm">better {r.bestSan}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={onRematch} autoFocus>
          <RotateCcw /> Play again
        </Button>
        <Button variant="outline" onClick={onNew}>
          New game settings
        </Button>
        <Button variant="ghost" onClick={() => navigate('/gambit')}>
          Other coaches
        </Button>
      </div>
    </section>
  );
}
