/**
 * The reader's MCP tools. Every tool is read-only and works only on the databases the
 * person may read right now (src/access.ts). Each call is logged with who ran what, never
 * with the rows that came back.
 */
import { McpServer } from '@modelcontextprotocol/server';
import type { DevAccess } from '@webecke/account/rpc';
import * as z from 'zod';
import { ACCOUNT_DB, BLOCKED_ACCOUNT_TABLES, d1Name, readableDatabases } from './access';
import { D1Error, type D1Reader, type SqlParam } from './d1';
import type { Env } from './env';
import { checkReadOnly, namedTables } from './sql';

/** Rows a query returns at most; the rest are left off (and the answer says so). */
export const MAX_ROWS = 200;
/** Characters of results a tool returns at most, so one answer can't flood Claude. */
export const MAX_RESULT_CHARS = 100_000;

export interface ToolDeps {
  env: Pick<Env, 'ACCOUNT' | 'QUERY_LIMIT'>;
  /** Null when the reader isn't set up yet (no D1 token). */
  d1: D1Reader | null;
  log?: (entry: Record<string, unknown>) => void;
}

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

const text = (value: unknown): ToolResult => ({
  content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
});
const fail = (message: string): ToolResult => ({ content: [{ type: 'text', text: message }], isError: true });

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

const databaseArg = z
  .string()
  .max(64)
  .describe('Which database: an app\'s slug from list_databases (e.g. "recipes"), or "account" (admins only).');

/** Rows that fit, and whether any were left off. */
function capRows(rows: Record<string, unknown>[]): { rows: Record<string, unknown>[]; truncated: boolean } {
  let out = rows.slice(0, MAX_ROWS);
  let truncated = rows.length > MAX_ROWS;
  while (out.length > 0 && JSON.stringify(out).length > MAX_RESULT_CHARS) {
    out = out.slice(0, Math.floor(out.length / 2));
    truncated = true;
  }
  return { rows: out, truncated };
}

export function buildServer(access: DevAccess, deps: ToolDeps): McpServer {
  const server = new McpServer({ name: 'webecke-dbreader', version: '0.1.0' });
  const log = deps.log ?? ((entry) => console.log(JSON.stringify(entry)));
  const databases = readableDatabases(access);

  /** Problems with using this database, or null. */
  const refuse = (database: string): string | null =>
    databases.includes(database)
      ? null
      : `You can't read "${database}". Your databases: ${databases.join(', ') || 'none'} (see list_databases).`;

  const limited = async (): Promise<string | null> => {
    const { success } = await deps.env.QUERY_LIMIT.limit({ key: access.userId });
    return success ? null : 'That’s 60 calls this minute. Wait a minute and try again.';
  };

  /** Runs one query the reader built or checked, on a database the person may read. */
  const run = async (database: string, sql: string, params: SqlParam[] = []) => {
    if (!deps.d1) throw new D1Error('The reader isn’t set up yet (no D1 token). Ask an admin.');
    const id = await deps.d1.databaseId(d1Name(database));
    if (!id) throw new D1Error(`"${database}" has no database.`);
    return deps.d1.query(id, sql, params);
  };

  const guarded = async (tool: string, database: string | null, body: () => Promise<ToolResult>, detail: Record<string, unknown> = {}) => {
    const started = Date.now();
    const entry = { event: 'dbreader.call', tool, userId: access.userId, database, ...detail };
    try {
      const result = await body();
      log({ ...entry, ok: !result.isError, ms: Date.now() - started });
      return result;
    } catch (e) {
      const message = e instanceof D1Error ? e.message : 'Something went wrong reading the database.';
      log({ ...entry, ok: false, error: e instanceof Error ? e.message : String(e), ms: Date.now() - started });
      return fail(message);
    }
  };

  server.registerTool(
    'list_databases',
    {
      title: 'List databases',
      description:
        'The webecke.dev databases you may read: one per app you can open (by the app\'s slug), and "account" (people, groups and grants) if you\'re an admin.',
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    async () =>
      text({
        signedInAs: access.name,
        databases: databases.map((d) => ({ database: d, kind: d === ACCOUNT_DB ? 'account' : 'app' })),
      }),
  );

  server.registerTool(
    'list_tables',
    {
      title: 'List tables',
      description: 'The tables and views in one database.',
      inputSchema: z.object({ database: databaseArg }),
      annotations: READ_ONLY,
    },
    async ({ database }) =>
      guarded('list_tables', database, async () => {
        const no = refuse(database) ?? (await limited());
        if (no) return fail(no);
        const { rows } = await run(
          database,
          "select name, type from sqlite_schema where type in ('table', 'view') and name not like 'sqlite_%' and name not like '_cf_%' order by name",
        );
        const blocked = new Set<string>(database === ACCOUNT_DB ? BLOCKED_ACCOUNT_TABLES : []);
        return text(rows.filter((r) => !blocked.has(String(r.name).toLowerCase())));
      }),
  );

  server.registerTool(
    'describe_table',
    {
      title: 'Describe a table',
      description: "A table's columns: name, type, whether it can be null, default, and primary key.",
      inputSchema: z.object({ database: databaseArg, table: z.string().min(1).max(128) }),
      annotations: READ_ONLY,
    },
    async ({ database, table }) =>
      guarded('describe_table', database, async () => {
        const no = refuse(database) ?? (await limited());
        if (no) return fail(no);
        if (database === ACCOUNT_DB && (BLOCKED_ACCOUNT_TABLES as readonly string[]).includes(table.toLowerCase())) {
          return fail(`"${table}" holds sign-ins and isn't readable here.`);
        }
        const { rows } = await run(
          database,
          'select name, type, "notnull" as not_null, dflt_value as default_value, pk as primary_key from pragma_table_info(?)',
          [table],
        );
        if (rows.length === 0) return fail(`"${database}" has no table "${table}" (see list_tables).`);
        return text(rows);
      }, { table }),
  );

  server.registerTool(
    'query',
    {
      title: 'Run a read-only query',
      description: [
        'Runs one read-only SQL statement (SQLite, as D1 runs it): SELECT, WITH … SELECT, VALUES or EXPLAIN.',
        `Returns at most ${MAX_ROWS} rows. Pass values as params with ? placeholders.`,
        'Writes, PRAGMA, ATTACH and more than one statement are refused, and the reader can\'t write anyway.',
        'People are stored by id: use lookup_people to see their names.',
      ].join(' '),
      inputSchema: z.object({
        database: databaseArg,
        sql: z.string().min(1).max(10_000),
        params: z.array(z.union([z.string().max(10_000), z.number(), z.null()])).max(100).optional(),
      }),
      annotations: READ_ONLY,
    },
    async ({ database, sql, params }) =>
      guarded(
        'query',
        database,
        async () => {
          const no = refuse(database) ?? (await limited());
          if (no) return fail(no);
          const check = checkReadOnly(sql);
          if (!check.ok) return fail(check.reason);
          if (database === ACCOUNT_DB) {
            const named = namedTables(sql, BLOCKED_ACCOUNT_TABLES);
            if (named.length) {
              return fail(`Account's sign-in tables aren't readable here (${named.join(', ')}). A query can't name them, even in a string.`);
            }
          }
          const { rows, durationMs } = await run(database, sql, params ?? []);
          const capped = capRows(rows);
          return text({ rowCount: rows.length, ...capped, ...(durationMs !== undefined ? { durationMs } : {}) });
        },
        { sql: sql.slice(0, 2000), params: params?.length ?? 0 },
      ),
  );

  server.registerTool(
    'lookup_people',
    {
      title: 'Look up people',
      description:
        "Names for people's ids, as the app shows them. You see the names the app would show you, never emails. Ids that don't come back are deleted or private.",
      inputSchema: z.object({
        app: z.string().max(64).describe('The app the ids come from (a slug from list_databases).'),
        ids: z.array(z.string().min(1).max(128)).min(1).max(50),
      }),
      annotations: READ_ONLY,
    },
    async ({ app, ids }) =>
      guarded('lookup_people', app, async () => {
        if (app === ACCOUNT_DB || !access.apps.includes(app)) {
          return fail(`You can't look people up in "${app}". Your apps: ${access.apps.join(', ') || 'none'}.`);
        }
        const result = await deps.env.ACCOUNT.findPeople(access.sessionId, access.userId, app, { ids });
        if (!result.ok) {
          return fail(
            result.error === 'rate_limited'
              ? 'Too many lookups this minute. Wait a minute and try again.'
              : result.error === 'signed_out'
                ? 'Your webecke.dev sign-in ended, or you can no longer open this app. Reconnect the connector.'
                : 'Account didn’t take that lookup.',
          );
        }
        return text(result.people.map((p) => ({ id: p.id, name: p.name })));
      }, { ids: ids.length }),
  );

  return server;
}
