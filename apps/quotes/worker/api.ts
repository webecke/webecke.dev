/**
 * The quote board API. Anyone signed in can read every quote. A person may pin a
 * quote, and may only unpin one they created (created_by is user.id).
 */
import type { WebeckeUser } from '@webecke/sdk';
import {
  MAX_QUOTE_LENGTH,
  MAX_SAID_BY_LENGTH,
  isQuoteColor,
  type Quote,
  type QuoteColor,
} from '../shared/quotes';
import type { Env } from './env';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

type QuoteRow = {
  id: string;
  quote: string;
  saidBy: string;
  color: string;
  createdBy: string;
  createdAt: string;
};

function toQuote(row: QuoteRow, userId: string): Quote {
  return {
    id: row.id,
    quote: row.quote,
    saidBy: row.saidBy,
    color: isQuoteColor(row.color) ? row.color : 'yellow',
    createdAt: row.createdAt,
    canDelete: row.createdBy === userId,
  };
}

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  // This app is for signed-in people only (app.json), so the SDK has already turned
  // everyone else away. Checking again costs nothing.
  if (!user) return json({ error: 'Sign in first.' }, 401);
  const { pathname } = new URL(request.url);

  if (pathname === '/api/quotes' && request.method === 'GET') {
    const { results } = await env.DB.prepare(
      `select id, quote, said_by as saidBy, color, created_by as createdBy, created_at as createdAt
       from quotes order by created_at desc, id desc limit 500`,
    ).all<QuoteRow>();
    return json({ quotes: results.map((row) => toQuote(row, user.id)) });
  }

  if (pathname === '/api/quotes' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as
      | { quote?: unknown; saidBy?: unknown; color?: unknown }
      | null;
    const quote = typeof body?.quote === 'string' ? body.quote.trim() : '';
    const saidBy = typeof body?.saidBy === 'string' ? body.saidBy.trim() : '';
    const colorRaw = body?.color === undefined || body?.color === null || body?.color === '' ? 'yellow' : body.color;

    if (!quote) return json({ error: 'Write the quote first.' }, 400);
    if (quote.length > MAX_QUOTE_LENGTH) return json({ error: `Keep the quote under ${MAX_QUOTE_LENGTH} characters.` }, 400);
    if (!saidBy) return json({ error: 'Say who said it.' }, 400);
    if (saidBy.length > MAX_SAID_BY_LENGTH) return json({ error: `Keep the name under ${MAX_SAID_BY_LENGTH} characters.` }, 400);
    if (!isQuoteColor(colorRaw)) return json({ error: 'Pick a sticky-note color.' }, 400);

    const color: QuoteColor = colorRaw;
    const saved: Quote = {
      id: crypto.randomUUID(),
      quote,
      saidBy,
      color,
      createdAt: new Date().toISOString(),
      canDelete: true,
    };
    await env.DB.prepare(
      'insert into quotes (id, quote, said_by, color, created_by, created_at) values (?, ?, ?, ?, ?, ?)',
    )
      .bind(saved.id, saved.quote, saved.saidBy, saved.color, user.id, saved.createdAt)
      .run();
    return json({ quote: saved }, 201);
  }

  const one = pathname.match(/^\/api\/quotes\/([^/]+)$/);
  if (one && request.method === 'DELETE') {
    const id = one[1]!;
    const row = await env.DB.prepare('select created_by as createdBy from quotes where id = ?')
      .bind(id)
      .first<{ createdBy: string }>();
    if (!row) return json({ error: 'That quote is gone.' }, 404);
    if (row.createdBy !== user.id) return json({ error: 'You can only remove quotes you pinned.' }, 403);
    await env.DB.prepare('delete from quotes where id = ? and created_by = ?').bind(id, user.id).run();
    return new Response(null, { status: 204 });
  }

  return json({ error: 'Not found' }, 404);
}
