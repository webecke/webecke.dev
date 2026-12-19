/**
 * What Rounds keeps (keys start `games:rounds:v1:`): your progress (`progress`: each
 * case's attempts and best run, each diagnosis's mastery) and the cases you've written
 * (`custom`: an array of case JSON, checked again when read). Both are account saves
 * (src/saves.ts, shared/rounds/save.ts): on the phone for each person, and in their
 * account once they're signed in.
 */
import { emptyProgress, type Progress, type RoundsCase } from '../../../shared/rounds/rules';
import { ROUNDS_CUSTOM, ROUNDS_PROGRESS } from '../../../shared/rounds/save';
import { localSave } from '../../saves';

const progress = localSave('rounds-progress', ROUNDS_PROGRESS);
const custom = localSave('rounds-custom', ROUNDS_CUSTOM);

export const loadProgress = (): Progress => progress.load();

export function saveProgress(p: Progress) {
  progress.store(p);
}

/**
 * Starts progress over, in the account too once it goes up. Saves never go backwards
 * when two copies meet, so progress another phone sent that this one hadn't seen yet
 * comes back.
 */
export function clearProgress() {
  // Read first, so the empty one replaces this phone's copy rather than merging into it.
  progress.load();
  progress.store(emptyProgress());
}

/** The cases you've written that still check out. */
export const loadCustom = (): RoundsCase[] => custom.load();

export function saveCustom(list: RoundsCase[]) {
  custom.store(list);
}
