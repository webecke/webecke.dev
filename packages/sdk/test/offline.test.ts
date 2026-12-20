// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KNOWN_USER_KEY, claimGuestSlot, knownUser, noteSignedIn, onKnownUserChange, registerOffline, slotKey, whoAmI, type KV } from '../src/offline';
import { mom } from './helpers';

function memory(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

const kid = { ...mom, id: 'u_kid', name: 'Kid' };

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('knownUser', () => {
  it('remembers the person the gate said, and only what’s needed to show them and act as them', () => {
    const kv = memory();
    expect(knownUser(kv)).toBeNull();
    noteSignedIn(mom, kv);
    expect(knownUser(kv)).toEqual({ id: mom.id, name: mom.name, picture: mom.picture, groups: ['family'], role: 'member' });
    expect(kv.data.get(KNOWN_USER_KEY)).not.toContain(mom.email);
  });

  it('reads one kept before groups and roles were, as a member of nothing', () => {
    const kv = memory();
    kv.setItem(KNOWN_USER_KEY, JSON.stringify({ id: mom.id, name: mom.name, picture: null }));
    expect(knownUser(kv)).toEqual({ id: mom.id, name: mom.name, picture: null, groups: [], role: 'member' });
    kv.setItem(KNOWN_USER_KEY, JSON.stringify({ id: mom.id, name: 'x', picture: null, groups: ['family', 3], role: 'owner' }));
    expect(knownUser(kv)).toMatchObject({ groups: ['family'], role: 'member' });
  });

  it('forgets them when the gate says nobody is signed in', () => {
    const kv = memory();
    noteSignedIn(mom, kv);
    noteSignedIn(null, kv);
    expect(knownUser(kv)).toBeNull();
  });

  it('reads a broken or odd record as nobody', () => {
    const kv = memory();
    for (const bad of ['{', 'null', '{"id":""}', '{"id":5}', '[]']) {
      kv.setItem(KNOWN_USER_KEY, bad);
      expect(knownUser(kv), bad).toBeNull();
    }
  });

  it('tells listeners when the person changes, not when they stay the same', () => {
    const seen: (string | null)[] = [];
    const stop = onKnownUserChange((u) => seen.push(u?.id ?? null));
    noteSignedIn(mom);
    noteSignedIn(mom);
    noteSignedIn({ ...mom, name: 'Mom B' });
    noteSignedIn(kid);
    noteSignedIn(null);
    stop();
    noteSignedIn(mom);
    expect(seen).toEqual([mom.id, kid.id, null]);
    expect(knownUser()?.id).toBe(mom.id);
  });

  it('hears about a sign-in in another tab', () => {
    const seen: (string | null)[] = [];
    const stop = onKnownUserChange((u) => seen.push(u?.id ?? null));
    localStorage.setItem(KNOWN_USER_KEY, JSON.stringify({ id: kid.id, name: kid.name, picture: null }));
    window.dispatchEvent(new StorageEvent('storage', { key: KNOWN_USER_KEY }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'something-else' }));
    window.dispatchEvent(new StorageEvent('storage', { key: KNOWN_USER_KEY }));
    stop();
    expect(seen).toEqual([kid.id]);
  });
});

describe('whoAmI', () => {
  it('says who the gate says, and remembers them', async () => {
    const kv = memory();
    const fetchMock = vi.fn(async () => Response.json({ user: mom }));
    expect(await whoAmI(fetchMock as unknown as typeof fetch, kv)).toEqual({ id: mom.id });
    expect(fetchMock).toHaveBeenCalledWith('/_webecke/me', { credentials: 'same-origin', cache: 'no-store' });
    expect(knownUser(kv)?.id).toBe(mom.id);
  });

  it('says nobody, and keeps who uses this phone (only signing out forgets them)', async () => {
    const kv = memory();
    noteSignedIn(mom, kv);
    expect(await whoAmI((async () => Response.json({ user: null })) as unknown as typeof fetch, kv)).toBeNull();
    expect(knownUser(kv)?.id).toBe(mom.id);
  });

  it('says offline with no signal or a broken answer, and keeps who it was', async () => {
    const kv = memory();
    noteSignedIn(mom, kv);
    const answers = [
      async () => {
        throw new TypeError('Failed to fetch');
      },
      async () => new Response('bad gateway', { status: 502 }),
      async () => new Response('not json'),
    ];
    for (const answer of answers) expect(await whoAmI(answer as unknown as typeof fetch, kv)).toBe('offline');
    expect(knownUser(kv)?.id).toBe(mom.id);
  });
});

describe('each person’s own copy', () => {
  it('keeps the guest’s where the app kept it before, and each person’s apart', () => {
    expect(slotKey('games:maki:v4:progress', null)).toBe('games:maki:v4:progress');
    expect(slotKey('games:maki:v4:progress', 'u_mom')).toBe('games:maki:v4:progress@u_mom');
  });

  it('hands the guest’s copy to the person who signs in, merged with theirs', () => {
    const kv = memory();
    kv.setItem('lvl', '7');
    kv.setItem('lvl@u_mom', '3');
    const max = (mine: string | null, guest: string) => String(Math.max(Number(mine ?? 0), Number(guest)));
    expect(claimGuestSlot('lvl', 'u_mom', max, kv)).toBe(true);
    expect(kv.getItem('lvl@u_mom')).toBe('7');
    expect(kv.getItem('lvl')).toBeNull();
    // Nothing left to hand over, so the next person gets nothing.
    expect(claimGuestSlot('lvl', 'u_kid', max, kv)).toBe(false);
    expect(kv.getItem('lvl@u_kid')).toBeNull();
  });

  it('never sets the person back when theirs is further', () => {
    const kv = memory();
    kv.setItem('lvl', '2');
    kv.setItem('lvl@u_mom', '9');
    claimGuestSlot('lvl', 'u_mom', (mine, guest) => (Number(guest) > Number(mine ?? 0) ? guest : null), kv);
    expect(kv.getItem('lvl@u_mom')).toBe('9');
    expect(kv.getItem('lvl')).toBeNull();
  });
});

describe('registerOffline', () => {
  it('registers /sw.js for the whole site, skipping the HTTP cache', async () => {
    const update = vi.fn(async () => {});
    const register = vi.fn(async () => ({ update }));
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
    registerOffline();
    window.dispatchEvent(new Event('load'));
    await vi.waitFor(() => expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' }));
    await Promise.resolve();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(update).toHaveBeenCalled();
  });

  it('does nothing where there are no service workers, or when registering fails', async () => {
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true });
    expect(() => registerOffline()).not.toThrow();
    const register = vi.fn(async () => {
      throw new Error('offline');
    });
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
    registerOffline();
    window.dispatchEvent(new Event('load'));
    await vi.waitFor(() => expect(register).toHaveBeenCalled());
  });
});
