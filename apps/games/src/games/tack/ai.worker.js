/**
 * The computer's thinking, off the page's main thread, so the board never freezes while
 * it thinks (useComputer.ts starts this). Gets { id, game, level }, answers { id, move }.
 */
import { HARD_TIME_MS, chooseMove } from '../../../shared/tack/ai';
const scope = self;
scope.onmessage = (e) => {
    const { id, game, level } = e.data;
    const move = chooseMove(game, level, level === 'hard' ? { timeMs: HARD_TIME_MS } : {});
    scope.postMessage({ id, move });
};
