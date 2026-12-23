/**
 * Runs a Rang Riot match in the page: steps the rules at a fixed rate with each critter's
 * input (a person's or a computer critter's), draws every frame, and hands the page a
 * scoreboard a few times a second (and at once when something big happens).
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { ARENAS } from '../../../shared/rangriot/maps';
import { botInput, type Brain } from '../../../shared/rangriot/bots';
import { COUNTDOWN, IDLE, POWER_NAMES, SUDDEN_AFTER, step, type AmmoKind, type Input, type Mod, type RiotEvent, type RiotState } from '../../../shared/rangriot/rules';
import { draw, effects, newCam, type Spark } from './draw';

const DT = 1 / 120;

export interface Match {
  s: RiotState;
  /** A computer critter's brain, or null for a person's critter. */
  brains: (Brain | null)[];
}

export interface Board {
  phase: RiotState['phase'];
  round: number;
  arena: string;
  target: number;
  scores: number[];
  critters: { alive: boolean; kos: number; ammo: AmmoKind | null; mod: Mod | null; shield: boolean }[];
  roundWinner: number | null;
  champ: number | null;
  /** Whole seconds left of the countdown, or null. */
  count: number | null;
  /** Sudden death has started. */
  sudden: boolean;
  /** The last power-up picked up, for a moment: who and what. */
  picked: { who: number; name: string } | null;
}

export function boardOf(s: RiotState, picked: Board['picked']): Board {
  return {
    phase: s.phase,
    round: s.round,
    arena: ARENAS[s.arena].name,
    target: s.target,
    scores: [...s.scores],
    critters: s.critters.map((c) => ({ alive: c.alive, kos: c.kos, ammo: c.ammo?.kind ?? null, mod: c.mod, shield: c.shield })),
    roundWinner: s.roundWinner,
    champ: s.champ,
    count: s.phase === 'countdown' ? Math.max(1, Math.ceil(COUNTDOWN - s.t)) : null,
    sudden: s.phase === 'fight' && s.clock >= SUDDEN_AFTER,
    picked,
  };
}

const same = (a: Board, b: Board) => JSON.stringify(a) === JSON.stringify(b);

/** `focus`: the critters played on this screen, kept in view when the camera can't show everyone. */
export function useRiot(
  canvas: RefObject<HTMLCanvasElement | null>,
  match: Match | null,
  input: (critter: number) => Input | null,
  names: string[],
  onEvents?: (events: RiotEvent[], s: RiotState) => void,
  focus: number[] | null = null,
  /** Paused (a party's host paused it): the match stands still, still drawn. */
  paused = false,
) {
  const [board, setBoard] = useState<Board | null>(null);
  const live = useRef({ input, names, onEvents, focus, paused });
  live.current = { input, names, onEvents, focus, paused };

  useEffect(() => {
    if (!match) {
      setBoard(null);
      return;
    }
    const { s, brains } = match;
    const sparks: Spark[] = [];
    const cam = newCam();
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let picked: Board['picked'] = null;
    let pickedAt = 0;
    let shown = boardOf(s, picked);
    let shownAt = 0;
    setBoard(shown);
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!live.current.paused) acc += dt;
      const events: RiotEvent[] = [];
      while (acc >= DT) {
        acc -= DT;
        const inputs = s.critters.map((_, i) => {
          const b = brains[i];
          return b ? botInput(s, i, b, DT) : (live.current.input(i) ?? IDLE);
        });
        s.events = [];
        // The rules change the state they're given.
        step(s, inputs, DT);
        events.push(...s.events);
      }
      if (events.length) {
        effects(events, s, sparks, cam);
        live.current.onEvents?.(events, s);
        for (const e of events) if (e.k === 'power') ((picked = { who: e.who, name: POWER_NAMES[e.kind] }), (pickedAt = now));
      }
      if (picked && now - pickedAt > 1800) picked = null;
      draw(canvas.current, s, sparks, cam, dt, live.current.names, now / 1000, live.current.focus);
      const big = events.some((e) => e.k === 'ko' || e.k === 'round' || e.k === 'over' || e.k === 'go' || e.k === 'power' || e.k === 'fire');
      if (big || now - shownAt > 200) {
        const b = boardOf(s, picked);
        shownAt = now;
        if (!same(b, shown)) setBoard((shown = b));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [match, canvas]);

  return board;
}
