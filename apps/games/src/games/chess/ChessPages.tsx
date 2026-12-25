/**
 * Chess's pages (they load lazily). New games are played at a table (shared/table/), like
 * the other turn-based games: /chess, /chess/<CODE>, /chess/play/computer/1/<level> and
 * /chess/play/friends/2, with the rules in shared/chess-table.ts and the board here.
 *
 * Games started before Chess moved to the table still play out at /chess/g/<id>
 * (GamePage.tsx, worker/chess.ts). Chess's front page lists your own until they finish.
 */
import { useUser } from '@webecke/sdk/react';
import { Container, Label, NativeSelect, cn } from '@webecke/ui';
import { Chess } from 'chess.js';
import { BookOpen, History, Timer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Game as OldGame, Lobby as OldLobby } from '../../../shared/chess';
import { MAX_PLY, SIDES, TIME_CONTROLS, colorOfSeat, type Color, type Options, type Reason, type Side, type View } from '../../../shared/chess-table';
import type { SeatView, TableView } from '../../../shared/table/online';
import { Link } from '../../router';
import { Panel, Segmented, SeatFace } from '../../table/parts';
import type { BoardProps, TableGameUi } from '../../table/pages';
import { TablePages } from '../../table/routes';
import { Board } from './Board';
import { ChessIcon } from './ChessIcon';
import { GamePage } from './GamePage';
import { formatClock, useNow } from './hooks';

const SIDE_NAMES: Record<Side, string> = { white: 'White', random: 'Random', black: 'Black' };
const REASONS: Record<Reason, string> = {
  checkmate: 'Checkmate',
  stalemate: 'Stalemate',
  repetition: 'The same position three times',
  insufficient: 'Not enough pieces left to mate',
  'fifty-moves': 'Fifty moves without a capture or a pawn move',
  time: 'Out of time',
  length: `${MAX_PLY} moves`,
};

/** The board, each side's player and clock, how it stands and the moves so far. */
function ChessTableBoard({ t: table, onMove, stamp }: BoardProps<View, Options>) {
  const t = table as TableView<View, Options>;
  const v = t.state!;
  const you = t.you === null ? null : colorOfSeat(v, t.you);
  const bottom: Color = you ?? 'w';
  const top: Color = bottom === 'w' ? 'b' : 'w';
  const seatOf = (c: Color) => (c === 'w' ? v.white : 1 - v.white);
  const now = useNow(!!v.clock?.running);
  // The clock came with this view; the running side's time goes on down from when it arrived.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const since = useMemo(() => performance.now(), [stamp]);
  const timeLeft = (c: Color): number | null => {
    if (!v.clock) return null;
    const left = c === 'w' ? v.clock.white : v.clock.black;
    return v.clock.running === c ? Math.max(0, left - (now - since)) : left;
  };
  const san = useMemo(() => sanList(v.moves), [v.moves]);
  const canMove = onMove && you && v.turn === you && !v.result ? you : null;

  const bar = (c: Color) => <PlayerBar seat={t.seats[seatOf(c)]!} color={c} you={you === c} toMove={!v.result && v.turn === c} timeLeft={timeLeft(c)} running={v.clock?.running === c} />;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,34rem)_1fr] lg:items-start">
      <div className="flex flex-col gap-2">
        {bar(top)}
        {/* A little wider than the page on phones, so each square is at least 44px. */}
        <div className="-mx-2 sm:mx-0">
          <Board fen={v.fen} orientation={bottom} canMove={canMove} lastMove={v.moves.at(-1)} onMove={(uci) => onMove?.(uci)} />
        </div>
        {bar(bottom)}
      </div>
      <div className="flex flex-col gap-3">
        <p className="text-center text-xl font-bold lg:text-left" aria-live="polite">
          {statusText(v, you, t.seats)}
        </p>
        {v.clock && (
          <p className="text-muted-foreground flex items-center justify-center gap-1.5 text-sm lg:justify-start">
            <Timer className="size-4" /> {clockLabel(v.clock)} each
            {!v.result && !v.clock.running && ' · the clocks start after white’s first move'}
          </p>
        )}
        {san.length > 0 && (
          <ol className="bg-card grid max-h-40 grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1 overflow-y-auto rounded-lg border p-3 font-mono text-sm tabular-nums lg:max-h-96" aria-label="Moves">
            {pairs(san).map(([w, b], i) => (
              <li key={i} className="contents">
                <span className="text-muted-foreground">{i + 1}.</span>
                <span>{w}</span>
                <span>{b ?? ''}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function PlayerBar({ seat, color, you, toMove, timeLeft, running }: { seat: SeatView; color: Color; you: boolean; toMove: boolean; timeLeft: number | null; running: boolean }) {
  return (
    <div className={cn('bg-card flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2', toMove && 'border-primary')}>
      <span className={cn('size-4 shrink-0 rounded-full border-2', color === 'w' ? 'border-neutral-400 bg-white' : 'border-neutral-700 bg-neutral-900')} aria-hidden />
      <SeatFace seat={seat} className="size-8" />
      <span className="min-w-0 flex-1 truncate font-semibold">
        {seat.name}
        {you && <span className="text-muted-foreground text-xs font-normal"> (you)</span>}
        <span className="sr-only">, {color === 'w' ? 'white' : 'black'}</span>
      </span>
      {toMove && timeLeft === null && <span className="text-primary text-sm font-semibold">{you ? 'Your move' : 'To move'}</span>}
      {timeLeft !== null && (
        <span
          className={cn(
            'rounded-md px-2.5 py-1 font-mono text-xl font-bold tabular-nums',
            running ? (timeLeft < 20_000 ? 'bg-destructive text-white' : 'bg-primary text-primary-foreground') : 'bg-muted text-muted-foreground',
          )}
          aria-label={`${color === 'w' ? 'White' : 'Black'}’s time: ${formatClock(timeLeft)}`}
        >
          {formatClock(timeLeft)}
        </span>
      )}
    </div>
  );
}

function statusText(v: View, you: Color | null, seats: SeatView[]): string {
  const name = (c: Color) => (you === c ? 'You' : (seats[c === 'w' ? v.white : 1 - v.white]?.name ?? (c === 'w' ? 'White' : 'Black')));
  const gaveUp = seats.findIndex((s) => s.resigned);
  if (gaveUp >= 0) {
    const winner: Color = colorOfSeat(v, 1 - gaveUp);
    return `${name(colorOfSeat(v, gaveUp))} gave up. ${name(winner)} ${you === winner ? 'win' : 'wins'}!`;
  }
  if (v.result) {
    const [a, b] = v.result.places;
    if (a === b) return `A draw: ${REASONS[v.result.reason].toLowerCase()}.`;
    const winner = colorOfSeat(v, a === 1 ? 0 : 1);
    return `${REASONS[v.result.reason]}. ${name(winner)} ${you === winner ? 'win' : 'wins'}!`;
  }
  const check = new Chess(v.fen).inCheck() ? 'Check! ' : '';
  if (you === v.turn) return `${check}Your move`;
  if (you) return `${check}${name(v.turn)} ${seats[v.turn === 'w' ? v.white : 1 - v.white]?.bot ? 'is thinking…' : 'to move'}`;
  return `${check}${v.turn === 'w' ? 'White' : 'Black'} to move`;
}

const clockLabel = (c: { minutes: number; increment: number }) => (c.increment ? `${c.minutes} min + ${c.increment} sec` : `${c.minutes} min`);

/** The moves in normal chess notation ("Nf3"), replayed from UCI. */
function sanList(moves: string[]): string[] {
  const chess = new Chess();
  const out: string[] = [];
  for (const m of moves) {
    try {
      out.push(chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san);
    } catch {
      break;
    }
  }
  return out;
}

function pairs<T>(list: T[]): [T, T | undefined][] {
  const out: [T, T | undefined][] = [];
  for (let i = 0; i < list.length; i += 2) out.push([list[i]!, list[i + 1]]);
  return out;
}

/** The host's settings: which side they play first (whoever is invited always plays white), and the clock. */
function Settings({ options, set, inviting }: { options: Options; set?: (o: Options) => void; inviting?: boolean }) {
  const clockIndex = options.clock ? TIME_CONTROLS.findIndex((c) => c.minutes === options.clock!.minutes && c.increment === options.clock!.increment) : -1;
  return (
    <div className="flex flex-col gap-4">
      {inviting ? (
        <p className="text-muted-foreground text-sm">Whoever you invite plays white. The sides swap each game after.</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Label>The host plays</Label>
          {set ? (
            <Segmented label="The host plays" value={options.side} onChange={(side) => set({ ...options, side })} options={SIDES.map((s) => ({ value: s, label: SIDE_NAMES[s] }))} />
          ) : (
            <p>{SIDE_NAMES[options.side]}</p>
          )}
          <p className="text-muted-foreground text-sm">In the first game. The sides swap each game after.</p>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="chess-clock">Clock</Label>
        {set ? (
          <NativeSelect
            id="chess-clock"
            value={String(clockIndex)}
            onChange={(e) => {
              const i = Number(e.target.value);
              set({ ...options, clock: i < 0 ? null : { minutes: TIME_CONTROLS[i]!.minutes, increment: TIME_CONTROLS[i]!.increment } });
            }}
          >
            <option value="-1">No clock</option>
            {TIME_CONTROLS.map((c, i) => (
              <option key={c.label} value={i}>
                {c.label} each
              </option>
            ))}
          </NativeSelect>
        ) : (
          <p>{options.clock ? `${clockLabel(options.clock)} each` : 'No clock'}</p>
        )}
        <p className="text-muted-foreground text-sm">Run out of time and you lose.</p>
      </div>
    </div>
  );
}

function HowToPlay({ narrow }: { narrow?: boolean }) {
  const items = [
    ['Move', 'Tap one of your pieces to see where it can go, then tap where it goes. A pawn that reaches the far side asks what it becomes.'],
    ['Win', 'Checkmate: attack the other king so it can’t escape. Or wait for them to give up, or run out of time.'],
    ['Draw', 'No legal move but not in check (stalemate), the same position three times, too few pieces to mate, or fifty moves without a capture or a pawn move.'],
    ['Play', 'Against the computer, with a friend on this phone, or online with anyone signed in: open a table and send the code.'],
  ];
  return (
    <Panel title="How to play" icon={<BookOpen className="text-primary size-5" />}>
      <ol className={narrow ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
        {items.map(([title, text], i) => (
          <li key={title} className="flex flex-col gap-1">
            <span className="text-primary flex items-center gap-2 font-semibold">
              <span className="bg-primary/15 flex size-7 items-center justify-center rounded-full text-sm">{i + 1}</span>
              {title}
            </span>
            <span className="text-muted-foreground text-sm">{text}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export const chessUi: TableGameUi<View, Options> = {
  game: 'chess',
  name: 'Chess',
  player: 'player',
  Board: ChessTableBoard,
  Settings,
  brief: (o) => (o.clock ? `${clockLabel(o.clock)} each` : 'No clock'),
  clockWaits: true,
  HowTo: HowToPlay,
  secret: false,
  seats: [2, 2],
  online: 'Open a table, send the code, and play anyone signed in. Pick a clock, or none and take your time.',
};

function Hero() {
  return (
    <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_85%_15%,rgb(233_185_73/0.28),transparent_55%)] p-5 sm:p-8">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
        <ChessIcon className="size-24 shrink-0 sm:size-36" />
        <div className="flex flex-col gap-2">
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">The club is open</p>
          <h1 className="font-heading text-5xl leading-none font-bold">Chess</h1>
          <p className="text-muted-foreground max-w-lg sm:text-lg">Play the computer, a friend across the table, or anyone online, with a clock or without.</p>
        </div>
      </div>
      <OldGames />
    </section>
  );
}

/** Your games from before Chess moved to the table, until they're finished. */
function OldGames() {
  const { user } = useUser();
  const [games, setGames] = useState<OldGame[]>([]);
  useEffect(() => {
    if (!user) return;
    let live = true;
    fetch('/api/chess/games')
      .then((r) => (r.ok ? (r.json() as Promise<OldLobby>) : null))
      .then((l) => live && l && setGames(l.mine.filter((g) => g.status === 'active' && g.you)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [user]);
  if (!games.length) return null;
  return (
    <div className="relative mt-5 flex flex-col gap-2">
      <p className="flex items-center gap-1.5 font-semibold">
        <History className="size-4" /> Your games from before
      </p>
      <ul className="flex flex-wrap gap-2">
        {games.map((g) => {
          const other = g.you === 'w' ? g.black : g.white;
          return (
            <li key={g.id}>
              <Link href={`/chess/g/${g.id}`} className="bg-card hover:bg-muted focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none">
                Against {other?.name ?? 'someone'}
                {g.turn === g.you && <span className="text-primary">· your move</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ChessPages({ path }: { path: string }) {
  return <TablePages ui={chessUi} path={path} hero={<Hero />} />;
}

/** A game from before Chess moved to the table: /chess/g/<id>. */
export function ChessGame({ id }: { id: string }) {
  return (
    <Container className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <GamePage key={id} id={id} />
    </Container>
  );
}
