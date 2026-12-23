/**
 * Rang Riot's pages (they load lazily):
 *
 * - /rangriot              the front page: party mode on a TV, join one with a phone, or
 *                          play here
 * - /rangriot/play         a match on this screen: who's playing (keyboards, controllers,
 *                          touch, computer critters), the arena and the points, then the match
 * - /rangriot/<CODE>/tv    party mode on a big screen: the lobby, then the match
 * - /rangriot/<CODE>       a phone as a controller in that game
 *
 * The screen running a match (this one, or the TV) steps the rules (shared/rangriot/) and
 * draws them; in party mode, phones only send their stick and buttons, through the venue
 * (worker/rangriot/).
 */
import { Alert, AlertDescription, Button, ButtonLink, Label, cn } from '@webecke/ui';
import { useUser } from '@webecke/sdk/react';
import { Gamepad2, Keyboard, LoaderCircle, LogIn, LogOut, Maximize, Minimize, Play, RotateCcw, Settings2, Smartphone, Trophy, Tv, Volume2, VolumeX, WifiOff, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ARENAS, ARENA_IDS, type ArenaId } from '../../../shared/rangriot/maps';
import { newBrain } from '../../../shared/rangriot/bots';
import { CHARGE_TIME, MAX_CRITTERS, TAP, POWER_NAMES, SUDDEN_AFTER, TARGETS, newRiot, type BotLevel, type Input, type PowerKind, type RiotEvent } from '../../../shared/rangriot/rules';
import { CRITTERS, NO_SHOW, type RiotView, type ServerMessage, type Show } from '../../../shared/rangriot/online';
import { ApiError, api } from '../../api';
import { CodeCells, CodeStatus, useCodeJoin } from '../../components/CodeJoin';
import { navigate } from '../../router';
import { LEVEL_NAMES, Panel, Segmented, TablePage, placeName } from '../../table/parts';
import { FullScreenButton, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { useFullscreen, useTvScreen } from '../../tv';
import { trackPlay, usePlayStart } from '../../plays';
import { CritterFace, RangRiotIcon } from './art';
import { KEY_HELP, TouchPad, buzz, gamepadInputs, keyboardInput, merge, useKeys } from './controls';
import { POWER_COLORS } from './draw';
import { riotSounds, setSoundOn, soundOn } from './sound';
import { useRiot, type Board, type Match } from './useRiot';

const NAME = 'Rang Riot';
const LEVELS: BotLevel[] = ['easy', 'medium', 'hard'];
const critterName = (slot: number) => CRITTERS[slot]!.name;
const seed = () => Math.floor(Math.random() * 2 ** 31);

export type ArenaPick = ArenaId | 'all';
export const ARENA_OPTIONS: { value: ArenaPick; label: string }[] = [{ value: 'all', label: 'Mix' }, ...ARENA_IDS.map((id) => ({ value: id, label: ARENAS[id].name }))];

const POWER_HELP: [PowerKind, string][] = [
  ['triple', 'three boomerangs at once'],
  ['giant', 'a big, wide boomerang'],
  ['seeker', 'a boomerang that curves toward someone'],
  ['sling', '5 quick pebbles (hold FIRE)'],
  ['bolt', '3 bolts that bounce off walls (and can hit you)'],
  ['trap', '2 bramble traps to drop behind you'],
  ['shield', 'takes one hit'],
  ['swift', 'runs faster for a while'],
];

// ---------- The front page ----------

export function RiotHome() {
  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_85%_0%,rgb(34_211_238/0.35),transparent_55%),linear-gradient(160deg,#0f4c5c,#13293d)] p-5 text-white sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <RangRiotIcon className="size-24 shrink-0 sm:size-40" />
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold tracking-[0.3em] text-[#ffc078] uppercase">Up to six critters, one boomerang each</p>
            <h1 className="font-heading text-5xl leading-none font-bold">Rang Riot</h1>
            <p className="max-w-lg text-white/85 sm:text-lg">
              A party brawl in big arenas full of portals, pits and crates. Throw your boomerang, catch it on the way back, and dodge everyone else’s. One hit and you’re out of the round; last critter standing scores.
            </p>
            <div className="flex gap-1.5 pt-1">
              {CRITTERS.map((_, i) => (
                <CritterFace key={i} slot={i} className="size-9 sm:size-11" />
              ))}
            </div>
          </div>
        </div>
      </section>
      <div className="grid gap-4 md:grid-cols-3">
        <Panel title="Play here" icon={<Gamepad2 className="text-primary size-5" />}>
          <p className="text-muted-foreground">On this screen: up to six players with two on the keyboard, game controllers or touch, and computer critters to fill in.</p>
          <ButtonLink href="/rangriot/play" size="lg">
            <Play /> Set up a match
          </ButtonLink>
        </Panel>
        <Panel title="Party mode" icon={<Tv className="text-primary size-5" />}>
          <p className="text-muted-foreground">Put the game on a TV or laptop everyone can see. Up to 6 people join with their phones as controllers; computer critters can fill in.</p>
          <OpenOnTv />
        </Panel>
        <Panel title="Join with your phone" icon={<Smartphone className="text-primary size-5" />}>
          <p className="text-muted-foreground">Type the code on the big screen. No sign-in needed.</p>
          <JoinGame />
        </Panel>
      </div>
      <HowToPlay />
      <Panel title="The arenas">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ARENA_IDS.map((id) => (
            <li key={id} className="flex flex-col gap-0.5">
              <span className="font-semibold">{ARENAS[id].name}</span>
              <span className="text-muted-foreground text-sm">{ARENAS[id].blurb}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </TablePage>
  );
}

function HowToPlay() {
  const items = [
    ['Run and aim', 'Drag the stick (or the keys, or a controller’s stick). You throw the way you face.'],
    ['Throw and catch', `Hold RANG to wind up (a full throw takes ${(CHARGE_TIME + TAP).toFixed(1)} seconds) and let go to throw. It comes back to you: catch it to throw again. Tap RANG while it’s out to call it back.`],
    ['Swipe and dash', 'Tap RANG to swipe up close: it hits, and knocks throws and shots away. DASH is a quick burst that hops over pits and traps.'],
    ['Last one standing', `One hit and you’re out of the round. Portals take you, throws and shots across. After ${SUDDEN_AFTER} seconds the floor falls in from the edges.`],
  ];
  return (
    <Panel title="How to play">
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([title, text], i) => (
          <li key={title} className="flex flex-col gap-1">
            <span className="text-primary flex items-center gap-2 font-semibold">
              <span className="bg-primary/15 flex size-7 items-center justify-center rounded-full text-sm">{i + 1}</span>
              {title}
            </span>
            <span className="text-muted-foreground text-sm">{text}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2 pt-2">
        <span className="font-semibold">Power-ups</span>
        <ul className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {POWER_HELP.map(([kind, text]) => (
            <li key={kind} className="flex items-start gap-2">
              <span className="mt-1 size-3 shrink-0 rounded-full" style={{ background: POWER_COLORS[kind] }} />
              <span>
                <span className="font-semibold">{POWER_NAMES[kind]}:</span> <span className="text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

function OpenOnTv() {
  const { user, loading, login } = useUser();
  const [busyOpen, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function open() {
    if (!user) return login();
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>('/api/rangriot/games', { method: 'POST' });
      navigate(`/rangriot/${code}/tv`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return login();
      setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t start party mode. Check your connection and try again.');
      setBusy(false);
    }
  }
  return (
    <>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button size="lg" onClick={open} disabled={busyOpen || loading}>
        {busyOpen ? <LoaderCircle className="animate-spin" /> : user || loading ? <Tv /> : <LogIn />}
        {user || loading ? 'Start party mode' : 'Sign in to start party mode'}
      </Button>
    </>
  );
}

function JoinGame() {
  const box = useCodeJoin('There’s no game with that code. Check the big screen.');
  return (
    <form onSubmit={box.join} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <CodeCells box={box} label="Game code" className="min-w-0 flex-1" />
        <Button type="submit" size="lg" className="h-14" disabled={box.busy || !box.ready || !!box.found}>
          {box.busy || box.found ? <LoaderCircle className="animate-spin" /> : 'Join'}
        </Button>
      </div>
      <CodeStatus box={box} />
    </form>
  );
}

// ---------- What every match screen shows ----------

export function Pips({ points, target, color }: { points: number; target: number; color: string }) {
  return (
    <span className="flex gap-0.5" aria-label={`${points} of ${target} points`}>
      {Array.from({ length: target }, (_, i) => (
        <span key={i} className="size-[0.55em] rounded-full border border-white/70" style={{ background: i < points ? color : 'transparent' }} />
      ))}
    </span>
  );
}

/** The critters along the top of the arena: who, their points, and whether they're still in. */
export function ScoreStrip({ board, names, slots, className }: { board: Board; names: string[]; slots: number[]; className?: string }) {
  return (
    <div className={cn('pointer-events-none flex flex-wrap justify-center gap-1', className)}>
      {board.critters.map((c, i) => {
        const look = CRITTERS[slots[i]!]!;
        return (
          <span key={i} className={cn('flex items-center gap-1.5 rounded-full bg-black/55 py-0.5 pr-2.5 pl-0.5 text-white', !c.alive && board.phase === 'fight' && 'opacity-45')}>
            <CritterFace slot={slots[i]!} className="size-[1.6em]" dim={!c.alive && board.phase === 'fight'} />
            <span className="max-w-[7em] truncate text-[0.8em] font-semibold">{names[i]}</span>
            <Pips points={board.scores[i]!} target={board.target} color={look.color} />
          </span>
        );
      })}
    </div>
  );
}

/** Round N and the countdown, who took the round, sudden death and power-ups picked up. */
export function Banners({ board, names }: { board: Board; names: string[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-white [text-shadow:0_2px_8px_rgb(0_0_0/0.6)]">
      {board.count !== null && (
        <>
          <span className="text-[1.1em] font-semibold">
            Round {board.round + 1} · {board.arena}
          </span>
          <span key={board.count} className="font-heading animate-in zoom-in-50 text-[4em] leading-none font-bold">
            {board.count}
          </span>
        </>
      )}
      {board.phase === 'roundEnd' && (
        <span className="font-heading animate-in zoom-in-75 rounded-2xl bg-black/45 px-5 py-2 text-center text-[2em] font-bold">
          {board.roundWinner === null ? 'Nobody takes this round' : `${names[board.roundWinner]} ${names[board.roundWinner] === 'You' ? 'take' : 'takes'} the round!`}
        </span>
      )}
      {board.sudden && <span className="absolute top-[12%] rounded-full bg-red-600/85 px-3 py-0.5 text-[0.9em] font-bold">The floor is falling!</span>}
      {board.picked && board.phase === 'fight' && (
        <span className="absolute bottom-[8%] rounded-full bg-black/60 px-3 py-0.5 text-[0.9em] font-semibold">
          {names[board.picked.who]}: {board.picked.name}
        </span>
      )}
    </div>
  );
}

/** Focused for Enter, without scrolling the page to it. */
function AgainButton({ onClick, label }: { onClick: () => void; label: string }) {
  const ref = useQuietFocus<HTMLButtonElement>();
  return (
    <Button ref={ref} size="lg" onClick={onClick}>
      <RotateCcw /> {label}
    </Button>
  );
}

export function Results({ board, names, slots, onAgain, again, extra }: { board: Board; names: string[]; slots: number[]; onAgain?: () => void; again?: string; extra?: ReactNode }) {
  const order = board.critters.map((_, i) => i).sort((a, b) => board.scores[b]! - board.scores[a]! || board.critters[b]!.kos - board.critters[a]!.kos);
  const champ = board.champ ?? order[0]!;
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]">
      <div className="bg-card text-card-foreground flex w-full max-w-sm flex-col gap-3 rounded-3xl border p-5 text-base shadow-xl">
        <p className="font-heading flex items-center gap-2 text-2xl font-bold">
          <Trophy className="size-6 text-amber-500" /> {names[champ]} {names[champ] === 'You' ? 'win!' : 'wins!'}
        </p>
        <ol className="flex flex-col gap-1.5">
          {order.map((i, place) => (
            <li key={i} className="flex items-center gap-2">
              <span className="text-muted-foreground w-10 text-sm">{placeName(place + 1)}</span>
              <CritterFace slot={slots[i]!} className="size-6" />
              <span className="flex-1 truncate font-semibold">{names[i]}</span>
              <span className="text-sm tabular-nums">
                {board.scores[i]} pt{board.scores[i] === 1 ? '' : 's'}
              </span>
              <span className="text-muted-foreground w-12 text-right text-sm">
                {board.critters[i]!.kos} KO{board.critters[i]!.kos === 1 ? '' : 's'}
              </span>
            </li>
          ))}
        </ol>
        {onAgain && <AgainButton onClick={onAgain} label={again ?? 'Again'} />}
        {extra}
      </div>
    </div>
  );
}

export function SoundButton({ className }: { className?: string }) {
  const [on, setOn] = useState(soundOn);
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      onClick={() => {
        setSoundOn(!on);
        setOn(!on);
      }}
      aria-label={on ? 'Turn sound off' : 'Turn sound on'}
    >
      {on ? <Volume2 /> : <VolumeX />}
    </Button>
  );
}

/** Sounds for a match on this screen (woken by the first tap or key). */
export function useMatchSounds() {
  const sounds = useMemo(() => riotSounds(), []);
  useEffect(() => {
    const wake = () => sounds.wake();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
      sounds.stop();
    };
  }, [sounds]);
  return sounds;
}

// ---------- Playing here ----------

const isTouch = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

/** Who plays a critter on this screen. */
type Player = { kind: 'main' } | { kind: 'keys2' } | { kind: 'pad'; pad: number };

interface Setup {
  arena: ArenaPick;
  target: number;
  bots: number;
  level: BotLevel;
}

const SETUP_KEY = 'games:rangriot:v1:setup';
function loadSetup(): Setup {
  const fallback: Setup = { arena: 'all', target: 5, bots: 3, level: 'medium' };
  try {
    const v = JSON.parse(localStorage.getItem(SETUP_KEY) ?? 'null') as Partial<Setup> | null;
    if (!v) return fallback;
    return {
      arena: v.arena === 'all' || ARENA_IDS.includes(v.arena as ArenaId) ? (v.arena as ArenaPick) : 'all',
      target: (TARGETS as readonly number[]).includes(v.target as number) ? (v.target as number) : 5,
      bots: typeof v.bots === 'number' && v.bots >= 0 && v.bots <= 5 ? Math.floor(v.bots) : 3,
      level: LEVELS.includes(v.level as BotLevel) ? (v.level as BotLevel) : 'medium',
    };
  } catch {
    return fallback;
  }
}

function playerLabel(p: Player, solo: boolean, touch: boolean) {
  if (p.kind === 'main') return solo ? (touch ? 'Touch or keyboard' : 'Keyboard') : 'Keyboard (left keys)';
  if (p.kind === 'keys2') return 'Keyboard (right keys)';
  return `Controller ${p.pad + 1}`;
}

export function RiotLocal() {
  const [setup, setSetupState] = useState(loadSetup);
  const setSetup = (s: Setup) => {
    setSetupState(s);
    try {
      localStorage.setItem(SETUP_KEY, JSON.stringify(s));
    } catch {
      // Not remembered, that's all.
    }
  };
  const [players, setPlayers] = useState<Player[]>([{ kind: 'main' }]);
  const [matchNo, setMatchNo] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [touchy] = useState(isTouch);
  const keys = useKeys();
  const touch = useRef<Input | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sounds = useMatchSounds();
  usePlayStart('rangriot', playing ? matchNo : null);

  const bots = Math.min(setup.bots, MAX_CRITTERS - players.length);
  const total = players.length + bots;
  const solo = !players.some((p) => p.kind === 'keys2');
  const names = useMemo(
    () => Array.from({ length: total }, (_, i) => (i < players.length ? (players.length === 1 ? 'You' : `P${i + 1}`) : critterName(i))),
    [total, players.length],
  );

  const match = useMemo<Match | null>(() => {
    if (!playing) return null;
    const s = newRiot({ players: total, target: setup.target, arenas: setup.arena, seed: seed() });
    return { s, brains: Array.from({ length: total }, (_, i) => (i < players.length ? null : newBrain(setup.level, seed()))) };
    // A new match each start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, matchNo]);

  const input = useCallback(
    (i: number): Input | null => {
      const p = players[i];
      if (!p) return null;
      const pads = gamepadInputs();
      const claimed = new Set(players.flatMap((q) => (q.kind === 'pad' ? [q.pad] : [])));
      if (p.kind === 'main') return merge(touch.current, keyboardInput(keys.current, solo ? 'both' : 'left'), claimed.has(0) ? null : pads[0]);
      if (p.kind === 'keys2') return keyboardInput(keys.current, 'right');
      return pads[p.pad] ?? null;
    },
    [players, keys, solo],
  );
  const onEvents = useCallback(
    (events: RiotEvent[]) => {
      sounds.play(events);
      for (const e of events) if (e.k === 'ko' && e.who < players.length && touchy) buzz([90, 40, 90]);
    },
    [sounds, players.length, touchy],
  );
  const focus = useMemo(() => players.map((_, i) => i), [players]);
  const board = useRiot(canvas, match, input, names, onEvents, focus);

  // In the setup: controllers join by pressing a button, the right-hand keys by pressing U.
  useEffect(() => {
    if (playing) return;
    const id = setInterval(() => {
      const pads = gamepadInputs();
      pads.forEach((p, k) => {
        if (!p || !(p.rang || p.dash || p.fire)) return;
        setPlayers((now) => (now.length >= MAX_CRITTERS || now.some((q) => q.kind === 'pad' && q.pad === k) || (k === 0 && now.length === 1) ? now : [...now, { kind: 'pad', pad: k }]));
      });
      if (keyboardInput(keys.current, 'right').rang && !keyboardInput(keys.current, 'left').rang)
        setPlayers((now) => (now.length >= MAX_CRITTERS || now.some((q) => q.kind === 'keys2') ? now : [...now, { kind: 'keys2' }]));
    }, 200);
    return () => clearInterval(id);
  }, [playing, keys]);

  // Enter starts from the setup, and again once a match is over.
  const start = useCallback(() => {
    if (total < 2) return;
    setMatchNo((n) => n + 1);
    setPlaying(true);
  }, [total]);
  useEffect(() => {
    if (playing && board?.phase !== 'over') return;
    let armed = false;
    const t = setTimeout(() => (armed = true), playing ? 900 : 0);
    const go = (e: KeyboardEvent) => {
      if (armed && e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) start();
    };
    window.addEventListener('keydown', go);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', go);
    };
  }, [playing, board?.phase, start]);

  const play = useFullScreenPlay({ touchDefault: true });
  const full = play.on;
  const slots = names.map((_, i) => i);
  const mainAmmo = !!board?.critters[0]?.ammo;

  if (!playing)
    return (
      <TablePage title={`${NAME} · set up a match`} back="/rangriot" backLabel={NAME}>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Panel title="Who’s playing" icon={<Gamepad2 className="text-primary size-5" />}>
            <ul className="grid gap-2 sm:grid-cols-2">
              {Array.from({ length: total }, (_, i) => {
                const p = players[i];
                return (
                  <li key={i} className="flex items-center gap-3 rounded-2xl border p-2" style={{ borderColor: CRITTERS[i]!.color }}>
                    <CritterFace slot={i} className="size-10" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{p ? `${names[i]} · ${critterName(i)}` : critterName(i)}</span>
                      <span className="text-muted-foreground block truncate text-sm">{p ? playerLabel(p, solo, touchy) : `Computer, ${LEVEL_NAMES[setup.level].toLowerCase()}`}</span>
                    </span>
                    {p && p.kind !== 'main' && (
                      <Button variant="ghost" size="icon" aria-label={`Take ${names[i]} out`} onClick={() => setPlayers((now) => now.filter((q) => q !== p))}>
                        <X />
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="text-muted-foreground flex flex-col gap-1.5 text-sm">
              <p>
                <Gamepad2 className="mr-1 inline size-4" /> More players: press any button on a game controller, or U on the keyboard for a second player on the right-hand keys.
              </p>
              {!players.some((p) => p.kind === 'keys2') && players.length < MAX_CRITTERS && (
                <Button variant="outline" className="self-start" onClick={() => setPlayers((now) => [...now, { kind: 'keys2' }])}>
                  <Keyboard /> Add a second keyboard player
                </Button>
              )}
            </div>
          </Panel>
          <Panel title="The match" icon={<Settings2 className="text-primary size-5" />}>
            <div className="flex flex-col gap-1.5">
              <Label>Computer critters</Label>
              <Segmented label="How many computer critters" value={bots} onChange={(n) => setSetup({ ...setup, bots: n })} options={Array.from({ length: MAX_CRITTERS - players.length + 1 }, (_, n) => ({ value: n, label: `${n}` }))} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Level</Label>
              <Segmented label="Level" value={setup.level} onChange={(level) => setSetup({ ...setup, level })} options={LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }))} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rangriot-arena">Arena</Label>
              <select
                id="rangriot-arena"
                className="border-input bg-background h-11 rounded-lg border px-3 text-base"
                value={setup.arena}
                onChange={(e) => setSetup({ ...setup, arena: e.target.value as ArenaPick })}
              >
                {ARENA_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value === 'all' ? 'Mix: a different arena each round' : o.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Points to win</Label>
              <Segmented label="Points to win" value={setup.target} onChange={(target) => setSetup({ ...setup, target })} options={TARGETS.map((t) => ({ value: t, label: `${t}` }))} />
            </div>
            <Button size="lg" onClick={start} disabled={total < 2}>
              <Play /> Start the match
            </Button>
            {total < 2 && <p className="text-muted-foreground text-sm">Add a computer critter or another player.</p>}
          </Panel>
        </div>
        <Panel title="Keys">
          <ul className="text-muted-foreground flex flex-col gap-1 text-sm">
            {solo ? (
              <li>
                <span className="text-foreground font-semibold">Keyboard:</span> {KEY_HELP.both}.
              </li>
            ) : (
              <>
                <li>
                  <span className="text-foreground font-semibold">Left keys:</span> {KEY_HELP.left}.
                </li>
                <li>
                  <span className="text-foreground font-semibold">Right keys:</span> {KEY_HELP.right}.
                </li>
              </>
            )}
            <li>
              <span className="text-foreground font-semibold">Controllers:</span> stick or d-pad to run, A or RT to throw (tap to swipe), B or LB to dash, X or Y to fire.
            </li>
            {touchy && (
              <li>
                <span className="text-foreground font-semibold">Touch:</span> drag the left side to run, hold RANG to throw and tap it to swipe, DASH and FIRE beside it.
              </li>
            )}
          </ul>
        </Panel>
      </TablePage>
    );

  return (
    <TablePage title={`${NAME} · on this screen`} back="/rangriot" backLabel={NAME} action={<FullScreenButton play={play} />}>
      <PlayFrame
        play={play}
        className={full ? undefined : 'gap-3'}
        bar={
          <>
            <FullScreenButton play={play} className="-ml-2 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-bold">{NAME}</span>
            <SoundButton />
          </>
        }
      >
        <div className={cn('relative w-full overflow-hidden rounded-3xl border shadow-sm', full ? 'min-h-0 flex-1' : 'aspect-[4/5] max-h-[72svh] sm:aspect-[16/10]')}>
          <canvas ref={canvas} className="absolute inset-0 block size-full touch-none" aria-label="The arena" role="img" />
          {board && (
            <>
              <ScoreStrip board={board} names={names} slots={slots} className="absolute inset-x-2 top-2 text-sm sm:text-base" />
              <Banners board={board} names={names} />
              {board.phase === 'over' && (
                <Results
                  board={board}
                  names={names}
                  slots={slots}
                  onAgain={start}
                  again="Play again"
                  extra={
                    <Button variant="outline" onClick={() => setPlaying(false)}>
                      <Settings2 /> Change the setup
                    </Button>
                  }
                />
              )}
            </>
          )}
        </div>
        {!full && (
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <span className="flex-1">{solo ? KEY_HELP.both : `Left: ${KEY_HELP.left}. Right: ${KEY_HELP.right}.`}</span>
            <SoundButton />
            <Button variant="outline" onClick={() => setPlaying(false)}>
              <Settings2 /> Setup
            </Button>
          </div>
        )}
        {touchy && board?.phase !== 'over' && <TouchPad className={cn('mx-auto w-full shrink-0', full ? 'h-36 max-w-2xl' : 'h-40')} compact onPage color={CRITTERS[0]!.color} ammo={mainAmmo} onChange={(i) => (touch.current = i)} />}
      </PlayFrame>
    </TablePage>
  );
}

// ---------- Party mode online ----------

function useRiotSocket(path: string | null, onMessage?: (m: ServerMessage) => void) {
  const [view, setView] = useState<RiotView | null>(null);
  const [gone, setGone] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const handler = useRef(onMessage);
  handler.current = onMessage;
  useEffect(() => {
    if (!path) return;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let failures = 0;
    const connect = () => {
      if (stopped || (socket.current && socket.current.readyState <= WebSocket.OPEN)) return;
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`);
      socket.current = ws;
      let opened = false;
      ws.onopen = () => {
        opened = true;
        failures = 0;
        setConnected(true);
        clearInterval(ping);
        ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 25_000);
      };
      ws.onmessage = (e: MessageEvent<string>) => {
        if (e.data === 'pong') return;
        const m = JSON.parse(e.data) as ServerMessage;
        if (m.t === 'view') {
          setView(m.view);
          setError(null);
        } else if (m.t === 'error') setError(m.message);
        else if (m.t === 'gone') {
          setGone(true);
          stopped = true;
          ws.close();
        }
        handler.current?.(m);
      };
      ws.onclose = () => {
        clearInterval(ping);
        if (socket.current === ws) socket.current = null;
        setConnected(false);
        if (stopped) return;
        failures++;
        if (!opened && failures === 2)
          void fetch(path).then(
            (r) => {
              if (r.status === 404 || r.status === 403 || r.status === 401) {
                setGone(true);
                stopped = true;
              }
            },
            () => {},
          );
        retry = setTimeout(connect, Math.min(10_000, 400 * 2 ** Math.min(failures, 5)));
      };
    };
    const onShow = () => document.visibilityState === 'visible' && connect();
    connect();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(ping);
      document.removeEventListener('visibilitychange', onShow);
      socket.current?.close();
      socket.current = null;
    };
  }, [path]);
  const send = useCallback((m: unknown) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  }, []);
  return { view, gone, connected, error, send };
}

function Missing({ code }: { code: string }) {
  return (
    <TablePage title={NAME} back="/rangriot" backLabel={NAME}>
      <Panel>
        <p className="text-lg font-semibold">There’s no game {code} (or it’s over a day old).</p>
        <p className="text-muted-foreground">Open a new one on the big screen, or check the code.</p>
        <ButtonLink href="/rangriot" size="lg" className="self-start">
          Back to Rang Riot
        </ButtonLink>
      </Panel>
    </TablePage>
  );
}

// ---------- The TV ----------

interface TvGame {
  match: Match;
  /** Each critter's slot. */
  slots: number[];
  /** Which match: a new number each start (`Show.match`). */
  id: number;
}

const idlePad = (): Input => ({ x: 0, y: 0, rang: false, dash: false, fire: false });

export function RiotTv({ code }: { code: string }) {
  useTvScreen();
  const { user, loading, login } = useUser();
  const pads = useRef<Input[]>(Array.from({ length: MAX_CRITTERS }, idlePad));
  const startRef = useRef<() => void>(() => {});
  const { view, gone, connected, send } = useRiotSocket(user ? `/api/rangriot/games/${code}/socket?as=tv` : null, (m) => {
    if (m.t === 'in') pads.current[m.slot] = { x: m.x, y: m.y, rang: m.r, dash: m.d, fire: m.f };
    if (m.t === 'start') startRef.current();
  });
  const [bots, setBots] = useState<BotLevel | null>('medium');
  const [arena, setArena] = useState<ArenaPick>('all');
  const [target, setTarget] = useState(5);
  const [game, setGame] = useState<TvGame | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fs = useFullscreen();
  const sounds = useMatchSounds();
  const slots = view?.slots ?? Array.from({ length: MAX_CRITTERS }, () => null);
  const nameOf = (slot: number) => slots[slot]?.name || critterName(slot);
  const names = game ? game.slots.map(nameOf) : [];

  // Who'd play if it started now: everyone with a phone, and computer critters in the rest.
  const lineup = slots.flatMap((s, i) => (s || bots ? [i] : []));
  const canStart = lineup.length >= 2 && slots.some((s) => s);

  const start = useCallback(() => {
    if (!canStart) return;
    const s = newRiot({ players: lineup.length, target, arenas: arena, seed: seed() });
    const brains = lineup.map((slot) => (slots[slot] ? null : newBrain(bots ?? 'medium', seed())));
    setGame({ match: { s, brains }, slots: lineup, id: Date.now() });
  }, [canStart, lineup, slots, bots, target, arena]);
  const board = useRiot(canvas, game?.match ?? null, (i) => (game ? pads.current[game.slots[i]!]! : null), names, sounds.play);
  startRef.current = () => {
    if (!game || board?.phase === 'over') start();
  };

  // A phone that joins (or leaves) mid-match takes over (or hands back) a computer critter.
  useEffect(() => {
    if (!game) return;
    game.slots.forEach((slot, i) => {
      const person = !!slots[slot];
      if (person) game.match.brains[i] = null;
      else if (!game.match.brains[i]) game.match.brains[i] = newBrain(bots ?? 'medium', i * 7919 + Date.now());
    });
  }, [game, slots, bots]);

  // Tell the phones what's going on.
  const show: Show = useMemo(() => {
    const critters: Show['critters'] = Array.from({ length: MAX_CRITTERS }, () => null);
    if (game && board) game.slots.forEach((slot, i) => (critters[slot] = { points: board.scores[i]!, alive: board.critters[i]!.alive, ammo: board.critters[i]!.ammo, bot: !slots[slot] }));
    const w = board ? (board.phase === 'over' ? board.champ : board.phase === 'roundEnd' ? board.roundWinner : null) : null;
    return { phase: game && board ? board.phase : 'lobby', critters, winner: game && w !== null ? game.slots[w]! : null, target, bots, match: game?.id ?? 0 };
  }, [game, board, slots, bots, target]);
  const showText = JSON.stringify(show);
  useEffect(() => {
    if (connected) send({ t: 'show', show: JSON.parse(showText) as Show });
  }, [showText, connected, send]);

  if (!loading && !user)
    return (
      <TablePage title={NAME} back="/rangriot" backLabel={NAME}>
        <Panel>
          <p>Sign in on this screen to show the game. It has to be the person who started it.</p>
          <Button size="lg" onClick={() => login()} className="self-start">
            <LogIn /> Sign in
          </Button>
        </Panel>
      </TablePage>
    );
  if (gone) return <Missing code={code} />;

  const joinUrl = location.host;
  return (
    <div className="relative flex h-svh flex-col overflow-hidden bg-[linear-gradient(160deg,#0f4c5c,#13293d)] text-white">
      <div className="flex items-center gap-3 px-[2vw] py-[1.2vh]">
        <RangRiotIcon className="size-[2.6em] rounded-xl" />
        <span className="font-heading text-[1.6em] font-bold">{NAME}</span>
        <span className="flex-1" />
        {!connected && (
          <span className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
            <WifiOff className="size-4" /> Reconnecting…
          </span>
        )}
        <span className="rounded-full bg-white/15 px-3 py-1 font-semibold">
          {joinUrl} · <span className="font-heading tracking-[0.2em]">{code}</span>
        </span>
        <SoundButton className="text-white hover:bg-white/10 hover:text-white" />
        {fs.can && (
          <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white" onClick={fs.toggle} aria-label={fs.on ? 'Leave full screen' : 'Full screen'}>
            {fs.on ? <Minimize /> : <Maximize />}
          </Button>
        )}
      </div>
      {game ? (
        <div className="relative mx-[2vw] mb-[2vh] min-h-0 flex-1 overflow-hidden rounded-[2em]">
          <canvas ref={canvas} className="absolute inset-0 block size-full" role="img" aria-label="The arena" />
          {board && (
            <>
              <ScoreStrip board={board} names={names} slots={game.slots} className="absolute inset-x-3 top-3 text-[1.1em]" />
              <Banners board={board} names={names} />
              {board.phase === 'over' && (
                <Results
                  board={board}
                  names={names}
                  slots={game.slots}
                  onAgain={start}
                  again="Again (or press Start on a phone)"
                  extra={
                    <Button variant="outline" onClick={() => setGame(null)}>
                      Back to the lobby
                    </Button>
                  }
                />
              )}
            </>
          )}
        </div>
      ) : (
        <TvLobby
          code={code}
          joinUrl={joinUrl}
          view={view}
          bots={bots}
          setBots={setBots}
          arena={arena}
          setArena={setArena}
          target={target}
          setTarget={setTarget}
          canStart={canStart}
          onStart={start}
          nameOf={nameOf}
        />
      )}
    </div>
  );
}

function TvLobby(props: {
  code: string;
  joinUrl: string;
  view: RiotView | null;
  bots: BotLevel | null;
  setBots: (b: BotLevel | null) => void;
  arena: ArenaPick;
  setArena: (a: ArenaPick) => void;
  target: number;
  setTarget: (t: number) => void;
  canStart: boolean;
  onStart: () => void;
  nameOf: (slot: number) => string;
}) {
  const { code, joinUrl, view, bots, setBots, arena, setArena, target, setTarget, canStart, onStart, nameOf } = props;
  const slots = view?.slots ?? Array.from({ length: MAX_CRITTERS }, () => null);
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[2.5vh] px-[4vw] pb-[4vh]">
      <div className="text-center">
        <p className="text-[1.3em] font-semibold text-white/80">On your phone, go to</p>
        <p className="font-heading text-[2.4em] font-bold">{joinUrl}</p>
        <p className="text-[1.3em] font-semibold text-white/80">and type the code</p>
        <p className="font-heading text-[6em] leading-none font-bold tracking-[0.25em] text-[#ffc078]">{code}</p>
      </div>
      <div className="grid w-full max-w-[72em] grid-cols-3 gap-[1.2vw] lg:grid-cols-6">
        {slots.map((s, i) => (
          <div key={i} className="flex flex-col items-center gap-1 rounded-[1.5em] border-4 bg-white/10 p-[0.8em] text-center" style={{ borderColor: s || bots ? CRITTERS[i]!.color : 'transparent' }}>
            <CritterFace slot={i} className="size-[3em]" dim={!s && !bots} />
            <span className="font-heading text-[1.2em] font-bold">{s ? nameOf(i) : bots ? `Computer ${critterName(i)}` : 'Open'}</span>
            <span className="text-[0.9em] text-white/75">{s ? (s.online ? 'Ready' : 'Phone away') : bots ? `${LEVEL_NAMES[bots]}, until someone joins` : 'Join with a phone'}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-center gap-[1.5vw] text-slate-900">
        <div className="flex flex-col gap-1.5 rounded-2xl bg-white/90 p-3">
          <Label>Computer critters in empty spots</Label>
          <Segmented label="Computer critters" value={bots ?? 'off'} onChange={(v) => setBots(v === 'off' ? null : v)} options={[{ value: 'off' as const, label: 'Off' }, ...LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }))]} />
        </div>
        <div className="flex flex-col gap-1.5 rounded-2xl bg-white/90 p-3">
          <Label htmlFor="rangriot-tv-arena">Arena</Label>
          <select id="rangriot-tv-arena" className="h-10 rounded-lg border px-3 text-base" value={arena} onChange={(e) => setArena(e.target.value as ArenaPick)}>
            {ARENA_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value === 'all' ? 'Mix: a new one each round' : o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5 rounded-2xl bg-white/90 p-3">
          <Label>Points to win</Label>
          <Segmented label="Points to win" value={target} onChange={setTarget} options={TARGETS.map((t) => ({ value: t, label: `${t}` }))} />
        </div>
        <Button size="lg" className="h-16 px-10 text-xl" onClick={onStart} disabled={!canStart}>
          <Play /> Start the match
        </Button>
      </div>
      <p className="text-white/80">{canStart ? 'Anyone can press Start on their phone too.' : view?.slots.some((s) => s) ? 'Turn on computer critters or wait for a second phone.' : 'Waiting for the first phone…'}</p>
    </div>
  );
}

// ---------- A phone as a controller ----------

const PAD_KEY = 'games:rangriot:v1:pad';
function padId(): string {
  try {
    const old = localStorage.getItem(PAD_KEY);
    if (old && /^[a-zA-Z0-9]{16,40}$/.test(old)) return old;
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const id = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => chars[b % chars.length]).join('');
    localStorage.setItem(PAD_KEY, id);
    return id;
  } catch {
    return Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  }
}

export function RiotPad({ code }: { code: string }) {
  const [id] = useState(padId);
  const { view, gone, connected, error, send } = useRiotSocket(`/api/rangriot/games/${code}/socket?pad=${id}`);
  const last = useRef({ at: 0, input: idlePad(), timer: undefined as ReturnType<typeof setTimeout> | undefined });
  const you = view?.you ?? null;
  const show = view?.show ?? NO_SHOW;
  const mine = you !== null ? show.critters[you] : null;

  // Controls go at most 30 times a second, but a button change goes at once; the latest always gets there.
  const onInput = useCallback(
    (i: Input) => {
      const l = last.current;
      const buttons = l.input.rang !== i.rang || l.input.dash !== i.dash || l.input.fire !== i.fire;
      l.input = i;
      const now = performance.now();
      const go = () => {
        l.at = performance.now();
        send({ t: 'in', x: l.input.x, y: l.input.y, r: l.input.rang, d: l.input.dash, f: l.input.fire });
      };
      clearTimeout(l.timer);
      if (now - l.at >= 33 || buttons) go();
      else l.timer = setTimeout(go, 33 - (now - l.at));
    },
    [send],
  );
  // A go for this phone's person in each match their critter is in, the TV's number for it as
  // the key: Again is a new match; a reconnect or reload isn't. The TV itself never counts.
  const inMatch = !!mine && !mine.bot && show.phase !== 'lobby' && show.phase !== 'over' && show.match > 0;
  useEffect(() => {
    if (inMatch) trackPlay('rangriot', `${code}:${show.match}`);
  }, [inMatch, code, show.match]);
  // Buzz when your critter gets knocked out.
  const wasIn = useRef(true);
  useEffect(() => {
    if (mine && show.phase === 'fight' && wasIn.current && !mine.alive) buzz([120, 60, 120]);
    wasIn.current = !!mine?.alive;
  }, [mine, show.phase]);

  if (gone) return <Missing code={code} />;
  if (!view)
    return (
      <div className="flex h-svh items-center justify-center gap-2 text-lg">
        <LoaderCircle className="animate-spin" /> Joining {code}…
      </div>
    );
  if (you === null)
    return (
      <TablePage title={`${NAME} · ${code}`} back="/rangriot" backLabel={NAME}>
        <Panel>
          <p className="text-lg font-semibold">This game is full: six critters already.</p>
          <p className="text-muted-foreground">When someone leaves, you can take their spot.</p>
          <Button size="lg" onClick={() => send({ t: 'join' })} className="self-start">
            Try again
          </Button>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </Panel>
      </TablePage>
    );

  const look = CRITTERS[you]!;
  const name = view.slots[you]?.name || critterName(you);
  const status =
    show.phase === 'lobby'
      ? view.tv
        ? 'You’re in! Start when everyone’s ready.'
        : 'Waiting for the big screen…'
      : show.phase === 'countdown'
        ? 'Get ready…'
        : show.phase === 'over'
          ? show.winner === you
            ? 'You won the match!'
            : 'That match is over.'
          : show.phase === 'roundEnd'
            ? show.winner === you
              ? 'You took the round!'
              : 'Next round coming…'
            : mine
              ? mine.alive
                ? 'Go get them!'
                : 'You’re out this round. Watch the big screen.'
              : 'Joining at the next match.';
  return (
    <div className="flex h-svh touch-none flex-col gap-3 overflow-hidden overscroll-none px-[max(0.75rem,env(safe-area-inset-left))] pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] text-white select-none [-webkit-touch-callout:none]" style={{ background: `linear-gradient(160deg, ${look.color}, #13293d)` }}>
      <div className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white">
          <CritterFace slot={you} className="size-10" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="font-heading block truncate text-xl font-bold">{name}</span>
          <span className="block text-sm text-white/85">
            {look.name} · {status}
          </span>
        </span>
        {mine && show.phase !== 'lobby' && (
          <span className="flex flex-col items-end gap-1 text-lg">
            <Pips points={mine.points} target={show.target} color="#ffffff" />
            {mine.ammo && <span className="rounded-full bg-black/30 px-2 text-xs font-semibold">{POWER_NAMES[mine.ammo]}</span>}
          </span>
        )}
        {!connected && <WifiOff className="size-5" aria-label="Reconnecting" />}
      </div>
      {show.phase === 'lobby' || show.phase === 'over' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <Button size="lg" className="h-20 w-full max-w-xs bg-white text-2xl text-slate-900 hover:bg-white/90" onClick={() => send({ t: 'start' })} disabled={!view.tv}>
            <Play /> {show.phase === 'over' ? 'Again!' : 'Start the match'}
          </Button>
          <p className="max-w-xs text-center text-white/85">Drag the left side to run and aim. Hold RANG to throw, tap it to swipe. DASH hops over pits. FIRE shoots a power-up. Watch the big screen!</p>
          <Button
            variant="ghost"
            className="text-white hover:bg-white/10 hover:text-white"
            onClick={() => {
              send({ t: 'leave' });
              navigate('/rangriot');
            }}
          >
            <LogOut /> Leave the game
          </Button>
        </div>
      ) : (
        <TouchPad className="min-h-0 flex-1" color={look.color} ammo={!!mine?.ammo} onChange={onInput} />
      )}
    </div>
  );
}

