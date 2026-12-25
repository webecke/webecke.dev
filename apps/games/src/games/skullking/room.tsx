/**
 * Letting people watch the score: the Share button on the game, which opens a room, shows
 * its code and how many are watching, and closes it. While a room is open this phone
 * sends it the whole game after every change, and again whenever it reconnects, so
 * scoring carries on with no signal and the room catches up. The room stays open from one
 * game to the next, so nobody has to join again.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, Dialog } from '@webecke/ui';
import { Eye, LoaderCircle, Share2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Ledger } from '../../../shared/skullking';
import type { RoomMessage, RoomView } from '../../../shared/skullking-room';
import { ApiError, api } from '../../api';
import { Invite } from '../../table/parts';
import { useLiveSocket } from '../../useLiveSocket';
import { loadRoom, saveRoom } from './storage';

export const roomSocket = (code: string) => `/api/skullking/rooms/${code}/socket`;

/** Closes this phone's room, if it has one, wherever it's called from. With no signal, the room closes by itself a day later. */
export function closeRoom() {
  const code = loadRoom();
  if (!code) return;
  saveRoom(null);
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${roomSocket(code)}`);
  const giveUp = setTimeout(() => ws.close(), 10_000);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'end' } satisfies RoomMessage));
  ws.onmessage = (e: MessageEvent<string>) => {
    const m = JSON.parse(e.data) as { t: string; game?: RoomView };
    // The first message is the room as it was; the next says it's closed.
    if (m.t !== 'state' || m.game?.ended) ws.close();
  };
  ws.onclose = () => clearTimeout(giveUp);
}

interface Props {
  game: Ledger;
  room: string | null;
  setRoom: (code: string | null) => void;
}

export function RoomButton({ game, room, setRoom }: Props) {
  const [open, setOpen] = useState(false);
  if (room) return <OpenRoom key={room} game={game} room={room} setRoom={setRoom} open={open} setOpen={setOpen} />;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Share2 /> Share
      </Button>
      <StartRoom open={open} onClose={() => setOpen(false)} onRoom={setRoom} />
    </>
  );
}

function StartRoom({ open, onClose, onRoom }: { open: boolean; onClose: () => void; onRoom: (code: string) => void }) {
  const { user, login } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function start() {
    if (!user) return login();
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>('/api/skullking/rooms', { method: 'POST' });
      saveRoom(code);
      onRoom(code);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return login();
      setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t open a room. Check your connection and try again.');
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Let people watch"
      description="Open a room, and anyone with its code can follow the score live on their own phone. Only you can change it."
      footer={
        <Button onClick={start} disabled={busy} autoFocus>
          {busy ? <LoaderCircle className="animate-spin" /> : <Eye />} {user ? 'Open a room' : 'Sign in to open a room'}
        </Button>
      }
    >
      <p className="text-muted-foreground">They’ll see the players’ names, bids and scores. They don’t need to sign in.</p>
      {error && (
        <Alert variant="destructive" className="mt-3">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </Dialog>
  );
}

function OpenRoom({ game, room, setRoom, open, setOpen }: Props & { room: string; open: boolean; setOpen: (v: boolean) => void }) {
  const { user, loading, login } = useUser();
  const live = useLiveSocket<RoomView, RoomMessage>(roomSocket(room), loading ? undefined : (user?.id ?? ''));
  const { connected, sendQuiet } = live;
  const yours = live.game?.yours ?? false;
  const over = live.gone || (live.game?.ended ?? false);

  useEffect(() => {
    if (connected && yours && !over) sendQuiet({ t: 'score', ledger: game });
  }, [connected, yours, over, game, sendQuiet]);
  useEffect(() => {
    if (!over) return;
    // Closed from somewhere else, or left for a day: this phone lets it go.
    saveRoom(null);
    setRoom(null);
  }, [over, setRoom]);

  const watching = live.game?.watching ?? 0;
  const wrongPerson = connected && live.game !== null && !yours;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} aria-label={`Room ${room.split('').join(' ')}, ${watching} watching`}>
        {connected ? <Eye /> : <LoaderCircle className="animate-spin" />}
        {/* On a phone the round's title needs the room: a tap shows the code. */}
        <span className="tracking-wider max-sm:hidden">{room} ·</span>
        <span className="tabular-nums">{watching}</span>
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="People can watch"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                closeRoom();
                setRoom(null);
                setOpen(false);
              }}
            >
              <X /> Close the room
            </Button>
            <Button onClick={() => setOpen(false)}>Done</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Invite game="skullking" code={room} title="Watch our Skull King score" />
          {wrongPerson ? (
            <Alert variant="destructive">
              <AlertDescription>
                The score isn’t updating for them: sign in as whoever opened this room.
                {!user && (
                  <Button size="sm" className="mt-2" onClick={() => login()}>
                    Sign in
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          ) : (
            <p className="text-muted-foreground" role="status">
              {!connected ? 'Reconnecting… keep scoring, and the room will catch up.' : watching === 0 ? 'Nobody’s watching yet.' : `${watching} watching now.`} The room stays open for your next game too.
            </p>
          )}
        </div>
      </Dialog>
    </>
  );
}
