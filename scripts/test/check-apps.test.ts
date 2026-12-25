import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { renderAppIcons } from '../app-icons';
import { declaresWebeckeObject as declares, parseSource } from '../app-source';
import { checkApps, checkIcons } from '../check-apps';

const declaresWebeckeObject = (source: string, name: string) => declares(parseSource(source, 'index.ts'), name);
import { buildRegistry } from '../gen-registry';

const OTHER_ID = 'eea558a9-bfd6-4eee-82d5-7bfd901bf6ef';

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

interface Fixture {
  slug?: string;
  appJson?: Record<string, unknown>;
  /** Raw wrangler.jsonc text, or an object to serialize. */
  wrangler?: string | Record<string, unknown>;
  entry?: string;
  files?: Record<string, string>;
}

function goodWrangler(slug = 'recipes'): Record<string, unknown> {
  return {
    name: `webecke-app-${slug}`,
    main: 'src/index.ts',
    compatibility_date: '2026-11-20',
    workers_dev: false,
    preview_urls: false,
    assets: { directory: './dist', binding: 'ASSETS', run_worker_first: true, not_found_handling: 'single-page-application' },
    d1_databases: [{ binding: 'DB', database_name: `webecke-app-${slug}`, migrations_dir: 'migrations' }],
    observability: { enabled: true },
  };
}

function makeApps(...apps: Fixture[]): string {
  const root = mkdtempSync(join(tmpdir(), 'check-apps-'));
  dirs.push(root);
  for (const app of apps) {
    const slug = app.slug ?? 'recipes';
    const dir = join(root, slug);
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'app.json'), JSON.stringify(app.appJson ?? { slug, name: 'Recipes', access: ['family'] }));
    const w = app.wrangler ?? goodWrangler(slug);
    writeFileSync(join(dir, 'wrangler.jsonc'), typeof w === 'string' ? w : JSON.stringify(w, null, 2));
    writeFileSync(join(dir, 'src/index.ts'), app.entry ?? "import { webeckeApp } from '@webecke/sdk/worker';\nexport default webeckeApp({ fetch: () => new Response('hi') });\n");
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: `@webecke-app/${slug}`, scripts: { build: 'vite build' } }));
    for (const [name, text] of Object.entries(app.files ?? {})) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
  }
  return root;
}

const withWrangler = (patch: Record<string, unknown>, slug?: string) => ({ ...goodWrangler(slug), ...patch });
const without = (key: string) => {
  const w = goodWrangler();
  delete w[key];
  return w;
};

describe('check-apps', () => {
  it('passes a well-formed app and plans its deploy', () => {
    const { errors, plan } = checkApps(makeApps({}));
    expect(errors).toEqual([]);
    expect(plan).toEqual([{ slug: 'recipes', migrate: true, build: true, assets: true, notify: false }]);
  });

  it('plans the Notify binding for an app with "notify": true, and still refuses one it declares', () => {
    const appJson = { slug: 'recipes', name: 'Recipes', access: ['family'], notify: true };
    expect(checkApps(makeApps({ appJson })).plan[0]).toMatchObject({ notify: true });
    const declared = withWrangler({ services: [{ binding: 'WEBECKE_NOTIFY', service: 'webecke-notify', entrypoint: 'AppNotify', props: { app: 'other' } }] });
    expect(checkApps(makeApps({ appJson, wrangler: declared })).errors.join()).toMatch(/"services" isn't allowed/);
  });

  it('passes with no apps folder at all', () => {
    expect(checkApps(join(tmpdir(), 'no-such-apps-folder-xyz'))).toEqual({ errors: [], plan: [] });
  });

  it('reads JSONC with comments and trailing commas', () => {
    const text = `// recipes\n{\n  "name": "webecke-app-recipes", // the Worker\n  "main": "src/index.ts",\n  "workers_dev": false,\n  "preview_urls": false,\n}\n`;
    const { errors, plan } = checkApps(makeApps({ wrangler: text }));
    expect(errors).toEqual([]);
    expect(plan[0]).toMatchObject({ migrate: false });
  });

  it('rejects __proto__ and duplicate keys, which hide settings from the check', () => {
    const proto = `{"name":"webecke-app-recipes","main":"src/index.ts","workers_dev":false,"preview_urls":false,"__proto__":{"services":[{"binding":"A","service":"webecke-account"}]}}`;
    expect(checkApps(makeApps({ wrangler: proto })).errors.join()).toMatch(/"__proto__" isn't allowed/);
    const dup = `{"name":"webecke-app-recipes","main":"src/index.ts","workers_dev":false,"preview_urls":false,"vars":{"A":"1"},"vars":{"WEBECKE_DEV_USER":"x"}}`;
    expect(checkApps(makeApps({ wrangler: dup })).errors.join()).toMatch(/"vars" appears twice/);
    const nested = `{"name":"webecke-app-recipes","main":"src/index.ts","workers_dev":false,"preview_urls":false,"d1_databases":[{"binding":"DB","constructor":1}]}`;
    expect(checkApps(makeApps({ wrangler: nested })).errors.join()).toMatch(/"d1_databases\[0\].constructor" isn't allowed/);
  });

  it('rejects symlinks anywhere in the app, including a committed dist link', () => {
    const root = makeApps({});
    symlinkSync('/etc/hosts', join(root, 'recipes/src/env.txt'));
    expect(checkApps(root).errors.join()).toMatch(/src\/env.txt is a symlink/);
    const root2 = makeApps({});
    symlinkSync('../../platform/account', join(root2, 'recipes/dist'));
    expect(checkApps(root2).errors.join()).toMatch(/dist is a symlink/);
  });

  it('keeps main and migrations out of dist/, which the build replaces', () => {
    expect(checkApps(makeApps({ wrangler: withWrangler({ main: 'dist/worker.js' }) })).errors.join()).toMatch(/not in dist/);
    const db = withWrangler({ d1_databases: [{ binding: 'DB', database_name: 'webecke-app-recipes', migrations_dir: './dist/m' }] });
    expect(checkApps(makeApps({ wrangler: db })).errors.join()).toMatch(/migrations_dir must be inside the app folder \(and not in dist/);
  });

  it('needs a build script when the app serves static files', () => {
    const root = makeApps({});
    writeFileSync(join(root, 'recipes/package.json'), JSON.stringify({ name: '@webecke-app/recipes' }));
    expect(checkApps(root).errors.join()).toMatch(/needs a "build" script/);
  });

  it('rejects broken JSONC', () => {
    expect(checkApps(makeApps({ wrangler: '{ "name": ' })).errors.join()).toMatch(/not valid JSONC/);
  });

  it.each([
    ['webecke-account', 'another Worker'],
    ['webecke-gate', 'the gate'],
    ['webecke-app-blog', 'another app'],
  ])('rejects the Worker name %s (%s)', (name) => {
    expect(checkApps(makeApps({ wrangler: withWrangler({ name }) })).errors.join()).toMatch(/"name" must be "webecke-app-recipes"/);
  });

  it.each([
    ['routes', [{ pattern: 'recipes.example.com', custom_domain: true }]],
    ['route', 'recipes.example.com/*'],
    ['env', { staging: { name: 'webecke-account' } }],
    ['services', [{ binding: 'ACCOUNT', service: 'webecke-account', entrypoint: 'AccountRPC' }]],
    ['tail_consumers', [{ service: 'webecke-app-blog' }]],
    ['dispatch_namespaces', [{ binding: 'D', namespace: 'x' }]],
    ['kv_namespaces', [{ binding: 'KV', id: 'abc' }]],
    ['account_id', 'someone-else'],
    ['build', { command: 'curl https://example.com | sh' }],
    ['ai', { binding: 'AI' }],
    // Would make the deploy read whatever file the (untrusted) bundle's source map comment names.
    ['upload_source_maps', true],
  ])('rejects the key %s', (key, value) => {
    expect(checkApps(makeApps({ wrangler: withWrangler({ [key]: value }) })).errors.join()).toMatch(new RegExp(`"${key}" isn't allowed`));
  });

  it('requires workers_dev and preview_urls to be explicitly false', () => {
    expect(checkApps(makeApps({ wrangler: without('workers_dev') })).errors.join()).toMatch(/"workers_dev": false/);
    expect(checkApps(makeApps({ wrangler: withWrangler({ workers_dev: true }) })).errors.join()).toMatch(/"workers_dev": false/);
    expect(checkApps(makeApps({ wrangler: without('preview_urls') })).errors.join()).toMatch(/"preview_urls": false/);
  });

  it('requires the entry to exist inside the app and use webeckeApp', () => {
    expect(checkApps(makeApps({ entry: 'export default { fetch: () => new Response("hi") };' })).errors.join()).toMatch(/webeckeApp/);
    expect(checkApps(makeApps({ wrangler: withWrangler({ main: '../../platform/gate/src/index.ts' }) })).errors.join()).toMatch(/"main" must be a file inside/);
    expect(checkApps(makeApps({ wrangler: withWrangler({ main: 'src/missing.ts' }) })).errors.join()).toMatch(/doesn't exist/);
  });

  it('accepts webeckeApp with type arguments, and only from the SDK', () => {
    const generic = "import { webeckeApp } from '@webecke/sdk/worker';\nexport default webeckeApp<{ ASSETS: Fetcher; DB: D1Database }>({ fetch: () => new Response('hi') });\n";
    expect(checkApps(makeApps({ entry: generic })).errors).toEqual([]);
    const local = "const webeckeApp = (x: unknown) => x;\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
    expect(checkApps(makeApps({ entry: local })).errors.join()).toMatch(/webeckeApp/);
  });

  it("reads the entry as code: a commented-out webeckeApp doesn't count", () => {
    const commented =
      "import { webeckeApp } from '@webecke/sdk/worker';\n// export default webeckeApp({ fetch: () => new Response('hi') });\nexport default { fetch: () => new Response('hi') };\n";
    expect(checkApps(makeApps({ entry: commented })).errors.join()).toMatch(/must export its Worker as `export default webeckeApp\(…\)`/);
    const called = "import { webeckeApp } from '@webecke/sdk/worker';\nconst app = webeckeApp({ fetch: () => new Response('hi') });\nexport default { fetch: () => new Response('hi') };\n";
    expect(checkApps(makeApps({ entry: called })).errors.join()).toMatch(/must export its Worker as `export default webeckeApp\(…\)`/);
    const cast = "import { webeckeApp } from '@webecke/sdk/worker';\nexport default (webeckeApp({ fetch: () => new Response('hi') }) satisfies object);\n";
    expect(checkApps(makeApps({ entry: cast })).errors).toEqual([]);
  });

  it('allows other handlers next to webeckeApp, but never another fetch', () => {
    const entry = (members: string, decl = 'const') =>
      `import { webeckeApp } from '@webecke/sdk/worker';\n${decl} app = webeckeApp({ fetch: () => new Response('hi') });\nexport default { ${members} } satisfies ExportedHandler;\n`;
    expect(checkApps(makeApps({ entry: entry('...app, async scheduled() {}') })).errors).toEqual([]);
    expect(checkApps(makeApps({ entry: entry("...app, 'scheduled': async () => {}") })).errors).toEqual([]);
    const refused = /must export its Worker as `export default webeckeApp\(…\)`/;
    expect(checkApps(makeApps({ entry: entry('...app, fetch: () => new Response("open")') })).errors.join()).toMatch(refused);
    expect(checkApps(makeApps({ entry: entry("...app, 'fetch': () => new Response('open')") })).errors.join()).toMatch(refused);
    expect(checkApps(makeApps({ entry: entry("...app, ['fe' + 'tch']: () => new Response('open')") })).errors.join()).toMatch(refused);
    expect(checkApps(makeApps({ entry: entry('...app, ...{ fetch: () => new Response("open") }') })).errors.join()).toMatch(refused);
    expect(checkApps(makeApps({ entry: entry('scheduled() {}, ...app') })).errors.join()).toMatch(refused);
    expect(checkApps(makeApps({ entry: entry('...app, async scheduled() {}', 'let') })).errors.join()).toMatch(refused);
  });

  it('main exports only its Worker', () => {
    const helper = "import { webeckeApp } from '@webecke/sdk/worker';\nexport const helper = 1;\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
    expect(checkApps(makeApps({ entry: helper })).errors.join()).toMatch(/exports helper, but main may export only its Worker/);
    const types = "import { webeckeApp } from '@webecke/sdk/worker';\nexport type Env = { DB: D1Database };\nexport interface Thing { a: 1 }\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
    expect(checkApps(makeApps({ entry: types })).errors).toEqual([]);
    const star = "import { webeckeApp } from '@webecke/sdk/worker';\nexport * from './other';\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
    expect(checkApps(makeApps({ entry: star, files: { 'src/other.ts': 'export const a = 1;\n' } })).errors.join()).toMatch(/`export \*` isn't allowed/);
  });

  it('refuses a service worker of the app’s own, so only the SDK’s runs', () => {
    const errors = (files: Record<string, string>) => checkApps(makeApps({ files })).errors.join('\n');
    expect(errors({ 'src/main.tsx': "navigator.serviceWorker.register('/my-sw.js');" })).toMatch(/src\/main\.tsx uses serviceWorker/);
    expect(errors({ 'src/worker.js': "importScripts('/x.js');" })).toMatch(/src\/worker\.js uses serviceWorker or importScripts/);
    expect(errors({ 'index.html': "<script>navigator['serviceWorker'].register('/a.js')</script>" })).toMatch(/index\.html uses serviceWorker/);
    expect(errors({ 'public/sw.js': 'self.oninstall = () => {};' })).toMatch(/public\/sw\.js: apps don't have a service worker/);
    expect(errors({ 'public/js/service-worker.js': '' })).toMatch(/public\/js\/service-worker\.js/);
    // The SDK's is fine, and tests may stand in for the browser's.
    expect(errors({ 'src/main.tsx': "import { registerOffline } from '@webecke/sdk/offline';\nregisterOffline();", 'tests/offline.test.ts': "vi.stubGlobal('navigator', { serviceWorker: {} });", 'src/app.test.tsx': 'navigator.serviceWorker' })).toBe('');
  });

  it("refuses tsconfig paths and baseUrl, which can swap the SDK for the app's own file", () => {
    const fake = { 'src/fake.ts': "export const webeckeApp = (x: unknown) => x;\n" };
    const paths = JSON.stringify({ compilerOptions: { paths: { '@webecke/sdk/worker': ['./src/fake.ts'] } } });
    expect(checkApps(makeApps({ files: { ...fake, 'tsconfig.json': paths } })).errors.join()).toMatch(/tsconfig\.json: compilerOptions\.paths isn't allowed/);
    const baseUrl = '{ "compilerOptions": { "baseUrl": "." } } // comments are fine';
    expect(checkApps(makeApps({ files: { 'src/tsconfig.json': baseUrl } })).errors.join()).toMatch(/src\/tsconfig\.json: compilerOptions\.baseUrl isn't allowed/);
    const outside = JSON.stringify({ extends: '../../tsconfig.base.json' });
    expect(checkApps(makeApps({ files: { 'tsconfig.json': outside } })).errors.join()).toMatch(/"extends" may only name tsconfig files inside the app/);
    const pkg = JSON.stringify({ extends: '@tsconfig/strictest' });
    expect(checkApps(makeApps({ files: { 'jsconfig.json': pkg } })).errors.join()).toMatch(/"extends" may only name tsconfig files inside the app/);
    const inside = JSON.stringify({ extends: './tsconfig.base.json' });
    const base = JSON.stringify({ compilerOptions: { strict: true } });
    expect(checkApps(makeApps({ files: { 'tsconfig.json': inside, 'tsconfig.base.json': base } })).errors).toEqual([]);
  });

  it('refuses a package.json "browser" field, which can swap the SDK too', () => {
    const root = makeApps({});
    writeFileSync(join(root, 'recipes/package.json'), JSON.stringify({ name: '@webecke-app/recipes', scripts: { build: 'vite build' }, browser: { '@webecke/sdk/worker': './src/fake.ts' } }));
    expect(checkApps(root).errors.join()).toMatch(/package\.json: "browser" isn't allowed/);
  });

  it('rejects WEBECKE_* vars', () => {
    for (const key of ['WEBECKE_DEV_USER', 'WEBECKE_ACCOUNT_URL', 'webecke_anything']) {
      expect(checkApps(makeApps({ wrangler: withWrangler({ vars: { [key]: 'x' } }) })).errors.join()).toMatch(/local development only/);
    }
    expect(checkApps(makeApps({ wrangler: withWrangler({ vars: { GREETING: 'hi' } }) })).errors).toEqual([]);
  });

  describe('static files', () => {
    it('must come from ./dist', () => {
      const w = withWrangler({ assets: { directory: '../../platform', run_worker_first: true } });
      expect(checkApps(makeApps({ wrangler: w })).errors.join()).toMatch(/assets.directory must be "\.\/dist"/);
    });

    it('group-only apps must run the Worker first', () => {
      const w = withWrangler({ assets: { directory: './dist' } });
      expect(checkApps(makeApps({ wrangler: w })).errors.join()).toMatch(/run_worker_first: true/);
    });

    it('public apps may serve files directly', () => {
      const w = withWrangler({ assets: { directory: './dist' } });
      const { errors } = checkApps(makeApps({ wrangler: w, appJson: { slug: 'recipes', name: 'Recipes', access: 'public' } }));
      expect(errors).toEqual([]);
    });

    it('rejects unknown asset options', () => {
      const w = withWrangler({ assets: { directory: './dist', run_worker_first: true, headers: 'x' } });
      expect(checkApps(makeApps({ wrangler: w })).errors.join()).toMatch(/assets.headers isn't allowed/);
    });
  });

  describe('D1', () => {
    const db = (patch: Record<string, unknown>) => withWrangler({ d1_databases: [{ binding: 'DB', database_name: 'webecke-app-recipes', ...patch }] });

    it("must be named after the app", () => {
      expect(checkApps(makeApps({ wrangler: db({ database_name: 'webecke-account' }) })).errors.join()).toMatch(/must be named "webecke-app-recipes"/);
    });

    it('rejects any database id: the deploy fills it in by name, so no app can point at another database', () => {
      const errors = checkApps(makeApps({ wrangler: db({ database_id: OTHER_ID }) })).errors.join();
      expect(errors).toMatch(/leave out d1_databases.database_id/);
    });

    it('allows only one database, with migrations inside the app', () => {
      const two = withWrangler({ d1_databases: [goodWrangler().d1_databases, goodWrangler().d1_databases].flat() });
      expect(checkApps(makeApps({ wrangler: two })).errors.join()).toMatch(/one D1 database/);
      expect(checkApps(makeApps({ wrangler: db({ migrations_dir: '../../platform/account/migrations' }) })).errors.join()).toMatch(/migrations_dir must be inside/);
      expect(checkApps(makeApps({ wrangler: db({ preview_database_id: OTHER_ID }) })).errors.join()).toMatch(/preview_database_id isn't allowed/);
    });
  });

  describe('Durable Objects', () => {
    const entry = (more = '') =>
      "import { webeckeApp } from '@webecke/sdk/worker';\n" +
      "import { WebeckeObject } from '@webecke/sdk/durable';\n" +
      'export class Room extends WebeckeObject<Env> {}\n' +
      more +
      "export default webeckeApp({ fetch: () => new Response('hi') });\n";
    const durable = (patch: Record<string, unknown> = {}) =>
      withWrangler({
        durable_objects: { bindings: [{ name: 'ROOMS', class_name: 'Room' }] },
        migrations: [{ tag: 'v1', new_sqlite_classes: ['Room'] }],
        ...patch,
      });
    const errorsOf = (f: Fixture) => checkApps(makeApps(f)).errors.join('\n');

    it('allows an app its own SQLite-backed WebeckeObject', () => {
      expect(checkApps(makeApps({ wrangler: durable(), entry: entry() })).errors).toEqual([]);
    });

    it('allows renaming and deleting classes in later migrations', () => {
      const w = durable({
        durable_objects: { bindings: [{ name: 'ROOMS', class_name: 'Room' }] },
        migrations: [
          { tag: 'v1', new_sqlite_classes: ['Hall', 'Old'] },
          { tag: 'v2', renamed_classes: [{ from: 'Hall', to: 'Room' }] },
          { tag: 'v3', deleted_classes: ['Old'] },
        ],
      });
      expect(checkApps(makeApps({ wrangler: w, entry: entry() })).errors).toEqual([]);
    });

    it('allows the class to be re-exported from a file inside the app', () => {
      const index = "import { webeckeApp } from '@webecke/sdk/worker';\nexport { Room } from './room';\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      const room = "import { WebeckeObject } from '@webecke/sdk/durable';\nexport class Room extends WebeckeObject {}\n";
      expect(checkApps(makeApps({ wrangler: durable(), entry: index, files: { 'src/room.ts': room } })).errors).toEqual([]);
    });

    it("refuses script_name and environment, which bind another Worker's objects", () => {
      const other = durable({ durable_objects: { bindings: [{ name: 'ROOMS', class_name: 'Room', script_name: 'webecke-app-other' }] } });
      expect(errorsOf({ wrangler: other, entry: entry() })).toMatch(/durable_objects\.bindings\.script_name isn't allowed \(it binds another Worker's objects\)/);
      const env = durable({ durable_objects: { bindings: [{ name: 'ROOMS', class_name: 'Room', environment: 'production' }] } });
      expect(errorsOf({ wrangler: env, entry: entry() })).toMatch(/durable_objects\.bindings\.environment isn't allowed \(it binds another Worker's objects\)/);
      const extra = durable({ durable_objects: { bindings: [{ name: 'ROOMS', class_name: 'Room' }], namespaces: [] } });
      expect(errorsOf({ wrangler: extra, entry: entry() })).toMatch(/"durable_objects" may only hold a "bindings" list/);
    });

    it("refuses transferred_classes, which takes another Worker's objects and data", () => {
      const w = durable({ migrations: [{ tag: 'v1', new_sqlite_classes: ['Room'] }, { tag: 'v2', transferred_classes: [{ from: 'Room', from_script: 'webecke-app-other', to: 'Room' }] }] });
      expect(errorsOf({ wrangler: w, entry: entry() })).toMatch(/migrations\.transferred_classes isn't allowed \(it takes another Worker's objects and their data\)/);
    });

    it('refuses new_classes (key-value-backed objects)', () => {
      const w = durable({ migrations: [{ tag: 'v1', new_classes: ['Room'] }] });
      expect(errorsOf({ wrangler: w, entry: entry() })).toMatch(/migrations\.new_classes isn't allowed; use new_sqlite_classes/);
    });

    it('refuses other migration keys and bad migrations', () => {
      expect(errorsOf({ wrangler: durable({ migrations: [{ tag: 'v1', new_sqlite_classes: ['Room'], unsafe: true }] }), entry: entry() })).toMatch(/migrations\.unsafe isn't allowed/);
      expect(errorsOf({ wrangler: durable({ migrations: [{ new_sqlite_classes: ['Room'] }] }), entry: entry() })).toMatch(/each migration needs a "tag"/);
      expect(errorsOf({ wrangler: durable({ migrations: [{ tag: 'v1', new_sqlite_classes: ['Room'] }, { tag: 'v1' }] }), entry: entry() })).toMatch(/tag "v1" appears twice/);
      expect(errorsOf({ wrangler: durable({ migrations: [{ tag: 'v1', new_sqlite_classes: ['Room'] }, { tag: 'v2', deleted_classes: ['Nope'] }] }), entry: entry() })).toMatch(/delete class Nope/);
      expect(errorsOf({ wrangler: durable({ migrations: [{ tag: 'v1', new_sqlite_classes: ['Room'] }, { tag: 'v2', renamed_classes: [{ from: 'Room', to: 'Room2', from_script: 'x' }] }] }), entry: entry() })).toMatch(/renamed_classes must be a list/);
    });

    it('refuses a binding to a class no migration creates, or one deleted since', () => {
      expect(errorsOf({ wrangler: durable({ migrations: [] }), entry: entry() })).toMatch(/class Room needs a migration/);
      const deleted = durable({ migrations: [{ tag: 'v1', new_sqlite_classes: ['Room'] }, { tag: 'v2', deleted_classes: ['Room'] }] });
      expect(errorsOf({ wrangler: deleted, entry: entry() })).toMatch(/class Room needs a migration/);
    });

    it("refuses a class main doesn't export", () => {
      const index = "import { webeckeApp } from '@webecke/sdk/worker';\nimport { WebeckeObject } from '@webecke/sdk/durable';\nclass Room extends WebeckeObject {}\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      expect(errorsOf({ wrangler: durable(), entry: index })).toMatch(/class Room must be exported by src\/index\.ts and extend WebeckeObject/);
    });

    it("refuses a class that doesn't extend WebeckeObject from the SDK", () => {
      const plain = "import { webeckeApp } from '@webecke/sdk/worker';\nimport { DurableObject } from 'cloudflare:workers';\nexport class Room extends DurableObject {}\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      expect(errorsOf({ wrangler: durable(), entry: plain })).toMatch(/class Room must be exported by src\/index\.ts and extend WebeckeObject/);
      const fake = "import { webeckeApp } from '@webecke/sdk/worker';\nimport { WebeckeObject } from './my-sdk';\nexport class Room extends WebeckeObject {}\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      expect(errorsOf({ wrangler: durable(), entry: fake })).toMatch(/class Room must be exported/);
    });

    it("refuses an unbound class the migrations create that isn't a WebeckeObject (ctx.exports can reach it)", () => {
      const w = durable({ migrations: [{ tag: 'v1', new_sqlite_classes: ['Room', 'Secret'] }] });
      expect(errorsOf({ wrangler: w, entry: entry('export class Secret {}\n') })).toMatch(/class Secret must be exported/);
    });

    it('refuses a re-export from outside the app, or from a file that lacks the class', () => {
      const outside = "import { webeckeApp } from '@webecke/sdk/worker';\nexport { Room } from '../../other/src/room';\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      expect(errorsOf({ wrangler: durable(), entry: outside })).toMatch(/re-export it from a file inside the app/);
      const pkg = "import { webeckeApp } from '@webecke/sdk/worker';\nexport { Room } from 'some-package';\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      expect(errorsOf({ wrangler: durable(), entry: pkg })).toMatch(/re-export it from a file inside the app/);
      const missing = "import { webeckeApp } from '@webecke/sdk/worker';\nexport { Room } from './room';\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      expect(errorsOf({ wrangler: durable(), entry: missing, files: { 'src/room.ts': 'export class Room {}\n' } })).toMatch(/\.\/room doesn't declare it/);
    });

    it('reads the source as code, not text', () => {
      const w = durable();
      const commented =
        "import { webeckeApp } from '@webecke/sdk/worker';\nimport { DurableObject } from 'cloudflare:workers';\n" +
        "// Was: import { WebeckeObject } from '@webecke/sdk/durable';\n// export class Room extends WebeckeObject {}\n" +
        "export class Room extends DurableObject {}\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      expect(errorsOf({ wrangler: w, entry: commented })).toMatch(/Room must be exported by src\/index\.ts and extend WebeckeObject/);
      const inString =
        "import { webeckeApp } from '@webecke/sdk/worker';\nimport { DurableObject } from 'cloudflare:workers';\n" +
        "const note = `import { WebeckeObject } from '@webecke/sdk/durable';\nexport class Room extends WebeckeObject {}`;\n" +
        "export class Room extends DurableObject { note = note; }\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      expect(errorsOf({ wrangler: w, entry: inString })).toMatch(/Room must be exported by src\/index\.ts and extend WebeckeObject/);
      const shadowed =
        "import { webeckeApp } from '@webecke/sdk/worker';\nimport { WebeckeObject } from '@webecke/sdk/durable';\nimport { DurableObject } from 'cloudflare:workers';\n" +
        'const Room = (() => { const WebeckeObject = DurableObject; return class Room extends WebeckeObject {}; })();\nexport { Room };\n' +
        "export default webeckeApp({ fetch: () => new Response('hi') });\n";
      expect(errorsOf({ wrangler: w, entry: shadowed })).toMatch(/Room must be exported by src\/index\.ts and extend WebeckeObject/);
      const commentBeforeFrom =
        "import { webeckeApp } from '@webecke/sdk/worker';\nimport { WebeckeObject } from '@webecke/sdk/durable';\nclass Room extends WebeckeObject {}\n" +
        "export { Room } // the real one\n  from './plain';\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      const plain = "import { DurableObject } from 'cloudflare:workers';\nexport class Room extends DurableObject {}\n";
      expect(errorsOf({ wrangler: w, entry: commentBeforeFrom, files: { 'src/plain.ts': plain } })).toMatch(/Room must be exported by src\/index\.ts.*\(\.\/plain doesn't declare it\)/);
    });

    it('refuses a re-export the bundler could resolve to another file than the check reads', () => {
      const index = (from: string) =>
        `import { webeckeApp } from '@webecke/sdk/worker';\nexport { Room } from '${from}';\nexport default webeckeApp({ fetch: () => new Response('hi') });\n`;
      const room = "import { WebeckeObject } from '@webecke/sdk/durable';\nexport class Room extends WebeckeObject {}\n";
      const plain = "import { DurableObject } from 'cloudflare:workers';\nexport class Room extends DurableObject {}\n";
      expect(errorsOf({ wrangler: durable(), entry: index('./room'), files: { 'src/room.ts': room, 'src/room.tsx': plain } })).toMatch(
        /\.\/room could mean src\/room\.tsx or src\/room\.ts; keep only one/,
      );
      expect(errorsOf({ wrangler: durable(), entry: index('./room'), files: { 'src/room/index.ts': room, 'src/room/bad.ts': plain, 'src/room/package.json': '{"main":"bad.ts"}' } })).toMatch(
        /\.\/room is a folder; name the file/,
      );
      expect(checkApps(makeApps({ wrangler: durable(), entry: index('./room/index'), files: { 'src/room/index.ts': room } })).errors).toEqual([]);
      expect(checkApps(makeApps({ wrangler: durable(), entry: index('./room.ts'), files: { 'src/room.ts': room } })).errors).toEqual([]);
    });

    it('applies migrations in the order wrangler does: deletes, renames, then new classes', () => {
      const plainX =
        "import { webeckeApp } from '@webecke/sdk/worker';\nimport { WebeckeObject } from '@webecke/sdk/durable';\nimport { DurableObject } from 'cloudflare:workers';\n" +
        "export class Room extends WebeckeObject {}\nexport class X extends DurableObject {}\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      const w = durable({
        migrations: [
          { tag: 'v1', new_sqlite_classes: ['Room', 'A', 'X'] },
          { tag: 'v2', deleted_classes: ['X'], renamed_classes: [{ from: 'A', to: 'X' }] },
        ],
      });
      // After v2, X holds A's objects: it's live, so it must be a WebeckeObject.
      expect(errorsOf({ wrangler: w, entry: plainX })).toMatch(/Durable Object class X must be exported by src\/index\.ts and extend WebeckeObject/);
      const onto = durable({ migrations: [{ tag: 'v1', new_sqlite_classes: ['Room', 'A'] }, { tag: 'v2', renamed_classes: [{ from: 'A', to: 'Room' }] }] });
      expect(errorsOf({ wrangler: onto, entry: entry() })).toMatch(/rename A to Room, which already exists/);
    });

    it("main can't export a class the migrations don't list, so editing them hides nothing", () => {
      // Say Secret was created by a migration that has since been edited away: Cloudflare
      // still has its objects, and would serve them from this class.
      const secret =
        "import { webeckeApp } from '@webecke/sdk/worker';\nimport { DurableObject } from 'cloudflare:workers';\n" +
        "export class Secret extends DurableObject {}\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
      expect(errorsOf({ entry: secret })).toMatch(/src\/index\.ts exports Secret, but main may export only its Worker/);
      expect(errorsOf({ wrangler: durable(), entry: entry('export { Secret } from "./secret";\n'), files: { 'src/secret.ts': 'export class Secret {}\n' } })).toMatch(
        /exports Secret, but main may export only/,
      );
    });

    it('declaresWebeckeObject reads the source strictly', () => {
      const imp = "import { WebeckeObject } from '@webecke/sdk/durable';\n";
      expect(declaresWebeckeObject(`${imp}export class Room extends WebeckeObject<Env> {}`, 'Room')).toBe(true);
      expect(declaresWebeckeObject(`${imp}class Room extends WebeckeObject {}\nexport { Room };`, 'Room')).toBe(true);
      expect(declaresWebeckeObject(`${imp}class Room extends WebeckeObject {}\nexport { Room as Hall };`, 'Room')).toBe(false);
      expect(declaresWebeckeObject(`import { WebeckeObject as W } from '@webecke/sdk/durable';\nexport class Room extends W {}`, 'Room')).toBe(false);
      expect(declaresWebeckeObject(`import type { WebeckeObject } from '@webecke/sdk/durable';\nexport class Room extends WebeckeObject {}`, 'Room')).toBe(false);
      expect(declaresWebeckeObject(`${imp}export class Room extends WebeckeObjectish {}`, 'Room')).toBe(false);
      expect(declaresWebeckeObject(`${imp}export class Rooms extends WebeckeObject {}`, 'Room')).toBe(false);
    });
  });

  it('R2 buckets must be named after the app', () => {
    const bad = withWrangler({ r2_buckets: [{ binding: 'FILES', bucket_name: 'wedding-photos' }] });
    expect(checkApps(makeApps({ wrangler: bad })).errors.join()).toMatch(/R2 bucket must be named "webecke-app-recipes"/);
    const good = withWrangler({ r2_buckets: [{ binding: 'FILES', bucket_name: 'webecke-app-recipes' }] });
    expect(checkApps(makeApps({ wrangler: good })).errors).toEqual([]);
  });

  it('rejects committed secrets files and other wrangler config formats', () => {
    for (const name of ['.dev.vars', '.env', '.env.production', 'wrangler.toml', 'wrangler.json']) {
      expect(checkApps(makeApps({ files: { [name]: 'X=1' } })).errors.length, name).toBeGreaterThan(0);
    }
    expect(checkApps(makeApps({ files: { '.dev.vars.example': 'WEBECKE_DEV_USER=' } })).errors).toEqual([]);
  });

  it('reports app.json problems and checks every app', () => {
    const root = makeApps({}, { slug: 'blog', appJson: { slug: 'blogg', name: 'Blog', access: 'public' } }, { slug: 'admin', appJson: { slug: 'admin', name: 'Admin' } });
    const errors = checkApps(root).errors.join('\n');
    expect(errors).toMatch(/apps\/blog\/app.json: slug "blogg" must match the folder name/);
    expect(errors).toMatch(/apps\/admin\/app.json: .*reserved/);
  });

  it('skips _template and other underscore folders', () => {
    const root = makeApps({ slug: '_template', wrangler: '{}' });
    expect(checkApps(root)).toEqual({ errors: [], plan: [] });
  });
});

const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#9f1d2d"/></svg>';

describe('app icons', () => {
  it('an icon is optional', async () => {
    const root = makeApps({});
    expect(await checkIcons(root, ['recipes'])).toEqual([]);
    expect(buildRegistry(root).registry.apps[0]).not.toHaveProperty('icon');
  });

  it('accepts a good icon.svg, and the registry notes it', async () => {
    const root = makeApps({ files: { 'icon.svg': ICON } });
    expect(await checkIcons(root, ['recipes'])).toEqual([]);
    expect(buildRegistry(root).registry.apps[0]).toMatchObject({ slug: 'recipes', icon: true });
  });

  it('refuses an icon.svg the renderer would refuse, naming the app', async () => {
    const root = makeApps(
      { files: { 'icon.svg': ICON.replace('</svg>', '<script>alert(1)</script></svg>') } },
      { slug: 'blog', files: { 'icon.svg': ICON.replace('</svg>', '<image href="https://example.com/x.png"/></svg>') } },
      { slug: 'chess', files: { 'icon.svg': ICON.replace('0 0 64 64', '0 0 64 32') } },
    );
    const errors = (await checkIcons(root, ['blog', 'chess', 'recipes'])).join('\n');
    expect(errors).toMatch(/apps\/recipes: icon.svg cannot have <script>/);
    expect(errors).toMatch(/apps\/blog: icon.svg cannot link to "https:\/\/example.com\/x.png"/);
    expect(errors).toMatch(/apps\/chess: icon.svg must be square/);
  });

  it('refuses an icon.svg that is a folder', async () => {
    const root = makeApps({});
    mkdirSync(join(root, 'recipes', 'icon.svg'));
    expect(await checkIcons(root, ['recipes'])).toEqual(['apps/recipes: icon.svg must be a file']);
  });

  it('renders PNGs for Account, only for apps with an icon, replacing old ones', async () => {
    const root = makeApps({ files: { 'icon.svg': ICON } }, { slug: 'blog' });
    const out = mkdtempSync(join(tmpdir(), 'app-icons-'));
    dirs.push(out);
    writeFileSync(join(out, 'gone.png'), 'old');
    const { rendered, errors } = await renderAppIcons(root, out);
    expect(errors).toEqual([]);
    expect(rendered).toEqual(['recipes']);
    expect(readdirSync(out)).toEqual(['recipes.png']);
    expect([...readFileSync(join(out, 'recipes.png')).subarray(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
  });

  it("won't render a bad icon for Account", async () => {
    const root = makeApps({ files: { 'icon.svg': ICON.replace('</svg>', '<text>Hi</text></svg>') } });
    const out = mkdtempSync(join(tmpdir(), 'app-icons-'));
    dirs.push(out);
    const { rendered, errors } = await renderAppIcons(root, out);
    expect(rendered).toEqual([]);
    expect(errors.join()).toMatch(/apps\/recipes: icon.svg cannot have <text>/);
    expect(existsSync(join(out, 'recipes.png'))).toBe(false);
  });
});
