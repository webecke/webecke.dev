/**
 * The app's API. Everything is one person's own: every statement is keyed by user.id, so
 * nobody can read or change anyone else's by guessing an id. Changes answer with the
 * person's whole journal (it's small: a few rows a week).
 *
 * The page says what day it is where the person is (`x-today`), since the Worker only
 * knows UTC; anything over a day off is refused.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { addDays, inPlay, isDate, nextPeriod, openIn, periodOf, periodRange, toWrapUp, weekStart } from '../shared/calendar';
import { LEVELS, MAX, type Anchor, type AnchorReads, type Decision, type Focus, type Journal, type Level, type Outcome, type Reminder, type Step, type Theme, type Week } from '../shared/types';
import type { Env } from './env';
import { localTime } from './reminders';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

/** An answer that isn't a success, with a message to show. */
class Refused extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
const bad = (message: string) => new Refused(400, message);

type Body = Record<string, unknown>;
const isObject = (v: unknown): v is Body => typeof v === 'object' && v !== null && !Array.isArray(v);

function text(v: unknown, max: number, what: string, required = false): string {
  if (v !== undefined && v !== null && typeof v !== 'string') throw bad(`${what} must be text.`);
  const s = (v ?? '').trim();
  if (required && !s) throw bad(`${what} can’t be empty.`);
  if (s.length > max) throw bad(`${what} can be at most ${max} characters.`);
  return s;
}

function list(v: unknown, max: number, what: string): unknown[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > max) throw bad(`${what} can have at most ${max}.`);
  return v;
}

function oneOf<T extends string>(v: unknown, options: readonly T[], what: string): T {
  if (!options.includes(v as T)) throw bad(`${what} must be one of: ${options.join(', ')}.`);
  return v as T;
}

const signs = (v: unknown) => list(v, MAX.signs, 'Signs').map((s) => text(s, MAX.sign, 'A sign')).filter(Boolean);

function stepInputs(v: unknown) {
  return list(v, MAX.steps, 'Steps').map((s) => {
    if (!isObject(s)) throw bad('Each step must be an object.');
    const times = s.times as number;
    if (!Number.isInteger(times) || times < 1 || times > MAX.times) throw bad(`A step can be done 1 to ${MAX.times} times.`);
    return { id: typeof s.id === 'string' ? s.id : null, body: text(s.body, MAX.step, 'A step', true), times };
  });
}

function focusInputs(v: unknown) {
  return list(v, MAX.focuses, 'A week').map((f) => {
    if (!isObject(f)) throw bad('Each focus must be an object.');
    return {
      id: typeof f.id === 'string' ? f.id : null,
      from: typeof f.from === 'string' ? f.from : null,
      body: text(f.body, MAX.body, 'A focus', true),
      plan: text(f.plan, MAX.plan, 'When and where'),
      offTheme: f.offTheme === true,
      steps: stepInputs(f.steps),
    };
  });
}

function passages(v: unknown) {
  const all = list(v, MAX.passages, 'An anchor').map((p) => {
    if (!isObject(p)) throw bad('Each passage must be an object.');
    return { text: text(p.text, MAX.passage, 'A passage', true), source: text(p.source, MAX.source, 'Where it’s from') };
  });
  if (!all.length) throw bad('An anchor needs some words.');
  return JSON.stringify(all);
}

export async function readJournal(db: D1Database, userId: string): Promise<Journal> {
  const [themes, weeks, focuses, reminder, anchors, anchorReads, stepRows] = await db.batch([
    db
      .prepare(
        `select id, level, period, name, why, signs, started_on as startedOn, ends_on as endsOn, closed_on as closedOn, learned, created_at as createdAt
         from themes where user_id = ? order by ends_on, created_at`,
      )
      .bind(userId),
    db.prepare('select start, win, note, checked_in_at as checkedInAt from weeks where user_id = ? order by start').bind(userId),
    db
      .prepare(
        `select id, week_start as weekStart, position, body, plan, off_theme as offTheme, touched, passes, outcome, decision
         from focuses where user_id = ? order by week_start, position`,
      )
      .bind(userId),
    db.prepare('select day, hour from reminders where user_id = ?').bind(userId),
    db.prepare('select id, passages, aside from anchors where user_id = ? order by position, created_at').bind(userId),
    db.prepare('select count(*) as days, max(day) as last from anchor_reads where user_id = ?').bind(userId),
    db.prepare('select id, focus_id as focusId, body, times, done from steps where user_id = ? order by focus_id, position').bind(userId),
  ]);
  const steps = new Map<string, Step[]>();
  for (const { focusId, done, ...s } of stepRows!.results as (Omit<Step, 'done'> & { focusId: string; done: string })[]) {
    steps.set(focusId, [...(steps.get(focusId) ?? []), { ...s, done: JSON.parse(done) as string[] }]);
  }
  type Raw<T, K extends keyof T, V> = Omit<T, K> & Record<K, V>;
  return {
    themes: (themes!.results as Raw<Theme, 'signs', string>[]).map((t) => ({ ...t, signs: JSON.parse(t.signs) as string[] })),
    weeks: weeks!.results as Week[],
    focuses: (focuses!.results as Raw<Omit<Focus, 'steps'>, 'offTheme' | 'touched', number>[]).map((f) => ({ ...f, offTheme: !!f.offTheme, touched: !!f.touched, steps: steps.get(f.id) ?? [] })),
    reminder: (reminder!.results[0] as Reminder | undefined) ?? null,
    anchors: (anchors!.results as { id: string; passages: string; aside: number }[]).map((a) => ({ id: a.id, passages: JSON.parse(a.passages) as Anchor['passages'], aside: !!a.aside })),
    anchorReads: anchorReads!.results[0] as AnchorReads,
  };
}

function insertTheme(db: D1Database, userId: string, t: { level: Level; period: string; name: string; why: string; signs: string[]; startedOn: string }) {
  return db
    .prepare(
      `insert into themes (id, user_id, level, period, name, why, signs, started_on, ends_on, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), userId, t.level, t.period, t.name, t.why, JSON.stringify(t.signs), t.startedOn, periodRange(t.period).end, new Date().toISOString());
}

type NewFocus = { id: string; body: string; plan: string; offTheme: boolean; passes: number };
function insertFocus(db: D1Database, userId: string, start: string, position: number, f: NewFocus) {
  return db
    .prepare('insert into focuses (id, user_id, week_start, position, body, plan, off_theme, passes) values (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(f.id, userId, start, position, f.body, f.plan, f.offTheme ? 1 : 0, f.passes);
}

/** A focus's steps. Ones kept from `old` keep what's done on them. */
function insertSteps(db: D1Database, userId: string, focusId: string, wanted: ReturnType<typeof stepInputs>, old: Step[] = []) {
  return wanted.map((s, i) => {
    const kept = old.find((o) => o.id === s.id);
    return db
      .prepare('insert into steps (id, user_id, focus_id, position, body, times, done) values (?, ?, ?, ?, ?, ?, ?)')
      .bind(kept?.id ?? crypto.randomUUID(), userId, focusId, i, s.body, s.times, JSON.stringify(kept?.done ?? []));
  });
}

/** Runs a batch (all or nothing); a unique-key clash means another tab or tap got there first. */
async function commit(db: D1Database, statements: D1PreparedStatement[], clash: string) {
  try {
    await db.batch(statements);
  } catch (e) {
    if (/unique constraint/i.test(String((e as Error).message))) throw new Refused(409, clash);
    throw e;
  }
}

async function route(request: Request, env: Env, userId: string): Promise<void | 'not found'> {
  const { pathname } = new URL(request.url);
  const { method } = request;
  const db = env.DB;
  if (method === 'GET') return pathname === '/api/journal' ? undefined : 'not found';

  const today = request.headers.get('x-today');
  const now = new Date().toISOString();
  const utcToday = now.slice(0, 10);
  if (!isDate(today) || today < addDays(utcToday, -1) || today > addDays(utcToday, 1)) {
    throw bad('Your device’s date looks wrong. Check it and try again.');
  }
  const thisWeek = weekStart(today);
  let body: Body = {};
  if (method !== 'DELETE') {
    const parsed: unknown = await request.json().catch(() => null);
    if (!isObject(parsed)) throw bad('That didn’t come through. Try again.');
    body = parsed;
  }

  // ---------- Themes ----------

  if (pathname === '/api/themes' && method === 'POST') {
    const level = oneOf(body.level, LEVELS, 'Length');
    const period = oneOf(body.period, [periodOf(level, today), nextPeriod(level, today)], 'When');
    const { themes } = await readJournal(db, userId);
    // One for the next period can start pointing the way now, unless this period has its own.
    const busy = inPlay(themes, today).some((t) => t.level === level);
    const early = period !== periodOf(level, today);
    const theme = {
      level,
      period,
      name: text(body.name, MAX.name, 'The name', true),
      why: text(body.why, MAX.why, 'The why'),
      signs: signs(body.signs),
      startedOn: early && busy ? periodRange(period).start : today,
    };
    return commit(db, [insertTheme(db, userId, theme)], 'You already have a theme for then.');
  }

  const theme = pathname.match(/^\/api\/themes\/([0-9a-f-]{36})(\/finish)?$/);
  if (theme) {
    const [, id, finish] = theme;
    let changed: D1Result;
    if (finish && method === 'POST') {
      changed = await db
        .prepare('update themes set closed_on = ?, learned = ? where id = ? and user_id = ? and closed_on is null')
        .bind(today, text(body.learned, MAX.learned, 'What you learned'), id, userId)
        .run();
    } else if (!finish && method === 'PUT') {
      changed = await db
        .prepare('update themes set name = ?, why = ?, signs = ? where id = ? and user_id = ?')
        .bind(text(body.name, MAX.name, 'The name', true), text(body.why, MAX.why, 'The why'), JSON.stringify(signs(body.signs)), id, userId)
        .run();
    } else if (!finish && method === 'DELETE') {
      changed = await db.prepare('delete from themes where id = ? and user_id = ?').bind(id, userId).run();
    } else return 'not found';
    if (!changed.meta.changes) throw new Refused(404, 'That theme isn’t here any more.');
    return;
  }

  // ---------- Weeks ----------

  const week = pathname.match(/^\/api\/weeks\/(\d{4}-\d{2}-\d{2})(\/check-in)?$/);
  if (week) {
    const [, start, checkIn] = week as unknown as [string, string, string | undefined];
    const journal = await readJournal(db, userId);
    const existing = journal.weeks.find((w) => w.start === start);
    const focuses = journal.focuses.filter((f) => f.weekStart === start);
    if (!checkIn && method === 'PUT') {
      // This week, or next week once a check-in has set it up.
      if (start !== thisWeek && !(start === addDays(thisWeek, 7) && existing)) throw bad('You can only change this week and next week.');
      if (existing?.checkedInAt) throw new Refused(409, 'You’ve already checked in for that week.');
      return saveWeek(db, userId, start, existing, focuses, body);
    }
    if (checkIn && method === 'POST') {
      if (start !== thisWeek && start !== addDays(thisWeek, -7)) throw bad('That week is too far back to check in.');
      if (!existing) throw new Refused(404, 'That week isn’t here.');
      if (existing.checkedInAt) throw new Refused(409, 'You’ve already checked in for that week.');
      return saveCheckIn(db, userId, today, start, journal, focuses, body, now);
    }
    return 'not found';
  }

  const touch = pathname.match(/^\/api\/focuses\/([0-9a-f-]{36})$/);
  if (touch && method === 'PUT') {
    const { meta } = await db
      .prepare('update focuses set touched = ? where id = ? and user_id = ? and outcome is null')
      .bind(body.touched === true ? 1 : 0, touch[1], userId)
      .run();
    if (!meta.changes) throw new Refused(404, 'That focus isn’t here any more.');
    return;
  }

  // How many times it's done now: one more is dated today, one fewer takes back the latest.
  // The page says the total, not "one more", so a request sent twice counts once.
  const stepId = pathname.match(/^\/api\/steps\/([0-9a-f-]{36})$/)?.[1];
  if (stepId && method === 'PUT') {
    const count = body.done as number;
    const row = await db
      .prepare('select s.times, s.done from steps s join focuses f on f.id = s.focus_id where s.id = ? and s.user_id = ? and f.week_start = ? and f.outcome is null')
      .bind(stepId, userId, thisWeek)
      .first<{ times: number; done: string }>();
    if (!row) throw new Refused(404, 'That step isn’t part of this week any more.');
    const done = JSON.parse(row.done) as string[];
    if (!Number.isInteger(count) || count < 0 || count > Math.max(row.times, done.length)) throw bad('That’s not a number of times for this step.');
    const now = [...done.slice(0, count), ...Array<string>(Math.max(0, count - done.length)).fill(today)];
    // Only over what was just read, so two devices at once can't undo each other.
    const { meta } = await db.prepare('update steps set done = ? where id = ? and user_id = ? and done = ?').bind(JSON.stringify(now), stepId, userId, row.done).run();
    if (!meta.changes) throw new Refused(409, 'That step just changed somewhere else. Try again.');
    return;
  }

  // ---------- Anchors ----------

  const full = `You can read up to ${MAX.anchors} anchors a day. Set one aside to make room.`;
  if (pathname === '/api/anchors' && method === 'POST') {
    // Counted in the same statement, so two taps can't both take the last place.
    const { meta } = await db
      .prepare(
        `insert into anchors (id, user_id, position, passages, created_at)
         select ?1, ?2, (select coalesce(max(position), -1) + 1 from anchors where user_id = ?2), ?3, ?4
         where (select count(*) from anchors where user_id = ?2 and aside = 0) < ?5`,
      )
      .bind(crypto.randomUUID(), userId, passages(body.passages), now, MAX.anchors)
      .run();
    if (!meta.changes) throw new Refused(409, full);
    return;
  }

  // They finished reading. Reading again the same day changes nothing.
  if (pathname === '/api/anchors/read' && method === 'PUT') {
    await db.prepare('insert into anchor_reads (user_id, day) values (?, ?) on conflict do nothing').bind(userId, today).run();
    return;
  }

  if (pathname === '/api/anchors/order' && method === 'PUT') {
    const ids = list(body.ids, MAX.anchors, 'A reading');
    const active = (await readJournal(db, userId)).anchors.filter((a) => !a.aside);
    if (ids.length !== active.length || active.some((a) => !ids.includes(a.id))) throw new Refused(409, 'Your anchors changed somewhere else. Reload to see them.');
    if (ids.length) await db.batch(ids.map((id, i) => db.prepare('update anchors set position = ? where id = ? and user_id = ?').bind(i, id, userId)));
    return;
  }

  const anchor = pathname.match(/^\/api\/anchors\/([0-9a-f-]{36})(\/aside)?$/);
  if (anchor) {
    const [, id, aside] = anchor;
    let changed: D1Result;
    if (aside && method === 'PUT') {
      if (body.aside === true) {
        changed = await db.prepare('update anchors set aside = 1 where id = ? and user_id = ?').bind(id, userId).run();
      } else {
        // Back at the end of the reading, if there's room.
        changed = await db
          .prepare(
            `update anchors set aside = 0, position = (select max(position) + 1 from anchors where user_id = ?2)
             where id = ?1 and user_id = ?2 and aside = 1 and (select count(*) from anchors where user_id = ?2 and aside = 0) < ?3`,
          )
          .bind(id, userId, MAX.anchors)
          .run();
        if (!changed.meta.changes) {
          const there = await db.prepare('select aside from anchors where id = ? and user_id = ?').bind(id, userId).first<{ aside: number }>();
          if (there?.aside) throw new Refused(409, full);
          if (there) return; // already back
        }
      }
    } else if (!aside && method === 'PUT') {
      changed = await db.prepare('update anchors set passages = ? where id = ? and user_id = ?').bind(passages(body.passages), id, userId).run();
    } else if (!aside && method === 'DELETE') {
      changed = await db.prepare('delete from anchors where id = ? and user_id = ?').bind(id, userId).run();
    } else return 'not found';
    if (!changed.meta.changes) throw new Refused(404, 'That anchor isn’t here any more.');
    return;
  }

  // ---------- The weekly reminder ----------

  if (pathname === '/api/reminder' && method === 'PUT') {
    const { day, hour, timeZone } = body;
    if (!Number.isInteger(day) || (day as number) < 0 || (day as number) > 6) throw bad('Pick a day.');
    if (!Number.isInteger(hour) || (hour as number) < 0 || (hour as number) > 23) throw bad('Pick a time.');
    const local = typeof timeZone === 'string' && timeZone.length <= 64 ? localTime(new Date(), timeZone) : null;
    if (!local) throw bad('We couldn’t tell your time zone.');
    // Picking a time that has already gone by today means next week, not right now.
    const passed = local.day === day && local.hour >= (hour as number) ? local.date : null;
    await db
      .prepare(
        `insert into reminders (user_id, day, hour, time_zone, last_sent_on) values (?, ?, ?, ?, ?)
         on conflict (user_id) do update set day = excluded.day, hour = excluded.hour, time_zone = excluded.time_zone, last_sent_on = excluded.last_sent_on`,
      )
      .bind(userId, day, hour, timeZone, passed)
      .run();
    return;
  }
  if (pathname === '/api/reminder' && method === 'DELETE') {
    await db.prepare('delete from reminders where user_id = ?').bind(userId).run();
    return;
  }
  return 'not found';
}

/** Starts a week, or changes its focuses. The ones kept keep their midweek taps. */
async function saveWeek(db: D1Database, userId: string, start: string, existing: Week | undefined, current: Focus[], body: Body) {
  const wanted = focusInputs(body.focuses);
  if (!wanted.length) throw bad('Pick one main focus.');
  const statements = [db.prepare('delete from focuses where user_id = ? and week_start = ?').bind(userId, start)];
  if (!existing) statements.unshift(db.prepare('insert into weeks (user_id, start, created_at) values (?, ?, ?)').bind(userId, start, new Date().toISOString()));
  wanted.forEach((f, i) => {
    const old = current.find((c) => c.id === f.id);
    const id = old?.id ?? crypto.randomUUID();
    statements.push(insertFocus(db, userId, start, i, { ...f, id, passes: old?.passes ?? 0 }), ...insertSteps(db, userId, id, f.steps, old?.steps));
    if (old?.touched) statements.push(db.prepare('update focuses set touched = 1 where id = ? and user_id = ?').bind(old.id, userId));
  });
  await commit(db, statements, 'This week was just saved somewhere else. Reload to see it.');
}

/** Closes a week, wraps up themes whose time is over, and opens the week after. All or nothing. */
async function saveCheckIn(db: D1Database, userId: string, today: string, start: string, journal: Journal, focuses: Focus[], body: Body, now: string) {
  const answers = new Map<string, { outcome: Outcome; decision: Decision }>();
  for (const a of list(body.outcomes, MAX.focuses, 'A week')) {
    if (!isObject(a) || typeof a.id !== 'string') throw bad('Each answer needs its focus.');
    answers.set(a.id, {
      outcome: oneOf(a.outcome, ['yes', 'some', 'no'], 'How it went'),
      decision: oneOf(a.decision, ['keep', 'change', 'drop'], 'What’s next'),
    });
  }
  if (focuses.some((f) => !answers.has(f.id)) || answers.size !== focuses.length) throw bad('Say how each focus went.');

  const statements = [
    db
      .prepare('update weeks set win = ?, note = ?, checked_in_at = ? where user_id = ? and start = ?')
      .bind(text(body.win, MAX.win, 'Your win'), text(body.note, MAX.note, 'Your note'), now, userId, start),
    ...focuses.map((f) => {
      const a = answers.get(f.id)!;
      return db.prepare('update focuses set outcome = ?, decision = ? where id = ? and user_id = ?').bind(a.outcome, a.decision, f.id, userId);
    }),
  ];

  const due = toWrapUp(journal.themes, start);
  for (const w of list(body.wraps, 20, 'Themes')) {
    const theme = isObject(w) && due.find((t) => t.id === w.id);
    if (!isObject(w) || !theme) throw bad('That theme isn’t ready to wrap up.');
    const then = oneOf(w.then, ['continue', 'new', 'none'], 'What’s next');
    statements.push(
      db
        .prepare('update themes set closed_on = ?, learned = ? where id = ? and user_id = ?')
        // It ran its whole period, whichever day this check-in is.
        .bind(theme.endsOn, text(w.learned, MAX.learned, 'What you learned'), theme.id, userId),
    );
    // The period the week after falls in, so a theme from long ago carries on now, not back then.
    const period = periodOf(theme.level, addDays(start, 7));
    if (then === 'none' || openIn(journal.themes, period)) continue;
    const fresh = then === 'continue' ? theme : { name: text(w.name, MAX.name, 'The new theme’s name', true), why: '', signs: [] };
    statements.push(insertTheme(db, userId, { level: theme.level, period, name: fresh.name, why: fresh.why, signs: fresh.signs, startedOn: theme.endsOn < today ? today : addDays(theme.endsOn, 1) }));
  }

  const next = focusInputs(body.next);
  if (next.length) {
    const nextStart = addDays(start, 7);
    if (journal.weeks.some((w) => w.start === nextStart)) throw new Refused(409, 'The next week is already under way.');
    statements.push(db.prepare('insert into weeks (user_id, start, created_at) values (?, ?, ?)').bind(userId, nextStart, now));
    next.forEach((f, i) => {
      const from = focuses.find((x) => x.id === f.from);
      const a = from && answers.get(from.id);
      const passes = from && a?.decision === 'keep' && a.outcome === 'no' ? from.passes + 1 : 0;
      const id = crypto.randomUUID();
      statements.push(insertFocus(db, userId, nextStart, i, { ...f, id, passes }), ...insertSteps(db, userId, id, f.steps));
    });
  }
  await commit(db, statements, 'This check-in was just saved somewhere else. Reload to see it.');
}

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  // This app is for signed-in people only (app.json), so the SDK has already turned
  // everyone else away. Checking again costs nothing.
  if (!user) return json({ error: 'Sign in first.' }, 401);
  try {
    if ((await route(request, env, user.id)) === 'not found') return json({ error: 'Not found' }, 404);
    return json(await readJournal(env.DB, user.id));
  } catch (e) {
    if (e instanceof Refused) return json({ error: e.message }, e.status);
    throw e;
  }
}
