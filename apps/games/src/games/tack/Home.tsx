/**
 * Tack's front page (/tack): pick classic or ultimate, then play the computer, a friend
 * on this phone, or someone online. The lobby lists your online games, games waiting for
 * someone to join, and games to watch; it refreshes every few seconds.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, buttonVariants, cn } from '@webecke/ui';
import { Bot, Eye, Globe, LoaderCircle, LogIn, Swords, Trophy, Users } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { LEVELS } from '../../../shared/tack/ai';
import type { Lobby, LobbyGame, Records, SidePick } from '../../../shared/tack/online';
import { VARIANTS } from '../../../shared/tack/rules';
import { Link, navigate } from '../../router';
import { ago, usePoll } from '../chess/hooks';
import { getLobby, getRecords, sendResults, startGame } from './api';
import { MarkIcon } from './Board';
import { HowToPlay, LEVEL_NAMES, Picker, TackPage, VARIANT_NAMES, tallyText } from './parts';
import { loadPrefs, savePrefs, type Prefs } from './storage';

export function TackHome() {
  const { user, loading: userLoading, login } = useUser();
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const setPrefs = (p: Partial<Prefs>) => {
    const next = { ...prefs, ...p };
    setPrefsState(next);
    savePrefs(next);
  };
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [records, setRecords] = useState<Records | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  usePoll(
    () =>
      getLobby()
        .then((l) => {
          setLobby(l);
          setLobbyError(null);
        })
        .catch((e: Error) => setLobbyError(e.message)),
    5000,
    !userLoading,
  );

  // Signed in: send any games against the computer played signed out, then show the record.
  useEffect(() => {
    if (!user) return;
    let live = true;
    void sendResults()
      .then(getRecords)
      .then((r) => live && setRecords(r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [user]);

  async function start() {
    setStarting(true);
    setStartError(null);
    try {
      navigate(`/tack/g/${await startGame(prefs.variant, prefs.side)}`);
    } catch (e) {
      setStartError((e as Error).message);
      setStarting(false);
    }
  }

  const record = records?.computer[prefs.variant][prefs.level];

  return (
    <TackPage
      title="Tack"
      back="/"
      backLabel="All games"
      action={
        user && (
          <Link href="/tack/records" className={buttonVariants({ variant: 'ghost' })}>
            <Trophy /> Records
          </Link>
        )
      }
    >
      <div className="flex w-full max-w-sm flex-col gap-4 sm:max-w-[30rem]">
        <Picker
          label="Which game"
          value={prefs.variant}
          onChange={(variant) => setPrefs({ variant })}
          options={VARIANTS.map((v) => ({ value: v, label: VARIANT_NAMES[v] }))}
        />
        <p className="text-muted-foreground -mt-1 text-center text-sm">
          {prefs.variant === 'classic' ? 'Tic-tac-toe: three in a row wins.' : 'Nine boards in one. Where you play sends the other player.'}
        </p>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="size-5" /> Play the computer
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Picker label="How hard" value={prefs.level} onChange={(level) => setPrefs({ level })} options={LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }))} />
            <Button size="lg" onClick={() => navigate(`/tack/play/${prefs.variant}/${prefs.level}`)}>
              Play {LEVEL_NAMES[prefs.level].toLowerCase()}
            </Button>
            <p className="text-muted-foreground text-center text-sm">
              {user ? (record ? `Your record: ${tallyText(record)}` : 'Loading your record…') : 'Sign in to keep your record. Games you play now count when you do.'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="size-5" /> Two players, one phone
            </CardTitle>
            <CardDescription>Take turns on this phone.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button size="lg" variant="outline" className="w-full" onClick={() => navigate(`/tack/play/${prefs.variant}/friend`)}>
              Play a friend
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="size-5" /> Play online
            </CardTitle>
            <CardDescription>Start a game and share the link, or join one below. Anyone with the link can watch.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {user ? (
              <>
                <Picker
                  label="Play as"
                  value={prefs.side}
                  onChange={(side: SidePick) => setPrefs({ side })}
                  options={[
                    { value: 'X', label: <><MarkIcon mark="X" className="size-5" /> First</> },
                    { value: 'random', label: 'Random' },
                    { value: 'O', label: <><MarkIcon mark="O" className="size-5" /> Second</> },
                  ]}
                />
                <Button size="lg" onClick={start} disabled={starting}>
                  {starting ? <LoaderCircle className="animate-spin" /> : <Swords />} Start {prefs.variant === 'ultimate' ? 'an ultimate' : 'a classic'} game
                </Button>
                {startError && <Alert variant="destructive">{startError}</Alert>}
              </>
            ) : (
              <Button size="lg" onClick={() => login()} disabled={userLoading}>
                <LogIn /> Sign in to play online
              </Button>
            )}
          </CardContent>
        </Card>

        <LobbyList lobby={lobby} error={lobbyError} />

        <HowToPlay variant={prefs.variant} />
      </div>
    </TackPage>
  );
}

function LobbyList({ lobby, error }: { lobby: Lobby | null; error: string | null }) {
  if (error && !lobby) return <Alert variant="destructive">{error}</Alert>;
  if (!lobby)
    return (
      <p className="text-muted-foreground flex items-center justify-center gap-2 py-6">
        <LoaderCircle className="size-5 animate-spin" /> Loading games…
      </p>
    );
  return (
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
      <Section title="Waiting for someone to join">
        {lobby.waiting.length === 0 ? (
          <p className="text-muted-foreground py-1">No open games right now. Start one above!</p>
        ) : (
          lobby.waiting.map((g) => (
            <GameRow key={g.id} game={g}>
              <Badge>Join</Badge>
            </GameRow>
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
  );
}

function mineLabel(g: LobbyGame): string {
  if (g.status === 'waiting') return 'Waiting';
  if (g.status === 'finished') return 'Round over';
  return g.turn === g.you ? 'Your move' : 'Their move';
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-bold">{title}</h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </section>
  );
}

/** A game as a whole-row link: who's playing, which board, how far along. */
function GameRow({ game, children }: { game: LobbyGame; children: ReactNode }) {
  const x = game.players.X?.name;
  const o = game.players.O?.name;
  const title = game.status === 'waiting' ? `${x ?? o} wants a game` : `${x ?? '?'} vs ${o ?? '?'}`;
  const detail =
    game.status === 'waiting'
      ? `${VARIANT_NAMES[game.variant]} · plays ${x ? 'first' : 'second'} · ${ago(game.createdAt)}`
      : `${VARIANT_NAMES[game.variant]} · ${game.round > 1 ? `round ${game.round} · ` : ''}${game.moves} moves · ${ago(game.updatedAt)}`;
  return (
    <li>
      <Link
        href={`/tack/g/${game.id}`}
        className={cn('bg-card shadow-card flex min-h-14 items-center gap-3 rounded-lg border p-3', 'active:bg-muted focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none')}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{title}</p>
          <p className="text-muted-foreground text-sm">{detail}</p>
        </div>
        {children}
      </Link>
    </li>
  );
}
