/**
 * What Gatecrash keeps (`games:gatecrash:v1`): stars on each level won, coins, and
 * upgrades (shared/gatecrash/progress.ts). It's an account save (src/saves.ts): on the
 * phone for each person, and in their account once they're signed in.
 */
import { GATECRASH_SAVE, type Progress } from '../../../shared/gatecrash/progress';
import { localSave } from '../../saves';

const save = localSave('gatecrash', GATECRASH_SAVE);

export const loadProgress = (): Progress => save.load();

export const saveProgress = (p: Progress): Progress => save.store(p);
