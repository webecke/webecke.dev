/**
 * Sol & Nox in a Webecke Party room (shared/solnox/activity.ts): its banner, the host's
 * settings (the level), a player's page and the TV, first for picking seats (the four
 * teams; sit beside your partner), then for the level. The level is the game's own canvas
 * (Stage.tsx), run by a `PartySession` (party.ts): this page's characters move here and
 * stream where they are; everyone else's arrive through the room's stream. Once it's done,
 * the host's level card has Next level and Play again, with the same teams.
 */
import { Avatar, Button, cn } from '@webecke/ui';
import { Crown, Gem, Play, RotateCcw, Skull, Timer, Users, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { parseStreamPos, sameTeams, type SolnoxAct, type SolnoxPartyView, type StreamNow } from '../../../shared/solnox/activity';
import type { Role } from '../../../shared/solnox/level';
import { LEVELS, levelAt } from '../../../shared/solnox/levels';
import { colorOf, slotOf, teamName, teamOf } from '../../../shared/solnox/online';
import { TEAMS, gemsOf } from '../../../shared/solnox/world';
import { FullScreenButton, PlayFrame, useFullScreenPlay } from '../../components/PlayFrame';
import type { StreamPort } from '../../party/stream';
import { Character, SolnoxIcon } from './art';
import { PartySession } from './party';
import { BarTitle, Buttons, FocusedButton, HudRow, Kbd, Overlay, StageBox, clock } from './SolnoxPages';
import { Stage, type Hud } from './Stage';
import { useTouch } from './touch';

type Send = (m: RoomMessage) => void;

// ---------- the banner and the settings ----------

export function SolnoxBanner({ tv = false }: { tv?: boolean }) {
  return (
    <section className={cn('solnox-sky flex items-center overflow-hidden text-white', tv ? 'gap-10 rounded-[2rem] p-10' : 'gap-4 rounded-3xl p-5 sm:gap-8 sm:p-8')}>
      <SolnoxIcon className={cn('shrink-0 shadow-md', tv ? 'size-44' : 'size-20 sm:size-28')} />
      <div className="flex flex-col gap-2">
        <h2 className={cn('font-heading leading-none font-bold', tv ? 'text-8xl' : 'text-4xl sm:text-5xl')}>Sol &amp; Nox</h2>
        <p className={cn('opacity-90', tv ? 'max-w-3xl text-3xl' : 'max-w-xl sm:text-lg')}>
          A platformer for pairs: Sol walks through sunlight, Nox through shadow. Every team races through the same level.
        </p>
      </div>
    </section>
  );
}

export function SolnoxPartySettings({ settings, onChange, disabled }: { settings: unknown; players: number; onChange: (s: unknown) => void; disabled?: boolean }) {
  const level = (settings as { level: number }).level;
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Level</span>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Level">
          {LEVELS.map((l, i) => {
            const on = level === i + 1;
            return (
              <button
                key={l.name}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={disabled}
                onClick={() => onChange({ level: i + 1 })}
                className={cn(
                  'focus-visible:ring-ring flex min-h-11 items-start gap-3 rounded-xl border p-3 text-left focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60',
                  on ? 'border-primary bg-primary/10' : 'hover:bg-muted',
                )}
              >
                <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold', on ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                  {i + 1}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">{l.name}</span>
                  <span className="text-muted-foreground text-sm">{l.blurb}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-muted-foreground text-sm">
        First everyone picks a seat: up to four teams, each a Sol and a Nox, so sit beside the person you want as your partner. Play on a phone or a computer. The
        fastest team through its doors wins.
      </p>
    </>
  );
}

// ---------- picking seats, on a page or the TV ----------

const otherRole = (slot: number) => slotOf(teamOf(slot), slot % 2 ? 0 : 1);

/** A team's two seats, with who's in each, and on a player's page what they can do there. */
function SeatCard({
  team,
  v,
  room,
  act,
  disabled,
  tv = false,
}: {
  team: number;
  v: SolnoxPartyView;
  room: RoomView;
  act?: (m: SolnoxAct) => void;
  disabled?: boolean;
  tv?: boolean;
}) {
  const touch = useTouch();
  const me = room.you;
  const playing = !!me && v.players.includes(me);
  const mine = v.slots.flatMap((k, i) => (k === me ? [i] : []));
  // Alone on this team, with the other seat empty: you can play both.
  const alone = mine.length === 1 && teamOf(mine[0]!) === team && !v.slots[otherRole(mine[0]!)];
  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-2xl border',
        tv ? 'border-white/15 bg-white/10 p-4' : 'bg-card shadow-card p-3',
        mine.some((i) => teamOf(i) === team) && 'border-primary',
      )}
    >
      <p className={cn('flex items-center gap-2 font-bold', tv && 'text-2xl')}>
        <TeamDots team={team} tv={tv} />
        <span className="min-w-0 flex-1 truncate">{teamName(team)}</span>
      </p>
      {([0, 1] as Role[]).map((role) => {
        const slot = slotOf(team, role);
        const key = v.slots[slot];
        const s = seatName(room, key);
        const you = !!me && key === me;
        return (
          <div
            key={role}
            className={cn('flex items-center gap-3 rounded-xl border px-2 py-1.5', tv ? 'min-h-20 border-white/15' : 'min-h-14', you && !tv && 'border-primary bg-primary/5')}
          >
            <svg viewBox="0 0 132 210" className={cn('shrink-0', tv ? 'h-16 w-10' : 'h-10 w-7')} aria-hidden>
              <Character role={role} x={0} y={14} color={colorOf(team, role)} />
            </svg>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className={cn('font-semibold tracking-wide uppercase', tv ? 'text-base text-white/70' : 'text-muted-foreground text-xs')}>
                {role === 0 ? 'Sol · day' : 'Nox · night'}
              </span>
              {s ? (
                <span className={cn('flex min-w-0 items-center gap-2', tv && 'text-2xl')}>
                  <Avatar name={s.name} src={s.picture} className={tv ? 'size-9 shrink-0' : 'size-6 shrink-0'} />
                  <span className="truncate font-medium">
                    {s.name}
                    {you && ' (you)'}
                  </span>
                  {s.host && <Crown className="size-4 shrink-0 text-[#d4a017]" aria-label="Host" />}
                  {!s.online && <WifiOff className={cn('size-4 shrink-0', tv ? 'text-white/70' : 'text-muted-foreground')} aria-label="Not connected" />}
                </span>
              ) : (
                <span className={tv ? 'text-xl text-white/60' : 'text-muted-foreground text-sm'}>Empty</span>
              )}
            </div>
            {act &&
              (you ? (
                mine.length > 1 ? (
                  <Button variant="outline" size="sm" disabled={disabled} onClick={() => act({ t: 'sit', slot })}>
                    Just {role === 0 ? 'Sol' : 'Nox'}
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled={disabled} onClick={() => act({ t: 'stand' })}>
                    Stand up
                  </Button>
                )
              ) : !key && playing ? (
                <Button variant={mine.length ? 'outline' : 'default'} size="sm" disabled={disabled} onClick={() => act({ t: 'sit', slot })}>
                  Sit here
                </Button>
              ) : null)}
          </div>
        );
      })}
      {act && alone && (
        <Button variant="ghost" size="sm" className="self-start" disabled={disabled} onClick={() => act({ t: 'both' })}>
          <Users /> {touch ? 'Play both yourself' : 'Play both on one keyboard'}
        </Button>
      )}
    </div>
  );
}

function TeamDots({ team, tv = false }: { team: number; tv?: boolean }) {
  return (
    <span className="flex" aria-hidden>
      <span className={cn('rounded-full border border-black/20', tv ? 'size-6' : 'size-4')} style={{ backgroundColor: colorOf(team, 0) }} />
      <span className={cn('-ml-1 rounded-full border border-black/20', tv ? 'size-6' : 'size-4')} style={{ backgroundColor: colorOf(team, 1) }} />
    </span>
  );
}

/** The names of everyone playing who isn't sitting (they'll watch). */
const standing = (v: SolnoxPartyView, room: RoomView) => v.players.filter((k) => !v.slots.includes(k)).flatMap((k) => seatName(room, k)?.name ?? []);

const listNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Picking seats on a player's page: the four teams, and the host's Start. */
function SeatsPhone({ v, room, send, disabled }: { v: SolnoxPartyView; room: RoomView; send: Send; disabled: boolean }) {
  const touch = useTouch();
  const level = levelAt(v.level)!;
  const host = room.you === room.host;
  const playing = !!room.you && v.players.includes(room.you);
  const act = (m: SolnoxAct) => send({ t: 'act', m });
  const watching = standing(v, room);
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Seats" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="text-lg font-bold">Pick your seat</h3>
          <p className="text-muted-foreground text-sm">
            {playing
              ? `Sit beside the person you want as your partner. Each team needs a Sol and a Nox. On your own? ${touch ? 'Play both, switching between them.' : 'Play both on one keyboard.'}`
              : 'You’re watching this one.'}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: TEAMS }, (_, team) => (
            <SeatCard key={team} team={team} v={v} room={room} act={playing ? act : undefined} disabled={disabled} />
          ))}
        </div>
      </section>
      <section aria-label="Level" className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-lg font-bold">
            Level {v.level}: {level.name}
          </h3>
          <p className="text-muted-foreground text-sm">{level.blurb}</p>
        </div>
        {watching.length > 0 && <p className="text-sm">Not sitting yet: {listNames(watching)}. Anyone not sitting watches the level.</p>}
        {host ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => act({ t: 'go' })} disabled={disabled || !!v.why}>
              <Play /> Start level {v.level}
            </Button>
            {v.why && <p className="text-muted-foreground text-sm">{v.why}</p>}
          </div>
        ) : (
          <p className="text-sm font-medium">{v.why ?? 'Every team is ready.'} The host starts the level.</p>
        )}
      </section>
      {touch ? (
        <p className="text-muted-foreground text-sm">Drag anywhere on the level to walk. Jump and Lever are bottom right.</p>
      ) : (
        <p className="text-muted-foreground text-sm">
          <Kbd>←</Kbd> <Kbd>→</Kbd> or <Kbd>A</Kbd> <Kbd>D</Kbd> walk · <Kbd>↑</Kbd> <Kbd>W</Kbd> or <Kbd>Space</Kbd> jump · <Kbd>↓</Kbd> or <Kbd>S</Kbd> pulls a lever
        </p>
      )}
    </div>
  );
}

/** Picking seats on the TV: the four teams, big. */
function SeatsTv({ v, room, connected, corner }: { v: SolnoxPartyView; room: RoomView; connected: boolean; corner: ReactNode }) {
  const level = levelAt(v.level)!;
  const watching = standing(v, room);
  return (
    <main className="flex h-svh flex-col gap-6 overflow-hidden bg-[#0d0f2c] p-8 text-white">
      <header className="flex items-center gap-8">
        {corner}
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="font-heading truncate text-4xl font-bold">Pick your seat</p>
          <p className="truncate text-2xl text-white/75">
            Level {v.level}: {level.name}
          </p>
        </div>
        {!connected && (
          <span className="flex items-center gap-2 text-xl text-white/75">
            <WifiOff className="size-6" /> Reconnecting…
          </span>
        )}
      </header>
      <p className="flex items-center gap-3 text-2xl text-white/85">
        <Users className="size-8 shrink-0" aria-hidden /> On your phone or computer, sit beside the person you want as your partner. Each team needs a Sol and a Nox.
      </p>
      <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-5">
        {Array.from({ length: TEAMS }, (_, team) => (
          <SeatCard key={team} team={team} v={v} room={room} tv />
        ))}
      </div>
      <p className="text-2xl text-white/75">
        {v.why ?? 'Every team is ready: the host starts the level.'}
        {watching.length > 0 && ` Not sitting yet: ${listNames(watching)}.`}
      </p>
    </main>
  );
}

// ---------- the level, on a page or the TV ----------

/** The session for this game, fed by the room's views and stream. */
function useSession(v: SolnoxPartyView, room: RoomView, send: Send, stream: StreamPort): PartySession {
  const live = useRef({ v, room, send, stream });
  live.current = { v, room, send, stream };
  const key = `${room.activity?.game}:${v.startedAt}`;
  const made = useRef<{ key: string; session: PartySession } | null>(null);
  if (made.current?.key !== key) {
    const names = (slot: number) => live.current.room.seats.find((s) => s.key === live.current.v.slots[slot])?.name ?? (slot % 2 ? 'Nox' : 'Sol');
    const session = new PartySession(levelAt(v.level)!, v.world, v.startedAt, v.you, names, {
      act: (m) => live.current.send({ t: 'act', m }),
      pos: (m) => live.current.stream.send(m),
    });
    session.takeWorld(v.world, v.now);
    made.current = { key, session };
  }
  const session = made.current.session;
  const mine = v.you.join(',');
  useEffect(() => session.takeWorld(v.world, v.now), [session, v]);
  // The room's clock stood still while the host paused: start counting from it again.
  const paused = !!room.activity?.paused;
  const now = useRef(v.now);
  now.current = v.now;
  useEffect(() => {
    if (!paused) session.restartClock(now.current);
  }, [session, paused]);
  useEffect(() => session.setSlots(mine ? mine.split(',').map(Number) : []), [session, mine]);
  useEffect(
    () =>
      stream.listen((from, m) => {
        const now = (m as StreamNow | null)?.now;
        if (from === null && typeof now === 'number') return session.takeNow(now);
        const p = parseStreamPos(m);
        // Only a slot's own seat says where it is.
        if (p && from && live.current.v.slots[p.i] === from) session.takePos(p.i, p.s);
      }),
    [stream, session],
  );
  return session;
}

/** Seconds since the level started, ticking. */
function useElapsed(session: PartySession, on: boolean): number {
  const [s, setS] = useState(() => Math.max(0, Math.floor(session.now() / 1000)));
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setS(Math.max(0, Math.floor(session.now() / 1000))), 500);
    return () => clearInterval(t);
  }, [session, on]);
  return s;
}

const seatName = (room: RoomView, key: string | null) => room.seats.find((s) => s.key === key);

/** The teams: who's Sol and who's Nox, gems, falls and time. Once it's over, fastest first. */
function Teams({ v, room, tv = false }: { v: SolnoxPartyView; room: RoomView; tv?: boolean }) {
  const level = levelAt(v.level)!;
  const teams = v.over ? [...v.teams].sort((a, b) => (v.world.done[a] ?? Infinity) - (v.world.done[b] ?? Infinity)) : v.teams;
  const best = Math.min(...v.teams.map((t) => v.world.done[t] ?? Infinity));
  return (
    <ol className={cn('flex flex-col', tv ? 'gap-3' : 'gap-2 md:grid md:grid-cols-2')} aria-label="Teams">
      {teams.map((team) => {
        const sol = v.slots[slotOf(team, 0)];
        const nox = v.slots[slotOf(team, 1)];
        const done = v.world.done[team];
        const mine = v.you.some((s) => Math.floor(s / 2) === team);
        const won = v.over && done !== null && done === best;
        return (
          <li
            key={team}
            className={cn(
              'flex flex-col gap-1.5 rounded-2xl border',
              tv ? 'border-white/15 bg-white/10 p-4' : 'bg-card p-3',
              mine && 'border-primary',
              won && 'ring-(--brand-accent) ring-2',
            )}
          >
            <p className={cn('flex items-center gap-2 font-bold', tv ? 'text-2xl' : '')}>
              <TeamDots team={team} tv={tv} />
              <span className="min-w-0 flex-1 truncate">{teamName(team)}</span>
              <span className="font-heading tabular-nums">{done !== null ? clock(Math.floor(done / 1000)) : v.over ? '—' : ''}</span>
            </p>
            {sol === nox ? (
              <Person room={room} seat={sol} role="Sol & Nox" you={v.you.length > 1} tv={tv} />
            ) : (
              <>
                <Person room={room} seat={sol} role="Sol" you={v.you.includes(slotOf(team, 0))} tv={tv} />
                <Person room={room} seat={nox} role="Nox" you={v.you.includes(slotOf(team, 1))} tv={tv} />
              </>
            )}
            <p className={cn('flex items-center gap-4 tabular-nums', tv ? 'text-xl text-white/75' : 'text-muted-foreground text-sm')}>
              <span className="flex items-center gap-1" aria-label={`${gemsOf(v.world, team)} of ${level.gems.length} gems`}>
                <Gem className="size-4" aria-hidden /> {gemsOf(v.world, team)}/{level.gems.length}
              </span>
              <span className="flex items-center gap-1" aria-label={`${v.world.deaths[team]} falls`}>
                <Skull className="size-4" aria-hidden /> {v.world.deaths[team]}
              </span>
              {done !== null && !v.over && <span className={cn('font-semibold', tv ? 'text-white' : 'text-foreground')}>Through the doors</span>}
              {won && <span className={cn('font-semibold', tv ? 'text-white' : 'text-foreground')}>Fastest</span>}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

/** Each team's time, fastest first, on the level card when it covers the teams below. */
function Times({ v }: { v: SolnoxPartyView }) {
  const time = (team: number) => v.world.done[team] ?? Infinity;
  return (
    <ol className="flex w-full max-w-xs flex-col gap-1" aria-label="Times">
      {[...v.teams]
        .sort((a, b) => time(a) - time(b))
        .map((team) => (
          <li key={team} className="flex items-center gap-2 text-left">
            <TeamDots team={team} />
            <span className="min-w-0 flex-1 truncate">
              {teamName(team)}
              {v.you.some((s) => teamOf(s) === team) && ' (you)'}
            </span>
            <span className="font-bold tabular-nums">{Number.isFinite(time(team)) ? clock(Math.floor(time(team) / 1000)) : '—'}</span>
          </li>
        ))}
    </ol>
  );
}

function Person({ room, seat, role, you, tv }: { room: RoomView; seat: string | null; role: string; you: boolean; tv: boolean }) {
  const s = seatName(room, seat);
  return (
    <span className={cn('flex min-w-0 items-center gap-2', tv ? 'text-xl' : 'text-sm')}>
      <span className={cn('shrink-0 font-semibold tracking-wide uppercase', tv ? 'w-28 text-base text-white/70' : 'text-muted-foreground w-20 text-xs')}>{role}</span>
      {s ? (
        <>
          <Avatar name={s.name} src={s.picture} className={tv ? 'size-9 shrink-0' : 'size-6 shrink-0'} />
          <span className="truncate font-medium">
            {s.name}
            {you && ' (you)'}
          </span>
        </>
      ) : (
        <span className={tv ? 'text-white/70' : 'text-muted-foreground'}>Left</span>
      )}
    </span>
  );
}

/** A player's page: picking seats, then the level. */
export function SolnoxPartyPhone({ view, room, send, stream, disabled }: { view: unknown; room: RoomView; send: Send; stream: StreamPort; disabled: boolean }) {
  const v = view as SolnoxPartyView;
  return v.phase === 'seats' ? <SeatsPhone v={v} room={room} send={send} disabled={disabled} /> : <LevelPhone v={v} room={room} send={send} stream={stream} disabled={disabled} />;
}

/** The level on a player's page: their team's gems, falls and time, and everyone's teams. */
function LevelPhone({ v, room, send, stream, disabled }: { v: SolnoxPartyView; room: RoomView; send: Send; stream: StreamPort; disabled: boolean }) {
  const session = useSession(v, room, send, stream);
  const touch = useTouch();
  const play = useFullScreenPlay({ touchDefault: v.you.length > 0 });
  const level = session.level;
  const [hud, setHud] = useState<Hud>({ gems: 0, deaths: 0, seconds: 0, done: false });
  const playing = v.you.length > 0;
  const title = `Level ${v.level}: ${level.name}`;
  const host = room.you === room.host;
  const next = levelAt(v.level + 1) ? v.level + 1 : null;
  const solo = v.you.length > 1;
  // On a phone playing full screen, the numbers go in the top bar, to leave the level the room.
  const inBar = touch && play.on && playing;
  const hudRow = (
    <HudRow hud={hud} level={level} inBar={inBar}>
      {!inBar && <span className="hidden text-sm font-semibold sm:inline">{teamName(Math.floor((v.you[0] ?? 0) / 2))}</span>}
    </HudRow>
  );
  return (
    <div className="flex flex-col gap-3">
      <PlayFrame play={play} bar={<BarTitle play={play} title={title} hud={inBar && hudRow} />} className={cn('w-full', play.on && 'max-w-none')}>
        {!inBar && (
          <div className="flex items-center gap-2">
            <h3 className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h3>
            {!play.on && <FullScreenButton play={play} className="-mr-2 shrink-0" />}
          </div>
        )}
        {playing && !inBar && hudRow}
        <StageBox full={play.on} touch={touch && playing}>
          <Stage session={session} paused={!!room.activity?.paused} onHud={setHud} touch={touch && playing} label={`${title}, in the party.`} />
          {disabled && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-sm text-white">
              <WifiOff className="mr-1 inline size-4" aria-hidden /> Reconnecting…
            </div>
          )}
          {playing && hud.done && !v.over && (
            <div className="absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-black/70 px-4 py-1.5 text-sm font-semibold text-white" role="status">
              Through the doors in {clock(hud.seconds)}! Waiting for the other teams.
            </div>
          )}
          {v.over && (
            <Overlay>
              <p className="text-2xl font-bold">Level done</p>
              {play.on && <Times v={v} />}
              {host ? (
                <>
                  <Buttons>
                    {next && (
                      // The next level, with the same teams (the room starts it straight away).
                      <FocusedButton disabled={disabled} onClick={() => send({ t: 'pick', activity: 'solnox', settings: sameTeams(next, v) })}>
                        <Play /> Next level: {levelAt(next)!.name}
                      </FocusedButton>
                    )}
                    <Button
                      variant={next ? 'outline' : 'default'}
                      className={cn(next && 'text-foreground')}
                      disabled={disabled}
                      onClick={() => send({ t: 'pick', activity: 'solnox', settings: sameTeams(v.level, v) })}
                    >
                      <RotateCcw /> Play it again
                    </Button>
                  </Buttons>
                  {!next && <p className="text-sm opacity-80">That was the last level.</p>}
                </>
              ) : (
                <p className="text-sm opacity-80">
                  {next ? `The host can go on to level ${next} with the same teams, or pick what’s next.` : 'That was the last level. The host picks what’s next.'}
                </p>
              )}
            </Overlay>
          )}
        </StageBox>
      </PlayFrame>
      {playing && !touch && !v.over && !play.on && (
        <p className="text-muted-foreground text-center text-sm">
          {solo ? (
            <>
              You’re both. Sol: <Kbd>A</Kbd> <Kbd>D</Kbd> walk, <Kbd>W</Kbd> jump, <Kbd>S</Kbd> lever · Nox: <Kbd>←</Kbd> <Kbd>→</Kbd> walk, <Kbd>↑</Kbd> jump, <Kbd>↓</Kbd> lever
            </>
          ) : (
            <>
              <Kbd>←</Kbd> <Kbd>→</Kbd> or <Kbd>A</Kbd> <Kbd>D</Kbd> walk · <Kbd>↑</Kbd> <Kbd>W</Kbd> or <Kbd>Space</Kbd> jump · <Kbd>↓</Kbd> or <Kbd>S</Kbd> pulls a lever
            </>
          )}
        </p>
      )}
      <Teams v={v} room={room} />
    </div>
  );
}

/** The TV: picking seats, then the level. */
export function SolnoxPartyTv(props: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode; send: Send; stream: StreamPort }) {
  const v = props.view as SolnoxPartyView;
  return v.phase === 'seats' ? <SeatsTv v={v} room={props.room} connected={props.connected} corner={props.corner} /> : <LevelTv {...props} />;
}

/** The level on the TV, with everyone on it, and the teams beside it. */
function LevelTv({ view, room, connected, corner, send, stream }: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode; send: Send; stream: StreamPort }) {
  const v = view as SolnoxPartyView;
  const session = useSession(v, room, send, stream);
  const level = session.level;
  const seconds = useElapsed(session, !v.over);
  const best = Math.min(...v.teams.map((t) => v.world.done[t] ?? Infinity));
  return (
    <main className="grid h-svh grid-cols-[minmax(0,1fr)_26rem] grid-rows-[auto_minmax(0,1fr)] gap-x-8 gap-y-5 overflow-hidden bg-[#0d0f2c] p-8 text-white">
      <header className="col-span-2 flex items-center gap-8">
        {corner}
        <p className="font-heading min-w-0 flex-1 truncate text-4xl font-bold">
          Level {v.level}: {level.name}
        </p>
        {!connected && (
          <span className="flex items-center gap-2 text-xl text-white/75">
            <WifiOff className="size-6" /> Reconnecting…
          </span>
        )}
        <span className="font-heading flex items-center gap-2 text-4xl font-bold tabular-nums">
          <Timer className="text-(--brand-accent) size-9" aria-hidden /> {clock(v.over && Number.isFinite(best) ? Math.floor(best / 1000) : seconds)}
        </span>
      </header>
      <div className="relative min-h-0">
        <Stage session={session} paused={!!room.activity?.paused} label={`${level.name}, with every team on it.`} />
        {v.over && (
          <Overlay>
            <p className="font-heading text-5xl font-bold">{Number.isFinite(best) ? 'Level done' : 'Nobody made it through'}</p>
            <p className="text-2xl opacity-80">{levelAt(v.level + 1) ? `The host can go on to level ${v.level + 1}.` : 'That was the last level.'}</p>
          </Overlay>
        )}
      </div>
      <aside className="flex min-h-0 flex-col gap-4 overflow-hidden">
        <p className="flex items-center gap-2 text-xl text-white/75">
          <Users className="size-6" aria-hidden /> Every team plays the same level. Fastest through its doors wins.
        </p>
        <Teams v={v} room={room} tv />
      </aside>
    </main>
  );
}
