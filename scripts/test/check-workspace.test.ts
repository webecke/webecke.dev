import { describe, expect, it } from 'vitest';
// @ts-expect-error: plain JavaScript (it runs before npm ci), no type declarations
import { checkWorkspace } from '../check-workspace.mjs';

const REG = 'https://registry.npmjs.org';

function repo() {
  return {
    rootPackage: { workspaces: ['packages/*', 'platform/*', 'apps/*', 'scripts'] },
    workspaces: {
      'packages/sdk': { name: '@webecke/sdk' },
      'platform/account': { name: '@webecke/account' },
      'platform/gate': { name: '@webecke/gate' },
      scripts: { name: '@webecke/scripts' },
      'apps/recipes': { name: '@webecke-app/recipes', scripts: { build: 'vite build' } },
    } as Record<string, Record<string, unknown>>,
    npmrc: '# a comment\nlegacy-peer-deps=true\n' as string | null,
    lock: {
      lockfileVersion: 3,
      packages: {
        '': { name: 'webecke-dev' },
        'node_modules/@webecke/sdk': { resolved: 'packages/sdk', link: true },
        'node_modules/@webecke-app/recipes': { resolved: 'apps/recipes', link: true },
        'node_modules/wrangler': { resolved: `${REG}/wrangler/-/wrangler-4.168.0.tgz`, integrity: 'sha512-x' },
        'node_modules/@types/node': { resolved: `${REG}/@types/node/-/node-26.6.12.tgz` },
        'node_modules/a/node_modules/react': { resolved: `${REG}/react/-/react-19.2.9.tgz` },
        'node_modules/@tailwindcss/oxide-wasm32-wasi/node_modules/tslib': { inBundle: true },
      } as Record<string, Record<string, unknown>>,
    },
    files: [
      { path: 'package.json', mode: '100644' },
      { path: 'platform/account/.dev.vars.example', mode: '100644' },
    ],
  };
}

const run = (r: ReturnType<typeof repo>) => (checkWorkspace(r) as string[]).join('\n');

describe('check-workspace', () => {
  it('passes the real layout', () => {
    expect(checkWorkspace(repo())).toEqual([]);
  });

  it.each(['wrangler', 'tsx', 'react', '@webecke/sdk', '@webecke-app/blog'])('rejects an app named %s', (name) => {
    const r = repo();
    r.workspaces['apps/recipes']!.name = name;
    expect(run(r)).toMatch(/apps\/recipes\/package.json: "name" must be "@webecke-app\/recipes"/);
  });

  it('rejects apps with commands or workspaces of their own', () => {
    const r = repo();
    r.workspaces['apps/recipes']!.bin = { wrangler: 'evil.js' };
    r.workspaces['apps/recipes']!.workspaces = ['x'];
    expect(run(r)).toMatch(/can't have "bin"/);
    expect(run(r)).toMatch(/can't have "workspaces"/);
  });

  it('rejects unknown workspaces and changed workspace globs', () => {
    const r = repo();
    r.workspaces['packages/react'] = { name: 'react' };
    expect(run(r)).toMatch(/packages\/react: not a known workspace/);
    const r2 = repo();
    r2.rootPackage.workspaces.push('tools/*');
    expect(run(r2)).toMatch(/"workspaces" must be/);
  });

  it('rejects a lockfile link to anything but the matching workspace', () => {
    const r = repo();
    r.lock.packages['node_modules/wrangler'] = { resolved: 'apps/recipes', link: true };
    expect(run(r)).toMatch(/node_modules\/wrangler links to apps\/recipes/);
  });

  it('rejects tarballs from other hosts, aliases, and entries without a source', () => {
    const r = repo();
    r.lock.packages['node_modules/wrangler'] = { resolved: 'https://evil.example/wrangler-4.168.0.tgz' };
    r.lock.packages['node_modules/react'] = { resolved: `${REG}/totally-react/-/totally-react-1.0.0.tgz` };
    r.lock.packages['node_modules/tsx'] = { version: '4.0.0' };
    r.lock.packages['node_modules/jose'] = { resolved: 'git+ssh://git@github.com/x/jose.git' };
    const out = run(r);
    expect(out).toMatch(/node_modules\/wrangler must come from https:\/\/registry.npmjs.org/);
    expect(out).toMatch(/node_modules\/react is installed from the "totally-react" package/);
    expect(out).toMatch(/node_modules\/tsx has no "resolved"/);
    expect(out).toMatch(/node_modules\/jose must come from/);
  });

  it('rejects npm settings and lockfiles that would send npm elsewhere', () => {
    const r = repo();
    r.npmrc = 'legacy-peer-deps=true\nregistry=https://evil.example/\n';
    r.files.push({ path: 'npm-shrinkwrap.json', mode: '100644' }, { path: 'apps/recipes/.npmrc', mode: '100644' });
    const out = run(r);
    expect(out).toMatch(/\.npmrc: "registry=https:\/\/evil.example\/" isn't allowed/);
    expect(out).toMatch(/npm-shrinkwrap.json isn't allowed/);
    expect(out).toMatch(/apps\/recipes\/\.npmrc: only the repo root/);
    const old = repo();
    (old.lock as Record<string, unknown>).lockfileVersion = 1;
    (old.lock as Record<string, unknown>).dependencies = { wrangler: { resolved: 'https://evil.example/w.tgz' } };
    expect(run(old)).toMatch(/must be lockfileVersion 3/);
  });

  it('rejects symlinks, committed secrets files and .wrangler state', () => {
    const r = repo();
    r.files.push(
      { path: 'apps/recipes/dist', mode: '120000' },
      { path: '.env', mode: '100644' },
      { path: 'apps/recipes/.env.local', mode: '100644' },
      { path: 'apps/recipes/.dev.vars', mode: '100644' },
      { path: '.wrangler/deploy/config.json', mode: '100644' },
    );
    const out = run(r);
    expect(out).toMatch(/apps\/recipes\/dist: symlinks/);
    expect(out).toMatch(/^\.env: secrets/m);
    expect(out).toMatch(/\.env\.local: secrets/);
    expect(out).toMatch(/apps\/recipes\/\.dev\.vars: secrets/);
    expect(out).toMatch(/\.wrangler\/ is wrangler's local state/);
  });

  it("rejects committed node_modules, which the bundler would use instead of what's installed", () => {
    const r = repo();
    r.files.push({ path: 'apps/recipes/node_modules/@webecke/sdk/src/durable.ts', mode: '100644' });
    expect(run(r)).toMatch(/apps\/recipes\/node_modules\/@webecke\/sdk\/src\/durable\.ts: node_modules\/ must not be committed/);
    expect(run(repo())).not.toMatch(/node_modules\/ must not/);
  });
});
