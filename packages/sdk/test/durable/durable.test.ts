import { env } from 'cloudflare:workers';
import { evictDurableObject, runInDurableObject } from 'cloudflare:test';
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
/** A new stub for the same object, as the next request from the Worker would get. */
function again<K extends keyof Env>(binding: K, stub: DurableObjectStub) {
  return (testEnv[binding] as DurableObjectNamespace).get(stub.id) as ReturnType<Env[K]['get']>;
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

/**
 * Makes the object's alarm go off now, as runDurableObjectAlarm does. That one clears the
 * alarm with ctx.storage.deleteAlarm(), which WebeckeObject refuses, so this calls the
 * runtime's own.
 */
async function fireAlarm(stub: DurableObjectStub): Promise<boolean> {
  return runInDurableObject(stub, async (instance, state) => {
    if ((await state.storage.getAlarm()) === null) return false;
    await (Object.getPrototypeOf(state.storage) as DurableObjectStorage).deleteAlarm.call(state.storage);
    await instance.alarm?.();
    return true;
  });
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
    expect(await fireAlarm(stub)).toBe(true);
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
    expect(await fireAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toEqual({ keys: [], lastUse: undefined, alarm: null });
  });

  it('an object used since keeps going, and expires counting from its last use', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.put('a', 1);
    at(T0 + 20 * DAY);
    await stub.get('a');

    at(T0 + 30 * DAY);
    expect(await fireAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toMatchObject({ lastUse: T0 + 20 * DAY, alarm: T0 + 50 * DAY });
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get('a'))).toBe(1);

    at(T0 + 50 * DAY);
    expect(await fireAlarm(stub)).toBe(true);
    expect((await inspect(stub)).keys).toEqual([]);
  });

  it("'never' sets no alarm and keeps everything", async () => {
    at(T0);
    const stub = fresh('FOREVER');
    await stub.put('a', 1);
    expect(await inspect(stub)).toEqual({ keys: ['a'], lastUse: undefined, alarm: null });
    at(T0 + 1000 * DAY);
    expect(await fireAlarm(stub)).toBe(false);
    expect(await stub.get('a')).toBe(1);
  });

  it('closes open WebSockets', async () => {
    at(T0);
    const stub = fresh('THING');
    const ws = (await stub.fetch('https://do/', { headers: { upgrade: 'websocket' } })).webSocket!;
    ws.accept();
    const closed = new Promise<number>((resolve) => ws.addEventListener('close', (e) => resolve(e.code)));
    at(T0 + 30 * DAY);
    await fireAlarm(stub);
    expect(await closed).toBe(1001);
  });

  it('a shorter expireAfter after a deploy moves the alarm earlier when the object next starts', async () => {
    globalThis.__expireAfter = 365;
    at(T0);
    const stub = fresh('CONFIGURABLE');
    await stub.put('a', 1);
    expect((await inspect(stub)).alarm).toBe(T0 + 365 * DAY);

    await evictDurableObject(stub);
    globalThis.__expireAfter = 30;
    at(T0 + 2 * HOUR);
    await stub.get('a');
    // Set from the last use before the deploy; when it goes off, it moves on to 30 days from now.
    expect((await inspect(stub)).alarm).toBe(T0 + 30 * DAY);
    at(T0 + 30 * DAY);
    expect(await fireAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toMatchObject({ keys: [STORAGE_KEYS.lastUse, 'a'], alarm: T0 + 2 * HOUR + 30 * DAY });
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
    expect(await fireAlarm(stub)).toBe(true);
    expect(await stub.alarmAt()).toBeNull();
    let state = await inspect(stub);
    expect(state).toMatchObject({ lastUse: T0 + 5 * DAY, alarm: T0 + 35 * DAY });
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get('alarms'))).toBe(1);

    at(T0 + 35 * DAY);
    expect(await fireAlarm(stub)).toBe(true);
    state = await inspect(stub);
    expect(state).toEqual({ keys: [], lastUse: undefined, alarm: null });
  });

  it('set after the expiry never goes off: the expiry deletes the object first', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.schedule(T0 + 40 * DAY);
    expect((await inspect(stub)).alarm).toBe(T0 + 30 * DAY);

    at(T0 + 30 * DAY);
    expect(await fireAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toEqual({ keys: [], lastUse: undefined, alarm: null });
  });

  it("works with 'never', and leaves no alarm once it has gone off", async () => {
    at(T0);
    const stub = fresh('FOREVER');
    await stub.schedule(T0 + HOUR);
    expect((await inspect(stub)).alarm).toBe(T0 + HOUR);
    at(T0 + HOUR);
    expect(await fireAlarm(stub)).toBe(true);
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
    expect(await fireAlarm(stub)).toBe(true);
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

  it('runs again 2 seconds after onAlarm() throws', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.put('failNext', true);
    await stub.schedule(T0 + HOUR);
    at(T0 + HOUR);
    expect(await fireAlarm(stub)).toBe(true);
    expect(await stub.alarmAt()).toBe(T0 + HOUR + 2000);
    expect((await inspect(stub)).alarm).toBe(T0 + HOUR + 2000);
    at(T0 + HOUR + 2000);
    expect(await fireAlarm(stub)).toBe(true);
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get('alarms'))).toBe(2);
    expect(await stub.alarmAt()).toBeNull();
    expect(await inspect(stub)).toMatchObject({ keys: [STORAGE_KEYS.lastUse, 'alarms'], alarm: T0 + HOUR + 30 * DAY });
  });

  it('gives up after 6 failures, and the object still expires', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.put('failAlways', true);
    await stub.schedule(T0 + HOUR);
    let t = T0 + HOUR;
    for (let failures = 1; failures <= 6; failures++) {
      at(t);
      expect(await fireAlarm(stub)).toBe(true);
      t += 1000 * 2 ** failures;
    }
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get('alarms'))).toBe(6);
    expect(await stub.alarmAt()).toBeNull();
    const s = await inspect(stub);
    expect(s.keys).not.toContain(STORAGE_KEYS.alarmFailures);
    expect(s.alarm).toBe(s.lastUse! + 30 * DAY);
    at(s.lastUse! + 30 * DAY);
    expect(await fireAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toEqual({ keys: [], lastUse: undefined, alarm: null });
  });
});

/** A WebSocket to the object, and a promise of the close code once the object closes it. */
async function connect(stub: DurableObjectStub) {
  const ws = (await stub.fetch('https://do/', { headers: { upgrade: 'websocket' } })).webSocket!;
  ws.accept();
  const closed = new Promise<number>((resolve) =>
    ws.addEventListener('close', (event) => {
      try {
        ws.close(event.code);
      } catch {
        // closed already
      }
      resolve(event.code);
    }),
  );
  return { ws, closed };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

// Note: right after it constructs an object, the test harness calls
// ctx.blockConcurrencyWhile(), which WebeckeObject checks after just as it does after
// onStart(). So these tests can't tell those two checks apart; both run the same code.
describe('ordinary code counts the way it should', () => {
  it('a getter read over RPC is use, so an object read every day is kept', async () => {
    at(T0);
    const stub = fresh('GETTER');
    await stub.put('count', 5);
    for (let day = 1; day <= 40; day++) {
      at(T0 + day * DAY);
      expect(await stub.count).toBe(5);
      await fireAlarm(stub);
    }
  });

  it('something stored while starting gets an expiry, even before any use', async () => {
    at(T0);
    const stub = fresh('GETTER');
    // Starting the object without using it: onStart() stores 'seeded'.
    expect(await inspect(stub)).toEqual({ keys: [STORAGE_KEYS.lastUse, 'seeded'], lastUse: T0, alarm: T0 + 30 * DAY });
    at(T0 + 30 * DAY);
    expect(await fireAlarm(stub)).toBe(true);
    expect((await inspect(stub)).keys).toEqual([]);
  });

  it('a SQL table counts as something stored', async () => {
    at(T0);
    const stub = fresh('THING');
    await runInDurableObject(stub, (_i, state) => {
      state.storage.sql.exec('CREATE TABLE moves (n INTEGER)');
    });
    await evictDurableObject(stub);
    expect(await inspect(stub)).toEqual({ keys: [STORAGE_KEYS.lastUse], lastUse: T0, alarm: T0 + 30 * DAY });
  });

  it('fetch and webSocketMessage written as class fields are use', async () => {
    at(T0);
    const stub = fresh('FIELD_HANDLERS');
    expect(await (await stub.fetch('https://do/')).text()).toBe('field');
    expect(await inspect(stub)).toMatchObject({ lastUse: T0, alarm: T0 + 30 * DAY });
    const { ws } = await connect(stub);
    const replies: string[] = [];
    ws.addEventListener('message', (event) => replies.push(String(event.data)));
    at(T0 + 2 * HOUR);
    ws.send('hi');
    await expect.poll(() => replies).toEqual(['echo:hi']);
    expect((await inspect(stub)).lastUse).toBe(T0 + 2 * HOUR);
    ws.close();
  });

  it('calls on a returned RpcTarget that call markUsed() are use', async () => {
    at(T0);
    const stub = fresh('TARGET');
    using session = await stub.join();
    for (let day = 10; day <= 40; day += 10) {
      at(T0 + day * DAY);
      await session.say(`day ${day}`);
      await fireAlarm(stub);
      expect(await runInDurableObject(stub, (_i, state) => state.storage.kv.get('said'))).toBe(`day ${day}`);
    }
  });

  it("blockConcurrencyWhile() in the constructor isn't use: an unused object still expires", async () => {
    at(T0);
    const stub = fresh('SLOW_START');
    await stub.put('a', 1);
    await evictDurableObject(stub);
    at(T0 + 30 * DAY);
    expect(await fireAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toEqual({ keys: [], lastUse: undefined, alarm: null });
  });

  it("a client closing its socket isn't use, even when webSocketClose() calls the object's own methods", async () => {
    at(T0);
    const stub = fresh('SAYS_BYE');
    const { ws } = await connect(stub);
    at(T0 + 2 * HOUR);
    ws.close(1000);
    await settle();
    expect((await inspect(stub)).lastUse).toBe(T0);
  });

  it('a hot method of its own stays cheap', async () => {
    at(T0);
    const stub = fresh('HOT');
    await stub.nested(10);
    // The first version spent about 500 ms on these; unwrapped they take a few.
    expect(await stub.nested(100_000)).toBeLessThan(100);
    expect(await stub.outermost(100_000)).toBeLessThan(200);
    expect((await inspect(stub)).keys).toEqual([STORAGE_KEYS.lastUse]);
  });
});

describe('nothing is left behind', () => {
  it("doesn't write back what an instance remembers from before the expiry", async () => {
    at(T0);
    const stub = fresh('REMEMBERS');
    expect(await stub.bump()).toBe(1);
    expect(await stub.bump()).toBe(2);
    at(T0 + 30 * DAY);
    expect(await fireAlarm(stub)).toBe(true);
    // The old instance is reset: that request fails, and the next one starts afresh.
    await expect(stub.bump()).rejects.toThrow(/went unused and its storage was deleted/);
    expect(await again('REMEMBERS', stub).bump()).toBe(1);
  });

  it("sockets the expiry closes don't run the app's webSocketClose()", async () => {
    at(T0);
    for (const binding of ['SAYS_BYE', 'COUNTS_LEAVERS'] as const) {
      const stub = fresh(binding);
      const { closed } = await connect(stub);
      at(T0 + 30 * DAY);
      expect(await fireAlarm(stub)).toBe(true);
      expect(await closed).toBe(1001);
      await settle();
      expect(await inspect(again(binding, stub))).toEqual({ keys: [], lastUse: undefined, alarm: null });
      at(T0);
    }
  });

  it('what webSocketClose() stores gets an expiry', async () => {
    at(T0);
    const stub = fresh('COUNTS_LEAVERS');
    const { ws } = await connect(stub);
    ws.close(1000);
    await settle();
    // The connect saved no data, only the last use; the close stored 'left'.
    expect(await inspect(stub)).toEqual({ keys: [STORAGE_KEYS.lastUse, 'left'], lastUse: T0, alarm: T0 + 30 * DAY });
  });

  it('refuses alarm written as a class field', async () => {
    const stub = fresh('ALARM_FIELD');
    await expect(stub.put('a', 1)).rejects.toThrow(/AlarmField must not define alarm\(\)/);
  });

  it('deleteAll() then writing still expires', async () => {
    at(T0);
    const stub = fresh('RESETS');
    await stub.put('a', 1);
    at(T0 + DAY);
    await stub.newGame();
    expect(await inspect(stub)).toEqual({ keys: [STORAGE_KEYS.lastUse, 'board'], lastUse: T0 + DAY, alarm: T0 + 31 * DAY });
    at(T0 + 31 * DAY);
    expect(await fireAlarm(stub)).toBe(true);
    expect((await inspect(stub)).keys).toEqual([]);
  });

  it('ctx.storage.setAlarm() and deleteAlarm() throw', async () => {
    const stub = fresh('RESETS');
    await expect(stub.setOwnAlarm()).rejects.toThrow(/Resets: ctx\.storage\.setAlarm\(\) isn't allowed.*Use this\.setAlarm\(\)/);
    await expect(again('RESETS', stub).deleteOwnAlarm()).rejects.toThrow(/ctx\.storage\.deleteAlarm\(\) isn't allowed.*Use this\.deleteAlarm\(\)/);
  });

  it('an alarm lost some other way is set again when the object next starts', async () => {
    at(T0);
    const stub = fresh('THING');
    await stub.put('a', 1);
    await runInDurableObject(stub, (_i, state) => (Object.getPrototypeOf(state.storage) as DurableObjectStorage).deleteAlarm.call(state.storage));
    expect((await inspect(stub)).alarm).toBeNull();
    await evictDurableObject(stub);
    expect((await inspect(stub)).alarm).toBe(T0 + 30 * DAY);
  });

  it('an empty object woken by a leftover alarm stores nothing', async () => {
    at(T0);
    const stub = fresh('THING');
    await runInDurableObject(stub, (_i, state) => (Object.getPrototypeOf(state.storage) as DurableObjectStorage).setAlarm.call(state.storage, T0 + DAY));
    at(T0 + DAY);
    expect(await fireAlarm(stub)).toBe(true);
    expect(await inspect(stub)).toEqual({ keys: [], lastUse: undefined, alarm: null });
  });
});
