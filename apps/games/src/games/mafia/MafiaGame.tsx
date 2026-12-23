/**
 * One Mafia game (/mafia/<CODE>), live over a WebSocket. Everyone sees the same town (who's
 * alive, the news, the votes) and their own secrets: their role, their night move, what
 * they found out. On a phone: the stage, then your part, then the town. On a desktop the
 * town sits beside your part. For a TV, open TV mode (`/mafia/<CODE>/tv`, TvGame.tsx): it
 * shows only what the whole room may see, even on a laptop signed in as a player.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, ButtonLink, Dialog, Label, NativeSelect } from '@webecke/ui';
import { Check, Eye, FastForward, LoaderCircle, LogOut, OctagonX, Tv, UserX, WifiOff, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ClientMessage, GameView, PlayerView } from '../../../shared/mafia/online';
import { useLiveSocket } from '../../useLiveSocket';
import { Scene, type SceneTime } from './art';
import { LobbyPanel } from './Lobby';
import { MafiaPage, Panel, PlayerRow, Countdown, SoundSwitches } from './parts';
import { DayPanel, HunterPanel, NightPanel, OverPanel, RolesPanel, type PlayProps } from './Play';
import { buzz, cue, speak } from './sound';
import { forgetLastGame, saveLastGame } from './storage';
import { WINNER_WORDS, narration } from './words';
import { trackPlay } from '../../plays';
import { CopyCode } from '../../components/CopyCode';

export function MafiaGame({ code }: { code: string }) {
  const { user, loading } = useUser();
  const sock = useLiveSocket<GameView, ClientMessage>(`/api/mafia/games/${code}/socket`, loading ? undefined : (user?.id ?? ''));
  const g = sock.game;
  // When each state arrived, so the clock counts from then.
  const stamp = useMemo(() => (g ? Date.now() : 0), [g]);
  const byKey = useMemo(() => new Map((g?.players ?? []).map((p) => [p.key, p])), [g]);
  const who = useCallback((key: string) => byKey.get(key), [byKey]);

  useEffect(() => {
    if (g?.you && g.phase !== 'over' && g.phase !== 'cancelled') saveLastGame(code);
    if (g?.phase === 'cancelled') forgetLastGame(code);
  }, [g?.you, g?.phase, code]);
  // A go for each player, and a narrating host, once the game starts; the round goes up
  // with each new game at the same code. Watchers and the TV don't count.
  const counts = !!g && (!!g.you || g.narrator) && (g.phase === 'roles' || g.phase === 'night' || g.phase === 'day' || g.phase === 'hunter');
  const round = g?.round;
  useEffect(() => {
    if (counts) trackPlay('mafia', `${code}:${round}`);
  }, [counts, code, round]);

  if (sock.gone)
    return (
      <MafiaPage title="Mafia">
        <p className="py-8 text-center text-lg">There’s no game with the code {code}. Games nobody opens for a month are cleared away.</p>
        <ButtonLink href="/mafia">Back to Mafia</ButtonLink>
      </MafiaPage>
    );
  if (!g)
    return (
      <MafiaPage title={`Mafia · ${code}`}>
        <p className="text-muted-foreground flex items-center gap-2 py-10">
          <LoaderCircle className="size-5 animate-spin" /> Finding the town…
        </p>
      </MafiaPage>
    );

  return (
    <GameScreen
      g={g}
      send={sock.send}
      connected={sock.connected}
      who={who}
      stamp={stamp}
      title={
        <span className="flex items-baseline gap-2">
          <span className="hidden sm:inline">Mafia</span> <CopyCode code={g.code} className="font-heading text-(--gold) -mx-1 px-1 tracking-[0.12em] sm:tracking-[0.2em]" />
        </span>
      }
      action={
        <>
          {g.watching > 0 && (
            <span className="text-muted-foreground mr-1 flex items-center gap-1 text-sm" aria-label={`${g.watching} watching`}>
              <Eye className="size-4" /> {g.watching}
            </span>
          )}
          <ButtonLink href={`/mafia/${g.code}/tv`} variant="ghost" size="icon" aria-label="TV mode: show the game on a TV" title="TV mode">
            <Tv />
          </ButtonLink>
        </>
      }
      notice={
        <>
          {!sock.connected && (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <WifiOff className="size-4" /> Reconnecting…
            </p>
          )}
          {sock.error && <Alert variant="destructive"><AlertDescription>{sock.error}</AlertDescription></Alert>}
        </>
      }
      aside={
        <>
          {g.host && <HostTools g={g} send={sock.send} connected={sock.connected} />}
          {g.you?.alive && g.phase !== 'lobby' && g.phase !== 'over' && g.phase !== 'cancelled' && <LeaveButton send={sock.send} connected={sock.connected} />}
        </>
      }
    />
  );
}

/**
 * A game on screen, online or practice (Practice.tsx): the stage, your part, and the town
 * beside it on a desktop. `aside` goes under the town.
 */
export function GameScreen({
  title,
  action,
  notice,
  aside,
  back,
  backLabel,
  ...props
}: PlayProps & { title: ReactNode; action?: ReactNode; notice?: ReactNode; aside?: ReactNode; back?: string; backLabel?: string }) {
  return (
    <MafiaPage
      title={title}
      back={back}
      backLabel={backLabel}
      action={
        <span className="flex items-center">
          {action}
          <SoundSwitches />
        </span>
      }
    >
      <GameBody {...props} notice={notice} aside={aside} />
    </MafiaPage>
  );
}

/**
 * The game without its page: the stage, your part, and the town beside it on a desktop,
 * with the day's glow and the news's sounds. A Webecke Party room shows it in its own
 * frame (PartyMafia.tsx); `stageCorner` sits over the stage's top right.
 */
export function GameBody({ notice, aside, stageCorner, ...props }: PlayProps & { notice?: ReactNode; aside?: ReactNode; stageCorner?: ReactNode }) {
  const { g } = props;
  useAtmosphere(g.phase);
  useAnnouncer(g, props.who);
  return (
    <>
      <div className="relative">
        <Stage g={g} stamp={props.stamp} />
        {stageCorner && <div className="absolute top-2 right-2 rounded-xl bg-black/40 text-white">{stageCorner}</div>}
      </div>
      {notice}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Main {...props} />
        </div>
        <aside className="flex flex-col gap-4">
          <Town g={g} send={props.send} connected={props.connected} />
          {aside}
        </aside>
      </div>
    </>
  );
}

function Main(props: PlayProps) {
  const { g } = props;
  switch (g.phase) {
    case 'lobby':
      return <LobbyPanel g={g} send={props.send} connected={props.connected} />;
    case 'roles':
      return <RolesPanel {...props} />;
    case 'night':
      return <NightPanel {...props} />;
    case 'day':
      return <DayPanel {...props} />;
    case 'hunter':
      return <HunterPanel {...props} />;
    case 'over':
      return <OverPanel {...props} />;
    case 'cancelled':
      return (
        <Panel>
          <p className="text-lg">{g.hostName} ended this game.</p>
          {g.host ? (
            <Button onClick={() => props.send({ t: 'again' })} disabled={!props.connected}>
              Back to the lobby for another
            </Button>
          ) : (
            <ButtonLink href="/mafia">Back to Mafia</ButtonLink>
          )}
        </Panel>
      );
  }
}

/** The town under the sky: the phase's name, its clock, and how many are still to go. */
function Stage({ g, stamp }: { g: GameView; stamp: number }) {
  const time: SceneTime =
    g.phase === 'night' ? 'night' : g.phase === 'day' ? 'day' : g.phase === 'over' ? (g.winner?.side === 'town' ? 'day' : 'night') : 'dusk';
  const title =
    g.phase === 'lobby'
      ? 'The town gathers'
      : g.phase === 'roles'
        ? 'Read your role'
        : g.phase === 'night'
          ? `Night ${g.day}`
          : g.phase === 'day'
            ? `Day ${g.day}`
            : g.phase === 'hunter'
              ? 'The Hunter’s last shot'
              : g.phase === 'over'
                ? WINNER_WORDS[g.winner!.side].title
                : 'The game was ended';
  const alive = g.players.filter((p) => p.alive).length;
  const sub =
    g.phase === 'lobby'
      ? `${g.players.length} in town${g.narrator || !g.settings.hostPlays ? `, ${g.hostName} narrating` : ''}`
      : g.phase === 'roles'
        ? `${g.waiting} still reading`
        : g.phase === 'night'
          ? `${alive} alive · ${g.waiting === 0 ? 'everyone has moved' : `${g.waiting} still deciding`}`
          : g.phase === 'day'
            ? `${alive} alive · ${g.closing ? (g.waiting === 0 ? 'all votes in' : 'the vote is closing') : `${g.waiting} still to vote`}`
            : g.phase === 'over'
              ? `${g.day > 0 ? `After ${g.day} ${g.day === 1 ? 'night' : 'nights'}` : ''}`
              : '';
  return (
    <Scene time={time} seed={g.code.charCodeAt(0) * 31 + g.code.charCodeAt(3)} className="min-h-36 sm:min-h-48 lg:min-h-56">
      <div className="flex min-h-36 flex-col justify-end bg-linear-to-t from-black/80 to-transparent p-4 sm:min-h-48 sm:p-6 lg:min-h-56">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 key={title} className="reveal font-heading text-3xl font-bold text-white italic sm:text-5xl">
              {title}
            </h2>
            {sub && <p className="text-white/80">{sub}</p>}
          </div>
          {!g.closing && g.phase !== 'hunter' && <Countdown timeLeft={g.timeLeft} stamp={stamp} className="rounded-lg bg-black/50 px-2 py-1 text-white" />}
        </div>
      </div>
    </Scene>
  );
}

/** Everyone in town: alive first, then the dead. */
function Town({ g, send, connected }: { g: GameView; send: (m: ClientMessage) => void; connected: boolean }) {
  const players = [...g.players.filter((p) => p.alive), ...g.players.filter((p) => !p.alive)];
  const name = (key: string) => g.players.find((p) => p.key === key)?.name ?? 'Someone';
  const sub = (p: PlayerView) => {
    if (g.phase === 'roles' && p.ready) return <span className="text-(--town) flex items-center gap-1"><Check className="size-3.5" /> Ready</span>;
    if (g.phase === 'day' && p.vote) return <span className="text-muted-foreground">votes {p.vote === 'skip' ? 'nobody' : name(p.vote)}</span>;
    if (p.key === g.mayor) return <span className="text-(--gold)">Mayor (×2 vote)</span>;
    return null;
  };
  return (
    <Panel title="The town" action={<span className="text-muted-foreground text-sm">{g.players.filter((p) => p.alive).length} alive</span>} className="p-0 pt-4 [&>div:first-child]:px-4">
      {players.length === 0 ? (
        <p className="text-muted-foreground px-4 pb-4">Nobody yet. Share the code!</p>
      ) : (
        <ul className="divide-y">
          {players.map((p) => (
            <PlayerRow
              key={p.key}
              p={p}
              you={p.key === g.you?.key}
              sub={sub(p)}
              extra={
                g.host && g.phase === 'lobby' && !p.host ? (
                  <Button variant="ghost" size="icon" onClick={() => send({ t: 'kick', key: p.key })} disabled={!connected} aria-label={`Remove ${p.name}`}>
                    <X />
                  </Button>
                ) : undefined
              }
            />
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** The host's buttons: hurry the game on, remove someone whose phone died, end the game. */
export function HostTools({ g, send, connected }: { g: GameView; send: (m: ClientMessage) => void; connected: boolean }) {
  const [ending, setEnding] = useState(false);
  const [removing, setRemoving] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  if (g.phase === 'lobby' || g.phase === 'over' || g.phase === 'cancelled') return null;
  const hurry = { roles: 'Start the night now', night: 'End the night now', day: g.closing ? 'The vote is closing…' : 'Close the vote', hunter: 'Skip the Hunter’s shot' }[g.phase];
  const living = g.players.filter((p) => p.alive);
  const target = g.players.find((p) => p.key === removing);
  return (
    <Panel title="Host">
      <Button variant="secondary" onClick={() => send({ t: 'advance' })} disabled={!connected || (g.phase === 'day' && g.closing)}>
        <FastForward /> {hurry}
      </Button>
      <p className="text-muted-foreground -mt-1 text-sm">
        {g.phase === 'day' ? 'Everyone gets 10 more seconds to vote or switch. Anyone who hasn’t voted then passes.' : 'Anyone who hasn’t moved yet passes.'}
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="remove-player">Someone had to go?</Label>
        <div className="flex gap-2">
          <NativeSelect id="remove-player" value={removing} onChange={(e) => setRemoving(e.target.value)} className="min-w-0 flex-1">
            <option value="">Pick a player…</option>
            {living.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
          <Button variant="outline" onClick={() => setConfirmRemove(true)} disabled={!connected || !target}>
            <UserX /> Remove
          </Button>
        </div>
      </div>
      <Button variant="ghost" onClick={() => setEnding(true)} disabled={!connected}>
        <OctagonX /> End the game
      </Button>
      <Dialog
        open={confirmRemove && !!target}
        onClose={() => setConfirmRemove(false)}
        title={`Remove ${target?.name ?? 'them'} from the game?`}
        description="They leave town for good, as if they’d died, and the game goes on without them."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmRemove(false)}>
              Keep them
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                send({ t: 'remove', key: removing });
                setRemoving('');
                setConfirmRemove(false);
              }}
            >
              <UserX /> Remove
            </Button>
          </>
        }
      />
      <Dialog
        open={ending}
        onClose={() => setEnding(false)}
        title="End this game?"
        description="Nobody wins and nothing is recorded. You can start another from the lobby."
        footer={
          <>
            <Button variant="outline" onClick={() => setEnding(false)}>
              Keep playing
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                send({ t: 'cancel' });
                setEnding(false);
              }}
            >
              <OctagonX /> End it
            </Button>
          </>
        }
      />
    </Panel>
  );
}

export function LeaveButton({ send, connected }: { send: (m: ClientMessage) => void; connected: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)} disabled={!connected}>
        <LogOut /> Leave the game
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Leave the game?"
        description="You leave town for good, as if you’d died, and the game goes on without you."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Stay
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                send({ t: 'leave' });
                setOpen(false);
              }}
            >
              <LogOut /> Leave
            </Button>
          </>
        }
      />
    </>
  );
}

/** Day breaks over the whole page during the day (styles.css, `data-phase`). */
export function useAtmosphere(phase: GameView['phase'] | undefined) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (phase === 'day') root.dataset.phase = 'day';
    else delete root.dataset.phase;
    return () => {
      delete root.dataset.phase;
    };
  }, [phase]);
}

/**
 * Each new batch of news gets its sound (a gong at nightfall, a bell at dawn, a thud for a
 * death) and, if the narrator is on, is read aloud. Not on the first load, so reopening
 * the page doesn't replay the night.
 */
export function useAnnouncer(g: GameView | null, who: (key: string) => PlayerView | undefined) {
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!g) return;
    if (seen.current === null || g.newsId === seen.current) {
      seen.current = g.newsId;
      return;
    }
    seen.current = g.newsId;
    const died = g.news.some((n) => n.k === 'died');
    if (g.phase === 'night') cue('night');
    else if (g.phase === 'day' && !died) cue('dawn');
    if (died) {
      cue('death');
      if (g.news.some((n) => n.k === 'died' && n.who === g.you?.key)) buzz([200, 100, 200]);
    }
    if (g.phase === 'roles' || g.phase === 'lobby') return;
    speak(narration(g, (key) => who(key)?.name ?? 'Someone'));
  }, [g, who]);
}
