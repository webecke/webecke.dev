/**
 * What waits on this phone to go to the server: Birdle's finished days, the arcade games'
 * runs, Tack's games against the computer. Each sits in the SDK's outbox
 * (`@webecke/sdk/outbox`), stamped with whoever was signed in when it was played, and goes
 * only to that person's account. One played with nobody signed in is the guest's: the
 * next person to sign in on this phone claims it, and it goes marked `claimed: true`, so
 * the server keeps it only if it can't set them back (a loss, say).
 *
 * Waddles' solves use the outbox directly (src/games/waddle/), as a round's page sends its
 * own and wants the answer.
 */
import { knownUser } from '@webecke/sdk/offline';
import { createOutbox } from '@webecke/sdk/outbox';

/** What's sent: the thing itself, marked when a guest's was claimed. */
export type Claimed<T> = T & { claimed?: true };

export interface Waiting<T> {
  /**
   * Keeps `body` to send, for whoever is signed in here (or the guest). One already
   * waiting with the same id for them is replaced, or, with `combine`, combined with it.
   */
  add(id: string, body: T, combine?: (waiting: T, next: T) => T): void;
  /** What would go for whoever is signed in here, theirs and the guest's, oldest first. */
  list(): T[];
  /**
   * Sends what's waiting for whoever the gate says is signed in, oldest first, with `post`.
   * A 401 or no signal stops (the rest wait for next time); a 408, 429 or 5xx stops too,
   * to try later; any other 4xx is turned down for good and dropped. Returns how many went.
   */
  send(post: (body: Claimed<T>) => Promise<unknown>): Promise<number>;
}

export interface WaitingOptions<T> {
  /** Checks one read back. */
  isBody: (v: unknown) => v is T;
  /**
   * Moves what waited under the game's own keys before the outbox into it, as the guest's
   * (nobody knows whose it was), and removes those keys.
   */
  moveOld?: (add: (id: string, body: T, at?: number) => void) => void;
  /** The most kept at once. Default 500. */
  max?: number;
}

export function waiting<T>(name: string, options: WaitingOptions<T>): Waiting<T> {
  const box = createOutbox<T>(name, { isBody: options.isBody, ...(options.max && { max: options.max }) });
  // Cheap once there's nothing left to move, so it runs before each use: another tab
  // running an older page could still be writing the old keys.
  const moveOld = () => {
    if (!options.moveOld) return;
    try {
      options.moveOld((id, body, at) => box.add(id, body, { owner: null, ...(at !== undefined && { at }) }));
    } catch {
      // No storage: nothing to move.
    }
  };

  return {
    add(id, body, combine) {
      moveOld();
      box.add(id, body, combine ? { combine } : {});
    },
    list() {
      moveOld();
      return box.waitingFor(knownUser()?.id ?? null).map((e) => e.body);
    },
    async send(post) {
      moveOld();
      let sent = 0;
      await box.send(async (body, info) => {
        await post(info.claimed ? { ...body, claimed: true } : (body as Claimed<T>));
        sent++;
      });
      return sent;
    },
  };
}

/** Every localStorage key that starts with `prefix`. */
export function keysStartingWith(prefix: string): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) out.push(key);
    }
  } catch {
    // No storage.
  }
  return out;
}
