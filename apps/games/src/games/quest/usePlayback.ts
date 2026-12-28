/**
 * Plays Quest's events on the TV, one at a time and in order (shared/quest/rules.ts,
 * `QuestEvent`), each for as long as the rules gave it (`showMs`), so the TV and the game
 * keep step: a roll tumbles the die, a move hops its goat along its path a space at a time,
 * and anything else (marbles found, a Box, a duel, the Box going to its next spot) gets its
 * moment. The Box stays where the TV last showed it, like the goats. Goats stay where the
 * last event shown left them, so the board never gives away what's coming.
 *
 * A walk hops a space at a time, `HOP_MS` each, on one steady clock (so a long walk ends
 * when the rules expect, not a frame late a hop); a slide glides the whole way in
 * `slideMs`. The board draws each hop and slide from `at` (`board/motion.ts`).
 *
 * Each event's sound is set ahead, when what comes next is known, so it's heard as the
 * picture shows it (`CueLine`, src/party/ahead.ts): the die's landing, every hop, and what a goat
 * finds where the walk ends. A hop sounds as the goat starts it.
 *
 * Events from before the page opened aren't played: it starts with every goat where it is.
 * It keeps its own count of when it should have shown everything (as the rules do,
 * `showUntil`), and if it falls behind that (it was away a moment), it catches up faster.
 */
import { useEffect, useRef, useState } from 'react';
import { MAPS } from '../../../shared/quest/maps/index';
import { BOX_PRICE, showMs, type QuestEvent, type QuestView } from '../../../shared/quest/rules';
import { AIR, movePlan, slideAlong, wayLength } from './board/motion';
import { CueLine } from './cueLine';
import type { Cue } from './sound';
import { screenPerf, screenSleep } from '../../party/clock';

export interface Playback {
  /**
   * Where each goat is drawn: a space, or partway between two. `t` from 0 to 1 is how far
   * through a hop it is (`hopPose` shapes it); a negative `t` is how far along a slide's leg
   * it is (back down the mountain, a rockslide, a gust). `stop`: it'll stand where this leg
   * ends (the end of the walk, or a fork or the Shop on the way), so whoever is there makes room.
   */
  at: GoatAt[];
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
   * count): set by the roll, kept through a fork, the Shop or the Box, gone when the turn's
   * over. A page that opens (or reloads) while someone's choosing takes it from the game.
   */
  steps: { piece: number; left: number } | null;
  /** A slide being shown: where it started and where it ends, for the camera to show both. */
  trip: { from: number; to: number } | null;
}

export interface GoatAt {
  from: number;
  to: number;
  t: number;
  stop?: boolean;
  /** On a slide: how far through the whole slide it is (0 to 1). */
  slide?: number;
  /** Blown straight through the air (a gust), not along the way. */
  blown?: boolean;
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
    case 'roll':
      return 'roll';
    case 'move':
      return e.path.length > 1 ? 'hop' : null;
    default:
      return null;
  }
}

export function usePlayback(v: QuestView, cue: (c: Cue, inMs?: number) => (() => unknown) | void = () => {}): Playback {
  const [state, setState] = useState<Playback>(() => ({ at: still(v), hopping: null, showing: null, die: null, counts: countsOf(v), box: v.box.space, steps: stepsOf(v), trip: null }));
  const seen = useRef(v.events.at(-1)?.n ?? 0);
  const queue = useRef<QuestEvent[]>([]);
  /** When the TV should have shown everything queued (screenPerf(), which holds while paused, as the rules' clock does). */
  const due = useRef(0);
  const busy = useRef(false);
  const alive = useRef(true);
  const latest = useRef(v);
  latest.current = v;
  const sound = useRef(cue);
  sound.current = cue;
  const line = useRef<CueLine>(null!);
  line.current ??= new CueLine((c, inMs) => sound.current(c, inMs));
  /** When the event being shown ends, on the screens' clock. */
  const ends = useRef(0);
  const reduce = useRef(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const fresh = v.events.filter((e) => e.n > seen.current);
    if (fresh.length) {
      seen.current = fresh.at(-1)!.n;
      queue.current.push(...fresh);
      due.current = Math.max(due.current, screenPerf()) + fresh.reduce((sum, e) => sum + showMs(e), 0);
      if (busy.current) cueNext();
    }
    if (!busy.current) {
      // Nothing to play: settle on the game as it is (a goat that joined, a payout's marbles).
      if (!queue.current.length) setState((s) => ({ ...s, at: still(v), counts: countsOf(v), box: v.box.space, die: v.turn ? s.die : null, steps: stepsOf(v) }));
      else void run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      line.current.stop();
      queue.current = [];
    };
  }, []);

  /** Sets the sound of the event after this one, once it's known. */
  function cueNext() {
    const next = queue.current[0];
    if (next) line.current.next(next.n, cueFor(next), ends.current - screenPerf());
  }

  async function run() {
    busy.current = true;
    while (queue.current.length && alive.current) {
      // Behind (it was away a moment): hurry, to finish when the rules expect.
      const owed = queue.current.reduce((sum, q) => sum + showMs(q), 0);
      const left = due.current - screenPerf();
      const speed = left >= owed - 30 ? 1 : Math.max(0.3, left / owed);
      const e = queue.current.shift()!;
      line.current.start(e.n, cueFor(e));
      const lasts = (e.t === 'move' ? movePlan(MAPS[latest.current.map], e).ms : showMs(e)) * speed;
      ends.current = screenPerf() + lasts;
      cueNext();
      if (e.t === 'move') await move(e.piece, e.path, !!e.slide, !!e.blown, speed);
      else if (e.t === 'roll') {
        line.current.later('land', lasts * 0.7);
        setState((s) => ({ ...s, die: { event: e, rolling: true }, steps: null }));
        await sleep(showMs(e) * 0.7 * speed);
        setState((s) => ({ ...s, die: { event: e, rolling: false }, steps: { piece: e.piece, left: e.roll.reduce((a, b) => a + b, 0) } }));
        await sleep(showMs(e) * 0.3 * speed);
      } else {
        setState((s) => ({ ...s, showing: e, counts: tally(s.counts, e) }));
        await sleep(showMs(e) * speed);
        setState((s) => ({ ...s, showing: null, box: e.t === 'deliver' ? e.to : s.box }));
      }
    }
    busy.current = false;
    if (!alive.current) return;
    // Settle every goat, and every count, where the game has them.
    setState((s) => ({ ...s, at: still(latest.current), counts: countsOf(latest.current), box: latest.current.box.space, hopping: null, steps: stepsOf(latest.current) }));
  }

  /** A move on its own clock: hops of `HOP_MS`, or one slide of `slideMs`, scaled by `speed`. */
  async function move(piece: number, path: number[], slid: boolean, blown: boolean, speed: number) {
    const map = MAPS[latest.current.map];
    const legs = path.length - 1;
    if (legs < 1) return;
    const plan = movePlan(map, { path, ...(slid ? { slide: true } : {}) });
    if (plan.slide) return glide(piece, path, plan.ms * speed, blown);
    const ms = (plan.ms / legs) * speed;
    const t0 = screenPerf();
    // The first hop is the event's own sound.
    for (let i = 1; i < legs; i++) line.current.later('hop', i * ms);
    let landed = 0;
    // One space landed on: one fewer to go.
    const land = (n: number) => {
      for (; landed < n; landed++) setState((s) => (s.steps && s.steps.piece === piece ? { ...s, steps: { piece, left: Math.max(0, s.steps.left - 1) } } : s));
    };
    if (reduce.current) {
      // Step by step, no arcs.
      for (let i = 1; i <= legs && alive.current; i++) {
        setAt(piece, { from: path[i]!, to: path[i]!, t: 1 });
        land(i);
        await sleep(t0 + i * ms - screenPerf());
      }
      return settleHop(piece);
    }
    await frames((now) => {
      const k = (now - t0) / ms;
      const i = Math.min(legs - 1, Math.floor(Math.max(0, k)));
      // Counted as it touches down, not once it's done springing back.
      land(Math.min(legs, Math.floor(Math.max(0, k + 1 - AIR[1]))));
      const done = k >= legs;
      setAt(piece, { from: path[i]!, to: path[i + 1]!, t: done ? 1 : Math.min(1, Math.max(0, k - i)), stop: i === legs - 1 });
      return done;
    });
    land(legs);
    settleHop(piece);
  }

  /**
   * A slide along `path` in `ms`: eased in and out over its whole length, legs by how long
   * each is. `blown`: straight through the air instead (a gust).
   */
  async function glide(piece: number, path: number[], ms: number, blown: boolean) {
    const map = MAPS[latest.current.map];
    const legs = path.length - 1;
    if (reduce.current) {
      setAt(piece, { from: path[legs]!, to: path[legs]!, t: 1 });
      await sleep(ms);
      return settleHop(piece);
    }
    setState((s) => ({ ...s, trip: { from: path[0]!, to: path[legs]! } }));
    const lens = path.slice(1).map((s, i) => Math.max(1, wayLength(map, path[i]!, s)));
    const total = lens.reduce((a, b) => a + b, 0);
    const t0 = screenPerf();
    await frames((now) => {
      const p = Math.min(1, Math.max(0, (now - t0) / ms));
      let d = slideAlong(p) * total;
      let i = 0;
      while (i < legs - 1 && d > lens[i]!) d -= lens[i++]!;
      const f = Math.min(1, d / lens[i]!);
      // Within the leg it's on: −0 to −1; landed, standing at the end.
      setAt(piece, p >= 1 ? { from: path[i]!, to: path[i + 1]!, t: 1, stop: true } : { from: path[i]!, to: path[i + 1]!, t: -Math.max(0.0001, f), stop: i === legs - 1, slide: p, ...(blown ? { blown } : {}) });
      return p >= 1;
    });
    settleHop(piece);
  }

  /** Calls `step` every frame until it says it's done (or the page goes). */
  function frames(step: (now: number) => boolean): Promise<void> {
    return new Promise<void>((done) => {
      const frame = () => {
        if (!alive.current) return done();
        // On the screens' clock, so a move holds while the game is paused. Each step counts
        // from its start no lower than 0.
        if (step(screenPerf())) done();
        else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }

  function settleHop(piece: number) {
    if (alive.current) setState((s) => (s.hopping === piece || s.trip ? { ...s, hopping: s.hopping === piece ? null : s.hopping, trip: null } : s));
  }

  function setAt(piece: number, p: GoatAt) {
    setState((s) => {
      const at = [...s.at];
      at[piece] = p;
      return { ...s, at, hopping: piece };
    });
  }

  return state;
}

/** The spaces still to walk as the game has it: once everything has played, the TV shows just that. */
function stepsOf(v: QuestView): Playback['steps'] {
  return v.turn && v.turn.left > 0 ? { piece: v.turn.piece, left: v.turn.left } : null;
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
