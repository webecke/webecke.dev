import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'jsonc-parser';
import { afterEach, describe, expect, it } from 'vitest';
import { connectNotify, withNotifyBinding } from '../app-notify';
import type { AppPlan } from '../check-apps';

const plan = (slug: string, notify: boolean): AppPlan => ({ slug, migrate: false, build: true, assets: true, notify });

const WRANGLER = `// Chores
{
  "name": "webecke-app-chores",
  "main": "src/index.ts", // the Worker
  "workers_dev": false,
}
`;

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

describe('app-notify', () => {
  it('adds the one Notify binding, naming the app in props, and keeps comments', () => {
    const text = withNotifyBinding(WRANGLER, 'chores');
    expect(parse(text).services).toEqual([{ binding: 'WEBECKE_NOTIFY', service: 'webecke-notify', entrypoint: 'AppNotify', props: { app: 'chores' } }]);
    expect(text).toContain('// the Worker');
    expect(parse(text).name).toBe('webecke-app-chores');
  });

  it('refuses a config that already has services (check-apps should have stopped it)', () => {
    const sneaky = WRANGLER.replace('"workers_dev": false,', '"workers_dev": false, "services": [{ "binding": "X", "service": "webecke-account" }],');
    expect(() => withNotifyBinding(sneaky, 'chores')).toThrow(/already has "services"/);
  });

  it('connects only the planned apps with notifications, each with its own slug', () => {
    const root = mkdtempSync(join(tmpdir(), 'app-notify-'));
    dirs.push(root);
    for (const slug of ['chores', 'quiet']) {
      mkdirSync(join(root, slug));
      writeFileSync(join(root, slug, 'wrangler.jsonc'), WRANGLER.replace(/chores/g, slug));
    }
    expect(connectNotify(root, [plan('chores', true), plan('quiet', false)])).toEqual(['chores']);
    expect(parse(readFileSync(join(root, 'chores', 'wrangler.jsonc'), 'utf8')).services[0].props).toEqual({ app: 'chores' });
    expect(parse(readFileSync(join(root, 'quiet', 'wrangler.jsonc'), 'utf8')).services).toBeUndefined();
  });
});
