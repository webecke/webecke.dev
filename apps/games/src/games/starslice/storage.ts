/**
 * What Star Slice keeps on this phone (localStorage, `games:starslice:v1:`): how many
 * levels you've finished (`done`), for each person who plays here (`done@<user id>`, or
 * `done` for whoever isn't signed in). The next person to sign in takes the guest's, if
 * it's further than their own. Signed in, it goes up to the leaderboard, and the
 * account's comes back, so a phone picks up where another left off.
 */
import { isLevelsDone, type StarsliceProgress } from '../../../shared/starslice/board';
import { LEVEL_COUNT } from '../../../shared/starslice/levels';
import { claimGuestSlot, knownUser, slotKey } from '@webecke/sdk/offline';
import { api } from '../../api';

const DONE = 'games:starslice:v1:done';

const count = (raw: string | null) => {
  const v = Number(raw);
  return isLevelsDone(v) ? v : 0;
};

/** Where the levels finished of whoever is signed in here are kept (the guest's handed to them first). */
function doneKey(): string {
  const owner = knownUser()?.id ?? null;
  if (owner) claimGuestSlot(DONE, owner, (mine, guest) => String(Math.max(count(mine), count(guest))));
  return slotKey(DONE, owner);
}

/** Levels finished on this phone by whoever is signed in here, 0 to LEVEL_COUNT. */
export function loadDone(): number {
  try {
    const v = Number(globalThis.localStorage?.getItem(doneKey()));
    return isLevelsDone(v) ? v : 0;
  } catch {
    return 0;
  }
}

/** Raises the levels finished on this phone (never lowers it); returns the new count. */
export function saveDone(done: number): number {
  const next = Math.max(loadDone(), Math.min(LEVEL_COUNT, Math.floor(done)));
  try {
    globalThis.localStorage?.setItem(doneKey(), String(next));
  } catch {
    // Private browsing or a full phone: it plays, it just isn't kept.
  }
  return next;
}

/** The next level to play: the one after the last finished, or the last level once they all are. */
export const nextLevel = (done: number) => Math.min(done + 1, LEVEL_COUNT);

/**
 * Shares this phone's progress with the account, and takes the account's if it's further.
 * Fails (signed out, offline) and the phone keeps its own until next time.
 */
export async function shareDone(): Promise<number> {
  const got = await api<StarsliceProgress>('/api/starslice/progress', { method: 'POST', body: JSON.stringify({ done: loadDone() }) });
  return saveDone(got.done);
}
