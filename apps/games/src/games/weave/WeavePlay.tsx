/**
 * A Spellweave level (/weave/<n>): the goals, moves and score above the board, the board,
 * and what a move sets off played over it. The rules are in shared/weave.ts; a move
 * resolves there at once, and this plays its stages back (`frames`) one after another,
 * taking no input until they're done: the swap, each clear (gems popping, charged gems
 * forming, spells going off, the score and goals counting), the falls (each piece taking
 * as long as its drop is far, landing with a little bounce), relics collected, the hex
 * rising, and at the end the surge and the stars.
 *
 * Swap by swiping a gem toward its neighbor, or by tapping one and then the other. On a
 * keyboard, the arrows move a cursor, Enter or Space picks up the gem under it, and an
 * arrow then swaps it that way. After a while without a move, a hint glows.
 */
import { Button, Container, cn } from '@webecke/ui';
import { ArrowLeft, Map as MapIcon, Play, RotateCcw, Star } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { newSeed } from '../../../shared/arcade';
import { COLS, KIND_NAMES, ROWS, adjacent, at, canSwap, colOf, findMove, playsOut, rowOf, startLevel, swap, type Blast, type Frame, type Grid, type Level, type Piece, type WeaveState } from '../../../shared/weave';
import { chapterAt } from '../../../shared/weave-levels';
import { FullScreenButton, Fit, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { Link, navigate } from '../../router';
import { keyDirection } from '../arcade/Arcade';
import { haptic } from '../waddle/haptics';
import { GEM_COLORS, GemArt, GlyphArt, PieceArt, RelicArt } from './Art';
import { GoalChip, WeaveHowTo, goalText, levelSentence } from './parts';
import { bestOn, loadProgress, markJustOpened, recordWin } from './progress';
import { trackPlay } from '../../plays';

/** Quiet this long and a hint glows. */
const HINT_MS = 6000;
/** How long a piece takes to drop `rows` rows: quick for a step, longer for a long fall. */
const dropMs = (rows: number) => Math.round(90 + 140 * Math.sqrt(Math.max(0.5, rows)));
const SWAP_MS = 190;

/** What the board shows: the frame being played, or the level as it stands. */
interface View {
  grid: Grid;
  glyph: number[];
  score: number;
  goals: number[];
  moves: number;
  untilRise: number;
  /** New pieces this frame, and the row each comes in from (off the board). */
  enter: Map<number, number>;
  /** Charged gems a match just made. */
  born: Set<number>;
  /** How long each piece takes to get where it's going this frame. */
  dur: Map<number, number>;
  /** Falling (ends with a little bounce) or not. */
  falling: boolean;
}

/** Something drawn over the board for a moment. */
type Effect =
  | { id: number; kind: 'pop'; piece: Piece; at: number }
  | { id: number; kind: 'crack'; at: number }
  | { id: number; kind: 'gather'; from: number; to: number; color: number }
  | { id: number; kind: 'beam'; dir: 'h' | 'v'; at: number; color: string }
  | { id: number; kind: 'nova'; at: number; size: number; color: string }
  | { id: number; kind: 'bolts'; at: number; targets: number[]; color: string }
  | { id: number; kind: 'wisp'; from: number; to: number }
  | { id: number; kind: 'glyph'; at: number }
  | { id: number; kind: 'relic'; at: number }
  | { id: number; kind: 'spark'; at: number }
  | { id: number; kind: 'points'; text: string; x: number; y: number }
  | { id: number; kind: 'word'; text: string; sub?: string }
  | { id: number; kind: 'flash'; color: string };

/** An effect before it has an id. */
type NewEffect = Effect extends infer E ? (E extends Effect ? Omit<E, 'id'> : never) : never;

/** Cascades this deep get a word. */
const WORDS = ['Nice!', 'Brilliant!', 'Spellbound!', 'Mythic!'];
const GOLD = '#f2c14e';

const blank = (): Pick<View, 'enter' | 'born' | 'dur' | 'falling'> => ({ enter: new Map(), born: new Set(), dur: new Map(), falling: false });
const viewOf = (s: WeaveState): View => ({ grid: s.grid, glyph: s.glyph, score: s.score, goals: s.goals.map((g) => g.left), moves: s.movesLeft, untilRise: s.untilRise, ...blank() });

const cellVars = (i: number, extra?: Record<string, string>) => ({ '--x': `${colOf(i) * 100}%`, '--y': `${rowOf(i) * 100}%`, ...extra }) as CSSProperties;
/** A cell's center, as a share of the board. */
const centerX = (i: number) => ((colOf(i) + 0.5) * 100) / COLS;
const centerY = (i: number) => ((rowOf(i) + 0.5) * 100) / ROWS;

/** How each piece moves from `before` to `after`, and how long the longest move takes. */
function motion(before: Grid, after: Grid, kind: Frame['kind']): { enter: Map<number, number>; dur: Map<number, number>; longest: number } {
  const was = new Map<number, number>();
  before.forEach((p, i) => p && was.set(p.id, i));
  const enter = new Map<number, number>();
  const dur = new Map<number, number>();
  let longest = 0;
  for (let c = 0; c < COLS; c++) {
    const fresh: [number, number][] = [];
    for (let r = 0; r < ROWS; r++) {
      const p = after[at(r, c)];
      if (!p) continue;
      const from = was.get(p.id);
      if (from === undefined) {
        fresh.push([p.id, r]);
        continue;
      }
      const rows = Math.abs(rowOf(from) - r) + Math.abs(colOf(from) - c);
      if (!rows) continue;
      const ms = kind === 'fall' ? dropMs(rows) : kind === 'shuffle' ? 520 : kind === 'rise' ? 380 : SWAP_MS;
      dur.set(p.id, ms);
      longest = Math.max(longest, ms);
    }
    if (kind !== 'fall' && kind !== 'rise') continue;
    // From above, a column's new pieces stack up over the board in the same order; from
    // below (the hex rising), they come up from under it.
    for (const [id, r] of fresh) {
      const from = kind === 'fall' ? r - fresh.length : r + 1;
      enter.set(id, from);
      const ms = kind === 'fall' ? dropMs(r - from) : 380;
      dur.set(id, ms);
      longest = Math.max(longest, ms);
    }
  }
  return { enter, dur, longest };
}

const color = (p: Piece | null | undefined) => (p?.kind === 'gem' ? GEM_COLORS[p.color]!.fill : GOLD);

/** The page: the level and how to play beside it, or filling the screen. */
export function WeavePlay({ n, level }: { n: number; level: Level }) {
  const play = useFullScreenPlay();
  const [round, setRound] = useState(0);
  const chapter = chapterAt(n);
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href="/weave" aria-label="Back to the map" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">
          Level {n} <span className="text-muted-foreground text-base font-normal">· {chapter.name}</span>
        </h2>
        <FullScreenButton play={play} className="shrink-0" />
      </div>
      <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] md:items-start">
        <PlayFrame
          play={play}
          bar={
            <>
              <FullScreenButton play={play} className="-ml-2 shrink-0" />
              <span className="min-w-0 flex-1 truncate font-bold">Spellweave · Level {n}</span>
            </>
          }
          className={play.on ? '[&>*]:mx-auto [&>*]:w-full [&>*]:max-w-xl' : undefined}
        >
          <Game key={`${n}:${round}`} n={n} level={level} onAgain={() => setRound((r) => r + 1)} />
        </PlayFrame>
        <div className="flex flex-col gap-6">
          <section className="bg-card flex flex-col gap-2 rounded-2xl border p-4 shadow-sm" aria-label="This level">
            <h3 className="font-bold">Level {n}</h3>
            <p className="text-muted-foreground text-sm">{levelSentence(level)}</p>
            <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
              <Star className="size-4 fill-[#f2c14e] text-[#b07800]" aria-hidden />
              Two stars at <b className="text-foreground">{level.stars[1].toLocaleString()}</b>, three at <b className="text-foreground">{level.stars[2].toLocaleString()}</b>
            </p>
          </section>
          <section className="flex flex-col gap-2" aria-label="How to play">
            <h3 className="text-lg font-bold">How to play</h3>
            <WeaveHowTo />
          </section>
        </div>
      </div>
    </Container>
  );
}

/** How a level ended. */
type Over = { won: true; stars: number; score: number; newBest: boolean; best: number } | { won: false; lostTo: 'moves' | 'hex'; goals: number[] };

function Game({ n, level, onAgain }: { n: number; level: Level; onAgain: () => void }) {
  const sim = useRef<WeaveState>(startLevel(level, newSeed()));
  const [view, setView] = useState<View>(() => viewOf(sim.current));
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [cursor, setCursor] = useState(at(ROWS - 3, 3));
  const [keyboard, setKeyboard] = useState(false);
  const [effects, setEffects] = useState<Effect[]>([]);
  const [hint, setHint] = useState<[number, number] | null>(null);
  const [nudge, setNudge] = useState<{ a: number; b: number } | null>(null);
  const [shake, setShake] = useState(0);
  const [over, setOver] = useState<Over | null>(null);
  const [intro, setIntro] = useState(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const nextFx = useRef(1);
  const swipe = useRef<{ id: number; cell: number; x: number; y: number; moved: boolean } | null>(null);
  const s = sim.current;
  const goals = s.goals.map((g) => g.goal);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => {
    later(1800, () => setIntro(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function addFx(list: NewEffect[], ms: number) {
    if (!list.length) return;
    const made = list.map((e) => ({ ...e, id: nextFx.current++ }) as Effect);
    setEffects((fx) => [...fx, ...made]);
    later(ms, () => setEffects((fx) => fx.filter((e) => !made.includes(e))));
  }

  function bigShake() {
    setShake((k) => k + 1);
  }

  /** What a clear draws: pops, cracks, charged gems gathering, the spells, the points. */
  function clearFx(f: Extract<Frame, { kind: 'clear' }>, before: Grid) {
    const fx: NewEffect[] = [];
    const madeAt = new Set(f.made.map((m) => m.at));
    for (const h of f.hits) {
      if (!h.broke) fx.push({ kind: 'crack', at: h.at });
      else if (!madeAt.has(h.at) || h.piece.kind !== 'gem') fx.push({ kind: 'pop', piece: h.piece, at: h.at });
    }
    for (const m of f.made) {
      const hitColor = (i: number) => {
        const p = f.hits.find((h) => h.at === i)?.piece;
        return p?.kind === 'gem' ? p.color : m.piece.kind === 'gem' ? m.piece.color : 0;
      };
      for (const c of m.from) if (c !== m.at) fx.push({ kind: 'gather', from: c, to: m.at, color: hitColor(c) });
    }
    for (const b of f.blasts) fx.push(...blastFx(b, before));
    for (const c of f.faded) fx.push({ kind: 'glyph', at: c });
    if (f.points > 0 && f.hits.length) {
      const x = f.hits.reduce((a, h) => a + centerX(h.at), 0) / f.hits.length;
      const y = f.hits.reduce((a, h) => a + centerY(h.at), 0) / f.hits.length;
      fx.push({ kind: 'points', text: `+${f.points.toLocaleString()}`, x, y });
    }
    if (f.chain >= 3) fx.push({ kind: 'word', text: WORDS[Math.min(WORDS.length - 1, f.chain - 3)]! });
    addFx(fx, 900);
    const big = f.blasts.some((b) => b.kind === 'all' || b.kind === 'storm' || (b.kind === 'nova' && (b.size ?? 1) > 1)) || f.hits.length >= 14;
    if (big) bigShake();
    haptic(big ? 'buzz' : 'tick');
  }

  /** Plays a move's frames, one after another. */
  function playFrames(frames: Frame[]) {
    setBusy(true);
    setHint(null);
    let prev = view.grid;
    let wait = 0;
    let moves = view.moves;
    // A score level goes on after its score is reached, so say so when it is.
    const scoreAt = playsOut(sim.current) ? sim.current.goals.findIndex((g) => g.goal.kind === 'score') : -1;
    const scoreBefore = scoreAt >= 0 ? (view.goals[scoreAt] ?? 0) : 0;
    let scoreLeft = scoreBefore;
    for (const f of frames) {
      const before = prev;
      let ms = 0;
      if (f.kind === 'won' || f.kind === 'end') {
        if (f.kind === 'won')
          later(wait, () => {
            addFx([{ kind: 'word', text: 'Woven!', sub: moves > 0 ? `${moves} ${moves === 1 ? 'move' : 'moves'} left: bonus!` : undefined }], 1400);
            haptic('celebrate');
          });
        wait += f.kind === 'won' ? 1000 : 0;
        continue;
      }
      const m = motion(before, f.grid, f.kind);
      if (f.kind === 'swap') moves -= 1;
      const movesNow = moves;
      if (scoreAt >= 0 && (f.kind === 'clear' || f.kind === 'collect')) scoreLeft = f.goals[scoreAt] ?? scoreLeft;
      later(wait, () => {
        const next: Partial<View> = { grid: f.grid, ...blank(), enter: m.enter, dur: m.dur, falling: f.kind === 'fall', moves: movesNow };
        if (f.kind === 'clear') {
          clearFx(f, before);
          Object.assign(next, { glyph: f.glyph, score: f.score, goals: f.goals, born: new Set(f.made.map((x) => x.piece.id)) });
        }
        if (f.kind === 'collect') {
          addFx(
            [
              ...f.cells.map((c) => ({ kind: 'relic', at: c }) as const),
              ...f.cells.map((c) => ({ kind: 'points', text: `+${f.points / f.cells.length}`, x: centerX(c), y: centerY(c) - 8 }) as const),
            ],
            1000,
          );
          Object.assign(next, { score: f.score, goals: f.goals });
          haptic('celebrate');
        }
        if (f.kind === 'charge') addFx(f.cells.map((c) => ({ kind: 'spark', at: c }) as const), 600);
        if (f.kind === 'surge') {
          addFx(f.cells.map((c) => ({ kind: 'spark', at: c }) as const), 600);
          Object.assign(next, { score: f.score, moves: 0 });
        }
        if (f.kind === 'shuffle') addFx([{ kind: 'word', text: 'Shuffle!' }], 900);
        if (f.kind === 'rise') {
          Object.assign(next, { glyph: f.glyph });
          if (f.broke) {
            addFx([{ kind: 'flash', color: '#e5484d' }, { kind: 'word', text: 'The hex broke through!' }], 1200);
            haptic('buzz');
            bigShake();
          }
        }
        setView((v) => ({ ...v, ...next }));
      });
      if (f.kind === 'clear') ms = f.blasts.length ? 430 : f.made.length ? 380 : 320;
      else if (f.kind === 'collect') ms = 480;
      else if (f.kind === 'charge' || f.kind === 'surge') ms = 520;
      else if (f.kind === 'shuffle') ms = 600;
      else ms = Math.max(f.kind === 'swap' ? SWAP_MS : 120, m.longest) + 30;
      prev = f.grid;
      wait += ms;
    }
    const reached = scoreAt >= 0 && scoreBefore > 0 && scoreLeft <= 0 && sim.current.phase === 'play';
    later(wait, () => {
      setView(viewOf(sim.current));
      setBusy(false);
      if (reached) {
        const left = sim.current.movesLeft;
        addFx([{ kind: 'word', text: 'Score reached!', sub: `${left} ${left === 1 ? 'move' : 'moves'} left to score more` }], 1600);
        haptic('celebrate');
      }
      finish();
    });
  }

  /** The level's over: keep a win, and show how it went. */
  function finish() {
    const st = sim.current;
    if (st.phase === 'won') {
      const best = bestOn(loadProgress(), n);
      const result = recordWin(n, st.earned, st.score);
      if (result.first) markJustOpened(n + 1);
      setOver({ won: true, stars: st.earned, score: st.score, newBest: result.newBest && best > 0, best: Math.max(best, st.score) });
    } else if (st.phase === 'lost') {
      setOver({ won: false, lostTo: st.lostTo ?? 'moves', goals: st.goals.map((g) => g.left) });
      haptic('buzz');
    }
  }

  function trySwap(a: number, b: number) {
    if (busy || s.phase !== 'play' || over) return;
    setPicked(null);
    setIntro(false);
    const pa = view.grid[a];
    const pb = view.grid[b];
    if (!adjacent(a, b) || !pa || !pb) return;
    if (!canSwap(s.grid, a, b)) {
      // Not a move: the two swap places and come back.
      if ((pa.kind === 'gem' || pa.kind === 'storm') && (pb.kind === 'gem' || pb.kind === 'storm')) {
        setNudge({ a, b });
        later(380, () => setNudge(null));
      }
      return;
    }
    // The first real swap starts the go; Try again and the next level start a new one.
    if (s.moves === 0) trackPlay('weave');
    swap(s, a, b);
    playFrames(s.frames);
  }

  // A hint, after a while with nothing happening.
  useEffect(() => {
    if (busy || s.phase !== 'play' || hint || over) return;
    const t = setTimeout(() => setHint(findMove(s.grid)), HINT_MS);
    return () => clearTimeout(t);
  }, [busy, view, picked, hint, s, over]);

  function cellAt(e: PointerEvent<HTMLDivElement>): number {
    const box = e.currentTarget.getBoundingClientRect();
    const c = Math.min(COLS - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * COLS)));
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor(((e.clientY - box.top) / box.height) * ROWS)));
    return at(r, c);
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (busy || s.phase !== 'play' || swipe.current) return;
    setKeyboard(false);
    swipe.current = { id: e.pointerId, cell: cellAt(e), x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const sw = swipe.current;
    if (!sw || sw.id !== e.pointerId || sw.moved) return;
    const size = e.currentTarget.getBoundingClientRect().width / COLS;
    const dx = e.clientX - sw.x;
    const dy = e.clientY - sw.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < size * 0.3) return;
    sw.moved = true;
    const r = rowOf(sw.cell);
    const c = colOf(sw.cell);
    const [tr, tc] = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c];
    if (tr >= 0 && tr < ROWS && tc >= 0 && tc < COLS) trySwap(sw.cell, at(tr, tc));
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    const sw = swipe.current;
    if (!sw || sw.id !== e.pointerId) return;
    swipe.current = null;
    if (sw.moved || e.type === 'pointercancel') return;
    tap(sw.cell);
  }

  const movable = (i: number) => view.grid[i]?.kind === 'gem' || view.grid[i]?.kind === 'storm';

  /** A tap (or Enter) on a cell: pick it up, put it down, or swap with the one picked. */
  function tap(cell: number) {
    if (busy || s.phase !== 'play') return;
    setCursor(cell);
    if (picked !== null && adjacent(picked, cell)) return trySwap(picked, cell);
    if (picked === cell || !movable(cell)) return setPicked(null);
    setPicked(cell);
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const dir = keyDirection(e.key);
    if (dir !== null) {
      e.preventDefault();
      setKeyboard(true);
      const r = rowOf(cursor) + [-1, 0, 1, 0][dir]!;
      const c = colOf(cursor) + [0, 1, 0, -1][dir]!;
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
      setCursor(at(r, c));
      if (picked !== null) trySwap(picked, at(r, c));
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setKeyboard(true);
      tap(cursor);
    }
    if (e.key === 'Escape') setPicked(null);
  }

  const danger = s.phase === 'play' && !!s.rise && view.untilRise <= 1 && view.grid.slice(0, COLS).some((p) => p?.kind === 'hex');

  return (
    <>
      <Hud level={level} view={view} goals={goals} rising={!!s.rise} />
      <Fit ratio={COLS / ROWS} reserve="15rem" minWidth="16rem">
        <div key={shake} className={cn('size-full', shake > 0 && 'weave-shake')}>
          <div
            role="application"
            aria-roledescription="game board"
            aria-label={`Spellweave board. ${keyboard || picked !== null ? describe(view.grid, view.glyph, cursor, picked) : 'Swipe a gem to swap it with its neighbor, or use the arrow keys and Enter.'}`}
            tabIndex={0}
            onKeyDown={onKey}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className="weave-board focus-visible:ring-ring relative size-full touch-none rounded-2xl select-none focus-visible:ring-2 focus-visible:outline-none"
          >
            {s.open.map((open, i) =>
              open ? (
                <div key={`t${i}`} className={cn('weave-tile', (rowOf(i) + colOf(i)) % 2 && 'weave-tile-alt')} style={cellVars(i)} aria-hidden>
                  {view.glyph[i]! > 0 && <GlyphArt layers={view.glyph[i]!} className="size-full" />}
                </div>
              ) : null,
            )}
            {danger && <div className="weave-danger pointer-events-none absolute inset-x-0 top-0 h-[11.11%] rounded-t-2xl" aria-hidden />}
            {view.grid.map((p, i) => {
              if (!p) return null;
              const from = view.enter.get(p.id);
              const dur = view.dur.get(p.id);
              const isNudged = nudge && (nudge.a === i || nudge.b === i);
              const toward = isNudged ? (nudge.a === i ? nudge.b : nudge.a) : -1;
              return (
                <div
                  key={p.id}
                  className={cn('weave-piece', view.falling && 'weave-falling', from !== undefined && 'weave-enter', isNudged && 'weave-nudge', hint && (hint[0] === i || hint[1] === i) && 'weave-hint')}
                  style={cellVars(i, {
                    ...(dur ? { '--dur': `${dur}ms` } : {}),
                    ...(from !== undefined ? { '--from': `${from * 100}%` } : {}),
                    ...(isNudged ? { '--nx': `${(colOf(toward) - colOf(i)) * 100}%`, '--ny': `${(rowOf(toward) - rowOf(i)) * 100}%` } : {}),
                  })}
                >
                  <div className={cn('weave-inner', picked === i && 'weave-picked', view.born.has(p.id) && 'weave-born', (p.kind === 'storm' || (p.kind === 'gem' && p.power)) && 'weave-charged')}>
                    <PieceArt piece={p} className="size-full" />
                  </div>
                </div>
              );
            })}
            {keyboard && <div className="weave-cursor pointer-events-none" style={cellVars(cursor)} aria-hidden />}
            {effects.map((e) => (
              <EffectView key={e.id} e={e} />
            ))}
            {intro && !over && (
              <div className="weave-intro pointer-events-none absolute inset-x-3 top-1/3 flex flex-col items-center gap-1 rounded-2xl bg-[#05101a]/75 px-3 py-3 text-center text-white backdrop-blur-[2px]" aria-hidden>
                <span className="text-2xl font-extrabold">Level {n}</span>
                <span className="text-sm text-white/85">{levelSentence(level)}</span>
              </div>
            )}
          </div>
          {over && (over.won ? <Won n={n} over={over} onAgain={onAgain} /> : <Lost over={over} goals={goals} onAgain={onAgain} />)}
        </div>
      </Fit>
    </>
  );
}

/** What a spell draws. */
function blastFx(b: Blast, grid: Grid): NewEffect[] {
  const c = color(grid[b.at]);
  switch (b.kind) {
    case 'row':
      return [{ kind: 'beam', dir: 'h', at: b.at, color: c }];
    case 'col':
      return [{ kind: 'beam', dir: 'v', at: b.at, color: c }];
    case 'nova':
      return [{ kind: 'nova', at: b.at, size: b.size ?? 1, color: c }];
    case 'storm':
      return [{ kind: 'bolts', at: b.at, targets: b.targets, color: GEM_COLORS[b.color]!.fill }];
    case 'wisp':
      return [{ kind: 'wisp', from: b.at, to: b.to }];
    case 'all':
      return [{ kind: 'flash', color: '#fff4c2' }, { kind: 'nova', at: b.at, size: 4, color: GOLD }];
    case 'self':
      return [];
  }
}

function EffectView({ e }: { e: Effect }) {
  switch (e.kind) {
    case 'pop':
      return (
        <div className="weave-piece weave-pop pointer-events-none" style={cellVars(e.at)} aria-hidden>
          <div className="weave-inner">
            <PieceArt piece={e.piece} className="size-full" />
          </div>
          {e.piece.kind === 'gem' &&
            [0, 1, 2, 3, 4, 5].map((k) => {
              const a = (k / 6) * Math.PI * 2 + e.at;
              return <span key={k} className="weave-spark" style={{ '--sx': `${Math.cos(a) * 130}%`, '--sy': `${Math.sin(a) * 130}%`, '--c': color(e.piece) } as CSSProperties} />;
            })}
        </div>
      );
    case 'crack':
      return <div className="weave-piece weave-crack pointer-events-none" style={cellVars(e.at)} aria-hidden />;
    case 'gather':
      return (
        <div className="weave-piece weave-gather pointer-events-none" style={{ '--x': `${colOf(e.from) * 100}%`, '--y': `${rowOf(e.from) * 100}%`, '--tx': `${colOf(e.to) * 100}%`, '--ty': `${rowOf(e.to) * 100}%` } as CSSProperties} aria-hidden>
          <div className="weave-inner">
            <GemArt color={e.color} className="size-full" />
          </div>
        </div>
      );
    case 'beam':
      return (
        <div
          className={cn('weave-beam pointer-events-none absolute', e.dir === 'h' ? 'inset-x-0 h-[11.11%]' : 'inset-y-0 w-[14.2857%]')}
          style={{
            ...(e.dir === 'h' ? { top: `${(rowOf(e.at) * 100) / ROWS}%`, transformOrigin: `${centerX(e.at)}% 50%` } : { left: `${(colOf(e.at) * 100) / COLS}%`, transformOrigin: `50% ${centerY(e.at)}%` }),
            ['--beam' as string]: e.color,
            animationName: e.dir === 'h' ? 'weave-beam-h' : 'weave-beam-v',
          }}
          aria-hidden
        />
      );
    case 'nova':
      return (
        <div
          className="weave-nova pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: `${centerX(e.at)}%`, top: `${centerY(e.at)}%`, width: `${((2 * e.size + 1) * 100) / COLS}%`, height: `${((2 * e.size + 1) * 100) / ROWS}%`, '--nova': e.color } as CSSProperties}
          aria-hidden
        />
      );
    case 'bolts':
      return (
        <svg viewBox={`0 0 ${COLS * 10} ${ROWS * 10}`} preserveAspectRatio="none" className="weave-bolts pointer-events-none absolute inset-0 size-full" aria-hidden>
          {e.targets.map((t, k) => {
            const x1 = colOf(e.at) * 10 + 5;
            const y1 = rowOf(e.at) * 10 + 5;
            const x2 = colOf(t) * 10 + 5;
            const y2 = rowOf(t) * 10 + 5;
            const mx = (x1 + x2) / 2 + (k % 2 ? 3 : -3);
            const my = (y1 + y2) / 2 + (k % 3) - 1;
            return <polyline key={t} points={`${x1},${y1} ${mx},${my} ${x2},${y2}`} fill="none" stroke={e.color} strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />;
          })}
          <circle cx={colOf(e.at) * 10 + 5} cy={rowOf(e.at) * 10 + 5} r="6" fill="#fff4c2" opacity="0.8" />
        </svg>
      );
    case 'wisp':
      return (
        <div className="weave-piece weave-wisp pointer-events-none" style={{ '--x': `${colOf(e.from) * 100}%`, '--y': `${rowOf(e.from) * 100}%`, '--tx': `${colOf(e.to) * 100}%`, '--ty': `${rowOf(e.to) * 100}%` } as CSSProperties} aria-hidden>
          <span className="weave-wisp-orb" />
        </div>
      );
    case 'glyph':
      return (
        <div className="weave-piece weave-glyph-fade pointer-events-none" style={cellVars(e.at)} aria-hidden>
          <GlyphArt layers={1} className="size-full" />
        </div>
      );
    case 'relic':
      return (
        <div className="weave-piece weave-relic-lift pointer-events-none" style={cellVars(e.at)} aria-hidden>
          <div className="weave-inner">
            <RelicArt className="size-full" />
          </div>
        </div>
      );
    case 'spark':
      return <div className="weave-piece weave-charge pointer-events-none" style={cellVars(e.at)} aria-hidden />;
    case 'points':
      return (
        <div className="weave-points pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-lg font-extrabold whitespace-nowrap" style={{ left: `${Math.min(85, Math.max(15, e.x))}%`, top: `${e.y}%` }} aria-hidden>
          {e.text}
        </div>
      );
    case 'word':
      return (
        <div className="pointer-events-none absolute inset-x-0 top-[38%] flex flex-col items-center" aria-hidden>
          <span className="weave-word text-4xl font-black whitespace-nowrap">{e.text}</span>
          {e.sub && <span className="weave-word-sub mt-1 text-base font-bold text-white">{e.sub}</span>}
        </div>
      );
    case 'flash':
      return <div className="weave-flash pointer-events-none absolute inset-0 rounded-2xl" style={{ '--flash': e.color } as CSSProperties} aria-hidden />;
  }
}

/** Above the board: moves left, the goals, and the score with its stars. */
function Hud({ level, view, goals, rising }: { level: Level; view: View; goals: WeaveState['goals'][number]['goal'][]; rising: boolean }) {
  const low = view.moves <= 5;
  const top = level.stars[2];
  return (
    <div className="flex items-stretch gap-2">
      <div className={cn('bg-card flex w-[4.5rem] shrink-0 flex-col items-center justify-center rounded-xl border px-1 py-1', low && 'border-[#ea580c]/60')}>
        <span key={view.moves} className={cn('weave-bump text-2xl leading-none font-black tabular-nums', low && 'text-[#c2410c] dark:text-[#fb923c]')} aria-label={`${view.moves} moves left`}>
          {view.moves}
        </span>
        <span className="text-muted-foreground text-[0.7rem] leading-tight">{rising ? (view.untilRise <= 1 ? 'rises next' : `rises in ${view.untilRise}`) : 'moves'}</span>
      </div>
      <div className="bg-card flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-3 gap-y-0.5 rounded-xl border px-2 py-1" role="group" aria-label="Goals">
        {goals.map((g, i) => (
          <GoalChip key={i} goal={g} left={view.goals[i] ?? 0} compact />
        ))}
        <span className="sr-only">{goals.map((g, i) => goalText(g, view.goals[i] ?? 0)).join(', ')}</span>
      </div>
      <div className="bg-card flex w-[6.5rem] shrink-0 flex-col justify-center gap-1 rounded-xl border px-2 py-1">
        <span className="text-right text-lg leading-none font-bold tabular-nums" aria-label={`Score ${view.score}`}>
          {view.score.toLocaleString()}
        </span>
        <div className="relative h-2 rounded-full bg-black/10 dark:bg-white/10" role="progressbar" aria-label="Toward three stars" aria-valuemin={0} aria-valuemax={top} aria-valuenow={Math.min(top, view.score)}>
          <div className="h-full rounded-full bg-[#f2c14e] transition-[width] duration-300" style={{ width: `${Math.min(100, (view.score / top) * 100)}%` }} />
          {level.stars.map((t, k) =>
            k === 0 && t <= 1 ? null : (
              <Star
                key={k}
                className={cn('absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2', view.score >= t ? 'fill-[#f2c14e] text-[#b07800]' : 'fill-current text-black/30 dark:text-white/30')}
                style={{ left: `${Math.min(96, (t / top) * 100)}%` }}
                aria-hidden
              />
            ),
          )}
        </div>
      </div>
    </div>
  );
}

/** Over the board when a level's won: its stars, one at a time, the score, and what next. */
function Won({ n, over, onAgain }: { n: number; over: Extract<Over, { won: true }>; onAgain: () => void }) {
  const next = useQuietFocus<HTMLButtonElement>(500);
  return (
    <div className="weave-sheet absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-2xl bg-[#05101a]/80 p-4 text-center backdrop-blur-[2px]" role="dialog" aria-modal="false" aria-label={`Level ${n} won, ${over.stars} of 3 stars`}>
      <p className="text-sm font-semibold tracking-widest text-white/70 uppercase">Level {n} woven</p>
      <div className="flex items-end gap-1" aria-hidden>
        {[0, 1, 2].map((k) => (
          <Star
            key={k}
            className={cn('weave-star', k === 1 ? 'size-16' : 'size-12', k < over.stars ? 'fill-[#f2c14e] text-[#b07800]' : 'fill-white/15 text-white/25')}
            style={{ animationDelay: `${300 + k * 280}ms` }}
          />
        ))}
      </div>
      <p className="text-4xl font-bold text-white tabular-nums">{over.score.toLocaleString()}</p>
      {over.newBest ? <p className="bg-highlight text-highlight-foreground rounded-full px-3 py-1 text-sm font-bold">New best!</p> : over.best > over.score && <p className="text-sm text-white/80">Your best: {over.best.toLocaleString()}</p>}
      <Button ref={next} size="lg" className="mt-1" onClick={() => navigate(`/weave/${n + 1}`)}>
        <Play className="fill-current" /> Next level
      </Button>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={onAgain}>
          <RotateCcw /> Replay
        </Button>
        <Button variant="secondary" onClick={() => navigate('/weave')}>
          <MapIcon /> Map
        </Button>
      </div>
    </div>
  );
}

/** Over the board when a level's lost: why, what was left, Try again. */
function Lost({ over, goals, onAgain }: { over: Extract<Over, { won: false }>; goals: WeaveState['goals'][number]['goal'][]; onAgain: () => void }) {
  const again = useQuietFocus<HTMLButtonElement>(500);
  return (
    <div className="weave-sheet absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-2xl bg-[#05101a]/80 p-4 text-center text-white backdrop-blur-[2px]" role="dialog" aria-modal="false" aria-label="Level lost">
      <p className="text-2xl font-bold">{over.lostTo === 'hex' ? 'The hex reached the top' : 'Out of moves'}</p>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span className="text-sm text-white/75">Still to go:</span>
        {goals.map((g, i) => (over.goals[i]! > 0 ? <GoalChip key={i} goal={g} left={over.goals[i]!} compact /> : null))}
      </div>
      <Button ref={again} size="lg" className="mt-1" onClick={onAgain}>
        <RotateCcw /> Try again
      </Button>
      <Button variant="secondary" onClick={() => navigate('/weave')}>
        <MapIcon /> Map
      </Button>
    </div>
  );
}

/** The cursor's cell, for screen readers. */
function describe(grid: Grid, glyph: number[], cursor: number, picked: number | null): string {
  const name = (i: number) => {
    const p = grid[i];
    if (!p) return 'empty';
    if (p.kind === 'storm') return 'Storm orb';
    if (p.kind === 'relic') return 'relic';
    if (p.kind === 'hex') return p.hp > 1 ? `hex stone, ${p.hp} cracks to go` : 'hex stone';
    const power = p.power === 'nova' ? ' Nova' : p.power === 'wisp' ? ' Wisp' : p.power ? ' Fire' : '';
    return `${KIND_NAMES[p.color]}${power} gem`;
  };
  const where = `row ${rowOf(cursor) + 1}, column ${colOf(cursor) + 1}`;
  const mark = glyph[cursor]! > 0 ? ', on a glyph' : '';
  return `${name(cursor)}${mark}, ${where}.${picked !== null ? ` Holding the ${name(picked)}; press an arrow to swap.` : ''}`;
}
