/**
 * A real SQL database for tests: D1's API on top of Node's built-in SQLite, with this
 * app's migrations applied. Enough of D1 for what the app uses.
 */
import schema from '../migrations/0001_schema.sql?raw';
import season2026 from '../migrations/0002_season_2026.sql?raw';
import teamDetails from '../migrations/0003_team_details.sql?raw';
import moreBowls from '../migrations/0004_more_bowls.sql?raw';

/** Every migration, in order. Add new ones here too. */
const MIGRATIONS = [schema, season2026, teamDetails, moreBowls];

// node:sqlite has no types in this project's (Workers) setup.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sqlite = any;

const { DatabaseSync } = (await import('node:' + 'sqlite')) as { DatabaseSync: new (path: string) => Sqlite };

export function testDb(): D1Database {
  const db: Sqlite = new DatabaseSync(':memory:');
  db.exec('pragma foreign_keys = on');
  for (const sql of MIGRATIONS) db.exec(sql);

  const statement = (sql: string, args: unknown[] = []) => {
    const params = args.map((a) => (typeof a === 'boolean' ? Number(a) : a === undefined ? null : a));
    // ?1-style numbered parameters: bind by position.
    const run = (fn: 'all' | 'get' | 'run') => db.prepare(sql)[fn](...params);
    const s = {
      bind: (...next: unknown[]) => statement(sql, next),
      all: async () => ({ results: run('all').map((r: object) => ({ ...r })), success: true, meta: {} }),
      first: async (col?: string) => {
        const r = run('get');
        if (!r) return null;
        return col ? r[col] : { ...r };
      },
      run: async () => {
        const r = run('run');
        return { success: true, meta: { changes: Number(r.changes) } };
      },
      _exec: () => run('run'),
    };
    return s;
  };

  return {
    prepare: (sql: string) => statement(sql),
    batch: async (list: { _exec(): unknown; run(): Promise<unknown> }[]) => {
      db.exec('begin');
      try {
        const out = [];
        for (const s of list) out.push(await s.run());
        db.exec('commit');
        return out;
      } catch (err) {
        db.exec('rollback');
        throw err;
      }
    },
    exec: async (sql: string) => db.exec(sql),
  } as unknown as D1Database;
}
