/**
 * The reader's check on the SQL a developer's Claude sends: one statement that only
 * reads. It is the second lock, not the first: the Cloudflare API token the reader uses
 * has only "D1 Read", so Cloudflare refuses writes anyway.
 *
 * It works on SQLite's tokens (not regular expressions over the text), so comments,
 * strings and quoted names can't hide a statement or a table name.
 */

export type TokenKind = 'word' | 'quoted' | 'string' | 'blob' | 'number' | 'param' | 'punct';

export interface Token {
  kind: TokenKind;
  /** Words and quoted names lowercased (SQLite compares names without case); strings as written. */
  value: string;
}

export const MAX_SQL_LENGTH = 10_000;

/** Splits SQL into SQLite's tokens, dropping whitespace and comments. Null if a quote or comment isn't closed. */
export function tokenize(sql: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  const n = sql.length;
  /** Reads a quoted run ending at `close`, where a doubled `close` stands for one. */
  const quoted = (close: string, doubled: boolean): string | null => {
    let out = '';
    i++;
    while (i < n) {
      const c = sql[i];
      if (c === close) {
        if (doubled && sql[i + 1] === close) {
          out += close;
          i += 2;
          continue;
        }
        i++;
        return out;
      }
      out += c;
      i++;
    }
    return null;
  };
  while (i < n) {
    const c = sql[i];
    if (/\s/.test(c)) {
      i++;
    } else if (c === '-' && sql[i + 1] === '-') {
      while (i < n && sql[i] !== '\n') i++;
    } else if (c === '/' && sql[i + 1] === '*') {
      const end = sql.indexOf('*/', i + 2);
      if (end === -1) return null;
      i = end + 2;
    } else if (c === "'") {
      const s = quoted("'", true);
      if (s === null) return null;
      tokens.push({ kind: 'string', value: s });
    } else if (c === '"' || c === '`') {
      const s = quoted(c, true);
      if (s === null) return null;
      tokens.push({ kind: 'quoted', value: s.toLowerCase() });
    } else if (c === '[') {
      const s = quoted(']', false);
      if (s === null) return null;
      tokens.push({ kind: 'quoted', value: s.toLowerCase() });
    } else if ((c === 'x' || c === 'X') && sql[i + 1] === "'") {
      i++;
      const s = quoted("'", false);
      if (s === null) return null;
      tokens.push({ kind: 'blob', value: s });
    } else if (/[A-Za-z_\u0080-\uffff]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$\u0080-\uffff]/.test(sql[j])) j++;
      tokens.push({ kind: 'word', value: sql.slice(i, j).toLowerCase() });
      i = j;
    } else if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(sql[i + 1] ?? ''))) {
      let j = i + 1;
      while (j < n && /[0-9A-Za-z_.]/.test(sql[j])) j++;
      tokens.push({ kind: 'number', value: sql.slice(i, j) });
      i = j;
    } else if (c === '?' || ((c === ':' || c === '@' || c === '$') && /[A-Za-z0-9_]/.test(sql[i + 1] ?? ''))) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(sql[j])) j++;
      tokens.push({ kind: 'param', value: sql.slice(i, j) });
      i = j;
    } else {
      tokens.push({ kind: 'punct', value: c });
      i++;
    }
  }
  return tokens;
}

/** Words that start a statement that changes something, or changes how the database is reached. */
const WRITE_WORDS = new Set([
  'insert', 'update', 'delete', 'create', 'drop', 'alter', 'attach', 'detach', 'pragma',
  'vacuum', 'reindex', 'analyze', 'begin', 'commit', 'rollback', 'savepoint', 'release',
]);

const READ_STARTS = new Set(['select', 'with', 'explain', 'values']);

export type SqlCheck = { ok: true } | { ok: false; reason: string };

/**
 * Is this one statement that only reads? SELECT, WITH … SELECT, VALUES or EXPLAIN,
 * with no word that writes anywhere in it. A column that happens to be named like one
 * (say "update") has to be quoted.
 */
export function checkReadOnly(sql: string): SqlCheck {
  if (typeof sql !== 'string' || sql.trim() === '') return { ok: false, reason: 'The query is empty.' };
  if (sql.length > MAX_SQL_LENGTH) return { ok: false, reason: `Queries can be up to ${MAX_SQL_LENGTH} characters.` };
  const tokens = tokenize(sql);
  if (!tokens) return { ok: false, reason: 'A quote or comment in the query isn’t closed.' };
  // Trailing semicolons are fine; any other one starts a second statement.
  let end = tokens.length;
  while (end > 0 && tokens[end - 1].kind === 'punct' && tokens[end - 1].value === ';') end--;
  const body = tokens.slice(0, end);
  if (body.length === 0) return { ok: false, reason: 'The query is empty.' };
  if (body.some((t) => t.kind === 'punct' && t.value === ';')) {
    return { ok: false, reason: 'Send one statement at a time.' };
  }
  const first = body[0];
  if (first.kind !== 'word' || !READ_STARTS.has(first.value)) {
    return { ok: false, reason: 'Only reads are allowed: start with SELECT, WITH, VALUES or EXPLAIN.' };
  }
  for (let k = 0; k < body.length; k++) {
    const t = body[k];
    if (t.kind !== 'word') continue;
    if (WRITE_WORDS.has(t.value)) {
      return { ok: false, reason: `Only reads are allowed, and "${t.value.toUpperCase()}" isn't one. (If it's a column's name, put it in double quotes.)` };
    }
    // replace() is a read-only function; REPLACE INTO writes.
    if (t.value === 'replace' && body[k + 1]?.kind === 'word' && body[k + 1].value === 'into') {
      return { ok: false, reason: 'Only reads are allowed, and "REPLACE INTO" isn\'t one.' };
    }
  }
  return { ok: true };
}

/**
 * Does the SQL name any of these tables? Any word, quoted name or string equal to one
 * counts: SQLite accepts a string in some places a name goes (FROM 'session'), and there's
 * no way in SQLite to build a table's name at run time, so a table a query reads has to
 * appear in it as one of these. Doubt means yes: a string that only happens to match is
 * refused too.
 */
export function namedTables(sql: string, tables: readonly string[]): string[] {
  const tokens = tokenize(sql);
  if (!tokens) return [...tables];
  const wanted = new Set(tables.map((t) => t.toLowerCase()));
  const found = new Set<string>();
  for (const t of tokens) {
    if (t.kind !== 'word' && t.kind !== 'quoted' && t.kind !== 'string') continue;
    const v = t.value.toLowerCase();
    if (wanted.has(v)) found.add(v);
  }
  return [...found];
}
