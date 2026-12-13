/**
 * Which apps a pull request needs to build: the apps whose own folders it changes,
 * or every app if it changes anything they share (the SDK, UI, lockfile, workflows,
 * scripts...). Pushes to main always build every app, because the deploy ships every
 * app from those builds; test.yml only calls this for pull requests.
 *
 *   tsx scripts/changed-apps.ts --plan plan.json --changed changed.txt
 *
 * `plan.json` comes from check-apps --plan; `changed.txt` is the pull request's changed
 * files, one per line (`git diff --name-only --no-renames`, so a moved file lists both
 * its old and new paths). Prints the plan entries to build, as one line of JSON.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AppPlan } from './check-apps';

/**
 * Paths that never change what an app builds: the docs, the portfolio (its own
 * project), the template (never deployed; the build job builds it every time) and the
 * repo's top-level Markdown. Anything else outside an app's own folder rebuilds every
 * app. When unsure, a path belongs outside this list.
 */
export function affectsNoApp(path: string): boolean {
  return (
    path.startsWith('docs/') ||
    path.startsWith('site/') ||
    path.startsWith('apps/_template/') ||
    (!path.includes('/') && path.endsWith('.md'))
  );
}

/** The plan entries to build for a pull request that changes these files. */
export function appsToBuild(plan: AppPlan[], changed: string[]): AppPlan[] {
  const slugs = new Set(plan.map((a) => a.slug));
  const touched = new Set<string>();
  for (const raw of changed) {
    const path = raw.trim();
    if (!path || affectsNoApp(path)) continue;
    const m = /^apps\/([^/]+)\//.exec(path);
    if (!m) return plan; // shared code: build every app
    // A folder that isn't in the plan (a removed app) has nothing to build.
    if (slugs.has(m[1]!)) touched.add(m[1]!);
  }
  return plan.filter((a) => touched.has(a.slug));
}

function arg(name: string): string {
  const i = process.argv.indexOf(name);
  const value = i === -1 ? undefined : process.argv[i + 1];
  if (!value) throw new Error(`usage: changed-apps.ts --plan plan.json --changed changed.txt (no ${name})`);
  return value;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const plan = JSON.parse(readFileSync(arg('--plan'), 'utf8')) as AppPlan[];
  const changed = readFileSync(arg('--changed'), 'utf8').split('\n');
  console.log(JSON.stringify(appsToBuild(plan, changed)));
}
