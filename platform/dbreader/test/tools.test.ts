import { createMcpHandler } from '@modelcontextprotocol/server';
import type { DevAccess } from '@webecke/account/rpc';
import { describe, expect, it } from 'vitest';
import { buildServer, MAX_ROWS, type ToolDeps } from '../src/mcp';
import { ADMIN, DEV, allowAll, fakeAccount, fakeD1, mcpCall, toolText } from './helpers';

function server(access: DevAccess, overrides: Partial<ToolDeps> = {}, d1 = fakeD1()) {
  const account = fakeAccount({ access });
  const logs: Record<string, unknown>[] = [];
  const deps: ToolDeps = { env: { ACCOUNT: account, QUERY_LIMIT: allowAll }, d1: d1.reader, log: (e) => logs.push(e), ...overrides };
  const handler = createMcpHandler(() => buildServer(access, deps));
  const call = async (name: string, args: Record<string, unknown> = {}) =>
    toolText((await mcpCall((r) => handler.fetch(r), 'tools/call', { name, arguments: args })).message);
  return { call, d1, account, logs, handler };
}

describe('tools', () => {
  it('are all marked read-only', async () => {
    const { handler } = server(DEV);
    const { message } = await mcpCall((r) => handler.fetch(r), 'tools/list');
    const tools = message!.result.tools as { name: string; annotations?: { readOnlyHint?: boolean } }[];
    expect(tools.map((t) => t.name).sort()).toEqual(['describe_table', 'list_databases', 'list_tables', 'lookup_people', 'query']);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
  });
});

describe('list_databases', () => {
  it('lists a dev’s apps, and adds Account’s database for admins', async () => {
    expect((await server(DEV).call('list_databases')).data.databases).toEqual([
      { database: 'blog', kind: 'app' },
      { database: 'recipes', kind: 'app' },
    ]);
    expect((await server(ADMIN).call('list_databases')).data.databases.map((d: { database: string }) => d.database)).toEqual([
      'blog',
      'recipes',
      'secret',
      'account',
    ]);
  });
});

describe('query', () => {
  it('runs a read on an app the dev can open, against that app’s database', async () => {
    const s = server(DEV);
    const result = await s.call('query', { database: 'recipes', sql: 'select * from recipes where id = ?', params: ['r1'] });
    expect(result).toEqual({ isError: false, data: { rowCount: 1, rows: [{ one: 1 }], truncated: false, durationMs: 1 } });
    expect(s.d1.queries).toEqual([{ database: 'webecke-app-recipes', sql: 'select * from recipes where id = ?', params: ['r1'] }]);
  });

  it('refuses apps the dev can’t open, and Account’s database to non-admins, without querying', async () => {
    const s = server(DEV);
    for (const database of ['secret', 'account', 'nope', '../account']) {
      const result = await s.call('query', { database, sql: 'select 1' });
      expect(result.isError).toBe(true);
      expect(result.data).toContain(`can't read "${database}"`);
    }
    expect(s.d1.queries).toEqual([]);
  });

  it('refuses writes and second statements without querying', async () => {
    const s = server(ADMIN);
    for (const sql of ['delete from recipes', 'select 1; delete from recipes', 'with x as (select 1) update recipes set a = 1', 'pragma table_list']) {
      expect((await s.call('query', { database: 'recipes', sql })).isError).toBe(true);
    }
    expect(s.d1.queries).toEqual([]);
  });

  it('lets admins read Account’s database, but never its sign-in tables', async () => {
    const s = server(ADMIN);
    expect((await s.call('query', { database: 'account', sql: 'select id, name from "user"' })).isError).toBe(false);
    expect(s.d1.queries.map((q) => q.database)).toEqual(['webecke-account']);
    for (const sql of ['select * from session', 'select token from "Session"', "select * from 'account'", 'select * from auth_tickets', 'select * from main.verification']) {
      const result = await s.call('query', { database: 'account', sql });
      expect(result.isError).toBe(true);
      expect(result.data).toContain('sign-in tables');
    }
    expect(s.d1.queries).toHaveLength(1);
    // In an app's database, a table called "session" is just a table.
    expect((await s.call('query', { database: 'recipes', sql: 'select * from session' })).isError).toBe(false);
  });

  it(`returns at most ${MAX_ROWS} rows, and says so`, async () => {
    const many = Array.from({ length: 500 }, (_, i) => ({ i }));
    const s = server(DEV, {}, fakeD1(() => many));
    const { data } = await s.call('query', { database: 'blog', sql: 'select * from posts' });
    expect(data.rowCount).toBe(500);
    expect(data.rows).toHaveLength(MAX_ROWS);
    expect(data.truncated).toBe(true);
  });

  it('keeps huge results small', async () => {
    const s = server(DEV, {}, fakeD1(() => Array.from({ length: 100 }, () => ({ text: 'x'.repeat(5000) }))));
    const { data } = await s.call('query', { database: 'blog', sql: 'select * from posts' });
    expect(JSON.stringify(data.rows).length).toBeLessThanOrEqual(100_000);
    expect(data.truncated).toBe(true);
  });

  it('logs who ran what, but never the rows', async () => {
    const s = server(DEV, {}, fakeD1(() => [{ secret: 'family-data' }]));
    await s.call('query', { database: 'recipes', sql: 'select * from recipes', params: ['x'] });
    expect(s.logs).toEqual([
      expect.objectContaining({ event: 'dbreader.call', tool: 'query', userId: DEV.userId, database: 'recipes', sql: 'select * from recipes', params: 1, ok: true }),
    ]);
    expect(JSON.stringify(s.logs)).not.toContain('family-data');
  });

  it('is rate limited per person', async () => {
    const keys: string[] = [];
    const limit = { limit: async ({ key }: { key: string }) => (keys.push(key), { success: false }) } as unknown as RateLimit;
    const s = server(DEV, { env: { ACCOUNT: fakeAccount(), QUERY_LIMIT: limit } });
    const result = await s.call('query', { database: 'recipes', sql: 'select 1' });
    expect(result.isError).toBe(true);
    expect(keys).toEqual([DEV.userId]);
    expect(s.d1.queries).toEqual([]);
  });

  it('says so when the reader has no D1 token yet', async () => {
    const result = await server(DEV, { d1: null }).call('query', { database: 'recipes', sql: 'select 1' });
    expect(result).toEqual({ isError: true, data: expect.stringContaining('isn’t set up') });
  });
});

describe('list_tables and describe_table', () => {
  it('hide Account’s sign-in tables from admins', async () => {
    const tables = ['user', 'session', 'account', 'verification', 'auth_tickets', 'groups'].map((name) => ({ name, type: 'table' }));
    const s = server(ADMIN, {}, fakeD1(() => tables));
    expect((await s.call('list_tables', { database: 'account' })).data.map((t: { name: string }) => t.name)).toEqual(['user', 'groups']);
    const described = await s.call('describe_table', { database: 'account', table: 'Session' });
    expect(described.isError).toBe(true);
  });

  it('describe a table with its name as a parameter, not in the SQL', async () => {
    const s = server(DEV, {}, fakeD1(() => [{ name: 'id', type: 'TEXT' }]));
    await s.call('describe_table', { database: 'recipes', table: "x'); drop table recipes; --" });
    expect(s.d1.queries[0].sql).not.toContain('drop');
    expect(s.d1.queries[0].params).toEqual(["x'); drop table recipes; --"]);
  });

  it('refuse databases the dev can’t read', async () => {
    const s = server(DEV);
    expect((await s.call('list_tables', { database: 'secret' })).isError).toBe(true);
    expect((await s.call('describe_table', { database: 'account', table: 'user' })).isError).toBe(true);
    expect(s.d1.queries).toEqual([]);
  });
});

describe('lookup_people', () => {
  it('asks Account with the connection’s own sign-in, and returns only ids and names', async () => {
    const account = fakeAccount({
      people: { ok: true, people: [{ id: 'user_x', name: 'Someone', picture: 'https://account.webecke.dev/avatars/wizard.webp' }] },
    });
    const s = server(DEV, { env: { ACCOUNT: account, QUERY_LIMIT: allowAll } });
    const result = await s.call('lookup_people', { app: 'recipes', ids: ['user_x'] });
    expect(result).toEqual({ isError: false, data: [{ id: 'user_x', name: 'Someone' }] });
    expect(account.calls).toEqual([{ method: 'findPeople', args: [DEV.sessionId, DEV.userId, 'recipes', { ids: ['user_x'] }] }]);
  });

  it('refuses apps the dev can’t open, and Account itself', async () => {
    const s = server(ADMIN);
    expect((await s.call('lookup_people', { app: 'account', ids: ['user_x'] })).isError).toBe(true);
    const dev = server(DEV);
    expect((await dev.call('lookup_people', { app: 'secret', ids: ['user_x'] })).isError).toBe(true);
    expect(dev.account.calls).toEqual([]);
  });

  it('passes on a signed-out answer', async () => {
    const account = fakeAccount({ people: { ok: false, error: 'signed_out' } });
    const result = await server(DEV, { env: { ACCOUNT: account, QUERY_LIMIT: allowAll } }).call('lookup_people', { app: 'recipes', ids: ['u'] });
    expect(result).toEqual({ isError: true, data: expect.stringContaining('Reconnect') });
  });
});
