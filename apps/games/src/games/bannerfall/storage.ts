/**
 * What Bannerfall keeps (`games:bannerfall:v1`): campaign stars, forge levels, your
 * loadout and your record (shared/bannerfall/save.ts). An account save (src/saves.ts): on
 * the phone for each person, and in their account once they're signed in. Also, on this
 * phone only, this page's own made-up id for online games, so it gets its seat back.
 */
import { BANNERFALL_SAVE, type Progress } from '../../../shared/bannerfall/save';
import { localSave } from '../../saves';

const save = localSave('bannerfall', BANNERFALL_SAVE);

export const loadProgress = (): Progress => save.load();
export const saveProgress = (p: Progress): Progress => save.store(p);

const PAGE_KEY = 'games:bannerfall:page:v1';

/** This phone's own id for online games (not secret: it only keeps a seat). */
export function pageId(): string {
  try {
    const old = localStorage.getItem(PAGE_KEY);
    if (old && /^[a-zA-Z0-9]{16,40}$/.test(old)) return old;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
    localStorage.setItem(PAGE_KEY, id);
    return id;
  } catch {
    return 'guest' + Math.random().toString(36).slice(2, 14).padEnd(12, '0');
  }
}
