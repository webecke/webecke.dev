/**
 * Undertow in a Webecke Party room (shared/undertow/activity.ts): its own screens, fed by
 * the room. The rules run on the server; a phone walks on the room's stream (`{ t: 'm' }`
 * ten times a second) and hears from it where the people its lamp can see are (`pos`) and
 * when a step was refused (`warp`). Everything else it sends is the room's `act`.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import type { UndertowStreamOut } from '../../../shared/undertow/activity';
import { maxMimics, type ClientMessage, type GameView, type Settings } from '../../../shared/undertow/online';
import type { StreamPort } from '../../party/stream';
import { Rules } from './Lobby';
import type { Moved } from './PlayField';
import { Screen } from './Screen';
import type { Snap } from './Stage';
import { UndertowTvScreen } from './TvGame';

export { UndertowBanner } from './Home';

export function UndertowPhone({
  view,
  room,
  send,
  stream,
  disabled,
  error,
}: {
  view: unknown;
  room: RoomView;
  send: (m: RoomMessage) => void;
  stream: StreamPort;
  disabled: boolean;
  error?: string | null;
}) {
  const g = useMemo(() => ({ ...(view as GameView), watching: room.watching }), [view, room.watching]);
  const game = room.activity?.game ?? 0;
  const snaps = useRef<Snap[]>([]);
  const [moved, setMoved] = useState<(Moved & { game: number }) | null>(null);
  const gameRef = useRef(game);
  gameRef.current = game;

  useEffect(
    () =>
      stream.listen((from, m) => {
        if (from !== null) return;
        const o = m as UndertowStreamOut;
        if (o?.t === 'pos' && Array.isArray(o.p)) {
          snaps.current.push({ at: performance.now(), p: o.p });
          if (snaps.current.length > 8) snaps.current.shift();
        } else if (o?.t === 'warp' && typeof o.x === 'number' && typeof o.y === 'number' && typeof o.warp === 'number')
          setMoved({ x: o.x, y: o.y, warp: o.warp, game: gameRef.current });
      }),
    [stream],
  );
  // Nothing is sent while nobody moves: on arriving, and after reconnecting, ask.
  useEffect(() => {
    if (!disabled) stream.send({ t: 'where' });
  }, [disabled, stream]);
  // A meeting or a new game moves everyone: forget where they were.
  useEffect(() => {
    snaps.current = [];
  }, [g.phase, game]);

  // Leaving the dive keeps you in the room: you count as gone, and watch the rest from the room's page.
  const leave = () => send({ t: 'act', m: { t: 'leave' } });
  const toRoom = (m: ClientMessage) => {
    if (m.t === 'm') stream.send(m);
    else send({ t: 'act', m });
  };
  const host = room.you !== null && room.you === room.host;
  return (
    <Screen
      game={g}
      send={toRoom}
      snaps={snaps}
      // The dive covers the room's page, so the room's errors show over it.
      error={error ?? null}
      onLeave={leave}
      onAgain={host ? () => send({ t: 'again' }) : undefined}
      moved={moved?.game === game ? moved : null}
      // Watching, and the end, sit in the room's page, under its own buttons and the winners.
      inline={!g.you || g.phase === 'over' || g.phase === 'cancelled'}
      tvHref={null}
    />
  );
}

export function UndertowSettings({ settings, players, onChange, disabled }: { settings: unknown; players: number; onChange: (s: unknown) => void; disabled?: boolean }) {
  const s = settings as Settings;
  return (
    <div className="flex flex-col gap-3">
      <Rules settings={s} players={players} disabled={!!disabled} onChange={onChange} />
      {s.mimics > maxMimics(players) && <p className="text-muted-foreground text-sm">{`${s.mimics} Mimics need at least ${s.mimics * 3 + 1} players.`}</p>}
    </div>
  );
}

export function UndertowTv({ view, room, connected, corner }: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode }) {
  const g = useMemo(() => ({ ...(view as GameView), watching: room.watching }), [view, room.watching]);
  return <UndertowTvScreen code={room.code} g={g} connected={connected} corner={corner} />;
}
