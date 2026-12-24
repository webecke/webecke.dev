/**
 * Rang Riot's pages (they load lazily):
 *
 * - /rangriot              the front page: play here, or start a party with Rang Riot
 *                          picked (party mode: a Webecke Party room on a TV, phones as
 *                          controllers; its screens are RiotParty.tsx)
 * - /rangriot/play         a match on this screen: who's playing (keyboards, controllers,
 *                          touch, computer critters), the arena and the points, then the match
 *
 * The screen running a match steps the rules (shared/rangriot/) and draws them. The match
 * screen's parts here (the score strip, banners, results, sound) are the party's too.
 */
import { Alert, AlertDescription, Button, ButtonLink, Label, cn } from '@webecke/ui';
import { Gamepad2, Keyboard, LoaderCircle, LogIn, Play, RotateCcw, Settings2, Trophy, Tv, Volume2, VolumeX, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ARENAS, ARENA_IDS, type ArenaId } from '../../../shared/rangriot/maps';
import { newBrain } from '../../../shared/rangriot/bots';
import { CHARGE_TIME, MAX_CRITTERS, TAP, POWER_NAMES, SUDDEN_AFTER, TARGETS, newRiot, type BotLevel, type Input, type PowerKind, type RiotEvent } from '../../../shared/rangriot/rules';
import { CRITTERS } from '../../../shared/rangriot/online';
import { useOpenParty } from '../../party/open';
import { LEVEL_NAMES, Panel, Segmented, TablePage, placeName } from '../../table/parts';
import { FullScreenButton, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { usePlayStart } from '../../plays';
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
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Play here" icon={<Gamepad2 className="text-primary size-5" />}>
          <p className="text-muted-foreground">On this screen: up to six players with two on the keyboard, game controllers or touch, and computer critters to fill in.</p>
          <ButtonLink href="/rangriot/play" size="lg">
            <Play /> Set up a match
          </ButtonLink>
        </Panel>
        <Panel title="Party mode" icon={<Tv className="text-primary size-5" />}>
          <p className="text-muted-foreground">
            Start a party with Rang Riot picked and put it on a TV or laptop everyone can see. Up to 6 people join on their phones at {location.host} with the party’s code, and
            their phones are the controllers; computer critters can fill in.
          </p>
          <StartParty />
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

/** Party mode is a Webecke Party room with Rang Riot picked: the TV runs the match, phones are the controllers. */
function StartParty() {
  const { open, busy, error, signedIn, loading } = useOpenParty('rangriot');
  return (
    <>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button size="lg" onClick={open} disabled={busy || loading}>
        {busy ? <LoaderCircle className="animate-spin" /> : signedIn || loading ? <Tv /> : <LogIn />}
        {signedIn || loading ? 'Start a party' : 'Sign in to start a party'}
      </Button>
    </>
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
