import { describe, expect, it } from 'vitest';
import { BLOCKED_ACCOUNT_TABLES } from '../src/access';
import { CLAUDE_CALLBACK, isAllowedRedirect } from '../src/redirects';
import { checkReadOnly, namedTables, tokenize } from '../src/sql';

describe('checkReadOnly', () => {
  it.each([
    'select 1',
    'SELECT * FROM recipes WHERE id = ?',
    'select * from recipes;',
    'select * from recipes ;;  ',
    'with r as (select * from recipes) select count(*) from r',
    'explain query plan select * from recipes',
    'values (1), (2)',
    "select replace(title, 'a', 'b') from recipes",
    "select * from notes where body = 'delete everything; drop table x'",
    'select "update", "delete" from log',
    'select [insert] from log -- insert into x',
    'select 1 /* ; drop table x */',
    'select * from pragma_table_info(\'recipes\')',
    "select x'00ff' as b",
  ])('allows %j', (sql) => {
    expect(checkReadOnly(sql)).toEqual({ ok: true });
  });

  it.each([
    ['insert into recipes values (1)', 'start with'],
    ['update recipes set title = 1', 'start with'],
    ['delete from recipes', 'start with'],
    ['drop table recipes', 'start with'],
    ['create table x (a)', 'start with'],
    ["attach database 'x' as y", 'start with'],
    ['pragma writable_schema = 1', 'start with'],
    ['vacuum', 'start with'],
    ['replace into recipes values (1)', 'start with'],
    ['with x as (select 1) insert into recipes select * from x', 'INSERT'],
    ['with x as (select 1) delete from recipes', 'DELETE'],
    ['with x as (select 1) replace into recipes select * from x', 'REPLACE INTO'],
    ['select 1; delete from recipes', 'one statement'],
    ['select 1; select 2', 'one statement'],
    ['select 1 ;\n-- x\n; select 2', 'one statement'],
    ['select * from recipes where 1 = 1 returning * ; update recipes set a = 1', 'one statement'],
    ['explain delete from recipes', 'DELETE'],
    ['select 1 union select 1; begin', 'one statement'],
    ["select 'unclosed", 'isn’t closed'],
    ['select "unclosed', 'isn’t closed'],
    ['select 1 /* unclosed', 'isn’t closed'],
    ['', 'empty'],
    [';', 'empty'],
    ['-- only a comment', 'empty'],
  ])('refuses %j', (sql, why) => {
    const result = checkReadOnly(sql);
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.reason).toContain(why);
  });

  it('refuses very long queries', () => {
    expect(checkReadOnly(`select ${'1,'.repeat(6000)}1`).ok).toBe(false);
  });
});

describe('namedTables (Account’s sign-in tables)', () => {
  it.each([
    'select * from session',
    'select * from SESSION',
    'select * from "session"',
    'select * from "Session"',
    'select * from [session]',
    'select * from `session`',
    "select * from 'session'",
    'select * from main.session',
    'select * from "main"."session"',
    'select * from user join session on 1',
    'with s as (select * from session) select * from s',
    'select (select token from session limit 1)',
  ])('finds session in %j', (sql) => {
    expect(namedTables(sql, BLOCKED_ACCOUNT_TABLES)).toContain('session');
  });

  it('finds account, verification and auth_tickets too', () => {
    expect(namedTables('select * from account, verification, AUTH_TICKETS', BLOCKED_ACCOUNT_TABLES).sort()).toEqual([
      'account',
      'auth_tickets',
      'verification',
    ]);
  });

  it.each([
    'select * from "user"',
    'select "accountId", "sessionId" from grants',
    'select * from user_groups -- session',
    'select * from groups /* account */',
    'select * from sessions',
  ])('finds none in %j', (sql) => {
    expect(namedTables(sql, BLOCKED_ACCOUNT_TABLES)).toEqual([]);
  });

  it('treats SQL it can’t read as naming them all', () => {
    expect(namedTables("select 'x", BLOCKED_ACCOUNT_TABLES)).toHaveLength(BLOCKED_ACCOUNT_TABLES.length);
  });
});

describe('tokenize', () => {
  it('keeps quoted names apart from words, and drops comments', () => {
    expect(tokenize('select "a""b", [c d] -- x\nfrom t /* y */')).toEqual([
      { kind: 'word', value: 'select' },
      { kind: 'quoted', value: 'a"b' },
      { kind: 'punct', value: ',' },
      { kind: 'quoted', value: 'c d' },
      { kind: 'word', value: 'from' },
      { kind: 'word', value: 't' },
    ]);
  });
});

describe('isAllowedRedirect', () => {
  it.each([
    CLAUDE_CALLBACK,
    'http://localhost:51234/callback',
    'http://127.0.0.1:8080/oauth/callback',
    'http://[::1]:9999/cb',
  ])('allows %s', (uri) => expect(isAllowedRedirect(uri)).toBe(true));

  it.each([
    'https://claude.ai/api/mcp/auth_callback/',
    'https://claude.ai/api/mcp/auth_callback?x=1',
    'https://claude.ai/other',
    'https://evil.example/api/mcp/auth_callback',
    'https://claude.ai.evil.example/api/mcp/auth_callback',
    'https://localhost:1234/cb',
    'http://localhost.evil.example/cb',
    'http://user@localhost:1234/cb',
    'http://localhost:1234/cb#x',
    'http://10.0.0.1/cb',
    'javascript:alert(1)',
    'cursor://anysphere.cursor-mcp/oauth/callback',
    '',
    null,
  ])('refuses %j', (uri) => expect(isAllowedRedirect(uri)).toBe(false));
});
