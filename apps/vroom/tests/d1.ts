/// <reference types="node" />
/**
 * A real SQLite database (Node's built-in node:sqlite) behind the parts of D1's API this
 * app uses, with migrations/ applied. Tests run the actual SQL, so a broken query or a
 * missing access check fails here.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

const MIGRATIONS = join(import.meta.dirname, '..', 'migrations');

export function testDb(): { db: D1Database; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec('pragma foreign_keys = on'); // as D1 does
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) raw.exec(readFileSync(join(MIGRATIONS, f), 'utf8'));

  const toValue = (v: unknown): SQLInputValue => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : (v as SQLInputValue));

  class Stmt {
    constructor(
      readonly sql: string,
      readonly args: unknown[] = [],
    ) {}
    bind(...args: unknown[]) {
      return new Stmt(this.sql, args);
    }
    private stmt() {
      return raw.prepare(this.sql);
    }
    async first<T>(): Promise<T | null> {
      return (this.stmt().get(...this.args.map(toValue)) as T | undefined) ?? null;
    }
    async all<T>(): Promise<{ results: T[]; success: true; meta: object }> {
      return { results: this.stmt().all(...this.args.map(toValue)) as T[], success: true, meta: {} };
    }
    async run() {
      const r = this.stmt().run(...this.args.map(toValue));
      return { results: [], success: true, meta: { changes: Number(r.changes) } };
    }
    /** For batch(): rows for a select, changes for anything else. */
    exec() {
      const s = this.stmt();
      if (/^\s*(select|with)\b/i.test(this.sql)) return { results: s.all(...this.args.map(toValue)), success: true, meta: {} };
      const r = s.run(...this.args.map(toValue));
      return { results: [], success: true, meta: { changes: Number(r.changes) } };
    }
  }

  const db = {
    prepare: (sql: string) => new Stmt(sql),
    // Like D1: all statements, or none.
    async batch(statements: Stmt[]) {
      raw.exec('begin');
      try {
        const out = statements.map((s) => s.exec());
        raw.exec('commit');
        return out;
      } catch (e) {
        raw.exec('rollback');
        throw e;
      }
    },
  } as unknown as D1Database;
  return { db, raw };
}
