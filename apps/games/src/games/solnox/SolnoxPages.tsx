/**
 * Sol & Nox's pages (they load lazily):
 *
 * - /solnox: the front page: open or join a room, the levels on one keyboard, how to play.
 * - /solnox/play/<n>: level n, two people on one keyboard (WASD is Sol, the arrows Nox).
 * - /solnox/<CODE>: a room online: the lobby (four teams, sit beside your partner), then
 *   the level, every team on the same map, then how each team did.
 *
 * The rules are shared/solnox/; the canvas and loop are Stage.tsx.
 */
import { Alert, AlertDescription, Avatar, Button, ButtonLink, Container, cn } from '@webecke/ui';
import { useUser } from '@webecke/sdk/react';
import { ArrowLeft, Check, Copy, Crown, Gem, Globe, Keyboard, LoaderCircle, LogIn, Pause, Play, RotateCcw, Skull, Timer, Trophy, Users, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LEVELS, levelAt } from '../../../shared/solnox/levels';
import { cantStart, colorOf, roleOf, slotOf, teamName, teamOf, type ClientMessage, type Pos, type RoomView, type ServerMessage } from '../../../shared/solnox/online';
import { TEAMS, gemsOf, type WorldState } from '../../../shared/solnox/world';
import type { Level } from '../../../shared/solnox/level';
import { ApiError, api } from '../../api';
import { CodeJoin } from '../../components/CodeJoin';
import { FullScreenButton, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { trackPlay, usePlayStart } from '../../plays';
import { Link, navigate } from '../../router';
import { useLiveSocket } from '../../useLiveSocket';
import { Character, SolnoxIcon } from './art';
import { LocalSession, OnlineSession } from './engine';
import { Stage, type Hud } from './Stage';
import { pageId } from './storage';
import { CopyCode } from '../../components/CopyCode';

const NAME = 'Sol & Nox';

// ---------- the front page ----------

export function SolnoxHome() {
  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <section className="solnox-sky relative overflow-hidden rounded-3xl p-5 text-white sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <SolnoxIcon className="size-20 shrink-0 shadow-md sm:size-32" />
          <div className="flex flex-col gap-2">
            <h2 className="text-4xl leading-none font-bold sm:text-5xl">{NAME}</h2>
            <p className="max-w-xl opacity-90 sm:text-lg">
              A platformer for pairs. Sol walks through sunlight, Nox through shadow, and neither gets to the end alone. Hold plates for each other, pull levers, ride lifts, and get both of you to your doors.
            </p>
          </div>
        </div>
      </section>
      <p className="text-muted-foreground flex items-center gap-2 text-sm sm:hidden">
        <Keyboard className="size-4 shrink-0" aria-hidden /> Sol &amp; Nox needs a keyboard for now: play it on a computer.
      </p>
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2">
        <OnlineCard />
        <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="One keyboard">
          <div className="flex items-center gap-2">
            <Users className="text-brand size-5" aria-hidden />
            <h3 className="flex-1 text-lg font-bold">Two on one keyboard</h3>
          </div>
          <p className="text-muted-foreground text-sm">
            Sit side by side: Sol moves with <Kbd>W</Kbd> <Kbd>A</Kbd> <Kbd>S</Kbd> <Kbd>D</Kbd>, Nox with the arrow keys. Pick a level below.
          </p>
          <ol className="flex flex-col gap-2">
            {LEVELS.map((l, i) => (
              <li key={l.name}>
                <Link href={`/solnox/play/${i + 1}`} className="hover:bg-muted focus-visible:ring-ring flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 focus-visible:ring-2 focus-visible:outline-none">
                  <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold">{i + 1}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="font-semibold">{l.name}</span>
                    <span className="text-muted-foreground text-sm">{l.blurb}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <HowToPlay />
    </Container>
  );
}

function OnlineCard() {
  const { user, loading, login } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>('/api/solnox/games', { method: 'POST' });
      navigate(`/solnox/${code}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t open a room. Try again.');
      setBusy(false);
    }
  };
  return (
    <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="Online">
      <div className="flex items-center gap-2">
        <Globe className="text-brand size-5" aria-hidden />
        <h3 className="flex-1 text-lg font-bold">Online, each on your own computer</h3>
      </div>
      <p className="text-muted-foreground text-sm">
        Open a room and share its code. Up to four teams join, each a Sol and a Nox: sit beside the person you want as your partner. Every team plays the same level at once, so you can help each other or race to the doors.
      </p>
      {loading ? null : user ? (
        <Button className="self-start" onClick={open} disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" /> : <Globe />} Open a room
        </Button>
      ) : (
        <Button variant="outline" className="self-start" onClick={() => login()}>
          <LogIn /> Sign in to open a room
        </Button>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold">Got a code? Anyone can join, signed in or not.</p>
        <CodeJoin label="Room code" />
      </div>
    </section>
  );
}

function HowToPlay() {
  const rows: [ReactNode, string][] = [
    [<Pools key="p" />, 'Sol is fine in sun pools and Nox in shadow pools. The other one’s pool is deadly, and brambles and thorn beetles are deadly to both.'],
    [<Bridges key="b" />, 'Light bridges hold Sol and shadow bridges hold Nox; the other falls right through. You can jump up through your own bridges and wooden ledges.'],
    [<span key="l" className="text-2xl" aria-hidden>↓</span>, 'Press down at a lever to pull it. Plates stay down only while someone stands on them. Two levers on one gate or lift work like a stairwell light: either one flips it.'],
    [<span key="f" className="text-2xl" aria-hidden>⚑</span>, 'Touch a flag and your team comes back there after a fall. Sun gems are Sol’s and moon gems are Nox’s.'],
    [<span key="d" className="text-2xl" aria-hidden>🚪</span>, 'A level is done when both of you stand in your doors: Sol’s has a sun on it, Nox’s a moon.'],
  ];
  return (
    <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="How to play">
      <h3 className="text-lg font-bold">How to play</h3>
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map(([icon, text], i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center">{icon}</span>
            <span className="text-sm">{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Pools() {
  return (
    <svg viewBox="0 0 40 40" className="size-10" aria-hidden>
      <rect x="2" y="18" width="17" height="14" rx="3" fill="#ffb347" />
      <rect x="21" y="18" width="17" height="14" rx="3" fill="#3a2b8c" />
    </svg>
  );
}

function Bridges() {
  return (
    <svg viewBox="0 0 40 40" className="size-10" aria-hidden>
      <rect x="2" y="14" width="17" height="5" rx="2" fill="#ffd65a" />
      <rect x="21" y="22" width="17" height="5" rx="2" fill="#4c40be" />
    </svg>
  );
}

export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="bg-muted rounded border px-1.5 py-0.5 font-mono text-xs">{children}</kbd>;

// ---------- one keyboard ----------

export function SolnoxLocal({ n }: { n: number }) {
  const level = levelAt(n);
  const [go, setGo] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<Hud>({ gems: 0, deaths: 0, seconds: 0, done: false });
  const session = useMemo(() => (level ? new LocalSession(level) : null), [level, go]);
  const play = useFullScreenPlay();
  usePlayStart('solnox', level ? `${n}:${go}` : null);

  // Escape or P pauses; leaving the page pauses too.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'p') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    const hide = () => document.visibilityState === 'hidden' && setPaused(true);
    window.addEventListener('keydown', key);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);

  if (!level || !session) {
    return (
      <PageFrame title={NAME} back="/solnox">
        <p className="text-lg font-semibold">There’s no level {n}.</p>
        <ButtonLink href="/solnox" className="self-start">
          Back to {NAME}
        </ButtonLink>
      </PageFrame>
    );
  }
  const restart = () => {
    setGo((g) => g + 1);
    setPaused(false);
    setHud({ gems: 0, deaths: 0, seconds: 0, done: false });
  };
  const title = `Level ${n}: ${level.name}`;
  const next = levelAt(n + 1) ? n + 1 : null;
  return (
    <Container wide className="flex flex-1 flex-col gap-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-5">
      <TitleRow title={title} back="/solnox" play={play} />
      <PlayFrame play={play} bar={<BarTitle play={play} title={title} />} className={cn('w-full', play.on && 'max-w-none')}>
        <HudRow hud={hud} level={level}>
          <Button variant="outline" size="icon" aria-label={paused ? 'Carry on' : 'Pause'} aria-pressed={paused} disabled={hud.done} onClick={() => setPaused((p) => !p)}>
            {paused ? <Play /> : <Pause />}
          </Button>
          <Button variant="outline" size="icon" aria-label="Start the level over" onClick={restart}>
            <RotateCcw />
          </Button>
        </HudRow>
        <StageBox full={play.on}>
          <Stage key={go} session={session} paused={paused || hud.done} onHud={setHud} label={`${title}. Sol and Nox on one keyboard.`} />
          {paused && !hud.done && (
            <Overlay>
              <p className="text-2xl font-bold">Paused</p>
              <Buttons>
                <FocusedButton onClick={() => setPaused(false)}>
                  <Play /> Carry on
                </FocusedButton>
                <Button variant="outline" className="text-foreground" onClick={restart}>
                  <RotateCcw /> Start over
                </Button>
              </Buttons>
            </Overlay>
          )}
          {hud.done && (
            <Overlay>
              <Trophy className="size-10 text-[#ffd24a]" aria-hidden />
              <p className="text-2xl font-bold">Both through!</p>
              <Summary seconds={hud.seconds} gems={hud.gems} total={level.gems.length} deaths={hud.deaths} />
              <Buttons>
                {next ? (
                  <FocusedLink href={`/solnox/play/${next}`}>
                    <Play /> Level {next}
                  </FocusedLink>
                ) : (
                  <FocusedLink href="/solnox">
                    <Trophy /> Every level done
                  </FocusedLink>
                )}
                <Button variant="outline" className="text-foreground" onClick={restart}>
                  <RotateCcw /> Play it again
                </Button>
              </Buttons>
            </Overlay>
          )}
        </StageBox>
      </PlayFrame>
      {!play.on && (
        <p className="text-muted-foreground text-center text-sm">
          Sol: <Kbd>A</Kbd> <Kbd>D</Kbd> walk, <Kbd>W</Kbd> jump, <Kbd>S</Kbd> lever · Nox: <Kbd>←</Kbd> <Kbd>→</Kbd> walk, <Kbd>↑</Kbd> jump, <Kbd>↓</Kbd> lever · <Kbd>Esc</Kbd> pauses
        </p>
      )}
    </Container>
  );
}

// ---------- online ----------

/** The world and positions that arrive before the level's session exists (or between rounds). */
interface Pending {
  round: number;
  world: WorldState;
  now: number;
}

export function SolnoxRoom({ code }: { code: string }) {
  const { user, loading } = useUser();
  const sessionRef = useRef<{ round: number; session: OnlineSession } | null>(null);
  const pending = useRef<Pending | null>(null);
  const [, setWorldTick] = useState(0);
  const onOther = useCallback((raw: unknown) => {
    const m = raw as ServerMessage;
    const s = sessionRef.current;
    if (m.t === 'world') {
      pending.current = { round: m.round, world: m.w, now: m.now };
      if (s && s.round === m.round) s.session.takeWorld(m.w, m.now);
      setWorldTick((n) => n + 1);
    } else if (m.t === 'p') {
      if (s) s.session.takePos(m.i, m.s as Pos, m.now);
    }
  }, []);
  const path = `/api/solnox/games/${code}/socket?page=${pageId()}`;
  const sock = useLiveSocket<RoomView, ClientMessage>(path, loading ? undefined : (user?.id ?? ''), onOther);
  const view = sock.game;

  // A level starts: make its session once the venue's world for it has come.
  const lobby = view?.lobby;
  const p = pending.current;
  if (view && lobby && lobby.phase !== 'lobby' && p && p.round === lobby.round && sessionRef.current?.round !== lobby.round) {
    const level = levelAt(lobby.level)!;
    const you = view.you !== null && lobby.teams.includes(teamOf(view.you)) ? view.you : null;
    const names = (slot: number) => view.seats[slot]?.name || (roleOf(slot) === 0 ? 'Sol' : 'Nox');
    const session = new OnlineSession(level, p.world, lobby.startedAt, you === null ? null : { slot: you, name: '' }, names, sock.send);
    session.takeWorld(p.world, p.now);
    sessionRef.current = { round: lobby.round, session };
  }
  const session = lobby && lobby.phase !== 'lobby' && sessionRef.current?.round === lobby.round ? sessionRef.current.session : null;

  // Counts a play on each seated player's page when a level starts.
  useEffect(() => {
    if (!view || view.lobby.phase !== 'play' || view.you === null || !view.lobby.teams.includes(teamOf(view.you))) return;
    trackPlay('solnox', `${code}:${view.lobby.round}`);
  }, [view, code]);

  if (sock.gone) {
    return (
      <PageFrame title={NAME} back="/solnox">
        <p className="text-lg font-semibold">There’s no room {code} (or it’s over a day old).</p>
        <p className="text-muted-foreground">Open a new one, or check the code with whoever sent it.</p>
        <ButtonLink href="/solnox" className="self-start">
          Back to {NAME}
        </ButtonLink>
      </PageFrame>
    );
  }
  if (!view) {
    return (
      <PageFrame title={`${NAME} · ${code}`} back="/solnox">
        <p className="text-muted-foreground flex items-center gap-2">
          <LoaderCircle className="size-5 animate-spin" /> Joining…
        </p>
      </PageFrame>
    );
  }
  if (session && view.lobby.phase !== 'lobby') return <OnlineLevel code={code} view={view} session={session} send={sock.send} connected={sock.connected} />;
  return <Lobby code={code} view={view} send={sock.send} error={sock.error} connected={sock.connected} />;
}

function Lobby({ code, view, send, error, connected }: { code: string; view: RoomView; send: (m: ClientMessage) => void; error: string | null; connected: boolean }) {
  const filled = view.seats.map((s) => s !== null);
  const why = cantStart(filled);
  const level = levelAt(view.lobby.level)!;
  const playing = view.lobby.phase === 'play';
  return (
    <PageFrame title={`${NAME} · ${code}`} back="/solnox" wide>
      <ShareCode code={code} />
      {!connected && <Offline />}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <section aria-label="Teams" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h3 className="text-lg font-bold">Pick your seat</h3>
          <p className="text-muted-foreground text-sm">Sit beside the person you want as your partner. Each team needs a Sol and a Nox.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: TEAMS }, (_, team) => (
            <TeamCard key={team} team={team} view={view} send={send} locked={playing} />
          ))}
        </div>
      </section>
      <section aria-label="Level" className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4">
        {view.host ? (
          <>
            <h3 className="text-lg font-bold">Level</h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label="Level">
              {LEVELS.map((l, i) => {
                const on = view.lobby.level === i + 1;
                return (
                  <button
                    key={l.name}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={playing}
                    onClick={() => send({ t: 'level', level: i + 1 })}
                    className={cn(
                      'focus-visible:ring-ring flex min-h-11 items-start gap-3 rounded-xl border p-3 text-left focus-visible:ring-2 focus-visible:outline-none',
                      on ? 'border-primary bg-primary/10' : 'hover:bg-muted',
                    )}
                  >
                    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold', on ? 'bg-primary text-primary-foreground' : 'bg-muted')}>{i + 1}</span>
                    <span className="flex min-w-0 flex-col">
                      <span className="font-semibold">{l.name}</span>
                      <span className="text-muted-foreground text-sm">{l.blurb}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => send({ t: 'start' })} disabled={!!why || playing}>
                <Play /> Start level {view.lobby.level}
              </Button>
              {why && <p className="text-muted-foreground text-sm">{why}</p>}
            </div>
          </>
        ) : (
          <>
            <h3 className="text-lg font-bold">
              Level {view.lobby.level}: {level.name}
            </h3>
            <p className="text-muted-foreground text-sm">{level.blurb}</p>
            <p className="flex items-center gap-2 text-sm font-medium">
              {playing ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" /> A level is on. You can watch it once it loads.
                </>
              ) : view.hostOnline ? (
                'Waiting for the host to start.'
              ) : (
                'The host isn’t here right now.'
              )}
            </p>
          </>
        )}
      </section>
      <p className="text-muted-foreground text-sm">
        Move with <Kbd>W</Kbd> <Kbd>A</Kbd> <Kbd>S</Kbd> <Kbd>D</Kbd> or the arrow keys: up jumps, down pulls a lever.
      </p>
    </PageFrame>
  );
}

function TeamCard({ team, view, send, locked }: { team: number; view: RoomView; send: (m: ClientMessage) => void; locked: boolean }) {
  return (
    <div className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-3">
      <p className="flex items-center gap-2 font-bold">
        <span className="flex" aria-hidden>
          <span className="size-4 rounded-full border border-black/20" style={{ backgroundColor: colorOf(team, 0) }} />
          <span className="-ml-1 size-4 rounded-full border border-black/20" style={{ backgroundColor: colorOf(team, 1) }} />
        </span>
        {teamName(team)}
      </p>
      {([0, 1] as const).map((role) => {
        const slot = slotOf(team, role);
        const seat = view.seats[slot];
        const you = view.you === slot;
        return (
          <div key={role} className={cn('flex min-h-14 items-center gap-3 rounded-xl border px-2 py-1.5', you && 'border-primary bg-primary/5')}>
            <svg viewBox="0 0 132 210" className="h-10 w-7 shrink-0" aria-hidden>
              <Character role={role} x={0} y={14} color={colorOf(team, role)} />
            </svg>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{role === 0 ? 'Sol · day' : 'Nox · night'}</span>
              {seat ? (
                <span className="flex min-w-0 items-center gap-2">
                  <Avatar name={seat.name || 'Guest'} src={seat.picture} className="size-6 shrink-0" />
                  <span className="truncate font-medium">
                    {seat.name || 'Guest'}
                    {you && ' (you)'}
                  </span>
                  {seat.host && <Crown className="size-4 shrink-0 text-[#d4a017]" aria-label="Host" />}
                  {!seat.online && <WifiOff className="text-muted-foreground size-4 shrink-0" aria-label="Not connected" />}
                </span>
              ) : (
                <span className="text-muted-foreground text-sm">Empty</span>
              )}
            </div>
            {you ? (
              <Button variant="outline" size="sm" disabled={locked} onClick={() => send({ t: 'stand' })}>
                Stand up
              </Button>
            ) : !seat ? (
              <Button variant={view.you === null ? 'default' : 'outline'} size="sm" disabled={locked} onClick={() => send({ t: 'sit', slot })}>
                Sit here
              </Button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function ShareCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/solnox/${code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The link is on screen to copy by hand.
    }
  };
  return (
    <section aria-label="Room code" className="solnox-sky flex flex-col gap-2 rounded-2xl p-4 text-white sm:flex-row sm:items-center sm:gap-4">
      <div className="flex flex-col">
        <span className="text-sm opacity-80">Room code</span>
        <CopyCode code={code} className="self-start font-mono text-4xl font-bold tracking-[0.3em]" />
      </div>
      <p className="flex-1 text-sm opacity-90">Friends join at {location.host} with this code, or with the link.</p>
      <Button variant="outline" className="self-start border-white/40 bg-white/10 text-white hover:bg-white/20 sm:self-center" onClick={copy}>
        {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy link'}
      </Button>
    </section>
  );
}

function OnlineLevel({ code, view, session, send, connected }: { code: string; view: RoomView; session: OnlineSession; send: (m: ClientMessage) => void; connected: boolean }) {
  const play = useFullScreenPlay();
  const level = session.level;
  const [hud, setHud] = useState<Hud>({ gems: 0, deaths: 0, seconds: 0, done: false });
  const me = session.players[0];
  const results = view.lobby.phase === 'results';
  const title = `Level ${view.lobby.level}: ${level.name}`;
  const world = session.world();
  const next = levelAt(view.lobby.level + 1) ? view.lobby.level + 1 : null;
  return (
    <Container wide className="flex flex-1 flex-col gap-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-5">
      <TitleRow title={`${title} · ${code}`} back="/solnox" play={play} />
      <PlayFrame play={play} bar={<BarTitle play={play} title={title} />} className={cn('w-full', play.on && 'max-w-none')}>
        {me ? (
          <HudRow hud={hud} level={level}>
            <span className="text-sm font-semibold">{teamName(me.team)}</span>
          </HudRow>
        ) : (
          <p className="text-muted-foreground text-sm font-medium">You’re watching.</p>
        )}
        <StageBox full={play.on}>
          <Stage session={session} paused={false} onHud={setHud} label={`${title}, online.`} />
          {!connected && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-sm text-white">
              <WifiOff className="mr-1 inline size-4" aria-hidden /> Reconnecting…
            </div>
          )}
          {me && hud.done && !results && (
            <div className="absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-black/70 px-4 py-1.5 text-sm font-semibold text-white" role="status">
              Through the doors in {clock(hud.seconds)}! Waiting for the other teams.
            </div>
          )}
          {results && (
            <Overlay>
              <Trophy className="size-10 text-[#ffd24a]" aria-hidden />
              <p className="text-2xl font-bold">Level done</p>
              <Results world={world} teams={view.lobby.teams} gemsTotal={level.gems.length} you={me?.team ?? null} />
              {view.host ? (
                <Buttons>
                  {next && (
                    <FocusedButton
                      onClick={() => {
                        send({ t: 'level', level: next });
                        send({ t: 'start' });
                      }}
                    >
                      <Play /> Level {next}
                    </FocusedButton>
                  )}
                  <Button variant={next ? 'outline' : 'default'} className={cn(next && 'text-foreground')} onClick={() => send({ t: 'start' })}>
                    <RotateCcw /> Again
                  </Button>
                  <Button variant="outline" className="text-foreground" onClick={() => send({ t: 'lobby' })}>
                    <Users /> Lobby
                  </Button>
                </Buttons>
              ) : (
                <p className="text-sm opacity-80">The host picks what’s next.</p>
              )}
            </Overlay>
          )}
        </StageBox>
        {view.host && !results && (
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => send({ t: 'lobby' })}>
              <Users /> End the level
            </Button>
          </div>
        )}
      </PlayFrame>
      {!play.on && (
        <p className="text-muted-foreground text-center text-sm">
          <Kbd>←</Kbd> <Kbd>→</Kbd> or <Kbd>A</Kbd> <Kbd>D</Kbd> walk · <Kbd>↑</Kbd> <Kbd>W</Kbd> or <Kbd>Space</Kbd> jump · <Kbd>↓</Kbd> or <Kbd>S</Kbd> pulls a lever
        </p>
      )}
    </Container>
  );
}

export function Results({ world, teams, gemsTotal, you }: { world: WorldState; teams: number[]; gemsTotal: number; you: number | null }) {
  const order = [...teams].sort((a, b) => (world.done[a] ?? Infinity) - (world.done[b] ?? Infinity));
  return (
    <ol className="flex w-full flex-col gap-1.5 text-left">
      {order.map((team, i) => (
        <li key={team} className={cn('flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2', team === you && 'ring-2 ring-white/70')}>
          <span className="w-5 font-bold tabular-nums">{i + 1}</span>
          <span className="flex" aria-hidden>
            <span className="size-3.5 rounded-full" style={{ backgroundColor: colorOf(team, 0) }} />
            <span className="-ml-1 size-3.5 rounded-full" style={{ backgroundColor: colorOf(team, 1) }} />
          </span>
          <span className="min-w-0 flex-1 truncate font-semibold">{teamName(team)}</span>
          <span className="flex items-center gap-1 text-sm tabular-nums" aria-label={`${gemsOf(world, team)} gems`}>
            <Gem className="size-3.5" aria-hidden /> {gemsOf(world, team)}/{gemsTotal}
          </span>
          <span className="w-14 text-right text-sm font-semibold tabular-nums">{world.done[team] !== null ? clock(Math.floor(world.done[team]! / 1000)) : '—'}</span>
        </li>
      ))}
    </ol>
  );
}

// ---------- shared bits ----------

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function HudRow({ hud, level, children }: { hud: Hud; level: Level; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <span className="flex items-center gap-1 font-bold tabular-nums" aria-label={`${hud.gems} of ${level.gems.length} gems`}>
        <Gem className="text-brand size-5" aria-hidden /> {hud.gems}/{level.gems.length}
      </span>
      <span className="flex items-center gap-1 font-bold tabular-nums" aria-label={`${hud.deaths} falls`}>
        <Skull className="text-muted-foreground size-5" aria-hidden /> {hud.deaths}
      </span>
      <span className="flex items-center gap-1 font-bold tabular-nums" aria-label={`${hud.seconds} seconds`}>
        <Timer className="text-muted-foreground size-5" aria-hidden /> {clock(hud.seconds)}
      </span>
      <span className="ml-auto flex items-center gap-2">{children}</span>
    </div>
  );
}

function Summary({ seconds, gems, total, deaths }: { seconds: number; gems: number; total: number; deaths: number }) {
  return (
    <p className="text-lg">
      {clock(seconds)} · {gems}/{total} gems · {deaths === 0 ? 'no falls' : deaths === 1 ? '1 fall' : `${deaths} falls`}
    </p>
  );
}

export function StageBox({ full, children }: { full: boolean; children: ReactNode }) {
  return <div className={cn('relative w-full', full ? 'min-h-0 flex-1' : 'aspect-[16/9] max-h-[calc(100svh-13rem)] min-h-72')}>{children}</div>;
}

function TitleRow({ title, back, play }: { title: string; back: string; play: ReturnType<typeof useFullScreenPlay> }) {
  return (
    <div className="flex items-center gap-2">
      <Link href={back} aria-label={`Back to ${NAME}`} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
        <ArrowLeft className="size-5" />
      </Link>
      <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
      <FullScreenButton play={play} className="-mr-2 shrink-0" />
    </div>
  );
}

export function BarTitle({ play, title }: { play: ReturnType<typeof useFullScreenPlay>; title: string }) {
  return (
    <>
      <FullScreenButton play={play} className="-ml-2 shrink-0" />
      <span className="min-w-0 flex-1 truncate font-bold">{title}</span>
    </>
  );
}

export function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto rounded-2xl bg-[#0d0f2c]/80 p-4 text-center text-white" role="dialog" aria-modal="false">
      <div className="flex w-full max-w-sm flex-col items-center gap-3">{children}</div>
    </div>
  );
}

export const Buttons = ({ children }: { children: ReactNode }) => <div className="mt-1 flex flex-wrap justify-center gap-2">{children}</div>;

export function FocusedButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  const ref = useQuietFocus<HTMLButtonElement>(50);
  return (
    <Button ref={ref} onClick={onClick}>
      {children}
    </Button>
  );
}

function FocusedLink({ href, children }: { href: string; children: ReactNode }) {
  const ref = useQuietFocus<HTMLAnchorElement>(50);
  return (
    <ButtonLink ref={ref} href={href}>
      {children}
    </ButtonLink>
  );
}

function Offline() {
  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm" role="status">
      <WifiOff className="size-4" aria-hidden /> Reconnecting…
    </p>
  );
}

function PageFrame({ title, back, wide, children }: { title: string; back: string; wide?: boolean; children: ReactNode }) {
  return (
    <Container wide={wide} className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href={back} aria-label="Back" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
      </div>
      {children}
    </Container>
  );
}
