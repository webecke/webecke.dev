/** Connect 4 as a speed duel (docs/quest.md, "Minigames"): its own rules, 3 seconds a move. */
import { connect4 as rules } from '../../connect4';
import { speedDuel } from '../kits/duel';

export const connect4 = speedDuel({
  id: 'connect4',
  name: 'Speed Connect 4',
  how: 'Line up four before they do. You get 3 seconds a move!',
  controls: 'Tap a column to drop your disc',
  rules,
  options: { clock: 0 },
  // 42 drops at 3 seconds each, and a little over.
  maxMs: 150_000,
});
