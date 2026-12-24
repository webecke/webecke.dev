import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { checkApps, checkIcons } from '../check-apps';
import { TEMPLATE_DIR, createApp, defaultName, slugProblem } from '../new-app';

const realApps = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'apps');

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

/** A scratch apps/ folder holding a copy of the real template (plus some local junk). */
function appsDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'new-app-'));
  dirs.push(dir);
  cpSync(join(realApps, TEMPLATE_DIR), join(dir, TEMPLATE_DIR), {
    recursive: true,
    filter: (src) => !/[/\\](node_modules|dist|\.wrangler)([/\\]|$)/.test(src),
  });
  // Things that may sit in a developer's template folder but must never be copied.
  writeFileSync(join(dir, TEMPLATE_DIR, '.dev.vars'), 'WEBECKE_DEV_USER=secret@example.com\n');
  mkdirSync(join(dir, TEMPLATE_DIR, 'node_modules', 'x'), { recursive: true });
  mkdirSync(join(dir, TEMPLATE_DIR, 'dist'), { recursive: true });
  mkdirSync(join(dir, TEMPLATE_DIR, '.wrangler', 'state'), { recursive: true });
  return dir;
}

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

describe('new-app', () => {
  it('makes an app that passes the deploy\'s checks', async () => {
    const dir = appsDir();
    const app = createApp(dir, 'recipes', 'Family Recipes');
    // /icons/ is public: phones fetch the home-screen icon and manifest without cookies.
    expect(json(join(app, 'app.json'))).toEqual({ slug: 'recipes', name: 'Family Recipes', publicPaths: ['/icons/'] });
    expect(json(join(app, 'package.json')).name).toBe('@webecke-app/recipes');
    expect(json(join(app, 'package.json')).scripts['db:migrate:local']).toContain('webecke-app-recipes');
    const wrangler = readFileSync(join(app, 'wrangler.jsonc'), 'utf8');
    expect(wrangler).toContain('"name": "webecke-app-recipes"');
    expect(wrangler).toContain('"database_name": "webecke-app-recipes"');
    expect(wrangler).not.toContain('webecke-app-template');
    expect(readFileSync(join(app, 'index.html'), 'utf8')).toContain('<title>Family Recipes · webecke.dev</title>');
    expect(readFileSync(join(app, 'AGENTS.md'), 'utf8').split('\n')[0]).toBe('# Family Recipes (recipes.webecke.dev)');

    const { errors, plan } = checkApps(dir);
    expect(errors).toEqual([]);
    expect(plan).toEqual([{ slug: 'recipes', migrate: true, build: true, assets: true, notify: false }]);
    expect(existsSync(join(app, 'icon.svg'))).toBe(true);
    expect(await checkIcons(dir, ['recipes'])).toEqual([]);
  });

  it('never copies local secrets, installs, builds or wrangler state', () => {
    const app = createApp(appsDir(), 'recipes');
    for (const f of ['.dev.vars', 'node_modules', 'dist', '.wrangler']) expect(existsSync(join(app, f))).toBe(false);
    expect(existsSync(join(app, '.dev.vars.example'))).toBe(true);
  });

  it('names the app from its slug unless told otherwise', () => {
    expect(defaultName('family-recipes')).toBe('Family Recipes');
    const app = createApp(appsDir(), 'chores');
    expect(json(join(app, 'app.json')).name).toBe('Chores');
  });

  it('refuses addresses that can\'t be apps', () => {
    const dir = appsDir();
    for (const slug of ['', 'Recipes', 'my_app', '-recipes', 'recipes-', 'a'.repeat(33), '../evil', 'account', 'admin', 'www', 'template']) {
      expect(slugProblem(slug, dir), slug).not.toBeNull();
      expect(() => createApp(dir, slug), slug).toThrow();
    }
  });

  it('refuses an app that already exists, and leaves it alone', () => {
    const dir = appsDir();
    mkdirSync(join(dir, 'recipes'));
    writeFileSync(join(dir, 'recipes', 'keep.txt'), 'mine');
    expect(() => createApp(dir, 'recipes')).toThrow(/already exists/);
    expect(readFileSync(join(dir, 'recipes', 'keep.txt'), 'utf8')).toBe('mine');
  });

  it('refuses names that could break the files it writes', () => {
    for (const name of ['', '   ', 'a"b', '<script>', 'x'.repeat(61)]) {
      expect(() => createApp(appsDir(), 'recipes', name), name).toThrow(/name/);
    }
  });
});

describe('the template itself', () => {
  it('passes the deploy\'s checks as an app', () => {
    // check-apps skips folders starting with "_", so check a copy under a real slug.
    const dir = mkdtempSync(join(tmpdir(), 'template-'));
    dirs.push(dir);
    cpSync(join(realApps, TEMPLATE_DIR), join(dir, 'template'), { recursive: true, filter: (src) => !/[/\\](node_modules|dist|\.wrangler)([/\\]|$)/.test(src) });
    rmSync(join(dir, 'template', '.dev.vars'), { force: true });
    expect(checkApps(dir).errors).toEqual([]);
  });

  it('is never deployed as an app', () => {
    expect(checkApps(realApps).plan.map((p) => p.slug)).not.toContain('template');
  });
});
