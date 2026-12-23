/**
 * How far you've got in Gem Nook (`games:gemnook:v1`): levels finished, in order.
 * It's an account save (src/saves.ts): on the phone for each person, and in their
 * account once they're signed in.
 */
import { isLevelNumber } from '../../../shared/gemnook-levels';
import { GEMNOOK_SAVE, type Progress } from '../../../shared/gemnook-save';
import { localSave } from '../../saves';

export { emptyProgress, type Progress } from '../../../shared/gemnook-save';

const save = localSave('gemnook', GEMNOOK_SAVE);

export const loadProgress = (): Progress => save.load();

/** The next level to play: the first not finished. There is no last level. */
export function nextLevel(p: Progress): number {
  return p.done + 1;
}

export const isOpen = (p: Progress, n: number) => isLevelNumber(n) && n <= p.done + 1;

/** Keep a win: the furthest level only ever goes up. */
export function recordWin(n: number): Progress {
  const p = loadProgress();
  return save.store({ done: Math.max(p.done, n) });
}
