/**
 * Does a pull request's lockfile change only add, change or remove apps' own workspace
 * entries, so nothing new gets downloaded? That's what lets an agent treat a new app's
 * lockfile change as part of the app (AGENTS.md, "Merging").
 *
 * npm workspaces put every app in the root package-lock.json, so every new app changes
 * it: an `apps/<slug>` entry (the app's own package.json, copied) and a
 * `node_modules/@webecke-app/<slug>` link to it. Those can't bring in code. Anything
 * else can: a new or changed registry package, a re-hoisted version every workspace
 * then gets, a link pointed somewhere else. So everything else counts as a real
 * dependency change, which waits for the owner.
 *
 *   npx tsx scripts/lockfile-diff.ts --app <slug>     # against origin/main
 *   npx tsx scripts/lockfile-diff.ts --base <ref>     # any apps, against another base
 *
 * It compares the lockfile at the merge base with the committed one (HEAD), and exits
 * 0 when the change is only app entries (only <slug>'s, with --app), 1 otherwise.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

type Entry = Record<string, unknown>;
interface Lock {
  lockfileVersion?: unknown;
  packages?: Record<string, Entry>;
  [key: string]: unknown;
}

export interface LockDiff {
  /** Apps whose entries were added, changed or removed. */
  apps: string[];
  /** Everything that makes this more than app entries. Empty: app entries only. */
  problems: string[];
}

/**
 * An app's folder name: what `apps/<slug>` can be. Not the template's: its folder is
 * `_template` and its package `@webecke-app/template`, and `new-app` refuses that slug.
 */
export const SLUG = '(?!template(?:/|$))[a-z0-9][a-z0-9-]*';
const APP_ENTRY = new RegExp(`^apps/(${SLUG})$`);
const APP_LINK = new RegExp(`^node_modules/@webecke-app/(${SLUG})$`);
/** A package installed under one app, because its version differs from the shared one. */
const APP_NESTED = new RegExp(`^apps/(${SLUG})/node_modules/.+`);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const sortedKeys = (o: object) => Object.keys(o).sort();

/**
 * @param before the lockfile at the base
 * @param after the lockfile with the change
 * @param onlyApp if given, entries of any other app are problems too
 */
export function lockfileDiff(before: Lock, after: Lock, onlyApp?: string): LockDiff {
  const problems: string[] = [];
  const apps = new Set<string>();

  // Everything but "packages" stays put: name, version, lockfileVersion, requires.
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (key !== 'packages' && !same(before[key], after[key])) problems.push(`"${key}" changed`);
  }

  const was = before.packages ?? {};
  const now = after.packages ?? {};
  // Every registry tarball the base already has, by URL and hash.
  const known = new Set(Object.values(was).flatMap((e) => (typeof e.resolved === 'string' && typeof e.integrity === 'string' ? [`${e.resolved} ${e.integrity}`] : [])));

  for (const key of [...new Set([...Object.keys(was), ...Object.keys(now)])].sort()) {
    const a = was[key];
    const b = now[key];
    if (same(a, b)) continue;
    const what = !a ? 'added' : !b ? 'removed' : 'changed';

    const entry = key.match(APP_ENTRY);
    if (entry) {
      apps.add(entry[1]!);
      // The app's own package.json, copied: its name, and never somewhere to download from.
      if (b && b.name !== `@webecke-app/${entry[1]}`) problems.push(`${key}: "name" must be "@webecke-app/${entry[1]}"`);
      if (b && ['resolved', 'integrity', 'link'].some((f) => f in b)) problems.push(`${key}: an app's entry can't have "resolved", "integrity" or "link"`);
      continue;
    }

    const link = key.match(APP_LINK);
    if (link) {
      apps.add(link[1]!);
      // Only ever the link npm makes to the app's own folder.
      if (b && !(same(sortedKeys(b), ['link', 'resolved']) && b.link === true && b.resolved === `apps/${link[1]}`)) problems.push(`${key}: must link to apps/${link[1]} and nothing else`);
      continue;
    }

    const nested = key.match(APP_NESTED);
    if (nested) {
      apps.add(nested[1]!);
      // Removing one never brings in code. Adding or changing one is fine only if the
      // base already has that exact tarball (same URL and hash) somewhere.
      if (b && !(typeof b.resolved === 'string' && typeof b.integrity === 'string' && known.has(`${b.resolved} ${b.integrity}`))) {
        problems.push(`${key}: ${what}, and its tarball isn't already in the lockfile`);
      }
      continue;
    }

    problems.push(`${key || '(the root package)'}: ${what}`);
  }

  if (onlyApp !== undefined) {
    for (const app of apps) if (app !== onlyApp) problems.push(`apps/${app}: changed too, not only apps/${onlyApp}`);
  }
  return { apps: [...apps].sort(), problems };
}

function lockAt(ref: string): Lock {
  return JSON.parse(execFileSync('git', ['show', `${ref}:package-lock.json`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })) as Lock;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const app = flag('--app');
  const base = flag('--base') ?? 'origin/main';
  if (app !== undefined && !new RegExp(`^${SLUG}$`).test(app)) {
    console.error(`--app: "${app}" isn't an app's folder name`);
    process.exit(2);
  }
  const mergeBase = execFileSync('git', ['merge-base', base, 'HEAD'], { encoding: 'utf8' }).trim();
  const { apps, problems } = lockfileDiff(lockAt(mergeBase), lockAt('HEAD'), app);
  if (problems.length) {
    console.log(`✗ package-lock.json changes more than ${app ? `apps/${app}'s` : "apps'"} own entries, so it waits for the owner:`);
    for (const p of problems) console.log(`  - ${p}`);
    process.exit(1);
  }
  console.log(apps.length ? `✓ package-lock.json: only the own entries of ${apps.map((a) => `apps/${a}`).join(', ')}; nothing new to download.` : '✓ package-lock.json: unchanged.');
}
