/**
 * Rang Riot in a Webecke Party room (shared/rangriot/activity.ts): its screens in the
 * room, made from its own pages' parts.
 *
 * - **The lead TV** (`room.runner`) runs the match with `useRiot`, from the room's seed,
 *   slots and settings, hears each phone's stick and buttons on the stream, and tells the
 *   room what the phones show (`{ t: 'run', m: Hud }`).
 * - **Another TV** shows the scoreboard: a match is too big to stream.
 * - **A player's phone** is the controller, over the whole screen while the match is on.
 * - **Someone watching** sees who's playing and the score.
 */
import { Button, Label, cn } from '@webecke/ui';
import { LoaderCircle, Maximize, Minimize, Tv, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { newBrain } from '../../../shared/rangriot/bots';
import type { Hud, PadInput, RiotActivityView, RiotSettings } from '../../../shared/rangriot/activity';
import { CRITTERS } from '../../../shared/rangriot/online';
import { IDLE, MAX_CRITTERS, POWER_NAMES, TARGETS, newRiot, type BotLevel, type Input } from '../../../shared/rangriot/rules';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { EndGameButton, EndGameIcon, PauseGameIcon } from '../../components/EndGame';
import { Finale } from '../../party/Finale';
import { useSecondBeeps } from '../../party/beeps';
import type { StreamPort } from '../../party/stream';
import { LEVEL_NAMES, Segmented } from '../../table/parts';
import { useFullscreen } from '../../tv';
import { CritterFace, RangRiotIcon } from './art';
import { TouchPad, buzz } from './controls';
import { ARENA_OPTIONS, Banners, Pips, ScoreStrip, useMatchSounds } from './RiotPages';
import { SOUND_KEY, riotSounds } from './sound';
import { useSoundButton } from '../../sound';
import { TvSoundButton } from '../../components/TvSoundButton';
import { useRiot, type Board, type Match } from './useRiot';

type Send = (m: RoomMessage) => void;
const LEVELS: BotLevel[] = ['easy', 'medium', 'hard'];

/** Each slot's name: the player's, or the computer critter's. */
function slotNames(v: RiotActivityView, room: RoomView): string[] {
  return v.slots.map((k, i) => (k ? (room.seats.find((s) => s.key === k)?.name ?? CRITTERS[i]!.name) : `Computer ${CRITTERS[i]!.name}`));
}

// ---------- Banner and settings ----------

export function RiotBanner({ tv }: { tv?: boolean }) {
  return (
    <section className={cn('overflow-hidden border bg-[linear-gradient(160deg,#0f4c5c,#13293d)] text-white', tv ? 'rounded-[2rem] p-10' : 'rounded-3xl p-5 sm:p-8')}>
      <div className={cn('flex gap-3', tv ? 'items-center gap-10' : 'flex-col sm:flex-row sm:items-center sm:gap-8')}>
        <RangRiotIcon className={cn('shrink-0 rounded-2xl', tv ? 'size-48' : 'size-20 sm:size-32')} />
        <div className="flex flex-col gap-2">
          <p className={cn('font-semibold tracking-[0.3em] text-[#ffc078] uppercase', tv ? 'text-xl' : 'text-sm')}>Six critters, one boomerang each</p>
          <h1 className={cn('font-heading leading-none font-bold', tv ? 'text-8xl' : 'text-5xl')}>Rang Riot</h1>
          <p className={cn('text-white/85', tv ? 'max-w-2xl text-3xl' : 'max-w-lg sm:text-lg')}>
            Throw your boomerang, catch it on the way back, and dodge everyone else’s. The TV shows the match; your phone is the controller.
          </p>
        </div>
      </div>
    </section>
  );
}

export function RiotSettingsForm({ settings, players, onChange, disabled }: { settings: RiotSettings; players: number; onChange: (s: RiotSettings) => void; disabled?: boolean }) {
  const room = Math.max(0, MAX_CRITTERS - players);
  const bots = Math.min(settings.bots, room);
  const total = Math.min(MAX_CRITTERS, players + bots);
  return (
    <>
      <div className="flex flex-col gap-2">
        <Label>Computer critters</Label>
        <Segmented
          label="How many computer critters"
          value={bots}
          onChange={(n) => onChange({ ...settings, bots: n })}
          disabled={disabled}
          options={Array.from({ length: room + 1 }, (_, n) => ({ value: n, label: `${n}` }))}
        />
        {bots > 0 && (
          <Segmented
            label="How hard"
            value={settings.level}
            onChange={(level) => onChange({ ...settings, level })}
            disabled={disabled}
            options={LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }))}
          />
        )}
        <span className="text-muted-foreground text-sm">
          {total < 2 ? 'Add a computer critter to play alone.' : `${total} critters.${bots > 0 ? ' Someone who joins midway takes over a computer critter.' : ''}`}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="party-rangriot-arena">Arena</Label>
        <select
          id="party-rangriot-arena"
          className="border-input bg-background h-11 rounded-lg border px-3 text-base"
          value={settings.arena}
          disabled={disabled}
          onChange={(e) => onChange({ ...settings, arena: e.target.value as RiotSettings['arena'] })}
        >
          {ARENA_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.value === 'all' ? 'Mix: a new one each round' : o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label>Points to win</Label>
        <Segmented
          label="Points to win"
          value={settings.target}
          onChange={(target) => onChange({ ...settings, target })}
          disabled={disabled}
          options={TARGETS.map((t) => ({ value: t, label: `${t}` }))}
        />
      </div>
    </>
  );
}

// ---------- Who's playing ----------

function CritterCard({
  slot,
  name,
  c,
  target,
  bot,
  round,
  big,
}: {
  slot: number;
  name: string;
  c: Hud['critters'][number] | null;
  target: number;
  bot: boolean;
  round: boolean;
  big?: boolean;
}) {
  const look = CRITTERS[slot]!;
  const out = round && c !== null && !c.alive;
  return (
    <div
      className={cn('flex min-w-0 items-center gap-2 rounded-2xl border-2 bg-[#13293d] px-3 py-1.5 text-white shadow-sm', out && 'opacity-50')}
      style={{ borderColor: look.color }}
    >
      <CritterFace slot={slot} className={big ? 'size-[2.6em]' : 'size-9'} dim={out} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.95em] font-bold">{name}</span>
        <span className="block truncate text-[0.75em] text-white/70">
          {c ? `${c.kos} KO${c.kos === 1 ? '' : 's'}` : look.name}
          {bot ? ' · computer' : ''}
          {c?.ammo ? ` · ${POWER_NAMES[c.ammo]}` : ''}
          {out ? ' · out this round' : ''}
        </span>
      </span>
      <span className="text-[1.3em]">
        <Pips points={c?.points ?? 0} target={target} color={look.color} />
      </span>
    </div>
  );
}

function Scoreboard({ v, names, className, big }: { v: RiotActivityView; names: string[]; className?: string; big?: boolean }) {
  const round = v.hud?.phase === 'fight' || v.hud?.phase === 'roundEnd';
  return (
    <div className={cn('grid gap-2', className)}>
      {v.slots.map((k, i) => (
        <CritterCard key={i} slot={i} name={names[i]!} c={v.hud?.critters[i] ?? null} target={v.settings.target} bot={!k} round={round} big={big} />
      ))}
    </div>
  );
}

// ---------- A phone ----------

export function RiotPhone({ view, room, send, stream, disabled }: { view: unknown; room: RoomView; send: Send; stream: StreamPort; disabled: boolean }) {
  const v = view as RiotActivityView;
  const act = room.activity!;
  const names = slotNames(v, room);
  const mine = room.you ? v.slots.indexOf(room.you) : -1;
  const host = room.you === room.host;
  const over = act.winners !== null;
  const hud = v.hud;
  const playing = !over && act.runnerHere && !!hud && hud.phase !== 'over';

  if (mine >= 0 && playing) return <Controller v={v} slot={mine} name={names[mine]!} host={host} send={send} stream={stream} disabled={disabled} />;

  const look = mine >= 0 ? CRITTERS[mine]! : null;
  return (
    <div className="flex flex-col gap-4">
      {look && (
        <div className="flex items-center gap-3 rounded-2xl px-4 py-3 text-white" style={{ background: `linear-gradient(160deg, ${look.color}, #13293d)` }}>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white">
            <CritterFace slot={mine} className="size-10" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="font-heading block truncate text-xl font-bold">{look.name}</span>
            <span className="block text-sm text-white/85">
              {over ? (hud?.winner === mine ? 'You won the match!' : 'That match is over.') : act.runnerHere ? 'Get ready. Watch the TV!' : 'Waiting for the TV.'}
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

/** The whole phone as the controller: a stick, RANG, DASH and FIRE, in your critter's color. */
function Controller({
  v,
  slot,
  name,
  host,
  send,
  stream,
  disabled,
}: {
  v: RiotActivityView;
  slot: number;
  name: string;
  host: boolean;
  send: Send;
  stream: StreamPort;
  disabled: boolean;
}) {
  const look = CRITTERS[slot]!;
  const hud = v.hud!;
  const mine = hud.critters[slot] ?? null;
  const last = useRef({ at: 0, input: IDLE as Input, timer: undefined as ReturnType<typeof setTimeout> | undefined });

  // Controls go at most 30 times a second, but a button change goes at once; the latest always gets there.
  const onInput = useCallback(
    (i: Input) => {
      const l = last.current;
      const buttons = l.input.rang !== i.rang || l.input.dash !== i.dash || l.input.fire !== i.fire;
      l.input = i;
      const go = () => {
        l.at = performance.now();
        stream.send({ x: l.input.x, y: l.input.y, r: l.input.rang, d: l.input.dash, f: l.input.fire } satisfies PadInput);
      };
      clearTimeout(l.timer);
      const since = performance.now() - l.at;
      if (since >= 33 || buttons) go();
      else l.timer = setTimeout(go, 33 - since);
    },
    [stream],
  );
  useEffect(() => () => clearTimeout(last.current.timer), []);
  // Let go of everything when the controller goes away.
  useEffect(() => () => stream.send({ x: 0, y: 0, r: false, d: false, f: false } satisfies PadInput), [stream]);

  // Buzz when your critter gets knocked out.
  const wasIn = useRef(true);
  useEffect(() => {
    if (mine && hud.phase === 'fight' && wasIn.current && !mine.alive) buzz([120, 60, 120]);
    wasIn.current = !!mine?.alive;
  }, [mine, hud.phase]);

  // Over the whole page, so nothing scrolls under a thumb.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('play-full');
    return () => root.classList.remove('play-full');
  }, []);

  const status =
    hud.phase === 'countdown'
      ? 'Get ready…'
      : hud.phase === 'roundEnd'
        ? hud.winner === slot
          ? 'You took the round!'
          : 'Next round coming…'
        : mine?.alive
          ? 'Go get them!'
          : 'You’re out this round. Watch the TV.';
  return (
    <div
      className="fixed inset-0 z-50 flex touch-none flex-col gap-3 overflow-hidden overscroll-none px-[max(0.75rem,env(safe-area-inset-left))] pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] text-white select-none [-webkit-touch-callout:none]"
      style={{ background: `linear-gradient(160deg, ${look.color}, #13293d)` }}
    >
      <div className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white">
          <CritterFace slot={slot} className="size-10" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="font-heading block truncate text-xl font-bold">{name}</span>
          <span className="block truncate text-sm text-white/85">
            {look.name} · {status}
          </span>
        </span>
        {mine && (
          <span className="flex flex-col items-end gap-1 text-lg">
            <Pips points={mine.points} target={v.settings.target} color="#ffffff" />
            {mine.ammo && <span className="rounded-full bg-black/30 px-2 text-xs font-semibold">{POWER_NAMES[mine.ammo]}</span>}
          </span>
        )}
        {disabled && <WifiOff className="size-5" aria-label="Reconnecting" />}
        {host && <PauseGameIcon send={send} disabled={disabled} />}
        {host && <EndGameIcon send={send} disabled={disabled} />}
      </div>
      <TouchPad className="min-h-0 flex-1" color={look.color} ammo={!!mine?.ammo} onChange={onInput} />
    </div>
  );
}

// ---------- The TV ----------

function newMatch(v: RiotActivityView): Match {
  const s = newRiot({ players: v.slots.length, target: v.settings.target, arenas: v.settings.arena, seed: v.seed });
  return { s, brains: v.slots.map((k, i) => (k ? null : newBrain(v.settings.level, v.seed + i * 7919))) };
}

/** What the phones show, from the match's scoreboard. */
function hudOf(board: Board): Hud {
  const winner = board.phase === 'over' ? board.champ : board.phase === 'roundEnd' ? board.roundWinner : null;
  return { phase: board.phase, round: board.round, critters: board.critters.map((c, i) => ({ points: board.scores[i]!, alive: c.alive, kos: c.kos, ammo: c.ammo })), winner };
}

/** The match's scoreboard at the end, from what the lead TV said. */
function boardOfHud(hud: Hud, target: number): Board {
  return {
    phase: hud.phase,
    round: hud.round,
    arena: '',
    target,
    scores: hud.critters.map((c) => c.points),
    critters: hud.critters.map((c) => ({ alive: c.alive, kos: c.kos, ammo: c.ammo, mod: null, shield: false })),
    roundWinner: null,
    champ: hud.phase === 'over' ? hud.winner : null,
    count: null,
    sudden: false,
    picked: null,
  };
}

const toInput = (m: unknown): Input | null => {
  const p = m as PadInput | null;
  return p && typeof p.x === 'number' && typeof p.y === 'number' ? { x: p.x, y: p.y, rang: p.r === true, dash: p.d === true, fire: p.f === true } : null;
};

export function RiotTv({ view, room, connected, corner, send, stream }: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode; send: Send; stream: StreamPort }) {
  const v = view as RiotActivityView;
  const act = room.activity!;
  const over = act.winners !== null;
  const names = slotNames(v, room);
  const fs = useFullscreen();
  const sounds = useMatchSounds();
  const canvas = useRef<HTMLCanvasElement>(null);

  // The match this TV runs, if it's the lead TV. Kept once it's over, to show how it ended.
  const [run, setRun] = useState<{ game: number; match: Match } | null>(null);
  useEffect(() => {
    if (room.runner && !over && run?.game !== act.game) setRun({ game: act.game, match: newMatch(v) });
    // Another TV took over, or another game started: this one stops.
    else if (run && ((!room.runner && !over) || run.game !== act.game)) setRun(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.runner, over, act.game]);

  // Each phone's stick and buttons, by slot, from the stream.
  const live = useRef({ slots: v.slots });
  live.current.slots = v.slots;
  const pads = useRef<Input[]>([]);
  useEffect(() => () => void (pads.current = []), [run]);
  useEffect(
    () =>
      stream.listen((from, m) => {
        const slot = from === null ? -1 : live.current.slots.indexOf(from);
        const i = toInput(m);
        if (slot >= 0 && i) pads.current[slot] = i;
      }),
    [stream],
  );

  // A phone that joins (or leaves) mid-match takes over (or hands back) a computer critter.
  useEffect(() => {
    if (!run) return;
    v.slots.forEach((k, i) => {
      if (k) run.match.brains[i] = null;
      else if (!run.match.brains[i]) run.match.brains[i] = newBrain(v.settings.level, i * 7919 + Date.now());
    });
  }, [run, v.slots, v.settings.level]);

  const board = useRiot(canvas, run?.match ?? null, (i) => pads.current[i] ?? IDLE, names, sounds.play, null, !!room.activity?.paused);
  // Each round's 3, 2, 1: the only clock it shows.
  useSecondBeeps(over ? null : (board?.count ?? null));

  // Tell the room what the phones show. A board left from the last match never counts as this one's end.
  const hudText = useMemo(() => {
    if (!run || !board || board.critters.length !== v.slots.length) return null;
    if (board.phase === 'over' && (run.match.s.phase !== 'over' || board.champ === null)) return null;
    return JSON.stringify(hudOf(board));
  }, [run, board, v.slots.length]);
  useEffect(() => {
    if (room.runner && connected && hudText && !over) send({ t: 'run', m: JSON.parse(hudText) as Hud });
  }, [room.runner, connected, hudText, over, send]);

  const ended = over && v.hud?.phase === 'over' ? boardOfHud(v.hud, v.settings.target) : null;
  const slotIndexes = v.slots.map((_, i) => i);
  const fullButton = fs.can && (
    <Button
      variant="ghost"
      size="icon"
      className="text-white hover:bg-white/10 hover:text-white"
      onClick={fs.toggle}
      aria-label={fs.on ? 'Leave full screen' : 'Full screen'}
    >
      {fs.on ? <Minimize /> : <Maximize />}
    </Button>
  );
  // The champion first, then by points, then by KOs.
  const order = ended ? [...slotIndexes].sort((a, b) => Number(b === ended.champ) - Number(a === ended.champ) || ended.scores[b]! - ended.scores[a]! || ended.critters[b]!.kos - ended.critters[a]!.kos) : [];
  return (
    <div className="relative flex h-svh flex-col overflow-hidden bg-[linear-gradient(160deg,#0f4c5c,#13293d)] text-white">
      {ended && (
        <Finale
          key={act.game}
          quick
          crowned
          title="Rang Riot"
          headline={`${names[order[0]!]} wins!`}
          rows={order.map((i, at) => ({
            key: String(i),
            name: names[i]!,
            picture: null,
            face: <CritterFace slot={i} className="size-full" />,
            place: at + 1,
            score: ended.scores[i]!,
            unit: ended.scores[i] === 1 ? 'pt' : 'pts',
          }))}
          corner={corner}
          controls={fullButton}
          className="bg-[#0b1d2b]/85 backdrop-blur-sm"
        />
      )}
      <div className="flex items-center gap-4 px-[2vw] py-[1.2vh]">
        <RangRiotIcon className="size-[2.6em] rounded-xl" />
        <span className="font-heading text-[1.6em] font-bold">Rang Riot</span>
        <span className="flex-1" />
        {!connected && (
          <span className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
            <WifiOff className="size-4" /> Reconnecting…
          </span>
        )}
        <span className="rounded-2xl bg-white/15 px-4 py-1">{corner}</span>
        {run && <RiotTvSound />}
        {fullButton}
      </div>
      {run ? (
        <div className="relative mx-[2vw] mb-[2vh] min-h-0 flex-1 overflow-hidden rounded-[2em]">
          <canvas ref={canvas} className="absolute inset-0 block size-full" role="img" aria-label="The arena" />
          {board && (
            <>
              <ScoreStrip board={board} names={names} slots={slotIndexes} className="absolute inset-x-3 top-3 text-[1.1em]" />
              <Banners board={board} names={names} />
            </>
          )}
        </div>
      ) : (
        <div className="relative mx-[2vw] mb-[2vh] flex min-h-0 flex-1 flex-col items-center justify-center gap-[3vh] overflow-hidden rounded-[2em] bg-white/5 px-[4vw]">
          <p className="font-heading flex items-center gap-3 text-[2.4em] font-bold">
            <Tv className="size-[1.1em] text-[#ffc078]" aria-hidden /> {over ? 'That match is over.' : 'The match is on the main TV.'}
          </p>
          {v.hud && !over && (
            <p className="text-[1.4em] text-white/80">
              Round {v.hud.round + 1} · first to {v.settings.target}
            </p>
          )}
          <Scoreboard v={v} names={names} big className="w-full max-w-[60em] grid-cols-2 text-[1.3em] lg:grid-cols-3" />
        </div>
      )}
    </div>
  );
}

const riotChime = () => riotSounds().chime();

/** The lead TV's Sound button: the TV's own mute (src/sound.ts). */
function RiotTvSound() {
  const sound = useSoundButton(SOUND_KEY, true, riotChime);
  return <TvSoundButton sound={sound} className={sound.blocked ? undefined : 'text-white hover:bg-white/10 hover:text-white'} />;
}
