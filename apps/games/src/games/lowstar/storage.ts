/**
 * What Lowstar keeps on this phone (localStorage, `games:lowstar:v1`): crystals, gold,
 * star shards, every hero you have and how far you've raised them, your squad, trinkets,
 * the tower floors you've cleared and how close you are to a sure 5-star summon
 * (shared/lowstar/save.ts). Nothing goes to the server, and nothing costs real money.
 */
import { emptySave, parseSave, type Save } from '../../../shared/lowstar/save';

const KEY = 'games:lowstar:v1';

export function loadSave(): Save {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw ? parseSave(JSON.parse(raw)) : emptySave();
  } catch {
    return emptySave();
  }
}

export function storeSave(s: Save): Save {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private browsing or a full phone: it plays, it just isn't kept.
  }
  return s;
}
