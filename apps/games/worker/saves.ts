/**
 * Account saves (shared/saves.ts), for anyone signed in:
 *
 *   GET /api/saves         every save of yours: { saves: { <id>: { data, rev } } }
 *   PUT /api/saves/<id>    { owner, base, data }: this phone's copy; answers what's kept now
 *
 * A PUT whose `base` is the rev in the database replaces it (the phone carried on from
 * there), unless the save's rules call the copy stale (`SaveSpec.stale`). Otherwise two
 * copies went their own ways, and what's kept is both merged by the save's rules, which
 * never go backwards. Either way the rev goes up by one, and a write
 * lands only if nobody else wrote since it read (one conditional statement; it tries
 * again if someone did).
 *
 * `owner` is who the phone thinks the copy belongs to. It's never trusted for who's
 * writing (that's the gate's `user`); a copy that says it's someone else's is refused,
 * so a phone that changed hands can't file one person's progress under another.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { SAVE_SPECS } from '../shared/save-specs';
import { SAVE_MAX_BYTES, isSaveId, type SaveId, type SavePut, type SaveRecord, type SavesAnswer } from '../shared/saves';
import type { Env } from './env';
import { bad, fail, json } from './http';

const TRIES = 4;

export async function handleSaves(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!user) return fail('Sign in to keep your progress in your account.', 401);

  if (pathname === '/api/saves' && request.method === 'GET') {
    const { results } = await env.DB.prepare('select save_id as id, data, rev from game_saves where user_id = ?').bind(user.id).all<{ id: string; data: string; rev: number }>();
    const saves: SavesAnswer['saves'] = {};
    for (const r of results) if (isSaveId(r.id)) saves[r.id] = { data: SAVE_SPECS[r.id].parse(JSON.parse(r.data)), rev: r.rev };
    return json({ saves } satisfies SavesAnswer);
  }

  const id = pathname.match(/^\/api\/saves\/([a-z0-9-]+)$/)?.[1];
  if (!isSaveId(id)) return fail('Not found', 404);
  if (request.method !== 'PUT') return fail('Not found', 404);

  const text = await request.text();
  if (text.length > SAVE_MAX_BYTES * 2) return bad('That save is too big.');
  let body: Partial<SavePut>;
  try {
    body = JSON.parse(text) as Partial<SavePut>;
  } catch {
    return bad('That isn’t a save.');
  }
  if (!body || typeof body !== 'object' || !Number.isInteger(body.base) || (body.base as number) < 0 || !('data' in body)) return bad('That isn’t a save.');
  // Someone else's copy, on a phone that changed hands: it waits there for them.
  if (body.owner !== user.id) return fail('That progress is someone else’s.', 409);
  const kept = await saveCopy(env.DB, user.id, id, body.base as number, body.data, now);
  return kept ? json(kept satisfies SaveRecord) : fail('Busy. Try again.', 503);
}

/** Keeps a phone's copy (see above); what's kept now, or null if it couldn't land. */
export async function saveCopy(db: D1Database, userId: string, id: SaveId, base: number, data: unknown, now: Date): Promise<SaveRecord | null> {
  const spec = SAVE_SPECS[id];
  const mine = spec.parse(data);
  if (JSON.stringify(mine).length > SAVE_MAX_BYTES) return null;
  for (let i = 0; i < TRIES; i++) {
    const row = await db.prepare('select data, rev from game_saves where user_id = ? and save_id = ?').bind(userId, id).first<{ data: string; rev: number }>();
    if (!row) {
      const r = await db
        .prepare('insert into game_saves (user_id, save_id, data, rev, saved_at) values (?, ?, ?, 1, ?) on conflict (user_id, save_id) do nothing')
        .bind(userId, id, JSON.stringify(mine), now.toISOString())
        .run();
      if (r.meta.changes) return { data: mine, rev: 1 };
      continue;
    }
    const next = row.rev === base && !spec.stale?.(data) ? mine : spec.merge(spec.parse(JSON.parse(row.data)), mine);
    const r = await db
      .prepare('update game_saves set data = ?, rev = rev + 1, saved_at = ? where user_id = ? and save_id = ? and rev = ?')
      .bind(JSON.stringify(next), now.toISOString(), userId, id, row.rev)
      .run();
    if (r.meta.changes) return { data: next, rev: row.rev + 1 };
  }
  return null;
}
