import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lockfileDiff } from '../lockfile-diff';

const REG = 'https://registry.npmjs.org';
const tarball = (name: string, version: string, integrity = `sha512-${name}-${version}`) => ({ version, resolved: `${REG}/${name}/-/${name.split('/').pop()}-${version}.tgz`, integrity });

function base() {
  return {
    name: 'webecke-dev',
    lockfileVersion: 3,
    requires: true,
    packages: {
      '': { name: 'webecke-dev', workspaces: ['packages/*', 'platform/*', 'apps/*', 'scripts'] },
      'apps/_template': { name: '@webecke-app/template', dependencies: { react: '19.2.9' } },
      'apps/chess': { name: '@webecke-app/chess', dependencies: { react: '19.2.9' } },
      'apps/chess/node_modules/zod': tarball('zod', '3.0.0'),
      'node_modules/@webecke-app/chess': { resolved: 'apps/chess', link: true },
      'node_modules/@webecke-app/template': { resolved: 'apps/_template', link: true },
      'node_modules/@webecke/sdk': { resolved: 'packages/sdk', link: true },
      'node_modules/react': tarball('react', '19.2.9'),
      'node_modules/zod': tarball('zod', '4.0.0'),
      'packages/sdk': { name: '@webecke/sdk', version: '0.1.0' },
    } as Record<string, Record<string, unknown>>,
  };
}
type Lock = ReturnType<typeof base>;
const edit = (f: (l: Lock) => void): Lock => {
  const l = structuredClone(base());
  f(l);
  return l;
};
const addApp = (l: Lock, slug: string, deps: Record<string, string> = { react: '19.2.9' }) => {
  l.packages[`apps/${slug}`] = { name: `@webecke-app/${slug}`, dependencies: deps };
  l.packages[`node_modules/@webecke-app/${slug}`] = { resolved: `apps/${slug}`, link: true };
};

describe('lockfile-diff', () => {
  it('passes an unchanged lockfile', () => {
    expect(lockfileDiff(base(), base())).toEqual({ apps: [], problems: [] });
  });

  it('passes a new app’s own two entries', () => {
    const after = edit((l) => addApp(l, 'vroom'));
    expect(lockfileDiff(base(), after)).toEqual({ apps: ['vroom'], problems: [] });
    expect(lockfileDiff(base(), after, 'vroom')).toEqual({ apps: ['vroom'], problems: [] });
  });

  it('passes an app that changes, or is removed', () => {
    expect(lockfileDiff(base(), edit((l) => (l.packages['apps/chess']!.devDependencies = { vitest: '4.1.12' }))).problems).toEqual([]);
    const gone = edit((l) => {
      delete l.packages['apps/chess'];
      delete l.packages['apps/chess/node_modules/zod'];
      delete l.packages['node_modules/@webecke-app/chess'];
    });
    expect(lockfileDiff(base(), gone, 'chess')).toEqual({ apps: ['chess'], problems: [] });
  });

  it('passes a package under an app when the lockfile already has that exact tarball', () => {
    // Vroom wants zod 3, which chess already installs: same URL, same hash.
    const after = edit((l) => {
      addApp(l, 'vroom', { zod: '3.0.0' });
      l.packages['apps/vroom/node_modules/zod'] = tarball('zod', '3.0.0');
    });
    expect(lockfileDiff(base(), after, 'vroom')).toEqual({ apps: ['vroom'], problems: [] });
  });

  it('fails a package under an app that would be a new download', () => {
    const fresh = edit((l) => {
      addApp(l, 'vroom', { leftpad: '1.0.0' });
      l.packages['apps/vroom/node_modules/leftpad'] = tarball('leftpad', '1.0.0');
    });
    expect(lockfileDiff(base(), fresh, 'vroom').problems).toEqual(["apps/vroom/node_modules/leftpad: added, and its tarball isn't already in the lockfile"]);
    // A known URL with another hash is another file.
    const swapped = edit((l) => (l.packages['apps/chess/node_modules/zod'] = tarball('zod', '4.0.0', 'sha512-other')));
    expect(lockfileDiff(base(), swapped).problems).toHaveLength(1);
    // Neither is it fine without a hash, or as a link.
    const unhashed = edit((l) => (l.packages['apps/chess/node_modules/zod'] = { version: '4.0.0', resolved: `${REG}/zod/-/zod-4.0.0.tgz` }));
    expect(lockfileDiff(base(), unhashed).problems).toHaveLength(1);
    const linked = edit((l) => (l.packages['apps/chess/node_modules/zod'] = { resolved: 'packages/sdk', link: true }));
    expect(lockfileDiff(base(), linked).problems).toHaveLength(1);
  });

  it('fails a new or changed package everyone shares', () => {
    expect(lockfileDiff(base(), edit((l) => (l.packages['node_modules/leftpad'] = tarball('leftpad', '1.0.0')))).problems).toEqual(['node_modules/leftpad: added']);
    // Even an existing tarball: moving it to the top changes it for every workspace.
    expect(lockfileDiff(base(), edit((l) => (l.packages['node_modules/zod'] = tarball('zod', '3.0.0')))).problems).toEqual(['node_modules/zod: changed']);
    expect(lockfileDiff(base(), edit((l) => delete l.packages['node_modules/react'])).problems).toEqual(['node_modules/react: removed']);
  });

  it('fails an app link that points anywhere but the app', () => {
    for (const link of [{ resolved: 'packages/sdk', link: true }, { resolved: 'apps/vroom', link: true, integrity: 'sha512-x' }, { resolved: `${REG}/x/-/x-1.0.0.tgz` }]) {
      const after = edit((l) => {
        addApp(l, 'vroom');
        l.packages['node_modules/@webecke-app/vroom'] = link;
      });
      expect(lockfileDiff(base(), after).problems, JSON.stringify(link)).toEqual(['node_modules/@webecke-app/vroom: must link to apps/vroom and nothing else']);
    }
  });

  it('fails an app entry that isn’t the app’s own package.json', () => {
    const named = edit((l) => (l.packages['apps/vroom'] = { name: 'react' }));
    expect(lockfileDiff(base(), named).problems).toEqual(['apps/vroom: "name" must be "@webecke-app/vroom"']);
    const download = edit((l) => (l.packages['apps/vroom'] = { name: '@webecke-app/vroom', resolved: `${REG}/x/-/x-1.0.0.tgz` }));
    expect(lockfileDiff(base(), download).problems).toEqual(['apps/vroom: an app\'s entry can\'t have "resolved", "integrity" or "link"']);
  });

  it('fails changes to the template, the platform’s packages and the root', () => {
    expect(lockfileDiff(base(), edit((l) => (l.packages['apps/_template']!.dependencies = { leftpad: '1.0.0' }))).problems).toEqual(['apps/_template: changed']);
    expect(lockfileDiff(base(), edit((l) => (l.packages['node_modules/@webecke-app/template'] = { resolved: 'apps/_template', link: true, dev: true }))).problems).toEqual(['node_modules/@webecke-app/template: changed']);
    // The template's package is @webecke-app/template, but "template" is never an app.
    expect(lockfileDiff(base(), edit((l) => delete l.packages['node_modules/@webecke-app/template']))).toEqual({ apps: [], problems: ['node_modules/@webecke-app/template: removed'] });
    expect(lockfileDiff(base(), edit((l) => addApp(l, 'template'))).problems).toEqual(['apps/template: added', 'node_modules/@webecke-app/template: changed']);
    expect(lockfileDiff(base(), edit((l) => (l.packages['packages/sdk']!.version = '0.2.0'))).problems).toEqual(['packages/sdk: changed']);
    expect(lockfileDiff(base(), edit((l) => (l.packages['']!.workspaces = ['apps/*']))).problems).toEqual(['(the root package): changed']);
    expect(lockfileDiff(base(), edit((l) => (l.lockfileVersion = 2))).problems).toEqual(['"lockfileVersion" changed']);
  });

  it('with --app, fails entries of any other app', () => {
    const after = edit((l) => {
      addApp(l, 'vroom');
      addApp(l, 'recipes');
    });
    expect(lockfileDiff(base(), after).problems).toEqual([]);
    expect(lockfileDiff(base(), after, 'vroom')).toEqual({ apps: ['recipes', 'vroom'], problems: ['apps/recipes: changed too, not only apps/vroom'] });
  });

  it('passes a new app added to the real lockfile, as npm writes it', () => {
    const real = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'package-lock.json'), 'utf8')) as Lock;
    const before = structuredClone(real);
    delete before.packages['apps/couchlog'];
    delete before.packages['node_modules/@webecke-app/couchlog'];
    expect(lockfileDiff(before, real, 'couchlog')).toEqual({ apps: ['couchlog'], problems: [] });
  });
});
