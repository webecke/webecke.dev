/**
 * An online game (/undertow/<CODE>): the live connection to its Durable Object, and the
 * game on screen. Where people are arrives ten times a second and goes straight to the
 * stage, past React.
 */
import { useUser } from '@webecke/sdk/react';
import { ButtonLink } from '@webecke/ui';
import { LoaderCircle, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import type { ClientMessage, GameView, Pos } from '../../../shared/undertow/online';
import { navigate } from '../../router';
import { useLiveSocket } from '../../useLiveSocket';
import { UndertowPage } from './parts';
import { Screen } from './Screen';
import type { Snap } from './Stage';
import { forgetLastGame, saveLastGame } from './storage';
import { trackPlay } from '../../plays';

export function UndertowGame({ code }: { code: string }) {
  const { user, loading } = useUser();
  const snaps = useRef<Snap[]>([]);
  const onOther = useCallback((m: unknown) => {
    const msg = m as { t?: string; p?: Pos[] };
    if (msg.t !== 'pos' || !Array.isArray(msg.p)) return;
    snaps.current.push({ at: performance.now(), p: msg.p });
    if (snaps.current.length > 8) snaps.current.shift();
  }, []);
  const { game, gone, connected, error, send } = useLiveSocket<GameView, ClientMessage>(`/api/undertow/games/${code}/socket`, loading ? undefined : (user?.id ?? ''), onOther);

  const playing = !!game?.you;
  useEffect(() => {
    if (playing && game?.phase !== 'cancelled') saveLastGame(code);
    if (game?.phase === 'cancelled') forgetLastGame(code);
  }, [playing, game?.phase, code]);
  // A go for each player once the game starts; the round goes up with each start at the
  // same code. Watchers don't count; the key skips reconnects and reloads.
  const counts = playing && (game?.phase === 'reveal' || game?.phase === 'play' || game?.phase === 'meeting');
  const round = game?.round;
  useEffect(() => {
    if (counts) trackPlay('undertow', `${code}:${round}`);
  }, [counts, code, round]);
  // A meeting moves everyone: forget where they were.
  useEffect(() => {
    snaps.current = [];
  }, [game?.phase]);

  if (gone)
    return (
      <UndertowPage title={`Game ${code}`}>
        <p className="text-lg">There’s no game with that code. Check it with the host.</p>
        <ButtonLink href="/undertow">Back to Undertow</ButtonLink>
      </UndertowPage>
    );
  if (!game)
    return (
      <UndertowPage title={`Game ${code}`}>
        <p className="text-muted-foreground flex items-center gap-2">
          <LoaderCircle className="animate-spin" /> Diving down to the station…
        </p>
      </UndertowPage>
    );
  const leave = () => {
    if (game.you && game.phase !== 'over') send({ t: 'leave' });
    forgetLastGame(code);
    navigate('/undertow');
  };
  return (
    <>
      <Screen game={game} send={send} snaps={snaps} error={error} onLeave={leave} />
      {!connected && (
        <div className="fixed inset-x-0 bottom-24 z-50 flex justify-center" role="status">
          <span className="flex items-center gap-2 rounded-full bg-black/80 px-4 py-2 text-sm text-white">
            <WifiOff className="size-4" /> Reconnecting…
          </span>
        </div>
      )}
    </>
  );
}
