/**
 * Maki Race on the phones and the TV (shared/quest/minigames/maki.ts): Maki Loop's own board
 * and rules, on the small level made from the race's seed. As in Maki Loop the belt starts
 * at the first tap and runs a tick every 250 ms (the speed button makes it 2x); the race
 * counts ticks off the board's frames, and the taps that clear it are the answer. A jam
 * ends that go: Try again starts the same level over, with the race's clock still running.
 * The taps and the belt's tick are kept on the phone while the race is on (kits/saved.ts),
 * so a reload rebuilds the belt where it was (`replay`) and carries on.
 */
import { Button } from '@webecke/ui';
import { FastForward, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { cantTap, levelTrack, replay, riding, start, step, tap, type Level, type State, type Tap } from '../../../../shared/maki';
import { maki, makiRaceLevel } from '../../../../shared/quest/minigames/maki';
import { BeltCount } from '../../maki/BeltCount';
import { Board } from '../../maki/Board';
import { tickMs } from '../../maki/speed';
import { geometry } from '../../maki/track';
import type { Speed } from '../../maki/storage';
import { haptic } from '../../waddle/haptics';
import { puzzleRaceScreens, type PuzzlePlayProps } from '../kits/race';
import { loadPuzzle, savePuzzle } from '../kits/saved';

/** A go saved on this phone, rebuilt: its taps (checked as the race checks an answer's) replayed to its tick. */
function savedGo(raw: unknown, level: Level): { state: State; taps: Tap[] } | null {
  const g = raw as { taps?: unknown; tick?: unknown } | null;
  const m = g && maki.parse({ t: 'solve', answer: g.taps });
  const tick = g?.tick;
  if (!m || m.t !== 'solve' || typeof tick !== 'number' || !Number.isInteger(tick)) return null;
  const taps = m.answer;
  if (taps.some(([t, box]) => t > tick || box >= level.boxes.length)) return null;
  return { state: replay(level, taps, tick), taps: taps.slice() };
}

const WHY: Record<string, string> = {
  full: 'Every seat’s taken: wait for one to empty.',
  closed: 'That box is done.',
  empty: 'That box is empty.',
};

function Play({ seed, playing, onProgress, onSolve }: PuzzlePlayProps) {
  const level = useMemo(() => makiRaceLevel(seed), [seed]);
  const track = useMemo(() => levelTrack(level), [level]);
  const g = useMemo(() => geometry(track), [track]);
  const restored = useMemo(() => savedGo(loadPuzzle('maki', seed), level), [seed, level]);
  const state = useRef<State>(restored?.state ?? start(level));
  const taps = useRef<Tap[]>(restored?.taps ?? []);
  const save = useCallback(() => savePuzzle('maki', seed, { taps: taps.current, tick: state.current.tick }), [seed]);
  const [, render] = useReducer((n: number) => n + 1, 0);
  const [started, setStarted] = useState(taps.current.length > 0);
  const [shake, setShake] = useState<{ box: number; n: number } | null>(null);
  const [message, setMessage] = useState('');
  const [speed, setSpeed] = useState<Speed>(1);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const solveRef = useRef(onSolve);
  solveRef.current = onSolve;
  const progressRef = useRef(onProgress);
  progressRef.current = onProgress;
  // A go that was already cleared before a reload: say so again (the race may not have heard).
  useEffect(() => {
    if (state.current.status === 'won') solveRef.current(taps.current.slice());
  }, []);

  const s = state.current;
  const over = s.status !== 'playing';
  const live = useRef(false);
  live.current = started && playing && !over;

  const elapsed = useRef(0);
  const progress = useCallback(() => elapsed.current / tickMs(speedRef.current), []);
  const advance = useCallback(() => {
    const st = state.current;
    const news = step(st, level);
    if (news.closed.length) {
      haptic('tick');
      progressRef.current(st.boxes.filter((b) => b.closed).length / new Set(level.boxes.flat()).size);
    }
    if (st.status === 'won') {
      haptic('celebrate');
      solveRef.current(taps.current.slice());
    } else if (st.status === 'jammed') haptic('buzz');
  }, [level]);
  const onFrame = useCallback(
    (ms: number) => {
      if (!live.current) return;
      // A long gap (a slow phone, a hidden tab) doesn't fast-forward the belt.
      elapsed.current += Math.min(ms, 100);
      if (elapsed.current < tickMs(speedRef.current)) return;
      flushSync(() => {
        while (elapsed.current >= tickMs(speedRef.current) && state.current.status === 'playing') {
          elapsed.current -= tickMs(speedRef.current);
          advance();
        }
        if (state.current.status !== 'playing') elapsed.current = 0;
        save();
        render();
      });
    },
    [advance, save],
  );

  const onTap = useCallback(
    (box: number): boolean => {
      const st = state.current;
      if (!playing || st.status !== 'playing') return false;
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
      taps.current.push([st.tick, box]);
      save();
      haptic('tick');
      setStarted(true);
      setMessage('');
      render();
      return true;
    },
    [level, playing, save],
  );

  // Keys: 1–9 tap boxes in reading order, as in Maki Loop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !/^[1-9]$/.test(e.key)) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, dialog')) return;
      const box = Number(e.key) - 1;
      if (box < state.current.boxes.length) {
        e.preventDefault();
        onTap(box);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onTap]);

  function again() {
    state.current = start(level);
    taps.current = [];
    save();
    elapsed.current = 0;
    setStarted(false);
    setMessage('');
    setShake(null);
    progressRef.current(0);
    render();
  }

  function toggleSpeed() {
    const next: Speed = speed === 1 ? 2 : 1;
    elapsed.current = (elapsed.current / tickMs(speed)) * tickMs(next);
    setSpeed(next);
    haptic('tick');
  }

  const status = s.status === 'jammed' ? 'Kitchen jam: the belt is full and nothing on it has anywhere to go.' : !started && playing ? 'Tap a box to start the belt.' : message;

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <BeltCount riding={riding(s)} waiting={s.pending.reduce((a, b) => a + b, 0)} capacity={level.capacity} />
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
      </div>
      {/* As wide as the column, or as the phone's height leaves room for under the race's bar. */}
      <div className="relative mx-auto w-full" style={{ maxWidth: `max(15rem, calc((100svh - 19rem) * ${(g.width / g.height).toFixed(4)}))` }}>
        <Board track={track} state={s} onTap={onTap} shake={shake} progress={progress} onFrame={onFrame} />
        {s.status === 'jammed' && playing && (
          <div className="bg-background/90 absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl p-4 text-center">
            <p className="font-heading text-2xl font-bold">Kitchen jam!</p>
            <p className="text-muted-foreground text-sm">Same level, from the start. The clock’s still running.</p>
            <Button onClick={again}>
              <RotateCcw /> Try again
            </Button>
          </div>
        )}
      </div>
      <p className={`min-h-5 px-2 text-center text-sm leading-snug font-medium ${s.status === 'jammed' || message ? 'text-destructive' : ''}`} aria-live="polite">
        {status}
      </p>
    </div>
  );
}

export default puzzleRaceScreens({ Play });
