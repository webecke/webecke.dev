/**
 * What Lowstar keeps (`games:lowstar:v1`): crystals, gold, star shards, every hero you
 * have and how far you've raised them, your squad, trinkets, the tower floors you've
 * cleared and how close you are to a sure 5-star summon (shared/lowstar/save.ts). It's an
 * account save (src/saves.ts, shared/lowstar/account-save.ts): on the phone for each
 * person, and in their account once they're signed in. Nothing costs real money.
 */
import { LOWSTAR_SAVE } from '../../../shared/lowstar/account-save';
import type { Save } from '../../../shared/lowstar/save';
import { localSave } from '../../saves';

const save = localSave('lowstar', LOWSTAR_SAVE);

export const loadSave = (): Save => save.load();

export const storeSave = (s: Save): Save => save.store(s);
