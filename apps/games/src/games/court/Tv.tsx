/**
 * The courtroom (/court/<CODE>/tv): the game for a big screen the whole room can see.
 * It connects with `?tv=1`, so the Worker connects it as nobody whoever is signed in
 * (worker/court/api.ts): it never shows anyone's answers before the jury sees them, and
 * it can't vote. The host can open it on a laptop and still play on their phone.
 *
 * It fills the screen without scrolling on a wide screen: a bar with the code and the
 * clock, Judge Roo over what's happening, and the case, the answers or the standings.
 * Everything grows with the screen (`data-tv` on <html>, styles.css), the screen stays
 * awake, and it can go full screen.
 */
import { Button, ButtonLink, cn } from '@webecke/ui';
import { Check, LoaderCircle, Maximize, Minimize, PenLine, WifiOff, X } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { ROUNDS, type ClientMessage, type GameView, type PlayerView } from '../../../shared/court/online';
import { useFullscreen, useTvScreen } from '../../tv';
import { useLiveSocket } from '../../useLiveSocket';
import { JudgeRoo } from './art';
import { CaseBoard, ClosingResults, ClosingVote, Standings, type Who } from './Bench';
import { Countdown, Face, pts } from './parts';

export function CourtTv({ code }: { code: string }) {
  // Always nobody: the socket never says who's signed in, so it needn't wait to find out.
  const sock = useLiveSocket<GameView, ClientMessage>(`/api/court/games/${code}/socket?tv=1`, 'tv');
  const g = sock.game;
  const stamp = useMemo(() => (g ? Date.now() : 0), [g]);
  const byKey = useMemo(() => new Map((g?.players ?? []).map((p) => [p.key, p])), [g]);
  const who = useCallback<Who>((key) => byKey.get(key), [byKey]);
  useTvScreen();

  return (
    <main className="court-room flex flex-1 flex-col gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 lg:h-svh lg:flex-none lg:overflow-hidden">
      <TopBar code={code} g={g} connected={sock.connected} stamp={stamp} />
      {sock.gone ? (
        <p className="py-10 text-center text-2xl">There’s no game with the code {code}.</p>
      ) : !g ? (
        <p className="text-muted-foreground flex items-center justify-center gap-2 py-10 text-xl">
          <LoaderCircle className="size-6 animate-spin" /> Finding the courtroom…
        </p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:overflow-y-auto">
          {/* Centered in the room it has, and scrolls from the top when there's more than fits. */}
          <div className="mx-auto my-auto flex w-full max-w-7xl flex-col gap-4 py-2">
            <Stage g={g} who={who} />
          </div>
        </div>
      )}
    </main>
  );
}

function TopBar({ code, g, connected, stamp }: { code: string; g: GameView | null; connected: boolean; stamp: number }) {
  const full = useFullscreen();
  const round = g ? ROUNDS[g.round - 1] : undefined;
  return (
    <div className="flex shrink-0 items-center gap-3">
      <h1 className="flex min-w-0 flex-1 items-baseline gap-3 text-xl font-bold">
        Kangaroo Court <span className="font-heading text-(--brass) tracking-[0.2em]">{code}</span>
        {round && g?.phase !== 'over' && <span className="text-muted-foreground hidden truncate text-base font-normal sm:inline">{round.name} · {round.short}</span>}
      </h1>
      {g && !connected && (
        <span className="text-muted-foreground flex items-center gap-1 text-sm">
          <WifiOff className="size-4" /> Reconnecting…
        </span>
      )}
      {g && <Countdown timeLeft={g.timeLeft} stamp={stamp} className="text-2xl" />}
      {full.can && (
        <Button variant="ghost" size="icon" onClick={full.toggle} aria-label={full.on ? 'Leave full screen' : 'Full screen'} title={full.on ? 'Leave full screen' : 'Full screen'}>
          {full.on ? <Minimize /> : <Maximize />}
        </Button>
      )}
      <ButtonLink href={`/court/${code}`} variant="ghost" size="icon" aria-label="Leave the courtroom view" title="Leave the courtroom view">
        <X />
      </ButtonLink>
    </div>
  );
}

function Stage({ g, who }: { g: GameView; who: Who }) {
  switch (g.phase) {
    case 'lobby':
      return <Lobby g={g} />;
    case 'write':
      return (
        <Scene mood="calm" title={ROUNDS[g.round - 1]!.name} sub={g.round === 3 ? 'Everyone answers the same prompt. Write on your phone!' : 'Answer your prompts on your phone. Nobody knows who wrote what.'}>
          <PlayerGrid players={g.players} />
        </Scene>
      );
    case 'vote':
      return (
        <div className="flex flex-col gap-4">
          {g.case && <CaseBoard c={g.case} who={who} big />}
          {g.closing && <ClosingVote c={g.closing} big />}
          <p className="text-muted-foreground text-center text-xl">
            {g.closing ? 'Hand out your three votes on your phone.' : 'Jury: vote on your phone for the funnier answer.'} {g.waiting > 0 && `${g.waiting} still to vote.`}
          </p>
        </div>
      );
    case 'reveal':
      return g.case ? <CaseBoard c={g.case} who={who} big /> : g.closing ? <ClosingResults c={g.closing} who={who} big /> : null;
    case 'scores':
      return (
        <Scene mood="calm" title="The standings" sub={g.round < 3 ? `Next: ${ROUNDS[g.round]!.name}${g.round === 1 ? ', for double points' : ''}` : ''}>
          <div className="w-full max-w-3xl">
            <Standings players={g.players} big />
          </div>
        </Scene>
      );
    case 'over': {
      const winners = (g.winners ?? []).map(who).filter((p): p is PlayerView => !!p);
      return (
        <Scene mood="gavel" title={winners.length === 1 ? `${winners[0]!.name} wins!` : `A tie: ${winners.map((p) => p.name).join(' and ')}`} sub={winners[0] ? `Court is adjourned · ${pts(winners[0].score)} points` : 'Court is adjourned'}>
          <div className="w-full max-w-3xl">
            <Standings players={g.players.map((p) => ({ ...p, gained: 0 }))} winners={g.winners} big />
          </div>
        </Scene>
      );
    }
    case 'cancelled':
      return <Scene mood="calm" title="Case dismissed" sub={`${g.hostName} ended this game.`} />;
  }
}

/** Judge Roo, a big title and a line, with something under them. */
function Scene({ mood, title, sub, children }: { mood: 'calm' | 'gavel' | 'gasp'; title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <JudgeRoo mood={mood} className="size-36" />
      <h2 className="font-heading text-5xl font-bold text-balance">{title}</h2>
      {sub && <p className="text-muted-foreground text-xl">{sub}</p>}
      {children}
    </div>
  );
}

function Lobby({ g }: { g: GameView }) {
  return (
    <div className="grid flex-1 items-center gap-6 lg:grid-cols-2">
      <div className="flex flex-col items-center gap-3 text-center">
        <JudgeRoo mood="gavel" className="size-44" />
        <p className="text-(--brass) text-lg font-semibold tracking-[0.3em] uppercase">All rise!</p>
        <p className="text-muted-foreground text-2xl">
          Go to <span className="text-foreground font-semibold">{location.host}</span> and join with
        </p>
        <p className="font-heading text-(--brass) text-8xl font-bold tracking-[0.25em]">{g.code}</p>
      </div>
      <div className="flex flex-col gap-3">
        <p className="text-xl font-semibold">
          On the stand ({g.players.length}){g.players.length < 3 && <span className="text-muted-foreground font-normal"> · {3 - g.players.length} more to start</span>}
        </p>
        <PlayerGrid players={g.players} narrow />
        <p className="text-muted-foreground">Waiting for {g.hostName} to call court to order.</p>
      </div>
    </div>
  );
}

function PlayerGrid({ players, narrow }: { players: PlayerView[]; narrow?: boolean }) {
  return (
    <ul className={cn('grid w-full grid-cols-2 gap-3', narrow ? 'xl:grid-cols-3' : 'md:grid-cols-3 xl:grid-cols-5')}>
      {players.map((p) => (
        <li key={p.key} className={cn('bg-card flex items-center gap-3 rounded-xl border p-3', p.status === 'done' && 'border-(--brass) ring-2 ring-(--brass)/40')}>
          <Face p={p} className="size-12" />
          <span className="min-w-0 flex-1 text-left">
            <span className="block truncate text-xl font-semibold">{p.name}</span>
            {p.status === 'writing' && (
              <span className="text-muted-foreground flex items-center gap-1 text-sm">
                <PenLine className="size-4" /> Writing…
              </span>
            )}
            {p.status === 'done' && (
              <span className="text-(--brass) flex items-center gap-1 text-sm">
                <Check className="size-4" /> Done
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
