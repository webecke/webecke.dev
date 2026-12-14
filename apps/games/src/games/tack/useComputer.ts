/**
 * The computer player, thinking in a Web Worker (ai.worker.ts). `think` answers with its
 * move, never sooner than a short pause, so its turn feels like a turn.
 */
import { useCallback, useEffect, useRef } from 'react';
import { HARD_TIME_MS, chooseMove, type Level } from '../../../shared/tack/ai';
import type { Game } from '../../../shared/tack/rules';

const PAUSE_MS = 450;

const onPage = (game: Game, level: Level) => chooseMove(game, level, level === 'hard' ? { timeMs: HARD_TIME_MS } : {});

export function useComputer(): (game: Game, level: Level) => Promise<number | null> {
  const worker = useRef<Worker | null>(null);
  const waiting = useRef(new Map<number, { game: Game; level: Level; resolve: (move: number | null) => void }>());
  const next = useRef(0);
  const broken = useRef(false);

  useEffect(() => {
    const pending = waiting.current;
    return () => {
      worker.current?.terminate();
      worker.current = null;
      pending.clear();
    };
  }, []);

  return useCallback(async (game: Game, level: Level) => {
    const started = performance.now();
    let move: number | null;
    try {
      if (broken.current) throw new Error('no worker');
      if (!worker.current) {
        worker.current = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' });
        worker.current.onmessage = (e: MessageEvent<{ id: number; move: number | null }>) => {
          waiting.current.get(e.data.id)?.resolve(e.data.move);
          waiting.current.delete(e.data.id);
        };
        // The worker couldn't load or crashed: think on the page instead, from now on.
        worker.current.onerror = () => {
          for (const w of waiting.current.values()) w.resolve(onPage(w.game, w.level));
          waiting.current.clear();
          broken.current = true;
        };
      }
      const id = ++next.current;
      const w = worker.current;
      move = await new Promise<number | null>((resolve) => {
        waiting.current.set(id, { game, level, resolve });
        w.postMessage({ id, game, level });
      });
    } catch {
      // No Web Workers here: think on the page instead (it may pause briefly).
      move = onPage(game, level);
    }
    const left = PAUSE_MS - (performance.now() - started);
    if (left > 0) await new Promise((r) => setTimeout(r, left));
    return move;
  }, []);
}
