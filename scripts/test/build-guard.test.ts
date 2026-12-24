import { describe, expect, it } from 'vitest';
import { buildGuard, isBuilderBot, sqlCode, type Change, type GuardInput } from '../build-guard';

const BOT = 'webecke-build[bot]';
const one = (app: string) => ({ apps: [app], platform: false, reason: `only apps/${app} changed` });

/** A repo as two maps of path → text: the base, and the head with the change. */
function input(base: Record<string, string>, head: Record<string, string>, over: Partial<GuardInput> = {}): GuardInput {
  const paths = new Set([...Object.keys(base), ...Object.keys(head)]);
  const changes: Change[] = [];
  for (const path of [...paths].sort()) {
    if (!(path in base)) changes.push({ status: 'A', path });
    else if (!(path in head)) changes.push({ status: 'D', path });
    else if (base[path] !== head[path]) changes.push({ status: 'M', path });
  }
  return {
    author: BOT,
    scope: one('games'),
    changes,
    read: (side, path) => (side === 'base' ? base : head)[path] ?? null,
    ...over,
  };
}

const GAMES = JSON.stringify({ slug: 'games', name: 'Games', access: 'public', builders: true });
const games = (extra: Record<string, string> = {}) => ({ 'apps/games/app.json': GAMES, 'apps/games/src/App.tsx': 'v1', ...extra });

describe('isBuilderBot', () => {
  it('is any GitHub App but the dependency bots', () => {
    expect(isBuilderBot(BOT)).toBe(true);
    expect(isBuilderBot('webecke')).toBe(false);
    expect(isBuilderBot('dependabot[bot]')).toBe(false);
    expect(isBuilderBot('renovate[bot]')).toBe(false);
  });
});

describe('buildGuard', () => {
  it('lets a bot change an app that is open to builders', () => {
    expect(buildGuard(input(games(), games({ 'apps/games/src/App.tsx': 'v2' })))).toEqual([]);
  });

  it('leaves people’s pull requests alone', () => {
    const closed = { 'apps/vroom/app.json': '{"slug":"vroom"}' };
    expect(buildGuard(input(closed, { ...closed, 'apps/vroom/x.ts': '' }, { author: 'webecke', scope: one('vroom') }))).toEqual([]);
    expect(buildGuard(input({}, {}, { author: 'webecke', scope: { apps: null, platform: true, reason: 'scripts/x.ts is outside apps/<slug>/' } }))).toEqual([]);
  });

  it('refuses anything but one app', () => {
    const problems = buildGuard(input({}, {}, { scope: { apps: null, platform: true, reason: 'packages/sdk/src/index.ts is outside apps/<slug>/' } }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('packages/sdk/src/index.ts');
  });

  it('refuses two apps at once, even when both are open to builders', () => {
    const quotes = { 'apps/quotes/app.json': '{"slug":"quotes","builders":true}' };
    const problems = buildGuard(input(games(quotes), games({ ...quotes, 'apps/games/a.ts': '', 'apps/quotes/a.ts': '' }), { scope: { apps: ['games', 'quotes'], platform: false, reason: 'only apps/games, apps/quotes changed' } }));
    expect(problems).toEqual([expect.stringContaining('one app and nothing else')]);
  });

  it('refuses an app that isn’t open to builders', () => {
    const vroom = { 'apps/vroom/app.json': '{"slug":"vroom","name":"Vroom"}', 'apps/vroom/src/App.tsx': 'v1' };
    const problems = buildGuard(input(vroom, { ...vroom, 'apps/vroom/src/App.tsx': 'v2' }, { scope: one('vroom') }));
    expect(problems).toEqual([expect.stringContaining('isn’t open to builders')]);
  });

  it('refuses an app that turns itself open to builders', () => {
    const before = { 'apps/vroom/app.json': '{"slug":"vroom"}' };
    const after = { 'apps/vroom/app.json': '{"slug":"vroom","builders":true}' };
    const problems = buildGuard(input(before, after, { scope: one('vroom') }));
    expect(problems.some((p) => p.includes('isn’t open to builders'))).toBe(true);
    expect(problems.some((p) => p.includes('"builders"'))).toBe(true);
  });

  it.each([
    ['access', { access: ['family'] }],
    ['publicPaths', { publicPaths: ['/api/'] }],
    ['humanCheck', { humanCheck: ['/api/scores'] }],
    ['builders', { builders: false }],
    ['slug', { slug: 'games2' }],
  ])('refuses a change to %s', (key, change) => {
    const after = games({ 'apps/games/app.json': JSON.stringify({ ...JSON.parse(GAMES), ...change }) });
    expect(buildGuard(input(games(), after))).toEqual([expect.stringContaining(`"${key}"`)]);
  });

  it('lets the app’s name change', () => {
    const after = games({ 'apps/games/app.json': JSON.stringify({ ...JSON.parse(GAMES), name: 'Family Games' }) });
    expect(buildGuard(input(games(), after))).toEqual([]);
  });

  it('refuses a missing or broken app.json', () => {
    expect(buildGuard(input(games(), games({ 'apps/games/app.json': '{' })))).toEqual([expect.stringContaining('valid JSON')]);
  });

  describe('migrations', () => {
    const SHIPPED = 'CREATE TABLE scores (id TEXT PRIMARY KEY);';
    const base = () => games({ 'apps/games/migrations/0001_scores.sql': SHIPPED });

    it('allows a new migration that only adds', () => {
      const sql = 'ALTER TABLE scores ADD COLUMN deleted_at TEXT;\nCREATE TABLE rounds (game TEXT REFERENCES games(id) ON DELETE CASCADE);';
      expect(buildGuard(input(base(), { ...base(), 'apps/games/migrations/0002_more.sql': sql }))).toEqual([]);
    });

    it('refuses editing a migration', () => {
      const head = { ...base(), 'apps/games/migrations/0001_scores.sql': `${SHIPPED}\nCREATE INDEX i ON scores(id);` };
      expect(buildGuard(input(base(), head))).toEqual([expect.stringContaining('can’t be edited')]);
    });

    it('refuses deleting a migration', () => {
      const head: Record<string, string> = { ...base() };
      delete head['apps/games/migrations/0001_scores.sql'];
      expect(buildGuard(input(base(), head))).toEqual([expect.stringContaining('can’t be deleted')]);
    });

    it.each([
      ['DROP TABLE scores;', 'DROP'],
      ['alter table scores drop column id;', 'DROP'],
      ['DELETE FROM scores;', 'DELETE'],
      ['Truncate scores;', 'TRUNCATE'],
      ['CREATE TABLE x (a TEXT); /* tidy */ DROP INDEX i;', 'DROP'],
    ])('refuses %s in a new migration', (sql, word) => {
      expect(buildGuard(input(base(), { ...base(), 'apps/games/migrations/0002_x.sql': sql }))).toEqual([expect.stringContaining(word)]);
    });

    it('checks .sql files outside migrations/ too', () => {
      expect(buildGuard(input(base(), { ...base(), 'apps/games/db/0002_x.sql': 'DROP TABLE scores;' }))).toEqual([expect.stringContaining('DROP')]);
    });

    it('ignores the words in comments and strings', () => {
      const sql = "-- drop the old idea\nINSERT INTO notes (body) VALUES ('delete me later');";
      expect(buildGuard(input(base(), { ...base(), 'apps/games/migrations/0002_x.sql': sql }))).toEqual([]);
    });

    it('lets a new app’s migrations do anything', () => {
      const head = { 'apps/chores/app.json': '{"slug":"chores","name":"Chores"}', 'apps/chores/migrations/0001.sql': 'DROP TABLE IF EXISTS chores; CREATE TABLE chores (id TEXT);' };
      expect(buildGuard(input({}, head, { scope: one('chores') }))).toEqual([]);
    });
  });

  describe('new apps', () => {
    it('allows family-only, group and builders-open apps', () => {
      for (const app of [{ slug: 'chores' }, { slug: 'chores', access: ['cousins'] }, { slug: 'chores', builders: true }]) {
        expect(buildGuard(input({}, { 'apps/chores/app.json': JSON.stringify(app) }, { scope: one('chores') }))).toEqual([]);
      }
    });

    it('refuses a public one', () => {
      const head = { 'apps/chores/app.json': '{"slug":"chores","access":"public"}' };
      expect(buildGuard(input({}, head, { scope: one('chores') }))).toEqual([expect.stringContaining('public')]);
    });
  });

  describe('Durable Objects', () => {
    const wrangler = (migrations: unknown[]) => `// comments are fine\n${JSON.stringify({ name: 'webecke-app-games', migrations }, null, 2)}`;
    const v1 = [{ tag: 'v1', new_sqlite_classes: ['Room', 'Lobby'] }];

    it('refuses deleting a class', () => {
      const head = games({ 'apps/games/wrangler.jsonc': wrangler([...v1, { tag: 'v2', deleted_classes: ['Lobby'] }]) });
      expect(buildGuard(input(games({ 'apps/games/wrangler.jsonc': wrangler(v1) }), head))).toEqual([expect.stringContaining('Lobby')]);
    });

    it('allows adding one, and a deletion already on main', () => {
      const old = [...v1, { tag: 'v2', deleted_classes: ['Lobby'] }];
      const head = games({ 'apps/games/wrangler.jsonc': wrangler([...old, { tag: 'v3', new_sqlite_classes: ['Board'] }]) });
      expect(buildGuard(input(games({ 'apps/games/wrangler.jsonc': wrangler(old) }), head))).toEqual([]);
    });
  });
});

describe('sqlCode', () => {
  it('blanks comments and strings, keeping the code', () => {
    expect(sqlCode("SELECT 'it''s -- not a comment' /* x */ FROM t -- drop\n;").replace(/\s+/g, ' ').trim()).toBe('SELECT FROM t ;');
  });
});
