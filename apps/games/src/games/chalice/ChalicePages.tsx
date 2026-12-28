/**
 * Chalice's pages: the front page (/chalice), where you pick 3D, 4D or 5D chess and who
 * you play, and the game (/chalice/play): the whole board at once, with what's going on
 * beside it on a laptop and under it on a phone.
 *
 * The rules are in shared/chalice/rules.ts and the computer's play in shared/chalice/ai.ts.
 * The game is kept on the phone after every move (storage.ts).
 */
import { Button, ButtonLink, cn } from '@webecke/ui';
import { BookOpen, Bot, Flag, Maximize2, Minimize2, Play, RotateCcw, Swords, Trophy, Undo2, Users } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { bestMove } from '../../../shared/chalice/ai';
import {
  AXES,
  DIMS,
  DIM_INFO,
  GARNET,
  GOLD,
  KINDS,
  KIND_INFO,
  LEVELS,
  LEVEL_INFO,
  QUIET_LIMIT,
  attackers,
  canUndo,
  captured,
  geometry,
  inCheck,
  kindOf,
  kingOf,
  newGame,
  play,
  resign,
  sideName,
  sideOf,
  reach,
  squareName,
  targets,
  undo,
  type Game,
  type Level,
  type Side,
} from '../../../shared/chalice/rules';
import { navigate } from '../../router';
import { Panel, Segmented, TablePage } from '../../table/parts';
import { ChaliceIcon, PieceIcon } from './art';
import { Board, type Mark } from './Board';
import { LEVEL_WORDS, bestLayout, layout as layoutFor, placeOf, stepAlong, type Layout } from './layout';
import { loadGame, loadRecord, loadSetup, newId, recordGame, saveGame, saveSetup, type Setup } from './storage';
import { trackPlay } from '../../plays';

const NAME = 'Chalice';

/* ---------- The front page ---------- */

export function ChaliceHome() {
  const [setup, setSetup] = useState(loadSetup);
  const [saved] = useState(() => {
    const g = loadGame();
    return g && !g.over ? g : null;
  });
  const record = useMemo(loadRecord, []);
  const vsComputer = setup.opponent !== 'friend';

  const start = () => {
    saveSetup(setup);
    saveGame(newGame({ ...setup, id: newId() }));
    trackPlay('chalice');
    navigate('/chalice/play');
  };

  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_50%_120%,var(--highlight),transparent_70%)] p-5 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <ChaliceIcon className="size-24 shrink-0 sm:size-40" />
          <div className="flex flex-col gap-2">
            <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Chess, further out</p>
            <h1 className="font-heading text-5xl leading-none font-bold">{NAME}</h1>
            <p className="text-muted-foreground max-w-lg sm:text-lg">
              Real chess in 3, 4 or 5 dimensions: kings, queens, rooks, bishops, knights and pawns, moving by their own rules along more directions. 3D is Raumschach, the space chess first played in 1907. Checkmate the other king to win.
            </p>
          </div>
        </div>
      </section>

      {saved ? (
        <Panel title="Your game" icon={<Flag className="text-primary size-5" />}>
          <p className="text-muted-foreground">
            {DIM_INFO[saved.dims].name}, {saved.opponent === 'friend' ? 'with a friend' : `against the computer (${LEVEL_INFO[saved.opponent].name.toLowerCase()})`}, {saved.history.length} {saved.history.length === 1 ? 'move' : 'moves'} in.{' '}
            {sideName(saved.turn)} to play.
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/chalice/play" size="lg">
              <Play /> Carry on
            </ButtonLink>
          </div>
        </Panel>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="New game" icon={<Swords className="text-primary size-5" />} className="md:row-span-2">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-semibold">Dimensions</legend>
            <div className="grid grid-cols-3 gap-2">
              {DIMS.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={setup.dims === d}
                  onClick={() => setSetup({ ...setup, dims: d })}
                  className={cn(
                    'focus-visible:ring-ring flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border-2 p-3 focus-visible:ring-2 focus-visible:outline-none',
                    setup.dims === d ? 'border-primary bg-highlight' : 'hover:bg-muted bg-muted/60 border-transparent',
                  )}
                >
                  <span className="font-heading text-2xl font-bold">{DIM_INFO[d].name}</span>
                  <span className="text-muted-foreground text-xs">{geometry(d).cells} squares</span>
                </button>
              ))}
            </div>
            <p className="text-muted-foreground text-sm">{DIM_INFO[setup.dims].blurb}</p>
          </fieldset>
          <div className="flex flex-col gap-2">
            <span className="font-semibold">Play against</span>
            <Segmented
              label="Play against"
              value={vsComputer ? 'computer' : 'friend'}
              options={[
                {
                  value: 'computer',
                  label: (
                    <>
                      <Bot /> Computer
                    </>
                  ),
                },
                {
                  value: 'friend',
                  label: (
                    <>
                      <Users /> A friend
                    </>
                  ),
                },
              ]}
              onChange={(v) => setSetup({ ...setup, opponent: v === 'friend' ? 'friend' : 'normal' })}
            />
            {vsComputer ? null : <p className="text-muted-foreground text-sm">Pass this phone between you: Gold moves first.</p>}
          </div>
          {vsComputer ? (
            <>
              <div className="flex flex-col gap-2">
                <span className="font-semibold">How hard</span>
                <Segmented label="How hard" value={setup.opponent as Level} options={LEVELS.map((l) => ({ value: l, label: LEVEL_INFO[l].name }))} onChange={(opponent) => setSetup({ ...setup, opponent })} />
                <p className="text-muted-foreground text-sm">{LEVEL_INFO[setup.opponent as Level].blurb}</p>
              </div>
              <div className="flex flex-col gap-2">
                <span className="font-semibold">You play</span>
                <Segmented
                  label="You play"
                  value={setup.you}
                  options={[
                    { value: GOLD, label: 'Gold, first' },
                    { value: GARNET, label: 'Garnet, second' },
                  ]}
                  onChange={(you) => setSetup({ ...setup, you })}
                />
              </div>
            </>
          ) : null}
          <Button size="lg" className="mt-1 sm:self-start" onClick={start}>
            <Play /> {saved ? 'Start a new game' : 'Start'}
          </Button>
          {saved ? <p className="text-muted-foreground text-sm">A new game takes the place of the one you're playing.</p> : null}
        </Panel>

        <Panel title="How to play" icon={<BookOpen className="text-primary size-5" />}>
          <HowToPlay />
        </Panel>

        <Panel title="Against the computer" icon={<Trophy className="text-primary size-5" />}>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ['Won', record.won],
              ['Lost', record.lost],
              ['Drawn', record.drawn],
            ].map(([label, n]) => (
              <div key={label} className="bg-muted rounded-xl p-2">
                <dt className="text-muted-foreground text-sm">{label}</dt>
                <dd className="font-heading text-2xl font-bold">{Number(n).toLocaleString()}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </TablePage>
  );
}

function HowToPlay() {
  return (
    <div className="text-muted-foreground flex flex-col gap-3">
      <p>
        The board is drawn as small boards side by side. Inside each, <Axis i={0} /> runs across and <Axis i={1} /> down, as on a chessboard. The next directions (<Axis i={2} />, <Axis i={3} /> and <Axis i={4} />) step from one small board to the next:
        the same spot on the board beside it is one square away.
      </p>
      <ul className="flex flex-col gap-2">
        {[...KINDS].reverse().map((k) => (
          <li key={k} className="flex items-start gap-2">
            <PieceIcon kind={k} side={GOLD} className="mt-0.5 size-7" />
            <span>
              <strong className="text-foreground">{KIND_INFO[k].name}:</strong> {KIND_INFO[k].moves}
            </span>
          </li>
        ))}
      </ul>
      <p>
        Check and checkmate work as in chess: you can't leave your king where it can be taken, and a king in check that can't get out of it loses. No castling and no two-square pawn moves, as in Raumschach. It's a draw with no legal move and no check, with only
        the kings left, after 50 moves each with no capture or pawn move, or when a position comes round a third time.
      </p>
      <p className="text-sm">
        Where the rules come from: 3D is Raumschach (Ferdinand Maack, 1907), without its unicorn. 4D uses the 4×4×4×4 board of Hyperchess (Joe Joyce) and TessChess (Ben Reiniger). Nobody has written down a 5D game with real pieces, so 5D is the same rules
        one direction further.
      </p>
    </div>
  );
}

function Axis({ i }: { i: number }) {
  return (
    <strong className="rounded px-1 font-bold text-white" style={{ background: AXES[i]!.color }}>
      {AXES[i]!.name}
    </strong>
  );
}

/* ---------- The game ---------- */

export function ChalicePlay() {
  const [g] = useState(loadGame);
  useEffect(() => {
    if (!g) navigate('/chalice', true);
  }, [g]);
  if (!g) return null;
  return <PlayGame initial={g} />;
}

/** How a finished game is told. */
function endLine(g: Game): { title: string; detail: string } {
  const over = g.over!;
  const vs = g.opponent !== 'friend';
  const who = (s: Side) => (vs ? (s === g.you ? 'You' : 'The computer') : sideName(s));
  if (over.winner === 0) {
    const detail = {
      stalemate: `${who(g.turn)} had no legal move but wasn't in check: stalemate.`,
      kings: 'Only the two kings are left.',
      fifty: '50 moves each with no capture or pawn move.',
      repetition: 'The same position came round a third time.',
    }[over.why as 'stalemate' | 'kings' | 'fifty' | 'repetition'];
    return { title: 'A draw', detail: detail ?? '' };
  }
  const winner = over.winner;
  const loser = (-winner) as Side;
  const title = vs ? (winner === g.you ? 'You win!' : 'The computer wins') : `${sideName(winner)} wins!`;
  const detail = over.why === 'resigned' ? `${who(loser)} resigned.` : `Checkmate: ${vs && loser === g.you ? 'your' : `the ${sideName(loser)}`} king can't get out of check.`;
  return { title, detail };
}

function PlayGame({ initial }: { initial: Game }) {
  const [g, setG] = useState(initial);
  const [sel, setSel] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const geo = geometry(g.dims);
  const computer: Side | null = g.opponent === 'friend' ? null : ((-g.you) as Side);
  const computerTurn = computer !== null && g.turn === computer && !g.over;
  const yourTurn = !g.over && !computerTurn;

  useEffect(() => {
    saveGame(g);
    if (g.over) recordGame(g);
  }, [g]);

  // The computer's move, after a moment so you see yours land.
  useEffect(() => {
    if (!computerTurn) return;
    setThinking(true);
    const t = setTimeout(() => {
      const m = bestMove(g, g.opponent as Level);
      setThinking(false);
      if (m) setG(play(g, m));
    }, 450);
    return () => clearTimeout(t);
  }, [g, computerTurn]);

  useEffect(() => {
    if (!confirmResign) return;
    const t = setTimeout(() => setConfirmResign(false), 3500);
    return () => clearTimeout(t);
  }, [confirmResign]);

  // The box the board fits in, and the layout that gives it the biggest squares.
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 360, h: 480 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setRoom({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fit = bestLayout(g.dims, Math.max(room.w - 8, 50), Math.max(room.h - 8, 50));
  // Zoomed in, the squares fill the width (or are at least 36 pixels), and the board scrolls.
  const zoomed = useMemo(() => {
    const l = layoutFor(g.dims, room.w < 700 ? 'tall' : g.dims === 5 ? 'square' : 'wide');
    return { layout: l, cell: Math.max(36, Math.min(56, (room.w - 8) / l.width)) };
  }, [g.dims, room.w]);
  const view = zoom ? zoomed : fit;
  const small = fit.cell < 30;

  const piece = sel !== null ? g.board[sel]! : 0;
  const mine = piece !== 0 && sideOf(piece) === g.turn && yourTurn;
  const marks = useMemo(() => {
    const m = new Map<number, Mark>();
    if (sel === null || !piece) return m;
    // Your piece shows its legal moves; any other piece, everywhere it reaches.
    const to = sideOf(piece) === g.turn && !g.over ? targets(g.dims, g.board, sel) : reach(g.dims, g.board, sel);
    for (const t of to) m.set(t, g.board[t] !== 0 ? 'take' : 'move');
    return m;
  }, [g, sel, piece]);
  const lines = useMemo(() => {
    const m = new Map<number, number>();
    const at = sel ?? null;
    if (at === null) return m;
    geo.lines[at]!.forEach((cells, axis) => cells.forEach((c) => m.set(c, axis)));
    return m;
  }, [geo, sel]);

  // A king in check glows, and the pieces giving check are outlined.
  const myKing = kingOf(g.board, g.turn);
  const check = useMemo(() => (g.over && g.over.why !== 'checkmate' ? false : inCheck(g.dims, g.board, g.turn)), [g]);
  const danger = check ? [myKing] : [];
  const threats = useMemo(() => (check ? attackers(g.dims, g.board, myKing, (-g.turn) as Side) : []), [g, check, myKing]);
  const inDanger = check && !g.over;

  const tap = useCallback(
    (cell: number) => {
      setCursor(null);
      if (g.over) {
        setSel(cell === sel ? null : g.board[cell] ? cell : null);
        return;
      }
      if (sel !== null && mine && marks.has(cell)) {
        setG(play(g, { from: sel, to: cell }));
        setSel(null);
        return;
      }
      if (cell === sel) setSel(null);
      else setSel(g.board[cell] ? cell : null);
    },
    [g, sel, mine, marks],
  );

  // Keys: arrows step inside a small board; with Shift, from board to board; with Alt,
  // from block to block. Enter or Space picks or moves, Escape lets go.
  const onKey = (e: KeyboardEvent) => {
    const l = view.layout;
    const level = e.altKey ? 2 : e.shiftKey ? 1 : 0;
    const dir = { ArrowLeft: ['across', -1], ArrowRight: ['across', 1], ArrowUp: ['down', -1], ArrowDown: ['down', 1] }[e.key] as ['across' | 'down', 1 | -1] | undefined;
    const at = cursor ?? sel ?? Math.max(0, kingOf(g.board, g.turn));
    if (dir) {
      e.preventDefault();
      if (level === 2 && l.wrap) {
        // Blocks two by two: across steps to the next block, down to the block below.
        const by = dir[0] === 'across' ? 1 : l.wrap.cols;
        let c = at;
        for (let k = 0; k < by; k++) c = stepAlong(g.dims, c, l.wrap.axis, dir[1]);
        setCursor(geo.coords[c]![l.wrap.axis]! - geo.coords[at]![l.wrap.axis]! === by * dir[1] ? c : at);
        return;
      }
      const axis = (dir[0] === 'across' ? l.across : l.down)[level];
      if (axis !== undefined) setCursor(stepAlong(g.dims, at, axis, dir[1]));
      else setCursor(at);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      tap(at);
      setCursor(at);
    } else if (e.key === 'Escape') {
      setSel(null);
      setCursor(null);
    }
  };

  const restart = () => {
    const next = newGame({ dims: g.dims, opponent: g.opponent, you: g.you, id: newId() });
    saveSetup({ dims: g.dims, opponent: g.opponent, you: g.you } satisfies Setup);
    setSel(null);
    setG(next);
    trackPlay('chalice');
  };

  const status = (() => {
    if (g.over) return null;
    if (computerTurn) return thinking ? 'The computer is thinking…' : 'The computer to play';
    if (computer !== null) return inDanger ? 'Check! Move your king, block, or take the piece giving check.' : 'Your move';
    return inDanger ? `Check! ${sideName(g.turn)} to play` : `${sideName(g.turn)} to play`;
  })();

  const lost = captured(g);
  const focusName = cursor ?? sel;
  const describe =
    focusName === null
      ? ''
      : `${squareName(g.dims, focusName)}: ${g.board[focusName] ? `${sideName(sideOf(g.board[focusName]!))} ${KIND_INFO[kindOf(g.board[focusName]!)].name}` : 'empty'}`;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:flex-row lg:gap-4 lg:px-4" style={{ height: 'calc(100svh - 3.5rem - 3px - env(safe-area-inset-top))' }}>
      <div className="relative flex min-h-0 flex-1 flex-col gap-1">
        <div
          ref={box}
          tabIndex={0}
          role="application"
          aria-label={`${NAME} board, ${DIM_INFO[g.dims].name}. Arrow keys move inside a small board, Shift and arrows from board to board${g.dims === 5 ? ', Alt and arrows from block to block' : ''}. Enter picks a piece or moves it.`}
          onKeyDown={onKey}
          className={cn('focus-visible:ring-ring relative min-h-0 flex-1 rounded-2xl focus-visible:ring-2 focus-visible:outline-none', zoom ? 'overflow-auto' : 'flex items-center justify-center overflow-hidden')}
        >
          <div className={cn(zoom ? 'mx-auto w-max p-1' : 'flex size-full items-center justify-center')}>
            <Board game={g} layout={view.layout} cell={zoom ? view.cell : null} selected={sel} marks={marks} lines={lines} danger={danger} threats={threats} cursor={cursor} onCell={tap} />
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {describe}
        </p>
        <AxisKey layout={view.layout} />
      </div>

      <aside className="flex shrink-0 flex-col gap-2 lg:w-80 lg:overflow-y-auto lg:py-2">
        {g.over ? (
          <EndCard g={g} onAgain={restart} />
        ) : (
          <div className={cn('bg-card flex items-center gap-2 rounded-2xl border p-2.5', inDanger && 'border-red-500 bg-red-50 dark:bg-red-950/40')} aria-live="polite">
            <span className={cn('size-5 shrink-0 rounded-full border-2', computerTurn && thinking && 'animate-pulse')} style={{ background: g.turn === GOLD ? '#f4c84f' : '#a3213f', borderColor: g.turn === GOLD ? '#6b4708' : '#2e0612' }} aria-hidden />
            <p className="flex-1 leading-tight font-semibold">{status}</p>
          </div>
        )}

        <SelectedInfo g={g} sel={sel} mine={mine} />

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setZoom((z) => !z)} aria-pressed={zoom} className={cn(!small && !zoom && 'hidden lg:inline-flex')}>
            {zoom ? <Minimize2 /> : <Maximize2 />} {zoom ? 'Whole board' : 'Bigger squares'}
          </Button>
          <Button
            variant="outline"
            disabled={!canUndo(g) || computerTurn}
            onClick={() => {
              setSel(null);
              setG(undo(g));
            }}
          >
            <Undo2 /> Take back
          </Button>
          {g.over ? null : (
            <Button
              variant={confirmResign ? 'destructive' : 'outline'}
              disabled={computerTurn}
              onClick={() => {
                if (!confirmResign) return setConfirmResign(true);
                setConfirmResign(false);
                setG(resign(g, computer !== null ? g.you : g.turn));
              }}
            >
              <Flag /> {confirmResign ? 'Sure? Resign' : 'Resign'}
            </Button>
          )}
        </div>

        <div className="bg-card hidden flex-col gap-2 rounded-2xl border p-3 text-sm sm:flex">
          <Taken label="Gold has taken" pieces={lost.garnet} side={GARNET} />
          <Taken label="Garnet has taken" pieces={lost.gold} side={GOLD} />
          {g.quiet >= QUIET_LIMIT / 2 && !g.over ? (
            <p className="text-muted-foreground">
              {Math.ceil((QUIET_LIMIT - g.quiet) / 2)} more moves each with no capture or pawn move, and it's a draw.
            </p>
          ) : null}
          <p className="text-muted-foreground">
            Move {Math.floor(g.history.length / 2) + 1}. {DIM_INFO[g.dims].name}, {g.opponent === 'friend' ? 'with a friend' : `against the computer (${LEVEL_INFO[g.opponent].name.toLowerCase()})`}.
          </p>
        </div>
      </aside>
    </div>
  );
}

function SelectedInfo({ g, sel, mine }: { g: Game; sel: number | null; mine: boolean }) {
  const p = sel !== null ? g.board[sel]! : 0;
  if (!p)
    return (
      <p className="text-muted-foreground px-1 text-sm">
        Tap a piece to see where it can go. <span className="hidden sm:inline">Its lines light up in each direction's color.</span>
      </p>
    );
  const kind = kindOf(p);
  return (
    <div className="bg-card flex items-start gap-2 rounded-2xl border p-2.5 text-sm">
      <PieceIcon kind={kind} side={sideOf(p)} className="size-8" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-semibold">
          {sideName(sideOf(p))} {KIND_INFO[kind].name} <span className="text-muted-foreground font-normal">at {squareName(g.dims, sel!)}</span>
        </p>
        <p className="text-muted-foreground leading-snug">{KIND_INFO[kind].moves}</p>
        {mine ? (
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 leading-snug">
            <Legend dot>move</Legend>
            <Legend ring>take</Legend>
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Legend({ dot, ring, children }: { dot?: boolean; ring?: boolean; children: ReactNode }) {
  const color = 'currentColor';
  return (
    <span className="inline-flex items-center gap-1">
      <svg viewBox="0 0 10 10" className="size-3" aria-hidden>
        {ring ? <circle cx="5" cy="5" r="4" fill="none" stroke={color} strokeWidth="1.5" /> : null}
        {dot ? <circle cx="5" cy="5" r="2.5" fill={color} /> : null}
      </svg>
      {children}
    </span>
  );
}

function Taken({ label, pieces, side }: { label: string; pieces: number[]; side: Side }) {
  return (
    <div className="flex min-h-7 flex-wrap items-center gap-1">
      <span className="text-muted-foreground mr-1">{label}</span>
      {pieces.length ? pieces.sort((a, b) => b - a).map((p, i) => <PieceIcon key={i} kind={kindOf(p)} side={side} className="size-5" />) : <span className="text-muted-foreground">nothing</span>}
    </div>
  );
}

function EndCard({ g, onAgain }: { g: Game; onAgain: () => void }) {
  const { title, detail } = endLine(g);
  return (
    <div className="bg-highlight text-highlight-foreground flex flex-col gap-2 rounded-2xl border p-3" role="status">
      <p className="font-heading text-2xl font-bold">{title}</p>
      <p>{detail}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onAgain}>
          <RotateCcw /> Play again
        </Button>
        <ButtonLink href="/chalice" variant="outline">
          Change the setup
        </ButtonLink>
      </div>
    </div>
  );
}

/** Which way each direction runs on the board, in its color. */
function AxisKey({ layout: l }: { layout: Layout }) {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-1 text-xs" aria-label="Directions">
      {AXES.slice(0, l.dims).map((a, i) => {
        const p = placeOf(l, i);
        return (
          <li key={a.name} className="flex items-center gap-1">
            <span className="rounded px-1 font-bold text-white" style={{ background: a.color }}>
              {a.name}
            </span>
            <span className="text-muted-foreground">{p.dir === 'blocks' ? '→ from block to block, then the next row' : `${p.dir === 'across' ? '→' : '↓'} ${LEVEL_WORDS[p.level]}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

