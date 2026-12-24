import { describe, expect, it, vi } from 'vitest';
import { noteSignedIn, type KV, type WhoAmI } from '../src/offline';
import { createOutbox, failureOf, outboxKey } from '../src/outbox';

function memory(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

interface Run {
  score: number;
}
const isRun = (v: unknown): v is Run => typeof (v as Run | null)?.score === 'number';

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

function setup() {
  const kv = memory();
  let t = 1000;
  const box = createOutbox<Run>('runs', { storage: kv, isBody: isRun, now: () => t++ });
  const as = (who: WhoAmI) => ({ who: async () => who });
  return { kv, box, as };
}

describe('the outbox', () => {
  it('stamps each entry with whoever is signed in here, or the guest', () => {
    const { kv, box } = setup();
    box.add('a', { score: 1 });
    noteSignedIn({ id: 'u_mom', name: 'Mom', picture: null }, kv);
    box.add('b', { score: 2 });
    expect(box.entries().map((e) => [e.id, e.owner])).toEqual([
      ['a', null],
      ['b', 'u_mom'],
    ]);
  });

  it('sends only the signed-in person’s entries, oldest first', async () => {
    const { box, as } = setup();
    box.add('kid-1', { score: 1 }, { owner: 'u_kid' });
    box.add('mom-1', { score: 2 }, { owner: 'u_mom' });
    box.add('mom-2', { score: 3 }, { owner: 'u_mom' });
    const sent: number[] = [];
    const result = await box.send(async (run) => void sent.push(run.score), as({ id: 'u_mom' }));
    expect(result).toEqual({ state: 'done', userId: 'u_mom', sent: 2, refused: 0 });
    expect(sent).toEqual([2, 3]);
    // The kid's waits on the phone for the kid.
    expect(box.entries().map((e) => e.id)).toEqual(['kid-1']);
  });

  it('lets the next person to sign in claim the guest’s entries, and says so when sending', async () => {
    const { box, as } = setup();
    box.add('g1', { score: 5 }, { owner: null });
    box.add('m1', { score: 6 }, { owner: 'u_mom' });
    const got: [number, boolean][] = [];
    // Nobody signed in yet: nothing goes, and it stays the guest's.
    expect(await box.send(async () => {}, as(null))).toEqual({ state: 'signed-out' });
    expect(box.entries().find((e) => e.id === 'g1')?.owner).toBeNull();
    await box.send(async (run, info) => void got.push([run.score, info.claimed]), as({ id: 'u_kid' }));
    expect(got).toEqual([[5, true]]);
    // Mom's still waits for Mom.
    expect(box.entries().map((e) => [e.id, e.owner])).toEqual([['m1', 'u_mom']]);
  });

  it('keeps a claimed entry claimed by that person even if it couldn’t go yet', async () => {
    const { box, as } = setup();
    box.add('g1', { score: 5 }, { owner: null });
    expect(await box.send(async () => Promise.reject(new HttpError(503)), as({ id: 'u_kid' }))).toEqual({ state: 'retry' });
    expect(box.entries()).toMatchObject([{ id: 'g1', owner: 'u_kid', claimed: true }]);
    // Someone else signing in later doesn't get it.
    const sent: number[] = [];
    expect(await box.send(async (r) => void sent.push(r.score), as({ id: 'u_mom' }))).toEqual({ state: 'idle' });
    expect(sent).toEqual([]);
  });

  it('lets the person’s own entry win over a guest’s with the same id', async () => {
    const { box, as } = setup();
    box.add('day-1', { score: 1 }, { owner: 'u_mom' });
    box.add('day-1', { score: 9 }, { owner: null });
    const sent: [number, boolean][] = [];
    await box.send(async (r, i) => void sent.push([r.score, i.claimed]), as({ id: 'u_mom' }));
    expect(sent).toEqual([[1, false]]);
    expect(box.entries()).toEqual([]);
  });

  it('stops with no signal, or when the sign-in ended, keeping everything in order', async () => {
    const { box, as } = setup();
    box.add('1', { score: 1 }, { owner: 'u_mom' });
    box.add('2', { score: 2 }, { owner: 'u_mom' });
    expect(await box.send(async () => {}, as('offline'))).toEqual({ state: 'offline' });
    expect(await box.send(async () => Promise.reject(new TypeError('Failed to fetch')), as({ id: 'u_mom' }))).toEqual({ state: 'offline' });
    expect(await box.send(async () => Promise.reject(new HttpError(401)), as({ id: 'u_mom' }))).toEqual({ state: 'signed-out' });
    expect(box.entries().map((e) => e.id)).toEqual(['1', '2']);
  });

  it('drops one the API turns down for good, tells the app, and goes on', async () => {
    const { box, as } = setup();
    box.add('bad', { score: -1 }, { owner: 'u_mom' });
    box.add('good', { score: 1 }, { owner: 'u_mom' });
    const refused = vi.fn();
    const result = await box.send(async (r) => (r.score < 0 ? Promise.reject(new HttpError(400)) : undefined), { ...as({ id: 'u_mom' }), onRefused: refused });
    expect(result).toEqual({ state: 'done', userId: 'u_mom', sent: 1, refused: 1 });
    expect(refused).toHaveBeenCalledWith(expect.objectContaining({ id: 'bad' }), expect.any(HttpError));
    expect(box.entries()).toEqual([]);
  });

  it('replaces a waiting entry with the same id, or combines them', () => {
    const { box } = setup();
    box.add('day', { score: 5 }, { owner: 'u_mom' });
    box.add('day', { score: 3 }, { owner: 'u_mom', combine: (a, b) => (a.score >= b.score ? a : b) });
    expect(box.entries().map((e) => e.body.score)).toEqual([5]);
    box.add('day', { score: 7 }, { owner: 'u_mom' });
    expect(box.entries().map((e) => e.body.score)).toEqual([7]);
    // Another person's with the same id is their own.
    box.add('day', { score: 1 }, { owner: 'u_kid' });
    expect(box.entries()).toHaveLength(2);
  });

  it('keeps an entry replaced while it was being sent', async () => {
    const { box, as } = setup();
    box.add('day', { score: 1 }, { owner: 'u_mom' });
    await box.send(async () => box.add('day', { score: 2 }, { owner: 'u_mom' }), as({ id: 'u_mom' }));
    expect(box.entries().map((e) => e.body.score)).toEqual([2]);
  });

  it('sends only what `only` picks', async () => {
    const { box, as } = setup();
    box.add('a', { score: 1 }, { owner: 'u_mom' });
    box.add('b', { score: 2 }, { owner: 'u_mom' });
    const sent: number[] = [];
    await box.send(async (r) => void sent.push(r.score), { ...as({ id: 'u_mom' }), only: (e) => e.id === 'b' });
    expect(sent).toEqual([2]);
    expect(box.entries().map((e) => e.id)).toEqual(['a']);
  });

  it('doesn’t ask the gate when nothing is waiting', async () => {
    const { box } = setup();
    const who = vi.fn(async () => ({ id: 'u_mom' }));
    expect(await box.send(async () => {}, { who })).toEqual({ state: 'idle' });
    expect(who).not.toHaveBeenCalled();
  });

  it('drops entries that don’t check out, and survives a broken store', () => {
    const { kv, box } = setup();
    kv.setItem(
      outboxKey('runs'),
      JSON.stringify([
        { id: 'ok', owner: 'u_mom', at: 1, rev: 'r', body: { score: 1 } },
        { id: 'bad-body', owner: 'u_mom', at: 2, rev: 'r', body: { score: 'x' } },
        { id: '', owner: 'u_mom', at: 3, rev: 'r', body: { score: 1 } },
        { id: 'bad-owner', owner: '', at: 4, rev: 'r', body: { score: 1 } },
        'junk',
      ]),
    );
    expect(box.entries().map((e) => e.id)).toEqual(['ok']);
    kv.setItem(outboxKey('runs'), '{nope');
    expect(box.entries()).toEqual([]);
  });

  it('keeps at most `max` entries, dropping the oldest', () => {
    const kv = memory();
    let t = 0;
    const box = createOutbox<Run>('runs', { storage: kv, max: 3, now: () => t++ });
    for (let i = 0; i < 5; i++) box.add(String(i), { score: i }, { owner: 'u_mom' });
    expect(box.entries().map((e) => e.id)).toEqual(['2', '3', '4']);
  });

  it('works, saving nothing, where there’s no storage at all', async () => {
    const box = createOutbox<Run>('runs', { storage: null });
    box.add('a', { score: 1 });
    expect(box.entries()).toEqual([]);
    expect(await box.send(async () => {})).toEqual({ state: 'idle' });
  });

  it('refuses a name that could clash with other keys', () => {
    expect(() => createOutbox('has space')).toThrow();
    expect(() => createOutbox('')).toThrow();
  });
});

describe('failureOf', () => {
  it('reads an error’s status', () => {
    expect(failureOf(new TypeError('Failed to fetch'))).toBe('offline');
    expect(failureOf({ status: 0 })).toBe('offline');
    expect(failureOf({ status: 401 })).toBe('signed-out');
    for (const s of [408, 429, 500, 503]) expect(failureOf({ status: s })).toBe('retry');
    for (const s of [400, 403, 404, 409, 422]) expect(failureOf({ status: s })).toBe('refused');
  });
});
