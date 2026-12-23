/**
 * Playing: the stage, filling the screen, with everything you do on top of it.
 *
 * - Move with the stick (touch and drag anywhere on the station) or the arrow keys / WASD.
 * - The buttons bottom right do what's in reach: Use (a job, a fix, the bell; E or
 *   Space), Report a helmet (R), and for Mimics Ambush (Q), Pipe (V) and Sabotage (X).
 * - Top: how far the divers have got with their jobs, your own jobs, the map (M), and
 *   any alarm. A sabotage is an emergency (Emergency.tsx): the screen's edges pulse, a
 *   banner slams in, and the alarm says what to fix where.
 */
import { Button, ButtonLink, cn } from '@webecke/ui';
import { Bell, Footprints, LogOut, Map as MapIcon, Skull, Tv, Wrench, Zap, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { BELL, FIXES, H, HALLS, PIPES, ROOMS, ROOM_NAMES, W, pipeById, spotById, type FixId, type Minigame } from '../../../shared/undertow/map';
import type { ClientMessage, GameView } from '../../../shared/undertow/online';
import { MIN_TASK_MS } from '../../../shared/undertow/game';
import { EmergencyFrame, EmergencySplash, FixList, SABOTAGE_WORDS, SabotageIcon, URGENT_SECS, useSabotageEvent } from './Emergency';
import { DiverBadge } from './art';
import { HelmetMark, useLeft } from './parts';
import { JobDialog } from './Minigames';
import { NOBODY_NEAR, Stage, type Me, type Near, type Snap } from './Stage';

/** Where the game moved you, said apart from the game's state (a party room's stream: a refused step). */
export interface Moved {
  x: number;
  y: number;
  warp: number;
}

export function PlayField({
  game,
  stamp,
  snaps,
  send,
  onLeave,
  moved,
  tvHref,
}: {
  game: GameView;
  /** Changes with each new game state, for the countdowns. */
  stamp: number;
  snaps: MutableRefObject<Snap[]>;
  send: (m: ClientMessage) => void;
  onLeave: () => void;
  moved?: Moved | null;
  /** Show it on a TV, for someone watching: undefined for this game's own TV mode, null for no button. */
  tvHref?: string | null;
}) {
  const you = game.you;
  const gameRef = useRef(game);
  gameRef.current = game;
  const me = useRef<Me>({ x: you?.x ?? 22.5, y: you?.y ?? 15.5, facing: 1, step: 0, walking: false });
  const input = useRef({ x: 0, y: 0 });
  const frozen = useRef(false);
  const [near, setNear] = useState<Near>(NOBODY_NEAR);
  const [job, setJob] = useState<{ id: string; at: number } | null>(null);
  const [map, setMap] = useState(false);
  const [sabotageMenu, setSabotageMenu] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [died, setDied] = useState(false);
  frozen.current = !!job || map || sabotageMenu || confirmLeave || died;

  // Ambushed while playing: say so, full screen, before you carry on as a ghost.
  const wasAlive = useRef(you?.alive ?? true);
  useEffect(() => {
    const alive = you?.alive ?? true;
    if (wasAlive.current && !alive && game.phase === 'play') setDied(true);
    wasAlive.current = alive;
  }, [you?.alive, game.phase]);
  useEffect(() => {
    if (game.phase !== 'play') setDied(false);
  }, [game.phase]);

  // The game moved you (the start, a meeting, a pipe, an ambush, a refused step): go there,
  // once for each move, whether it came in the game or by itself (`moved`).
  const warped = useRef(-1);
  useEffect(() => {
    if (!you) return;
    const to = moved && moved.warp > you.warp ? moved : you;
    if (to.warp === warped.current) return;
    warped.current = to.warp;
    me.current.x = to.x;
    me.current.y = to.y;
  }, [you?.warp, moved?.warp]); // eslint-disable-line react-hooks/exhaustive-deps

  // A job that can't be done any more closes.
  useEffect(() => {
    if (job && (game.phase !== 'play' || (you?.tasks.find((t) => t.id === job.id)?.done ?? false))) setJob(null);
  }, [game.phase, job, you?.tasks]);

  const killLeft = useLeft(you?.killIn ?? null, stamp);
  const sabotageLeft = useLeft(you?.sabotageIn ?? null, stamp);
  const bellLeft = useLeft(you?.bellIn ?? null, stamp);
  const breachLeft = useLeft(game.sabotage?.timeLeft ?? null, stamp);
  const breachSecs = breachLeft === null ? null : Math.ceil(breachLeft / 1000);
  const sabotageEvent = useSabotageEvent(game);

  const act = useCallback(
    (what: 'use' | 'report' | 'kill' | 'pipe' | 'sabotage' | 'map') => {
      const gm = gameRef.current;
      if (gm.phase !== 'play') return;
      if (what === 'map') return setMap((m) => !m);
      if (what === 'use' && near.use) {
        if (near.use.kind === 'bell') return send({ t: 'bell' });
        send({ t: 'open', id: near.use.id });
        setJob({ id: near.use.id, at: Date.now() });
      }
      if (what === 'report' && near.report) send({ t: 'report', key: near.report });
      if (what === 'kill' && near.kill) {
        // Where you are right now first, so the game judges the ambush from here.
        send({ t: 'm', x: Math.round(me.current.x * 100) / 100, y: Math.round(me.current.y * 100) / 100 });
        send({ t: 'kill', key: near.kill });
      }
      if (what === 'pipe' && near.pipe && !gm.you?.pipe) send({ t: 'pipe', to: near.pipe });
      if (what === 'sabotage' && gm.you?.role === 'mimic') setSabotageMenu((s) => !s);
    },
    [near, send],
  );

  // Keys: walking, and the buttons' shortcuts.
  useEffect(() => {
    const held = new Set<string>();
    const update = () => {
      const x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      const y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      if (!stick.current) input.current = { x, y };
    };
    const dir = (k: string) =>
      ({ ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' })[k];
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const d = dir(e.key);
      if (d) {
        e.preventDefault();
        held.add(d);
        return update();
      }
      if (frozen.current) return;
      const k = e.key.toLowerCase();
      const map: Record<string, Parameters<typeof act>[0]> = { e: 'use', ' ': 'use', r: 'report', q: 'kill', v: 'pipe', x: 'sabotage', m: 'map' };
      if (map[k] && !(k === ' ' && e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        act(map[k]!);
      }
    };
    const up = (e: KeyboardEvent) => {
      const d = dir(e.key);
      if (d) {
        held.delete(d);
        update();
      }
    };
    const blur = () => {
      held.clear();
      update();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [act]);

  // The stick: touch (or click) anywhere on the station and drag.
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const REACH = 56;
  const onDown = (e: React.PointerEvent) => {
    if (stick.current) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    stick.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    setKnob({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
  };
  const onMove = (e: React.PointerEvent) => {
    const s = stick.current;
    if (!s || s.id !== e.pointerId) return;
    let dx = e.clientX - s.x;
    let dy = e.clientY - s.y;
    const d = Math.hypot(dx, dy);
    if (d > REACH) [dx, dy] = [(dx / d) * REACH, (dy / d) * REACH];
    input.current = d < 6 ? { x: 0, y: 0 } : { x: dx / REACH, y: dy / REACH };
    setKnob({ x: s.x, y: s.y, dx, dy });
  };
  const onUp = (e: React.PointerEvent) => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    input.current = { x: 0, y: 0 };
    setKnob(null);
  };

  const finishJob = () => {
    if (!job) return;
    const wait = Math.max(0, job.at + MIN_TASK_MS + 150 - Date.now());
    const id = job.id;
    setTimeout(() => {
      send({ t: 'done', id });
      setJob(null);
    }, Math.max(wait, 500));
  };

  if (!you) return <Watching tvHref={tvHref === undefined ? `/undertow/${game.code}/tv` : tvHref} />;
  const mimic = you.role === 'mimic';
  const jobSpot = job ? spotById(job.id) : undefined;
  const todo = you.tasks.filter((t) => !t.done).length;
  const sab = game.sabotage;

  return (
    <div className="absolute inset-0 overflow-hidden">
      <Stage game={gameRef} snaps={snaps} me={me} input={input} frozen={frozen} send={send} onNear={setNear} />
      {/* The stick's surface, under the buttons. */}
      <div className="absolute inset-0 touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-hidden />
      {knob && (
        <div className="pointer-events-none absolute size-28 -translate-1/2 rounded-full border-2 border-white/25 bg-white/5" style={{ left: knob.x, top: knob.y }}>
          <div className="absolute top-1/2 left-1/2 size-12 rounded-full bg-white/30" style={{ transform: `translate(calc(-50% + ${knob.dx}px), calc(-50% + ${knob.dy}px))` }} />
        </div>
      )}

      {game.sabotage && <EmergencyFrame kind={game.sabotage.kind} urgent={breachSecs !== null && breachSecs <= URGENT_SECS} />}
      {sabotageEvent && <EmergencySplash key={sabotageEvent.n} event={sabotageEvent} />}

      {/* Top: jobs, alarms, the map and leaving. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:p-3">
        {/* On a phone the alarm gets the whole width, above everything; from sm up it sits in the middle. */}
        {sab && <Alarm kind={sab.kind} fixed={sab.fixed} secs={breachSecs} className="max-w-none sm:hidden" />}
        <div className="flex items-start gap-2">
        <div className="pointer-events-auto flex max-w-[15rem] min-w-0 flex-col gap-2">
          <TaskBar done={game.taskBar.done} total={game.taskBar.total} />
          <JobList game={game} />
          <div className="sm:hidden">
            <WhoYouAre room={near.room} you={you} todo={todo} />
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
          {sab && <Alarm kind={sab.kind} fixed={sab.fixed} secs={breachSecs} className="hidden sm:block" />}
        </div>
        <div className="pointer-events-auto flex gap-1">
          <RoundIcon label="Map (M)" onClick={() => setMap(true)}>
            <MapIcon />
          </RoundIcon>
          <RoundIcon label="Leave the game" onClick={() => setConfirmLeave(true)}>
            <LogOut />
          </RoundIcon>
        </div>
        </div>
      </div>

      {/* Who you are: bottom left, or under the jobs on a phone, where the buttons fill the bottom. */}
      <div className="pointer-events-none absolute bottom-0 left-0 hidden p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:block">
        <WhoYouAre room={near.room} you={you} todo={todo} />
      </div>

      {/* Bottom right: what you can do. */}
      {you.pipe ? (
        <PipePanel pipe={you.pipe} send={send} />
      ) : (
        <div className="absolute right-0 bottom-0 flex flex-wrap-reverse items-end justify-end gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {mimic && you.alive && (
            <>
              <Action label="Sabotage" keyHint="X" tone="mimic" onClick={() => act('sabotage')} wait={sab ? 'busy' : sabotageLeft} icon={<Zap />} />
              <Action label="Pipe" keyHint="V" tone="mimic" onClick={() => act('pipe')} disabled={!near.pipe} icon={<PipeMark />} />
              <Action label="Ambush" keyHint="Q" tone="mimic" big onClick={() => act('kill')} disabled={!near.kill} wait={killLeft} icon={<Skull />} />
            </>
          )}
          {mimic && !you.alive && <Action label="Sabotage" keyHint="X" tone="mimic" onClick={() => act('sabotage')} wait={sab ? 'busy' : sabotageLeft} icon={<Zap />} />}
          {you.alive && <Action label="Report" keyHint="R" tone="alarm" big={!!near.report} onClick={() => act('report')} disabled={!near.report} icon={<HelmetMark className="size-6" />} />}
          <Action
            label={near.use?.kind === 'bell' ? (bellLeft ? 'Bell' : 'Ring bell') : 'Use'}
            keyHint="E"
            big
            onClick={() => act('use')}
            disabled={!near.use || (near.use.kind === 'bell' && (!!bellLeft || sab?.kind === 'breach'))}
            wait={near.use?.kind === 'bell' ? bellLeft : null}
            icon={near.use?.kind === 'bell' ? <Bell /> : <Wrench />}
          />
        </div>
      )}

      {sabotageMenu && (
        <Sheet title="Sabotage" onClose={() => setSabotageMenu(false)}>
          <p className="text-sm text-white/70">Break something. Divers must drop everything to fix it.</p>
          {sab || sabotageLeft ? (
            <p className="font-semibold">{sab ? 'Something’s already broken.' : `Ready in ${Math.ceil((sabotageLeft ?? 0) / 1000)}s.`}</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button size="lg" variant="outline" onClick={() => (send({ t: 'sabotage', kind: 'lights' }), setSabotageMenu(false))}>
                <Zap /> Cut the lights
              </Button>
              <Button size="lg" variant="outline" onClick={() => (send({ t: 'sabotage', kind: 'breach' }), setSabotageMenu(false))}>
                <Footprints /> Crack the hull
              </Button>
            </div>
          )}
          <p className="text-xs text-white/60">Cutting the lights shrinks the divers’ lamps until someone resets the fuse box. A cracked hull wins it for the Mimics unless both valves are shut in 45 seconds.</p>
        </Sheet>
      )}

      {map && (
        <Sheet title="The station" onClose={() => setMap(false)} wide>
          <StationMap game={game} me={me.current} />
        </Sheet>
      )}

      {confirmLeave && (
        <Sheet title="Leave the game?" onClose={() => setConfirmLeave(false)}>
          <p className="text-white/75">You can’t come back into this game: you’ll count as gone.</p>
          <div className="flex gap-2">
            <Button variant="destructive" size="lg" onClick={onLeave}>
              Leave
            </Button>
            <Button variant="outline" size="lg" onClick={() => setConfirmLeave(false)}>
              Stay
            </Button>
          </div>
        </Sheet>
      )}

      {job && jobSpot && <JobDialog title={jobSpot.name} game={jobSpot.game as Minigame} onDone={finishJob} onClose={() => setJob(null)} />}

      {died && <YouDied suit={game.players.find((p) => p.key === you.key)?.suit ?? 0} onClose={() => setDied(false)} />}
    </div>
  );
}

/** The moment you're ambushed: full screen until you tap on, or a few seconds pass. */
function YouDied({ suit, onClose }: { suit: number; onClose: () => void }) {
  useEffect(() => {
    const done = setTimeout(onClose, 8000);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') onClose();
    };
    window.addEventListener('keydown', key);
    return () => {
      clearTimeout(done);
      window.removeEventListener('keydown', key);
    };
  }, [onClose]);
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="you-died"
      className="reveal-in absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-[radial-gradient(circle_at_50%_40%,#5a0a1e,#0a0208_75%)] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center"
    >
      <DiverBadge suit={suit} ghost className="size-24 opacity-80" />
      <h2 id="you-died" className="font-heading text-4xl font-bold text-red-100 sm:text-5xl">
        You have died!
      </h2>
      <p className="max-w-sm text-lg text-white/80">A Mimic got you. You’re a ghost now.</p>
      <p className="max-w-sm text-sm text-white/65">
        Drift through walls and keep doing your jobs: they still help the divers win. The living can’t see or hear you, and you won’t learn who the
        Mimics are until the end.
      </p>
      <Button size="lg" onClick={onClose} autoFocus>
        Keep playing
      </Button>
    </div>
  );
}

function WhoYouAre({ room, you, todo }: { room: string | null; you: NonNullable<GameView['you']>; todo: number }) {
  const mimic = you.role === 'mimic';
  return (
    <div className="text-sm">
      {room && <p className="mb-1.5 text-xs font-semibold tracking-wide text-white/70 uppercase [text-shadow:0_1px_3px_black]">{room}</p>}
      <span className={cn('rounded-full px-3 py-1 font-semibold', mimic ? 'bg-(--mimic)/25 text-(--mimic)' : 'bg-(--glow)/15 text-(--glow)')}>
        {you.alive ? (mimic ? 'Mimic' : 'Diver') : mimic ? 'Mimic ghost' : 'Ghost'}
      </span>
      {!you.alive && !mimic && <span className="ml-2 text-white/70">{todo === 0 ? 'All done!' : 'Keep doing your jobs'}</span>}
    </div>
  );
}

/** The alarm at the top: what's wrong, what to fix where, and a cracked hull's seconds. */
function Alarm({ kind, fixed, secs, className }: { kind: 'lights' | 'breach'; fixed: FixId[]; secs: number | null; className?: string }) {
  const urgent = secs !== null && secs <= URGENT_SECS;
  return (
    <div
      role="alert"
      className={cn(SABOTAGE_WORDS[kind].tone, 'pointer-events-auto w-full max-w-xs overflow-hidden rounded-xl border-2 border-(--siren) bg-black/85 text-white shadow-[0_0_24px_-4px_var(--siren)]', className)}
    >
      <div className="hazard-tape h-1.5" aria-hidden />
      <div className="flex items-center gap-2 px-2.5 py-2 sm:px-3">
        <SabotageIcon kind={kind} className="siren-blink hidden size-6 shrink-0 text-(--siren) min-[400px]:block" />
        <div className="min-w-0 flex-1">
          <p className="font-heading siren-glow text-sm leading-tight font-bold tracking-widest text-(--siren) uppercase">{SABOTAGE_WORDS[kind].title}</p>
          <FixList kind={kind} fixed={fixed} className="mt-1 text-xs" />
        </div>
        {secs !== null && (
          <span className={cn('font-heading siren-glow shrink-0 text-3xl font-bold text-(--siren) tabular-nums', urgent && 'siren-shake')} role="timer" aria-label={`${secs} seconds left`}>
            {secs}
          </span>
        )}
      </div>
    </div>
  );
}

/** Someone watching: the meetings and the ending, and nothing secret. */
function Watching({ tvHref }: { tvHref: string | null }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
      <div className="flex max-w-sm flex-col gap-2">
        <h2 className="font-heading text-2xl font-bold">A dive is under way</h2>
        <p className="text-white/70">You’re watching. You’ll see the meetings and the ending here; join the next game from the lobby.</p>
        {tvHref && (
          <ButtonLink href={tvHref} variant="outline" className="self-center">
            <Tv /> Show it on a TV
          </ButtonLink>
        )}
      </div>
    </div>
  );
}

function TaskBar({ done, total }: { done: number; total: number }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-black/50 p-2 backdrop-blur-sm" role="progressbar" aria-valuenow={done} aria-valuemax={total} aria-label="Divers’ jobs done">
      <span className="text-xs font-semibold text-white/80">
        Divers’ jobs {done}/{total}
      </span>
      <div className="h-2.5 w-40 overflow-hidden rounded-full bg-white/15">
        <div className="bg-(--glow) h-full transition-[width] duration-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
    </div>
  );
}

function JobList({ game }: { game: GameView }) {
  const you = game.you!;
  // Folded away on a phone, where the station needs the room.
  const [open, setOpen] = useState(() => window.innerWidth >= 640);
  const mimic = you.role === 'mimic';
  const left = you.tasks.filter((t) => !t.done).length;
  return (
    <div className="rounded-xl bg-black/50 text-sm backdrop-blur-sm">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-9 w-full items-center gap-2 px-2 text-left text-xs font-semibold text-white/80 focus-visible:ring-2 focus-visible:ring-(--glow) focus-visible:outline-none">
        <span className="flex-1">
          {mimic ? 'Pretend jobs' : 'Your jobs'}: {left ? `${left} to do` : 'all done'}
        </span>
        <span aria-hidden>{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <ul className="flex flex-col gap-0.5 px-2 pb-2">
          {you.tasks.map((t) => {
            const s = spotById(t.id)!;
            return (
              <li key={t.id} className={cn('leading-tight', t.done ? 'text-white/40 line-through' : 'text-white')}>
                {ROOM_NAMES[s.room]}: {s.name}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function RoundIcon({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex size-11 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm hover:bg-black/70 focus-visible:ring-2 focus-visible:ring-(--glow) focus-visible:outline-none [&_svg]:size-5"
    >
      {children}
    </button>
  );
}

function Action({
  label,
  keyHint,
  icon,
  onClick,
  disabled,
  wait,
  big,
  tone = 'glow',
}: {
  label: string;
  keyHint: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Milliseconds until it's ready, or 'busy'. */
  wait?: number | null | 'busy';
  big?: boolean;
  tone?: 'glow' | 'mimic' | 'alarm';
}) {
  const waiting = wait === 'busy' || (typeof wait === 'number' && wait > 0);
  const off = disabled || waiting;
  const colors = { glow: 'bg-(--glow) text-[#022]', mimic: 'bg-(--mimic) text-white', alarm: 'bg-[#ff9a2e] text-[#2a1200]' }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={off}
      aria-label={`${label} (${keyHint})`}
      className={cn(
        'relative flex flex-col items-center justify-center rounded-full font-bold shadow-lg transition select-none focus-visible:ring-4 focus-visible:ring-white/70 focus-visible:outline-none active:scale-95 [&_svg]:size-6',
        big ? 'size-20 text-xs' : 'size-16 text-[0.65rem]',
        off ? 'bg-white/15 text-white/45' : colors,
      )}
    >
      {icon}
      <span>{label}</span>
      {typeof wait === 'number' && wait > 0 && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 font-mono text-xl text-white">{Math.ceil(wait / 1000)}</span>}
      <span className="absolute -top-1 -right-1 hidden size-5 items-center justify-center rounded-md bg-black/70 text-[0.6rem] text-white/80 [@media(pointer:fine)]:flex">{keyHint}</span>
    </button>
  );
}

function PipeMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="8" />
      <path d="M8 8v8M12 7v10M16 8v8" />
    </svg>
  );
}

/** Inside a pipe: along to another, or out. */
function PipePanel({ pipe, send }: { pipe: string; send: (m: ClientMessage) => void }) {
  const here = pipeById(pipe)!;
  return (
    <div className="absolute inset-x-0 bottom-0 flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-(--mimic)/40 bg-black/75 p-3 backdrop-blur-sm">
        <p className="text-sm font-semibold">In the pipes under the {ROOM_NAMES[here.room]}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {here.links.map((id, i) => (
            <Button key={id} variant="outline" onClick={() => send({ t: 'pipe', to: id })} aria-keyshortcuts={String(i + 1)}>
              To the {ROOM_NAMES[pipeById(id)!.room]}
            </Button>
          ))}
          <Button onClick={() => send({ t: 'pipe', to: null })}>Climb out</Button>
        </div>
      </div>
    </div>
  );
}

function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-3" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cn('flex max-h-full w-full flex-col gap-3 overflow-y-auto rounded-2xl border border-white/10 bg-[#0b1a2a] p-4 text-white shadow-2xl', wide ? 'max-w-3xl' : 'max-w-md')}>
        <div className="flex items-center gap-2">
          <h3 className="flex-1 text-lg font-bold">{title}</h3>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose} autoFocus>
            <X />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** The map: rooms, you, your jobs, and what needs fixing. */
function StationMap({ game, me }: { game: GameView; me: Me }) {
  const you = game.you!;
  const jobs = useMemo(() => you.tasks.filter((t) => !t.done).map((t) => spotById(t.id)!), [you.tasks]);
  const fixes = game.sabotage ? FIXES.filter((f) => (game.sabotage!.kind === 'lights' ? f.id === 'fuse' : f.id !== 'fuse') && !game.sabotage!.fixed.includes(f.id)) : [];
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl bg-[#04121f]" role="img" aria-label="Map of the station">
        {HALLS.map((h, i) => (
          <rect key={i} x={h.x} y={h.y} width={h.w} height={h.h} fill="#1b2733" />
        ))}
        {ROOMS.map((r) => (
          <g key={r.id}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={0.4} fill={r.tint} stroke="#475f77" strokeWidth={0.15} />
            <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 0.4} textAnchor="middle" fontSize={1.1} fontWeight={700} fill="rgba(255,255,255,0.75)">
              {r.name}
            </text>
          </g>
        ))}
        <rect x={BELL.x - 0.5} y={BELL.y - 0.5} width={1} height={1} rx={0.2} fill="#ff9a2e" />
        {you.role === 'mimic' && you.alive && PIPES.map((p) => <circle key={p.id} cx={p.x} cy={p.y} r={0.4} fill="none" stroke="#ff6b8f" strokeWidth={0.15} />)}
        {jobs.map((s) => (
          <circle key={s.id} cx={s.x} cy={s.y} r={0.55} fill="#ffe066" stroke="#000" strokeWidth={0.1} />
        ))}
        {fixes.map((f) => (
          <circle key={f.id} cx={f.x} cy={f.y} r={0.8} fill="#ff5050" className="alarm" />
        ))}
        <circle cx={me.x} cy={me.y} r={0.7} fill="#fff" stroke="#22c7c0" strokeWidth={0.25} />
      </svg>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
        <span>⚪ You</span>
        <span className="text-[#ffe066]">● Your jobs</span>
        {fixes.length > 0 && <span className="text-[#ff5050]">● Fix this</span>}
        <span className="text-[#ff9a2e]">■ The bell</span>
        {you.role === 'mimic' && <span className="text-[#ff6b8f]">○ Pipes</span>}
      </p>
    </div>
  );
}
