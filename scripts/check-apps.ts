/**
 * Checks every app under apps/ before anything deploys: its app.json, and that its
 * wrangler config can't reach past its own app (another app's Worker or data, the
 * gate, Account, a public URL). Every database lives in one Cloudflare account, so
 * this check, not Cloudflare, is what keeps apps apart. See "Deploy" and "Security
 * rules" in docs/platform-spec.md.
 *
 * The rules are an allow-list: a config key that isn't listed here fails, so a new
 * kind of wrangler binding can't slip through. To allow one, add it here with a rule
 * and a test.
 *
 *   npx tsx scripts/check-apps.ts                       # check (needs no Cloudflare access)
 *   npx tsx scripts/check-apps.ts --plan plan.json      # also write the deploy plan
 *
 * The Worker's source is parsed (app-source.ts), not matched as text: main must export
 * webeckeApp() as its default, and nothing else but its Durable Object classes. No
 * tsconfig paths/baseUrl or package.json "browser" field may swap the SDK for another
 * file when the app is bundled.
 *
 * Durable Objects: an app binds only its own classes, each a WebeckeObject from
 * @webecke/sdk/durable (which deletes unused objects), and its migrations can't take
 * another Worker's objects (checkDurableObjects).
 *
 * It also checks each app's icon.svg, if it has one (checkIcons).
 *
 * Apps never give a database id; scripts/app-databases.ts fills it in at deploy time.
 */
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseTree, printParseErrorCode, type Node, type ParseError } from 'jsonc-parser';
import { ICON_FILE, checkIcon } from '@webecke/ui/icons';
import { declaresWebeckeObject, exportsWebeckeApp, namedExports, readSource, resolveImport } from './app-source';
import { buildRegistry } from './gen-registry';

export interface AppPlan {
  slug: string;
  /** Has a D1 database whose migrations the deploy applies first. */
  migrate: boolean;
  /** Has a build step (package.json "build"), run without Cloudflare access. */
  build: boolean;
  /** Serves static files from dist/. */
  assets: boolean;
  /**
   * Sends notifications ("notify": true in app.json): the deploy writes its WEBECKE_NOTIFY
   * binding (scripts/app-notify.ts), since apps can't declare service bindings.
   */
  notify: boolean;
}

export interface CheckResult {
  errors: string[];
  plan: AppPlan[];
}

export const workerName = (slug: string) => `webecke-app-${slug}`;

/** Top-level wrangler keys an app may use. Anything else fails the check. */
const ALLOWED_KEYS = new Set([
  '$schema',
  'name',
  'main',
  'compatibility_date',
  'compatibility_flags',
  'workers_dev',
  'preview_urls',
  'assets',
  'vars',
  'd1_databases',
  'r2_buckets',
  'triggers',
  'durable_objects',
  'migrations',
  'observability',
  'limits',
  'minify',
]);

const ASSET_KEYS = new Set(['directory', 'binding', 'run_worker_first', 'not_found_handling', 'html_handling']);
// No database_id: the deploy creates the database and writes its id in, looked up by
// name (scripts/app-databases.ts), so an app can't point at another app's data.
const D1_KEYS = new Set(['binding', 'database_name', 'migrations_dir']);
const R2_KEYS = new Set(['binding', 'bucket_name']);
// Durable Objects: no script_name or environment, which bind another Worker's objects.
const DO_BINDING_KEYS = new Set(['name', 'class_name']);
// No transferred_classes (its from_script pulls in another Worker's objects and data) and
// no new_classes (key-value-backed objects; apps use SQLite-backed ones).
const DO_MIGRATION_KEYS = new Set(['tag', 'new_sqlite_classes', 'renamed_classes', 'deleted_classes']);
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
/** Files that hold secrets or change where wrangler deploys; never committed in an app. */
const FORBIDDEN_FILES = ['.dev.vars', '.env', 'wrangler.toml', 'wrangler.json'];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** True if `path` (relative to the app folder) stays inside it, and outside dist/ (build output). */
function inside(path: string): boolean {
  if (isAbsolute(path)) return false;
  const n = normalize(path);
  if (n === '..' || n.startsWith(`..${sep}`)) return false;
  return n !== 'dist' && !n.startsWith(`dist${sep}`);
}

/** Symlinks anywhere in the app (outside node_modules and dist), which could point outside it. */
function symlinks(dir: string, rel = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const path = rel ? `${rel}/${entry.name}` : entry.name;
    if (!rel && (entry.name === 'node_modules' || entry.name === 'dist') && !lstatSync(join(dir, path)).isSymbolicLink()) continue;
    if (entry.isSymbolicLink()) found.push(path);
    else if (entry.isDirectory()) found.push(...symlinks(dir, path));
  }
  return found;
}

/** Keys JavaScript treats specially, and keys given twice: both can hide settings from a check. */
function trickyKeys(node: Node | undefined, path = ''): string[] {
  if (!node) return [];
  const found: string[] = [];
  if (node.type === 'object') {
    const seen = new Set<string>();
    for (const prop of node.children ?? []) {
      const key = String(prop.children?.[0]?.value);
      const at = path ? `${path}.${key}` : key;
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') found.push(`"${at}" isn't allowed`);
      else if (seen.has(key)) found.push(`"${at}" appears twice`);
      seen.add(key);
      found.push(...trickyKeys(prop.children?.[1], at));
    }
  } else if (node.type === 'array') {
    (node.children ?? []).forEach((child, i) => found.push(...trickyKeys(child, `${path}[${i}]`)));
  }
  return found;
}

/** Files in the app (outside node_modules and dist), as paths relative to it. */
function appFiles(dir: string, rel = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const path = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.name === 'node_modules' || (!rel && entry.name === 'dist')) continue;
    if (entry.isDirectory()) found.push(...appFiles(dir, path));
    else if (entry.isFile()) found.push(path);
  }
  return found;
}

const SOURCE = /\.(?:[cm]?[jt]sx?|html?)$/i;
const TEST = /(?:^|\/)(?:tests?|__tests__)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/i;

/**
 * Apps don't write their own service worker: one could keep /api/ answers, or another
 * person's pages, on a shared phone. The SDK's (`webeckeOffline()` and `registerOffline()`)
 * never does, and it's the only one. So nothing in the app's code (tests aside) may touch
 * `serviceWorker` or `importScripts`, and there's no `sw.js` or `service-worker.js` in
 * `public/` (which the build would copy into dist/).
 */
function checkServiceWorkers(appDir: string, fail: (msg: string) => void): void {
  for (const file of appFiles(appDir)) {
    if (/^public\/(?:.*\/)?(?:sw|service-?worker)\.[cm]?[jt]s$/i.test(file)) {
      fail(`${file}: apps don't have a service worker of their own; use webeckeOffline() and registerOffline() from @webecke/sdk`);
      continue;
    }
    if (!SOURCE.test(file) || TEST.test(file)) continue;
    const text = readFileSync(join(appDir, file), 'utf8');
    if (/\bserviceWorker\b|\bimportScripts\b/.test(text)) {
      fail(`${file} uses serviceWorker or importScripts: apps don't run a service worker of their own; use webeckeOffline() and registerOffline() from @webecke/sdk`);
    }
  }
}

/**
 * tsconfig/jsconfig files the bundler reads: no paths or baseUrl, which can point
 * "@webecke/sdk/…" at a file of the app's own, and nothing extended from outside the app.
 */
function checkTsconfigs(appDir: string, fail: (msg: string) => void): void {
  for (const file of appFiles(appDir)) {
    const base = file.split('/').pop()!;
    if (!/^(ts|js)config.*\.json$/.test(base)) continue;
    const { value, errors } = readJsonc(readFileSync(join(appDir, file), 'utf8'));
    if (errors.length || !isObject(value)) {
      fail(`${file} is not valid JSONC`);
      continue;
    }
    const options = value.compilerOptions;
    for (const key of ['paths', 'baseUrl']) {
      if (isObject(options) && key in options) fail(`${file}: compilerOptions.${key} isn't allowed (it can swap the SDK for another file when the app is bundled)`);
    }
    if (!('extends' in value)) continue;
    const list = typeof value.extends === 'string' ? [value.extends] : value.extends;
    const ok = (e: unknown) => typeof e === 'string' && e.startsWith('.') && inside(join(dirname(file), e)) && /(^|\/)(ts|js)config[^/]*\.json$/.test(e);
    if (!Array.isArray(list) || !list.every(ok)) fail(`${file}: "extends" may only name tsconfig files inside the app`);
  }
}

/**
 * Why Durable Object class `name` isn't one the app may use, or null if it is: `main`
 * must export it, declared there or re-exported from a file inside the app, and it must
 * extend WebeckeObject from @webecke/sdk/durable (which deletes unused objects).
 */
function durableClassProblem(appDir: string, main: string, name: string): string | null {
  const why = `Durable Object class ${name} must be exported by ${main} and extend WebeckeObject from @webecke/sdk/durable`;
  const source = readSource(appDir, main);
  if (declaresWebeckeObject(source, name)) return null;
  const reexport = namedExports(source).exports.find((e) => e.name === name && e.from !== undefined);
  if (!reexport || reexport.local !== name) return why;
  const target = resolveImport(appDir, main, reexport.from!, inside);
  if ('problem' in target) return `${why} (${target.problem})`;
  if (!declaresWebeckeObject(readSource(appDir, target.file), name)) return `${why} (${reexport.from} doesn't declare it)`;
  return null;
}

/**
 * What main exports: webeckeApp() as its default, and by name only the Durable Object
 * classes the migrations leave in place. Cloudflare keeps a class's objects for as long as
 * main exports a class of that name, so this holds even if the migrations were edited.
 */
function checkMainExports(appDir: string, main: string, live: Set<string>, fail: (msg: string) => void): void {
  const source = readSource(appDir, main);
  if (!exportsWebeckeApp(source)) {
    fail(`${main} must export its Worker as \`export default webeckeApp(…)\` (or \`{ ...app, scheduled }\`, with no fetch of its own), with webeckeApp from @webecke/sdk/worker`);
  }
  const { exports, star } = namedExports(source);
  if (star) fail(`${main}: \`export *\` isn't allowed; export its Durable Object classes by name`);
  for (const e of exports) {
    if (!live.has(e.name)) fail(`${main} exports ${e.name}, but main may export only its Worker (the default) and its Durable Object classes`);
  }
}

export function readJsonc(text: string): { value: unknown; errors: string[] } {
  const errs: ParseError[] = [];
  const value = parse(text, errs, { allowTrailingComma: true, disallowComments: false });
  const errors = errs.map((e) => `${printParseErrorCode(e.error)} at offset ${e.offset}`);
  if (!errors.length) errors.push(...trickyKeys(parseTree(text, [], { allowTrailingComma: true, disallowComments: false })));
  return { value, errors };
}

/**
 * Checks one app folder. `access` is from its app.json.
 */
export function checkApp(appDir: string, slug: string, access: string[] | 'public', options: { notify?: boolean } = {}): { errors: string[]; plan?: AppPlan } {
  const errors: string[] = [];
  const fail = (msg: string) => errors.push(`apps/${slug}: ${msg}`);

  for (const f of readdirSync(appDir)) {
    if (!f.endsWith('.example') && FORBIDDEN_FILES.some((bad) => f === bad || f.startsWith(`${bad}.`))) {
      fail(f.startsWith('wrangler.') ? `use wrangler.jsonc, not ${f}` : `${f} must not be committed (secrets go in Cloudflare, local values in an untracked .dev.vars)`);
    }
  }

  for (const link of symlinks(appDir)) fail(`${link} is a symlink; apps can't have symlinks (they can point outside the app)`);

  const file = join(appDir, 'wrangler.jsonc');
  if (!existsSync(file)) {
    fail('missing wrangler.jsonc');
    return { errors };
  }
  const { value: config, errors: parseErrors } = readJsonc(readFileSync(file, 'utf8'));
  if (parseErrors.length || !isObject(config)) {
    fail(`wrangler.jsonc is not valid JSONC (${parseErrors.join(', ') || 'not an object'})`);
    return { errors };
  }

  for (const key of Object.keys(config)) {
    if (!ALLOWED_KEYS.has(key)) fail(`wrangler.jsonc: "${key}" isn't allowed in an app (apps get no routes, environments, or bindings to other Workers; see scripts/check-apps.ts)`);
  }

  if (config.name !== workerName(slug)) fail(`wrangler.jsonc: "name" must be "${workerName(slug)}"`);
  if (config.workers_dev !== false) fail('wrangler.jsonc: set "workers_dev": false (apps are reachable only through the gate)');
  if (config.preview_urls !== false) fail('wrangler.jsonc: set "preview_urls": false (apps are reachable only through the gate)');

  // The Worker entry must exist and use the SDK's wrapper, which checks who's signed in.
  if (typeof config.main !== 'string' || !inside(config.main)) {
    fail('wrangler.jsonc: "main" must be a file inside the app folder (and not in dist/)');
  } else {
    const entry = join(appDir, config.main);
    if (!existsSync(entry)) fail(`wrangler.jsonc: "main" file ${config.main} doesn't exist`);
  }
  checkTsconfigs(appDir, fail);
  checkServiceWorkers(appDir, fail);

  if ('compatibility_flags' in config && !(Array.isArray(config.compatibility_flags) && config.compatibility_flags.every((f) => typeof f === 'string'))) {
    fail('wrangler.jsonc: "compatibility_flags" must be a list of strings');
  }

  if ('vars' in config) {
    if (!isObject(config.vars)) fail('wrangler.jsonc: "vars" must be an object');
    else {
      for (const key of Object.keys(config.vars)) {
        if (key.toUpperCase().startsWith('WEBECKE_')) fail(`wrangler.jsonc: vars.${key}: WEBECKE_* settings are for local development only (.dev.vars)`);
      }
    }
  }

  if ('assets' in config) {
    const a = config.assets;
    if (!isObject(a)) fail('wrangler.jsonc: "assets" must be an object');
    else {
      for (const key of Object.keys(a)) if (!ASSET_KEYS.has(key)) fail(`wrangler.jsonc: assets.${key} isn't allowed`);
      // The deploy builds apps in a separate step and carries over only dist/.
      if (a.directory !== './dist' && a.directory !== 'dist') fail('wrangler.jsonc: assets.directory must be "./dist"');
      // Static files are served before the Worker (and its sign-in check) unless this is on.
      if (access !== 'public' && a.run_worker_first !== true) {
        fail('wrangler.jsonc: group-only apps must set assets.run_worker_first: true, so every file goes through the sign-in check');
      }
    }
  }

  let migrate = false;
  if ('d1_databases' in config) {
    const list = config.d1_databases;
    if (!Array.isArray(list)) fail('wrangler.jsonc: "d1_databases" must be a list');
    else {
      if (list.length > 1) fail('wrangler.jsonc: an app has one D1 database');
      for (const db of list) {
        if (!isObject(db)) {
          fail('wrangler.jsonc: each d1_databases entry must be an object');
          continue;
        }
        for (const key of Object.keys(db)) {
          if (key === 'database_id') fail("wrangler.jsonc: leave out d1_databases.database_id; the deploy creates the database and fills it in");
          else if (!D1_KEYS.has(key)) fail(`wrangler.jsonc: d1_databases.${key} isn't allowed`);
        }
        if (db.database_name !== workerName(slug)) fail(`wrangler.jsonc: the D1 database must be named "${workerName(slug)}"`);
        const dir = db.migrations_dir ?? 'migrations';
        if (typeof dir !== 'string' || !inside(dir)) fail('wrangler.jsonc: d1 migrations_dir must be inside the app folder (and not in dist/)');
        migrate = true;
      }
    }
  }

  if ('r2_buckets' in config) {
    const list = config.r2_buckets;
    if (!Array.isArray(list)) fail('wrangler.jsonc: "r2_buckets" must be a list');
    else {
      for (const b of list) {
        if (!isObject(b)) {
          fail('wrangler.jsonc: each r2_buckets entry must be an object');
          continue;
        }
        for (const key of Object.keys(b)) if (!R2_KEYS.has(key)) fail(`wrangler.jsonc: r2_buckets.${key} isn't allowed`);
        if (b.bucket_name !== workerName(slug)) fail(`wrangler.jsonc: the R2 bucket must be named "${workerName(slug)}"`);
      }
    }
  }

  if ('triggers' in config) {
    const t = config.triggers;
    if (!isObject(t) || Object.keys(t).some((k) => k !== 'crons')) fail('wrangler.jsonc: "triggers" may only hold "crons"');
  }

  checkDurableObjects(config, appDir, fail);

  let build = false;
  const pkgFile = join(appDir, 'package.json');
  if (existsSync(pkgFile)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgFile, 'utf8')) as { scripts?: Record<string, string>; browser?: unknown };
      build = typeof pkg.scripts?.build === 'string';
      if ('browser' in pkg) fail('package.json: "browser" isn\'t allowed (it can swap the SDK for another file when the app is bundled)');
    } catch {
      fail('package.json is not valid JSON');
    }
  }

  const assets = 'assets' in config;
  if (assets && !build) fail('package.json: an app with "assets" needs a "build" script that writes dist/');

  return { errors, plan: { slug, migrate, build, assets, notify: options.notify === true } };
}

const stringList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/**
 * Durable Objects: bound and migrated by class name only, each class one of the app's
 * own WebeckeObjects. Every class the migrations leave in place counts, bound or not:
 * the Worker can reach its own classes through ctx.exports too.
 */
function checkDurableObjects(config: Record<string, unknown>, appDir: string, fail: (msg: string) => void): void {
  const live = new Set<string>();
  if ('migrations' in config) {
    const list = config.migrations;
    if (!Array.isArray(list)) fail('wrangler.jsonc: "migrations" must be a list');
    else {
      const tags = new Set<string>();
      for (const m of list) {
        if (!isObject(m)) {
          fail('wrangler.jsonc: each migrations entry must be an object');
          continue;
        }
        for (const key of Object.keys(m)) {
          if (key === 'transferred_classes') fail("wrangler.jsonc: migrations.transferred_classes isn't allowed (it takes another Worker's objects and their data)");
          else if (key === 'new_classes') fail("wrangler.jsonc: migrations.new_classes isn't allowed; use new_sqlite_classes (key-value-backed objects aren't supported)");
          else if (!DO_MIGRATION_KEYS.has(key)) fail(`wrangler.jsonc: migrations.${key} isn't allowed`);
        }
        if (typeof m.tag !== 'string' || !m.tag) fail('wrangler.jsonc: each migration needs a "tag"');
        else if (tags.has(m.tag)) fail(`wrangler.jsonc: migration tag "${m.tag}" appears twice`);
        else tags.add(m.tag);
        for (const key of ['new_sqlite_classes', 'deleted_classes'] as const) {
          if (key in m && !(stringList(m[key]) && m[key].every((c) => IDENTIFIER.test(c)))) fail(`wrangler.jsonc: migrations.${key} must be a list of class names`);
        }
        const renamed = m.renamed_classes ?? [];
        const renames = Array.isArray(renamed) && renamed.every((r) => isObject(r) && Object.keys(r).every((k) => k === 'from' || k === 'to') && typeof r.from === 'string' && typeof r.to === 'string' && IDENTIFIER.test(r.to))
          ? (renamed as { from: string; to: string }[])
          : null;
        if (!renames) fail('wrangler.jsonc: migrations.renamed_classes must be a list of { "from": …, "to": … } class names');
        // In the order wrangler applies them: deletes, then renames, then new classes.
        for (const c of stringList(m.deleted_classes) ? m.deleted_classes : []) {
          if (!live.delete(c)) fail(`wrangler.jsonc: migrations delete class ${c}, which no earlier migration created`);
        }
        for (const r of renames ?? []) {
          if (!live.delete(r.from)) fail(`wrangler.jsonc: migrations rename class ${r.from}, which no earlier migration created`);
          if (live.has(r.to)) fail(`wrangler.jsonc: migrations rename ${r.from} to ${r.to}, which already exists`);
          live.add(r.to);
        }
        for (const c of stringList(m.new_sqlite_classes) ? m.new_sqlite_classes : []) {
          if (live.has(c)) fail(`wrangler.jsonc: migrations create class ${c}, which already exists`);
          live.add(c);
        }
      }
    }
  }

  if ('durable_objects' in config) {
    const d = config.durable_objects;
    if (!isObject(d) || Object.keys(d).some((k) => k !== 'bindings') || !Array.isArray(d.bindings)) {
      fail('wrangler.jsonc: "durable_objects" may only hold a "bindings" list');
    } else {
      const names = new Set<string>();
      for (const b of d.bindings) {
        if (!isObject(b)) {
          fail('wrangler.jsonc: each durable_objects binding must be an object');
          continue;
        }
        for (const key of Object.keys(b)) {
          if (key === 'script_name' || key === 'environment') fail(`wrangler.jsonc: durable_objects.bindings.${key} isn't allowed (it binds another Worker's objects)`);
          else if (!DO_BINDING_KEYS.has(key)) fail(`wrangler.jsonc: durable_objects.bindings.${key} isn't allowed`);
        }
        if (typeof b.name !== 'string' || !IDENTIFIER.test(b.name)) fail('wrangler.jsonc: each durable_objects binding needs a "name"');
        else if (names.has(b.name)) fail(`wrangler.jsonc: durable_objects binding ${b.name} appears twice`);
        else names.add(b.name);
        if (typeof b.class_name !== 'string' || !IDENTIFIER.test(b.class_name)) fail('wrangler.jsonc: each durable_objects binding needs a "class_name"');
        else if (!live.has(b.class_name)) fail(`wrangler.jsonc: durable_objects class ${b.class_name} needs a migration that creates it (new_sqlite_classes)`);
      }
    }
  }

  // Only once "main" is known good (checked above).
  const main = config.main;
  if (typeof main !== 'string' || !inside(main) || !existsSync(join(appDir, main))) return;
  checkMainExports(appDir, main, live, fail);
  for (const name of live) {
    const problem = durableClassProblem(appDir, main, name);
    if (problem) fail(problem);
  }
}

export function checkApps(appsDir: string): CheckResult {
  const { registry, errors } = buildRegistry(appsDir);
  const plan: AppPlan[] = [];
  for (const app of registry.apps) {
    if (!app.slug || !existsSync(join(appsDir, app.slug))) continue; // already reported by buildRegistry
    const r = checkApp(join(appsDir, app.slug), app.slug, app.access ?? ['family'], { notify: app.notify === true });
    errors.push(...r.errors);
    if (r.plan) plan.push(r.plan);
  }
  return { errors, plan };
}

/**
 * Problems with apps' icon.svg files. An icon is optional; one that's there must be
 * one the renderer draws safely (see checkIcon in @webecke/ui/icons). Its own function
 * because drawing is async.
 */
export async function checkIcons(appsDir: string, slugs: string[]): Promise<string[]> {
  const errors: string[] = [];
  for (const slug of slugs) {
    const file = join(appsDir, slug, ICON_FILE);
    if (!existsSync(file)) continue;
    if (!lstatSync(file).isFile()) {
      errors.push(`apps/${slug}: ${ICON_FILE} must be a file`);
      continue;
    }
    for (const problem of await checkIcon(readFileSync(file))) errors.push(`apps/${slug}: ${ICON_FILE} ${problem}`);
  }
  return errors;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const arg = (name: string) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const appsDir = join(root, 'apps');
  const { errors, plan } = checkApps(appsDir);
  errors.push(...(await checkIcons(appsDir, plan.map((p) => p.slug))));
  if (errors.length) {
    console.error(errors.map((e) => `✗ ${e}`).join('\n'));
    process.exit(1);
  }
  const planFile = arg('--plan');
  if (planFile) writeFileSync(planFile, `${JSON.stringify(plan, null, 2)}\n`);
  console.log(`apps: ${plan.length} checked${plan.length ? `: ${plan.map((p) => p.slug).join(', ')}` : ''}`);
}
