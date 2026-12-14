/**
 * One online game (/tack/g/<id>), live over a WebSocket: the other player's moves show up
 * as they're made. Share the link to invite someone (anyone signed in can join a game
 * that's waiting) or to let people watch. When a round ends, both players can ask for a
 * rematch, which swaps who goes first.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, ButtonLink, Dialog } from '@webecke/ui';
import { Check, Eye, Flag, LoaderCircle, LogIn, RotateCcw, Share2, Swords, WifiOff, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { GameView } from '../../../shared/tack/online';
import { other, replay, type Game, type Mark } from '../../../shared/tack/rules';
import { BOARD_NAMES, TackBoard } from './Board';
import { HowToPlay, PlayersBar, TackPage, VARIANT_NAMES } from './parts';
import { useGameSocket } from './useGameSocket';

export function OnlinePlay({ id }: { id: string }) {
  const { user, loading, login } = useUser();
  const sock = useGameSocket(id, loading ? undefined : (user?.id ?? ''));
  const view = sock.game;
  // A move shows at once; the game's answer replaces it a moment later.
  const [pending, setPending] = useState<{ cell: number; ply: number } | null>(null);
  useEffect(() => setPending(null), [view, sock.error]);
  const game = useMemo<Game | null>(() => {
    if (!view) return null;
    const moves = pending && pending.ply === view.moves.length ? [...view.moves, pending.cell] : view.moves;
    return replay(view.variant, moves) ?? replay(view.variant, view.moves);
  }, [view, pending]);
  const [resigning, setResigning] = useState(false);
  const [copied, setCopied] = useState(false);

  if (sock.gone)
    return (
      <TackPage title="Tack">
        <p className="py-8 text-center text-lg">This game doesn’t exist. Games nobody opens for a month are cleared away.</p>
        <ButtonLink href="/tack">Back to Tack</ButtonLink>
      </TackPage>
    );
  if (!view || !game)
    return (
      <TackPage title="Tack">
        <p className="text-muted-foreground flex items-center gap-2 py-10">
          <LoaderCircle className="size-5 animate-spin" /> Loading the game…
        </p>
      </TackPage>
    );

  const playing = view.you !== null;
  const canPlay = view.status === 'active' && view.you === game.turn && sock.connected && !pending;
  function move(cell: number) {
    if (!view || !canPlay) return;
    setPending({ cell, ply: view.moves.length });
    sock.send({ t: 'move', cell, ply: view.moves.length });
  }

  async function share() {
    const url = location.href;
    if (navigator.share) {
      await navigator.share({ title: 'Play Tack with me', url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const name = (m: Mark) => view.players[m]?.name ?? (m === 'X' ? 'X' : 'O');
  const side = (m: Mark) => {
    const p = view.players[m];
    return p ? { name: p.name, picture: p.picture, person: true, score: view.series[m] } : { name: 'Waiting…', score: view.series[m] };
  };

  return (
    <TackPage title={`${VARIANT_NAMES[view.variant]} online`} action={<WatchCount n={view.watching} />}>
      <PlayersBar x={side('X')} o={side('O')} draws={view.series.draws} turn={view.status === 'active' ? game.turn : null} you={view.you} />
      <div className="flex min-h-14 flex-col items-center justify-center text-center" aria-live="polite">
        <p className="text-2xl font-bold">{headline(view, game, name)}</p>
        <p className="text-muted-foreground">{subline(view, game, name)}</p>
      </div>

      {!sock.connected && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <WifiOff className="size-4" /> Reconnecting…
        </p>
      )}
      {sock.error && <Alert variant="destructive" className="w-full max-w-sm sm:max-w-[30rem]">{sock.error}</Alert>}

      {view.status !== 'waiting' && view.status !== 'cancelled' && <TackBoard game={game} canPlay={canPlay} onPlay={move} />}

      <div className="flex w-full max-w-sm flex-col gap-2 sm:max-w-[30rem]">
        {view.status === 'waiting' && !playing && (user ? (
          <Button size="lg" onClick={() => sock.send({ t: 'join' })} disabled={!sock.connected}>
            <Swords /> Join and play {view.players.X ? 'second' : 'first'}
          </Button>
        ) : (
          <Button size="lg" onClick={() => login()}>
            <LogIn /> Sign in to join
          </Button>
        ))}
        {view.status === 'finished' && playing && <RematchButton view={view} name={name} onClick={() => sock.send({ t: 'rematch' })} disabled={!sock.connected} />}
        <Button size="lg" variant={view.status === 'waiting' && view.host ? 'default' : 'outline'} onClick={share}>
          {copied ? <Check /> : <Share2 />} {copied ? 'Link copied' : view.status === 'waiting' && view.host ? 'Share the link to invite someone' : 'Share the link'}
        </Button>
        {view.status === 'active' && playing && (
          <Button variant="ghost" onClick={() => setResigning(true)}>
            <Flag /> Resign
          </Button>
        )}
        {view.status === 'waiting' && view.host && (
          <Button variant="ghost" onClick={() => sock.send({ t: 'cancel' })} disabled={!sock.connected}>
            <X /> Cancel this game
          </Button>
        )}
        {view.status === 'cancelled' && <ButtonLink href="/tack">Back to Tack</ButtonLink>}
      </div>

      <HowToPlay variant={view.variant} />

      <Dialog
        open={resigning}
        onClose={() => setResigning(false)}
        title="Resign this round?"
        description={`${view.you ? name(other(view.you)) : 'They'} win${view.you ? 's' : ''} this round. You can still ask for a rematch.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setResigning(false)}>
              Keep playing
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                sock.send({ t: 'resign' });
                setResigning(false);
              }}
            >
              <Flag /> Resign
            </Button>
          </>
        }
      />
    </TackPage>
  );
}

function WatchCount({ n }: { n: number }) {
  if (n === 0) return null;
  return (
    <span className="text-muted-foreground flex items-center gap-1 text-sm" aria-label={`${n} watching`}>
      <Eye className="size-4" /> {n}
    </span>
  );
}

function headline(view: GameView, game: Game, name: (m: Mark) => string): string {
  switch (view.status) {
    case 'waiting':
      return view.host ? 'Waiting for someone to join' : `${name(view.players.X ? 'X' : 'O')} wants a game`;
    case 'cancelled':
      return 'This game was cancelled';
    case 'active':
      return view.you === game.turn ? 'Your turn' : view.you ? `${name(game.turn)}’s turn` : `${name(game.turn)}’s turn (${game.turn})`;
    case 'finished': {
      const e = view.ending!;
      if (e.winner === 'draw') return 'It’s a draw!';
      if (view.you) return e.winner === view.you ? 'You win!' : `${name(e.winner)} wins`;
      return `${name(e.winner)} wins!`;
    }
  }
}

function subline(view: GameView, game: Game, name: (m: Mark) => string): string {
  if (view.status === 'waiting') return view.host ? 'Anyone signed in can join from the link, or from the lobby.' : 'Join to play, or wait here to watch.';
  if (view.status === 'finished') {
    const e = view.ending!;
    if (e.winner !== 'draw' && e.reason === 'resigned') return `${name(other(e.winner))} resigned.`;
    return view.round > 1 ? `Round ${view.round}` : '';
  }
  if (view.status === 'active' && view.variant === 'ultimate') {
    const who = view.you === game.turn ? 'Play' : 'They play';
    return game.active === null ? `${who} in any open board` : `${who} in the ${BOARD_NAMES[game.active]} board`;
  }
  return view.round > 1 && view.status === 'active' ? `Round ${view.round}` : '';
}

function RematchButton({ view, name, onClick, disabled }: { view: GameView; name: (m: Mark) => string; onClick: () => void; disabled: boolean }) {
  const me = view.you!;
  const them = other(me);
  if (view.rematch.includes(me))
    return (
      <Button size="lg" disabled>
        <LoaderCircle className="animate-spin" /> Waiting for {name(them)} to say yes…
      </Button>
    );
  return (
    <Button size="lg" onClick={onClick} disabled={disabled}>
      <RotateCcw /> {view.rematch.includes(them) ? `${name(them)} wants a rematch: play again` : 'Rematch'}
    </Button>
  );
}
