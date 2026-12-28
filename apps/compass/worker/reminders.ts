/**
 * The weekly check-in reminder: the only thing Compass ever sends. An hourly schedule
 * (wrangler.jsonc) finds people whose day and hour have come where they are.
 */
import { notify } from '@webecke/sdk/notify';
import { weekStart } from '../shared/calendar';
import type { Env } from './env';

/** The date, weekday (0 is Sunday) and hour somewhere, or null for a time zone that doesn't exist. */
export function localTime(at: Date, timeZone: string): { date: string; day: number; hour: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' }).formatToParts(at);
    const get = (type: string) => parts.find((p) => p.type === type)!.value;
    const date = `${get('year')}-${get('month')}-${get('day')}`;
    return { date, day: new Date(`${date}T00:00:00Z`).getUTCDay(), hour: Number(get('hour')) };
  } catch {
    return null;
  }
}

interface Row {
  userId: string;
  day: number;
  hour: number;
  timeZone: string;
  lastSentOn: string | null;
}

/** Sends the ones due. Someone who already checked in this week isn't reminded. */
export async function sendReminders(env: Env, at: Date): Promise<number> {
  const { results } = await env.DB.prepare('select user_id as userId, day, hour, time_zone as timeZone, last_sent_on as lastSentOn from reminders').all<Row>();
  let sent = 0;
  for (const r of results) {
    const local = localTime(at, r.timeZone);
    // From the hour on, so one that couldn't go out is tried again later that day.
    if (!local || local.day !== r.day || local.hour < r.hour || r.lastSentOn === local.date) continue;
    const done = await env.DB.prepare('select 1 from weeks where user_id = ? and start = ? and checked_in_at is not null').bind(r.userId, weekStart(local.date)).first();
    if (done) continue;
    try {
      // Lock screens show this to whoever holds the phone, so it says nothing personal.
      await notify(env, { to: [r.userId], title: 'Time for your weekly check-in', path: '/', tag: 'check-in' });
      await env.DB.prepare('update reminders set last_sent_on = ? where user_id = ?').bind(local.date, r.userId).run();
      sent++;
    } catch (e) {
      console.error('reminder not sent:', (e as Error).message);
    }
  }
  return sent;
}
