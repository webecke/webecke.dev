/**
 * What's live now? Prints the commit the next deploy can compare itself with, so it only
 * tests, builds and deploys the apps that changed since (ci-scope.ts --base <commit>),
 * or an empty line: deploy everything. Why, either way, goes to stderr.
 *
 *   GITHUB_TOKEN=… node scripts/deploy-base.mjs     # in deploy.yml's first job
 *
 * GitHub records a deployment to the `production` environment each time deploy.yml's
 * deploy job starts. A run that was replaced while waiting, or whose tests failed, never
 * touched production and has no record, so the next run still picks its changes up.
 *
 * It prints a commit only when all of these hold. Any doubt, or any error, means everything:
 *   - the run is a push's first attempt ("Run workflow" and re-runs deploy everything);
 *   - the latest deployment succeeded (after one that failed partway, some apps may be
 *     newer than others);
 *   - it wasn't a step back to an older commit than the deployment before it (someone
 *     re-ran an old deploy, which may have put back only some apps);
 *   - its commit is in this one's history.
 *
 * Deploys run one at a time (the workflow's concurrency group), so the answer holds until
 * this run deploys. Plain JavaScript with no dependencies: it runs without `npm ci`.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const everything = (reason) => ({ commit: null, reason });

/**
 * @param {object} input
 * @param {string | undefined} input.event the workflow's event
 * @param {string | undefined} input.attempt the run's attempt, "1" the first time
 * @param {() => Promise<{ id: number, sha: string }[]>} input.deployments the latest
 *   production deployments, newest first
 * @param {(id: number) => Promise<string | undefined>} input.state a deployment's latest state
 * @param {(older: string, newer: string) => boolean} input.isAncestor whether `newer`'s
 *   history has `older` (a commit counts as its own ancestor)
 * @returns {Promise<{ commit: string | null, reason: string }>}
 */
export async function deployBase({ event, attempt, deployments, state, isAncestor }) {
  if (event !== 'push') return everything(`not a push (${event || 'no event'})`);
  if (attempt !== '1') return everything('this run is a re-run');

  const [last, before] = await deployments();
  if (!last) return everything('no earlier deployment');
  const was = await state(last.id);
  if (was !== 'success') return everything(`the last deployment (${last.sha}) didn’t succeed: ${was ?? 'no status'}`);
  if (before && !isAncestor(before.sha, last.sha)) return everything(`the last deployment (${last.sha}) went back from ${before.sha}`);
  if (!isAncestor(last.sha, 'HEAD')) return everything(`the last deployment (${last.sha}) isn’t in this commit’s history`);
  return { commit: last.sha, reason: 'the last deployment, which succeeded' };
}

/** False too when either commit isn't here, which means everything gets deployed. */
export function isAncestor(older, newer) {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', older, newer], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_TOKEN, GITHUB_EVENT_NAME, GITHUB_RUN_ATTEMPT } = process.env;
  const get = async (path) => {
    const res = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/deployments${path}`, {
      headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    return res.json();
  };
  let base;
  try {
    base = await deployBase({
      event: GITHUB_EVENT_NAME,
      attempt: GITHUB_RUN_ATTEMPT,
      deployments: () => get('?environment=production&task=deploy&per_page=2'),
      state: async (id) => (await get(`/${id}/statuses?per_page=1`))[0]?.state,
      isAncestor,
    });
  } catch (err) {
    base = everything(`couldn’t look up the last deployment: ${err.message}`);
  }
  console.error(base.commit ? `Comparing with ${base.commit}: ${base.reason}` : `Deploying everything: ${base.reason}`);
  console.log(base.commit ?? '');
}
