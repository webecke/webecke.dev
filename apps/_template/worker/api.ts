/**
 * The app's API: an example that keeps each person's own notes. Replace it with your
 * app's. Rows are keyed by user.id, so people only ever see their own.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { MAX_NOTE_LENGTH, type Note } from '../shared/notes';
import type { Env } from './env';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  // This app is for signed-in people only (app.json), so the SDK has already turned
  // everyone else away. Checking again costs nothing.
  if (!user) return json({ error: 'Sign in first.' }, 401);
  const { pathname } = new URL(request.url);

  if (pathname === '/api/notes' && request.method === 'GET') {
    const { results } = await env.DB.prepare(
      'select id, body, created_at as createdAt from notes where user_id = ? order by created_at desc limit 100',
    )
      .bind(user.id)
      .all<Note>();
    return json({ notes: results });
  }

  if (pathname === '/api/notes' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    const text = typeof (body as { body?: unknown } | null)?.body === 'string' ? (body as { body: string }).body.trim() : '';
    if (!text) return json({ error: 'Write something first.' }, 400);
    if (text.length > MAX_NOTE_LENGTH) return json({ error: `Keep it under ${MAX_NOTE_LENGTH} characters.` }, 400);
    const note: Note = { id: crypto.randomUUID(), body: text, createdAt: new Date().toISOString() };
    await env.DB.prepare('insert into notes (id, user_id, body, created_at) values (?, ?, ?, ?)')
      .bind(note.id, user.id, note.body, note.createdAt)
      .run();
    return json({ note }, 201);
  }

  const one = pathname.match(/^\/api\/notes\/([0-9a-f-]{36})$/);
  if (one && request.method === 'DELETE') {
    // `and user_id = ?`: nobody can delete someone else's note by guessing its id.
    await env.DB.prepare('delete from notes where id = ? and user_id = ?').bind(one[1], user.id).run();
    return new Response(null, { status: 204 });
  }

  return json({ error: 'Not found' }, 404);
}
