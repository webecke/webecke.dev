import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { affectsNoApp, appsToBuild } from '../changed-apps';
import type { AppPlan } from '../check-apps';

const plan = (slug: string): AppPlan => ({ slug, migrate: true, build: true, assets: true });
const PLAN = [plan('chess'), plan('recipes'), plan('wedding')];
const slugs = (changed: string[]) => appsToBuild(PLAN, changed).map((a) => a.slug);

describe('changed-apps', () => {
  it("builds only the apps whose own folders changed", () => {
    expect(slugs(['apps/recipes/src/App.tsx'])).toEqual(['recipes']);
    expect(slugs(['apps/wedding/README.md', 'apps/chess/package.json'])).toEqual(['chess', 'wedding']);
  });

  it('builds every app when shared code changes', () => {
    for (const shared of [
      'packages/sdk/src/token.ts',
      'packages/ui/src/button.tsx',
      'platform/gate/src/gate.ts',
      'scripts/check-apps.ts',
      'package-lock.json',
      'package.json',
      '.github/workflows/test.yml',
      '.nvmrc',
      '.npmrc',
      'tsconfig.base.json',
      'apps/tsconfig.json', // a file directly in apps/, not inside an app
    ]) {
      expect(slugs(['apps/recipes/src/App.tsx', shared]), shared).toEqual(['chess', 'recipes', 'wedding']);
    }
  });

  it("builds none for changes that can't affect an app", () => {
    expect(slugs(['docs/platform-spec.md', 'site/src/App.js', 'apps/_template/src/App.tsx', 'AGENTS.md', 'README.md'])).toEqual([]);
    expect(slugs([])).toEqual([]);
    expect(slugs(['', '  '])).toEqual([]);
  });

  it("builds an app moved into or out of another's folder (both paths are listed)", () => {
    expect(slugs(['apps/chess/src/clock.ts', 'apps/wedding/src/clock.ts'])).toEqual(['chess', 'wedding']);
  });

  it('skips a removed app, which has nothing left to build', () => {
    expect(slugs(['apps/oldapp/src/index.ts'])).toEqual([]);
    expect(slugs(['apps/oldapp/src/index.ts', 'apps/chess/src/a.ts'])).toEqual(['chess']);
  });

  it('only exempts what it names', () => {
    expect(affectsNoApp('docs/deploying.md')).toBe(true);
    expect(affectsNoApp('AGENTS.md')).toBe(true);
    expect(affectsNoApp('packages/sdk/README.md')).toBe(false); // inside shared code
    expect(affectsNoApp('apps/_templates/x.ts')).toBe(false);
    expect(affectsNoApp('docsx/a.md')).toBe(false);
    expect(affectsNoApp('apps/recipes/README.md')).toBe(false);
  });

  it('prints the plan entries to build as one line of JSON', () => {
    const dir = mkdtempSync(join(tmpdir(), 'changed-apps-'));
    try {
      writeFileSync(join(dir, 'plan.json'), JSON.stringify(PLAN));
      writeFileSync(join(dir, 'changed.txt'), 'apps/wedding/src/a.ts\ndocs/x.md\n');
      const script = join(__dirname, '..', 'changed-apps.ts');
      const tsx = join(__dirname, '..', '..', 'node_modules', 'tsx', 'dist', 'cli.mjs');
      const out = execFileSync(process.execPath, [tsx, script, '--plan', join(dir, 'plan.json'), '--changed', join(dir, 'changed.txt')], { encoding: 'utf8' });
      expect(out.trim().split('\n')).toHaveLength(1);
      expect(JSON.parse(out)).toEqual([plan('wedding')]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
