import { env } from 'cloudflare:workers';
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { afterEach, describe, expect, it } from 'vitest';
import { LAST_USE_SAVE_MS, STORAGE_KEYS, expireAfterMs } from '../../src/durable';
import type { Env } from './worker';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
// Years ahead, so no real alarm goes off by itself during a test; runDurableObjectAlarm runs them.
const T0 = Date.UTC(2040, 0, 1);
const testEnv = env as unknown as Env;

let n = 0;
/** A fresh object of one of the test classes. */
function fresh<K extends keyof Env>(binding: K) {
  const ns = testEnv[binding] as DurableObjectNamespace;
  return ns.get(ns.idFromName(`object-${++n}`)) as ReturnType<Env[K]['get']>;
}
const at = (t: number) => {
  globalThis.__now = t;
};

/** What the object holds, read without counting as use. */
async function inspect(stub: DurableObjectStub) {
  return runInDurableObject(stub, async (_instance, state) => ({
    keys: [...state.storage.kv.list()].map(([k]) => k).sort(),
    lastUse: state.storage.kv.get<number>(STORAGE_KEYS.lastUse),
    alarm: await state.storage.getAlarm(),
  }));
}

afterEach(() => {
  globalThis.__now = undefined;
  globalThis.__expireAfter = undefined;
});

describe('expireAfterMs', () => {
  it('defaults to 30 days', () => {
    expect(expireAfterMs(undefined)).toBe(30 * DAY);
  });

  it.each([1, 2, 30, 90, 364, 365])('takes %i days', (days) => {
    expect(expireAfterMs(days)).toBe(days * DAY);
  });

  it("takes 'never'", () => {
    expect(expireAfterMs('never')).toBeNull();
  });

  it.each([0, -1, 366, 1000, 1.5, 0.5, Number.NaN, Number.POSITIVE_INFINITY, '30', 'forever', 'Never', '', null, true, {}, [30]])(
    'refuses %j',
    (value) => {
      expect(() => expireAfterMs(value, 'Room')).toThrow(/Room\.expireAfter must be a whole number of days from 1 to 365, or 'never'/);
    },
  );
});

describe('starting an object', () => {
  it.each([0, 366, 2.5, '30', 'forever', null])('refuses expireAfter %j', async (value) => {
    globalThis.__expireAfter = value;
    await expect(fresh('CONFIGURABLE').put('a', 1)).rejects.toThrow(/Configurable\.expireAfter must be/);
  });

  it.each([1, 365, 'never'])('takes expireAfter %j', async (value) => {
    globalThis.__expireAfter = value;
    const stub = fresh('CONFIGURABLE');
    await stub.put('a', 1);
    expect(await stub.get('a')).toBe(1);
  });

  it('refuses a class that defines alarm()', async () => {
    const stub = fresh('OWN_ALARM');
    await expect(stub.fetch('https://do/')).rejects.toThrow(/OwnAlarm must not define alarm\(\)/);
  });

  it('refuses a key-value-backed object', async () => {
    await expect(fresh('KV_BACKED').put('a', 1)).rejects.toThrow(/KvBacked must be a SQLite-backed Durable Object/);
  });
});

describe('recording use', () => {
  it('an RPC call saves the time and sets the expiry alarm', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.put('a', 1);
    expect(await inspect(stub)).toMatchObject({ lastUse: T0, alarm: T0 + 30 * DAY });
  });

  it('fetch counts as use', async () => {
    at(T0);
    const stub = fresh('THING');
    expect(await (await stub.fetch('https://do/')).text()).toBe('ok');
    expect((await inspect(stub)).lastUse).toBe(T0);
  });

  it('saves the time again only once the saved one is over an hour old', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.put('a', 1);
    at(T0 + LAST_USE_SAVE_MS - 1);
    await stub.get('a');
    expect((await inspect(stub)).lastUse).toBe(T0);
    at(T0 + LAST_USE_SAVE_MS);
    await stub.get('a');
    expect((await inspect(stub)).lastUse).toBe(T0 + LAST_USE_SAVE_MS);
  });

  it("doesn't move the alarm on every save: it checks again when it goes off", async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.put('a', 1);
    at(T0 + 10 * DAY);
    await stub.get('a');
    expect(await inspect(stub)).toMatchObject({ lastUse: T0 + 10 * DAY, alarm: T0 + 30 * DAY });
  });

  it('a WebSocket message counts as use, also after the object hibernates', async () => {
    at(T0);
    const stub = fresh('THING');
    const res = await stub.fetch('https://do/', { headers: { upgrade: 'websocket' } });
    const ws = res.webSocket!;
    ws.accept();
    const replies: string[] = [];
    ws.addEventListener('message', (e) => replies.push(String(e.data)));

    await evictDurableObject(stub, { webSockets: 'hibernate' });
    at(T0 + 2 * HOUR);
    ws.send('hi');
    await expect.poll(() => replies).toEqual(['echo:hi']);
    expect((await inspect(stub)).lastUse).toBe(T0 + 2 * HOUR);
    ws.close();
  });

  it("calls the object makes to itself while it starts aren't use", async () => {
    at(T0);
    const stub = fresh('BOOTING');
    await stub.put('a', 1);
    await evictDurableObject(stub);
    // The expiry alarm wakes it: its constructor and onStart() call its own methods.
    at(T0 + 30 * DAY);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toEqual({ keys: [], lastUse: undefined, alarm: null });
  });
});

describe('expiry', () => {
  it.each([
    ['THING', 30],
    ['ONE_DAY', 1],
    ['YEAR', 365],
  ] as const)('%s: deletes storage and alarm after %i days unused', async (binding, days) => {
    at(T0);
    const stub = fresh(binding);
    await stub.put('a', 1);
    expect((await inspect(stub)).alarm).toBe(T0 + days * DAY);

    at(T0 + days * DAY);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toEqual({ keys: [], lastUse: undefined, alarm: null });
  });

  it('an object used since keeps going, and expires counting from its last use', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.put('a', 1);
    at(T0 + 20 * DAY);
    await stub.get('a');

    at(T0 + 30 * DAY);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toMatchObject({ lastUse: T0 + 20 * DAY, alarm: T0 + 50 * DAY });
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get('a'))).toBe(1);

    at(T0 + 50 * DAY);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect((await inspect(stub)).keys).toEqual([]);
  });

  it("'never' sets no alarm and keeps everything", async () => {
    at(T0);
    const stub = fresh('FOREVER');
    await stub.put('a', 1);
    expect((await inspect(stub)).alarm).toBeNull();
    at(T0 + 1000 * DAY);
    expect(await runDurableObjectAlarm(stub)).toBe(false);
    expect(await stub.get('a')).toBe(1);
  });

  it('closes open WebSockets', async () => {
    at(T0);
    const stub = fresh('THING');
    const ws = (await stub.fetch('https://do/', { headers: { upgrade: 'websocket' } })).webSocket!;
    ws.accept();
    const closed = new Promise<number>((resolve) => ws.addEventListener('close', (e) => resolve(e.code)));
    at(T0 + 30 * DAY);
    await runDurableObjectAlarm(stub);
    expect(await closed).toBe(1001);
  });

  it('a shorter expireAfter after a deploy moves the alarm earlier on the next save', async () => {
    globalThis.__expireAfter = 365;
    at(T0);
    const stub = fresh('CONFIGURABLE');
    await stub.put('a', 1);
    expect((await inspect(stub)).alarm).toBe(T0 + 365 * DAY);

    await evictDurableObject(stub);
    globalThis.__expireAfter = 30;
    at(T0 + 2 * HOUR);
    await stub.get('a');
    expect((await inspect(stub)).alarm).toBe(T0 + 2 * HOUR + 30 * DAY);
  });
});

describe("the app's alarm", () => {
  it('goes off before the expiry, counts as use, and the expiry still follows', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.put('a', 1);
    await stub.schedule(T0 + 5 * DAY);
    expect((await inspect(stub)).alarm).toBe(T0 + 5 * DAY);

    at(T0 + 5 * DAY);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await stub.alarmAt()).toBeNull();
    let state = await inspect(stub);
    expect(state).toMatchObject({ lastUse: T0 + 5 * DAY, alarm: T0 + 35 * DAY });
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get('alarms'))).toBe(1);

    at(T0 + 35 * DAY);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    state = await inspect(stub);
    expect(state).toEqual({ keys: [], lastUse: undefined, alarm: null });
  });

  it('set after the expiry never goes off: the expiry deletes the object first', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.schedule(T0 + 40 * DAY);
    expect((await inspect(stub)).alarm).toBe(T0 + 30 * DAY);

    at(T0 + 30 * DAY);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toEqual({ keys: [], lastUse: undefined, alarm: null });
  });

  it("works with 'never', and leaves no alarm once it has gone off", async () => {
    at(T0);
    const stub = fresh('FOREVER');
    await stub.schedule(T0 + HOUR);
    expect((await inspect(stub)).alarm).toBe(T0 + HOUR);
    at(T0 + HOUR);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toMatchObject({ alarm: null });
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get('alarms'))).toBe(1);
  });

  it('deleteAlarm() cancels it; the expiry alarm stays', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.schedule(T0 + HOUR);
    await stub.unschedule();
    expect(await stub.alarmAt()).toBeNull();
    // Left early on purpose: when it goes off it checks again and moves to the expiry.
    at(T0 + HOUR);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get('alarms'))).toBeUndefined();
    expect((await inspect(stub)).alarm).toBe(T0 + 30 * DAY);
  });

  it('an earlier alarm replaces a later one', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.schedule(T0 + 3 * DAY);
    await stub.schedule(T0 + DAY);
    expect((await inspect(stub)).alarm).toBe(T0 + DAY);
    expect(await stub.alarmAt()).toBe(T0 + DAY);
  });

  it('runs again when onAlarm() throws', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.put('failNext', true);
    await stub.schedule(T0 + HOUR);
    at(T0 + HOUR);
    await runDurableObjectAlarm(stub).catch(() => {});
    expect(await stub.alarmAt()).toBe(T0 + HOUR);
    // The runtime retries a failed alarm; this stands in for the retry.
    await runInDurableObject(stub, (_i, s) => s.storage.setAlarm(T0 + HOUR));
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get('alarms'))).toBe(2);
    expect(await stub.alarmAt()).toBeNull();
  });
});
