import type { DevAccess, FindPeopleResult, PeopleRequest } from '@webecke/account/rpc';
import { D1Reader } from '../src/d1';

export const DEV: DevAccess = { userId: 'user_dev', sessionId: 'sess_dev', name: 'Dev Person', isAdmin: false, apps: ['blog', 'recipes'], accountDb: false };
export const ADMIN: DevAccess = { userId: 'user_admin', sessionId: 'sess_admin', name: 'Admin Person', isAdmin: true, apps: ['blog', 'recipes', 'secret'], accountDb: true };

/** A stand-in for Account's RPC: who's who is set per test. */
export function fakeAccount(opts: { access?: DevAccess | null; code?: string; people?: FindPeopleResult } = {}) {
  const calls: { method: string; args: unknown[] }[] = [];
  const state = { access: opts.access === undefined ? DEV : opts.access };
  return {
    calls,
    state,
    async exchangeDevCode(code: string) {
      calls.push({ method: 'exchangeDevCode', args: [code] });
      return code === (opts.code ?? 'a'.repeat(43)) ? state.access : null;
    },
    async devAccess(sessionId: string, userId: string) {
      calls.push({ method: 'devAccess', args: [sessionId, userId] });
      const a = state.access;
      return a && a.sessionId === sessionId && a.userId === userId ? a : null;
    },
    async findPeople(sessionId: string, userId: string, app: string, request: PeopleRequest): Promise<FindPeopleResult> {
      calls.push({ method: 'findPeople', args: [sessionId, userId, app, request] });
      return opts.people ?? { ok: true, people: [{ id: 'user_x', name: 'Someone', picture: null }] };
    },
  };
}

/** A stand-in for Cloudflare's D1 API: knows some databases, answers queries with `rows`. */
export function fakeD1(rows: (sql: string, params: unknown[]) => Record<string, unknown>[] = () => [{ one: 1 }]) {
  const queries: { database: string; sql: string; params: unknown[] }[] = [];
  const dbs = [
    { uuid: 'id-recipes', name: 'webecke-app-recipes' },
    { uuid: 'id-blog', name: 'webecke-app-blog' },
    { uuid: 'id-secret', name: 'webecke-app-secret' },
    { uuid: 'id-account', name: 'webecke-account' },
  ];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (!url.pathname.startsWith('/client/v4/accounts/acct/d1/database')) throw new Error(`unexpected ${url}`);
    if ((init?.headers as Record<string, string>)?.authorization !== 'Bearer read-token') {
      return Response.json({ success: false, errors: [{ message: 'bad token' }] }, { status: 403 });
    }
    const m = url.pathname.match(/\/database\/([^/]+)\/query$/);
    if (m) {
      const db = dbs.find((d) => d.uuid === m[1])!;
      const body = JSON.parse(String(init?.body)) as { sql: string; params: unknown[] };
      queries.push({ database: db.name, sql: body.sql, params: body.params });
      return Response.json({ success: true, result: [{ results: rows(body.sql, body.params), success: true, meta: { duration: 1 } }] });
    }
    const name = url.searchParams.get('name');
    return Response.json({ success: true, result: dbs.filter((d) => !name || d.name.includes(name)), result_info: { page: 1, total_pages: 1 } });
  }) as typeof fetch;
  return { queries, reader: new D1Reader('acct', 'read-token', fetchFn), fetchFn };
}

export const allowAll = { limit: async () => ({ success: true }) } as unknown as RateLimit;

/** One MCP JSON-RPC call against a fetch-shaped MCP endpoint; returns the JSON-RPC message. */
export async function mcpCall(
  fetchFn: (request: Request) => Promise<Response>,
  method: string,
  params: Record<string, unknown> = {},
  headers: Record<string, string> = {},
): Promise<{ status: number; message?: { result?: any; error?: any }; response: Response }> {
  const res = await fetchFn(
    new Request('https://db.webecke.dev/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
  );
  if (res.status !== 200) return { status: res.status, response: res };
  const raw = await res.text();
  const json = raw.trimStart().startsWith('{') ? raw : raw.split('\n').find((l) => l.startsWith('data: '))!.slice(6);
  return { status: res.status, message: JSON.parse(json), response: res };
}

/** A tool call's text, parsed as JSON when it is. */
export function toolText(message: { result?: any } | undefined): { isError: boolean; data: any } {
  const text = message?.result?.content?.[0]?.text ?? '';
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* plain text */
  }
  return { isError: message?.result?.isError === true, data };
}
