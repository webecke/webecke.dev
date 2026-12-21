/**
 * What Downshaft keeps (`games:downshaft:v1`): the best score and the furthest tower
 * (shared/downshaft/save.ts). It's an account save (src/saves.ts): on the phone for each
 * person, and in their account once they're signed in.
 */
import { DOWNSHAFT_SAVE, type Record } from '../../../shared/downshaft/save';
import { localSave } from '../../saves';

const save = localSave('downshaft', DOWNSHAFT_SAVE);

export const loadRecord = (): Record => save.load();

export const saveRecord = (r: Record): Record => save.store(r);
