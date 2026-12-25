/**
 * Plays Quest's events on the TV, one at a time and in order (shared/quest/rules.ts,
 * `QuestEvent`): each move hops its goat along its path, a space at a time, and anything
 * else (marbles found, a Box, a duel) gets a moment of its own. Goats stay where the last
 * played event left them, so the board never jumps ahead of what it shows.
 *
 * Events from before the page opened aren't played: it starts with every goat where it is.
 * If the TV falls behind (it was away a moment), it catches up faster.
 */
import { useEffect, useRef, useState } from 'react';
import type { QuestEvent, QuestView } from '../../../shared/quest/rules';
import { HOP_MS, SETTLE_MS } from '../../../shared/quest/rules';

export interface Playback {
  /** Where each goat is drawn: a space, or partway between two (`t` from 0 to 1). */
  at: { from: number; to: number; t: number }[];
  /** The goat hopping now, or null. */
  hopping: number | null;
  /** The event being shown that isn't a move, or null. */
  showing: QuestEvent | null;
}

const still = (v: QuestView) => v.pieces.map((p) => ({ from: p.at, to: p.at, t: 1 }));

export function usePlayback(v: QuestView): Playback {
  const [state, setState] = useState<Playback>(() => ({ at: still(v), hopping: null, showing: null }));
  const seen = useRef(v.events.at(-1)?.n ?? 0);
  const queue = useRef<QuestEvent[]>([]);
  const busy = useRef(false);
  const latest = useRef(v);
  latest.current = v;
  const reduce = useRef(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const fresh = v.events.filter((e) => e.n > seen.current);
    if (fresh.length) {
      seen.current = fresh.at(-1)!.n;
      queue.current.push(...fresh.filter((e) => e.t !== 'roll'));
    }
    // A goat that joined, or a goat whose place changed without an event: put it where it is.
    setState((s) => (s.at.length !== v.pieces.length && !busy.current ? { ...s, at: still(v) } : s));
    if (!busy.current) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);

  useEffect(() => () => void (queue.current = []), []);

  async function run() {
    busy.current = true;
    while (queue.current.length) {
      const e = queue.current.shift()!;
      // Behind: hurry.
      const speed = queue.current.length > 4 ? 0.35 : queue.current.length > 1 ? 0.7 : 1;
      if (e.t === 'move') await hop(e.piece, e.path, speed);
      else {
        setState((s) => ({ ...s, showing: e }));
        await sleep((e.t === 'box' ? 2.6 : 1) * SETTLE_MS * speed);
        setState((s) => ({ ...s, showing: null }));
      }
    }
    busy.current = false;
    // Settle every goat where the game has it.
    setState((s) => ({ ...s, at: still(latest.current), hopping: null }));
  }

  async function hop(piece: number, path: number[], speed: number) {
    for (let i = 1; i < path.length; i++) {
      const from = path[i - 1]!;
      const to = path[i]!;
      const ms = HOP_MS * speed;
      if (reduce.current) {
        setAt(piece, { from: to, to, t: 1 });
        await sleep(ms);
        continue;
      }
      const t0 = performance.now();
      await new Promise<void>((done) => {
        const frame = (now: number) => {
          const t = Math.min(1, (now - t0) / ms);
          setAt(piece, { from, to, t });
          if (t < 1) requestAnimationFrame(frame);
          else done();
        };
        requestAnimationFrame(frame);
      });
    }
    setState((s) => ({ ...s, hopping: null }));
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
