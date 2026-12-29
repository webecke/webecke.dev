// The Worker through its real entry (webeckeApp), as the gate would reach it, over a real
// SQLite database with the migrations applied.
import { fakeNotify, type NotifyBinding } from '@webecke/sdk/notify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readToday, todaysPassages } from '../shared/anchors';
import { inPlay, themesOfWeek } from '../shared/calendar';
import type { Journal, Step } from '../shared/types';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { localTime, sendReminders } from '../worker/reminders';
import { testDb } from './d1';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;

let db: D1Database;
let today: string;
/** It's this day for the Worker and for the person. */
function setDay(date: string) {
  today = date;
  vi.setSystemTime(new Date(`${date}T18:00:00Z`));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  setDay('2027-01-06'); // a Wednesday; its week starts on the 4th
  ({ db } = testDb());
});
afterEach(() => void vi.useRealTimers());

async function raw(request: Request, who = 'sam') {
  const env = { DB: db, ASSETS: assets, WEBECKE_DEV_USER: JSON.stringify({ id: who, name: who, email: `${who}@example.com`, groups: ['family'] }) } as unknown as Env;
  return worker.fetch!(request as Request<unknown, IncomingRequestCfProperties>, env, ctx);
}
async function call(method: string, path: string, body?: unknown, { who = 'sam', date = today as string | null } = {}) {
  const res = await raw(
    new Request(`http://localhost:8787${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(date && { 'x-today': date }) },
      ...(body !== undefined && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    }),
    who,
  );
  const data = (await res.json()) as Journal & { error?: string };
  return { status: res.status, ...data };
}
const theme = (level: string, period: string, name = period) => call('POST', '/api/themes', { level, period, name });
const startWeek = (start: string, ...bodies: string[]) => call('PUT', `/api/weeks/${start}`, { focuses: bodies.map((body) => ({ body })) });
async function checkIn(start: string, outcome = 'yes', decision = 'keep', more: object = {}) {
  const { focuses } = await call('GET', '/api/journal');
  const outcomes = focuses.filter((f) => f.weekStart === start).map((f) => ({ id: f.id, outcome, decision }));
  return call('POST', `/api/weeks/${start}/check-in`, { win: 'Slept', note: '', outcomes, wraps: [], next: [], ...more });
}

describe('the page', () => {
  it('turns away anyone the gate didn’t sign in', async () => {
    for (const path of ['/', '/api/journal']) expect((await raw(new Request(`https://lantern.webecke.dev${path}`))).status, path).not.toBe(200);
  });

  it('serves its icons to anyone, since phones fetch them without cookies', async () => {
    expect((await raw(new Request('https://lantern.webecke.dev/icons/icon-180.png'))).status).toBe(200);
    expect((await raw(new Request('https://lantern.webecke.dev/iconsx/a.png'))).status).not.toBe(200);
  });

  it('has its security headers, and lets Sign out reach Account', async () => {
    const csp = (await raw(new Request('http://localhost:8787/'))).headers.get('content-security-policy')!;
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'self' https://account.webecke.dev");
  });

  it('never lets a journal be cached', async () => {
    expect((await raw(new Request('http://localhost:8787/api/journal'))).headers.get('cache-control')).toBe('no-store');
  });
});

describe('themes', () => {
  it('keeps one open theme per period, at any level', async () => {
    expect((await theme('year', '2027')).status).toBe(200);
    expect((await theme('quarter', '2027-Q1')).status).toBe(200);
    expect((await theme('month', '2027-02')).status).toBe(200);
    const again = await theme('quarter', '2027-Q1');
    expect(again.status).toBe(409);
    expect((await call('GET', '/api/journal')).themes).toHaveLength(3);
  });

  it('takes only this period or the next, and refuses bad fields', async () => {
    for (const p of ['2026', '2029', '2027-Q1', '']) expect((await theme('year', p)).status, p).toBe(400);
    expect((await theme('week', '2027')).status).toBe(400);
    expect((await theme('year', '2027', '   ')).status).toBe(400);
    expect((await theme('year', '2027', 'x'.repeat(61))).status).toBe(400);
    expect((await call('POST', '/api/themes', { level: 'year', period: '2027', name: 'A', signs: ['1', '2', '3', '4'] })).status).toBe(400);
  });

  it('starts the next period’s theme now, unless this one has its own', async () => {
    expect((await theme('month', '2027-02')).themes[0]!.startedOn).toBe('2027-01-06');
    await theme('quarter', '2027-Q1');
    expect((await theme('quarter', '2027-Q2')).themes.find((t) => t.period === '2027-Q2')!.startedOn).toBe('2027-04-01');
  });

  it('finishes early without touching the longer one, and makes room for another', async () => {
    await theme('year', '2027');
    const { themes } = await theme('quarter', '2027-Q1');
    const q = themes.find((t) => t.level === 'quarter')!;
    const done = await call('POST', `/api/themes/${q.id}/finish`, { learned: 'Mornings work' });
    expect(done.themes.find((t) => t.id === q.id)).toMatchObject({ closedOn: '2027-01-06', learned: 'Mornings work' });
    expect(done.themes.find((t) => t.level === 'year')!.closedOn).toBeNull();
    expect((await call('POST', `/api/themes/${q.id}/finish`, {})).status).toBe(404);
    expect((await theme('quarter', '2027-Q1', 'Round two')).status).toBe(200);
  });
});

describe('weeks', () => {
  it('starts this week and changes it, keeping midweek taps', async () => {
    const first = await startWeek('2027-01-04', 'Run', 'Read');
    expect(first.focuses.map((f) => [f.position, f.body])).toEqual([[0, 'Run'], [1, 'Read']]);
    const run = first.focuses[0]!;
    expect((await call('PUT', `/api/focuses/${run.id}`, { touched: true })).focuses[0]!.touched).toBe(true);
    const { focuses, weeks } = await call('PUT', '/api/weeks/2027-01-04', { focuses: [{ body: 'Sleep' }, { id: run.id, body: 'Run once' }] });
    expect(weeks).toHaveLength(1);
    expect(focuses.map((f) => [f.body, f.touched])).toEqual([['Sleep', false], ['Run once', true]]);
  });

  it('refuses other weeks, no focus, or too many', async () => {
    for (const w of ['2026-12-28', '2027-01-11', '2027-01-06']) expect((await startWeek(w, 'Run')).status, w).toBe(400);
    expect((await startWeek('2027-01-04')).status).toBe(400);
    expect((await startWeek('2027-01-04', ' ')).status).toBe(400);
    expect((await startWeek('2027-01-04', 'a', 'b', 'c', 'd')).status).toBe(400);
    expect((await call('GET', '/api/journal')).weeks).toHaveLength(0);
  });

  it('goes by the person’s date, within a day of UTC', async () => {
    setDay('2027-01-11'); // Monday in UTC, still Sunday for them
    expect((await call('PUT', '/api/weeks/2027-01-04', { focuses: [{ body: 'Run' }] }, { date: '2027-01-10' })).status).toBe(200);
    for (const date of ['2027-01-09', '2027-01-13', 'nope', null]) {
      expect((await call('PUT', '/api/weeks/2027-01-11', { focuses: [{ body: 'Run' }] }, { date })).status, String(date)).toBe(400);
    }
  });
});

describe('steps', () => {
  const plan = (steps: unknown, more: object = {}) => call('PUT', '/api/weeks/2027-01-04', { focuses: [{ body: 'Run again', steps, ...more }] });
  const did = (id: string, done: unknown, opts = {}) => call('PUT', `/api/steps/${id}`, { done }, opts);

  it('records the day of each time, and takes back the latest', async () => {
    const [run, shoes] = (await plan([{ body: 'Run', times: 3 }, { body: 'Buy shoes', times: 1 }])).focuses[0]!.steps as [Step, Step];
    expect(run).toMatchObject({ body: 'Run', times: 3, done: [] });
    await did(run.id, 1);
    await did(run.id, 1); // sent twice, counted once
    setDay('2027-01-08');
    expect((await did(run.id, 2)).focuses[0]!.steps[0]!.done).toEqual(['2027-01-06', '2027-01-08']);
    expect((await did(run.id, 1)).focuses[0]!.steps[0]!.done).toEqual(['2027-01-06']);
    await did(shoes.id, 1);
    for (const n of [2, -1, 0.5, '1', undefined]) expect((await did(shoes.id, n)).status, String(n)).toBe(400);
  });

  it('keeps what’s done when the week changes, even with fewer planned', async () => {
    const f = (await plan([{ body: 'Run', times: 3 }, { body: 'Stretch', times: 1 }])).focuses[0]!;
    const run = f.steps[0]!.id;
    await did(run, 2);
    const after = await plan([{ body: 'Walk', times: 1 }, { id: run, body: 'Jog', times: 1 }], { id: f.id });
    expect(after.focuses[0]!.steps).toMatchObject([{ body: 'Walk', done: [] }, { id: run, body: 'Jog', times: 1, done: ['2027-01-06', '2027-01-06'] }]);
    expect((await did(run, 1)).status).toBe(200);
    expect((await plan([], { id: f.id })).focuses[0]!.steps).toEqual([]);
  });

  it('only counts during its week, before the check-in', async () => {
    const id = (await plan([{ body: 'Run', times: 3 }])).focuses[0]!.steps[0]!.id;
    await did(id, 1);
    const { focuses } = await checkIn('2027-01-04', 'yes', 'keep', { next: [{ body: 'Run again', steps: [{ body: 'Run', times: 3 }] }] });
    expect((await did(id, 2)).status).toBe(404);
    const next = focuses.find((f) => f.weekStart === '2027-01-11')!.steps[0]!;
    expect(next).toMatchObject({ body: 'Run', done: [] });
    expect((await did(next.id, 1)).status).toBe(404); // not yet
    setDay('2027-01-11');
    expect((await did(next.id, 1)).status).toBe(200);
  });

  it('refuses bad steps', async () => {
    for (const steps of ['x', ['x'], [{ body: '', times: 1 }], [{ body: 'x'.repeat(81), times: 1 }], [{ body: 'x' }], [{ body: 'x', times: 0 }], [{ body: 'x', times: 8 }], Array(6).fill({ body: 'x', times: 1 })]) {
      expect((await plan(steps)).status, JSON.stringify(steps).slice(0, 40)).toBe(400);
    }
  });

  it('are each person’s own', async () => {
    const id = (await plan([{ body: 'Run', times: 3 }])).focuses[0]!.steps[0]!.id;
    expect((await did(id, 1, { who: 'alex' })).status).toBe(404);
    // Someone else's step id in your own week makes a new, empty one.
    await did(id, 1);
    const theirs = (await call('PUT', '/api/weeks/2027-01-04', { focuses: [{ body: 'Mine', steps: [{ id, body: 'Run', times: 3 }] }] }, { who: 'alex' })).focuses[0]!.steps[0]!;
    expect(theirs.id).not.toBe(id);
    expect(theirs.done).toEqual([]);
  });
});

describe('the check-in', () => {
  it('closes the week and opens the next one, once', async () => {
    const { focuses } = await startWeek('2027-01-04', 'Run', 'Read');
    const next = [{ from: focuses[0]!.id, body: 'Run', plan: 'Tuesday' }];
    const done = await checkIn('2027-01-04', 'some', 'keep', { next });
    expect(done.weeks.map((w) => [w.start, w.win, !!w.checkedInAt])).toEqual([['2027-01-04', 'Slept', true], ['2027-01-11', '', false]]);
    expect(done.focuses.filter((f) => f.weekStart === '2027-01-11')).toMatchObject([{ body: 'Run', plan: 'Tuesday', passes: 0, outcome: null }]);
    expect((await checkIn('2027-01-04')).status).toBe(409);
    expect((await startWeek('2027-01-04', 'Else')).status).toBe(409);
    // Next week exists now, so it can be changed ahead of time.
    expect((await startWeek('2027-01-11', 'Walk')).status).toBe(200);
  });

  it('can leave next week for later', async () => {
    await startWeek('2027-01-04', 'Run');
    expect((await checkIn('2027-01-04')).weeks).toHaveLength(1);
  });

  it('notices a focus kept after “not this week”, and starts over once it changes', async () => {
    const { focuses } = await startWeek('2027-01-04', 'Run');
    const one = await checkIn('2027-01-04', 'no', 'keep', { next: [{ from: focuses[0]!.id, body: 'Run' }] });
    const second = one.focuses.at(-1)!;
    expect(second.passes).toBe(1);
    setDay('2027-01-13');
    const two = await checkIn('2027-01-11', 'no', 'change', { next: [{ from: second.id, body: 'Walk' }] });
    expect(two.focuses.at(-1)!.passes).toBe(0);
  });

  it('reaches back one week and no further', async () => {
    await startWeek('2027-01-04', 'Run');
    setDay('2027-01-20');
    expect((await checkIn('2027-01-04')).status).toBe(400);
    setDay('2027-01-13');
    const late = await checkIn('2027-01-04', 'yes', 'keep', { next: [{ body: 'Swim' }] });
    expect(late.weeks.map((w) => w.start)).toEqual(['2027-01-04', '2027-01-11']);
  });

  it('needs an answer for every focus, and saves nothing when something’s wrong', async () => {
    await theme('month', '2027-01');
    const { focuses, themes } = await startWeek('2027-01-04', 'Run', 'Read');
    const path = '/api/weeks/2027-01-04/check-in';
    const good = focuses.map((f) => ({ id: f.id, outcome: 'yes', decision: 'keep' }));
    expect((await call('POST', path, { outcomes: good.slice(1), wraps: [], next: [] })).status).toBe(400);
    expect((await call('POST', path, { outcomes: [good[0], { ...good[1], outcome: 'failed' }], wraps: [], next: [] })).status).toBe(400);
    // January isn't over this week.
    expect((await call('POST', path, { outcomes: good, wraps: [{ id: themes[0]!.id, then: 'none' }], next: [] })).status).toBe(400);
    const { weeks } = await call('GET', '/api/journal');
    expect(weeks[0]!.checkedInAt).toBeNull();
  });

  it('wraps up what’s ending: carries it on, starts a new one, or goes without', async () => {
    setDay('2027-03-31'); // Wednesday; the quarter and the month end today
    await call('POST', '/api/themes', { level: 'quarter', period: '2027-Q1', name: 'Base', why: 'Energy', signs: ['Stairs'] });
    const { themes } = await theme('month', '2027-03', 'Sleep');
    await startWeek('2027-03-29', 'Run');
    setDay('2027-04-04');
    const id = (level: string) => themes.find((t) => t.level === level)!.id;
    const done = await checkIn('2027-03-29', 'yes', 'keep', {
      wraps: [{ id: id('quarter'), then: 'continue', learned: 'Slow is fine' }, { id: id('month'), then: 'new', name: 'Water' }],
    });
    expect(done.themes.find((t) => t.id === id('quarter'))).toMatchObject({ closedOn: '2027-03-31', learned: 'Slow is fine' });
    expect(done.themes.filter((t) => !t.closedOn).map((t) => [t.period, t.name, t.why, t.signs])).toEqual([
      ['2027-04', 'Water', '', []],
      ['2027-Q2', 'Base', 'Energy', ['Stairs']],
    ]);
  });

  it('lets a theme wrapped up early in its last week finish that week', async () => {
    setDay('2026-12-28'); // Monday; December ends on Thursday
    const { themes } = await theme('month', '2026-12', 'Sleep');
    await startWeek('2026-12-28', 'Run');
    const done = await checkIn('2026-12-28', 'yes', 'keep', { wraps: [{ id: themes[0]!.id, then: 'new', name: 'Water' }] });
    expect(done.themes.map((t) => [t.name, t.startedOn, t.closedOn])).toEqual([['Sleep', '2026-12-28', '2026-12-31'], ['Water', '2027-01-01', null]]);
    expect(themesOfWeek(done.themes, '2026-12-28').map((t) => t.name)).toEqual(['Sleep']);
    expect(inPlay(done.themes, '2026-12-28').map((t) => t.name)).toEqual(['Sleep']);
    expect(inPlay(done.themes, '2027-01-01').map((t) => t.name)).toEqual(['Water']);
  });

  it('leaves alone a theme already set up for the next period', async () => {
    setDay('2027-01-31');
    const { themes } = await theme('month', '2027-01', 'Sleep');
    await theme('month', '2027-02', 'Water');
    await startWeek('2027-01-25', 'Run');
    const done = await checkIn('2027-01-25', 'yes', 'keep', { wraps: [{ id: themes[0]!.id, then: 'continue' }] });
    expect(done.themes.filter((t) => !t.closedOn).map((t) => t.name)).toEqual(['Water']);
  });
});

describe('privacy', () => {
  it('keeps every person’s journal to themselves', async () => {
    const { themes } = await theme('year', '2027', 'Private');
    const { focuses } = await startWeek('2027-01-04', 'Secret');
    await call('PUT', '/api/reminder', { day: 0, hour: 19, timeZone: 'America/Denver' });
    const alex = { who: 'alex' };
    expect(await call('GET', '/api/journal', undefined, alex)).toEqual({ status: 200, themes: [], weeks: [], focuses: [], reminder: null, anchors: [], anchorReads: { days: 0, last: null } });
    const [t, f] = [themes[0]!.id, focuses[0]!.id];
    expect((await call('PUT', `/api/themes/${t}`, { name: 'Mine' }, alex)).status).toBe(404);
    expect((await call('POST', `/api/themes/${t}/finish`, {}, alex)).status).toBe(404);
    expect((await call('DELETE', `/api/themes/${t}`, undefined, alex)).status).toBe(404);
    expect((await call('PUT', `/api/focuses/${f}`, { touched: true }, alex)).status).toBe(404);
    expect((await call('POST', '/api/weeks/2027-01-04/check-in', { outcomes: [], wraps: [], next: [] }, alex)).status).toBe(404);
    // Naming someone else's focus in your own week makes a new one of yours.
    const theirs = await call('PUT', '/api/weeks/2027-01-04', { focuses: [{ id: f, body: 'Hi' }] }, alex);
    expect(theirs.focuses[0]!.id).not.toBe(f);
    await call('DELETE', '/api/reminder', undefined, alex);
    expect(await call('GET', '/api/journal')).toMatchObject({ themes: [{ name: 'Private' }], focuses: [{ body: 'Secret', touched: false }], reminder: { day: 0, hour: 19 } });
  });

  it('answers 404 for unknown paths and 400 for a body that isn’t one', async () => {
    expect((await call('GET', '/api/nope')).status).toBe(404);
    expect((await call('POST', '/api/nope', {})).status).toBe(404);
    expect((await call('POST', '/api/themes', 'not json')).status).toBe(400);
  });
});

describe('anchors', () => {
  const add = (...texts: string[]) => call('POST', '/api/anchors', { passages: texts.map((text) => ({ text, source: 'Someone' })) });
  const read = () => call('PUT', '/api/anchors/read', {});
  const words = (j: Journal) => todaysPassages(j, today).map((p) => p.text);

  it('reads single ones daily and takes turns with the rest, moving on only with days read', async () => {
    await add('Always');
    let j = await add('A', 'B', 'C');
    expect(words(j)).toEqual(['Always', 'A']);
    expect(readToday(j.anchorReads, today)).toBe(false);
    j = await read();
    expect(readToday(j.anchorReads, today)).toBe(true);
    expect(words(j)).toEqual(['Always', 'A']); // the same if read again
    expect((await read()).anchorReads).toEqual({ days: 1, last: '2027-01-06' });
    setDay('2027-01-10'); // days away skip nothing
    j = await call('GET', '/api/journal');
    expect(readToday(j.anchorReads, today)).toBe(false);
    expect(words(j)).toEqual(['Always', 'B']);
    await read();
    setDay('2027-01-11');
    expect(words(await read())).toEqual(['Always', 'C']);
    setDay('2027-01-12');
    expect(words(await call('GET', '/api/journal'))).toEqual(['Always', 'A']);
  });

  it('changes, reorders, sets aside, brings back last, and deletes', async () => {
    await add('A');
    await add('B');
    const [a, b, c] = (await add('C')).anchors.map((x) => x.id) as [string, string, string];
    expect(words(await call('PUT', '/api/anchors/order', { ids: [c, a, b] }))).toEqual(['C', 'A', 'B']);
    expect(words(await call('PUT', `/api/anchors/${a}`, { passages: [{ text: ' A2 ' }] }))).toEqual(['C', 'A2', 'B']);
    expect(words(await call('PUT', `/api/anchors/${c}/aside`, { aside: true }))).toEqual(['A2', 'B']);
    expect((await call('PUT', '/api/anchors/order', { ids: [c, a, b] })).status).toBe(409);
    expect((await call('PUT', '/api/anchors/order', { ids: [a, a] })).status).toBe(409);
    expect(words(await call('PUT', `/api/anchors/${c}/aside`, { aside: false }))).toEqual(['A2', 'B', 'C']);
    expect(words(await call('PUT', `/api/anchors/${a}/aside`, { aside: false }))).toEqual(['A2', 'B', 'C']); // already there
    expect(words(await call('DELETE', `/api/anchors/${b}`))).toEqual(['A2', 'C']);
    expect((await call('DELETE', `/api/anchors/${b}`)).status).toBe(404);
    expect((await call('PUT', `/api/anchors/${b}/aside`, { aside: false })).status).toBe(404);
  });

  it('holds seven at a time, however one gets in', async () => {
    const first = (await add('0')).anchors[0]!.id;
    await call('PUT', `/api/anchors/${first}/aside`, { aside: true });
    for (let i = 1; i <= 7; i++) expect((await add(String(i))).status).toBe(200);
    expect((await add('8')).status).toBe(409);
    expect((await call('PUT', `/api/anchors/${first}/aside`, { aside: false })).status).toBe(409);
    expect((await call('GET', '/api/journal')).anchors).toHaveLength(8);
  });

  it('refuses empty, too long or too many passages', async () => {
    for (const passages of [undefined, [], 'x', ['x'], [{ text: ' ' }], [{ text: 'x'.repeat(1001) }], [{ text: 'x', source: 'x'.repeat(101) }], Array(13).fill({ text: 'x' })]) {
      expect((await call('POST', '/api/anchors', { passages })).status, JSON.stringify(passages)?.slice(0, 40)).toBe(400);
    }
  });

  it('keeps each person’s own private', async () => {
    const id = (await add('Mine')).anchors[0]!.id;
    await read();
    const other = { who: 'alex' };
    expect(await call('GET', '/api/journal', undefined, other)).toMatchObject({ anchors: [], anchorReads: { days: 0, last: null } });
    expect((await call('PUT', `/api/anchors/${id}`, { passages: [{ text: 'Hacked' }] }, other)).status).toBe(404);
    expect((await call('PUT', `/api/anchors/${id}/aside`, { aside: true }, other)).status).toBe(404);
    expect((await call('PUT', '/api/anchors/order', { ids: [id] }, other)).status).toBe(409);
    expect((await call('DELETE', `/api/anchors/${id}`, undefined, other)).status).toBe(404);
    expect(words(await call('GET', '/api/journal'))).toEqual(['Mine']);
  });
});

describe('the weekly reminder', () => {
  const denver = { day: 0, hour: 19, timeZone: 'America/Denver' };
  /** Runs the hourly schedule at a moment in UTC. */
  async function tick(at: string, binding: NotifyBinding & { messages?: unknown[] } = fakeNotify()) {
    await sendReminders({ DB: db, WEBECKE_NOTIFY: binding } as unknown as Env, new Date(at));
    return binding.messages ?? [];
  }

  it('knows the time where someone is', () => {
    expect(localTime(new Date('2027-01-11T02:00:00Z'), 'America/Denver')).toEqual({ date: '2027-01-10', day: 0, hour: 19 });
    expect(localTime(new Date(), 'Not/AZone')).toBeNull();
  });

  it('goes out once, at their hour, and says nothing personal', async () => {
    await startWeek('2027-01-04', 'Secret');
    await call('PUT', '/api/reminder', denver);
    expect(await tick('2027-01-11T01:00:00Z')).toEqual([]); // 6 PM Sunday
    expect(await tick('2027-01-11T02:00:00Z')).toEqual([{ to: ['sam'], title: 'Time for your weekly check-in', path: '/', tag: 'check-in' }]);
    expect(await tick('2027-01-11T03:00:00Z')).toEqual([]);
    expect(await tick('2027-01-18T02:00:00Z')).toHaveLength(1);
  });

  it('skips someone who already checked in, and stops once it’s off', async () => {
    await call('PUT', '/api/reminder', denver);
    await startWeek('2027-01-04', 'Run');
    await checkIn('2027-01-04');
    expect(await tick('2027-01-11T02:00:00Z')).toEqual([]);
    await call('DELETE', '/api/reminder');
    expect(await tick('2027-01-18T02:00:00Z')).toEqual([]);
  });

  it('tries again an hour later when it couldn’t be sent', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await call('PUT', '/api/reminder', denver);
    await tick('2027-01-11T02:00:00Z', { send: async () => ({ ok: false, error: 'unavailable' }) });
    expect(await tick('2027-01-11T03:00:00Z')).toHaveLength(1);
  });

  it('waits for next week when the time picked has already gone by today', async () => {
    vi.setSystemTime(new Date('2027-01-11T03:30:00Z')); // 8:30 PM Sunday in Denver
    await call('PUT', '/api/reminder', denver, { date: '2027-01-10' });
    expect(await tick('2027-01-11T04:00:00Z')).toEqual([]);
  });

  it('refuses a day, hour or time zone that isn’t one', async () => {
    for (const bad of [{ day: 7 }, { hour: 24 }, { hour: 1.5 }, { timeZone: 'Not/AZone' }, { timeZone: undefined }]) {
      expect((await call('PUT', '/api/reminder', { ...denver, ...bad })).status, JSON.stringify(bad)).toBe(400);
    }
  });
});
