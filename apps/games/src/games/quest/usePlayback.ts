/**
 * Plays Quest's events on the TV, one at a time and in order (shared/quest/rules.ts,
 * `QuestEvent`), each for as long as the rules gave it (`showMs`), so the TV and the game
 * keep step: a roll tumbles the die, a move hops its goat along its path a space at a time,
 * and anything else (marbles found, a Box, a duel, the Box going to its next spot) gets its
 * moment. The Box stays where the TV last showed it, like the goats. Goats stay where the
 * last event shown left them, so the board never gives away what's coming.
 *
 * Events from before the page opened aren't played: it starts with every goat where it is.
 * If the TV falls behind (it was away a moment), it catches up faster. It plays on the
 * screens' clock (src/party/clock.ts), so it holds while the host has the game paused, as
 * the game does.
 */
import { useEffect, useRef, useState } from 'react';
import { MAPS } from '../../../shared/quest/maps/index';
import { BOX_PRICE, HOP_MS, showMs, type QuestEvent, type QuestView } from '../../../shared/quest/rules';
import type { Cue } from './sound';
import { screenPerf, screenSleep } from '../../party/clock';

export interface Playback {
  /**
   * Where each goat is drawn: a space, or partway between two (`t` from 0 to 1, hopping in
   * an arc). A negative `t` slides there flat (back down the mountain, a gust, a rockslide).
   */
  at: { from: number; to: number; t: number }[];
  /** The goat hopping now, or null. */
  hopping: number | null;
  /** The event being shown that isn't a move or a roll, or null. */
  showing: QuestEvent | null;
  /** The die for the turn being played: tumbling, then landed. */
  die: { event: QuestEvent & { t: 'roll' }; rolling: boolean } | null;
  /** Marbles and Boxes as the TV has shown them so far, by goat. */
  counts: { marbles: number; boxes: number }[];
  /** The space the Box is drawn at: where it was until its delivery has played. */
  box: number;
  /**
   * The spaces the roll still has to walk, counting down a space each hop (slides don't
   * count): set by the roll, kept through a fork or the Shop, gone when the turn's over.
   */
  steps: { piece: number; left: number } | null;
}

const still = (v: QuestView) => v.pieces.map((p) => ({ from: p.at, to: p.at, t: 1 }));
const countsOf = (v: QuestView) => v.pieces.map((p) => ({ marbles: p.marbles, boxes: p.boxes }));

function cueFor(e: QuestEvent): Cue | null {
  switch (e.t) {
    case 'space':
      return e.marbles > 0 ? 'marbles' : 'thorns';
    case 'item':
      return 'item';
    case 'box':
      return e.bought ? 'box' : 'nobox';
    case 'surprise':
      return 'surprise';
    case 'duel':
      return 'duel';
    default:
      return null;
  }
}

export function usePlayback(v: QuestView, cue: (c: Cue) => void = () => {}): Playback {
  const [state, setState] = useState<Playback>(() => ({ at: still(v), hopping: null, showing: null, die: null, counts: countsOf(v), box: v.box.space, steps: null }));
  const seen = useRef(v.events.at(-1)?.n ?? 0);
  const queue = useRef<QuestEvent[]>([]);
  const busy = useRef(false);
  const alive = useRef(true);
  const latest = useRef(v);
  latest.current = v;
  const sound = useRef(cue);
  sound.current = cue;
  const reduce = useRef(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const fresh = v.events.filter((e) => e.n > seen.current);
    if (fresh.length) {
      seen.current = fresh.at(-1)!.n;
      queue.current.push(...fresh);
    }
    if (!busy.current) {
      // Nothing to play: settle on the game as it is (a goat that joined, a payout's marbles).
      if (!queue.current.length) setState((s) => ({ ...s, at: still(v), counts: countsOf(v), box: v.box.space, die: v.turn ? s.die : null, steps: stepsNow(s.steps, v) }));
      else void run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      queue.current = [];
    };
  }, []);

  async function run() {
    busy.current = true;
    while (queue.current.length && alive.current) {
      const e = queue.current.shift()!;
      // Behind: hurry.
      const speed = queue.current.length > 6 ? 0.3 : queue.current.length > 3 ? 0.65 : 1;
      if (e.t === 'move') await hop(e.piece, e.path, speed);
      else if (e.t === 'roll') {
        sound.current('roll');
        setState((s) => ({ ...s, die: { event: e, rolling: true }, steps: null }));
        await sleep(showMs(e) * 0.7 * speed);
        sound.current('land');
        setState((s) => ({ ...s, die: { event: e, rolling: false }, steps: { piece: e.piece, left: e.roll.reduce((a, b) => a + b, 0) } }));
        await sleep(showMs(e) * 0.3 * speed);
      } else {
        const c = cueFor(e);
        if (c) sound.current(c);
        setState((s) => ({ ...s, showing: e, counts: tally(s.counts, e) }));
        await sleep(showMs(e) * speed);
        setState((s) => ({ ...s, showing: null, box: e.t === 'deliver' ? e.to : s.box }));
      }
    }
    busy.current = false;
    if (!alive.current) return;
    // Settle every goat, and every count, where the game has them.
    setState((s) => ({ ...s, at: still(latest.current), counts: countsOf(latest.current), box: latest.current.box.space, hopping: null, steps: stepsNow(s.steps, latest.current) }));
  }

  async function hop(piece: number, path: number[], speed: number) {
    const map = MAPS[latest.current.map];
    for (let i = 1; i < path.length && alive.current; i++) {
      const from = path[i - 1]!;
      const to = path[i]!;
      // Not the next space along: a slide, in one long glide.
      const slide = !map.spaces[from]?.next.includes(to);
      const ms = (slide ? HOP_MS * 2.5 : HOP_MS) * speed;
      sound.current('hop');
      // One space walked: one fewer to go.
      if (!slide) setState((s) => (s.steps && s.steps.piece === piece ? { ...s, steps: { piece, left: Math.max(0, s.steps.left - 1) } } : s));
      if (reduce.current) {
        setAt(piece, { from: to, to, t: 1 });
        await sleep(ms);
        continue;
      }
      const t0 = screenPerf();
      await new Promise<void>((done) => {
        const frame = () => {
          if (!alive.current) return done();
          const t = Math.min(1, (screenPerf() - t0) / ms);
          setAt(piece, { from, to, t: slide && t < 1 ? -t : t });
          if (t < 1) requestAnimationFrame(frame);
          else done();
        };
        requestAnimationFrame(frame);
      });
    }
    if (alive.current) setState((s) => ({ ...s, hopping: null }));
  }

  function setAt(piece: number, p: { from: number; to: number; t: number }) {
    setState((s) => {
      const at = [...s.at];
      at[piece] = p;
      return { ...s, at, hopping: piece };
    });
  }

  return state;
}

/** The countdown stays while its goat's turn is on, until the last space is walked. */
function stepsNow(steps: Playback['steps'], v: QuestView): Playback['steps'] {
  return steps && steps.left > 0 && v.turn?.piece === steps.piece ? steps : null;
}

/** The counts after an event, as far as it says. Anything it doesn't say waits for the settle. */
function tally(counts: Playback['counts'], e: QuestEvent): Playback['counts'] {
  const c = counts.map((x) => ({ ...x }));
  const me = c[e.piece];
  if (!me) return counts;
  if (e.t === 'space') me.marbles = Math.max(0, me.marbles + e.marbles);
  if (e.t === 'surprise' && e.card === 'shower') c.forEach((x) => (x.marbles += e.marbles));
  if (e.t === 'surprise' && e.card === 'treasure') me.marbles += e.marbles;
  if (e.t === 'box' && e.bought) {
    me.boxes += 1;
    me.marbles = Math.max(0, me.marbles - BOX_PRICE);
  }
  return c;
}

const sleep = screenSleep;
