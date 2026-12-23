/**
 * Sol & Nox in a Webecke Party room (shared/solnox/activity.ts): its banner, the host's
 * settings (the level), a player's page and the TV. The level is the game's own canvas
 * (Stage.tsx), run by a `PartySession` (party.ts): this page's characters move here and
 * stream where they are; everyone else's arrive through the room's stream.
 */
import { Alert, AlertDescription, Avatar, Button, cn } from '@webecke/ui';
import { Gem, Keyboard, Play, RotateCcw, Skull, Timer, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { parseStreamPos, teamsLine, type SolnoxPartyView, type StreamNow } from '../../../shared/solnox/activity';
import { LEVELS, levelAt } from '../../../shared/solnox/levels';
import { colorOf, slotOf, teamName } from '../../../shared/solnox/online';
import { gemsOf } from '../../../shared/solnox/world';
import { FullScreenButton, PlayFrame, useFullScreenPlay } from '../../components/PlayFrame';
import type { StreamPort } from '../../party/stream';
import { SolnoxIcon } from './art';
import { PartySession } from './party';
import { BarTitle, Buttons, FocusedButton, HudRow, Kbd, Overlay, StageBox, clock } from './SolnoxPages';
import { Stage, type Hud } from './Stage';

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

export function SolnoxPartySettings({ settings, players, onChange, disabled }: { settings: unknown; players: number; onChange: (s: unknown) => void; disabled?: boolean }) {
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
      <p className="text-muted-foreground text-sm">{teamsLine(players)} Everyone needs a keyboard: play on a computer. The fastest team through its doors wins.</p>
    </>
  );
}

// ---------- the level, on a page or the TV ----------

/** No mouse or trackpad: a phone or tablet, which can't play (it has no keys). */
function useTouchOnly(): boolean {
  return useMemo(() => typeof matchMedia === 'function' && !matchMedia('(any-pointer: fine)').matches, []);
}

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
              <span className="flex" aria-hidden>
                <span className={cn('rounded-full border border-black/20', tv ? 'size-6' : 'size-4')} style={{ backgroundColor: colorOf(team, 0) }} />
                <span className={cn('-ml-1 rounded-full border border-black/20', tv ? 'size-6' : 'size-4')} style={{ backgroundColor: colorOf(team, 1) }} />
              </span>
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

/** A player's page: the level, their team's gems, falls and time, and everyone's teams. */
export function SolnoxPartyPhone({ view, room, send, stream, disabled }: { view: unknown; room: RoomView; send: Send; stream: StreamPort; disabled: boolean }) {
  const v = view as SolnoxPartyView;
  const session = useSession(v, room, send, stream);
  const play = useFullScreenPlay();
  const touchOnly = useTouchOnly();
  const level = session.level;
  const [hud, setHud] = useState<Hud>({ gems: 0, deaths: 0, seconds: 0, done: false });
  const playing = v.you.length > 0;
  const title = `Level ${v.level}: ${level.name}`;
  const host = room.you === room.host;
  const next = levelAt(v.level + 1) ? v.level + 1 : null;
  const solo = v.you.length > 1;
  return (
    <div className="flex flex-col gap-3">
      {playing && touchOnly && (
        <Alert>
          <Keyboard className="size-4" />
          <AlertDescription>Sol &amp; Nox needs a keyboard, and this screen has none. Open this party on a computer with the code {room.code} to play your part.</AlertDescription>
        </Alert>
      )}
      <PlayFrame play={play} bar={<BarTitle play={play} title={title} />} className={cn('w-full', play.on && 'max-w-none')}>
        <div className="flex items-center gap-2">
          <h3 className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h3>
          {!play.on && <FullScreenButton play={play} className="-mr-2 shrink-0" />}
        </div>
        {playing && (
          <HudRow hud={hud} level={level}>
            <span className="hidden text-sm font-semibold sm:inline">{teamName(Math.floor(v.you[0]! / 2))}</span>
          </HudRow>
        )}
        <StageBox full={play.on}>
          <Stage session={session} paused={!!room.activity?.paused} onHud={setHud} label={`${title}, in the party.`} />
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
              {host ? (
                <Buttons>
                  <FocusedButton onClick={() => send({ t: 'again' })}>
                    <RotateCcw /> Play again
                  </FocusedButton>
                  {next && (
                    <Button
                      variant="outline"
                      className="text-foreground"
                      disabled={disabled}
                      onClick={() => {
                        send({ t: 'lobby' });
                        send({ t: 'pick', activity: 'solnox', settings: { level: next } });
                      }}
                    >
                      <Play /> Level {next}
                    </Button>
                  )}
                </Buttons>
              ) : (
                <p className="text-sm opacity-80">The host picks what’s next.</p>
              )}
            </Overlay>
          )}
        </StageBox>
      </PlayFrame>
      {playing && !touchOnly && !v.over && !play.on && (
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

/** The TV: the level with everyone on it, and the teams beside it. */
export function SolnoxPartyTv({
  view,
  room,
  connected,
  corner,
  send,
  stream,
}: {
  view: unknown;
  room: RoomView;
  connected: boolean;
  corner: ReactNode;
  send: Send;
  stream: StreamPort;
}) {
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
          </Overlay>
        )}
      </div>
      <aside className="flex min-h-0 flex-col gap-4 overflow-hidden">
        <p className="flex items-center gap-2 text-xl text-white/75">
          <Keyboard className="size-6" aria-hidden /> Every team plays the same level. Fastest through its doors wins.
        </p>
        <Teams v={v} room={room} tv />
      </aside>
    </main>
  );
}
