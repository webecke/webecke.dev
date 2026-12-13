export function sqliteD1(): D1Database & { raw: { exec(sql: string): void; prepare(sql: string): { all(...args: unknown[]): unknown[] } } };
