// A small stand-in for D1 over Node's built-in SQLite, with this app's real migrations
// applied, so the tests run the Worker's actual SQL. Plain JS: the Worker's tsconfig only
// knows Workers types, not Node's. Types are in sqlite-d1.d.mts.
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const migrations = new URL('../migrations/', import.meta.url);

export function sqliteD1() {
  const db = new DatabaseSync(':memory:');
  for (const f of readdirSync(migrations).filter((f) => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, migrations), 'utf8'));
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => {
      const row = db.prepare(sql).get(...args);
      return row ? { ...row } : null;
    },
    all: async () => ({ results: db.prepare(sql).all(...args).map((r) => ({ ...r })) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return { prepare: (sql) => statement(sql), raw: db };
}
