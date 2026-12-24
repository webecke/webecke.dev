import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { ciScope, type ScopeInput } from '../ci-scope';

const input = (changed: string[], over: Partial<ScopeInput> = {}): ScopeInput => ({
  changed,
  appExists: () => true,
  lockfile: () => ({ apps: [], problems: [] }),
  ...over,
});

describe('ciScope', () => {
  it('scopes a change inside one app to that app', () => {
    expect(ciScope(input(['apps/potatoes/src/App.tsx', 'apps/potatoes/app.json']))).toEqual({ apps: ['potatoes'], platform: true, reason: 'only apps/potatoes changed' });
  });

  it('scopes an app plus its own lockfile entries to that app', () => {
    const scope = ciScope(input(['apps/potatoes/package.json', 'package-lock.json'], { lockfile: () => ({ apps: ['potatoes'], problems: [] }) }));
    expect(scope.apps).toEqual(['potatoes']);
  });

  it('checks everything when the lockfile changes more than the app’s own entries', () => {
    const scope = ciScope(input(['apps/potatoes/package.json', 'package-lock.json'], { lockfile: () => ({ apps: ['potatoes'], problems: ['node_modules/leftpad: added'] }) }));
    expect(scope.apps).toBeNull();
    expect(scope.reason).toContain('node_modules/leftpad: added');
  });

  it('checks everything when the lockfile changes an app whose files didn’t change', () => {
    const scope = ciScope(input(['apps/potatoes/package.json', 'package-lock.json'], { lockfile: () => ({ apps: ['cheese', 'potatoes'], problems: [] }) }));
    expect(scope.apps).toBeNull();
    expect(scope.reason).toContain('apps/cheese: changed too');
  });

  it('doesn’t look at the lockfile when it didn’t change', () => {
    const scope = ciScope(input(['apps/potatoes/src/App.tsx'], { lockfile: () => ({ apps: [], problems: ['should not be asked'] }) }));
    expect(scope.apps).toEqual(['potatoes']);
  });

  it('scopes a change to several apps to those apps', () => {
    expect(ciScope(input(['apps/potatoes/a.ts', 'apps/cheese/b.ts', 'apps/potatoes/c.ts']))).toEqual({ apps: ['cheese', 'potatoes'], platform: false, reason: 'only apps/cheese, apps/potatoes changed' });
  });

  it('checks everything when one of several apps was removed', () => {
    expect(ciScope(input(['apps/potatoes/a.ts', 'apps/cheese/b.ts'], { appExists: (s) => s !== 'potatoes' })).apps).toBeNull();
  });

  it.each([
    ['packages/sdk/src/index.ts'],
    ['platform/gate/src/index.ts'],
    ['platform/account/src/app.tsx'],
    ['scripts/check-apps.ts'],
    ['scripts/ci-scope.ts'],
    ['.github/workflows/test.yml'],
    ['docs/platform-spec.md'],
    ['AGENTS.md'],
    ['package.json'],
    ['site/src/App.js'],
    ['apps/_template/src/App.tsx'],
    ['apps/README.md'],
    ['apps/potatoes'],
    ['apps/Potatoes/a.ts'],
    ['apps/template/a.ts'],
    ['apps/../packages/sdk/a.ts'],
  ])('checks everything when %s changes, even alongside an app', (file) => {
    expect(ciScope(input([file])).apps).toBeNull();
    expect(ciScope(input(['apps/potatoes/src/App.tsx', file])).apps).toBeNull();
  });

  it('leaves Account and the gate alone unless an app.json or icon.svg changed', () => {
    const platform = (...files: string[]) => ciScope(input(files)).platform;
    expect(platform('apps/potatoes/src/App.tsx', 'apps/potatoes/wrangler.jsonc', 'apps/cheese/migrations/0002.sql')).toBe(false);
    expect(platform('apps/potatoes/src/app.json', 'apps/potatoes/public/icon.svg')).toBe(false);
    expect(platform('apps/potatoes/src/App.tsx', 'apps/potatoes/app.json')).toBe(true);
    expect(platform('apps/potatoes/a.ts', 'apps/cheese/icon.svg')).toBe(true);
    expect(platform('platform/gate/src/index.ts')).toBe(true);
    expect(platform('package-lock.json')).toBe(true);
    expect(platform()).toBe(true);
  });

  it('checks everything when only the lockfile changes', () => {
    expect(ciScope(input(['package-lock.json']))).toEqual({ apps: null, platform: true, reason: 'only package-lock.json changed' });
  });

  it('checks everything when nothing changed', () => {
    expect(ciScope(input([])).apps).toBeNull();
  });

  it('checks everything when the app was removed', () => {
    const scope = ciScope(input(['apps/potatoes/package.json', 'apps/potatoes/src/App.tsx'], { appExists: () => false }));
    expect(scope.apps).toBeNull();
    expect(scope.reason).toContain('removed');
  });
});

/**
 * The CI sandbox has no git, so `npm test` there skips these. test.yml runs this file
 * again outside the sandbox with CI_SCOPE_GIT_TESTS=1, where they must run.
 */
let hasGit = true;
try {
  execFileSync('git', ['--version'], { stdio: 'ignore' });
} catch {
  hasGit = false;
}

describe.skipIf(!hasGit && !process.env.CI_SCOPE_GIT_TESTS)('ci-scope.ts in a git repo', () => {
  const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'ci-scope.ts');
  const tsx = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'node_modules', 'tsx', 'dist', 'cli.mjs');
  let dir = '';
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = '';
  });

  const lock = (apps: string[], extra: Record<string, unknown> = {}) =>
    `${JSON.stringify({
      name: 'webecke-dev',
      lockfileVersion: 3,
      requires: true,
      packages: {
        '': { name: 'webecke-dev' },
        ...Object.fromEntries(apps.flatMap((a) => [[`apps/${a}`, { name: `@webecke-app/${a}` }], [`node_modules/@webecke-app/${a}`, { resolved: `apps/${a}`, link: true }]])),
        ...extra,
      },
    }, null, 2)}\n`;

  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
  const write = (file: string, text: string) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  };

  /**
   * A main branch with two apps, a pull request branch that makes `change`, and
   * GitHub's merge commit (main, then the pull request) checked out, as
   * actions/checkout leaves it.
   */
  function pullRequest(change: () => void) {
    dir = mkdtempSync(join(tmpdir(), 'ci-scope-'));
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'ci@example.com');
    git('config', 'user.name', 'CI');
    git('config', 'commit.gpgsign', 'false');
    write('package-lock.json', lock(['cheese', 'potatoes']));
    write('apps/cheese/package.json', '{}\n');
    write('apps/potatoes/package.json', '{}\n');
    write('packages/sdk/index.ts', 'export {};\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'main');
    git('checkout', '-q', '-b', 'pr');
    change();
    git('add', '-A');
    git('commit', '-q', '-m', 'pr');
    // main moves on meanwhile: its own changes aren't the pull request's.
    git('checkout', '-q', 'main');
    write('apps/cheese/later.ts', 'export {};\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'main moves on');
    git('checkout', '-q', '--detach', 'main');
    git('merge', '-q', '--no-ff', '--no-edit', 'pr');
  }

  const run = (...args: string[]) => execFileSync(process.execPath, [tsx, script, ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

  it('prints the app for a pull request that only changes it', () => {
    pullRequest(() => write('apps/potatoes/src/App.tsx', 'export {};\n'));
    expect(run('--event', 'pull_request')).toBe('potatoes');
  });

  it('prints the app for a new app with its own lockfile entries', () => {
    pullRequest(() => {
      write('apps/fries/package.json', '{}\n');
      write('package-lock.json', lock(['cheese', 'fries', 'potatoes']));
    });
    expect(run('--event', 'pull_request')).toBe('fries');
  });

  it('prints nothing when the lockfile gains a new package', () => {
    pullRequest(() => {
      write('apps/potatoes/src/App.tsx', 'export {};\n');
      write('package-lock.json', lock(['cheese', 'potatoes'], { 'node_modules/leftpad': { version: '1.0.0', resolved: 'https://registry.npmjs.org/leftpad/-/leftpad-1.0.0.tgz', integrity: 'sha512-x' } }));
    });
    expect(run('--event', 'pull_request')).toBe('');
  });

  it('prints nothing for a pull request that changes platform code', () => {
    pullRequest(() => {
      write('apps/potatoes/src/App.tsx', 'export {};\n');
      write('packages/sdk/index.ts', 'export const x = 1;\n');
    });
    expect(run('--event', 'pull_request')).toBe('');
  });

  it('prints nothing when a file moves from the platform into an app', () => {
    // Git would list only the new path, inside the app, if it followed renames.
    pullRequest(() => git('mv', 'packages/sdk/index.ts', 'apps/potatoes/index.ts'));
    expect(run('--event', 'pull_request')).toBe('');
  });

  it('prints nothing when the app is removed', () => {
    pullRequest(() => git('rm', '-q', 'apps/potatoes/package.json'));
    expect(run('--event', 'pull_request')).toBe('');
  });

  it('prints nothing for anything but a pull request', () => {
    pullRequest(() => write('apps/potatoes/src/App.tsx', 'export {};\n'));
    expect(run('--event', 'push')).toBe('');
    expect(run('--event', 'workflow_dispatch')).toBe('');
    expect(run()).toBe('');
  });

  it('prints nothing when HEAD isn’t a merge commit', () => {
    pullRequest(() => write('apps/potatoes/src/App.tsx', 'export {};\n'));
    git('checkout', '-q', 'pr');
    expect(run('--event', 'pull_request')).toBe('');
  });

  it('compares with a branch locally, with --base', () => {
    pullRequest(() => write('apps/potatoes/src/App.tsx', 'export {};\n'));
    git('checkout', '-q', 'pr');
    expect(run('--base', 'main')).toBe('potatoes');
  });

  it('covers every commit since --base, as a deploy does', () => {
    pullRequest(() => write('apps/potatoes/src/App.tsx', 'export {};\n'));
    // main~1 is live; "main moves on" (cheese) never deployed, and the pull request merged after it.
    expect(run('--event', 'push', '--base', 'main~1')).toBe('cheese potatoes');
    expect(run('--event', 'push', '--base', 'main')).toBe('potatoes');
  });

  it('says with --platform whether Account and the gate need deploying', () => {
    pullRequest(() => write('apps/potatoes/icon.svg', '<svg/>\n'));
    expect(run('--event', 'push', '--base', 'main~1', '--platform')).toBe('true');
    expect(run('--event', 'push', '--platform')).toBe('true');
    git('checkout', '-q', 'main');
    expect(run('--event', 'push', '--base', 'main~1', '--platform')).toBe('false');
  });

  it('prints nothing when platform code changed since --base', () => {
    pullRequest(() => write('packages/sdk/index.ts', 'export const x = 1;\n'));
    expect(run('--event', 'push', '--base', 'main~1')).toBe('');
  });
});
