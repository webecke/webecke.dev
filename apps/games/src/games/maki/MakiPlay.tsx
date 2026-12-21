/**
 * Playing a Maki Loop round: the board, the clock, the belt's count, pause, and what
 * happens when it's cleared or jams. The belt runs one tick at a time (see speed.ts) once the first
 * box is tapped, counted off the board's frames (so it moves in step with what's drawn);
 * the round's time is its ticks, so pausing stops the clock and hides the board. The round is kept as its taps (sessionStorage) and rebuilt by replaying them.
 * A cleared round's taps go to the server, which replays them for the round's leaderboard;
 * the drawer that opens shows its top 3 and you.
 */
import { useUser } from '@webecke/sdk/react';
import { Button, Dialog } from '@webecke/ui';
import { ArrowLeft, FastForward, Pause, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { BOX_SIZE, cantTap, levelTrack, replay, riding, roundMs, start, step, tap, type State, type Tap } from '../../../shared/maki';
import { DRAWER_TOP, DrawerLeaderboard } from '../../components/Leaderboard';
import { navigate } from '../../router';
import { haptic } from '../waddle/haptics';
import { Board } from './Board';
import { BIGGEST_BOARD, tableSize, type BoardSize } from './track';
import { levelFor, levelRound, type Round } from './levels';
import { MakiTimeBoardList, makiBoardPath } from './MakiLeaderboard';
import { clearRound, loadProgress, loadRound, loadSpeed, queueClear, recordClear, saveRound, saveSpeed, shareLevel, stopwatch, type Speed } from './storage';
import { tickMs } from './speed';
import { KaitenScene } from './Scene';
import { trackPlay } from '../../plays';

/** Save the round in progress every this many ticks (and on every tap). */
const SAVE_EVERY = 20;

const WHY: Record<string, string> = {
  full: 'Every seat’s taken: wait for one to empty.',
  closed: 'That box is done.',
  empty: 'That box is empty.',
};

export function MakiPlay({ round }: { round: Round }) {
  const level = useMemo(() => levelFor(round), [round]);
  const track = useMemo(() => levelTrack(level), [level]);
  const saved = useMemo(() => loadRound(round.key), [round.key]);
  const state = useRef<State>(saved ? replay(level, saved.taps, saved.tick) : start(level));
  const taps = useRef<Tap[]>(saved?.taps ?? []);
  const [, render] = useReducer((n: number) => n + 1, 0);
  const [started, setStarted] = useState(!!saved && saved.taps.length > 0);
  // A round picked up again starts paused, so it doesn't run before you're looking.
  const [paused, setPaused] = useState(!!saved && saved.taps.length > 0);
  const [shake, setShake] = useState<{ box: number; n: number } | null>(null);
  const [message, setMessage] = useState('');
  const [best, setBest] = useState<number | undefined>(() => loadProgress().best[round.key]);
  const [endOpen, setEndOpen] = useState(true);
  // Goes up with each clear, so the drawer's leaderboard loads again after another one.
  const [clears, setClears] = useState(0);
  // 1x is the normal medium pace; the speed button switches to 2x and back. Remembered on this phone.
  const [speed, setSpeed] = useState<Speed>(loadSpeed);
  const { user } = useUser();
  const userRef = useRef(user);
  userRef.current = user;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const roomRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<BoardSize | null>(null);

  useLayoutEffect(() => {
    const el = roomRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setRoom((prev) => (prev && prev.width === r.width && prev.height === r.height ? prev : { width: r.width, height: r.height }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The round fills the screen. `play-full` stops the page underneath scrolling or bouncing.
  // This is the page itself filling the screen, not the browser's full screen.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add('play-full');
    return () => root.classList.remove('play-full');
  }, []);

  const s = state.current;
  const over = s.status !== 'playing';
  const running = started && !paused && !over;
  const next = round.level !== undefined ? levelRound(round.level + 1) : null;

  const save = useCallback(() => {
    saveRound(round.key, { taps: taps.current, tick: state.current.tick, at: Date.now() });
  }, [round.key]);

  // The belt: a tick every tickMs(speed) of the board's frames while it runs, and how far into
  // the next one it is, so the board can draw the seats in between.
  const elapsed = useRef(0);
  const live = useRef(running);
  live.current = running;
  const progress = useCallback(() => elapsed.current / tickMs(speedRef.current), []);
  const advance = useCallback(() => {
    const st = state.current;
    const news = step(st, level);
    if (news.closed.length) haptic('tick');
    if (st.status === 'won') {
      haptic('celebrate');
      clearRound(round.key);
      const progress = recordClear(round.key, roundMs(st), round.level);
      setBest(progress.best[round.key]);
      // Its taps wait on the phone for the round's leaderboard; the drawer's board sends them.
      queueClear(round.key, taps.current, roundMs(st));
      setClears((n) => n + 1);
      // Signed in, a cleared level moves you up the leaderboard. It waits on the phone if this fails.
      if (userRef.current && round.level !== undefined) shareLevel().catch(() => {});
      setEndOpen(true);
    } else if (st.status === 'jammed') {
      haptic('buzz');
      clearRound(round.key);
      setEndOpen(true);
    } else if (st.tick % SAVE_EVERY === 0) save();
  }, [level, round, save]);
  const onFrame = useCallback(
    (ms: number) => {
      if (!live.current) return;
      // A long gap (a slow phone, a throttled tab) doesn't fast-forward the belt.
      elapsed.current += Math.min(ms, 100);
      if (elapsed.current < tickMs(speedRef.current)) return;
      flushSync(() => {
        while (elapsed.current >= tickMs(speedRef.current) && state.current.status === 'playing') {
          elapsed.current -= tickMs(speedRef.current);
          advance();
        }
        if (state.current.status !== 'playing') elapsed.current = 0;
        render();
      });
    },
    [advance],
  );

  // Hidden (another app, the phone locked): pause.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) {
        setPaused(true);
        save();
      }
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [save]);

  const onTap = useCallback(
    (box: number): boolean => {
      const st = state.current;
      if (paused || st.status !== 'playing') return false;
      const why = cantTap(st, level, box);
      if (why) {
        if (why !== 'over') {
          haptic('buzz');
          setShake((old) => ({ box, n: (old?.n ?? 0) + 1 }));
          setMessage(WHY[why] ?? '');
        }
        return false;
      }
      tap(st, level, box);
      // The first tap starts the belt and the go; a round you come back to already has taps.
      if (taps.current.length === 0) trackPlay('maki');
      taps.current.push([st.tick, box]);
      haptic('tick');
      setStarted(true);
      setMessage('');
      save();
      render();
      return true;
    },
    [level, paused, save],
  );

  // Keys: 1–9 and 0 tap boxes in reading order; P or Escape pauses.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, dialog')) return;
      if (/^[0-9]$/.test(e.key)) {
        const box = e.key === '0' ? 9 : Number(e.key) - 1;
        if (box < state.current.boxes.length) {
          e.preventDefault();
          onTap(box);
        }
      } else if ((e.key === 'p' || e.key === 'Escape') && started && !over) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onTap, started, over]);

  function toggleSpeed() {
    const next: Speed = speed === 1 ? 2 : 1;
    // Keep how far into the next tick the belt is, so switching doesn't jump it.
    elapsed.current = (elapsed.current / tickMs(speed)) * tickMs(next);
    setSpeed(next);
    saveSpeed(next);
    haptic('tick');
  }

  function playAgain() {
    clearRound(round.key);
    state.current = start(level);
    elapsed.current = 0;
    taps.current = [];
    setStarted(false);
    setPaused(false);
    setMessage('');
    setShake(null);
    setEndOpen(true);
    render();
  }

  const ms = roundMs(s);
  const onBelt = riding(s);
  const queued = s.pending.reduce((a, b) => a + b, 0);
  const kinds = new Set(level.boxes.flat()).size;
  // One scale for every shape: the wooden table fills the room, and the belt spreads out on it.
  const table = useMemo(() => (room ? tableSize(room) : BIGGEST_BOARD), [room]);
  const status = over
    ? s.status === 'won'
      ? `Cleared in ${stopwatch(ms)}.`
      : 'Kitchen jam: the belt is full and nothing on it has anywhere to go.'
    : paused
      ? 'Paused.'
      : !started
        ? round.level === 1
          ? 'Tap a box to start: its last piece hops onto the next empty seat that comes by.'
          : 'Tap a box to start.'
        : message;

  return (
    <div className="bg-background fixed inset-0 z-40 flex flex-col items-center gap-1.5 overflow-hidden overscroll-none pt-[max(0.25rem,env(safe-area-inset-top))] pr-[max(0.5rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))]">
      <div className="flex w-full max-w-xl shrink-0 items-center gap-1.5">
        <Button variant="ghost" size="icon" aria-label="Back to Maki Loop" onClick={() => navigate('/maki')}>
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base leading-tight font-bold">{round.title}</h2>
          <p className="text-muted-foreground truncate text-xs leading-tight">
            {kinds} kinds · {level.boxes.length} boxes{best !== undefined && ` · best ${stopwatch(best)}`}
          </p>
        </div>
        <p className="bg-muted shrink-0 rounded-md px-2 py-0.5 text-base leading-none font-semibold tabular-nums" aria-label={`Time ${stopwatch(ms)}`}>
          {stopwatch(ms)}
        </p>
      </div>

      <div className="flex w-full max-w-xl shrink-0 items-center justify-between gap-2">
        <BeltCount riding={onBelt} waiting={queued} capacity={level.capacity} />
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant={speed === 2 ? 'default' : 'outline'}
            className="h-11 min-w-16 px-3 text-base font-bold tabular-nums"
            disabled={over}
            onClick={toggleSpeed}
            aria-pressed={speed === 2}
            aria-label={speed === 2 ? 'Speed 2x. Tap to go back to normal speed.' : 'Speed 1x, normal. Tap to speed up to 2x.'}
          >
            <FastForward /> {speed}x
          </Button>
          <Button variant="outline" className="h-11 px-3" disabled={!started || over} onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
            {paused ? <Play /> : <Pause />} {paused ? 'Carry on' : 'Pause'}
          </Button>
        </div>
      </div>

      {/* The wooden table fills the room left, at the shared scale, and the belt spreads out across it. */}
      <div ref={roomRef} className="relative flex-1 min-h-0 w-full max-w-xl">
        <Board track={track} state={s} onTap={onTap} shake={shake} covered={paused && !over} progress={progress} onFrame={onFrame} table={table} />
        {paused && !over && (
          <button
            type="button"
            onClick={() => setPaused(false)}
            className="bg-background/95 focus-visible:ring-ring absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl text-lg font-semibold outline-none focus-visible:ring-4"
          >
            <Play className="size-10" />
            Paused · tap to carry on
          </button>
        )}
      </div>

      <p
        className={`min-h-5 max-w-xl shrink-0 px-2 text-center text-sm leading-snug font-medium ${s.status === 'jammed' || message ? 'text-destructive' : ''}`}
        aria-live="polite"
      >
        {status}
      </p>

      {over && (
        <div className="grid w-full max-w-md shrink-0 grid-cols-2 gap-2">
          <Button variant={s.status === 'jammed' ? 'default' : 'outline'} onClick={playAgain}>
            <RotateCcw /> {s.status === 'jammed' ? 'Try again' : 'Play again'}
          </Button>
          {s.status === 'won' && next ? (
            <Button onClick={() => navigate(`/maki/${next.level}`)}>Next level</Button>
          ) : (
            <Button variant="outline" onClick={() => navigate('/maki')}>
              All levels
            </Button>
          )}
        </div>
      )}

      {round.level === 1 && (
        <p className="text-muted-foreground max-w-md shrink-0 px-2 text-center text-sm leading-snug">
          Tap a box to send its last piece round the belt. It drops into the first box it reaches with room: an empty one, or one
          with the same kind on top. {BOX_SIZE} of a kind close a box. Keys 1–9 and 0 tap boxes; P pauses.
        </p>
      )}

      <Dialog
        open={endOpen && s.status === 'won'}
        onClose={() => setEndOpen(false)}
        title={round.level !== undefined ? 'Level cleared!' : 'Rush cleared!'}
        description={`${round.title} in ${stopwatch(ms)}${best !== undefined && best < ms ? ` (best ${stopwatch(best)})` : best === ms ? ', your best yet' : ''}.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setEndOpen(false)}>
              Look at it
            </Button>
            {next ? <Button onClick={() => navigate(`/maki/${next.level}`)}>Next level</Button> : <Button onClick={() => navigate('/maki')}>Done</Button>}
          </>
        }
      >
        {/* This level's sushi, round and round the loop: eight plates, its kinds in turn. */}
        <KaitenScene kinds={Array.from({ length: 8 }, (_, i) => [...new Set(level.boxes.flat())][i % kinds]!)} />
        {/* The dialog's contents are there while it's shut too: load the board only once the round is cleared. */}
        {s.status === 'won' && (
          <div className="mt-4">
            <DrawerLeaderboard
              title={round.level !== undefined ? `Level ${round.level} leaderboard` : 'Today’s rush leaderboard'}
              href={makiBoardPath(round.key)}
              signIn="Sign in to put your time on the leaderboard. This clear counts once you do."
            >
              <MakiTimeBoardList key={clears} round={round.key} limit={DRAWER_TOP} dense />
            </DrawerLeaderboard>
          </div>
        )}
      </Dialog>

      <Dialog
        open={endOpen && s.status === 'jammed'}
        onClose={() => setEndOpen(false)}
        title="Kitchen jam!"
        description="The belt filled up, and nothing on it had a box to drop into. Have another go: it’s the same level."
        footer={
          <>
            <Button variant="outline" onClick={() => navigate('/maki')}>
              All levels
            </Button>
            <Button onClick={playAgain}>
              <RotateCcw /> Try again
            </Button>
          </>
        }
      />
    </div>
  );
}

/** How full the belt is: a dot for each seat, filled for each piece riding and ringed for each waiting to get on. */
function BeltCount({ riding, waiting, capacity }: { riding: number; waiting: number; capacity: number }) {
  const taken = riding + waiting;
  const full = taken >= capacity;
  return (
    <div
      className="flex items-center gap-2"
      aria-label={`Belt: ${taken} of ${capacity} seats taken${waiting ? `, ${waiting} waiting to get on` : ''}`}
      role="img"
    >
      <span className="text-muted-foreground text-sm font-medium">Belt</span>
      <span className="flex gap-1">
        {Array.from({ length: capacity }, (_, i) => (
          <span
            key={i}
            className={`size-3.5 rounded-full border-2 ${
              i < riding
                ? full
                  ? 'border-destructive bg-destructive'
                  : 'border-primary bg-primary'
                : i < taken
                  ? full
                    ? 'border-destructive'
                    : 'border-primary'
                  : 'border-border'
            }`}
          />
        ))}
      </span>
      <span className={`text-sm font-semibold tabular-nums ${full ? 'text-destructive' : ''}`}>
        {taken}/{capacity}
      </span>
    </div>
  );
}
