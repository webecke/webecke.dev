import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkApps, type D1Database } from '../check-apps';

const DB_ID = '11111111-2222-3333-4444-555555555555';
const OTHER_ID = 'eea558a9-bfd6-4eee-82d5-7bfd901bf6ef';
const D1: D1Database[] = [
  { uuid: DB_ID, name: 'webecke-app-recipes' },
  { uuid: OTHER_ID, name: 'webecke-account' },
];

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
    d1_databases: [{ binding: 'DB', database_name: `webecke-app-${slug}`, database_id: DB_ID, migrations_dir: 'migrations' }],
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
    for (const [name, text] of Object.entries(app.files ?? {})) writeFileSync(join(dir, name), text);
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
    const { errors, plan } = checkApps(makeApps({}), D1);
    expect(errors).toEqual([]);
    expect(plan).toEqual([{ slug: 'recipes', migrate: true, build: true, assets: true }]);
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
    expect(checkApps(root, D1).errors.join()).toMatch(/src\/env.txt is a symlink/);
    const root2 = makeApps({});
    symlinkSync('../../platform/account', join(root2, 'recipes/dist'));
    expect(checkApps(root2, D1).errors.join()).toMatch(/dist is a symlink/);
  });

  it('keeps main and migrations out of dist/, which the build replaces', () => {
    expect(checkApps(makeApps({ wrangler: withWrangler({ main: 'dist/worker.js' }) })).errors.join()).toMatch(/not in dist/);
    const db = withWrangler({ d1_databases: [{ binding: 'DB', database_name: 'webecke-app-recipes', database_id: DB_ID, migrations_dir: './dist/m' }] });
    expect(checkApps(makeApps({ wrangler: db })).errors.join()).toMatch(/migrations_dir must be inside the app folder \(and not in dist/);
  });

  it('needs a build script when the app serves static files', () => {
    const root = makeApps({});
    writeFileSync(join(root, 'recipes/package.json'), JSON.stringify({ name: '@webecke-app/recipes' }));
    expect(checkApps(root, D1).errors.join()).toMatch(/needs a "build" script/);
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
    ['durable_objects', { bindings: [{ name: 'X', class_name: 'X', script_name: 'webecke-gate' }] }],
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
    expect(checkApps(makeApps({ entry: generic }), D1).errors).toEqual([]);
    const local = "const webeckeApp = (x: unknown) => x;\nexport default webeckeApp({ fetch: () => new Response('hi') });\n";
    expect(checkApps(makeApps({ entry: local }), D1).errors.join()).toMatch(/webeckeApp/);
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
      const { errors } = checkApps(makeApps({ wrangler: w, appJson: { slug: 'recipes', name: 'Recipes', access: 'public' } }), D1);
      expect(errors).toEqual([]);
    });

    it('rejects unknown asset options', () => {
      const w = withWrangler({ assets: { directory: './dist', run_worker_first: true, headers: 'x' } });
      expect(checkApps(makeApps({ wrangler: w })).errors.join()).toMatch(/assets.headers isn't allowed/);
    });
  });

  describe('D1', () => {
    const db = (patch: Record<string, unknown>) => withWrangler({ d1_databases: [{ binding: 'DB', database_name: 'webecke-app-recipes', database_id: DB_ID, ...patch }] });

    it("must be named after the app", () => {
      expect(checkApps(makeApps({ wrangler: db({ database_name: 'webecke-account' }) })).errors.join()).toMatch(/must be named "webecke-app-recipes"/);
    });

    it("rejects another database's id, even under the right name", () => {
      const errors = checkApps(makeApps({ wrangler: db({ database_id: OTHER_ID }) }), D1).errors.join();
      expect(errors).toMatch(/belongs to "webecke-account"/);
    });

    it("rejects an id Cloudflare doesn't have", () => {
      const errors = checkApps(makeApps({ wrangler: db({ database_id: 'nope' }) }), D1).errors.join();
      expect(errors).toMatch(/doesn't exist in Cloudflare/);
    });

    it('only checks ids when given the list (pull requests have no Cloudflare access)', () => {
      expect(checkApps(makeApps({ wrangler: db({ database_id: OTHER_ID }) })).errors).toEqual([]);
    });

    it('allows only one database, with migrations inside the app', () => {
      const two = withWrangler({ d1_databases: [goodWrangler().d1_databases, goodWrangler().d1_databases].flat() });
      expect(checkApps(makeApps({ wrangler: two }), D1).errors.join()).toMatch(/one D1 database/);
      expect(checkApps(makeApps({ wrangler: db({ migrations_dir: '../../platform/account/migrations' }) })).errors.join()).toMatch(/migrations_dir must be inside/);
      expect(checkApps(makeApps({ wrangler: db({ preview_database_id: OTHER_ID }) })).errors.join()).toMatch(/preview_database_id isn't allowed/);
    });
  });

  it('R2 buckets must be named after the app', () => {
    const bad = withWrangler({ r2_buckets: [{ binding: 'FILES', bucket_name: 'wedding-photos' }] });
    expect(checkApps(makeApps({ wrangler: bad })).errors.join()).toMatch(/R2 bucket must be named "webecke-app-recipes"/);
    const good = withWrangler({ r2_buckets: [{ binding: 'FILES', bucket_name: 'webecke-app-recipes' }] });
    expect(checkApps(makeApps({ wrangler: good }), D1).errors).toEqual([]);
  });

  it('rejects committed secrets files and other wrangler config formats', () => {
    for (const name of ['.dev.vars', '.env', '.env.production', 'wrangler.toml', 'wrangler.json']) {
      expect(checkApps(makeApps({ files: { [name]: 'X=1' } }), D1).errors.length, name).toBeGreaterThan(0);
    }
    expect(checkApps(makeApps({ files: { '.dev.vars.example': 'WEBECKE_DEV_USER=' } }), D1).errors).toEqual([]);
  });

  it('reports app.json problems and checks every app', () => {
    const root = makeApps({}, { slug: 'blog', appJson: { slug: 'blogg', name: 'Blog', access: 'public' } }, { slug: 'admin', appJson: { slug: 'admin', name: 'Admin' } });
    const errors = checkApps(root, D1).errors.join('\n');
    expect(errors).toMatch(/apps\/blog\/app.json: slug "blogg" must match the folder name/);
    expect(errors).toMatch(/apps\/admin\/app.json: .*reserved/);
  });

  it('skips _template and other underscore folders', () => {
    const root = makeApps({ slug: '_template', wrangler: '{}' });
    expect(checkApps(root)).toEqual({ errors: [], plan: [] });
  });
});
