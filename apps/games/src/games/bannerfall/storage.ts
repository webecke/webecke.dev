/**
 * What Bannerfall keeps (`games:bannerfall:v1`): campaign stars, forge levels, your
 * loadout and your record (shared/bannerfall/save.ts). An account save (src/saves.ts): on
 * the phone for each person, and in their account once they're signed in.
 */
import { BANNERFALL_SAVE, type Progress } from '../../../shared/bannerfall/save';
import { localSave } from '../../saves';

const save = localSave('bannerfall', BANNERFALL_SAVE);

export const loadProgress = (): Progress => save.load();
export const saveProgress = (p: Progress): Progress => save.store(p);
