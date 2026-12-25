/**
 * Goat Royale's pages (they load lazily):
 *
 * - /royale                        the front page: start a party with Goat Royale picked,
 *                                  or play here against computer goats
 * - /royale/play/<foes>/<level>    a brawl on this screen against 1 to 3 computer goats
 *
 * Party mode is a Webecke Party room (src/party/) with Goat Royale picked: the lead TV
 * runs the brawl, and its party screens are RoyaleParty.tsx. Old links to party mode's
 * own pages (/royale/<CODE>, /royale/<CODE>/tv) forward (src/components/CodeForward.tsx).
 */
import { Alert, AlertDescription, Button, ButtonLink, Label, cn } from '@webecke/ui';
import { Bot, Gamepad2, Heart, LoaderCircle, LogIn, Play, RotateCcw, Trophy, Tv } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CHARGE_TIME, LIVES, newBrain, newRoyale, type BotLevel, type Input, type RoyaleEvent } from '../../../shared/royale';
import { GOAT_LOOKS } from '../../../shared/royale-online';
import { useOpenParty } from '../../party/open';
import { LEVEL_NAMES, Panel, Segmented, TablePage, placeName } from '../../table/parts';
import { Fit, FullScreenButton, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { RoyaleIcon } from './art';
import { TouchPad, buzz, either, gamepadInputs, keyboardInput, useKeys } from './controls';
import { useBrawl, type Board, type Brawl } from './useBrawl';
import { usePlayStart } from '../../plays';

const NAME = 'Goat Royale';
const LEVELS: BotLevel[] = ['easy', 'medium', 'hard'];

// ---------- The front page ----------

export function RoyaleHome() {
  const [foes, setFoes] = useState(3);
  const [level, setLevel] = useState<BotLevel>('medium');
  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_80%_0%,rgb(255_255_255/0.6),transparent_55%),linear-gradient(180deg,#8ecdf5,#d7f0ff)] p-5 text-slate-900 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <RoyaleIcon className="size-24 shrink-0 sm:size-40" />
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold tracking-[0.3em] text-[#c2410c] uppercase">Four goats, one island</p>
            <h1 className="font-heading text-5xl leading-none font-bold">Goat Royale</h1>
            <p className="max-w-lg text-slate-700 sm:text-lg">
              A brawl on a floating island, live. Put the game on a TV and use your phones as controllers, or play right here. Ram the others off the edge; the last goat standing
              wins.
            </p>
          </div>
        </div>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Party mode" icon={<Tv className="text-primary size-5" />}>
          <p className="text-muted-foreground">
            Start a party with Goat Royale picked and put it on a TV or laptop everyone can see. Up to 4 people join on their phones at {location.host} with the party’s code; their
            phones are the controllers, and computer goats can fill in.
          </p>
          <StartParty />
        </Panel>
        <Panel title="Play here" icon={<Bot className="text-primary size-5" />}>
          <div className="flex flex-col gap-1.5">
            <Label>Computer goats</Label>
            <Segmented label="How many computer goats" value={foes} onChange={setFoes} options={[1, 2, 3].map((n) => ({ value: n, label: `${n}` }))} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Level</Label>
            <Segmented label="Level" value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }))} />
          </div>
          <ButtonLink href={`/royale/play/${foes}/${level}`} size="lg">
            <Play /> Start
          </ButtonLink>
          <p className="text-muted-foreground text-sm">
            Touch controls on a phone; WASD or the arrows and Space on a keyboard. Game controllers work too: more controllers, more players.
          </p>
        </Panel>
      </div>
      <HowToPlay />
    </TablePage>
  );
}

function HowToPlay() {
  const items = [
    ['Run', 'Drag the stick (or WASD, the arrows, a controller’s stick) to run around the island.'],
    ['Wind up', `Hold BUTT to wind up: your goat slows right down. A full wind-up takes ${CHARGE_TIME} seconds and hits hardest.`],
    ['Charge', 'Let go to charge the way you face. Ram a goat and it flies; the dizzier it is (the % over its head), the further.'],
    ['Last goat standing', `Fall off and you lose one of ${LIVES} lives. The island crumbles as it goes on. Golden clover makes you big and heavy for a bit.`],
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
    </Panel>
  );
}

/** Opens a Webecke Party room with Goat Royale picked; you're its host. Signed out, it signs you in first. */
function StartParty() {
  const { open, busy, error, signedIn, loading } = useOpenParty('royale');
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
      <p className="text-muted-foreground text-sm">On the TV: go to {location.host}, type the code and tap This screen is the TV.</p>
    </>
  );
}

// ---------- Scoreboard ----------

export function Hearts({ lives, className }: { lives: number; className?: string }) {
  return (
    <span className={cn('flex gap-0.5', className)} aria-label={`${lives} ${lives === 1 ? 'life' : 'lives'} left`}>
      {Array.from({ length: LIVES }, (_, i) => (
        <Heart key={i} className={cn('size-[1em]', i < lives ? 'fill-current text-rose-500' : 'text-current opacity-30')} aria-hidden />
      ))}
    </span>
  );
}

export function GoatChip({ slot, name, lives, daze, out, sub }: { slot: number; name: string; lives: number; daze: number; out: boolean; sub?: ReactNode }) {
  const look = GOAT_LOOKS[slot]!;
  return (
    <div
      className={cn('flex min-w-0 items-center gap-2 rounded-2xl border-2 bg-white/85 px-3 py-1.5 text-slate-900 shadow-sm', out && 'opacity-50 grayscale')}
      style={{ borderColor: look.color }}
    >
      <span className="size-3 shrink-0 rounded-full" style={{ background: look.color }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.95em] font-bold">{name}</span>
        {sub && <span className="block truncate text-[0.75em] text-slate-600">{sub}</span>}
      </span>
      <span className="font-heading text-[1.1em] font-bold tabular-nums">{out ? 'Out' : `${daze}%`}</span>
      <Hearts lives={lives} className="text-[0.9em]" />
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

export function Clock({ secs }: { secs: number }) {
  return (
    <span className="font-heading rounded-full bg-white/85 px-3 py-1 text-[1.1em] font-bold text-slate-900 tabular-nums shadow-sm">
      {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
    </span>
  );
}

export function Results({
  board,
  names,
  slots,
  onAgain,
  again,
  extra,
}: {
  board: Board;
  names: string[];
  slots: number[];
  onAgain?: () => void;
  again?: string;
  extra?: ReactNode;
}) {
  const order = board.goats.map((_, i) => i).sort((a, b) => board.places![a]! - board.places![b]!);
  const winner = order[0]!;
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div className="bg-card text-card-foreground flex w-full max-w-sm flex-col gap-3 rounded-3xl border p-5 shadow-xl">
        <p className="font-heading flex items-center gap-2 text-2xl font-bold">
          <Trophy className="size-6 text-amber-500" /> {names[winner]} {names[winner] === 'You' ? 'win!' : 'wins!'}
        </p>
        <ol className="flex flex-col gap-1.5">
          {order.map((i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="text-muted-foreground w-10 text-sm">{placeName(board.places![i]!)}</span>
              <span className="size-3 rounded-full" style={{ background: GOAT_LOOKS[slots[i]!]!.color }} />
              <span className="flex-1 truncate font-semibold">{names[i]}</span>
              <span className="text-muted-foreground text-sm">
                {board.goats[i]!.kos} KO{board.goats[i]!.kos === 1 ? '' : 's'}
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

// ---------- Playing here ----------

const isTouch = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

export function RoyaleLocal({ foes, level }: { foes: number; level: BotLevel }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const keys = useKeys();
  const touch = useRef<Input | null>(null);
  const [round, setRound] = useState(0);
  // A go for each brawl here: the first, and each Again. Extra controllers share the screen: one go.
  usePlayStart('royale', round);
  // Extra game controllers that pressed a button take over a computer goat (slots 1 up).
  const [players, setPlayers] = useState<number[]>([]);
  const goats = 1 + foes;
  const brawl = useMemo<Brawl>(() => {
    const s = newRoyale(goats, Math.floor(Math.random() * 2 ** 31));
    return { s, brains: Array.from({ length: goats }, (_, i) => (i === 0 ? null : newBrain(level, Math.floor(Math.random() * 2 ** 31)))) };
    // A new round makes a new brawl.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goats, level, round]);
  useEffect(() => {
    // Controllers already playing keep their goats in a new round.
    players.forEach((_, k) => (brawl.brains[k + 1] = null));
  }, [brawl, players]);
  const names = Array.from({ length: goats }, (_, i) => (i === 0 ? 'You' : players[i - 1] !== undefined ? `Player ${i + 1}` : GOAT_LOOKS[i]!.name));
  const input = useCallback(
    (i: number): Input | null => {
      const pads = gamepadInputs();
      if (i === 0) return either(touch.current, keyboardInput(keys.current), pads[0]);
      const pad = players[i - 1];
      return pad !== undefined ? (pads[pad] ?? null) : null;
    },
    [keys, players],
  );
  // Look for more controllers pressing a button.
  useEffect(() => {
    const id = setInterval(() => {
      const pads = gamepadInputs();
      pads.forEach((p, k) => {
        if (k === 0 || !p?.b || players.includes(k)) return;
        setPlayers((now) => (now.includes(k) || now.length >= foes ? now : [...now, k]));
      });
    }, 300);
    return () => clearInterval(id);
  }, [players, foes]);
  const onEvents = useCallback((events: RoyaleEvent[]) => {
    for (const e of events) {
      if (e.k === 'hit' && e.goat === 0) buzz(e.force > 250 ? 60 : 25);
      if (e.k === 'fall' && e.goat === 0) buzz([80, 40, 80]);
    }
  }, []);
  const board = useBrawl(canvas, brawl, input, names, onEvents);
  const [touchy] = useState(isTouch);
  // Enter or Space starts the next round once this one's over.
  useEffect(() => {
    if (board?.phase !== 'over') return;
    const t = setTimeout(() => {
      const again = (e: KeyboardEvent) => (e.code === 'Enter' || e.code === 'Space') && setRound((r) => r + 1);
      window.addEventListener('keydown', again, { once: true });
    }, 800);
    return () => clearTimeout(t);
  }, [board?.phase]);

  // On a phone it fills the screen from the start, so the island, the goats and the stick all fit.
  const play = useFullScreenPlay({ touchDefault: true });
  const full = play.on;

  return (
    <TablePage title={`${NAME} · against the computer`} back="/royale" backLabel={NAME} action={<FullScreenButton play={play} />}>
      <PlayFrame
        play={play}
        className={full ? undefined : 'gap-4'}
        bar={
          <>
            <FullScreenButton play={play} className="-ml-2 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-bold">{NAME}</span>
          </>
        }
      >
        <div className={full ? 'mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col gap-2' : 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]'}>
          <Fit ratio={1} reserve="12rem" className="overflow-hidden rounded-3xl border shadow-sm">
            <canvas ref={canvas} className="block size-full touch-none" aria-label="The island" role="img" />
            {board && (
              <div className="pointer-events-none absolute top-2 right-2">
                <Clock secs={board.timeLeft} />
              </div>
            )}
            {board?.phase === 'over' && board.places && <Results board={board} names={names} slots={names.map((_, i) => i)} onAgain={() => setRound((r) => r + 1)} />}
          </Fit>
          <div className={full ? 'order-first grid grid-cols-2 gap-1.5 text-sm' : 'flex flex-col gap-2'}>
            {board?.goats.map((g, i) => (
              <GoatChip
                key={i}
                slot={i}
                name={names[i]!}
                lives={g.lives}
                daze={g.daze}
                out={g.out}
                sub={!full && i > 0 && players[i - 1] === undefined ? `${LEVEL_NAMES[level]} computer` : undefined}
              />
            ))}
            {!touchy && (
              <p className={cn('text-muted-foreground text-sm', full ? 'col-span-2' : 'mt-2')}>
                <Gamepad2 className="mr-1 inline size-4" /> WASD or arrows to run, Space to wind up and charge.
                {full ? '' : ' Another game controller? Press A on it to take over a computer goat.'}
              </p>
            )}
          </div>
        </div>
        {touchy && board?.phase !== 'over' && (
          <TouchPad className={cn('mx-auto w-full shrink-0', full ? 'h-40 max-w-xl' : 'h-44')} compact onPage color={GOAT_LOOKS[0]!.color} onChange={(i) => (touch.current = i)} />
        )}
      </PlayFrame>
    </TablePage>
  );
}
