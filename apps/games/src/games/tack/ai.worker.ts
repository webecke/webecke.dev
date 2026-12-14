/**
 * The computer's thinking, off the page's main thread, so the board never freezes while
 * it thinks (useComputer.ts starts this). Gets { id, game, level }, answers { id, move }.
 */
import { HARD_TIME_MS, chooseMove, type Level } from '../../../shared/tack/ai';
import type { Game } from '../../../shared/tack/rules';

const scope = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage: (m: unknown) => void };

scope.onmessage = (e: MessageEvent<{ id: number; game: Game; level: Level }>) => {
  const { id, game, level } = e.data;
  const move = chooseMove(game, level, level === 'hard' ? { timeMs: HARD_TIME_MS } : {});
  scope.postMessage({ id, move });
};
