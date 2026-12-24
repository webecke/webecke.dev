/**
 * Which part of the repo does a CI run need to check? A change that only touches apps
 * gets those apps' typechecks, tests and builds, and skips every other app's and the
 * platform's own tests. Anything else gets everything.
 *
 *   npx tsx scripts/ci-scope.ts --event <name>     # a pull request in CI
 *   npx tsx scripts/ci-scope.ts --base <commit>    # a deploy: what changed since <commit>
 *   npx tsx scripts/ci-scope.ts --base origin/main # try it locally against a branch
 *
 * It prints the apps' slugs, separated by spaces, only when all of these hold:
 *   - there's something to compare with: a pull request (`--event pull_request`), or
 *     `--base` (the deploy passes what's live, from deploy-base.mjs);
 *   - every changed file is inside an `apps/<slug>/` folder (not `apps/_template/`),
 *     apart from the root package-lock.json;
 *   - those apps all still exist (their package.json is there);
 *   - any lockfile change is only those apps' own entries (lockfile-diff.ts), so no
 *     shared package changed under the other apps.
 * Otherwise it prints an empty line: check everything. Why, either way, goes to stderr.
 *
 * With `--platform` it prints "false" when only apps changed and none of it is something
 * Account and the gate are built from (an app's app.json or icon.svg: gen-registry.ts,
 * app-icons.ts), so a deploy can leave those two as they are. Otherwise "true".
 *
 * In CI, actions/checkout on a pull request checks out GitHub's merge commit: the pull
 * request merged into the tip of its base branch. Its first parent is that tip, so
 * HEAD^1..HEAD is exactly what merging would change. The checkout needs fetch-depth 2
 * (with --base, the whole history). Any doubt (no merge commit, an unknown event) means
 * everything.
 *
 * On main this also decides which apps deploy. It's not a security boundary: a pull
 * request that edits this script or the workflows changes files outside apps/, so it
 * gets a full run and waits for the owner to merge it (AGENTS.md, "Merging").
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ICON_FILE } from '@webecke/ui/icons';
import { lockfileDiff, SLUG, type LockDiff } from './lockfile-diff';

const LOCKFILE = 'package-lock.json';
/** The files in an app that Account and the gate are built from. */
const PLATFORM_FILES = ['app.json', ICON_FILE];
const IN_APP = new RegExp(`^apps/(${SLUG})/.`);

export interface Scope {
  /** The only apps to check, sorted, or null for everything. Never empty. */
  apps: string[] | null;
  /** Whether Account or the gate could come out different. Always true for everything. */
  platform: boolean;
  /** Why, for the log. */
  reason: string;
}

export interface ScopeInput {
  /** Every path the change adds, changes or removes (both sides of a rename). */
  changed: string[];
  /** Whether apps/<slug>/package.json exists with the change (at HEAD). */
  appExists: (slug: string) => boolean;
  /** lockfile-diff's answer for the lockfile change. */
  lockfile: () => LockDiff;
}

const all = (reason: string): Scope => ({ apps: null, platform: true, reason });

export function ciScope({ changed, appExists, lockfile }: ScopeInput): Scope {
  if (changed.length === 0) return all('no files changed');

  const found = new Set<string>();
  for (const file of changed) {
    if (file === LOCKFILE) continue;
    const m = file.match(IN_APP);
    if (!m) return all(`${file} is outside apps/<slug>/`);
    found.add(m[1]!);
  }
  if (found.size === 0) return all(`only ${LOCKFILE} changed`);

  const apps = [...found].sort();
  const gone = apps.find((app) => !appExists(app));
  if (gone) return all(`apps/${gone} has no package.json (removed?)`);
  const names = apps.map((app) => `apps/${app}`).join(', ');
  if (changed.includes(LOCKFILE)) {
    const diff = lockfile();
    const other = diff.apps.find((app) => !found.has(app));
    const problem = diff.problems[0] ?? (other && `apps/${other}: changed too`);
    if (problem) return all(`${LOCKFILE} changes more than the own entries of ${names}: ${problem}`);
  }
  const platform = apps.some((app) => PLATFORM_FILES.some((file) => changed.includes(`apps/${app}/${file}`)));
  return { apps, platform, reason: `only ${names} changed` };
}

export function git(args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/** The commit to compare HEAD with, or a reason to check everything. */
export function baseCommit(event: string | undefined, base: string | undefined): { commit: string } | { reason: string } {
  if (base !== undefined) return { commit: git(['merge-base', base, 'HEAD']).trim() };
  if (event !== 'pull_request') return { reason: `not a pull request (${event || 'no --event'})` };
  // `rev-list --parents -n 1 HEAD` prints HEAD and then its parents.
  const parents = git(['rev-list', '--parents', '-n', '1', 'HEAD']).trim().split(' ').slice(1);
  if (parents.length !== 2) return { reason: 'HEAD isn’t the pull request’s merge commit' };
  return { commit: parents[0]! };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const from = baseCommit(flag('--event'), flag('--base'));
  let scope: Scope;
  if ('reason' in from) {
    scope = all(from.reason);
  } else {
    // -z: names exactly as git has them. --no-renames: a rename lists both paths.
    const changed = git(['diff', '--name-only', '--no-renames', '-z', from.commit, 'HEAD']).split('\0').filter(Boolean);
    const lockAt = (ref: string) => JSON.parse(git(['show', `${ref}:${LOCKFILE}`]));
    scope = ciScope({
      changed,
      appExists: (slug) => git(['ls-tree', '--name-only', 'HEAD', `apps/${slug}/package.json`]).trim() !== '',
      lockfile: () => lockfileDiff(lockAt(from.commit), lockAt('HEAD')),
    });
  }
  console.error(scope.apps ? `CI scope: ${scope.reason}` : `CI scope: everything (${scope.reason})`);
  console.log(args.includes('--platform') ? String(scope.platform) : (scope.apps?.join(' ') ?? ''));
}
