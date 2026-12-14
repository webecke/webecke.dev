/**
 * Spellweave's page: the board, drawn as pieces that slide between cells, and the spells
 * going off over it. The rules are in shared/weave.ts; a move resolves there at once, and
 * this plays its stages back (`frames`) one after another, taking no input until they're
 * done.
 *
 * Swap by swiping a gem toward its neighbor, or by tapping one and then the other. On a
 * keyboard, the arrows move a cursor, Enter or Space picks up the gem under it, and an
 * arrow then swaps it that way. After a while without a move, a hint glows.
 */
import { cn } from '@webecke/ui';
import { Shield } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { newSeed } from '../../../shared/arcade';
import {
  BOONS,
  COLS,
  KIND_NAMES,
  ROWS,
  SPELL_NAMES,
  adjacent,
  at,
  canSwap,
  choose,
  colOf,
  findMove,
  need,
  newRun,
  rowOf,
  swap,
  type BoonId,
  type Frame,
  type Grid,
  type Piece,
  type Spell,
  type WeaveState,
} from '../../../shared/weave';
import { Fit } from '../../components/PlayFrame';
import { ArcadePage, BoonPick, RunOver, RunStatus, finishRun, keyDirection, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { GemArt, HexArt, SpellShape } from './Art';

/** How long each stage of a move plays, in milliseconds. */
const FRAME_MS: Record<Frame['kind'], number> = { swap: 170, clear: 300, fall: 280, rise: 380, shuffle: 520, chapter: 500 };
/** Quiet this long and a hint glows. */
const HINT_MS = 8000;

/** What the board shows: the frame being played, or the run as it stands. */
interface View {
  grid: Grid;
  score: number;
  hearts: number;
  /** New pieces this frame, and the row each comes in from (off the board). */
  enter: Map<number, number>;
}

/** Something drawn over the board for a moment. */
type Effect =
  | { id: number; kind: 'pop'; piece: Piece; at: number }
  | { id: number; kind: 'beam'; dir: 'h' | 'v'; at: number; color: string }
  | { id: number; kind: 'label'; text: string; at: number; color: string; big?: boolean }
  | { id: number; kind: 'flash'; color: string };

/** An effect before it has an id. */
type NewEffect = Effect extends infer E ? (E extends Effect ? Omit<E, 'id'> : never) : never;

const SPELL_COLORS: Record<Spell, string> = { fire: '#ff7a45', inferno: '#ff4d2e', frost: '#7dd3fc', storm: '#ffd166', ward: '#a7f3d0' };

const viewOf = (s: WeaveState): View => ({ grid: s.grid, score: s.score, hearts: s.hearts, enter: new Map() });

/** Pieces that weren't on the board before, and where each comes in from. */
function entering(before: Grid, after: Grid, from: 'above' | 'below'): Map<number, number> {
  const old = new Set(before.map((p) => p?.id));
  const enter = new Map<number, number>();
  for (let c = 0; c < COLS; c++) {
    const fresh = [];
    for (let r = 0; r < ROWS; r++) {
      const p = after[at(r, c)];
      if (p && !old.has(p.id)) fresh.push([p.id, r] as const);
    }
    // From above, a column's new gems stack up over the board in the same order.
    for (const [id, r] of fresh) enter.set(id, from === 'above' ? r - fresh.length : r + 1);
  }
  return enter;
}

const cellVars = (i: number, extra?: Record<string, string>) => ({ '--x': `${colOf(i) * 100}%`, '--y': `${rowOf(i) * 100}%`, ...extra }) as CSSProperties;

export function WeavePlay() {
  const sim = useRef<WeaveState>(newRun(newSeed()));
  const [view, setView] = useState<View>(() => viewOf(sim.current));
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [cursor, setCursor] = useState(at(ROWS - 3, 3));
  const [keyboard, setKeyboard] = useState(false);
  const [effects, setEffects] = useState<Effect[]>([]);
  const [hint, setHint] = useState<[number, number] | null>(null);
  const [nudge, setNudge] = useState<{ a: number; b: number } | null>(null);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest('weave'));
  const [, setTick] = useState(0);
  const started = useRef<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const nextFx = useRef(1);
  const swipe = useRef<{ id: number; cell: number; x: number; y: number; moved: boolean } | null>(null);
  const s = sim.current;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));

  function addFx(list: NewEffect[], ms: number) {
    const made = list.map((e) => ({ ...e, id: nextFx.current++ }) as Effect);
    setEffects((fx) => [...fx, ...made]);
    later(ms, () => setEffects((fx) => fx.filter((e) => !made.includes(e))));
  }

  /** Plays a move's frames, one after another. */
  function play(frames: Frame[]) {
    setBusy(true);
    setHint(null);
    let prev = view.grid;
    let wait = 0;
    let score = view.score;
    let hearts = view.hearts;
    for (const f of frames) {
      const before = prev;
      later(wait, () => {
        if (f.kind === 'chapter') {
          score = f.score;
          addFx([{ kind: 'label', text: `Chapter ${f.chapter} done!`, at: at(3, 3), color: '#f2c14e', big: true }], 1400);
          haptic('celebrate');
          setView((v) => ({ ...v, score }));
          return;
        }
        if (f.kind === 'clear') {
          score = f.score;
          const fx: NewEffect[] = f.hits.filter((h) => h.broke).map((h) => ({ kind: 'pop', piece: h.piece, at: h.at }));
          for (const c of f.casts) {
            const color = SPELL_COLORS[c.spell];
            if (c.spell === 'fire') fx.push({ kind: 'beam', dir: c.dir, at: c.at, color });
            if (c.spell === 'inferno') fx.push({ kind: 'beam', dir: 'h', at: c.at, color }, { kind: 'beam', dir: 'v', at: c.at, color });
            if (c.spell === 'storm' || c.spell === 'frost') fx.push({ kind: 'flash', color });
            fx.push({ kind: 'label', text: c.spell === 'frost' ? 'Frost! Hex held back' : `${SPELL_NAMES[c.spell]}!`, at: c.at, color, big: true });
          }
          if (f.chain > 1) fx.push({ kind: 'label', text: `Chain ×${f.chain}`, at: at(1, 3), color: '#ffffff' });
          addFx(fx, 900);
          haptic('tick');
        }
        if (f.kind === 'rise') {
          hearts = f.hearts;
          if (f.hurt) {
            addFx([{ kind: 'flash', color: '#e5484d' }, { kind: 'label', text: 'The hex broke through!', at: at(1, 3), color: '#ff8a8a', big: true }], 1100);
            haptic('buzz');
          } else if (f.blocked) addFx([{ kind: 'flash', color: '#a7f3d0' }, { kind: 'label', text: 'Warded', at: at(1, 3), color: '#a7f3d0', big: true }], 1000);
        }
        const from = f.kind === 'rise' ? 'below' : 'above';
        setView({ grid: f.grid, score, hearts, enter: f.kind === 'shuffle' ? new Map() : entering(before, f.grid, from) });
      });
      if (f.kind !== 'chapter') prev = f.grid;
      wait += FRAME_MS[f.kind];
    }
    later(wait, () => {
      setView(viewOf(sim.current));
      setBusy(false);
    });
  }

  function trySwap(a: number, b: number) {
    if (busy || s.phase !== 'play' || over) return;
    setPicked(null);
    if (!adjacent(a, b) || view.grid[a]?.kind !== 'gem' || view.grid[b]?.kind !== 'gem') return;
    if (!canSwap(s.grid, a, b)) {
      // Not a move: the two lean toward each other and back.
      setNudge({ a, b });
      later(260, () => setNudge(null));
      return;
    }
    started.current ??= Date.now();
    swap(s, a, b);
    play(s.frames);
  }

  // The end of a run, once its last frames have played.
  useEffect(() => {
    if (busy || s.phase !== 'dead' || over) return;
    const run = { score: s.score, reached: s.chapter, seconds: (Date.now() - (started.current ?? Date.now())) / 1000 };
    const newBest = finishRun('weave', run);
    setOver({ run, newBest });
    setBest(loadBest('weave'));
    setRefresh((n) => n + 1);
  });

  // A hint, after a while with nothing happening.
  useEffect(() => {
    if (busy || s.phase !== 'play' || hint) return;
    const t = setTimeout(() => setHint(findMove(s.grid)), HINT_MS);
    return () => clearTimeout(t);
  }, [busy, view, picked, hint, s]);

  function again() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    sim.current = newRun(newSeed());
    started.current = null;
    setView(viewOf(sim.current));
    setEffects([]);
    setBusy(false);
    setPicked(null);
    setHint(null);
    setOver(null);
  }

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
    if (Math.max(Math.abs(dx), Math.abs(dy)) < size * 0.35) return;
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

  /** A tap (or Enter) on a cell: pick it up, put it down, or swap with the one picked. */
  function tap(cell: number) {
    if (busy || s.phase !== 'play') return;
    setCursor(cell);
    if (picked !== null && adjacent(picked, cell)) return trySwap(picked, cell);
    if (picked === cell || view.grid[cell]?.kind !== 'gem') return setPicked(null);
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
      if (picked !== null) {
        setCursor(at(r, c));
        trySwap(picked, at(r, c));
      } else setCursor(at(r, c));
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setKeyboard(true);
      tap(cursor);
    }
    if (e.key === 'Escape') setPicked(null);
  }

  const topDanger = s.phase === 'play' && s.untilRise <= 1 && s.grid.slice(0, COLS).some((p) => p?.kind === 'hex');

  return (
    <ArcadePage
      game="weave"
      best={best}
      refresh={refresh}
      status={
        <RunStatus
          hearts={view.hearts}
          maxHearts={s.maxHearts}
          score={view.score}
          detail={`Chapter ${s.chapter}`}
          extra={
            s.ward > 0 ? (
              <span className="flex items-center gap-0.5 text-sm font-semibold text-[#0f9f6e] dark:text-[#a7f3d0]" aria-label={`${s.ward} ${s.ward === 1 ? 'ward' : 'wards'}`}>
                <Shield className="size-4 fill-current" aria-hidden />
                {s.ward > 1 && s.ward}
              </span>
            ) : null
          }
        />
      }
      stage={
        <>
          <Fit ratio={7 / 9} reserve="17rem" minWidth="16rem">
            <div
              role="application"
              aria-roledescription="game board"
              aria-label={`Spellweave board. ${keyboard || picked !== null ? describe(view.grid, cursor, picked) : 'Swipe a gem to swap it with its neighbor, or use the arrow keys and Enter.'}`}
              tabIndex={0}
              onKeyDown={onKey}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              className="weave-board focus-visible:ring-ring relative size-full touch-none overflow-hidden rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none focus-visible:ring-2 focus-visible:outline-none"
            >
              {topDanger && <div className="weave-danger pointer-events-none absolute inset-x-0 top-0 h-[11.11%]" aria-hidden />}
              {view.grid.map((p, i) => {
                if (!p) return null;
                const from = view.enter.get(p.id);
                const isNudged = nudge && (nudge.a === i || nudge.b === i);
                const toward = isNudged ? (nudge.a === i ? nudge.b : nudge.a) : -1;
                return (
                  <div
                    key={p.id}
                    className={cn('weave-piece', from !== undefined && 'weave-enter', isNudged && 'weave-nudge', hint && (hint[0] === i || hint[1] === i) && 'weave-hint')}
                    style={cellVars(i, {
                      ...(from !== undefined ? { '--from': `${from * 100}%` } : {}),
                      ...(isNudged ? { '--nx': `${(colOf(toward) - colOf(i)) * 22}%`, '--ny': `${(rowOf(toward) - rowOf(i)) * 22}%` } : {}),
                    })}
                  >
                    <div className={cn('weave-inner', picked === i && 'weave-picked')}>{p.kind === 'gem' ? <GemArt color={p.color} className="size-full" /> : <HexArt hp={p.hp} className="size-full" />}</div>
                  </div>
                );
              })}
              {keyboard && <div className="weave-cursor pointer-events-none" style={cellVars(cursor)} aria-hidden />}
              {effects.map((e) => {
                if (e.kind === 'pop')
                  return (
                    <div key={e.id} className="weave-piece weave-pop pointer-events-none" style={cellVars(e.at)} aria-hidden>
                      {e.piece.kind === 'gem' ? <GemArt color={e.piece.color} className="size-full" /> : <HexArt hp={1} className="size-full" />}
                    </div>
                  );
                if (e.kind === 'beam')
                  return (
                    <div
                      key={e.id}
                      className={cn('weave-beam pointer-events-none absolute', e.dir === 'h' ? 'inset-x-0 h-[11.11%]' : 'inset-y-0 w-[14.2857%]')}
                      style={{ ...(e.dir === 'h' ? { top: `${(rowOf(e.at) * 100) / ROWS}%` } : { left: `${(colOf(e.at) * 100) / COLS}%` }), ['--beam' as string]: e.color }}
                      aria-hidden
                    />
                  );
                if (e.kind === 'flash') return <div key={e.id} className="weave-flash pointer-events-none absolute inset-0" style={{ '--flash': e.color } as CSSProperties} aria-hidden />;
                return (
                  <div
                    key={e.id}
                    className={cn('weave-label pointer-events-none absolute -translate-x-1/2 font-extrabold whitespace-nowrap', e.big ? 'text-2xl' : 'text-lg')}
                    style={{ left: `${Math.min(80, Math.max(20, ((colOf(e.at) + 0.5) * 100) / COLS))}%`, top: `${((rowOf(e.at) + 0.1) * 100) / ROWS}%`, color: e.color }}
                    aria-hidden
                  >
                    {e.text}
                  </div>
                );
              })}
            </div>
            {s.phase === 'boon' && !busy && (
              <BoonPick
                title={`Chapter ${s.chapter} done! Pick one:`}
                boons={s.offer.map((id) => ({ id, ...BOONS[id] }))}
                onPick={(id) => {
                  choose(s, id as BoonId);
                  if (s.frames.length) play(s.frames);
                  else setView(viewOf(s));
                  setTick((n) => n + 1);
                }}
              />
            )}
            {over && <RunOver game="weave" run={over.run} newBest={over.newBest} onAgain={again} />}
          </Fit>
          <Progress s={s} />
        </>
      }
      howTo={
        <>
          <p>
            Swap two gems side by side to line up <b>three or more</b> of a kind. Swipe a gem toward its neighbor, or tap one and then the other. Every <b>hex stone</b> next to a gem you clear cracks; gold-ringed ones take two.
          </p>
          <p>
            Every few moves the hex <b>rises</b> a row. Hex pushed off the top costs a heart. Break enough to finish the chapter and pick a boon.
          </p>
          <p>The shape of a match casts a spell:</p>
          <ul className="flex flex-col gap-1.5">
            {(
              [
                ['fire', 0, '4 in a line: burns its row or column'],
                ['inferno', 0, '5 in a line: burns its row and column'],
                ['frost', 1, 'An L: holds the hex back two moves'],
                ['storm', 2, 'A T: strikes every gem of that kind'],
                ['ward', 3, 'A square: blocks the next breakthrough'],
              ] as const
            ).map(([spell, color, text]) => (
              <li key={spell} className="flex items-center gap-2">
                <SpellShape spell={spell} color={color} className="h-6 w-10 shrink-0" />
                <span>
                  <b>{SPELL_NAMES[spell]}</b> · {text}
                </span>
              </li>
            ))}
          </ul>
          <p>
            On a keyboard: arrows move, <kbd>Enter</kbd> picks up a gem, then an arrow swaps it. A hint glows if you wait a while.
          </p>
        </>
      }
    />
  );
}

/** Under the board: hex broken toward the chapter, and moves until the next rise. */
function Progress({ s }: { s: WeaveState }) {
  const goal = need(s.chapter);
  const done = Math.min(goal, s.broken);
  return (
    <div className="mx-auto flex w-full max-w-sm items-center gap-3 text-sm">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-muted-foreground flex justify-between">
          <span>Hex broken</span>
          <span className="text-foreground font-semibold tabular-nums">
            {done} / {goal}
          </span>
        </span>
        <div className="bg-muted h-2 overflow-hidden rounded-full" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={done} aria-label="Hex broken this chapter">
          <div className="bg-primary h-full rounded-full transition-[width] duration-300" style={{ width: `${(done / goal) * 100}%` }} />
        </div>
      </div>
      <div className={cn('flex shrink-0 flex-col items-end gap-1', s.untilRise <= 1 && 'text-[#c2410c] dark:text-[#fb923c]')}>
        <span className={cn(s.untilRise > 1 && 'text-muted-foreground')}>{s.untilRise <= 1 ? 'Rises next move' : `Rises in ${s.untilRise}`}</span>
        <span className="flex gap-1" aria-hidden>
          {Array.from({ length: Math.min(6, s.untilRise) }, (_, n) => (
            <span key={n} className={cn('size-2 rounded-full', s.untilRise <= 1 ? 'bg-[#ea580c]' : 'bg-primary/70')} />
          ))}
        </span>
      </div>
    </div>
  );
}

/** The cursor's cell, for screen readers. */
function describe(grid: Grid, cursor: number, picked: number | null): string {
  const name = (i: number) => {
    const p = grid[i];
    if (!p) return 'empty';
    return p.kind === 'gem' ? KIND_NAMES[p.color] : p.hp > 1 ? 'thick hex stone' : 'hex stone';
  };
  const where = `row ${rowOf(cursor) + 1}, column ${colOf(cursor) + 1}`;
  return `${name(cursor)}, ${where}.${picked !== null ? ` Holding the ${name(picked)}; press an arrow to swap.` : ''}`;
}
