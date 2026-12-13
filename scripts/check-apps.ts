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
 * It also checks each app's icon.svg, if it has one (checkIcons).
 *
 * Apps never give a database id; scripts/app-databases.ts fills it in at deploy time.
 */
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseTree, printParseErrorCode, type Node, type ParseError } from 'jsonc-parser';
import { ICON_FILE, checkIcon } from '@webecke/ui/icons';
import { buildRegistry } from './gen-registry';

export interface AppPlan {
  slug: string;
  /** Has a D1 database whose migrations the deploy applies first. */
  migrate: boolean;
  /** Has a build step (package.json "build"), run without Cloudflare access. */
  build: boolean;
  /** Serves static files from dist/. */
  assets: boolean;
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
  'observability',
  'limits',
  'minify',
]);

const ASSET_KEYS = new Set(['directory', 'binding', 'run_worker_first', 'not_found_handling', 'html_handling']);
// No database_id: the deploy creates the database and writes its id in, looked up by
// name (scripts/app-databases.ts), so an app can't point at another app's data.
const D1_KEYS = new Set(['binding', 'database_name', 'migrations_dir']);
const R2_KEYS = new Set(['binding', 'bucket_name']);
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

/** The entry imports webeckeApp from the SDK and calls it (with or without type arguments). */
export function usesWebeckeApp(source: string): boolean {
  const imported = /import\s*\{[^}]*\bwebeckeApp\b[^}]*\}\s*from\s*['"]@webecke\/sdk\/worker['"]/.test(source);
  return imported && /\bwebeckeApp\s*(<[\s\S]*?>\s*)?\(/.test(source);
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
export function checkApp(appDir: string, slug: string, access: string[] | 'public'): { errors: string[]; plan?: AppPlan } {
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
    else if (!usesWebeckeApp(readFileSync(entry, 'utf8'))) fail(`${config.main} must export its Worker through webeckeApp() from @webecke/sdk/worker`);
  }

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

  let build = false;
  const pkgFile = join(appDir, 'package.json');
  if (existsSync(pkgFile)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgFile, 'utf8')) as { scripts?: Record<string, string> };
      build = typeof pkg.scripts?.build === 'string';
    } catch {
      fail('package.json is not valid JSON');
    }
  }

  const assets = 'assets' in config;
  if (assets && !build) fail('package.json: an app with "assets" needs a "build" script that writes dist/');

  return { errors, plan: { slug, migrate, build, assets } };
}

export function checkApps(appsDir: string): CheckResult {
  const { registry, errors } = buildRegistry(appsDir);
  const plan: AppPlan[] = [];
  for (const app of registry.apps) {
    if (!app.slug || !existsSync(join(appsDir, app.slug))) continue; // already reported by buildRegistry
    const r = checkApp(join(appsDir, app.slug), app.slug, app.access ?? ['family']);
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
