/**
 * One online game (/tack/g/<id>), live over a WebSocket: the other player's moves show up
 * as they're made.
 *
 * While it waits for a second player, the person who started it sees the invite: the
 * link, with Share and Copy. Anyone signed in who opens the link can take the empty
 * seat; once both seats are taken, everyone else who opens it watches. When a round
 * ends, both players can ask for a rematch, which swaps who goes first. Forfeiting
 * gives the round to the other player.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, ButtonLink, Dialog, Input } from '@webecke/ui';
import { Check, Copy, Eye, Flag, LoaderCircle, LogIn, Plus, RotateCcw, Share2, Swords, WifiOff, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { GameView } from '../../../shared/tack/online';
import { other, replay, type Game, type Mark } from '../../../shared/tack/rules';
import { BOARD_NAMES, TackBoard } from './Board';
import { ChalkMark } from './chalk';
import { ChalkHeading, GameLayout, HowToPlay, PlayersBar, ResultPanel, Status, TackPage, VARIANT_NAMES, type Side } from './parts';
import { useGameSocket } from './useGameSocket';
import { EmoteBar, EmoteFloats, useEmotes } from '../../emotes/Emotes';
import { WaitingToast } from '../../components/WaitingToast';
import { trackPlay } from '../../plays';
import { TurnPings, useAskForTurns } from '../../components/TurnPings';

export function OnlinePlay({ id }: { id: string }) {
  const { user, loading, login } = useUser();
  const askForTurns = useAskForTurns();
  const emotes = useEmotes();
  const sock = useGameSocket(id, loading ? undefined : (user?.id ?? ''), emotes.onOther);
  const view = sock.game;
  // A move shows at once; the game's answer replaces it a moment later.
  const [pending, setPending] = useState<{ cell: number; ply: number } | null>(null);
  useEffect(() => setPending(null), [view, sock.error]);
  const game = useMemo<Game | null>(() => {
    if (!view) return null;
    const moves = pending && pending.ply === view.moves.length ? [...view.moves, pending.cell] : view.moves;
    return replay(view.variant, moves) ?? replay(view.variant, view.moves);
  }, [view, pending]);
  const [forfeiting, setForfeiting] = useState(false);
  // A go for each player when the second one sits down, and for each rematch (the round
  // goes up). Watchers don't count; the key skips reconnects and reloads.
  const counts = !!view && view.you !== null && (view.status === 'active' || view.status === 'finished');
  const round = view?.round;
  useEffect(() => {
    if (counts) trackPlay('tack', `online:${id}:${round}`);
  }, [counts, id, round]);

  if (sock.gone)
    return (
      <TackPage title="Tack">
        <p className="py-8 text-center text-lg">This game doesn’t exist. Games nobody opens for a month are cleared away.</p>
        <ButtonLink href="/tack/new" className="self-center">
          <Plus /> Start a new game
        </ButtonLink>
      </TackPage>
    );
  if (!view || !game)
    return (
      <TackPage title="Tack">
        <p className="text-muted-foreground flex items-center justify-center gap-2 py-10">
          <LoaderCircle className="size-5 animate-spin" /> Loading the game…
        </p>
      </TackPage>
    );

  const playing = view.you !== null;
  const canPlay = view.status === 'active' && view.you === game.turn && sock.connected && !pending;
  function move(cell: number) {
    if (!view || !canPlay) return;
    askForTurns();
    setPending({ cell, ply: view.moves.length });
    sock.send({ t: 'move', cell, ply: view.moves.length });
  }

  const name = (m: Mark) => view.players[m]?.name ?? m;
  const side = (m: Mark): Side => {
    const p = view.players[m];
    return p ? { name: p.name, picture: p.picture, person: true, emote: view.emotes[m], note: view.you === m ? 'You' : undefined, score: view.series[m] } : { name: 'Empty seat', note: 'Waiting…', score: view.series[m] };
  };
  const title = `${VARIANT_NAMES[view.variant]} online`;
  const connection = (
    <>
      {!sock.connected && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <WifiOff className="size-4" /> Reconnecting…
        </p>
      )}
      {sock.error && <Alert variant="destructive"><AlertDescription>{sock.error}</AlertDescription></Alert>}
    </>
  );

  // Waiting for a second player: the invite (for whoever started it), or a seat to take.
  if (view.status === 'waiting' || view.status === 'cancelled') {
    const host = view.players.X ?? view.players.O;
    const hostMark: Mark = view.players.X ? 'X' : 'O';
    return (
      <TackPage title={title} action={<WatchCount n={view.watching} />}>
        <div className="step-in flex w-full flex-col gap-4">
          {view.status === 'cancelled' ? (
            <>
              <Status title="This game was cancelled" />
              <ButtonLink href="/tack/new" size="lg" className="sm:self-start">
                <Plus /> Start a new game
              </ButtonLink>
            </>
          ) : view.host ? (
            <>
              <Status title="Invite someone" detail={`You play ${hostMark === 'X' ? 'first, as X' : 'second, as O'}. The game starts when they open the link.`} />
              <Invite />
              <TurnPings />
              <p className="text-muted-foreground text-sm">
                Anyone signed in who opens the link first takes the other seat. After that, anyone with the link can watch. The game also shows under “Join a game” on
                Tack’s page.
              </p>
              <p className="text-muted-foreground flex items-center gap-2" aria-live="polite">
                <LoaderCircle className="size-4 animate-spin" /> Waiting for someone to join…
              </p>
              {connection}
              <Button variant="ghost" className="sm:self-start" onClick={() => sock.send({ t: 'cancel' })} disabled={!sock.connected}>
                <X /> Cancel this game
              </Button>
            </>
          ) : (
            <>
              <Status title={`${host?.name ?? 'Someone'} wants a game`} detail={`${VARIANT_NAMES[view.variant]}. You’d play ${hostMark === 'X' ? 'second, as O' : 'first, as X'}.`} />
              <div className="chalk-card flex items-center gap-3 p-4">
                <ChalkMark mark={other(hostMark)} className="size-12" />
                <p className="flex-1">Take the empty seat to play. Or stay on this page to watch once someone else joins.</p>
              </div>
              {connection}
              {user ? (
                <Button size="lg" className="sm:self-start sm:px-10" onClick={() => (askForTurns(), sock.send({ t: 'join' }))} disabled={!sock.connected}>
                  <Swords /> Join and play
                </Button>
              ) : (
                <Button size="lg" className="sm:self-start sm:px-10" onClick={() => login()} disabled={loading}>
                  <LogIn /> Sign in to join
                </Button>
              )}
            </>
          )}
          <HowToPlay variant={view.variant} />
        </div>
      </TackPage>
    );
  }

  const e = view.ending;
  let status: string;
  let detail = '';
  if (view.status === 'finished' && e) {
    if (e.winner === 'draw') status = 'It’s a draw!';
    else if (view.you) status = e.winner === view.you ? 'You win!' : `${name(e.winner)} wins`;
    else status = `${name(e.winner)} wins!`;
    if (e.winner !== 'draw' && e.reason === 'resigned') detail = view.you === other(e.winner) ? 'You forfeited.' : `${name(other(e.winner))} forfeited.`;
    else if (view.round > 1) detail = `Round ${view.round}`;
  } else {
    status = view.you === game.turn ? 'Your turn' : view.you ? `${name(game.turn)}’s turn` : `${name(game.turn)}’s turn (${game.turn})`;
    if (view.variant === 'ultimate') {
      const who = view.you === game.turn ? 'Play' : view.you ? 'They play' : 'Playing';
      detail = game.active === null ? `${who} in any open board` : `${who} in the ${BOARD_NAMES[game.active]} board`;
    } else if (view.round > 1) detail = `Round ${view.round}`;
  }
  const won = view.status === 'finished' && !!e && e.winner !== 'draw' && e.winner === view.you;

  return (
    <TackPage wide title={title} action={<WatchCount n={view.watching} />}>
      <GameLayout
        players={<PlayersBar x={side('X')} o={side('O')} draws={view.series.draws} turn={view.status === 'active' ? game.turn : null} />}
        status={<Status title={status} detail={detail} />}
        board={<TackBoard game={game} canPlay={canPlay} onPlay={move} ended={view.status !== 'active'} />}
      >
        {connection}
        {view.status === 'finished' && playing && (
          <ResultPanel title="Another round?" celebrate={won} burst={`${view.id}:${view.round}`}>
            <EmoteBar emotes={emotes} you={view.you!} onEmote={(emote) => sock.send({ t: 'emote', emote })} disabled={!sock.connected}>
              <RematchButton view={view} name={name} onClick={() => sock.send({ t: 'rematch' })} disabled={!sock.connected} />
            </EmoteBar>
            <ButtonLink href="/tack/new" variant="ghost">
              <Plus /> New game
            </ButtonLink>
          </ResultPanel>
        )}
        {view.status === 'active' && playing && (
          <Button variant="ghost" className="lg:self-start" onClick={() => setForfeiting(true)}>
            <Flag /> Forfeit
          </Button>
        )}
        {!playing && (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Eye className="size-4" /> You’re watching. Moves show up as they’re made.
          </p>
        )}
        <div className="flex flex-col gap-2">
          <ChalkHeading className="text-base">Invite people to watch</ChalkHeading>
          <Invite compact />
        </div>
        <HowToPlay variant={view.variant} />
      </GameLayout>
      {view.status === 'finished' && view.you && <WaitingToast asked={view.rematch.includes(view.you)} names={[name(other(view.you))]} />}
      <EmoteFloats emotes={emotes} who={(from) => view.players[from as Mark] ?? null} left={view.you ?? 'X'} />

      <Dialog
        open={forfeiting}
        onClose={() => setForfeiting(false)}
        title="Forfeit this round?"
        description={`${view.you ? name(other(view.you)) : 'They'} win${view.you ? 's' : ''} this round, and it counts as a loss in your records. You can still ask for a rematch.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setForfeiting(false)}>
              Keep playing
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                sock.send({ t: 'resign' });
                setForfeiting(false);
              }}
            >
              <Flag /> Forfeit
            </Button>
          </>
        }
      />
    </TackPage>
  );
}

/** This game's link, with Share (where the phone has it) and Copy. */
function Invite({ compact = false }: { compact?: boolean }) {
  const url = location.href;
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === 'function';
  async function copy() {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  async function share() {
    await navigator.share({ title: 'Play Tack with me', url }).catch(() => {});
  }
  return (
    <div className={compact ? 'flex flex-col gap-2' : 'chalk-card flex flex-col gap-3 p-4'}>
      <Input readOnly value={url} aria-label="Link to this game" onFocus={(e) => e.currentTarget.select()} className="bg-white/5 font-mono text-sm" />
      <div className="flex gap-2">
        {canShare && (
          <Button size={compact ? 'default' : 'lg'} className="flex-1" onClick={share}>
            <Share2 /> Share
          </Button>
        )}
        <Button size={compact ? 'default' : 'lg'} variant={canShare ? 'outline' : 'default'} className={canShare ? 'flex-1 bg-transparent' : 'flex-1'} onClick={copy}>
          {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy link'}
        </Button>
      </div>
    </div>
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

function RematchButton({ view, name, onClick, disabled }: { view: GameView; name: (m: Mark) => string; onClick: () => void; disabled: boolean }) {
  const me = view.you!;
  const them = other(me);
  if (view.rematch.includes(me))
    return (
      <Button size="lg" className="flex-1" disabled>
        <LoaderCircle className="animate-spin" /> Waiting…
      </Button>
    );
  return (
    <Button size="lg" className="flex-1" onClick={onClick} disabled={disabled}>
      <RotateCcw /> {view.rematch.includes(them) ? `${name(them)} wants a rematch: play` : 'Rematch'}
    </Button>
  );
}
