import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'jsonc-parser';
import { connectDatabases, databaseIdFor, missingDatabases, withDatabaseId, type D1Database } from '../app-databases';
import type { AppPlan } from '../check-apps';

const RECIPES_ID = '11111111-2222-3333-4444-555555555555';
const ACCOUNT_ID = 'eea558a9-bfd6-4eee-82d5-7bfd901bf6ef';
const D1: D1Database[] = [
  { uuid: RECIPES_ID, name: 'webecke-app-recipes' },
  { uuid: ACCOUNT_ID, name: 'webecke-account' },
];
const plan = (slug: string, migrate = true): AppPlan => ({ slug, migrate, build: true, assets: true, notify: false });

const WRANGLER = `// Recipes
{
  "name": "webecke-app-recipes",
  "main": "src/index.ts",
  "d1_databases": [
    { "binding": "DB", "database_name": "webecke-app-recipes" }, // ours
  ],
}
`;

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

describe('app-databases', () => {
  it('lists the databases that still need creating, only for apps that have one', () => {
    expect(missingDatabases([plan('recipes'), plan('blog'), plan('static', false)], D1)).toEqual(['webecke-app-blog']);
    expect(missingDatabases([plan('recipes')], D1)).toEqual([]);
  });

  it("finds an app's database by its exact name only", () => {
    expect(databaseIdFor('recipes', D1)).toBe(RECIPES_ID);
    expect(() => databaseIdFor('blog', D1)).toThrow(/found 0/);
    // A database whose name merely starts with the app's must not match.
    expect(() => databaseIdFor('recipe', D1)).toThrow(/found 0/);
  });

  it('refuses an ambiguous or malformed entry rather than guess', () => {
    expect(() => databaseIdFor('recipes', [...D1, { uuid: ACCOUNT_ID, name: 'webecke-app-recipes' }])).toThrow(/found 2/);
    expect(() => databaseIdFor('recipes', [{ uuid: '../x', name: 'webecke-app-recipes' }])).toThrow(/unexpected id/);
  });

  it('writes the id in, keeping comments and the rest of the config', () => {
    const out = withDatabaseId(WRANGLER, RECIPES_ID);
    expect(out).toContain('// Recipes');
    expect(out).toContain('// ours');
    expect(parse(out)).toEqual({
      name: 'webecke-app-recipes',
      main: 'src/index.ts',
      d1_databases: [{ binding: 'DB', database_name: 'webecke-app-recipes', database_id: RECIPES_ID }],
    });
  });

  it("connects each planned app to its own database, and fails if one wasn't created", () => {
    const root = mkdtempSync(join(tmpdir(), 'app-databases-'));
    dirs.push(root);
    for (const slug of ['recipes', 'blog']) {
      mkdirSync(join(root, slug));
      writeFileSync(join(root, slug, 'wrangler.jsonc'), WRANGLER.replaceAll('recipes', slug));
    }
    expect(connectDatabases(root, [plan('recipes'), plan('blog', false)], D1)).toEqual(['recipes']);
    expect(parse(readFileSync(join(root, 'recipes/wrangler.jsonc'), 'utf8')).d1_databases[0].database_id).toBe(RECIPES_ID);
    expect(readFileSync(join(root, 'blog/wrangler.jsonc'), 'utf8')).not.toContain('database_id');
    expect(() => connectDatabases(root, [plan('blog')], D1)).toThrow(/"webecke-app-blog", found 0/);
  });
});
