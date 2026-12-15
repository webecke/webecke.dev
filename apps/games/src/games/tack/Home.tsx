/**
 * Tack's front page (/tack): a big New game button (it opens the step-by-step flow,
 * NewGame.tsx), then
 *
 * - Continue: your unfinished games, on this phone and online, your move first;
 * - Join a game: online games waiting for a second player;
 * - Watch: other people's games from the last two weeks;
 * - your records, in short.
 *
 * Online games refresh every few seconds. On a desktop the lists sit in two columns.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, ButtonLink, buttonVariants } from '@webecke/ui';
import { ChevronRight, LoaderCircle, LogIn, Plus, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { LEVELS } from '../../../shared/tack/ai';
import { emptyTally, type Lobby, type Records, type Tally } from '../../../shared/tack/online';
import { VARIANTS, replay } from '../../../shared/tack/rules';
import { Link } from '../../router';
import { usePoll } from '../chess/hooks';
import { getLobby, getRecords, sendResults } from './api';
import { ChalkMark } from './chalk';
import { COMPUTERS, ComputerFace } from './computers';
import { GameList, LocalRow, OnlineRow } from './lists';
import { ChalkHeading, HowToPlay, TackPage, TallyLine } from './parts';
import { listLocal } from './storage';

const add = (a: Tally, b: Tally): Tally => ({ wins: a.wins + b.wins, losses: a.losses + b.losses, draws: a.draws + b.draws });

export function TackHome() {
  const { user, loading } = useUser();
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [records, setRecords] = useState<Records | null>(null);
  const local = useMemo(() => listLocal((v, moves) => !!replay(v, moves)?.result), []);

  usePoll(
    () =>
      getLobby()
        .then((l) => {
          setLobby(l);
          setLobbyError(null);
        })
        .catch((e: Error) => setLobbyError(e.message)),
    5000,
    !loading,
  );

  // Signed in: send any games against the computer played signed out, then show the records.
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

  // Your unfinished online games: your move first, then waiting for someone to join, then their move.
  const mine = (lobby?.mine ?? []).filter((g) => g.status === 'active' || g.status === 'waiting').sort((a, b) => rank(a) - rank(b));
  function rank(g: Lobby['mine'][number]): number {
    if (g.status === 'active') return g.turn === g.you ? 0 : 2;
    return 1;
  }
  const yourMove = mine.filter((g) => g.status === 'active' && g.turn === g.you);
  const otherMine = mine.filter((g) => !yourMove.includes(g));

  return (
    <TackPage wide title="Tack" back="/" backLabel="All games">
      <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="flex flex-col gap-6">
          <Hero />

          <section className="flex flex-col gap-2">
            <ChalkHeading>Continue</ChalkHeading>
            <GameList empty="No games going. Start one above.">
              {[
                ...yourMove.map((g) => <OnlineRow key={g.id} game={g} kind="mine" />),
                ...local.map((s) => <LocalRow key={`${s.variant}:${s.opponent}`} saved={s} />),
                ...otherMine.map((g) => <OnlineRow key={g.id} game={g} kind="mine" />),
              ]}
            </GameList>
            {!lobby && !lobbyError && user && <Loading text="Loading your online games…" />}
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-2">
            <ChalkHeading>Join a game</ChalkHeading>
            {lobbyError && !lobby ? (
              <Alert variant="destructive"><AlertDescription>{lobbyError}</AlertDescription></Alert>
            ) : !lobby ? (
              <Loading text="Looking for games…" />
            ) : (
              <GameList empty="Nobody’s waiting for a game right now. Start one and send someone the link.">
                {lobby.waiting.map((g) => (
                  <OnlineRow key={g.id} game={g} kind="join" />
                ))}
              </GameList>
            )}
          </section>

          {lobby && lobby.live.length > 0 && (
            <section className="flex flex-col gap-2">
              <ChalkHeading>Watch</ChalkHeading>
              <GameList>
                {lobby.live.map((g) => (
                  <OnlineRow key={g.id} game={g} kind="watch" />
                ))}
              </GameList>
            </section>
          )}

          <RecordsCard signedIn={!!user} loading={loading} records={records} />
          <HowToPlay variant="ultimate" />
        </div>
      </div>
    </TackPage>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <p className="text-muted-foreground flex items-center gap-2 py-1">
      <LoaderCircle className="size-4 animate-spin" /> {text}
    </p>
  );
}

/** The big start: a doodle of the game, and New game. */
function Hero() {
  return (
    <div className="chalk-card flex flex-col gap-4 p-5">
      <div className="flex items-center gap-4">
        <div className="relative grid size-20 shrink-0 grid-cols-3 grid-rows-3 gap-1" aria-hidden>
          {(['X', null, 'O', null, 'X', null, 'O', null, 'X'] as const).map((m, i) => (
            <span key={i} className="border-foreground/25 flex items-center justify-center rounded-sm border">
              {m && <ChalkMark mark={m} className="size-full" />}
            </span>
          ))}
        </div>
        <div className="min-w-0">
          <p className="chalk-text font-heading text-2xl leading-tight font-bold">Tic-tac-toe, and then some</p>
          <p className="text-muted-foreground">Classic or ultimate. Play the computer, a friend here, or anyone online.</p>
        </div>
      </div>
      <ButtonLink href="/tack/new" size="lg" className="text-lg">
        <Plus /> New game
      </ButtonLink>
    </div>
  );
}

function RecordsCard({ signedIn, loading, records }: { signedIn: boolean; loading: boolean; records: Records | null }) {
  const { login } = useUser();
  if (loading) return null;
  if (!signedIn)
    return (
      <section className="chalk-card flex flex-col items-start gap-3 p-4">
        <ChalkHeading>Your records</ChalkHeading>
        <p className="text-muted-foreground">Sign in to keep your wins and losses, online and against each computer. Games you play now count when you do.</p>
        <Button variant="outline" className="bg-transparent" onClick={() => login()}>
          <LogIn /> Sign in
        </Button>
      </section>
    );
  const online = records ? VARIANTS.reduce((t, v) => add(t, records.online[v]), emptyTally()) : null;
  return (
    <section className="chalk-card flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <ChalkHeading>Your records</ChalkHeading>
        <Link href="/tack/records" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          <Trophy /> All records <ChevronRight className="size-4" />
        </Link>
      </div>
      {!records ? (
        <Loading text="Loading…" />
      ) : (
        <ul className="flex flex-col gap-2">
          {LEVELS.map((l) => (
            <li key={l} className="flex items-center gap-3">
              <ComputerFace level={l} className="size-8" />
              <span className="min-w-0 flex-1 truncate">{COMPUTERS[l].name}</span>
              <TallyLine tally={VARIANTS.reduce((t, v) => add(t, records.computer[v][l]), emptyTally())} />
            </li>
          ))}
          <li className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center">
              <ChalkMark mark="X" className="size-6" />
            </span>
            <span className="min-w-0 flex-1 truncate">Online</span>
            <TallyLine tally={online!} />
          </li>
        </ul>
      )}
    </section>
  );
}
