/**
 * Which part of the repo does a pull request's CI need to check? A pull request that
 * only changes one app gets that app's typecheck, tests and build, and skips every
 * other app's and the platform's own tests. Anything else gets everything.
 *
 *   npx tsx scripts/ci-scope.ts --event <name>     # in CI: prints the app's slug, or nothing
 *   npx tsx scripts/ci-scope.ts --base origin/main # try it locally against a branch
 *
 * The scope is one app (printed: its slug) only when all of these hold:
 *   - the run is for a pull request (`--event pull_request`); pushes to main and the
 *     deploy always check everything;
 *   - every changed file is inside one `apps/<slug>/` folder (not `apps/_template/`),
 *     apart from the root package-lock.json;
 *   - the app still exists (its package.json is there);
 *   - any lockfile change is only that app's own entries (lockfile-diff.ts), so no
 *     shared package changed under the other apps.
 * Otherwise it prints an empty line: check everything. Why, either way, goes to stderr.
 *
 * In CI, actions/checkout on a pull request checks out GitHub's merge commit: the pull
 * request merged into the tip of its base branch. Its first parent is that tip, so
 * HEAD^1..HEAD is exactly what merging would change. The checkout needs fetch-depth 2.
 * Any doubt (no merge commit, an unknown event) means everything.
 *
 * This only decides what a pull request waits for. It's not a security boundary: a
 * pull request that edits this script or the workflow changes files outside apps/, so
 * it gets a full run and waits for the owner to merge it (AGENTS.md, "Merging").
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lockfileDiff, SLUG } from './lockfile-diff';

const LOCKFILE = 'package-lock.json';
const IN_APP = new RegExp(`^apps/(${SLUG})/.`);

export interface Scope {
  /** The one app to check, or null for everything. */
  app: string | null;
  /** Why, for the log. */
  reason: string;
}

export interface ScopeInput {
  /** Every path the change adds, changes or removes (both sides of a rename). */
  changed: string[];
  /** Whether apps/<slug>/package.json exists with the change (at HEAD). */
  appExists: (slug: string) => boolean;
  /** lockfile-diff's problems for the lockfile change, limited to this app. */
  lockfileProblems: (slug: string) => string[];
}

const all = (reason: string): Scope => ({ app: null, reason });

export function ciScope({ changed, appExists, lockfileProblems }: ScopeInput): Scope {
  if (changed.length === 0) return all('no files changed');

  const apps = new Set<string>();
  for (const file of changed) {
    if (file === LOCKFILE) continue;
    const m = file.match(IN_APP);
    if (!m) return all(`${file} is outside apps/<slug>/`);
    apps.add(m[1]!);
  }
  if (apps.size === 0) return all(`only ${LOCKFILE} changed`);
  if (apps.size > 1) return all(`more than one app changed: ${[...apps].sort().join(', ')}`);

  const app = [...apps][0]!;
  if (!appExists(app)) return all(`apps/${app} has no package.json (removed?)`);
  if (changed.includes(LOCKFILE)) {
    const problems = lockfileProblems(app);
    if (problems.length) return all(`${LOCKFILE} changes more than apps/${app}'s own entries: ${problems[0]}`);
  }
  return { app, reason: `only apps/${app} changed` };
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
      lockfileProblems: (slug) => lockfileDiff(lockAt(from.commit), lockAt('HEAD'), slug).problems,
    });
  }
  console.error(scope.app ? `CI scope: apps/${scope.app} only (${scope.reason})` : `CI scope: everything (${scope.reason})`);
  console.log(scope.app ?? '');
}
