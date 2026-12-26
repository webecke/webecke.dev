/**
 * Webecke Party's pages (they load lazily, from src/App.tsx; docs/party.md):
 *
 * - /party              start a party (signed in; pick who plays when there are too many
 *                       for a game), or join one with its code.
 * - /party/<CODE>       the room on each phone: take a seat (a guest types a name), the
 *                       lobby (the host picks the next game from the list of games, sets it
 *                       up and starts it), and each game; after it, Play again or a
 *                       different game.
 * - /party/<CODE>/tv    the room on a TV: signed in, but connected as nobody, so it never
 *                       sees anyone's secrets. The code, who's here and their wins, the
 *                       games going by while none is picked, the game picked (in its own
 *                       look), and each game's TV screen.
 *
 * The room's rules are shared/party/room.ts. Each game's card (name, look, how many play)
 * is in activities.tsx; its screens download when the host picks it (`useScreens`).
 */
import { useUser } from '@webecke/sdk/react';
import { EmoteBar, EmoteFloats, useEmotes, type Emotes } from '../emotes/Emotes';
import { Alert, AlertDescription, Avatar, Button, ButtonLink, Container, Dialog, Input, cn } from '@webecke/ui';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Crown,
  LoaderCircle,
  LogIn,
  LogOut,
  Maximize,
  PartyPopper,
  Pencil,
  Play,
  Repeat,
  Shuffle,
  SlidersHorizontal,
  Trophy,
  Tv,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  WifiOff,
  Hand,
  OctagonX,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { ActivityId } from '../../shared/party/activities';
import { DEFAULT_AUDIO, NAME_MAX, type ClientMessage, type RoomView, type SeatView } from '../../shared/party/online';
import { CodeJoin } from '../components/CodeJoin';
import { CopyCode } from '../components/CopyCode';
import { trackPlay } from '../plays';
import { Link, navigate } from '../router';
import { useFullscreen, useTvScreen } from '../tv';
import { holdReloads } from '../build';
import { useLiveSocket } from '../useLiveSocket';
import { gameOf } from '../games';
import { useScreens, type ActivityScreens } from './activities';
import { SHELF, SHELF_IDS } from './shelf';
import { listNames } from './words';
import { useStreamPort, type StreamPort } from './stream';
import { useHoldScreens } from './clock';
import { useOpenParty } from './open';
import { HostButtons, PausedCover } from './Pause';
import { useRoomSound, useTvSoundButton } from '../sound';
import { useMusic } from '../music/player';
import type { MusicPick } from '../music/tracks';
import { TvSoundButton } from '../components/TvSoundButton';
import { SoundDebug, wantsSoundDebug } from '../components/SoundDebug';
import { forgetLastRoom, saveLastRoom, seatId } from './storage';
import { useBackToParty } from './back';

type Send = (m: ClientMessage) => void;

// ---------- Pieces ----------

function Frame({ title, action, back = '/', backLabel = 'All games', children }: { title: ReactNode; action?: ReactNode; back?: string; backLabel?: string; children: ReactNode }) {
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link
          href={back}
          aria-label={backLabel}
          className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </Container>
  );
}

function Panel({ title, icon, children, className }: { title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('bg-card flex flex-col gap-3 rounded-2xl border p-4 sm:p-5', className)}>
      {title && (
        <h3 className="flex items-center gap-2 text-lg font-bold">
          {icon}
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}

function OnlineDot({ on }: { on: boolean }) {
  return (
    <span
      className={cn('border-card absolute -top-0.5 -left-0.5 size-3 rounded-full border-2', on ? 'bg-emerald-500' : 'bg-muted-foreground/40')}
      aria-label={on ? 'Here' : 'Away'}
    />
  );
}

/** While a game is on, the page wears that game's look, as its own pages do. */
function useActivityTheme(theme: string | null) {
  useLayoutEffect(() => {
    if (!theme) return;
    const root = document.documentElement;
    const before = root.dataset.theme;
    root.dataset.theme = theme;
    return () => {
      if (before) root.dataset.theme = before;
    };
  }, [theme]);
}

// ---------- /party ----------

export function PartyHome() {
  const { open: start, busy, error, signedIn: user, loading } = useOpenParty();
  const recent = useBackToParty();

  return (
    <Frame title="Webecke Party">
      <div className="bg-primary text-primary-foreground flex flex-col gap-2 rounded-3xl p-5 sm:p-8">
        <PartyPopper className="size-10" aria-hidden />
        <h1 className="font-heading text-4xl font-bold sm:text-5xl">One room, game after game</h1>
        <p className="max-w-xl opacity-90 sm:text-lg">
          Start a party and everyone joins once, on their own phone, guests too. The host picks a game, you play it, and the next one starts in the same room. Put it on a TV if you
          have one. The room keeps count of everyone’s wins.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Start a party" icon={<PartyPopper className="text-primary size-5" />}>
          <p className="text-muted-foreground">You’ll be the host: you pick each game, and everyone plays from their own phone.</p>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button size="lg" onClick={start} disabled={busy || loading} className="sm:self-start">
            {busy ? <LoaderCircle className="animate-spin" /> : user || loading ? <PartyPopper /> : <LogIn />}
            {user || loading ? 'Start the party' : 'Sign in to start a party'}
          </Button>
          {recent && (
            <Button variant="outline" onClick={() => navigate(`/party/${recent}`)} className="sm:self-start">
              Back to party {recent} <ArrowRight />
            </Button>
          )}
        </Panel>
        <Panel title="Join a party" icon={<ArrowRight className="text-primary size-5" />}>
          <p className="text-muted-foreground">Got a code? Type it here. No need to sign in.</p>
          <CodeJoin notFound="There’s no party with that code. Check it with the host." />
          <p className="text-muted-foreground flex gap-2 text-sm">
            <Tv className="mt-0.5 size-4 shrink-0" aria-hidden /> On a TV? Type the code here, then tap This screen is the TV at the bottom.
          </p>
        </Panel>
      </div>
      <Panel title="On the shelf" icon={<Play className="text-primary size-5" />}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SHELF_IDS.map((id) => {
            const ui = SHELF[id];
            const { min, max } = ui.players;
            return (
              <li key={id} className="bg-muted/50 flex items-center gap-3 rounded-xl p-3">
                <GameIcon id={id} className="size-11 shrink-0" />
                <span className="flex flex-col">
                  <span className="font-semibold">{ui.name}</span>
                  <span className="text-muted-foreground text-sm">
                    {ui.blurb} {min} to {max}.
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </Panel>
    </Frame>
  );
}

/** A game's own icon, as on the front page: the same picture everywhere it shows. */
function GameIcon({ id, className }: { id: ActivityId; className?: string }) {
  const { Icon } = gameOf(id);
  return <Icon className={className} />;
}

/** A game's banner, once its screens are here; its icon and name until then. */
function GameBanner({ id, tv = false }: { id: ActivityId; tv?: boolean }) {
  const screens = useScreens(id);
  if (screens) return <screens.Banner tv={tv} />;
  return (
    <div className={cn('bg-card flex items-center gap-4 rounded-3xl border', tv ? 'gap-8 rounded-[2rem] p-10' : 'p-5 sm:p-8')} aria-busy>
      <GameIcon id={id} className={tv ? 'size-32 shrink-0 rounded-3xl' : 'size-16 shrink-0 rounded-2xl'} />
      <span className={cn('font-heading leading-none font-bold', tv ? 'text-8xl' : 'text-4xl sm:text-5xl')}>{SHELF[id].name}</span>
    </div>
  );
}

/** While a game's screens download. */
function GettingReady({ id, className }: { id: ActivityId; className?: string }) {
  return (
    <p className={cn('text-muted-foreground flex items-center gap-2', className)} role="status">
      <LoaderCircle className="size-5 shrink-0 animate-spin" aria-hidden /> Getting {SHELF[id].name} ready…
    </p>
  );
}

// ---------- /party/<CODE> ----------

export function PartyRoom({ code }: { code: string }) {
  const { user, loading } = useUser();
  const stream = useStreamPort();
  const emotes = useEmotes();
  const sock = useLiveSocket<RoomView, ClientMessage>(`/api/party/rooms/${code}/socket?seat=${seatId()}`, loading ? undefined : (user?.id ?? ''), (m) => (stream.onOther(m), emotes.onOther(m)));
  stream.through.current = sock.sendQuiet;
  const room = sock.game;
  const act = room?.activity ?? null;
  const upNext = act?.id ?? room?.signup?.id ?? room?.choice ?? null;
  useActivityTheme(upNext ? SHELF[upNext].theme : null);
  // Paused: the game's countdowns and animations hold under the cover (./clock.ts).
  useHoldScreens(act && act.winners === null ? act.paused : null);
  // The few sounds a phone makes (Mafia's, if turned on) play at the room's levels.
  useRoomSound(false, room?.audio);
  // The game picked downloads as soon as it's picked, so it's ready when it starts.
  useScreens(upNext);

  const seated = !!room?.you;
  // While seated here, the front page offers to bring this phone back (for an hour after).
  useEffect(() => {
    if (!seated) return;
    saveLastRoom(code);
    const t = setInterval(() => saveLastRoom(code), 60_000);
    return () => {
      clearInterval(t);
      saveLastRoom(code);
    };
  }, [seated, code]);
  useEffect(() => {
    if (sock.gone) forgetLastRoom(code);
  }, [sock.gone, code]);
  // A go for each player when a game starts; the room counts its games, so each is counted once.
  const playing = !!act && !!room?.you && act.players.includes(room.you) && act.winners === null;
  const game = act?.game;
  const id = act?.id;
  useEffect(() => {
    if (playing && id) trackPlay(id, `party:${code}:${game}`);
  }, [playing, id, code, game]);

  if (sock.gone)
    return (
      <Frame title="Webecke Party">
        {/* Gone after being here: the host ended it. */}
        <p className="py-8 text-center text-lg">
          {room ? 'The host ended the party. Thanks for playing!' : `There’s no party with the code ${code}. Parties nobody uses for a day are cleared away.`}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {room && (
            <ButtonLink href="/" variant="outline">
              All games
            </ButtonLink>
          )}
          <ButtonLink href="/party">Start a party</ButtonLink>
        </div>
      </Frame>
    );
  if (!room)
    return (
      <Frame title={`Party · ${code}`}>
        <p className="text-muted-foreground flex items-center gap-2 py-10">
          <LoaderCircle className="size-5 animate-spin" /> Joining the party…
        </p>
      </Frame>
    );

  const disabled = !sock.connected;
  const you = room.seats.find((s) => s.key === room.you) ?? null;
  return (
    <Frame
      title={
        <span className="flex items-baseline gap-2">
          <span className="hidden sm:inline">Party</span>
          <CopyCode code={room.code} className="text-primary -mx-1 px-1 tracking-[0.2em]" />
        </span>
      }
      action={
        // In the lobby the code card has This screen is the TV; during a game it's here.
        act && (
          <ButtonLink href={`/party/${room.code}/tv`} variant="ghost" size="icon" aria-label="This screen is the TV" title="This screen is the TV">
            <Tv />
          </ButtonLink>
        )
      }
    >
      {disabled && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <WifiOff className="size-4" /> Reconnecting…
        </p>
      )}
      {sock.error && (
        <Alert variant="destructive">
          <AlertDescription>{sock.error}</AlertDescription>
        </Alert>
      )}
      {act ? (
        <NowPlaying room={room} send={sock.send} stream={stream.port} emotes={emotes} disabled={disabled} error={sock.error} />
      ) : (
        <Lobby room={room} you={you} send={sock.send} disabled={disabled} />
      )}
      {room.you !== null && room.you === room.host && (
        <HostButtons send={sock.send} disabled={disabled} pause={!!act && act.winners === null && !act.paused} audio={room.audio ?? DEFAULT_AUDIO} />
      )}
      {act?.paused && act.winners === null && <PausedCover paused={act.paused} host={room.you !== null && room.you === room.host} send={sock.send} disabled={disabled} />}
    </Frame>
  );
}

/** A game in the room: its own screens, under a line saying which game it is. */
function NowPlaying({ room, send, stream, emotes, disabled, error }: { room: RoomView; send: Send; stream: StreamPort; emotes: Emotes; disabled: boolean; error: string | null }) {
  const act = room.activity!;
  const ui = SHELF[act.id];
  const screens = useScreens(act.id);
  const inIt = !!room.you && act.players.includes(room.you);
  const over = act.winners !== null;
  const waiting = useFinaleWait(room, screens);
  return (
    <>
      <div className="bg-muted/60 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-4 py-2">
        <GameIcon id={act.id} className="size-8 shrink-0 rounded-lg" />
        <span className="flex-1 font-semibold whitespace-nowrap">
          {ui.name} <span className="text-muted-foreground font-normal">· game {act.game}</span>
        </span>
      </div>
      {waiting && (
        <p className="bg-(--brand-accent)/15 flex items-center gap-2 rounded-2xl px-4 py-3 text-lg font-semibold" role="status">
          <Tv className="text-(--brand-accent) size-5 shrink-0" aria-hidden /> Look up! The final scores are on the TV.
        </p>
      )}
      {over && !waiting && <Winners room={room} />}
      {over && !waiting && room.you && (
        <EmoteBar label={room.tvs > 0 ? 'React on the TV' : 'React'} emotes={emotes} you={room.you} onEmote={(emote) => send({ t: 'emote', emote })} disabled={disabled} />
      )}
      {over && <RoomEmotes emotes={emotes} room={room} />}
      {over && <WhatNext room={room} send={send} disabled={disabled} />}
      {!inIt && !over && (
        <p className="text-muted-foreground">
          {room.kicked
            ? 'The host took you out of this game. You can join again once it’s over.'
            : room.you
              ? 'You’re watching this one. You’ll be in a later game.'
              : 'You’re watching.'}
        </p>
      )}
      {!room.you && !room.kicked && <JoinPanel room={room} send={send} disabled={disabled} />}
      {act.runnerHere === false && act.runsOn !== 'server' && !over && <RunnerAway room={room} />}
      {waiting ? null : screens ? <screens.Phone view={act.view} room={room} send={send} stream={stream} disabled={disabled} error={error} /> : <GettingReady id={act.id} className="py-6" />}
    </>
  );
}

/**
 * While a TV counts up to who won, phones don't give it away. Only for a page that saw the
 * game end, so opening it later shows the result straight away.
 */
function useFinaleWait(room: RoomView, screens: ActivityScreens | null): boolean {
  const act = room.activity!;
  const over = act.winners !== null;
  const [, bump] = useState(0);
  const seen = useRef<{ game: number; until: number | null } | null>(null);
  if (!over) seen.current = { game: act.game, until: null };
  else if (seen.current?.game === act.game) seen.current.until ??= Date.now() + (screens?.finaleMs?.(act.view) ?? 0);
  const until = over && room.tvs > 0 && seen.current?.game === act.game ? (seen.current.until ?? 0) : 0;
  useEffect(() => {
    const left = until - Date.now();
    if (left <= 0) return;
    const t = setTimeout(() => bump((n) => n + 1), left + 20);
    return () => clearTimeout(t);
  }, [until]);
  return until > Date.now();
}

/** After a game: the host plays it again or picks a different one; everyone else hears which. */
function WhatNext({ room, send, disabled }: { room: RoomView; send: Send; disabled: boolean }) {
  const ui = SHELF[room.activity!.id];
  if (room.you !== room.host) return <p className="text-muted-foreground">{room.hostName ? `${room.hostName} is picking what’s next.` : 'The host is picking what’s next.'}</p>;
  return (
    <Panel title="What next?" icon={<Play className="text-primary size-5" />}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" onClick={() => send({ t: 'again' })} disabled={disabled}>
          <Repeat /> Play {ui.name} again
        </Button>
        <Button size="lg" variant="outline" onClick={() => send({ t: 'lobby' })} disabled={disabled}>
          <Shuffle /> Pick a different game
        </Button>
      </div>
    </Panel>
  );
}

/** A game that runs on the TV or a page, with nobody's page running it right now. */
function RunnerAway({ room }: { room: RoomView }) {
  const onTv = room.activity!.runsOn === 'tv';
  return (
    <p className="text-muted-foreground flex items-center gap-2" role="status">
      <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden />
      {onTv ? 'Waiting for the TV. Open this party on it and tap This screen is the TV.' : 'Waiting for a player’s page to come back.'}
    </p>
  );
}

/** Everyone's emotes over the page, while a game is over. */
function RoomEmotes({ emotes, room, tv }: { emotes: Emotes; room: RoomView; tv?: boolean }) {
  // With a TV on, everyone looks at that: a phone floats only its own, so a tap shows it worked.
  const who = (from: string | number) => (tv || room.tvs === 0 || from === room.you ? (room.seats.find((s) => s.key === from) ?? null) : null);
  const left = !tv && room.seats.length === 2 ? (room.you ?? room.seats[0]!.key) : undefined;
  return <EmoteFloats emotes={emotes} who={who} left={left} tv={tv} />;
}

function Winners({ room }: { room: RoomView }) {
  const winners = room.activity!.winners!;
  // Every winner, you first ("you"), then the rest in seat order.
  const won = room.seats.filter((s) => winners.includes(s.key));
  const names = [...won.filter((s) => s.key === room.you).map(() => 'you'), ...won.filter((s) => s.key !== room.you).map((s) => s.name)];
  return (
    <p className="bg-(--brand-accent)/15 flex items-center gap-2 rounded-2xl px-4 py-3 text-lg font-semibold">
      <Trophy className="text-(--brand-accent) size-5 shrink-0" />
      {names.length ? `A win for ${listNames(names)}.` : 'Nobody won that one.'}
    </p>
  );
}

function Lobby({ room, you, send, disabled }: { room: RoomView; you: SeatView | null; send: Send; disabled: boolean }) {
  const host = !!you && you.host;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {room.signup && <Signup room={room} send={send} disabled={disabled} />}
        <CodeCard code={room.code} host={host} />
        {!you && <JoinPanel room={room} send={send} disabled={disabled} />}
        {room.signup ? null : host ? <Shelf room={room} send={send} disabled={disabled} /> : <UpNext room={room} seated={!!you} />}
        {room.history.length > 0 && <Tonight room={room} />}
      </div>
      <aside className="flex flex-col gap-4">
        <People room={room} send={send} disabled={disabled} />
        {you && (
          <Button
            variant="ghost"
            onClick={() => {
              if (confirm(`Leave the party? ${you.wins ? 'Your wins go with you.' : ''}`)) {
                send({ t: 'leave' });
                forgetLastRoom();
                navigate('/');
              }
            }}
            disabled={disabled}
          >
            <LogOut /> Leave the party
          </Button>
        )}
        {host && (
          <Button
            variant="ghost"
            className="text-destructive hover:text-destructive"
            onClick={() => {
              if (confirm('End the party for everyone? Every phone and TV leaves the room, and the code stops working.')) send({ t: 'end-party' });
            }}
            disabled={disabled}
          >
            <OctagonX /> End the party
          </Button>
        )}
        {!host && (
          <Link
            href={`/party/${room.code}/tv`}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex min-h-11 items-center justify-center gap-2 rounded-md text-sm focus-visible:ring-2 focus-visible:outline-none"
          >
            <Tv className="size-4" aria-hidden /> This screen is the TV
          </Link>
        )}
      </aside>
    </div>
  );
}

/** The host picked a game with fewer spots than people here: everyone says if they're in, first come. */
function Signup({ room, send, disabled }: { room: RoomView; send: Send; disabled: boolean }) {
  const signup = room.signup!;
  const host = room.you === room.host;
  const isIn = !!room.you && signup.in.includes(room.you);
  const full = signup.in.length >= signup.max;
  const left = signup.max - signup.in.length;
  const ins = signup.in.flatMap((k) => room.seats.find((s) => s.key === k) ?? []);
  return (
    <div className="flex flex-col gap-3">
      <GameBanner id={signup.id} />
      <Panel title="Who’s in?" icon={<Hand className="text-primary size-5" />}>
        <p className="text-lg">
          <span className="font-heading font-bold tabular-nums">
            {signup.in.length} of {signup.max}
          </span>{' '}
          spots taken. {full ? 'It’s full.' : `${left} left, first come.`}
        </p>
        {room.you &&
          (isIn ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <p className="bg-primary/10 text-primary flex min-h-12 items-center gap-2 rounded-xl px-4 text-lg font-bold">
                <Check /> You’re in
              </p>
              <Button variant="ghost" onClick={() => send({ t: 'out' })} disabled={disabled}>
                Sit this one out
              </Button>
            </div>
          ) : (
            <Button size="lg" onClick={() => send({ t: 'in' })} disabled={disabled || full} className="h-14 text-lg sm:self-start">
              <Hand /> {full ? 'It’s full' : 'I’m in'}
            </Button>
          ))}
        {ins.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Who’s in">
            {ins.map((s) => (
              <li key={s.key} className="bg-muted flex items-center gap-2 rounded-full py-1 pr-3 pl-1">
                <Avatar name={s.name} src={s.picture} className="size-7" />
                <span className="max-w-32 truncate text-sm font-semibold">{s.name}</span>
              </li>
            ))}
          </ul>
        )}
        {host && (
          <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center">
            <Button size="lg" onClick={() => send({ t: 'go' })} disabled={disabled || signup.in.length < signup.min}>
              <Play /> Start with {signup.in.length}
            </Button>
            <Button variant="ghost" onClick={() => send({ t: 'lobby' })} disabled={disabled}>
              Pick another game
            </Button>
            {signup.in.length < signup.min && <span className="text-muted-foreground text-sm">It needs at least {signup.min}.</span>}
          </div>
        )}
      </Panel>
    </div>
  );
}

/** The code, big. The host gets This screen is the TV here; everyone else has it small at the bottom. */
function CodeCard({ code, host }: { code: string; host: boolean }) {
  return (
    <div className="bg-primary text-primary-foreground flex flex-col items-center gap-2 rounded-3xl p-5 text-center sm:p-6">
      <span className="text-sm tracking-[0.25em] uppercase opacity-80">The party’s code</span>
      <CopyCode code={code} className="font-heading text-5xl font-bold tracking-[0.2em] sm:text-7xl" />
      <span className="opacity-90">Everyone opens {location.host} on their own phone and types it in.</span>
      <span className="text-sm opacity-80">Got a TV? Do the same on it and tap This screen is the TV{host ? '' : ' at the bottom'}.</span>
      {host && (
        <ButtonLink href={`/party/${code}/tv`} variant="secondary" className="mt-1">
          <Tv /> This screen is the TV
        </ButtonLink>
      )}
    </div>
  );
}

/** Taking a seat: a guest types a name; someone signed in joins as themself. */
function JoinPanel({ room, send, disabled }: { room: RoomView; send: Send; disabled: boolean }) {
  const { user } = useUser();
  const [name, setName] = useState('');
  if (room.kicked)
    return (
      <Panel>
        <p>The host took you out of this game. You can join again once it’s over.</p>
      </Panel>
    );
  function join(e: FormEvent) {
    e.preventDefault();
    send({ t: 'join', name });
  }
  return (
    <Panel title="Join the party" icon={<UserPlus className="text-primary size-5" />}>
      {user ? (
        <Button size="lg" onClick={() => send({ t: 'join', name: '' })} disabled={disabled} className="sm:self-start">
          <UserPlus /> Join as {user.name.split(' ')[0]}
        </Button>
      ) : (
        <form onSubmit={join} className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={NAME_MAX}
            placeholder="Your name"
            aria-label="Your name"
            autoComplete="nickname"
            enterKeyHint="go"
            className="sm:max-w-72"
          />
          <Button type="submit" size="lg" disabled={disabled || !name.trim()}>
            <UserPlus /> Join
          </Button>
        </form>
      )}
      <p className="text-muted-foreground text-sm">Or stay on this page to watch.</p>
    </Panel>
  );
}

/** Everyone but the host, in the lobby: the game the host picked, or that they're picking one. */
function UpNext({ room, seated }: { room: RoomView; seated: boolean }) {
  const host = room.hostName || 'The host';
  if (!room.choice)
    return (
      <Panel>
        {seated && (
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Check className="text-primary" /> You’re in.
          </p>
        )}
        <p className="text-muted-foreground">{host} is picking a game.</p>
      </Panel>
    );
  const ui = SHELF[room.choice];
  return (
    <div className="flex flex-col gap-3">
      <GameBanner id={room.choice} />
      <p className="text-muted-foreground">
        Up next: <span className="text-foreground font-semibold">{ui.name}</span>. {host} is getting it ready.
      </p>
    </div>
  );
}

/** The host's lobby: pick a game from the list, set it up, and start it. */
function Shelf({ room, send, disabled }: { room: RoomView; send: Send; disabled: boolean }) {
  const [picking, setPicking] = useState(false);
  const choose = (id: ActivityId) => {
    setPicking(false);
    send({ t: 'choose', activity: id });
  };
  return (
    <>
      {room.choice ? (
        <ChosenGame key={room.choice} id={room.choice} room={room} send={send} disabled={disabled} onChange={() => setPicking(true)} />
      ) : (
        <Panel title="Pick a game" icon={<Play className="text-primary size-5" />}>
          <p className="text-muted-foreground">Everyone here, and the TV, sees the game you pick.</p>
          <Button size="lg" onClick={() => setPicking(true)} disabled={disabled} className="h-14 text-lg sm:self-start">
            <Play /> Pick a game
          </Button>
          <ul className="flex flex-wrap gap-1.5" aria-hidden>
            {SHELF_IDS.map((id) => (
              <li key={id}>
                <GameIcon id={id} className="size-8 rounded-lg sm:size-9" />
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <GamePicker open={picking} onClose={() => setPicking(false)} room={room} onPick={choose} />
    </>
  );
}

/** Every game on the shelf, to pick one: its icon, what it is and how many play. */
function GamePicker({ open, onClose, room, onPick }: { open: boolean; onClose: () => void; room: RoomView; onPick: (id: ActivityId) => void }) {
  const here = room.seats.filter((s) => s.online).length;
  return (
    <Dialog open={open} onClose={onClose} title="Pick a game" description={`${here} ${here === 1 ? 'person is' : 'people are'} here.`}>
      <ul className="-mx-1 flex flex-col gap-1 pt-1">
        {SHELF_IDS.map((id) => {
          const ui = SHELF[id];
          const { min, max } = ui.players;
          const chosen = room.choice === id;
          const note = ui.needsTv && room.tvs === 0 ? 'Needs a TV' : here > max ? 'People opt in' : here < min ? `Needs ${min - here} more` : null;
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onPick(id)}
                aria-current={chosen || undefined}
                className={cn(
                  'hover:bg-muted focus-visible:ring-ring flex min-h-16 w-full items-center gap-3 rounded-xl p-2 text-left focus-visible:ring-2 focus-visible:outline-none',
                  chosen && 'bg-primary/10',
                )}
              >
                <GameIcon id={id} className="size-12 shrink-0 rounded-xl" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-2 font-semibold">
                    {ui.name}
                    {chosen && <Check className="text-primary size-4" aria-label="Picked" />}
                  </span>
                  <span className="text-muted-foreground text-sm">
                    {ui.blurb} {min === max ? min : `${min} to ${max}`} players.
                  </span>
                </span>
                {note && <span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold">{note}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

/** The game the host picked: its banner, who'll play, its settings (in their own dialog) and Start. */
function ChosenGame({ id, room, send, disabled, onChange }: { id: ActivityId; room: RoomView; send: Send; disabled: boolean; onChange: () => void }) {
  const ui = SHELF[id];
  const screens = useScreens(id);
  const { min, max } = ui.players;
  // The ones it used last, once its screens (with its settings' rules) are here. Until then
  // Start sends none, and the room uses the ones it used last.
  const [edited, setSettings] = useState<unknown>(undefined);
  const settings = edited !== undefined ? edited : screens ? (screens.settings.parse(room.shelf[id]) ?? screens.settings.initial) : null;
  const [setting, setSetting] = useState(false);
  const here = room.seats.filter((s) => s.online).length;
  const optIn = here > max;
  const count = Math.min(here, max);
  const tooFew = !optIn && here < min;
  const noTv = ui.needsTv && room.tvs === 0;
  // The settings are kept with the room when the dialog closes, so Play again and the next host have them.
  const doneSetting = () => {
    setSetting(false);
    if (edited !== undefined) send({ t: 'choose', activity: id, settings: edited });
  };
  return (
    <div className="flex flex-col gap-3">
      <GameBanner id={id} />
      <Panel>
        <p className="text-muted-foreground">
          {ui.name}: {min === max ? min : `${min} to ${max}`} players.
        </p>
        <p className="font-semibold">
          {noTv
            ? `${ui.name} plays on a TV. Open this party on one and tap This screen is the TV.`
            : optIn
              ? `${here} are here and it takes ${max}: everyone gets to say if they’re in, first come.`
              : tooFew
                ? `Waiting for ${min - here} more to join.`
                : 'Everyone here plays.'}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button size="lg" onClick={() => send({ t: 'pick', activity: id, settings })} disabled={disabled || tooFew || noTv}>
            {optIn ? <Hand /> : <Play />} {optIn ? 'Ask who’s in' : `Start ${ui.name}`}
          </Button>
          <Button size="lg" variant="outline" onClick={() => setSetting(true)} disabled={disabled || !screens}>
            <SlidersHorizontal /> Settings
          </Button>
          <Button size="lg" variant="ghost" onClick={onChange} disabled={disabled}>
            <Shuffle /> Pick a different game
          </Button>
        </div>
      </Panel>
      <Dialog
        open={setting}
        onClose={doneSetting}
        title={`${ui.name} settings`}
        footer={
          <Button size="lg" onClick={doneSetting}>
            <Check /> Done
          </Button>
        }
      >
        {screens && <screens.Settings settings={settings} players={Math.max(count, 1)} onChange={setSettings} disabled={disabled} />}
      </Dialog>
    </div>
  );
}

/** Everyone in the room, their wins, and the host's tools for each. */
function People({ room, send, disabled }: { room: RoomView; send: Send; disabled: boolean }) {
  const host = room.you === room.host;
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const me = room.seats.find((s) => s.key === room.you);
  return (
    <Panel title={`Here (${room.seats.length})`} icon={<Users className="text-primary size-5" />}>
      <ul className="-mx-2 flex flex-col">
        {room.seats.map((s) => (
          <li key={s.key} className="flex min-h-14 items-center gap-3 px-2 py-1.5">
            <span className="relative">
              <Avatar name={s.name} src={s.picture} className="size-10" />
              <OnlineDot on={s.online} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-center gap-1.5 font-semibold">
                <span className="truncate">{s.name}</span>
                {s.key === room.you && <span className="text-muted-foreground text-xs font-normal">(you)</span>}
                {s.host && <Crown className="text-primary size-3.5 shrink-0" aria-label="Host" />}
              </span>
              {s.guest && <span className="text-muted-foreground text-xs">Guest</span>}
            </span>
            {host && !s.host && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Make ${s.name} the host`}
                  title="Make host"
                  disabled={disabled}
                  onClick={() => confirm(`Make ${s.name} the host?`) && send({ t: 'host', seat: s.key })}
                >
                  <UserCheck />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${s.name}`}
                  title="Remove"
                  disabled={disabled}
                  onClick={() => confirm(`Remove ${s.name} from the party?`) && send({ t: 'kick', seat: s.key })}
                >
                  <UserX />
                </Button>
              </>
            )}
            <span className="flex w-10 items-center justify-end gap-1 font-bold tabular-nums" aria-label={`${s.wins} ${s.wins === 1 ? 'win' : 'wins'}`}>
              <Trophy className="text-primary size-4" aria-hidden /> {s.wins}
            </span>
          </li>
        ))}
      </ul>
      {room.canTakeHost && (
        <Button variant="outline" onClick={() => send({ t: 'take-host' })} disabled={disabled}>
          <Crown /> {room.hostName ? `${room.hostName} is away. Take over as host` : 'Take over as host'}
        </Button>
      )}
      {me?.guest &&
        (renaming ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send({ t: 'rename', name });
              setRenaming(false);
            }}
          >
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} aria-label="Your name" autoFocus enterKeyHint="done" />
            <Button type="submit" disabled={disabled || !name.trim()}>
              Save
            </Button>
          </form>
        ) : (
          <Button
            variant="ghost"
            className="self-start"
            onClick={() => {
              setName(me.name);
              setRenaming(true);
            }}
          >
            <Pencil /> Change your name
          </Button>
        ))}
    </Panel>
  );
}

/** The games played tonight, the latest first. */
function Tonight({ room }: { room: RoomView }) {
  return (
    <Panel title="Tonight" icon={<Trophy className="text-primary size-5" />}>
      <ol className="flex flex-col gap-2">
        {[...room.history].reverse().map((h, i) => (
          <li key={`${h.at}-${i}`} className="bg-muted/50 flex items-center gap-3 rounded-xl px-3 py-2">
            <span className="font-semibold">{SHELF[h.id].name}</span>
            <span className="text-muted-foreground flex-1 text-right text-sm">{h.winners.length ? listNames(h.winners) : 'Nobody won'}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

// ---------- /party/<CODE>/tv ----------

/** The lobby's music, with no game on: none yet. A cue here (src/music/tracks.ts) would play on every TV in a lobby. */
const LOBBY_MUSIC: MusicPick | null = null;

export function PartyTv({ code }: { code: string }) {
  useTvScreen();
  const { user, loading, login } = useUser();
  const stream = useStreamPort();
  const emotes = useEmotes();
  const sock = useLiveSocket<RoomView, ClientMessage>(`/api/party/rooms/${code}/socket?tv=1`, loading || !user ? undefined : user.id, (m) => (stream.onOther(m), emotes.onOther(m)));
  stream.through.current = sock.sendQuiet;
  const room = sock.game;
  const act = room?.activity ?? null;
  const upNext = act?.id ?? room?.signup?.id ?? room?.choice ?? null;
  useActivityTheme(upNext ? SHELF[upNext].theme : null);
  const screens = useScreens(upNext);
  // A new build waits for the game to end (unless something breaks), so the TV doesn't
  // reload, and leave full screen, in the middle of one (src/build.ts).
  const gameOn = !!act && act.winners === null;
  useEffect(() => (gameOn ? holdReloads() : undefined), [gameOn]);
  useHoldScreens(gameOn ? act.paused : null);
  // This TV plays at the room's levels, unless it's muted itself (src/sound.ts).
  useRoomSound(true, room?.audio);
  // The game's music (its screens say which, from its view), or the lobby's.
  const music = act && screens && upNext === act.id ? screens.music?.(act.view) : undefined;
  useMusic(act ? (music?.pick ?? null) : LOBBY_MUSIC, music?.soon);
  const debug = useState(wantsSoundDebug)[0];
  const page = tvPage();
  return (
    <>
      {page}
      {debug && <SoundDebug />}
    </>
  );

  /** The page itself, by where the room is. */
  function tvPage() {
    if (!loading && !user)
      return (
        <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-8 text-center">
          <Tv className="text-primary size-12" />
          <p className="max-w-lg text-2xl">A TV for the party has to be signed in. It never shows anything of yours.</p>
          <Button size="lg" onClick={() => login()}>
            <LogIn /> Sign in
          </Button>
        </main>
      );
    if (sock.gone)
      return (
        <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-8 text-center">
          <p className="text-2xl">{room ? 'The host ended the party. Thanks for playing!' : `There’s no party with the code ${code}.`}</p>
          <ButtonLink href="/party">Start a party</ButtonLink>
        </main>
      );
    if (!room)
      return (
        <main className="flex min-h-svh items-center justify-center gap-3 text-2xl">
          <LoaderCircle className="size-8 animate-spin" /> Joining the party…
        </main>
      );
    if (act) {
      const corner = (
        <span className="flex flex-col">
          <span className="font-heading text-(--brand-accent) text-3xl font-bold tracking-[0.2em]">{room.code}</span>
          <span className="text-sm opacity-75">Party · join at {location.host}</span>
        </span>
      );
      if (!screens || upNext !== act.id)
        return (
          <main className="flex min-h-svh items-center justify-center">
            <GettingReady id={act.id} className="text-3xl" />
          </main>
        );
      return (
        <>
          <screens.Tv view={act.view} room={room} connected={sock.connected} corner={corner} send={sock.send} stream={stream.port} />
          {act.paused && act.winners === null && <PausedCover paused={act.paused} host={false} tv />}
          {act.winners !== null && <RoomEmotes emotes={emotes} room={room} tv />}
        </>
      );
    }
    return <TvLobby room={room} connected={sock.connected} />;
  }
}

/** The TV while people opt in: the game's banner, and who's in so far. */
function TvSignup({ room }: { room: RoomView }) {
  const signup = room.signup!;
  const ins = signup.in.flatMap((k) => room.seats.find((s) => s.key === k) ?? []);
  return (
    <div className="flex w-full max-w-5xl flex-col gap-5 text-left">
      <GameBanner id={signup.id} tv />
      <p className="font-heading text-center text-4xl font-bold">
        Who’s in? Tap I’m in on your phone.{' '}
        <span className="text-primary tabular-nums">
          {signup.in.length} of {signup.max}
        </span>
      </p>
      {ins.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-3">
          {ins.map((s) => (
            <li key={s.key} className="bg-card flex items-center gap-3 rounded-full border py-1.5 pr-5 pl-1.5 text-2xl font-semibold">
              <Avatar name={s.name} src={s.picture} className="size-10" />
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The TV once the host has picked a game: its banner, in its own look. The TV names the host only with the crown in the wins list. */
function TvUpNext({ room }: { room: RoomView }) {
  const ui = SHELF[room.choice!];
  return (
    <div className="flex w-full max-w-5xl flex-col gap-5 text-left">
      <GameBanner id={room.choice!} tv />
      <p className="font-heading text-center text-4xl font-bold">Up next: {ui.name}</p>
    </div>
  );
}

/** Every game on the shelf going by along the bottom of the TV, while the host hasn't picked one. */
function TvShelf() {
  // Two copies side by side, so the line goes round without a gap (`.party-marquee` in styles.css).
  const games = (copy: number) =>
    SHELF_IDS.map((id) => (
      <li key={`${copy}-${id}`} aria-hidden={copy > 0 || undefined} className="bg-card flex shrink-0 items-center gap-4 rounded-3xl border py-3 pr-8 pl-3 text-left">
        <GameIcon id={id} className="size-16 shrink-0 rounded-2xl" />
        <span className="flex flex-col">
          <span className="font-heading text-3xl font-bold whitespace-nowrap">{SHELF[id].name}</span>
          <span className="text-muted-foreground text-lg whitespace-nowrap">
            {SHELF[id].players.min} to {SHELF[id].players.max} players
          </span>
        </span>
      </li>
    ));
  return (
    <div className="party-marquee-mask w-full overflow-hidden" aria-label="Games on the shelf">
      <ul className="party-marquee flex w-max gap-4">
        {games(0)}
        {games(1)}
      </ul>
    </div>
  );
}

function TvLobby({ room, connected }: { room: RoomView; connected: boolean }) {
  const full = useFullscreen();
  // The TV's own mute, here before any game: a press also lets the browser play sound.
  const sound = useTvSoundButton();
  const ranked = [...room.seats].sort((a, b) => b.wins - a.wins);
  // A big room's wins get smaller rows, then two columns, so everyone fits.
  const crowded = room.seats.length > 10;
  const packed = room.seats.length > 16;
  const last = room.history.at(-1);
  const busy = !!room.signup || !!room.choice;
  return (
    <main className="grid h-svh grid-cols-[minmax(0,1fr)_auto] gap-8 overflow-hidden p-8">
      <section className="flex min-w-0 flex-col items-center gap-6 text-center">
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-4">
          <p className="text-muted-foreground text-2xl tracking-[0.3em] uppercase">Webecke Party · join at {location.host}</p>
          <p className={cn('font-heading text-primary leading-none font-bold tracking-[0.2em]', busy ? 'text-6xl' : 'text-[min(10rem,10vw)]')}>{room.code}</p>
          {!busy && (
            <p className="text-2xl">
              {room.seats.length} {room.seats.length === 1 ? 'person' : 'people'} here.
            </p>
          )}
          {room.signup ? <TvSignup room={room} /> : room.choice && <TvUpNext room={room} />}
          {last && !busy && (
            <p className="text-muted-foreground text-xl">
              Last game: {SHELF[last.id].name}, {last.winners.length ? `a win for ${listNames(last.winners)}` : 'nobody won'}.
            </p>
          )}
        </div>
        {!busy && <TvShelf />}
      </section>
      <aside className={cn('flex min-h-0 flex-col gap-4', packed ? 'w-[32rem]' : 'w-[24rem]')}>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-2xl font-bold">
            <Trophy className="text-primary size-6" /> Wins
          </span>
          <span className="flex items-center">
            <TvSoundButton sound={sound} />
            {full.can && (
              <Button variant="ghost" size="icon" aria-label={full.on ? 'Leave full screen' : 'Full screen'} onClick={full.toggle}>
                <Maximize />
              </Button>
            )}
          </span>
        </div>
        <ol className={cn('min-h-0 flex-1 overflow-hidden', packed ? 'grid grid-cols-2 content-start gap-1.5' : cn('flex flex-col', crowded ? 'gap-1' : 'gap-2'))}>
          {ranked.map((s) => (
            <li
              key={s.key}
              className={cn(
                'bg-card flex min-w-0 shrink-0 items-center gap-3 rounded-2xl border px-4',
                packed ? 'gap-2 px-2.5 py-1 text-base' : crowded ? 'py-1 text-lg' : 'py-2 text-xl',
              )}
            >
              <span className="relative shrink-0">
                <Avatar name={s.name} src={s.picture} className={packed ? 'size-7' : crowded ? 'size-8' : 'size-10'} />
                <OnlineDot on={s.online} />
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
              {s.host && <Crown className={cn('text-primary shrink-0', packed ? 'size-4' : 'size-5')} aria-label="Host" />}
              <span className={cn('font-heading font-bold tabular-nums', packed ? 'text-lg' : crowded ? 'text-xl' : 'text-2xl')}>{s.wins}</span>
            </li>
          ))}
        </ol>
        {!connected && (
          <p className="text-muted-foreground flex items-center gap-2">
            <WifiOff className="size-5" /> Reconnecting…
          </p>
        )}
      </aside>
    </main>
  );
}
