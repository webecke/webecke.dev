/**
 * What Night Shift keeps (`games:nightshift:v1`): the best score and the furthest tower
 * (shared/nightshift/save.ts). It's an account save (src/saves.ts): on the phone for each
 * person, and in their account once they're signed in.
 */
import { NIGHTSHIFT_SAVE, type Record } from '../../../shared/nightshift/save';
import { localSave } from '../../saves';

const save = localSave('nightshift', NIGHTSHIFT_SAVE);

export const loadRecord = (): Record => save.load();

export const saveRecord = (r: Record): Record => save.store(r);
