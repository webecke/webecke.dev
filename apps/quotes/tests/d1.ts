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

export const applyMigration = (raw: DatabaseSync, file: string) => raw.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));

/** `upTo` stops after that migration, to test the next one against old rows. */
export function testDb(upTo?: string): { db: D1Database; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec('pragma foreign_keys = on');
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) if (!upTo || f <= upTo) applyMigration(raw, f);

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
  }

  const db = {
    prepare: (sql: string) => new Stmt(sql),
    // Like D1: in order, and all or nothing.
    async batch(statements: Stmt[]) {
      raw.exec('begin');
      try {
        const out = [];
        for (const s of statements) out.push(/^\s*select/i.test(s.sql) ? await s.all() : await s.run());
        raw.exec('commit');
        return out;
      } catch (err) {
        raw.exec('rollback');
        throw err;
      }
    },
  } as unknown as D1Database;
  return { db, raw };
}
