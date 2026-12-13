/**
 * Chess's front page (/chess): start a game, join one that's waiting, carry on with your own, or
 * watch one being played. Anyone can look; starting and joining need a sign-in.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Label, NativeSelect, cn } from '@webecke/ui';
import { Eye, LoaderCircle, LogIn, Swords } from 'lucide-react';
import { useState } from 'react';
import { TIME_CONTROLS, timeControlLabel, type Color, type Game, type Lobby as LobbyData } from '../../../shared/chess';
import { api, postJson } from './api';
import { ago, linkTo, navigate, usePoll } from './hooks';

type Pick = Color | 'random';
const PICKS: { value: Pick; label: string }[] = [
  { value: 'w', label: 'White' },
  { value: 'random', label: 'Random' },
  { value: 'b', label: 'Black' },
];
/** The time picker's value: an index into TIME_CONTROLS, or 'none'. */
const NO_CLOCK = 'none';
const DEFAULT_TIME = String(TIME_CONTROLS.findIndex((t) => t.minutes === 10 && !t.increment));

export function Lobby() {
  const { user, loading: userLoading, login } = useUser();
  const [lobby, setLobby] = useState<LobbyData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<Pick>('random');
  const [time, setTime] = useState(DEFAULT_TIME);
  const [busy, setBusy] = useState<string | null>(null);

  usePoll(
    () =>
      api<LobbyData>('/api/chess/games')
        .then((l) => {
          setLobby(l);
          setError(null);
        })
        .catch((e: Error) => setError(e.message)),
    5000,
    !userLoading,
  );

  async function start() {
    setBusy('start');
    setError(null);
    try {
      const control = time === NO_CLOCK ? null : TIME_CONTROLS[Number(time)]!;
      const { game } = await postJson<{ game: Game }>('/api/chess/games', { color: pick, minutes: control?.minutes, increment: control?.increment });
      navigate(`/chess/g/${game.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function join(id: string) {
    setBusy(id);
    setError(null);
    try {
      await postJson(`/api/chess/games/${id}/join`);
      navigate(`/chess/g/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  const loading = !lobby && !error;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Start a game</CardTitle>
          <CardDescription>Anyone signed in can join it. Share the link to invite someone.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {user ? (
            <>
              <div className="bg-muted grid grid-cols-3 gap-1 rounded-lg p-1" role="group" aria-label="Play as">
                {PICKS.map((p) => (
                  <Button key={p.value} variant={pick === p.value ? 'default' : 'ghost'} aria-pressed={pick === p.value} onClick={() => setPick(p.value)}>
                    {p.label}
                  </Button>
                ))}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="time">Time for each player</Label>
                <NativeSelect id="time" className="w-full" value={time} onChange={(e) => setTime(e.target.value)}>
                  {TIME_CONTROLS.map((t, i) => (
                    <option key={t.label} value={String(i)}>
                      {t.label}
                    </option>
                  ))}
                  <option value={NO_CLOCK}>No clock</option>
                </NativeSelect>
              </div>
              <Button size="lg" onClick={start} disabled={busy !== null}>
                {busy === 'start' ? <LoaderCircle className="animate-spin" /> : <Swords />} Start game
              </Button>
            </>
          ) : (
            <Button size="lg" onClick={() => login()} disabled={userLoading}>
              <LogIn /> Sign in to play
            </Button>
          )}
        </CardContent>
      </Card>

      {error && <Alert variant="destructive">{error}</Alert>}

      {loading ? (
        <p className="text-muted-foreground flex items-center justify-center gap-2 py-10">
          <LoaderCircle className="size-5 animate-spin" /> Loading games…
        </p>
      ) : (
        lobby && (
          <>
            {lobby.mine.length > 0 && (
              <Section title="Your games">
                {lobby.mine.map((g) => (
                  <GameRow key={g.id} game={g}>
                    <Badge variant={g.status === 'active' && g.turn === g.you ? 'highlight' : 'secondary'}>{mineLabel(g)}</Badge>
                  </GameRow>
                ))}
              </Section>
            )}

            <Section title="Waiting for an opponent">
              {lobby.waiting.length === 0 ? (
                <p className="text-muted-foreground py-2">No open games right now. Start one above!</p>
              ) : (
                lobby.waiting.map((g) => (
                  <li key={g.id} className="bg-card shadow-card flex items-center gap-3 rounded-lg border p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{(g.white ?? g.black)?.name} wants a game</p>
                      <p className="text-muted-foreground text-sm">
                        You’d play {g.white ? 'black' : 'white'} · {timeControlLabel(g.clock)} · {ago(g.createdAt)}
                      </p>
                    </div>
                    <Button onClick={() => (user ? join(g.id) : login())} disabled={busy !== null}>
                      {busy === g.id && <LoaderCircle className="animate-spin" />}
                      Join
                    </Button>
                  </li>
                ))
              )}
            </Section>

            {lobby.live.length > 0 && (
              <Section title="Being played now">
                {lobby.live.map((g) => (
                  <GameRow key={g.id} game={g}>
                    <Eye className="text-muted-foreground size-5" aria-label="Watch" />
                  </GameRow>
                ))}
              </Section>
            )}
          </>
        )
      )}
    </>
  );
}

function mineLabel(g: Game): string {
  if (g.status === 'waiting') return 'Waiting for someone';
  return g.turn === g.you ? 'Your move' : 'Their move';
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-bold">{title}</h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </section>
  );
}

/** A game as a whole-row link: "Sam vs Alex", how far along, and something on the right. */
function GameRow({ game, children }: { game: Game; children: React.ReactNode }) {
  const names = `${game.white?.name ?? '?'} vs ${game.black?.name ?? '?'}`;
  return (
    <li>
      <a
        {...linkTo(`/chess/g/${game.id}`)}
        className={cn('bg-card shadow-card flex min-h-14 items-center gap-3 rounded-lg border p-3', 'active:bg-muted focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none')}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{game.status === 'waiting' ? 'Your open game' : names}</p>
          <p className="text-muted-foreground text-sm">
            {game.status === 'waiting' ? `Started ${ago(game.createdAt)}` : `Move ${Math.floor(game.ply / 2) + 1} · ${ago(game.updatedAt)}`} · {timeControlLabel(game.clock)}
          </p>
        </div>
        {children}
      </a>
    </li>
  );
}
