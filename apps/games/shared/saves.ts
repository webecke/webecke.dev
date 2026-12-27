/**
 * Account saves: each game's progress kept on the phone, and for someone signed in, in
 * their account too (`game_saves`, `migrations/0023`), so it's not only in one browser
 * and a phone picks up where another left off.
 *
 * A save is one document per person (their stars, coins, best scores…), kept on the
 * phone under its key in `SAVE_KEYS` and sent whole. Each save says how to read one back
 * (`parse`: anything odd is put right) and how to put two together (`merge`).
 *
 * `merge` never goes backwards: it keeps the most stars, the best score, the furthest
 * level, every hero and every upgrade either side has. It's used when two copies went
 * their own ways (two phones played before either sent), and when a guest's progress on
 * this phone is claimed by the person who signs in next. When only one copy moved on,
 * the newer one simply wins (spending coins is fine), by the save's `rev`.
 *
 * The specs themselves are in `save-specs.ts` (the Worker needs them all; a page loads
 * only its own game's). This file has only what every page needs: the ids and keys.
 */

/** Every save, by its id in the API (`/api/saves/<id>`) and the database. */
export const SAVE_IDS = ['gatecrash', 'chalice-record', 'ember-record', 'beacon', 'pulse-bests', 'weave', 'lowstar', 'rounds-progress', 'rounds-custom', 'maki', 'dash-best', 'parry-best', 'slinger-best', 'tiles-best', 'buzzybee-best', 'puppatch-best', 'turkeytrot-best', 'conductor-meadow-best', 'conductor-mesa-best', 'conductor-harbor-best', 'conductor-spiral-best', 'conductor-central-best', 'waddle-progress', 'birdle-days', 'gemnook', 'wordwood', 'ninefold', 'favorites', 'nightshift', 'bannerfall', 'gambit', 'tutorials-seen'] as const;
export type SaveId = (typeof SAVE_IDS)[number];

export const isSaveId = (v: unknown): v is SaveId => typeof v === 'string' && (SAVE_IDS as readonly string[]).includes(v);

/**
 * Where each is kept on the phone: the guest's under the key itself, each person's under
 * `<key>@<user id>` (slotKey in @webecke/sdk/offline). These are the keys the games used
 * before saves had owners, so what was on a phone is the guest's, for whoever signs in next.
 */
export const SAVE_KEYS: Record<SaveId, string> = {
  gatecrash: 'games:gatecrash:v1',
  'chalice-record': 'games:chalice:v1:record',
  'ember-record': 'games:ember:v1:record',
  beacon: 'games:beacon:v1:save',
  'pulse-bests': 'games:pulse:v1:bests',
  weave: 'games:weave:levels:v1',
  lowstar: 'games:lowstar:v1',
  'rounds-progress': 'games:rounds:v1:progress',
  'rounds-custom': 'games:rounds:v1:custom',
  maki: 'games:maki:v4:progress',
  'dash-best': 'games:dash:v1:best',
  'parry-best': 'games:parry:v1:best',
  'slinger-best': 'games:slinger:v1:best',
  'tiles-best': 'games:tiles:v1:best',
  'buzzybee-best': 'games:buzzybee:v1:best',
  'puppatch-best': 'games:puppatch:v1:best',
  'turkeytrot-best': 'games:turkeytrot:v1:best',
  'conductor-meadow-best': 'games:conductor-meadow:v1:best',
  'conductor-mesa-best': 'games:conductor-mesa:v1:best',
  'conductor-harbor-best': 'games:conductor-harbor:v1:best',
  'conductor-spiral-best': 'games:conductor-spiral:v1:best',
  'conductor-central-best': 'games:conductor-central:v1:best',
  'waddle-progress': 'games:waddle:v1:progress',
  'birdle-days': 'games:birdle:v1:days',
  gemnook: 'games:gemnook:v1',
  wordwood: 'games:wordwood:v1',
  ninefold: 'games:ninefold:v1',
  favorites: 'games:favorites:v1',
  nightshift: 'games:nightshift:v1',
  bannerfall: 'games:bannerfall:v1',
  gambit: 'games:gambit:v1',
  'tutorials-seen': 'games:tutorials-seen:v1',
};

export interface SaveSpec<T> {
  /** A save read back, from the phone or the database: anything odd put right, nothing at all an empty one. */
  parse(raw: unknown): T;
  /** Two copies put together, keeping the best of each: never less than either. */
  merge(a: T, b: T): T;
  /**
   * A copy that's out of date however it was sent (Waddles: one from before a wipe). The
   * account merges it with what it has, even when the copy grew from the account's own,
   * so it never replaces anything.
   */
  stale?(raw: unknown): boolean;
}

/** The most a save may be, as JSON. */
export const SAVE_MAX_BYTES = 200_000;

/** What `/api/saves` answers: each of the person's saves and its revision. */
export interface SaveRecord {
  data: unknown;
  rev: number;
}
export type SavesAnswer = { saves: Partial<Record<SaveId, SaveRecord>> };

/** What the phone sends to `PUT /api/saves/<id>`. */
export interface SavePut {
  /** Whose copy this is (`knownUser()`): the server refuses it if that's not who's signed in. */
  owner: string;
  /** The revision this copy grew from: 0 if it never came from the account. */
  base: number;
  data: unknown;
}

// ---------- small helpers for specs ----------

/** A whole number from 0 up (at most `max`), or 0. */
export const whole = (n: unknown, max = Number.MAX_SAFE_INTEGER): number => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.min(max, Math.floor(n)) : 0);

/** The higher of each number in two records, every key either has. */
export function maxEach<K extends string>(a: Record<K, number>, b: Record<K, number>): Record<K, number> {
  const out = { ...a } as Record<K, number>;
  for (const [k, v] of Object.entries(b) as [K, number][]) out[k] = Math.max(out[k] ?? 0, v);
  return out;
}

/** The higher of each place in two lists, as long as the longer one. */
export const maxList = (a: number[], b: number[]): number[] => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => Math.max(a[i] ?? 0, b[i] ?? 0));
