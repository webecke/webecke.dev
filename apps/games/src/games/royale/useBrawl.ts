/**
 * Runs a Goat Royale brawl in the page: steps the rules at a fixed rate with each goat's
 * input (a person's or a computer goat's), draws every frame, and hands the page a
 * scoreboard a few times a second (and at once when something big happens).
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { COUNTDOWN, IDLE, botInput, step, timeLeft, type Brain, type Input, type RoyaleEvent, type RoyaleState } from '../../../shared/royale';
import { draw, effects, type Spark } from './draw';

const DT = 1 / 120;

export interface Brawl {
  s: RoyaleState;
  /** A computer goat's brain, or null for a person's goat. */
  brains: (Brain | null)[];
}

export interface Board {
  phase: RoyaleState['phase'];
  goats: { lives: number; kos: number; daze: number; out: boolean }[];
  places: number[] | null;
  timeLeft: number;
  /** Whole seconds of the 3, 2, 1 before the fight, or null. */
  count: number | null;
}

export function boardOf(s: RoyaleState): Board {
  return {
    phase: s.phase,
    goats: s.goats.map((g) => ({ lives: g.lives, kos: g.kos, daze: Math.round(g.daze), out: g.lives <= 0 })),
    places: s.places,
    timeLeft: Math.ceil(timeLeft(s)),
    count: s.phase === 'countdown' ? Math.max(1, Math.ceil(COUNTDOWN - s.t)) : null,
  };
}

const same = (a: Board, b: Board) => JSON.stringify(a) === JSON.stringify(b);

export function useBrawl(
  canvas: RefObject<HTMLCanvasElement | null>,
  brawl: Brawl | null,
  input: (goat: number) => Input | null,
  names: string[],
  onEvents?: (events: RoyaleEvent[], s: RoyaleState) => void,
  /** Paused (a party's host paused it): the brawl stands still, still drawn. */
  paused = false,
) {
  const [board, setBoard] = useState<Board | null>(null);
  const live = useRef({ input, names, onEvents, paused });
  live.current = { input, names, onEvents, paused };

  useEffect(() => {
    if (!brawl) {
      setBoard(null);
      return;
    }
    const { s, brains } = brawl;
    const sparks: Spark[] = [];
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let shown = boardOf(s);
    let shownAt = 0;
    setBoard(shown);
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!live.current.paused) acc += dt;
      const events: RoyaleEvent[] = [];
      while (acc >= DT) {
        acc -= DT;
        const inputs = s.goats.map((_, i) => {
          const b = brains[i];
          return b ? botInput(s, i, b, DT) : (live.current.input(i) ?? IDLE);
        });
        s.events = [];
        // The rules change the state they're given.
        step(s, inputs, DT);
        events.push(...s.events);
      }
      if (events.length) {
        effects(events, s, sparks);
        live.current.onEvents?.(events, s);
      }
      draw(canvas.current, s, sparks, dt, live.current.names, now / 1000);
      const big = events.some((e) => e.k === 'fall' || e.k === 'over' || e.k === 'go' || e.k === 'hit');
      if (big || now - shownAt > 250) {
        const b = boardOf(s);
        shownAt = now;
        if (!same(b, shown)) setBoard((shown = b));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [brawl, canvas]);

  return board;
}
