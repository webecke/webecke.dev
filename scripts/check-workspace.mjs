/**
 * Checks the npm workspace before anything is installed, so the deploy job can run
 * `npm ci` with the Cloudflare token present. Plain JavaScript with no dependencies:
 * it runs before `npm ci`.
 *
 * Why: npm satisfies a dependency with a workspace of the same name, and installs
 * whatever tarball the lockfile names. Without these checks an app could call its
 * package "wrangler" or "react", or point the lockfile at another tarball, and have
 * its code run in the deploy job or bundled into Account.
 *
 *   node scripts/check-workspace.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The platform's own workspaces: path → package name. Add new ones here. */
export const PLATFORM_WORKSPACES = {
  'packages/sdk': '@webecke/sdk',
  'packages/ui': '@webecke/ui',
  'platform/account': '@webecke/account',
  'platform/dbreader': '@webecke/dbreader',
  'platform/gate': '@webecke/gate',
  scripts: '@webecke/scripts',
};
export const WORKSPACE_GLOBS = ['packages/*', 'platform/*', 'apps/*', 'scripts'];
const REGISTRY = 'https://registry.npmjs.org/';
/** The only npm settings the root .npmrc may hold (a registry= line would send npm elsewhere). */
export const NPMRC_ALLOWED = ['legacy-peer-deps=true'];

/** The package name an app folder must use: apps/recipes → @webecke-app/recipes. */
export const appPackageName = (folder) => `@webecke-app/${folder.replace(/^_+/, '')}`;

/** The package name in a registry tarball URL, e.g. …/@scope/name/-/name-1.0.0.tgz. */
function tarballName(url) {
  if (!url.startsWith(REGISTRY)) return null;
  const m = new URL(url).pathname.match(/^\/((?:@[^/]+\/)?[^/]+)\/-\/[^/]+\.tgz$/);
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * @param {{
 *   rootPackage: any,
 *   workspaces: Record<string, any>,  // workspace path → its package.json
 *   lock: any,
 *   files: { path: string, mode: string }[],  // tracked files (git ls-files -s)
 *   npmrc?: string | null,  // the root .npmrc, if any
 * }} input
 * @returns {string[]} problems
 */
export function checkWorkspace({ rootPackage, workspaces, lock, files, npmrc = null }) {
  const errors = [];

  // Only lockfile v3, whose "packages" section is what's checked below; older formats
  // keep their sources elsewhere.
  if (lock?.lockfileVersion !== 3 || 'dependencies' in (lock ?? {})) errors.push('package-lock.json: must be lockfileVersion 3, with no "dependencies" section');

  if (npmrc !== null) {
    for (const line of npmrc.split('\n').map((l) => l.trim())) {
      if (line && !line.startsWith('#') && !line.startsWith(';') && !NPMRC_ALLOWED.includes(line)) errors.push(`.npmrc: "${line}" isn't allowed (allowed: ${NPMRC_ALLOWED.join(', ')})`);
    }
  }

  if (JSON.stringify(rootPackage.workspaces) !== JSON.stringify(WORKSPACE_GLOBS)) {
    errors.push(`package.json: "workspaces" must be ${JSON.stringify(WORKSPACE_GLOBS)}`);
  }

  // Every workspace has the name it's supposed to, and no app ships commands.
  const expected = {};
  for (const [path, pkg] of Object.entries(workspaces)) {
    const app = path.match(/^apps\/([^/]+)$/);
    const want = app ? appPackageName(app[1]) : PLATFORM_WORKSPACES[path];
    if (!want) {
      errors.push(`${path}: not a known workspace (new platform packages go in scripts/check-workspace.mjs)`);
      continue;
    }
    expected[path] = want;
    if (pkg?.name !== want) errors.push(`${path}/package.json: "name" must be "${want}"`);
    if (app && pkg?.bin !== undefined) errors.push(`${path}/package.json: apps can't have "bin"`);
    if (app && pkg?.workspaces !== undefined) errors.push(`${path}/package.json: apps can't have "workspaces"`);
  }

  // The lockfile installs registry tarballs under their own names, and links only our workspaces.
  for (const [key, entry] of Object.entries(lock?.packages ?? {})) {
    const at = key.lastIndexOf('node_modules/');
    if (at < 0) continue;
    const name = key.slice(at + 'node_modules/'.length);
    if (entry.link) {
      if (expected[entry.resolved] !== name) errors.push(`package-lock.json: ${key} links to ${entry.resolved}, which isn't the workspace named ${name}`);
      continue;
    }
    if (!entry.resolved) {
      if (!entry.inBundle) errors.push(`package-lock.json: ${key} has no "resolved" URL`);
      continue;
    }
    const from = tarballName(entry.resolved);
    if (!from) errors.push(`package-lock.json: ${key} must come from ${REGISTRY} (got ${entry.resolved})`);
    else if (from !== name) errors.push(`package-lock.json: ${key} is installed from the "${from}" package; aliases aren't allowed`);
  }

  for (const { path, mode } of files) {
    const base = path.split('/').pop();
    if (mode === '120000') errors.push(`${path}: symlinks aren't allowed in this repo`);
    if (/^(\.env|\.dev\.vars)(\..+)?$/.test(base) && !base.endsWith('.example')) errors.push(`${path}: secrets files must not be committed`);
    if (path.split('/').includes('.wrangler')) errors.push(`${path}: .wrangler/ is wrangler's local state and must not be committed`);
    // The bundler would take packages from here instead of the installed ones (an SDK of an app's own, say).
    if (path.split('/').includes('node_modules')) errors.push(`${path}: node_modules/ must not be committed`);
    // npm would install from these instead of package-lock.json / with other settings.
    if (base === 'npm-shrinkwrap.json') errors.push(`${path}: npm-shrinkwrap.json isn't allowed (use package-lock.json)`);
    if (base === '.npmrc' && path !== '.npmrc') errors.push(`${path}: only the repo root may have an .npmrc`);
  }

  return errors;
}

/** Reads the real repo: package.json files on disk and `git ls-files`. */
export function readRepo(root) {
  const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
  const workspaces = {};
  for (const glob of WORKSPACE_GLOBS) {
    const dirs = glob.endsWith('/*')
      ? (existsSync(join(root, glob.slice(0, -2))) ? readdirSync(join(root, glob.slice(0, -2)), { withFileTypes: true }) : [])
          .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
          .map((d) => `${glob.slice(0, -2)}/${d.name}`)
      : [glob];
    for (const dir of dirs) if (existsSync(join(root, dir, 'package.json'))) workspaces[dir] = read(`${dir}/package.json`);
  }
  const files = execFileSync('git', ['ls-files', '-s', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const [meta, path] = line.split('\t');
      return { mode: meta.split(' ')[0], path };
    });
  const npmrc = existsSync(join(root, '.npmrc')) ? readFileSync(join(root, '.npmrc'), 'utf8') : null;
  return { rootPackage: read('package.json'), workspaces, lock: read('package-lock.json'), files, npmrc };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const errors = checkWorkspace(readRepo(root));
  if (errors.length) {
    console.error(errors.map((e) => `✗ ${e}`).join('\n'));
    process.exit(1);
  }
  console.log('workspace: package names, lockfile sources and tracked files OK');
}
