/**
 * What Gatecrash keeps on this phone (localStorage, `games:gatecrash:v1`): stars on each
 * level won, coins, and upgrades (shared/gatecrash/progress.ts). Nothing goes to the
 * server.
 */
import { emptyProgress, parseProgress, type Progress } from '../../../shared/gatecrash/progress';

const KEY = 'games:gatecrash:v1';

export function loadProgress(): Progress {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw ? parseProgress(JSON.parse(raw)) : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(p: Progress): Progress {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(p));
  } catch {
    // Private browsing or a full phone: it plays, it just isn't kept.
  }
  return p;
}
