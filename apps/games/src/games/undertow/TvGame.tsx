/**
 * TV mode (/undertow/<CODE>/tv): the game for a big landscape screen the whole room can see.
 * It connects with `?tv=1`, so the Worker connects it as nobody whoever is signed in
 * (worker/undertow/api.ts), and the game sends it only what the whole room may know
 * (`tvView` in shared/undertow/game.ts): who's aboard as far as anyone knows, the jobs
 * done, the alarms, the meetings and their votes, and everything at the end. It never
 * gets where anyone is, or a helmet nobody has found: on a screen everyone can see, that
 * would give the Mimics away. Someone playing can put their own laptop on the TV.
 *
 * On a wide screen it fills the screen without scrolling: the deep across the top with the
 * phase and its clock (the join code in the lobby), then a big middle (the crew, the
 * station with its alarms, the vote's result) and a side column with what's happening now
 * (the jobs, the meeting and its chat, the story at the end). Everything grows with the
 * screen (`data-tv` on <html>, styles.css), the screen stays awake, and it can go full
 * screen. A sabotage takes over the whole screen as an emergency (Emergency.tsx).
 */
import { Button, ButtonLink, cn } from '@webecke/ui';
import { Bell, Check, Crown, Eye, LoaderCircle, Maximize, MessageCircle, Minimize, ScrollText, Trophy, WifiOff, Wrench, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BELL, FIXES, H, HALLS, ROOMS, W } from '../../../shared/undertow/map';
import { MIN_PLAYERS, maxMimics, type ClientMessage, type GameView, type PlayerView } from '../../../shared/undertow/online';
import { useFullscreen, useTvScreen } from '../../tv';
import { useLiveSocket } from '../../useLiveSocket';
import { DiverBadge, drawStation } from './art';
import { EmergencyFrame, EmergencySplash, FixList, SABOTAGE_WORDS, SabotageIcon, URGENT_SECS, useSabotageEvent } from './Emergency';
import { Clock, HelmetMark, useLeft } from './parts';
import { WHY, storyText } from './Screen';

export function TvGame({ code }: { code: string }) {
  // Always nobody: the socket never says who's signed in, so it needn't wait to find out.
  const sock = useLiveSocket<GameView, ClientMessage>(`/api/undertow/games/${code}/socket?tv=1`, 'tv');
  useTvScreen();
  return <UndertowTvScreen code={code} g={sock.game} gone={sock.gone} connected={sock.connected} />;
}

/**
 * The game on the big screen, whatever its phase. A Webecke Party room's TV shows its
 * dives with this too (src/games/undertow/Party.tsx), with its own `corner` (the room's
 * code) in place of Undertow's, and no way back to Undertow's own page.
 */
export function UndertowTvScreen({ code, g, gone = false, connected, corner }: { code: string; g: GameView | null; gone?: boolean; connected: boolean; corner?: ReactNode }) {
  const stamp = useMemo(() => (g ? Date.now() : 0), [g]);
  return (
    <main className="flex flex-1 flex-col gap-4 bg-[#020a14] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-white sm:p-6 lg:h-svh lg:flex-none lg:gap-5 lg:overflow-hidden">
      <TopBar code={code} g={g} connected={connected} corner={corner} />
      {gone ? (
        <p className="py-10 text-center text-2xl">There’s no game with the code {code}.</p>
      ) : !g ? (
        <p className="flex items-center justify-center gap-2 py-10 text-xl text-white/70">
          <LoaderCircle className="size-6 animate-spin" /> Diving down to the station…
        </p>
      ) : (
        <>
          <Siren g={g} stamp={stamp} />
          <Hero g={g} stamp={stamp} />
          <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,28%)] lg:grid-rows-[minmax(0,1fr)] lg:gap-5">
            <Middle g={g} />
            <aside className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
              <Side g={g} />
            </aside>
          </div>
        </>
      )}
    </main>
  );
}

/** The code, the round, full screen, and the way back to the game's page (a party room's TV: its own corner instead). */
function TopBar({ code, g, connected, corner }: { code: string; g: GameView | null; connected: boolean; corner?: ReactNode }) {
  const full = useFullscreen();
  return (
    <div className="flex shrink-0 items-center gap-2">
      {corner ? (
        <div className="min-w-0 flex-1">{corner}</div>
      ) : (
        <h1 className="flex min-w-0 flex-1 items-baseline gap-2 overflow-hidden text-xl font-bold whitespace-nowrap">
          Undertow <span className="font-heading text-(--glow) tracking-[0.2em]">{code}</span>
          <span className="hidden text-sm font-normal text-white/60 sm:inline">TV mode{g && g.round > 1 ? ` · game ${g.round}` : ''}</span>
        </h1>
      )}
      {g && !connected && (
        <span className="flex items-center gap-1 text-sm text-white/70" role="status" aria-label="Reconnecting">
          <WifiOff className="size-4" /> <span className="hidden sm:inline">Reconnecting…</span>
        </span>
      )}
      {g && g.watching > 0 && (
        <span className="mr-1 hidden items-center gap-1 text-sm text-white/60 sm:flex" aria-label={`${g.watching} watching`}>
          <Eye className="size-4" /> {g.watching}
        </span>
      )}
      {full.can && (
        <Button variant="ghost" size="icon" onClick={full.toggle} aria-label={full.on ? 'Leave full screen' : 'Full screen'} title={full.on ? 'Leave full screen' : 'Full screen'}>
          {full.on ? <Minimize /> : <Maximize />}
        </Button>
      )}
      {!corner && (
        <ButtonLink href={`/undertow/${code}`} variant="ghost" size="icon" aria-label="Leave TV mode" title="Leave TV mode">
          <X />
        </ButtonLink>
      )}
    </div>
  );
}

const nameOf = (g: GameView, key: string | null | undefined) => g.players.find((p) => p.key === key)?.name ?? 'Someone';
/** Everyone still playing, as far as the room knows. */
const aboard = (g: GameView) => g.players.filter((p) => !p.left && p.alive);

// ---------- The deep: the phase, its clock, and in the lobby the code ----------

function Hero({ g, stamp }: { g: GameView; stamp: number }) {
  const mt = g.meeting;
  const on = aboard(g).length;
  const mimics = g.settings.mimics === 1 ? '1 Mimic' : `${g.settings.mimics} Mimics`;
  let title: string;
  let sub: string;
  let clock: number | null = null;
  let mimicSide = false;
  switch (g.phase) {
    case 'lobby':
      title = 'The crew gathers';
      sub = `${g.players.length} ${g.players.length === 1 ? 'diver' : 'divers'} · ${g.hostName} hosts`;
      break;
    case 'reveal':
      title = 'The dive begins…';
      sub = `${mimics} among you. Look at your own phone.`;
      clock = g.revealLeft;
      break;
    case 'play':
      title = g.sabotage ? SABOTAGE_WORDS[g.sabotage.kind].title : 'Down in the deep';
      sub = g.sabotage ? SABOTAGE_WORDS[g.sabotage.kind].line : `${on} aboard · ${mimics} at the start`;
      clock = g.sabotage?.kind === 'breach' ? g.sabotage.timeLeft : null;
      break;
    case 'meeting':
      title = mt?.stage === 'result' ? 'The vote is in' : 'Crew meeting';
      sub = mt?.body ? `${nameOf(g, mt.by)} found ${nameOf(g, mt.body)}’s empty helmet` : `${nameOf(g, mt?.by)} rang the bell`;
      clock = mt && mt.stage !== 'result' ? mt.timeLeft : null;
      break;
    case 'over':
      title = g.winner?.side === 'mimic' ? 'The Mimics win!' : 'The divers win!';
      mimicSide = g.winner?.side === 'mimic';
      sub = g.winner ? WHY[g.winner.why] : '';
      break;
    case 'cancelled':
      title = 'The game was ended';
      sub = `${g.hostName} ended it`;
      break;
  }
  const sab = g.phase === 'play' ? g.sabotage : null;
  return (
    <section
      className={cn(
        'deep relative min-h-40 shrink-0 overflow-hidden rounded-2xl border border-white/10 lg:h-[24%] lg:min-h-40',
        mimicSide && 'bg-[radial-gradient(60%_80%_at_30%_-10%,rgb(255_79_139/0.35),transparent_60%),linear-gradient(180deg,#4a0b26_0%,#1a0614_50%,#020a14_100%)]',
        sab && cn(SABOTAGE_WORDS[sab.kind].tone, 'border-2 border-(--siren) bg-[#0d0004]'),
      )}
    >
      {sab ? (
        <>
          {/* The emergency: the deep turns to warning light, with tape along the bottom. */}
          <div className="siren-wash pointer-events-none absolute inset-0 bg-[radial-gradient(70%_140%_at_15%_0%,var(--siren),transparent_70%)] opacity-60" aria-hidden />
          <div className="hazard-tape pointer-events-none absolute inset-x-0 bottom-0 z-10 h-3" aria-hidden />
        </>
      ) : (
        <div className="bubbles pointer-events-none absolute inset-0" aria-hidden />
      )}
      <div className="relative flex size-full min-h-40 flex-col items-start justify-end gap-4 bg-linear-to-t sm:flex-row sm:items-end sm:justify-between from-black/70 via-black/20 to-transparent p-5 lg:px-8 lg:py-6">
        <div className="min-w-0">
          <h2
            key={title}
            className={cn(
              'reveal-in font-heading flex items-center gap-4 text-4xl font-bold drop-shadow-lg sm:text-6xl xl:text-7xl',
              g.phase === 'over' && (mimicSide ? 'text-(--mimic)' : 'text-(--glow)'),
              sab && 'siren-glow tracking-[0.08em] text-white uppercase',
            )}
          >
            {sab && <SabotageIcon kind={sab.kind} className="siren-blink size-10 shrink-0 text-(--siren) sm:size-14 xl:size-16" />}
            {title}
          </h2>
          <p className="mt-1 text-lg text-white/85 lg:text-2xl">{sub}</p>
        </div>
        {g.phase === 'lobby' ? (
          <JoinCode code={g.code} />
        ) : (
          clock !== null &&
          (sab?.kind === 'breach' ? (
            <BreachClock timeLeft={clock} stamp={stamp} />
          ) : (
            <Clock timeLeft={clock} stamp={stamp} className="shrink-0 rounded-2xl bg-black/55 px-4 py-2 text-4xl text-white lg:text-6xl [&>svg]:size-8 lg:[&>svg]:size-12" />
          ))
        )}
      </div>
    </section>
  );
}

/** A cracked hull's seconds, huge and red, shaking at the end. */
function BreachClock({ timeLeft, stamp }: { timeLeft: number; stamp: number }) {
  const left = useLeft(timeLeft, stamp);
  const secs = Math.ceil((left ?? 0) / 1000);
  return (
    <span
      className={cn(
        'font-heading siren-glow shrink-0 rounded-2xl border-2 border-(--siren) bg-black/70 px-5 py-1 text-6xl font-bold text-(--siren) tabular-nums lg:text-8xl',
        secs <= URGENT_SECS && 'siren-shake',
      )}
      role="timer"
      aria-label={`${secs} seconds until the hull gives way`}
    >
      {secs}
    </span>
  );
}

/** The emergency over the whole screen while a sabotage lasts, and its banner as it starts and ends. */
function Siren({ g, stamp }: { g: GameView; stamp: number }) {
  const event = useSabotageEvent(g);
  const sab = g.phase === 'play' ? g.sabotage : null;
  const left = useLeft(sab?.timeLeft ?? null, stamp);
  const urgent = left !== null && Math.ceil(left / 1000) <= URGENT_SECS;
  return (
    <>
      {sab && (
        <div className="pointer-events-none fixed inset-0 z-20">
          <EmergencyFrame kind={sab.kind} urgent={urgent} tv />
        </div>
      )}
      {event && (
        <div className="pointer-events-none fixed inset-0 z-30">
          <EmergencySplash key={event.n} event={event} tv />
        </div>
      )}
    </>
  );
}

/** The code in the deep, big enough to read from the back of the room. */
function JoinCode({ code }: { code: string }) {
  return (
    <div className="flex shrink-0 flex-col items-end gap-2 rounded-2xl bg-black/55 p-3 lg:p-4">
      <p className="text-white/80 lg:text-lg">
        Join at <span className="font-semibold text-white">{location.host}</span>
      </p>
      <p className="flex gap-2" aria-label={`Code ${code.split('').join(' ')}`}>
        {code.split('').map((c, i) => (
          <span key={i} className="font-heading flex size-14 items-center justify-center rounded-xl border-2 border-(--glow)/70 bg-(--glow)/15 text-4xl font-bold text-(--glow) lg:size-20 lg:text-6xl">
            {c}
          </span>
        ))}
      </p>
    </div>
  );
}

// ---------- The middle: the crew, the station, or the vote's result ----------

function Middle({ g }: { g: GameView }) {
  if (g.phase === 'reveal' || g.phase === 'play') return <Station g={g} />;
  if (g.phase === 'meeting' && g.meeting?.stage === 'result') return <Surfacing g={g} />;
  if (g.phase === 'cancelled')
    return (
      <section className="flex min-h-40 items-center justify-center rounded-2xl border border-dashed border-white/15 p-6 text-center">
        <p className="text-2xl text-white/70">Stay on this screen: if {g.hostName} starts another game, it shows here.</p>
      </section>
    );
  return <Crew g={g} />;
}

/** How many columns the cards need so everyone fits on the screen. */
function columnsFor(n: number): number {
  if (n <= 4) return Math.max(Math.min(n, 2), 1);
  if (n <= 9) return 3;
  return 4;
}

/** Everyone in their suit: in the lobby, at meetings (who has voted) and at the end (who was who). */
function Crew({ g }: { g: GameView }) {
  const players = g.players.filter((p) => g.phase === 'over' || !p.left);
  const cols = columnsFor(players.length);
  const rows = Math.max(1, Math.ceil(players.length / cols));
  if (players.length === 0)
    return (
      <section className="flex min-h-40 items-center justify-center rounded-2xl border border-dashed border-white/15 p-6 text-center">
        <p className="text-2xl text-white/70">Nobody yet. Grab your phone and join with the code!</p>
      </section>
    );
  return (
    <ul
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:h-full lg:min-h-0 lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))] lg:grid-rows-[repeat(var(--rows),minmax(0,1fr))] lg:gap-4"
      style={{ '--cols': cols, '--rows': rows } as CSSProperties}
      aria-label="The crew"
    >
      {players.map((p) => (
        <CrewCard key={p.key} p={p} g={g} />
      ))}
    </ul>
  );
}

function CrewCard({ p, g }: { p: PlayerView; g: GameView }) {
  const mt = g.phase === 'meeting' ? g.meeting : null;
  const over = g.phase === 'over';
  const won = over && !!g.winner && p.role === g.winner.side;
  const mimic = p.role === 'mimic';
  const status: ReactNode = p.left ? (
    'Left the game'
  ) : !p.alive ? (
    'Gone'
  ) : mt?.stage === 'vote' ? (
    p.voted ? (
      <span className="flex items-center gap-1 text-(--glow)">
        <Check className="size-4" /> Voted
      </span>
    ) : (
      'Thinking…'
    )
  ) : mt?.body === p.key ? (
    'Helmet found'
  ) : mt?.by === p.key ? (
    mt.body ? 'Found the helmet' : 'Rang the bell'
  ) : g.phase === 'lobby' ? (
    p.online ? 'Here' : 'Away'
  ) : null;
  return (
    <li
      className={cn(
        'relative flex min-h-20 min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-white/10 bg-white/5 px-3 py-2 shadow-lg transition-colors duration-500 lg:min-h-0',
        (!p.alive || p.left) && 'border-dashed bg-white/[0.02] text-white/55',
        mt?.stage === 'vote' && p.voted && p.alive && 'border-(--glow)/50',
        won && (mimic ? 'border-(--mimic) ring-2 ring-(--mimic)/60' : 'border-(--glow) ring-2 ring-(--glow)/60'),
      )}
    >
      <span className="relative shrink-0">
        <DiverBadge suit={p.suit} ghost={!p.alive || p.left} className="size-14 min-[1600px]:size-20" />
        <span className={cn('absolute -top-0.5 -left-0.5 size-3 rounded-full border-2 border-[#020a14]', p.online ? 'bg-(--glow)' : 'bg-white/25')} aria-label={p.online ? 'Online' : 'Offline'} />
      </span>
      <span className={cn('flex min-w-0 flex-1 flex-col gap-0.5', won && 'pr-5')}>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={cn('truncate text-xl leading-tight font-semibold lg:text-2xl', !p.alive && 'line-through decoration-2')}>{p.name}</span>
          {p.host && <Crown className="size-4 shrink-0 text-[#f2c14e]" aria-label="Host" />}
        </span>
        {p.role && <span className={cn('text-sm font-bold tracking-wide uppercase', mimic ? 'text-(--mimic)' : 'text-(--glow)')}>{mimic ? 'Mimic' : 'Diver'}</span>}
        {status && <span className="flex min-w-0 items-center gap-1 text-sm text-white/60">{status}</span>}
      </span>
      {won && <Trophy className={cn('absolute top-2 right-2 size-5', mimic ? 'text-(--mimic)' : 'text-(--glow)')} aria-label="Won" />}
    </li>
  );
}

/**
 * The station from above, with nobody on it: where people are is never sent here. It shows
 * the alarms: where a sabotage gets fixed, until it is.
 */
function Station({ g }: { g: GameView }) {
  const url = useStationPicture();
  const sab = g.sabotage;
  const fixes = sab ? FIXES.filter((f) => (sab.kind === 'lights' ? f.id === 'fuse' : f.id !== 'fuse') && !sab.fixed.includes(f.id)) : [];
  return (
    <div className="flex flex-col gap-3 lg:min-h-0">
      <section className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#04121f]" aria-label="The station">
        <svg viewBox={`0 0 ${W} ${H}`} className="aspect-[46/30] w-full lg:aspect-auto lg:h-full" role="img" aria-label={fixes.length ? 'Map of the station, with what needs fixing' : 'Map of the station'}>
          {url ? (
            <image href={url} x={0} y={0} width={W} height={H} />
          ) : (
            <>
              {HALLS.map((h, i) => (
                <rect key={i} x={h.x} y={h.y} width={h.w} height={h.h} fill="#1b2733" />
              ))}
              {ROOMS.map((r) => (
                <rect key={r.id} x={r.x} y={r.y} width={r.w} height={r.h} rx={0.4} fill={r.tint} stroke="#475f77" strokeWidth={0.15} />
              ))}
            </>
          )}
          {/* The deep at night; darker with the lights cut. */}
          <rect x={0} y={0} width={W} height={H} fill="#020a14" opacity={sab?.kind === 'lights' ? 0.7 : 0.3} className="transition-opacity duration-700" />
          {sab && <rect x={0} y={0} width={W} height={H} className={cn(SABOTAGE_WORDS[sab.kind].tone, 'siren-wash fill-(--siren)')} fillOpacity={0.22} />}
          <circle cx={BELL.x} cy={BELL.y} r={0.6} fill="#ff9a2e" opacity={0.9} />
          {fixes.map((f) => (
            <g key={f.id} className={SABOTAGE_WORDS[sab!.kind].tone}>
              <circle cx={f.x} cy={f.y} r={2.2} fill="none" strokeWidth={0.3} className="siren-blink stroke-(--siren)" />
              <circle cx={f.x} cy={f.y} r={0.9} className="fill-(--siren)" />
              <path d={`M${f.x} ${f.y - 0.45} v0.5 M${f.x} ${f.y + 0.3} v0.05`} stroke="#000" strokeWidth={0.22} strokeLinecap="round" />
            </g>
          ))}
        </svg>
        {g.phase === 'reveal' && (
          <div className="reveal-in absolute inset-0 flex items-center justify-center bg-[#020a14]/60 p-6 text-center">
            <p className="font-heading text-3xl font-bold lg:text-5xl">Who’s a diver, and who’s something else?</p>
          </div>
        )}
      </section>
      <Aboard g={g} />
    </div>
  );
}

/** The station as drawn for the game, once, as a picture for the TV's map. */
function useStationPicture(): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let made: string | null = null;
    let stopped = false;
    // Drawing it takes a moment: after the first paint, so the map shows straight away.
    const t = setTimeout(() => {
      drawStation(1).toBlob((blob) => {
        if (!blob || stopped) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      });
    }, 0);
    return () => {
      stopped = true;
      clearTimeout(t);
      if (made) URL.revokeObjectURL(made);
    };
  }, []);
  return url;
}

/** Someone floats up to the surface, or nobody does. */
function Surfacing({ g }: { g: GameView }) {
  const r = g.meeting!.result!;
  const out = g.players.find((p) => p.key === r.out);
  const why = { tie: 'It was a tie.', skip: 'Most chose to skip.', nobody: 'Nobody voted.', votes: '' }[r.why];
  return (
    <section className="relative flex min-h-60 flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-6 text-center lg:h-full">
      <div className="bubbles pointer-events-none absolute inset-0" aria-hidden />
      {out ? (
        <>
          <DiverBadge suit={out.suit} className="abyss-float size-32 lg:size-48" />
          <h3 className="font-heading text-4xl font-bold lg:text-6xl">{out.name} was sent up to the surface.</h3>
          {r.mimic !== null && (
            <p className={cn('text-2xl font-semibold lg:text-4xl', r.mimic ? 'text-(--mimic)' : 'text-(--glow)')}>{r.mimic ? `${out.name} was a Mimic.` : `${out.name} was not a Mimic.`}</p>
          )}
        </>
      ) : (
        <h3 className="font-heading text-4xl font-bold lg:text-6xl">
          Nobody was sent up. <span className="text-white/75">{why}</span>
        </h3>
      )}
      {r.mimicsLeft !== null && <p className="text-xl text-white/75 lg:text-2xl">{r.mimicsLeft === 1 ? '1 Mimic is still down here.' : `${r.mimicsLeft} Mimics are still down here.`}</p>}
    </section>
  );
}

// ---------- The side column ----------

function Side({ g }: { g: GameView }) {
  switch (g.phase) {
    case 'lobby':
      return (
        <>
          <Waiting g={g} />
          <Rules g={g} />
        </>
      );
    case 'reveal':
      return (
        <>
          <Card title="Everyone reads their role" icon={<Eye className="size-6 text-(--glow)" />}>
            <p className="text-lg text-white/75">Look at your own phone, not anyone else’s. Mimics learn who the other Mimics are.</p>
          </Card>
          <Jobs g={g} />
        </>
      );
    case 'play':
      return (
        <>
          {g.sabotage && <Alarm g={g} />}
          <Jobs g={g} />
        </>
      );
    case 'meeting':
      return g.meeting?.stage === 'result' ? (
        <Tally g={g} />
      ) : (
        <>
          <MeetingNow g={g} />
          <Chat g={g} />
        </>
      );
    case 'over':
      return <Story g={g} />;
    case 'cancelled':
      return null;
  }
}

function Card({ title, icon, action, children, className }: { title: ReactNode; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-4', className)}>
      <div className="flex items-center gap-2">
        {icon}
        <h3 className="flex-1 text-xl font-bold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Waiting({ g }: { g: GameView }) {
  const n = g.players.length;
  const problem =
    n < MIN_PLAYERS ? `At least ${MIN_PLAYERS} divers can play (${n} so far).` : g.settings.mimics > maxMimics(n) ? `${g.settings.mimics} Mimics need at least ${g.settings.mimics * 3 + 1} divers.` : null;
  return (
    <Card title={`Waiting for ${g.hostName} to start the dive`}>
      <p className="text-lg text-white/75">{problem ?? 'Everyone here? The host can start whenever they’re ready.'}</p>
      <p className="text-white/60">This screen shows only what the whole room may know: never where anyone is.</p>
    </Card>
  );
}

function Rules({ g }: { g: GameView }) {
  const s = g.settings;
  const rows: [string, string][] = [
    ['Mimics', String(s.mimics)],
    ['Jobs each', String(s.tasks)],
    ['Between ambushes', `${s.cooldown}s`],
    ['Talk before voting', s.talk ? `${s.talk}s` : 'None'],
    ['Time to vote', `${s.vote}s`],
    ['Bells each', String(s.bells)],
    ['Say who was a Mimic', s.reveal ? 'Yes' : 'No'],
  ];
  return (
    <Card title="Rules" icon={<ScrollText className="size-5 text-white/60" />}>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-lg">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-white/70">{k}</dt>
            <dd className="text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** All the divers' jobs together: when it fills, the divers win. */
function Jobs({ g }: { g: GameView }) {
  const { done, total } = g.taskBar;
  return (
    <Card title="Divers’ jobs" icon={<Wrench className="size-6 text-(--glow)" />}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-heading text-4xl font-bold tabular-nums">
          {done}
          <span className="text-2xl text-white/60"> / {total}</span>
        </span>
        <span className="text-white/60">done</span>
      </div>
      <div className="h-4 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Divers’ jobs done">
        <div className="bg-(--glow) h-full rounded-full transition-[width] duration-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      <p className="text-lg text-white/75">When every job is done, the divers win. Something found? Report it on your phone.</p>
    </Card>
  );
}

/** A sabotage: what's wrong, and each thing to fix with where it is (a cracked hull's clock is in the deep above). */
function Alarm({ g }: { g: GameView }) {
  const sab = g.sabotage!;
  const words = SABOTAGE_WORDS[sab.kind];
  return (
    <section role="alert" className={cn(words.tone, 'overflow-hidden rounded-2xl border-2 border-(--siren) bg-black/80 shadow-[0_0_40px_-8px_var(--siren)]')}>
      <div className="hazard-tape h-3" aria-hidden />
      <div className="flex flex-col gap-3 p-4">
        <h3 className="font-heading siren-glow flex items-center gap-2 text-2xl font-bold tracking-[0.1em] text-(--siren) uppercase">
          <SabotageIcon kind={sab.kind} className="siren-blink size-7" />
          {words.title}
        </h3>
        <p className="text-lg">{sab.kind === 'breach' ? 'The sea is coming in. Close both valves, or the Mimics win.' : 'The divers can hardly see. Get the power back on.'}</p>
        <FixList kind={sab.kind} fixed={sab.fixed} className="text-xl" />
      </div>
    </section>
  );
}

/** Who's aboard, as far as anyone knows: a strip under the station. */
function Aboard({ g }: { g: GameView }) {
  const crew = g.players.filter((p) => !p.left);
  const on = crew.filter((p) => p.alive).length;
  return (
    <section className="shrink-0 rounded-2xl border border-white/10 bg-white/5 px-4 py-3" aria-label={`The crew, ${on} aboard`}>
      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2">
        {crew.map((p) => (
          <li key={p.key} className={cn('flex min-w-0 items-center gap-1.5', !p.alive && 'text-white/50')}>
            <DiverBadge suit={p.suit} ghost={!p.alive} className="size-9" />
            <span className={cn('max-w-32 truncate text-lg font-semibold', !p.alive && 'line-through')}>{p.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The meeting: talking, then voting, and how many have voted. */
function MeetingNow({ g }: { g: GameView }) {
  const mt = g.meeting!;
  const voters = aboard(g);
  const voted = voters.filter((p) => p.voted).length;
  return (
    <Card title={mt.stage === 'talk' ? 'Talk it over' : 'Vote on your phone'} icon={mt.body ? <HelmetMark className="size-7 text-(--glow)" /> : <Bell className="size-6 text-(--glow)" />}>
      {mt.stage === 'talk' ? (
        <p className="text-lg text-white/75">Who was where? Who saw what? Voting opens when the clock runs out.</p>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-heading text-4xl font-bold tabular-nums">
              {voted}
              <span className="text-2xl text-white/60"> / {voters.length}</span>
            </span>
            <span className="text-white/60">have voted</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={voters.length} aria-valuenow={voted}>
            <div className="bg-(--glow) h-full rounded-full transition-[width] duration-500" style={{ width: `${voters.length ? (voted / voters.length) * 100 : 0}%` }} />
          </div>
          <p className="text-lg text-white/75">The most votes is sent up to the surface. A tie, or more skips, sends nobody.</p>
        </>
      )}
    </Card>
  );
}

/** What the living have said at this meeting (ghosts' whispers never reach a TV). */
function Chat({ g }: { g: GameView }) {
  const chat = g.meeting!.chat;
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [chat.length]);
  const byKey = new Map(g.players.map((p) => [p.key, p]));
  return (
    <Card title="Chat" icon={<MessageCircle className="size-5 text-white/60" />} className="lg:min-h-0 lg:flex-1">
      <ul ref={list} className="flex max-h-80 flex-col gap-2 overflow-y-auto text-lg lg:max-h-none lg:min-h-0 lg:flex-1" aria-live="polite">
        {chat.length === 0 && <li className="text-white/50">Nothing typed yet. In the same room? Just talk.</li>}
        {chat.map((c, i) => {
          const p = byKey.get(c.from);
          return (
            <li key={i} className="flex items-start gap-2">
              <DiverBadge suit={p?.suit ?? 0} className="mt-0.5 size-7" />
              <span className="min-w-0 break-words">
                <span className="font-semibold">{p?.name ?? '?'}:</span> {c.text}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Who voted for whom. */
function Tally({ g }: { g: GameView }) {
  const r = g.meeting!.result!;
  const byKey = new Map(g.players.map((p) => [p.key, p]));
  const rows = [...r.tally].sort((a, b) => b.voters.length - a.voters.length);
  return (
    <Card title="The votes" icon={<Check className="size-6 text-(--glow)" />}>
      {rows.length === 0 ? (
        <p className="text-lg text-white/70">Nobody voted.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((t) => {
            const target = byKey.get(t.target);
            return (
              <li key={t.target} className="flex flex-col gap-1">
                <span className="flex items-center gap-2 text-lg">
                  {target ? <DiverBadge suit={target.suit} className="size-8" /> : null}
                  <span className="min-w-0 flex-1 truncate font-semibold">{t.target === 'skip' ? 'Skip' : (target?.name ?? '?')}</span>
                  <span className="font-heading text-2xl font-bold tabular-nums">{t.voters.length}</span>
                </span>
                <span className="flex flex-wrap gap-1">
                  {t.voters.map((v) => {
                    const p = byKey.get(v);
                    return (
                      <span key={v} className="flex items-center gap-1 rounded-full bg-white/10 py-0.5 pr-2.5 pl-1 text-sm">
                        <DiverBadge suit={p?.suit ?? 0} className="size-5" /> {p?.name ?? '?'}
                      </span>
                    );
                  })}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Everything that happened, at the end. */
function Story({ g }: { g: GameView }) {
  const name = (k?: string) => (k ? nameOf(g, k) : '');
  return (
    <Card title="What happened" icon={<ScrollText className="size-5 text-white/60" />} className="lg:min-h-0 lg:flex-1">
      <ol className="flex flex-col gap-1.5 text-lg lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {(g.story ?? []).map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-14 shrink-0 font-mono text-white/50">
              {Math.floor(s.at / 60)}:{String(s.at % 60).padStart(2, '0')}
            </span>
            <span>{storyText(s, name)}</span>
          </li>
        ))}
        {!g.story?.length && <li className="text-white/60">A quiet dive.</li>}
      </ol>
      <p className="border-t border-white/10 pt-3 text-white/60">Stay on this screen: if {g.hostName} starts another game, the lobby shows here.</p>
    </Card>
  );
}
