/**
 * Goat Royale's pages (they load lazily):
 *
 * - /royale                        the front page: party mode on a TV, join one with a
 *                                  phone, or play here against computer goats
 * - /royale/<CODE>/tv              party mode on a big screen: the lobby, then the brawl
 * - /royale/<CODE>                 a phone as a controller in that game
 * - /royale/play/<foes>/<level>    a brawl on this screen against 1 to 3 computer goats
 *
 * The TV runs the brawl (shared/royale.ts) and draws it; phones only send their stick and
 * button, through the venue (worker/royale/).
 */
import { Alert, AlertDescription, Button, ButtonLink, Label, cn } from '@webecke/ui';
import { useUser } from '@webecke/sdk/react';
import { Bot, Gamepad2, Heart, LoaderCircle, LogIn, LogOut, Maximize, Minimize, Play, RotateCcw, Smartphone, Trophy, Tv, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CHARGE_TIME, LIVES, MAX_GOATS, newBrain, newRoyale, type BotLevel, type Input, type RoyaleEvent, type RoyaleState } from '../../../shared/royale';
import { GOAT_LOOKS, NO_SHOW, type RoyaleView, type ServerMessage, type Show } from '../../../shared/royale-online';
import { ApiError, api } from '../../api';
import { CodeCells, CodeStatus, useCodeJoin } from '../../components/CodeJoin';
import { navigate } from '../../router';
import { LEVEL_NAMES, Panel, Segmented, TablePage, placeName } from '../../table/parts';
import { Fit, FullScreenButton, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { useFullscreen, useTvScreen } from '../../tv';
import { RoyaleIcon } from './art';
import { TouchPad, buzz, either, gamepadInputs, keyboardInput, useKeys } from './controls';
import { useBrawl, type Board, type Brawl } from './useBrawl';
import { trackPlay, usePlayStart } from '../../plays';

const NAME = 'Goat Royale';
const LEVELS: BotLevel[] = ['easy', 'medium', 'hard'];
const goatName = (slot: number) => `${GOAT_LOOKS[slot]!.name} goat`;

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
              A brawl on a floating island, live. Put the game on a TV and use your phones as controllers, or play right here. Ram the others off the edge; the last goat standing wins.
            </p>
          </div>
        </div>
      </section>
      <div className="grid gap-4 md:grid-cols-3">
        <Panel title="Party mode" icon={<Tv className="text-primary size-5" />}>
          <p className="text-muted-foreground">Put the game on a TV or laptop everyone can see. Up to 4 people join with their phones as controllers; computer goats can fill in.</p>
          <OpenOnTv />
        </Panel>
        <Panel title="Join with your phone" icon={<Smartphone className="text-primary size-5" />}>
          <p className="text-muted-foreground">Type the code on the big screen. No sign-in needed.</p>
          <JoinGame />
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
          <p className="text-muted-foreground text-sm">Touch controls on a phone; WASD or the arrows and Space on a keyboard. Game controllers work too: more controllers, more players.</p>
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

function OpenOnTv() {
  const { user, loading, login } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function open() {
    if (!user) return login();
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>('/api/royale/games', { method: 'POST' });
      navigate(`/royale/${code}/tv`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return login();
      setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t start party mode. Check your connection and try again.');
      setBusy(false);
    }
  }
  return (
    <>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <Button size="lg" onClick={open} disabled={busy || loading}>
        {busy ? <LoaderCircle className="animate-spin" /> : user || loading ? <Tv /> : <LogIn />}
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
    <div className={cn('flex min-w-0 items-center gap-2 rounded-2xl border-2 bg-white/85 px-3 py-1.5 text-slate-900 shadow-sm', out && 'opacity-50 grayscale')} style={{ borderColor: look.color }}>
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

export function Results({ board, names, slots, onAgain, again, extra }: { board: Board; names: string[]; slots: number[]; onAgain?: () => void; again?: string; extra?: ReactNode }) {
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
        {onAgain && (
          <AgainButton onClick={onAgain} label={again ?? 'Again'} />
        )}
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
              <GoatChip key={i} slot={i} name={names[i]!} lives={g.lives} daze={g.daze} out={g.out} sub={!full && i > 0 && players[i - 1] === undefined ? `${LEVEL_NAMES[level]} computer` : undefined} />
            ))}
            {!touchy && (
              <p className={cn('text-muted-foreground text-sm', full ? 'col-span-2' : 'mt-2')}>
                <Gamepad2 className="mr-1 inline size-4" /> WASD or arrows to run, Space to wind up and charge.{full ? '' : ' Another game controller? Press A on it to take over a computer goat.'}
              </p>
            )}
          </div>
        </div>
        {touchy && board?.phase !== 'over' && <TouchPad className={cn('mx-auto w-full shrink-0', full ? 'h-40 max-w-xl' : 'h-44')} compact onPage color={GOAT_LOOKS[0]!.color} onChange={(i) => (touch.current = i)} />}
      </PlayFrame>
    </TablePage>
  );
}

// ---------- Party mode online ----------

function useRoyaleSocket(path: string | null, onMessage?: (m: ServerMessage) => void) {
  const [view, setView] = useState<RoyaleView | null>(null);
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
    <TablePage title={NAME} back="/royale" backLabel={NAME}>
      <Panel>
        <p className="text-lg font-semibold">There’s no game {code} (or it’s over a day old).</p>
        <p className="text-muted-foreground">Open a new one on the big screen, or check the code.</p>
        <ButtonLink href="/royale" size="lg" className="self-start">
          Back to Goat Royale
        </ButtonLink>
      </Panel>
    </TablePage>
  );
}

// ---------- The TV ----------

interface TvGame {
  brawl: Brawl;
  /** Each goat's slot. */
  slots: number[];
  /** Which brawl: a new number each start (`Show.brawl`). */
  id: number;
}

export function RoyaleTv({ code }: { code: string }) {
  useTvScreen();
  const { user, loading, login } = useUser();
  const pads = useRef<Input[]>(Array.from({ length: MAX_GOATS }, () => ({ x: 0, y: 0, b: false })));
  const startRef = useRef<() => void>(() => {});
  const { view, gone, connected, send } = useRoyaleSocket(user ? `/api/royale/games/${code}/socket?as=tv` : null, (m) => {
    if (m.t === 'in') pads.current[m.slot] = { x: m.x, y: m.y, b: m.b };
    if (m.t === 'start') startRef.current();
  });
  const [bots, setBots] = useState<BotLevel | null>('medium');
  const [game, setGame] = useState<TvGame | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fs = useFullscreen();
  const slots = view?.slots ?? [null, null, null, null];
  // A computer goat goes by its color (the board says it's a computer).
  const nameOf = (slot: number) => slots[slot]?.name || (slots[slot] ? goatName(slot) : GOAT_LOOKS[slot]!.name);
  const names = game ? game.slots.map(nameOf) : [];

  // Who'd play if it started now: everyone with a phone, and computer goats in the rest.
  const lineup = slots.flatMap((s, i) => (s || bots ? [i] : []));
  const canStart = lineup.length >= 2 && slots.some((s) => s);

  const start = useCallback(() => {
    if (!canStart) return;
    const s: RoyaleState = newRoyale(lineup.length, Math.floor(Math.random() * 2 ** 31));
    const brains = lineup.map((slot) => (slots[slot] ? null : newBrain(bots ?? 'medium', Math.floor(Math.random() * 2 ** 31))));
    setGame({ brawl: { s, brains }, slots: lineup, id: Date.now() });
  }, [canStart, lineup, slots, bots]);
  const board = useBrawl(canvas, game?.brawl ?? null, (i) => (game ? pads.current[game.slots[i]!]! : null), names);
  startRef.current = () => {
    if (!game || board?.phase === 'over') start();
  };

  // A phone that joins (or leaves) mid-brawl takes over (or hands back) a computer goat.
  useEffect(() => {
    if (!game) return;
    game.slots.forEach((slot, i) => {
      const person = !!slots[slot];
      if (person) game.brawl.brains[i] = null;
      else if (!game.brawl.brains[i]) game.brawl.brains[i] = newBrain(bots ?? 'medium', i * 7919 + Date.now());
    });
  }, [game, slots, bots]);

  // Tell the phones what's going on.
  const show: Show = useMemo(() => {
    const goats: Show['goats'] = [null, null, null, null];
    if (game && board) game.slots.forEach((slot, i) => (goats[slot] = { ...board.goats[i]!, bot: !slots[slot] }));
    const places = game && board?.places ? Array.from({ length: MAX_GOATS }, (_, slot) => (game.slots.includes(slot) ? board.places![game.slots.indexOf(slot)]! : 0)) : null;
    return { phase: game && board ? board.phase : 'lobby', goats, places, bots, brawl: game?.id ?? 0 };
  }, [game, board, slots, bots]);
  const showText = JSON.stringify(show);
  useEffect(() => {
    if (connected) send({ t: 'show', show: JSON.parse(showText) as Show });
  }, [showText, connected, send]);

  if (!loading && !user)
    return (
      <TablePage title={NAME} back="/royale" backLabel={NAME}>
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
    <div className="royale-tv relative flex h-svh flex-col overflow-hidden bg-[linear-gradient(180deg,#5aa9e6,#bfe3ff)] text-slate-900">
      <div className="flex items-center gap-3 px-[2vw] py-[1.2vh]">
        <RoyaleIcon className="size-[2.6em] rounded-xl" />
        <span className="font-heading text-[1.6em] font-bold">{NAME}</span>
        <span className="flex-1" />
        {!connected && (
          <span className="flex items-center gap-1 rounded-full bg-white/80 px-3 py-1 text-sm font-semibold">
            <WifiOff className="size-4" /> Reconnecting…
          </span>
        )}
        <span className="rounded-full bg-white/85 px-3 py-1 font-semibold">
          {joinUrl} · <span className="font-heading tracking-[0.2em]">{code}</span>
        </span>
        {fs.can && (
          <Button variant="outline" size="icon" onClick={fs.toggle} aria-label={fs.on ? 'Leave full screen' : 'Full screen'}>
            {fs.on ? <Minimize /> : <Maximize />}
          </Button>
        )}
      </div>
      {game ? (
        <div className="flex min-h-0 flex-1 gap-[1.5vw] px-[2vw] pb-[2vh]">
          <div className="relative min-w-0 flex-1 overflow-hidden rounded-[2em]">
            <canvas ref={canvas} className="block size-full" role="img" aria-label="The island" />
            {board && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2">
                <Clock secs={board.timeLeft} />
              </div>
            )}
            {board?.phase === 'over' && board.places && (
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
          </div>
          <div className="flex w-[22em] max-w-[34vw] flex-col gap-2">
            {board?.goats.map((g, i) => (
              <GoatChip key={game.slots[i]} slot={game.slots[i]!} name={names[i]!} lives={g.lives} daze={g.daze} out={g.out} sub={`${g.kos} KO${g.kos === 1 ? '' : 's'}${slots[game.slots[i]!] ? '' : ' · computer'}`} />
            ))}
          </div>
        </div>
      ) : (
        <TvLobby code={code} joinUrl={joinUrl} view={view} bots={bots} setBots={setBots} canStart={canStart} onStart={start} nameOf={nameOf} />
      )}
    </div>
  );
}

function TvLobby({ code, joinUrl, view, bots, setBots, canStart, onStart, nameOf }: { code: string; joinUrl: string; view: RoyaleView | null; bots: BotLevel | null; setBots: (b: BotLevel | null) => void; canStart: boolean; onStart: () => void; nameOf: (slot: number) => string }) {
  const slots = view?.slots ?? [null, null, null, null];
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[3vh] px-[4vw] pb-[4vh]">
      <div className="text-center">
        <p className="text-[1.3em] font-semibold text-slate-700">On your phone, go to</p>
        <p className="font-heading text-[2.4em] font-bold">{joinUrl}</p>
        <p className="text-[1.3em] font-semibold text-slate-700">and type the code</p>
        <p className="font-heading text-[6em] leading-none font-bold tracking-[0.25em] text-[#c2410c]">{code}</p>
      </div>
      <div className="grid w-full max-w-[60em] grid-cols-2 gap-[1.5vw] md:grid-cols-4">
        {slots.map((s, i) => (
          <div key={i} className="flex flex-col items-center gap-1 rounded-[1.5em] border-4 bg-white/85 p-[1em] text-center" style={{ borderColor: s || bots ? GOAT_LOOKS[i]!.color : 'transparent' }}>
            <span className="size-[2.2em] rounded-full" style={{ background: GOAT_LOOKS[i]!.color, opacity: s || bots ? 1 : 0.3 }} />
            <span className="font-heading text-[1.3em] font-bold">{s ? nameOf(i) : bots ? `Computer ${GOAT_LOOKS[i]!.name}` : 'Open'}</span>
            <span className="text-[0.95em] text-slate-600">{s ? (s.online ? 'Ready' : 'Phone away') : bots ? `${LEVEL_NAMES[bots]}, until someone joins` : 'Join with a phone'}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-center gap-[2vw]">
        <div className="flex flex-col gap-1.5 rounded-2xl bg-white/85 p-3">
          <Label>Computer goats in empty spots</Label>
          <Segmented
            label="Computer goats"
            value={bots ?? 'off'}
            onChange={(v) => setBots(v === 'off' ? null : v)}
            options={[{ value: 'off' as const, label: 'Off' }, ...LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }))]}
          />
        </div>
        <Button size="lg" className="h-16 px-10 text-xl" onClick={onStart} disabled={!canStart}>
          <Play /> Start the brawl
        </Button>
      </div>
      <p className="text-slate-700">{canStart ? 'Anyone can press Start on their phone too.' : view?.slots.some((s) => s) ? 'Turn on computer goats or wait for a second phone.' : 'Waiting for the first phone…'}</p>
    </div>
  );
}

// ---------- A phone as a controller ----------

const PAD_KEY = 'games:royale:v1:pad';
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

export function RoyalePad({ code }: { code: string }) {
  const [id] = useState(padId);
  const { view, gone, connected, error, send } = useRoyaleSocket(`/api/royale/games/${code}/socket?pad=${id}`);
  const last = useRef({ at: 0, input: { x: 0, y: 0, b: false } as Input, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  const you = view?.you ?? null;
  const show = view?.show ?? NO_SHOW;
  const mine = you !== null ? show.goats[you] : null;

  // Controls go at most 30 times a second; the latest always gets there.
  const onInput = useCallback(
    (i: Input) => {
      const l = last.current;
      l.input = i;
      const now = performance.now();
      const go = () => {
        l.at = performance.now();
        send({ t: 'in', ...l.input });
      };
      clearTimeout(l.timer);
      if (now - l.at >= 33 || l.input.b !== i.b) go();
      else l.timer = setTimeout(go, 33 - (now - l.at));
    },
    [send],
  );
  // A go for this phone's person in each brawl their goat is in, the TV's number for it as
  // the key: Again is a new brawl; a reconnect or reload isn't. Joining mid-brawl (taking
  // over a computer goat) counts too. The TV itself never counts.
  const inBrawl = !!mine && !mine.bot && (show.phase === 'countdown' || show.phase === 'fight') && show.brawl > 0;
  useEffect(() => {
    if (inBrawl) trackPlay('royale', `${code}:${show.brawl}`);
  }, [inBrawl, code, show.brawl]);
  // Buzz when your goat gets hit or falls.
  const prev = useRef<{ lives: number; daze: number } | null>(null);
  useEffect(() => {
    const p = prev.current;
    if (mine && p && show.phase === 'fight') {
      if (mine.lives < p.lives) buzz([120, 60, 120]);
      else if (mine.daze > p.daze) buzz(35);
    }
    prev.current = mine ? { lives: mine.lives, daze: mine.daze } : null;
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
      <TablePage title={`${NAME} · ${code}`} back="/royale" backLabel={NAME}>
        <Panel>
          <p className="text-lg font-semibold">This game is full: four goats already.</p>
          <p className="text-muted-foreground">When someone leaves, you can take their spot.</p>
          <Button size="lg" onClick={() => send({ t: 'join' })} className="self-start">
            Try again
          </Button>
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        </Panel>
      </TablePage>
    );

  const look = GOAT_LOOKS[you]!;
  const name = view.slots[you]?.name || goatName(you);
  const place = show.places?.[you];
  const status =
    show.phase === 'lobby'
      ? view.tv
        ? 'You’re in! Start when everyone’s ready.'
        : 'Waiting for the big screen…'
      : show.phase === 'countdown'
        ? 'Get ready…'
        : show.phase === 'over'
          ? place
            ? place === 1
              ? 'You won!'
              : `You came ${placeName(place)}.`
            : 'That brawl is over.'
          : mine
            ? mine.lives > 0
              ? 'Butt heads!'
              : 'You’re out. Watch the big screen.'
            : 'Joining at the next brawl.';
  return (
    <div className="flex h-svh touch-none flex-col gap-3 overflow-hidden overscroll-none px-[max(0.75rem,env(safe-area-inset-left))] pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] text-white select-none [-webkit-touch-callout:none]" style={{ background: `linear-gradient(160deg, ${look.color}, #1e293b)` }}>
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white">
          <span className="size-6 rounded-full" style={{ background: look.color }} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="font-heading block truncate text-xl font-bold">{name}</span>
          <span className="block text-sm text-white/85">
            {look.name} goat · {status}
          </span>
        </span>
        {mine && show.phase !== 'lobby' && (
          <span className="flex flex-col items-end">
            <span className="font-heading text-2xl font-bold tabular-nums">{mine.daze}%</span>
            <Hearts lives={mine.lives} className="text-sm" />
          </span>
        )}
        {!connected && <WifiOff className="size-5" aria-label="Reconnecting" />}
      </div>
      {show.phase === 'lobby' || show.phase === 'over' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <Button size="lg" className="h-20 w-full max-w-xs bg-white text-2xl text-slate-900 hover:bg-white/90" onClick={() => send({ t: 'start' })} disabled={!view.tv}>
            <Play /> {show.phase === 'over' ? 'Again!' : 'Start the brawl'}
          </Button>
          <p className="max-w-xs text-center text-white/85">Drag the left side to run. Hold BUTT to wind up, let go to charge. Watch the big screen!</p>
          <Button
            variant="ghost"
            className="text-white hover:bg-white/10 hover:text-white"
            onClick={() => {
              send({ t: 'leave' });
              navigate('/royale');
            }}
          >
            <LogOut /> Leave the game
          </Button>
        </div>
      ) : (
        <TouchPad className="min-h-0 flex-1" color={look.color} onChange={onInput} />
      )}
    </div>
  );
}

