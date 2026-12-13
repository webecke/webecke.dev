/**
 * One chess game: the board, who's playing, and what happens next. Players see their own side
 * at the bottom; everyone else watches from white's side. The page asks for the latest
 * every 2 seconds while the game is on, so the other player's moves show up by themselves.
 * With a clock, the side to move counts down here between answers; the server's time
 * is what counts, and it ends the game when a clock reaches zero.
 *
 * Right after moving, a player can take it back until the other player moves. While
 * the other player thinks, a player can line up a premove, sent as soon as it's their
 * turn if it's legal then (dropped if not).
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Avatar, Button, ButtonLink, cn } from '@webecke/ui';
import { Chess } from 'chess.js';
import { ArrowLeft, Check, Flag, LoaderCircle, LogIn, Share2, Timer, Undo2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { timeControlLabel, type Clock, type Color, type Game, type Player } from '../../../shared/chess';
import { ApiError, api, postJson } from './api';
import { Board } from './Board';
import { formatClock, linkTo, useNow, usePoll } from './hooks';
import { isLegal } from './premove';

export function GamePage({ id }: { id: string }) {
  const { user, loading: userLoading, login } = useUser();
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  /** A move lined up for when it's this person's turn, in UCI. */
  const [premove, setPremove] = useState<string | null>(null);
  // When the clock last came from the server (or from a move made here), to count down from.
  const [clockBase, setClockBase] = useState<{ clock: Clock | null; at: number }>({ clock: null, at: 0 });
  const clockNow = useNow(!!game?.clock?.running);
  if (clockBase.clock !== (game?.clock ?? null)) setClockBase({ clock: game?.clock ?? null, at: performance.now() });
  const clock = shownClock(clockBase.clock, clockNow - clockBase.at);

  const live = !game || game.status === 'waiting' || game.status === 'active';
  const refresh = usePoll(
    () => {
      // Don't let a poll overwrite a move that's on its way.
      if (busy === 'move') return;
      return api<{ game: Game }>(`/api/chess/games/${id}`)
        // An answer that left before a move made here shows the board without it: keep the
        // move. A take-back also lowers the ply, but it's newer than what's shown.
        .then(({ game: g }) => setGame((old) => (old && old.ply > g.ply && old.status === g.status && g.updatedAt <= old.updatedAt ? old : g)))
        .catch((e: ApiError) => (e.status === 404 ? setMissing(true) : setError(e.message)));
    },
    2000,
    live && !missing && !userLoading,
  );

  /** Run an action; a 409 that carries the latest game puts that on the board. */
  async function act(name: string, fn: () => Promise<{ game: Game }>, before?: Game) {
    setBusy(name);
    setError(null);
    try {
      setGame((await fn()).game);
    } catch (e) {
      const err = e as ApiError;
      if (before) setGame(before);
      if (err.body?.game) setGame(err.body.game as Game);
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  // When the running clock reaches zero, ask straight away so the server can end the game.
  const flagged = !!clock?.running && clock[clock.running === 'w' ? 'white' : 'black'] <= 0;
  useEffect(() => {
    if (flagged) refresh();
  }, [flagged, refresh]);

  // When the other player's move arrives, play the premove if it's legal now; drop it if not.
  useEffect(() => {
    if (!premove || !game) return;
    if (game.status !== 'active' || !game.you) return setPremove(null);
    if (game.turn !== game.you || busy !== null || flagged) return;
    setPremove(null);
    if (isLegal(game.fen, premove)) move(premove);
    // move() reads the game this render has; it's the one that just arrived.
  }, [game, premove, busy, flagged]);

  function undo() {
    if (!game) return;
    setPremove(null);
    void act('undo', () => postJson(`/api/chess/games/${id}/undo`, { ply: game.ply }));
  }

  function move(uci: string) {
    if (!game) return;
    // Show the move straight away; put it back if the server says no.
    const chess = new Chess(game.fen);
    try {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      return;
    }
    const before = game;
    setGame({ ...game, fen: chess.fen(), moves: [...game.moves, uci], ply: game.ply + 1, turn: chess.turn(), clock: afterMove(clock, game.turn) });
    void act('move', () => postJson(`/api/chess/games/${id}/move`, { move: uci, ply: before.ply }), before);
  }

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: 'Play chess with me', url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const san = useMemo(() => sanList(game?.moves ?? []), [game?.moves]);

  if (missing) {
    return (
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <p className="text-xl font-bold">That game doesn’t exist.</p>
        <ButtonLink {...linkTo('/chess')}>
          <ArrowLeft /> All chess games
        </ButtonLink>
      </div>
    );
  }
  if (!game) {
    return (
      <p className="text-muted-foreground flex items-center justify-center gap-2 py-10">
        <LoaderCircle className="size-5 animate-spin" /> Loading the game…
      </p>
    );
  }

  const bottom: Color = game.you ?? 'w';
  const top: Color = bottom === 'w' ? 'b' : 'w';
  const playing = game.status === 'active' && game.you !== null;
  // Right after your move, until the other player answers, you can take it back.
  const canUndo = playing && game.turn !== game.you && game.ply > 0;
  const timeLeft = (c: Color) => (clock ? clock[c === 'w' ? 'white' : 'black'] : null);

  return (
    <div className="flex flex-col gap-3">
      <a {...linkTo('/chess')} className="text-muted-foreground flex min-h-11 w-fit items-center gap-1 font-semibold">
        <ArrowLeft className="size-5" /> All chess games
      </a>

      {game.clock && (
        <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
          <Timer className="size-4" /> {timeControlLabel(game.clock)} each
          {game.status === 'active' && !game.clock.running && ' · the clocks start after white’s first move'}
        </p>
      )}
      <PlayerBar player={top === 'w' ? game.white : game.black} color={top} game={game} timeLeft={timeLeft(top)} running={clock?.running === top} />
      {/* A little wider than the page on phones, so each square is at least 44px. */}
      <div className="-mx-2 sm:mx-0">
        <Board
          fen={game.fen}
          orientation={bottom}
          // While your own move is on its way it's already the other side's turn here, so taps line up a premove.
          canMove={playing && busy !== 'undo' && busy !== 'resign' && !flagged ? game.you : null}
          lastMove={game.moves.at(-1)}
          onMove={move}
          premove={premove}
          onPremove={setPremove}
        />
      </div>
      <PlayerBar player={bottom === 'w' ? game.white : game.black} color={bottom} game={game} timeLeft={timeLeft(bottom)} running={clock?.running === bottom} />

      <p className="text-center text-xl font-bold" aria-live="polite">
        {statusText(game)}
      </p>

      {premove && playing && (
        <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-1">
          <p className="text-sm">
            Premove: <span className="font-mono font-semibold whitespace-nowrap">{premove.slice(0, 2)} → {premove.slice(2, 4)}</span>
          </p>
          <Button variant="ghost" aria-label="Cancel premove" onClick={() => setPremove(null)}>
            <X /> Cancel
          </Button>
        </div>
      )}

      {error && <Alert variant="destructive">{error}</Alert>}

      {game.status === 'waiting' && game.yours && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button size="lg" className="sm:flex-1" onClick={share}>
            {copied ? <Check /> : <Share2 />} {copied ? 'Link copied' : 'Share the link'}
          </Button>
          <Button size="lg" variant="outline" className="sm:flex-1" disabled={busy !== null} onClick={() => act('cancel', () => postJson(`/api/chess/games/${id}/cancel`))}>
            {busy === 'cancel' ? <LoaderCircle className="animate-spin" /> : <X />} Cancel game
          </Button>
        </div>
      )}

      {game.status === 'waiting' && !game.yours && (
        <Button size="lg" disabled={busy !== null} onClick={() => (user ? act('join', () => postJson(`/api/chess/games/${id}/join`)) : login())}>
          {busy === 'join' ? <LoaderCircle className="animate-spin" /> : user ? null : <LogIn />}
          {user ? `Join and play ${game.white ? 'black' : 'white'}` : 'Sign in to join'}
        </Button>
      )}

      {san.length > 0 && (
        <ol className="bg-card grid max-h-40 grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1 overflow-y-auto rounded-lg border p-3 font-mono text-sm tabular-nums" aria-label="Moves">
          {pairs(san).map(([w, b], i) => (
            <li key={i} className="contents">
              <span className="text-muted-foreground">{i + 1}.</span>
              <span>{w}</span>
              <span>{b ?? ''}</span>
            </li>
          ))}
        </ol>
      )}

      {playing && (
        <div className="flex gap-2">
          {canUndo && (
            <Button variant="outline" className="flex-1" disabled={busy !== null} onClick={undo}>
              {busy === 'undo' ? <LoaderCircle className="animate-spin" /> : <Undo2 />} Take back
            </Button>
          )}
          <Button
            variant="outline"
            className="flex-1"
            disabled={busy !== null}
            onClick={() => {
              if (window.confirm('Resign this game? Your opponent wins.')) void act('resign', () => postJson(`/api/chess/games/${id}/resign`));
            }}
          >
            {busy === 'resign' ? <LoaderCircle className="animate-spin" /> : <Flag />} Resign
          </Button>
        </div>
      )}

      {(game.status === 'finished' || game.status === 'cancelled') && (
        <ButtonLink size="lg" {...linkTo('/chess')}>
          New game
        </ButtonLink>
      )}
    </div>
  );
}

function PlayerBar({ player, color, game, timeLeft, running }: { player: Player | null; color: Color; game: Game; timeLeft: number | null; running: boolean }) {
  const toMove = game.status === 'active' && game.turn === color;
  const isYou = game.you === color;
  return (
    <div className={cn('flex min-h-12 items-center gap-3 rounded-lg border px-3 py-1.5', toMove ? 'border-primary bg-primary/10' : 'bg-card')}>
      {player ? <Avatar name={player.name} src={player.picture} className="size-9" /> : <span className="bg-muted size-9 rounded-full" />}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">
          {player ? player.name : 'Waiting for someone…'}
          {isYou && <span className="text-muted-foreground font-normal"> (you)</span>}
        </p>
        <p className="text-muted-foreground text-sm">{color === 'w' ? 'White' : 'Black'}</p>
      </div>
      {toMove && timeLeft === null && <span className="text-primary text-sm font-semibold">{isYou ? 'Your move' : 'To move'}</span>}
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

function statusText(g: Game): string {
  const name = (c: Color) => (g.you === c ? 'You' : ((c === 'w' ? g.white : g.black)?.name ?? (c === 'w' ? 'White' : 'Black')));
  if (g.status === 'cancelled') return 'This game was cancelled.';
  if (g.status === 'waiting') return g.yours ? 'Waiting for someone to join…' : 'This game needs a second player.';
  if (g.status === 'finished') {
    if (g.result === '1/2-1/2') return `Draw: ${g.reason}.`;
    const winner: Color = g.result === '1-0' ? 'w' : 'b';
    const loser: Color = winner === 'w' ? 'b' : 'w';
    if (g.reason === 'time') return `${name(loser)} ran out of time. ${name(winner)} ${g.you === winner ? 'win' : 'wins'}!`;
    if (g.reason === 'resignation') return `${name(loser)} resigned. ${name(winner)} ${g.you === winner ? 'win' : 'wins'}!`;
    return `Checkmate! ${name(winner)} ${g.you === winner ? 'win' : 'wins'}.`;
  }
  const check = new Chess(g.fen).inCheck() ? 'Check! ' : '';
  if (g.you === g.turn) return `${check}Your move`;
  if (g.you) return `${check}${name(g.turn)} is thinking…`;
  return `${check}${g.turn === 'w' ? 'White' : 'Black'} to move`;
}

/** The clock `spent` milliseconds after it was read: the running side's time goes down. */
function shownClock(clock: Clock | null, spent: number): Clock | null {
  if (!clock?.running) return clock;
  const side = clock.running === 'w' ? 'white' : 'black';
  return { ...clock, [side]: Math.max(0, clock[side] - spent) };
}

/** The clock right after `mover` moves, until the server answers: theirs stops (plus the increment), the other starts. */
function afterMove(clock: Clock | null, mover: Color): Clock | null {
  if (!clock) return null;
  const side = mover === 'w' ? 'white' : 'black';
  const bonus = clock.running ? clock.increment * 1000 : 0;
  return { ...clock, [side]: clock[side] + bonus, running: mover === 'w' ? 'b' : 'w' };
}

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
