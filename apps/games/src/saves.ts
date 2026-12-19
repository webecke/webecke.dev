/**
 * Account saves on the phone (see shared/saves.ts). Each game's storage keeps its save
 * through `localSave()`, and `syncSaves()` keeps the phone's copies and the account's in
 * step.
 *
 * Whose copy: each person's is kept apart on the phone (`slotKey`), for whoever
 * `knownUser()` says is signed in here; nobody signed in plays as the guest. When someone
 * signs in, the guest's copy is theirs (merged with their own, so it never sets them
 * back), and goes up to their account.
 *
 * Keeping in step: every change marks the copy as waiting to go up. `syncSaves()` asks
 * the account for every save, sends what's waiting (with the rev it grew from, so the
 * server merges if another phone wrote in between) and takes the account's where it's
 * newer. It runs when the app opens, when someone signs in, when the phone comes back
 * online or the app back to the front, and a moment after each change. With no signal it
 * does nothing; the copies wait.
 */
import { browserStorage, claimGuestSlot, knownUser, slotKey, type KV } from '@webecke/sdk/offline';
import { useEffect } from 'react';
import { SAVE_IDS, SAVE_KEYS, type SaveId, type SavePut, type SaveRecord, type SavesAnswer, type SaveSpec } from '../shared/saves';

interface Meta {
  /** The account's rev this copy grew from: 0 if it never came from the account. */
  rev: number;
  /** Changed on this phone since it last went up. */
  dirty: boolean;
}

export interface SaveDeps {
  kv: () => KV | null;
  fetch: typeof fetch;
  /** Every save's rules; only loaded when a guest's copy needs claiming. */
  specs: () => Promise<Record<SaveId, SaveSpec<unknown>>>;
}

const defaults: SaveDeps = {
  kv: browserStorage,
  fetch: (...a) => fetch(...a),
  specs: () => import('../shared/save-specs').then((m) => m.SAVE_SPECS),
};

/** Fired on window when the account's copy of a save replaced this phone's: `detail` is its id. */
export const SAVE_ADOPTED = 'games:save-adopted';

const metaKey = (slot: string) => `${slot}#sync`;

function readJson(kv: KV | null, key: string): unknown {
  try {
    const raw = kv?.getItem(key);
    return raw == null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function writeRaw(kv: KV | null, key: string, value: string) {
  try {
    kv?.setItem(key, value);
  } catch {
    // Private browsing or a full phone: the game still plays, it just isn't kept.
  }
}

function readMeta(kv: KV | null, slot: string): Meta {
  const m = readJson(kv, metaKey(slot)) as Partial<Meta> | null;
  // A copy with no record of where it came from hasn't gone up yet.
  if (!m || typeof m !== 'object') return { rev: 0, dirty: kv?.getItem(slot) != null };
  return { rev: Number.isInteger(m.rev) && (m.rev as number) >= 0 ? (m.rev as number) : 0, dirty: m.dirty === true };
}

const writeMeta = (kv: KV | null, slot: string, meta: Meta) => writeRaw(kv, metaKey(slot), JSON.stringify(meta));

/**
 * Hands the guest's copy of a save to `owner`, merged with theirs; marks it waiting to go
 * up. True if there was one.
 */
function claimGuest<T>(kv: KV | null, id: SaveId, owner: string, spec: SaveSpec<T>): boolean {
  const base = SAVE_KEYS[id];
  const parse = (raw: string) => {
    try {
      return spec.parse(JSON.parse(raw));
    } catch {
      return spec.parse(null);
    }
  };
  const claimed = claimGuestSlot(base, owner, (mine, guest) => JSON.stringify(mine === null ? parse(guest) : spec.merge(parse(mine), parse(guest))), kv);
  if (claimed) writeMeta(kv, slotKey(base, owner), { ...readMeta(kv, slotKey(base, owner)), dirty: true });
  return claimed;
}

// Bumped whenever the account's copy replaces the phone's, so a page still holding the
// copy from before merges into the new one instead of writing over it.
const generations = new Map<SaveId, number>();
const readAt = new Map<SaveId, number>();
const generation = (id: SaveId) => generations.get(id) ?? 0;

export interface LocalSave<T> {
  /** This person's copy (or the guest's), claiming the guest's first if someone just signed in. */
  load(): T;
  /** Keeps a new copy and sends it up soon; returns what was kept. */
  store(value: T): T;
}

export function localSave<T>(id: SaveId, spec: SaveSpec<T>, deps: Partial<SaveDeps> = {}): LocalSave<T> {
  const d = { ...defaults, ...deps };
  const read = (kv: KV | null, owner: string | null): T => spec.parse(readJson(kv, slotKey(SAVE_KEYS[id], owner)));
  return {
    load() {
      const kv = d.kv();
      const owner = knownUser(kv)?.id ?? null;
      if (owner) claimGuest(kv, id, owner, spec);
      readAt.set(id, generation(id));
      return read(kv, owner);
    },
    store(value) {
      const kv = d.kv();
      const owner = knownUser(kv)?.id ?? null;
      if (owner) claimGuest(kv, id, owner, spec);
      const slot = slotKey(SAVE_KEYS[id], owner);
      // The account's copy came in after this page read its own: keep the best of both.
      const kept = readAt.get(id) === generation(id) ? spec.parse(value) : spec.merge(read(kv, owner), spec.parse(value));
      readAt.set(id, generation(id));
      writeRaw(kv, slot, JSON.stringify(kept));
      if (owner) {
        writeMeta(kv, slot, { ...readMeta(kv, slot), dirty: true });
        soon(d);
      }
      return kept;
    },
  };
}

// ---------- keeping in step with the account ----------

let timer: ReturnType<typeof setTimeout> | null = null;
function soon(d: SaveDeps) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncSaves(d);
  }, 1500);
}

let running: Promise<SyncResult> | null = null;
let again = false;

export type SyncResult = 'signed-out' | 'offline' | 'done';

/**
 * Sends what's waiting and takes the account's newer copies, for the person signed in
 * here. One at a time: a call while one runs runs once more after it.
 */
export function syncSaves(deps: Partial<SaveDeps> = {}): Promise<SyncResult> {
  if (running) {
    again = true;
    return running;
  }
  const d = { ...defaults, ...deps };
  running = (async () => {
    let result: SyncResult;
    do {
      again = false;
      result = await syncOnce(d);
    } while (again);
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}

async function syncOnce(d: SaveDeps): Promise<SyncResult> {
  const kv = d.kv();
  const owner = knownUser(kv)?.id;
  if (!owner) return 'signed-out';

  // Someone signed in with a guest's progress on the phone: it's theirs now.
  if (SAVE_IDS.some((id) => kv?.getItem(SAVE_KEYS[id]) != null)) {
    const specs = await d.specs();
    for (const id of SAVE_IDS) claimGuest(kv, id, owner, specs[id]);
  }

  let answer: SavesAnswer;
  try {
    const res = await d.fetch('/api/saves', { cache: 'no-store' });
    if (res.status === 401) return 'signed-out';
    if (!res.ok) return 'offline';
    answer = (await res.json()) as SavesAnswer;
  } catch {
    return 'offline';
  }

  for (const id of SAVE_IDS) {
    if (knownUser(kv)?.id !== owner) return 'signed-out';
    const slot = slotKey(SAVE_KEYS[id], owner);
    const meta = readMeta(kv, slot);
    const before = kv?.getItem(slot) ?? null;
    const account = answer.saves[id];
    if (meta.dirty && before !== null) {
      let kept: SaveRecord;
      try {
        const res = await d.fetch(`/api/saves/${id}`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ owner, base: meta.rev, data: JSON.parse(before) } satisfies SavePut),
        });
        if (res.status === 401) return 'signed-out';
        // Turned down (someone else's, or too big) or the server's busy: it stays waiting.
        if (!res.ok) continue;
        kept = (await res.json()) as SaveRecord;
      } catch {
        return 'offline';
      }
      adopt(kv, id, slot, before, kept);
    } else if (account && (account.rev > meta.rev || before === null)) {
      adopt(kv, id, slot, before, account);
    }
  }
  return 'done';
}

/** Takes the account's copy, unless the phone's changed while it was on its way (then it goes up next time). */
function adopt(kv: KV | null, id: SaveId, slot: string, before: string | null, record: SaveRecord) {
  if ((kv?.getItem(slot) ?? null) !== before) return;
  const next = JSON.stringify(record.data);
  writeRaw(kv, slot, next);
  writeMeta(kv, slot, { rev: record.rev, dirty: false });
  if (next !== before) {
    generations.set(id, generation(id) + 1);
    globalThis.dispatchEvent?.(new CustomEvent(SAVE_ADOPTED, { detail: id }));
  }
}

/**
 * Keeps the saves in step while the app is open: now, when someone signs in (`owner`
 * changes), when the phone comes back online and when the app comes back to the front.
 */
export function useSaveSync(owner: string | null) {
  useEffect(() => {
    if (!owner) return;
    const run = () => {
      if (document.visibilityState === 'visible') void syncSaves();
    };
    run();
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.removeEventListener('online', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, [owner]);
}
