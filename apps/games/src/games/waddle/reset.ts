/**
 * Wiping your Waddles records: everything the leader birds have for you (if signed in)
 * and everything this phone keeps about how you've played. Hidden in the tutorial (a
 * double tap on "row" in its first step; src/tutorial/Tutorial.tsx), with a confirm first.
 */
import { ApiError, api } from '../../api';
import { forgetPlay } from './storage';

/** `everywhere`: the leader birds and this phone; `phone`: signed out, so this phone only. */
export type Wiped = 'everywhere' | 'phone';

export async function wipeWaddle(): Promise<Wiped> {
  try {
    await api('/api/waddle/reset', { method: 'POST', body: '{}' });
  } catch (e) {
    // Signed out: there's nothing of yours on the leader birds to reach, so wipe the phone.
    if (!(e instanceof ApiError && e.status === 401)) throw e;
    forgetPlay();
    return 'phone';
  }
  // Only once the server has: if it fails, nothing is lost and it can be tried again.
  forgetPlay();
  return 'everywhere';
}
