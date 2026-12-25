/**
 * Filler's board: glossy tiles, each player's land as one pool of paint with an outline and
 * a numbered home corner, and the six color buttons. Each move spreads out from its player's
 * corner in a wave, one move after another. A tap picks a color (or a tile of it) and Send,
 * at the top right, plays it; with Auto-send on, the tap does both. Beside it: the players and what happened.
 * Your corner is always bottom left: the second player sees the board turned half round.
 */
import { cn } from '@webecke/ui';
import { Crown, Timer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { COLORS, boardAfter, colorOf, legalColors, scoreOf, takes, type Board, type LogEntry, type Options, type View } from '../../../shared/filler';
import type { SeatView, TableView } from '../../../shared/table/online';
import type { BoardProps } from '../../table/pages';
import { SeatFace } from '../../table/parts';
import { SendControls, useAutoSend } from '../../table/send';
import { CANDY, Symbol } from './candy';
import { Tiles } from './Tiles';

/** The time from one move to the next, while moves that came together are shown. */
const STEP_MS = 1250;

export function FillerBoard({ t: table, onMove, stamp, fresh }: BoardProps<View, Options>) {
  const t = table as TableView<View>;
  const v = t.state!;
  const { shown, moving } = useReplay(v.log, !!fresh);
  const replaying = shown < v.log.length;
  const board = useMemo(() => boardAfter(v, shown), [v, shown]);
  const before = useMemo(() => (shown ? boardAfter(v, shown - 1) : null), [v, shown]);
  const last = shown ? v.log[shown - 1]! : null;
  const over = t.phase === 'over' && !replaying;
  const me = t.you ?? v.turn;
  // On one phone (code HERE) it stays put, rather than turning with every move.
  const flip = t.you === 1 && t.code !== 'HERE';
  const order: [number, number] = flip ? [1, 0] : [0, 1];
  /** The color just sent, until its move comes back. */
  const [sent, setSent] = useState<number | null>(null);
  const yourMove = !!onMove && t.you !== null && v.turn === t.you && !v.places && !replaying && sent === null;
  const legal = legalColors(board);
  const [auto, setAuto] = useAutoSend('filler');
  /** The color picked but not sent yet. */
  const [pick, setPick] = useState<number | null>(null);
  const picked = yourMove && !auto ? pick : null;
  const [hover, setHover] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // Pointing at another color shows what it would take, without losing the pick.
  const showing = sent ?? (yourMove ? (hover ?? picked) : null);
  const preview = useMemo(() => (showing !== null ? new Set(takes(board, me, showing)) : null), [showing, board, me]);
  const score = scoreOf(board);
  const name = (i: number) => t.seats[i]?.name ?? '?';
  const winners = over ? t.seats.flatMap((s, i) => (s.place === 1 ? [i] : [])) : null;

  // A new position clears what was said about the last one.
  useEffect(() => {
    setNote(null);
    setHover(null);
    setPick(null);
    setSent(null);
  }, [v.log.length, t.round]);
  // If a move never comes back (lost on the way, or refused), let them try again.
  useEffect(() => {
    if (sent === null) return;
    const id = setTimeout(() => setSent(null), 2500);
    return () => clearTimeout(id);
  }, [sent]);

  function send(color: number) {
    if (!yourMove) return;
    setSent(color);
    setPick(null);
    onMove!({ color });
  }

  function choose(color: number) {
    if (!yourMove) return;
    if (!legal.includes(color)) {
      const paint = CANDY[color]!.name;
      setNote(color === colorOf(board, me) ? `${paint} is your color now. Pick another.` : `${paint} is ${name(1 - me)}’s color now. Pick another.`);
      return;
    }
    setNote(null);
    if (auto) send(color);
    else setPick(color);
  }

  const said = last ? `${last.timedOut ? `${name(last.seat)} ran out of time and got` : `${name(last.seat)} picked`} ${CANDY[last.color]!.name.toLowerCase()} and took ${last.took || 'nothing'}.` : '';
  // While moves are still being shown: whoever made the next one.
  const up = v.log[shown]?.seat ?? v.turn;
  const turn = turnText(t, over, up, replaying);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="mx-auto flex w-full min-w-0 flex-col gap-3" style={{ maxWidth: `max(20rem, calc((100svh - 24rem) * ${v.cols / v.rows}))` }}>
        <div className="flex min-h-11 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4">
            <span className="font-heading flex min-w-0 items-center gap-2 leading-tight font-bold sm:text-lg">
              {!over && <Badge seat={up} color={colorOf(board, up)} />}
              <span className="line-clamp-2">{turn}</span>
            </span>
            <TurnClock timeLeft={replaying || over ? null : v.timeLeft} stamp={stamp} />
          </div>
          {t.you !== null && !over && (
            <SendControls
              auto={auto}
              setAuto={(on) => (setPick(null), setAuto(on))}
              ready={picked !== null}
              label={picked === null ? 'pick a color first' : `play ${CANDY[picked]!.name.toLowerCase()}`}
              does="plays that color"
              onSend={() => picked !== null && send(picked)}
            />
          )}
        </div>
        <ScoreBar board={board} score={score} seats={t.seats} order={order} />
        <Tiles
          board={board}
          flip={flip}
          before={moving ? before : null}
          move={shown}
          last={last}
          lastTook={last && before ? takesOf(before, last) : null}
          preview={preview}
          winners={winners}
          active={yourMove}
          onTile={(i) => {
            if (board.owner[i] === -1) choose(board.cells[i]!);
            else if (yourMove) setNote('That tile is taken for good. Pick the color of a free one.');
          }}
          label={`The board, ${v.cols} by ${v.rows}. ${order.map((i, at) => `${name(i)}: ${CANDY[colorOf(board, i)]!.name.toLowerCase()}, ${score[i]} tiles, from the ${at ? 'top right' : 'bottom left'}`).join('. ')}.`}
        />
        {!over && <Palette board={board} me={me} you={t.you} legal={legal} active={yourMove} picked={sent ?? picked} preview={setHover} choose={choose} />}
        <p className={cn('min-h-10 text-center text-sm', note ? 'font-semibold' : 'text-muted-foreground')} aria-hidden={!note}>
          {note ?? (picked !== null ? `Tap Send to play ${CANDY[picked]!.name.toLowerCase()}, or pick another color.` : said || (yourMove ? (auto ? 'Auto-send is on: tap a color, or a tile, to play it.' : 'Tap a color, or a tile, then tap Send.') : 'Own more than half the board to win.'))}
        </p>
        <p className="sr-only" aria-live="polite">
          {note ?? (picked !== null ? `${CANDY[picked]!.name} picked. Press Send to play it.` : replaying ? '' : `${said} ${turn}`)}
        </p>
      </div>
      <div className="flex flex-col gap-4">
        <Players t={t} order={order} board={board} score={score} turn={replaying || over ? null : v.turn} winners={winners} />
        <History log={v.log.slice(0, shown)} seats={t.seats} />
      </div>
    </div>
  );
}

function turnText(t: TableView<View>, over: boolean, up: number, replaying: boolean): string {
  if (over) {
    const won = t.seats.filter((s) => s.place === 1);
    return won.length > 1 ? 'A draw, tile for tile' : t.you !== null && t.seats[t.you]?.place === 1 ? 'The board is yours!' : `${won[0]?.name ?? '?'} takes the board`;
  }
  const s = t.seats[up];
  if (up === t.you && !replaying) return s?.name && s.name !== 'You' ? `${s.name}, your move` : 'Your move';
  return s?.bot ? `${s.name} is thinking…` : `${s?.name ?? '?'}’s move`;
}

const takesOf = (before: Board, e: LogEntry) => new Set(takes(before, e.seat, e.color));

/**
 * Steps through moves that arrived together (yours, then the computer's), one at a time.
 * `moving` is false until the first one, so opening a game doesn't replay it; `fresh`
 * plays the last move on opening.
 */
function useReplay(log: LogEntry[], fresh: boolean): { shown: number; moving: boolean } {
  const [at, setAt] = useState(() => ({ shown: fresh ? Math.max(0, log.length - 1) : log.length, moving: false }));
  const lastStep = useRef(0);
  useEffect(() => {
    if (at.shown > log.length) {
      setAt({ shown: 0, moving: false });
      return;
    }
    if (at.shown === log.length) return;
    const wait = Math.max(30, lastStep.current + STEP_MS - Date.now());
    const id = setTimeout(() => {
      lastStep.current = Date.now();
      setAt((s) => ({ shown: Math.min(s.shown + 1, log.length), moving: true }));
    }, wait);
    return () => clearTimeout(id);
  }, [at, log.length]);
  return at.shown > log.length ? { shown: 0, moving: false } : at;
}

// ——— The color buttons ———

function Palette({ board, me, you, legal, active, picked, preview, choose }: { board: Board; me: number; you: number | null; legal: number[]; active: boolean; picked: number | null; preview: (c: number | null) => void; choose: (c: number) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const mine = colorOf(board, me);
  // Left and right step between the buttons, as Tab does.
  const onKey = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!by) return;
    const all = [...row.current!.querySelectorAll('button')];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    all[(at + by + all.length) % all.length]!.focus();
  };
  return (
    <div ref={row} className="mx-auto grid w-full max-w-xl grid-cols-6 gap-1.5 sm:gap-3" role="group" aria-label="Pick a color" onKeyDown={onKey}>
      {Array.from({ length: COLORS }, (_, c) => {
        const { name, paint } = CANDY[c]!;
        const blocked = !legal.includes(c);
        const took = takes(board, me, c).length;
        const whose = c === mine ? me : 1 - me;
        const why = you === null ? `Player ${whose + 1}` : whose === you ? 'Yours' : 'Theirs';
        return (
          <button
            key={c}
            type="button"
            // Not `disabled`: that drops the keyboard's place after every move, and hides why.
            aria-disabled={blocked || !active}
            aria-pressed={picked === c}
            aria-label={blocked ? `${name}, blocked: ${why === 'Yours' ? 'your color now' : why === 'Theirs' ? 'the other player’s color now' : `${why}’s color now`}` : `${name}, takes ${took}`}
            className={cn('filler-pick flex min-w-0 flex-col items-center gap-1 rounded-2xl pb-0.5', active && !blocked ? 'cursor-pointer' : 'cursor-default', !active && !blocked && 'opacity-60')}
            onClick={() => choose(c)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && !blocked && preview(c)}
            onPointerLeave={() => preview(null)}
            onFocus={(e) => !blocked && e.currentTarget.matches(':focus-visible') && preview(c)}
            onBlur={() => preview(null)}
          >
            <span className={cn('filler-drop relative flex aspect-square w-full max-w-16 items-center justify-center', blocked && 'filler-blocked', picked === c && 'outline-foreground outline-3 outline-offset-2')} style={{ '--paint': paint } as CSSProperties}>
              <svg viewBox="-30 -30 60 60" className="size-3/4" aria-hidden>
                <Symbol color={c} size={38} opacity={blocked ? 0.55 : 0.95} />
                {blocked && <path d="M-24 24L24-24" stroke="var(--foreground)" strokeWidth={5} strokeLinecap="round" />}
              </svg>
            </span>
            <span className={cn('w-full truncate text-center text-xs font-bold tabular-nums', blocked ? 'text-muted-foreground' : 'text-foreground')}>{blocked ? why : active ? `+${took}` : name}</span>
          </button>
        );
      })}
    </div>
  );
}

// ——— Round the board ———

/** A player's number on their color: solid edge for 1, dashed for 2, as on the board. */
function Badge({ seat, color, className }: { seat: number; color: number; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn('size-7 shrink-0', className)} aria-hidden>
      <rect x={1} y={1} width={38} height={38} rx={11} fill={CANDY[color]!.paint} />
      <circle cx={20} cy={20} r={13} fill="#fff" stroke="#150b2b" strokeWidth={2.5} strokeDasharray={seat ? '4 3' : undefined} />
      <text x={20} y={26} textAnchor="middle" fontSize={17} fontWeight={800} fill="#150b2b" className="font-heading">
        {seat + 1}
      </text>
    </svg>
  );
}

/** Both scores, yours on the left, filling from each end toward the half they need to pass. */
function ScoreBar({ board, score, seats, order }: { board: Board; score: [number, number]; seats: SeatView[]; order: [number, number] }) {
  const total = board.cells.length;
  const [left, right] = order;
  const need = Math.floor(total / 2) + 1;
  return (
    <div className="flex flex-col gap-1" role="group" aria-label={`${seats[left]?.name} ${score[left]!}, ${seats[right]?.name} ${score[right]!}. ${need} to win.`}>
      <div className="flex items-center gap-2" aria-hidden>
        <span className="font-heading min-w-7 text-2xl leading-none font-bold tabular-nums">{score[left]!}</span>
        <span className="bg-muted relative h-5 flex-1 overflow-hidden rounded-full border">
          {order.map((i) => (
            <span
              key={i}
              className={cn('filler-meter absolute inset-y-0', i === right ? 'right-0 rounded-l-full' : 'left-0 rounded-r-full')}
              style={{ width: `${(score[i]! / total) * 100}%`, background: CANDY[colorOf(board, i)]!.paint }}
            />
          ))}
          <span className="bg-foreground absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2" />
        </span>
        <span className="font-heading min-w-7 text-right text-2xl leading-none font-bold tabular-nums">{score[right]!}</span>
      </div>
      <div className="text-muted-foreground flex justify-between gap-2 text-xs" aria-hidden>
        <span className="min-w-0 flex-1 truncate">{seats[left]?.name}</span>
        <span className="shrink-0 font-semibold">{need} to win</span>
        <span className="min-w-0 flex-1 truncate text-right">{seats[right]?.name}</span>
      </div>
    </div>
  );
}

function Players({ t, order, board, score, turn, winners }: { t: TableView<View>; order: [number, number]; board: Board; score: [number, number]; turn: number | null; winners: number[] | null }) {
  const need = Math.floor(board.cells.length / 2) + 1;
  return (
    <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4" aria-label="Players">
      {order.map((i) => {
        const s = t.seats[i]!;
        return (
          <div key={i} className={cn('flex items-center gap-3 rounded-xl p-1.5', turn === i && 'bg-highlight text-highlight-foreground')}>
            <span className="relative">
              <SeatFace seat={s} className="size-10" />
              <Badge seat={i} color={colorOf(board, i)} className="absolute -right-2 -bottom-1.5 size-6" />
            </span>
            <span className="min-w-0 flex-1 pl-1">
              <span className="block truncate font-semibold">
                {s.name}
                {t.you === i && s.name !== 'You' && <span className="text-xs font-normal opacity-80"> (you)</span>}
              </span>
              <span className="block text-sm opacity-80">
                {CANDY[colorOf(board, i)]!.name} · {winners ? (winners.length > 1 ? 'a draw' : winners.includes(i) ? 'winner' : `${score[i]} tiles`) : `${need - score[i]!} more to win`}
              </span>
            </span>
            {winners?.includes(i) && <Crown className="text-primary size-5" aria-hidden />}
            <span className="font-heading text-2xl font-bold tabular-nums">{score[i]}</span>
          </div>
        );
      })}
    </section>
  );
}

function History({ log, seats }: { log: LogEntry[]; seats: SeatView[] }) {
  return (
    <section className="bg-card shadow-card flex max-h-72 flex-col gap-2 overflow-y-auto rounded-2xl border p-4" aria-label="Moves so far">
      <h3 className="text-lg font-bold">Moves</h3>
      {log.length === 0 && <p className="text-muted-foreground text-sm">Nobody has picked a color yet.</p>}
      <ol className="flex flex-col gap-1.5 text-sm">
        {log
          .map((e, i) => (
            <li key={i} className="flex items-center gap-2">
              <svg viewBox="-30 -30 60 60" className="size-6 shrink-0 rounded-md" style={{ background: CANDY[e.color]!.paint }} aria-hidden>
                <Symbol color={e.color} size={38} opacity={0.95} />
              </svg>
              <span className="min-w-0 flex-1 truncate">
                {seats[e.seat]?.name ?? '?'}: {CANDY[e.color]!.name.toLowerCase()}
                {e.timedOut && <span className="text-muted-foreground"> (out of time)</span>}
              </span>
              <span className="font-bold tabular-nums">+{e.took}</span>
            </li>
          ))
          .reverse()}
      </ol>
    </section>
  );
}

function TurnClock({ timeLeft, stamp }: { timeLeft: number | null; stamp: number }) {
  const [now, setNow] = useState(() => Date.now());
  const got = useRef({ stamp, at: Date.now() });
  if (got.current.stamp !== stamp) got.current = { stamp, at: Date.now() };
  useEffect(() => {
    if (timeLeft === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timeLeft, stamp]);
  if (timeLeft === null) return null;
  const secs = Math.max(0, Math.ceil((got.current.at + timeLeft - now) / 1000));
  return (
    <span className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 5 && 'text-destructive')} role="timer" aria-label={`${secs} seconds left`}>
      <Timer className="size-4" /> {secs}s
    </span>
  );
}
