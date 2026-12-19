// Account saves: the API on a real SQLite database, and the phone's side (src/saves.ts)
// talking to it, with a phone's storage standing in for localStorage.
import type { WebeckeUser } from '@webecke/sdk';
import { KNOWN_USER_KEY, noteSignedIn, type KV } from '@webecke/sdk/offline';
import { describe, expect, it } from 'vitest';
import { CHALICE_RECORD } from '../shared/chalice/save';
import { GATECRASH_SAVE, emptyProgress, type Progress } from '../shared/gatecrash/progress';
import { SAVE_SPECS } from '../shared/save-specs';
import { SAVE_IDS, SAVE_KEYS } from '../shared/saves';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { localSave, syncSaves, type SaveDeps } from '../src/saves';
import { testDb } from './d1';

const NOW = new Date('2026-12-19T18:00:00Z');
const person = (name: string): WebeckeUser => ({ id: `dev:${name}@example.com`, name, email: `${name}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;
const [ann, ben] = [person('ann'), person('ben')];

function memory(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

function server() {
  const { db, raw } = testDb();
  const env = { DB: db } as unknown as Env;
  /** Who the gate says is signed in, as each request comes. */
  let gate: WebeckeUser | null = null;
  let up = true;
  const call = async (user: WebeckeUser | null, path: string, init: RequestInit = {}) => {
    const res = await routeApi(new Request(`https://games.webecke.dev${path}`, init), env, user, NOW);
    return { status: res.status, body: (await res.json()) as any };
  };
  const put = (user: WebeckeUser | null, id: string, body: unknown) => call(user, `/api/saves/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  /** A phone: its own storage, and fetch() to this server as whoever the gate says. */
  const phone = () => {
    const kv = memory();
    const deps: Partial<SaveDeps> = {
      kv: () => kv,
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (!up) throw new TypeError('Failed to fetch');
        return routeApi(new Request(`https://games.webecke.dev${String(input)}`, init), env, gate, NOW);
      }) as typeof fetch,
    };
    return { kv, deps, signIn: (u: WebeckeUser | null) => noteSignedIn(u, kv) };
  };
  const rows = () => raw.prepare('select user_id, save_id, rev, data from game_saves order by user_id, save_id').all() as { user_id: string; save_id: string; rev: number; data: string }[];
  return {
    call,
    put,
    phone,
    rows,
    as: (u: WebeckeUser | null) => void (gate = u),
    offline: (down = true) => void (up = !down),
  };
}

const progress = (stars: Record<number, 1 | 2 | 3>, coins: number, band = 0): Progress => ({ ...emptyProgress(), stars, coins, upgrades: { band, bows: 0, loot: 0 } });

describe('the saves API', () => {
  it('turns away anyone not signed in', async () => {
    const s = server();
    expect((await s.call(null, '/api/saves')).status).toBe(401);
    expect((await s.put(null, 'gatecrash', { owner: ann.id, base: 0, data: {} })).status).toBe(401);
    expect(s.rows()).toEqual([]);
  });

  it('refuses a copy that says it’s someone else’s', async () => {
    const s = server();
    const r = await s.put(ann, 'gatecrash', { owner: ben.id, base: 0, data: progress({ 1: 3 }, 10) });
    expect(r.status).toBe(409);
    expect(s.rows()).toEqual([]);
  });

  it('keeps each person’s own, and gives back only theirs', async () => {
    const s = server();
    await s.put(ann, 'gatecrash', { owner: ann.id, base: 0, data: progress({ 1: 3 }, 10) });
    await s.put(ben, 'gatecrash', { owner: ben.id, base: 0, data: progress({ 1: 1 }, 2) });
    const mine = await s.call(ann, '/api/saves');
    expect(mine.body.saves.gatecrash).toEqual({ rev: 1, data: progress({ 1: 3 }, 10) });
    expect(Object.keys(mine.body.saves)).toEqual(['gatecrash']);
  });

  it('replaces the account’s copy when the phone carried on from it, spending included', async () => {
    const s = server();
    await s.put(ann, 'gatecrash', { owner: ann.id, base: 0, data: progress({ 1: 3 }, 100) });
    const r = await s.put(ann, 'gatecrash', { owner: ann.id, base: 1, data: progress({ 1: 3 }, 20, 2) });
    expect(r.body).toEqual({ rev: 2, data: progress({ 1: 3 }, 20, 2) });
  });

  it('merges two copies that went their own ways, never going backwards', async () => {
    const s = server();
    await s.put(ann, 'gatecrash', { owner: ann.id, base: 0, data: progress({ 1: 3, 2: 1 }, 50) });
    // Another phone, which never saw the account's copy.
    const r = await s.put(ann, 'gatecrash', { owner: ann.id, base: 0, data: progress({ 1: 1, 2: 2, 3: 1 }, 5, 4) });
    expect(r.body).toEqual({ rev: 2, data: progress({ 1: 3, 2: 2, 3: 1 }, 50, 4) });
  });

  it('checks what it keeps with the save’s own rules', async () => {
    const s = server();
    const r = await s.put(ann, 'chalice-record', { owner: ann.id, base: 0, data: { won: -5, lost: 'lots', drawn: 2.7, extra: 'x' } });
    expect(r.body.data).toEqual({ won: 0, lost: 0, drawn: 2 });
  });

  it('turns down what isn’t a save, or isn’t one it knows', async () => {
    const s = server();
    expect((await s.put(ann, 'nope', { owner: ann.id, base: 0, data: {} })).status).toBe(404);
    expect((await s.put(ann, 'gatecrash', { owner: ann.id, base: -1, data: {} })).status).toBe(400);
    expect((await s.put(ann, 'gatecrash', { owner: ann.id, base: 0 })).status).toBe(400);
    const big = await s.call(ann, '/api/saves/gatecrash', { method: 'PUT', body: 'x'.repeat(500_000) });
    expect(big.status).toBe(400);
    expect((await s.call(ann, '/api/saves/gatecrash')).status).toBe(404);
  });

  it('has rules for every save, and keys that don’t clash', () => {
    expect(Object.keys(SAVE_SPECS).sort()).toEqual([...SAVE_IDS].sort());
    expect(new Set(Object.values(SAVE_KEYS)).size).toBe(SAVE_IDS.length);
    for (const id of SAVE_IDS) {
      const spec = SAVE_SPECS[id];
      const empty = spec.parse(null);
      expect(spec.parse(undefined), id).toEqual(empty);
      expect(spec.parse('junk'), id).toEqual(empty);
      expect(spec.merge(empty, empty), id).toEqual(empty);
    }
  });
});

describe('a phone keeping its saves in step', () => {
  it('keeps a guest’s progress on the phone only', async () => {
    const s = server();
    const p = s.phone();
    const save = localSave('gatecrash', GATECRASH_SAVE, p.deps);
    save.store(progress({ 1: 2 }, 7));
    expect(p.kv.getItem(SAVE_KEYS.gatecrash)).not.toBeNull();
    expect(await syncSaves(p.deps)).toBe('signed-out');
    expect(s.rows()).toEqual([]);
  });

  it('hands the guest’s progress to the next person to sign in, and sends it to their account', async () => {
    const s = server();
    const p = s.phone();
    const save = localSave('gatecrash', GATECRASH_SAVE, p.deps);
    save.store(progress({ 1: 2 }, 7));
    p.signIn(ann);
    s.as(ann);
    expect(save.load()).toEqual(progress({ 1: 2 }, 7));
    expect(p.kv.getItem(SAVE_KEYS.gatecrash)).toBeNull();
    expect(await syncSaves(p.deps)).toBe('done');
    expect(s.rows()).toMatchObject([{ user_id: ann.id, save_id: 'gatecrash', rev: 1 }]);
    // Ben signs in next on the same phone: nothing of Ann's is his.
    p.signIn(ben);
    s.as(ben);
    expect(save.load()).toEqual(emptyProgress());
  });

  it('claims the guest’s progress at sign-in even for a game not opened since', async () => {
    const s = server();
    const p = s.phone();
    p.kv.setItem(SAVE_KEYS['chalice-record'], JSON.stringify({ won: 3, lost: 1, drawn: 0 }));
    p.signIn(ann);
    s.as(ann);
    await syncSaves({ ...p.deps, specs: async () => SAVE_SPECS });
    expect(JSON.parse(s.rows()[0]!.data)).toEqual({ won: 3, lost: 1, drawn: 0 });
    expect(p.kv.getItem(SAVE_KEYS['chalice-record'])).toBeNull();
  });

  it('never sets someone back when a guest’s smaller progress is claimed', async () => {
    const s = server();
    await s.put(ann, 'gatecrash', { owner: ann.id, base: 0, data: progress({ 1: 3, 2: 3, 3: 3 }, 500, 5) });
    const p = s.phone();
    localSave('gatecrash', GATECRASH_SAVE, p.deps).store(progress({ 1: 1 }, 3));
    p.signIn(ann);
    s.as(ann);
    await syncSaves(p.deps);
    expect(JSON.parse(s.rows()[0]!.data)).toEqual(progress({ 1: 3, 2: 3, 3: 3 }, 500, 5));
    expect(localSave('gatecrash', GATECRASH_SAVE, p.deps).load()).toEqual(progress({ 1: 3, 2: 3, 3: 3 }, 500, 5));
  });

  it('picks up on one phone where another left off', async () => {
    const s = server();
    s.as(ann);
    const [one, two] = [s.phone(), s.phone()];
    one.signIn(ann);
    two.signIn(ann);
    const onOne = localSave('gatecrash', GATECRASH_SAVE, one.deps);
    onOne.store(progress({ 1: 3, 2: 2 }, 40));
    await syncSaves(one.deps);
    await syncSaves(two.deps);
    expect(localSave('gatecrash', GATECRASH_SAVE, two.deps).load()).toEqual(progress({ 1: 3, 2: 2 }, 40));
  });

  it('keeps what was played with no signal, and sends it when the signal comes back', async () => {
    const s = server();
    s.as(ann);
    const p = s.phone();
    p.signIn(ann);
    s.offline();
    localSave('gatecrash', GATECRASH_SAVE, p.deps).store(progress({ 1: 3 }, 9));
    expect(await syncSaves(p.deps)).toBe('offline');
    expect(s.rows()).toEqual([]);
    s.offline(false);
    expect(await syncSaves(p.deps)).toBe('done');
    expect(s.rows()).toHaveLength(1);
  });

  it('keeps each person’s copy for them when the gate says someone else is signed in', async () => {
    const s = server();
    const p = s.phone();
    p.signIn(ann);
    localSave('chalice-record', CHALICE_RECORD, p.deps).store({ won: 1, lost: 0, drawn: 0 });
    // The gate's pass is Ben's (signed in in another tab, say) before this phone heard.
    s.as(ben);
    await syncSaves(p.deps);
    expect(s.rows()).toEqual([]);
  });

  it('merges a copy changed by an open page after the account’s came in, rather than writing over it', async () => {
    const s = server();
    s.as(ann);
    const [one, two] = [s.phone(), s.phone()];
    one.signIn(ann);
    two.signIn(ann);
    // The page on phone two read its copy (empty) before the account's arrived.
    const page = localSave('gatecrash', GATECRASH_SAVE, two.deps);
    const held = page.load();
    localSave('gatecrash', GATECRASH_SAVE, one.deps).store(progress({ 1: 3, 2: 3 }, 60));
    await syncSaves(one.deps);
    await syncSaves(two.deps);
    // Now the page writes what it was holding, plus a new level won.
    const kept = page.store({ ...held, stars: { 3: 1 } });
    expect(kept.stars).toEqual({ 1: 3, 2: 3, 3: 1 });
    expect(kept.coins).toBe(60);
  });

  it('remembers who it was with no signal, and forgets them on signing out', async () => {
    const s = server();
    const p = s.phone();
    p.signIn(ann);
    expect(p.kv.getItem(KNOWN_USER_KEY)).toContain(ann.id);
    const save = localSave('gatecrash', GATECRASH_SAVE, p.deps);
    save.store(progress({ 1: 1 }, 1));
    p.signIn(null);
    expect(save.load()).toEqual(emptyProgress());
    p.signIn(ann);
    expect(save.load()).toEqual(progress({ 1: 1 }, 1));
  });
});
