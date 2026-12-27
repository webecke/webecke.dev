/**
 * Whether a game's tutorial card should show by itself: once per person. What they've
 * seen is an account save (shared/tutorials-seen.ts), and a game they have progress in
 * counts as seen too, so nobody is taught a game they already play.
 */
import { browserStorage, knownUser, slotKey, whoAmI, type KV } from '@webecke/sdk/offline';
import type { GameId } from '../../shared/games';
import { SAVE_KEYS, type SaveId } from '../../shared/saves';
import { TUTORIALS_SEEN } from '../../shared/tutorials-seen';
import { localSave, syncSaves } from '../saves';
import { keysStartingWith } from '../waiting';

const save = localSave('tutorials-seen', TUTORIALS_SEEN);

/** The saves that show someone has played a game. The other games keep none. */
const PROGRESS: Partial<Record<GameId, SaveId[]>> = {
  gatecrash: ['gatecrash'],
  chalice: ['chalice-record'],
  ember: ['ember-record'],
  beacon: ['beacon'],
  pulse: ['pulse-bests'],
  weave: ['weave'],
  lowstar: ['lowstar'],
  rounds: ['rounds-progress', 'rounds-custom'],
  maki: ['maki'],
  dash: ['dash-best'],
  parry: ['parry-best'],
  slinger: ['slinger-best'],
  tiles: ['tiles-best'],
  buzzybee: ['buzzybee-best'],
  puppatch: ['puppatch-best'],
  turkeytrot: ['turkeytrot-best'],
  conductor: ['conductor-meadow-best', 'conductor-mesa-best', 'conductor-harbor-best', 'conductor-spiral-best', 'conductor-central-best'],
  waddle: ['waddle-progress'],
  birdle: ['birdle-days'],
  gemnook: ['gemnook'],
  wordwood: ['wordwood'],
  ninefold: ['ninefold'],
  nightshift: ['nightshift'],
  bannerfall: ['bannerfall'],
};

/**
 * The copies of a save on this phone that say something about whoever is using it: their
 * own, and the guest's (theirs at the next claim). With nobody signed in, everyone's, so
 * signing out doesn't bring the cards back.
 */
function copies(id: SaveId, kv: KV | null): string[] {
  const base = SAVE_KEYS[id];
  const owner = knownUser(kv)?.id;
  const keys = owner ? [slotKey(base, owner)] : keysStartingWith(`${base}@`).filter((k) => !k.endsWith('#sync'));
  return [base, ...keys].map((k) => kv?.getItem(k)).filter((v): v is string => v != null);
}

function parsed(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Whether this person has seen the game's tutorial, or played it, as far as this phone knows. */
export function hasSeen(id: GameId): boolean {
  const kv = browserStorage();
  try {
    return copies('tutorials-seen', kv).some((raw) => TUTORIALS_SEEN.parse(parsed(raw)).includes(id)) || (PROGRESS[id] ?? []).some((s) => copies(s, kv).length > 0);
  } catch {
    return false;
  }
}

export function markSeen(id: GameId): void {
  const seen = save.load();
  if (!seen.includes(id)) save.store([...seen, id]);
}

/** How long a card waits to hear from the account: with a weak signal it shows anyway. */
const WAIT_MS = 3000;

/** Finds out who's here and brings in their account's saves, so a new phone knows what they've seen. */
async function askAccount(): Promise<void> {
  const who = await whoAmI();
  if (who && who !== 'offline') await syncSaves();
}

/** Whether to show the game's card by itself now. Only asks the account if this phone hasn't seen it. */
export async function shouldShow(id: GameId, ask: () => Promise<unknown> = askAccount, waitMs = WAIT_MS): Promise<boolean> {
  if (hasSeen(id)) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([ask().catch(() => {}), new Promise((done) => (timer = setTimeout(done, waitMs)))]);
  clearTimeout(timer);
  return !hasSeen(id);
}
