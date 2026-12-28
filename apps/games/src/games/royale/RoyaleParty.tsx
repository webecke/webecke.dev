/**
 * Goat Royale in a Webecke Party room (shared/royale-activity.ts): its screens in the
 * room, made from its own pages' parts.
 *
 * - **The lead TV** (`room.runner`) runs the brawl with `useBrawl`, from the room's seed
 *   and slots, hears each phone's stick and button on the stream, and tells the room what
 *   the phones show (`{ t: 'run', m: Hud }`). With more TVs here it streams them snapshots.
 * - **Another TV** draws the brawl from those snapshots, or shows the scoreboard until one comes.
 * - **A player's phone** is the controller, over the whole screen while the brawl is on.
 * - **Someone watching** sees who's playing and the score.
 */
import { Button, Label, cn } from '@webecke/ui';
import { LoaderCircle, Maximize, Minimize, Tv, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { IDLE, LIVES, newBrain, newRoyale, type BotLevel, type Input, type RoyaleState } from '../../../shared/royale';
import type { Hud, RoyaleActivityView, RoyaleSettings, Snapshot } from '../../../shared/royale-activity';
import { GOAT_LOOKS } from '../../../shared/royale-online';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { EndGameButton, EndGameIcon, PauseGameIcon } from '../../components/EndGame';
import { PartyTvSound } from '../../components/TvSoundButton';
import { Finale } from '../../party/Finale';
import { useSecondBeeps } from '../../party/beeps';
import type { StreamPort } from '../../party/stream';
import { listNames } from '../../party/words';
import { LEVEL_NAMES, Segmented, placeName } from '../../table/parts';
import { useFullscreen } from '../../tv';
import { RoyaleIcon } from './art';
import { TouchPad, buzz } from './controls';
import { draw, type Spark } from './draw';
import { Clock, GoatChip, Hearts } from './RoyalePages';
import { useBrawl, type Board, type Brawl } from './useBrawl';

type Send = (m: RoomMessage) => void;
const LEVELS: BotLevel[] = ['easy', 'medium', 'hard'];

/** Each slot's name: the player's, or the computer goat's color. */
function slotNames(v: RoyaleActivityView, room: RoomView): string[] {
  return v.slots.map((k, i) => (k ? (room.seats.find((s) => s.key === k)?.name ?? `${GOAT_LOOKS[i]!.name} goat`) : `Computer ${GOAT_LOOKS[i]!.name}`));
}

/** A board for the shared parts (`GoatChip`) and the finale, from what the lead TV said. */
function boardOfHud(hud: Hud): Board {
  return { phase: hud.phase, goats: hud.goats.map((g) => ({ ...g, out: g.lives <= 0 })), places: hud.places, timeLeft: 0, count: null };
}

// ---------- Banner and settings ----------

export function RoyaleBanner({ tv }: { tv?: boolean }) {
  return (
    <section
      className={cn(
        'relative overflow-hidden border bg-[radial-gradient(ellipse_at_80%_0%,rgb(255_255_255/0.6),transparent_55%),linear-gradient(180deg,#8ecdf5,#d7f0ff)] text-slate-900',
        tv ? 'rounded-[2rem] p-10' : 'rounded-3xl p-5 sm:p-8',
      )}
    >
      <div className={cn('flex gap-3', tv ? 'items-center gap-10' : 'flex-col sm:flex-row sm:items-center sm:gap-8')}>
        <RoyaleIcon className={cn('shrink-0', tv ? 'size-48' : 'size-20 sm:size-32')} />
        <div className="flex flex-col gap-2">
          <p className={cn('font-semibold tracking-[0.3em] text-[#c2410c] uppercase', tv ? 'text-xl' : 'text-sm')}>Four goats, one island</p>
          <h1 className={cn('font-heading leading-none font-bold', tv ? 'text-8xl' : 'text-5xl')}>Goat Royale</h1>
          <p className={cn('text-slate-700', tv ? 'max-w-2xl text-3xl' : 'max-w-lg sm:text-lg')}>
            Ram the others off the floating island. The last goat standing wins. The TV shows the brawl; your phone is the controller.
          </p>
        </div>
      </div>
    </section>
  );
}

export function RoyaleSettingsForm({
  settings,
  players,
  onChange,
  disabled,
}: {
  settings: RoyaleSettings;
  players: number;
  onChange: (s: RoyaleSettings) => void;
  disabled?: boolean;
}) {
  const bots = settings.bots;
  return (
    <div className="flex flex-col gap-2">
      <Label>Computer goats in empty spots</Label>
      <Segmented
        label="Computer goats"
        value={bots ?? 'off'}
        onChange={(v) => onChange({ bots: v === 'off' ? null : v })}
        disabled={disabled}
        options={[{ value: 'off' as const, label: 'Off' }, ...LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }))]}
      />
      <span className="text-muted-foreground text-sm">
        {bots
          ? 'Every brawl has 4 goats. Someone who joins midway takes over a computer goat.'
          : players < 2
            ? 'Turn on computer goats to brawl alone.'
            : `${players} goats, one for each player.`}
      </span>
    </div>
  );
}

// ---------- Who's playing ----------

function Scoreboard({ v, names, className }: { v: RoyaleActivityView; names: string[]; className?: string }) {
  return (
    <div className={cn('grid gap-2', className)}>
      {v.slots.map((k, i) => {
        const g = v.hud?.goats[i] ?? { lives: LIVES, kos: 0, daze: 0 };
        return (
          <GoatChip key={i} slot={i} name={names[i]!} lives={g.lives} daze={g.daze} out={g.lives <= 0} sub={`${g.kos} KO${g.kos === 1 ? '' : 's'}${k ? '' : ' · computer'}`} />
        );
      })}
    </div>
  );
}

// ---------- A phone ----------

export function RoyalePhone({ view, room, send, stream, disabled }: { view: unknown; room: RoomView; send: Send; stream: StreamPort; disabled: boolean }) {
  const v = view as RoyaleActivityView;
  const act = room.activity!;
  const names = slotNames(v, room);
  const mine = room.you ? v.slots.indexOf(room.you) : -1;
  const host = room.you === room.host;
  const over = act.winners !== null;
  const hud = v.hud;
  const fighting = !over && act.runnerHere && (hud?.phase === 'countdown' || hud?.phase === 'fight');

  if (mine >= 0 && fighting) return <Controller v={v} slot={mine} name={names[mine]!} host={host} send={send} stream={stream} disabled={disabled} />;

  const look = mine >= 0 ? GOAT_LOOKS[mine]! : null;
  const place = mine >= 0 ? hud?.places?.[mine] : undefined;
  return (
    <div className="flex flex-col gap-4">
      {look && (
        <div className="flex items-center gap-3 rounded-2xl px-4 py-3 text-white" style={{ background: `linear-gradient(160deg, ${look.color}, #1e293b)` }}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white">
            <span className="size-6 rounded-full" style={{ background: look.color }} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="font-heading block truncate text-xl font-bold">{look.name} goat</span>
            <span className="block text-sm text-white/85">
              {over
                ? place
                  ? place === 1
                    ? 'You won!'
                    : `You came ${placeName(place)}.`
                  : 'That brawl is over.'
                : act.runnerHere
                  ? 'Get ready. Watch the TV!'
                  : 'Waiting for the TV.'}
            </span>
          </span>
          {!over && act.runnerHere && <LoaderCircle className="size-5 animate-spin" aria-hidden />}
        </div>
      )}
      <Scoreboard v={v} names={names} className="sm:grid-cols-2" />
      {host && !over && (
        <div className="flex flex-wrap gap-2">
          <EndGameButton send={send} disabled={disabled} />
        </div>
      )}
    </div>
  );
}

/** The whole phone as the controller: a stick and BUTT, in your goat's color. */
function Controller({
  v,
  slot,
  name,
  host,
  send,
  stream,
  disabled,
}: {
  v: RoyaleActivityView;
  slot: number;
  name: string;
  host: boolean;
  send: Send;
  stream: StreamPort;
  disabled: boolean;
}) {
  const look = GOAT_LOOKS[slot]!;
  const mine = v.hud?.goats[slot] ?? null;
  const last = useRef({ at: 0, input: IDLE as Input, timer: undefined as ReturnType<typeof setTimeout> | undefined });

  // Controls go at most 30 times a second; the latest always gets there.
  const onInput = useCallback(
    (i: Input) => {
      const l = last.current;
      const pressed = l.input.b !== i.b;
      l.input = i;
      const go = () => {
        l.at = performance.now();
        stream.send({ x: l.input.x, y: l.input.y, b: l.input.b });
      };
      clearTimeout(l.timer);
      const since = performance.now() - l.at;
      if (since >= 33 || pressed) go();
      else l.timer = setTimeout(go, 33 - since);
    },
    [stream],
  );
  useEffect(() => () => clearTimeout(last.current.timer), []);
  // Let go of everything when the controller goes away.
  useEffect(() => () => stream.send({ x: 0, y: 0, b: false }), [stream]);

  // Buzz when your goat gets hit or falls.
  const prev = useRef<{ lives: number; daze: number } | null>(null);
  useEffect(() => {
    const p = prev.current;
    if (mine && p && v.hud?.phase === 'fight') {
      if (mine.lives < p.lives) buzz([120, 60, 120]);
      else if (mine.daze > p.daze) buzz(35);
    }
    prev.current = mine ? { lives: mine.lives, daze: mine.daze } : null;
  }, [mine, v.hud?.phase]);

  // Over the whole page, so nothing scrolls under a thumb.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('play-full');
    return () => root.classList.remove('play-full');
  }, []);

  const status = v.hud?.phase === 'countdown' ? 'Get ready…' : mine && mine.lives > 0 ? 'Butt heads!' : 'You’re out. Watch the TV.';
  return (
    <div
      className="fixed inset-0 z-50 flex touch-none flex-col gap-3 overflow-hidden overscroll-none px-[max(0.75rem,env(safe-area-inset-left))] pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] text-white select-none [-webkit-touch-callout:none]"
      style={{ background: `linear-gradient(160deg, ${look.color}, #1e293b)` }}
    >
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white">
          <span className="size-6 rounded-full" style={{ background: look.color }} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="font-heading block truncate text-xl font-bold">{name}</span>
          <span className="block truncate text-sm text-white/85">
            {look.name} goat · {status}
          </span>
        </span>
        {mine && (
          <span className="flex flex-col items-end">
            <span className="font-heading text-2xl font-bold tabular-nums">{mine.daze}%</span>
            <Hearts lives={mine.lives} className="text-sm" />
          </span>
        )}
        {disabled && <WifiOff className="size-5" aria-label="Reconnecting" />}
        {host && <PauseGameIcon send={send} disabled={disabled} />}
        {host && <EndGameIcon send={send} disabled={disabled} />}
      </div>
      <TouchPad className="min-h-0 flex-1" color={look.color} onChange={onInput} />
    </div>
  );
}

// ---------- The TV ----------

function newBrawl(v: RoyaleActivityView): Brawl {
  const s = newRoyale(v.slots.length, v.seed);
  return { s, brains: v.slots.map((k, i) => (k ? null : newBrain(v.settings.bots ?? 'medium', v.seed + i * 7919))) };
}

/** A snapshot to send: two decimals is plenty, and keeps it small. */
const snapText = (s: RoyaleState) =>
  JSON.stringify({ s: { ...s, events: [] } }, (_, x: unknown) => (typeof x === 'number' && !Number.isInteger(x) ? Math.round(x * 100) / 100 : x));

export function RoyaleTv({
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
  const v = view as RoyaleActivityView;
  const act = room.activity!;
  const over = act.winners !== null;
  const names = slotNames(v, room);
  const fs = useFullscreen();
  const canvas = useRef<HTMLCanvasElement>(null);

  // The brawl this TV runs, if it's the lead TV. Kept once it's over, to show how it ended.
  const [run, setRun] = useState<{ game: number; brawl: Brawl } | null>(null);
  useEffect(() => {
    if (room.runner && !over && run?.game !== act.game) setRun({ game: act.game, brawl: newBrawl(v) });
    // Another TV took over, or another game started: this one stops.
    else if (run && ((!room.runner && !over) || run.game !== act.game)) setRun(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.runner, over, act.game]);

  // Each phone's stick and button, by slot, from the stream.
  const live = useRef({ slots: v.slots });
  live.current.slots = v.slots;
  const pads = useRef<Input[]>([]);
  useEffect(() => () => void (pads.current = []), [run]);
  // The snapshot another TV last sent, for a TV that doesn't run it.
  const snap = useRef<{ s: RoyaleState; at: number } | null>(null);
  const [mirror, setMirror] = useState(false);
  useEffect(
    () =>
      stream.listen((from, m) => {
        if (from === null) {
          const s = (m as Snapshot | null)?.s;
          if (s && Array.isArray(s.goats)) {
            snap.current = { s, at: performance.now() };
            setMirror(true);
          }
          return;
        }
        const slot = live.current.slots.indexOf(from);
        const i = m as Input;
        if (slot >= 0 && typeof i?.x === 'number' && typeof i.y === 'number') pads.current[slot] = { x: i.x, y: i.y, b: i.b === true };
      }),
    [stream],
  );

  // A phone that joins (or leaves) mid-brawl takes over (or hands back) a computer goat.
  useEffect(() => {
    if (!run) return;
    v.slots.forEach((k, i) => {
      if (k) run.brawl.brains[i] = null;
      else if (!run.brawl.brains[i]) run.brawl.brains[i] = newBrain(v.settings.bots ?? 'medium', i * 7919 + Date.now());
    });
  }, [run, v.slots, v.settings.bots]);

  const board = useBrawl(canvas, run?.brawl ?? null, (i) => pads.current[i] ?? IDLE, names, undefined, !!room.activity?.paused);
  // The 3, 2, 1, then the fight's clock.
  useSecondBeeps(board && !over && board.phase !== 'over' ? (board.count ?? board.timeLeft) : null);

  // Tell the room what the phones show. A board left from the last brawl never counts as this one's end.
  const hudText = useMemo(() => {
    if (!run || !board || board.goats.length !== v.slots.length) return null;
    if (board.phase === 'over' && (run.brawl.s.phase !== 'over' || !board.places)) return null;
    const hud: Hud = { phase: board.phase, goats: board.goats.map(({ lives, kos, daze }) => ({ lives, kos, daze })), places: board.phase === 'over' ? board.places : null };
    return JSON.stringify(hud);
  }, [run, board, v.slots.length]);
  useEffect(() => {
    if (room.runner && connected && hudText && !over) send({ t: 'run', m: JSON.parse(hudText) as Hud });
  }, [room.runner, connected, hudText, over, send]);

  // The other TVs get snapshots, 15 a second, while there are any.
  const others = room.runner && room.tvs > 1 && !!run && !over;
  useEffect(() => {
    if (!others || !run) return;
    const t = setInterval(() => stream.send(JSON.parse(snapText(run.brawl.s))), 66);
    return () => clearInterval(t);
  }, [others, run, stream]);

  // A TV that doesn't run it draws the latest snapshot; after 2 seconds without one, the scoreboard.
  const mirroring = !run && mirror;
  useEffect(() => {
    if (!mirroring) return;
    const sparks: Spark[] = [];
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const got = snap.current;
      if (!got || now - got.at > 2000) return setMirror(false);
      draw(canvas.current, got.s, sparks, Math.min(0.1, (now - last) / 1000), names, now / 1000);
      last = now;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mirroring, names.join('|')]);

  const shown = board ?? (v.hud ? boardOfHud(v.hud) : null);
  const ended = over && v.hud?.places ? boardOfHud(v.hud) : null;
  const champs = ended ? names.filter((_, i) => ended.places![i] === 1) : [];
  const drawn = !!run || mirroring;
  const fullButton = fs.can && (
    <Button variant="outline" size="icon" onClick={fs.toggle} aria-label={fs.on ? 'Leave full screen' : 'Full screen'}>
      {fs.on ? <Minimize /> : <Maximize />}
    </Button>
  );
  const controls = (
    <span className="flex items-center gap-2">
      <PartyTvSound className="bg-white/85 text-slate-900 hover:bg-white hover:text-slate-900" />
      {fullButton}
    </span>
  );
  return (
    <div className="relative flex h-svh flex-col overflow-hidden bg-[linear-gradient(180deg,#5aa9e6,#bfe3ff)] text-slate-900">
      {ended && (
        <Finale
          key={act.game}
          quick
          crowned
          title="Goat Royale"
          headline={`${listNames(champs)} ${champs.length > 1 ? 'tie!' : 'wins!'}`}
          rows={ended.goats.map((g, i) => ({
            key: String(i),
            name: names[i]!,
            picture: room.seats.find((s) => s.key === v.slots[i])?.picture ?? null,
            color: GOAT_LOOKS[i]!.color,
            place: ended.places![i]!,
            score: g.kos,
            unit: g.kos === 1 ? 'KO' : 'KOs',
          }))}
          corner={corner}
          controls={controls}
          className="bg-[#10243f]/85 backdrop-blur-sm"
        />
      )}
      <div className="flex items-center gap-4 px-[2vw] py-[1.2vh]">
        <RoyaleIcon className="size-[2.6em] rounded-xl" />
        <span className="font-heading text-[1.6em] font-bold">Goat Royale</span>
        <span className="flex-1" />
        {!connected && (
          <span className="flex items-center gap-1 rounded-full bg-white/80 px-3 py-1 text-sm font-semibold">
            <WifiOff className="size-4" /> Reconnecting…
          </span>
        )}
        <span className="rounded-2xl bg-white/85 px-4 py-1">{corner}</span>
        {controls}
      </div>
      <div className="flex min-h-0 flex-1 gap-[1.5vw] px-[2vw] pb-[2vh]">
        <div className="relative min-w-0 flex-1 overflow-hidden rounded-[2em]">
          <canvas ref={canvas} className={cn('block size-full', !drawn && 'hidden')} role="img" aria-label="The island" />
          {!drawn && (
            <div className="flex size-full flex-col items-center justify-center gap-4 bg-white/40 p-8 text-center">
              <Tv className="size-16 text-[#c2410c]" aria-hidden />
              <p className="font-heading text-4xl font-bold">{over ? 'That brawl is over.' : 'The brawl is on the main TV.'}</p>
              {!over && <p className="text-2xl text-slate-700">The score is on the right.</p>}
            </div>
          )}
          {board && !over && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2">
              <Clock secs={board.timeLeft} />
            </div>
          )}
        </div>
        <div className="flex w-[22em] max-w-[34vw] flex-col gap-2">
          {shown ? (
            shown.goats.map((g, i) => (
              <GoatChip
                key={i}
                slot={i}
                name={names[i]!}
                lives={g.lives}
                daze={g.daze}
                out={g.out}
                sub={`${g.kos} KO${g.kos === 1 ? '' : 's'}${v.slots[i] ? '' : ' · computer'}`}
              />
            ))
          ) : (
            <Scoreboard v={v} names={names} />
          )}
        </div>
      </div>
    </div>
  );
}
