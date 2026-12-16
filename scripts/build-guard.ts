/**
 * The build guard: what a bot's pull request may change. Builders ask for changes at
 * build.webecke.dev and a bot (a GitHub App, so its pull requests' author ends in
 * "[bot]") writes them. The bot may merge its own pull request once the checks pass,
 * so this check is what holds it to the builders' rules (docs/builders.md):
 *
 *   - one app only, and only that app's own lockfile entries (ci-scope.ts);
 *   - an existing app only if its app.json on the base says "builders": true;
 *   - never who can open an app: an existing app's slug, access, publicPaths,
 *     humanCheck and builders stay as they are, and a new app isn't public;
 *   - never people's data: an existing app's migrations (any .sql file) aren't edited
 *     or deleted, a new one doesn't DROP, DELETE or TRUNCATE, and wrangler.jsonc adds
 *     no deleted_classes (which deletes a Durable Object's storage).
 *
 * A new app (no app.json on the base) has no data yet, so its migrations are its own.
 * Pull requests from people, and from dependabot or renovate, pass untouched; they wait
 * for the owner as before (AGENTS.md, "Merging").
 *
 *   npx tsx scripts/build-guard.ts --event <name> --author <login>   # in CI
 *   npx tsx scripts/build-guard.ts --base origin/main --author x[bot] # try it locally
 *
 * Exits 1 with each problem on stderr. A bot's pull request that edits this script
 * or the workflow changes files outside apps/, so it fails here on the base's copy of
 * this rule… except that CI runs the pull request's own copy. That's why code-owner
 * review must be on in the main ruleset: a change outside apps/ needs the owner's
 * approval whatever the checks say (docs/deploying.md).
 */
import { fileURLToPath } from 'node:url';
import { parse, type ParseError } from 'jsonc-parser';
import { baseCommit, ciScope, git, type Scope } from './ci-scope';
import { lockfileDiff } from './lockfile-diff';

/** Bots whose pull requests aren't builders' (they wait for the owner anyway). */
const NOT_BUILDERS = new Set(['dependabot[bot]', 'renovate[bot]']);

export const isBuilderBot = (author: string) => author.endsWith('[bot]') && !NOT_BUILDERS.has(author);

/** app.json keys that decide who can open an app, or whether builders may change it. */
const LOCKED_KEYS = ['slug', 'access', 'publicPaths', 'humanCheck', 'builders'] as const;

/** SQL that deletes data or tables. Comments, strings and ON DELETE clauses are ignored. */
const DESTRUCTIVE_SQL = /\b(drop|delete|truncate)\b/i;

export interface Change {
  /** A added, M modified, D deleted (git diff --name-status --no-renames). */
  status: 'A' | 'M' | 'D';
  path: string;
}

export interface GuardInput {
  /** The pull request author's login. */
  author: string;
  /** ci-scope's answer for the same change. */
  scope: Scope;
  changes: Change[];
  /** A file's text on the base or with the change; null if it isn't there. */
  read: (side: 'base' | 'head', path: string) => string | null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function json(text: string | null): Record<string, unknown> | null {
  if (text === null) return null;
  const errors: ParseError[] = [];
  const value: unknown = parse(text, errors, { allowTrailingComma: true });
  return errors.length || !value || typeof value !== 'object' || Array.isArray(value) ? null : (value as Record<string, unknown>);
}

/** SQL with comments and quoted strings blanked out, so "-- drop me" or 'delete' don't count. */
export function sqlCode(sql: string): string {
  return sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'/g, ' ');
}

/** The Durable Object classes a wrangler.jsonc's migrations delete. */
function deletedClasses(config: Record<string, unknown> | null): string[] {
  const migrations = Array.isArray(config?.migrations) ? config.migrations : [];
  return migrations.flatMap((m: unknown) => {
    const list = m && typeof m === 'object' ? (m as Record<string, unknown>).deleted_classes : undefined;
    return Array.isArray(list) ? list.map(String) : [];
  });
}

/** Problems with a builder bot's pull request; empty when it may go ahead. */
export function buildGuard({ author, scope, changes, read }: GuardInput): string[] {
  if (!isBuilderBot(author)) return [];
  if (!scope.app) return [`a builder’s pull request changes one app and nothing else (${scope.reason})`];

  const slug = scope.app;
  const dir = `apps/${slug}/`;
  const appJson = `${dir}app.json`;
  const before = json(read('base', appJson));
  const after = json(read('head', appJson));
  if (!after) return [`${appJson} is missing or isn’t valid JSON`];

  // A new app: nothing to protect yet, except that it doesn't open itself to everyone.
  if (!before) {
    return after.access === 'public' ? [`a new app from builders is family-only or for groups; the owner makes an app public (${appJson})`] : [];
  }

  const problems: string[] = [];
  if (before.builders !== true) problems.push(`apps/${slug} isn’t open to builders ("builders": true in its app.json on main)`);
  for (const key of LOCKED_KEYS) {
    if (!same(before[key], after[key])) problems.push(`${appJson}: "${key}" can’t change in a builder’s pull request; that’s the owner’s call`);
  }

  for (const { status, path } of changes) {
    if (!path.startsWith(dir) || !path.endsWith('.sql')) continue;
    if (status !== 'A') {
      problems.push(`${path}: a migration that may have run can’t be ${status === 'D' ? 'deleted' : 'edited'}; add a new one`);
      continue;
    }
    // "ON DELETE CASCADE" in a foreign key says what happens later; it deletes nothing now.
    const code = sqlCode(read('head', path) ?? '').replace(/\bon\s+delete\b/gi, ' ');
    const word = code.match(DESTRUCTIVE_SQL)?.[1];
    if (word) problems.push(`${path}: ${word.toUpperCase()} removes people’s data; a builder’s migration only adds`);
  }

  const wrangler = `${dir}wrangler.jsonc`;
  const wasDeleted = new Set(deletedClasses(json(read('base', wrangler))));
  for (const name of deletedClasses(json(read('head', wrangler)))) {
    if (!wasDeleted.has(name)) problems.push(`${wrangler}: deleting the Durable Object class ${name} deletes its storage; that’s the owner’s call`);
  }
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const author = flag('--author') ?? '';
  if (!isBuilderBot(author)) {
    console.error(`Build guard: ${author || 'no --author'} isn’t a builder bot; nothing to check.`);
    process.exit(0);
  }
  const from = baseCommit(flag('--event'), flag('--base'));
  if ('reason' in from) {
    // A bot's pull request always has a merge commit; anything else is doubt, and doubt fails.
    console.error(`Build guard: can’t tell what this pull request changes (${from.reason}).`);
    process.exit(1);
  }
  const base = from.commit;
  const lines = git(['diff', '--name-status', '--no-renames', '-z', base, 'HEAD']).split('\0').filter(Boolean);
  const changes: Change[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) changes.push({ status: lines[i]![0] as Change['status'], path: lines[i + 1]! });
  const read = (side: 'base' | 'head', path: string) => {
    try {
      return git(['show', `${side === 'base' ? base : 'HEAD'}:${path}`]);
    } catch {
      return null;
    }
  };
  const lockAt = (ref: string) => JSON.parse(git(['show', `${ref}:package-lock.json`]));
  const scope = ciScope({
    changed: changes.map((c) => c.path),
    appExists: (slug) => read('head', `apps/${slug}/package.json`) !== null,
    lockfileProblems: (slug) => lockfileDiff(lockAt(base), lockAt('HEAD'), slug).problems,
  });
  const problems = buildGuard({ author, scope, changes, read });
  for (const p of problems) console.error(`::error::Build guard: ${p}`);
  if (problems.length) process.exit(1);
  console.error(`Build guard: ${author}’s change to apps/${scope.app} is within what builders may do.`);
}
