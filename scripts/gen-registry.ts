/**
 * Builds platform/registry.json from every apps/<slug>/app.json.
 *
 * The gate and the account service bundle this file, so they agree on which
 * apps exist and who may open them. Fails (exit 1) on any invalid app.json, so
 * a bad config never deploys.
 *
 *   npx tsx scripts/gen-registry.ts            # write platform/registry.json
 *   npx tsx scripts/gen-registry.ts --check    # validate only
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAppConfig } from '@webecke/sdk/access';
import type { AppConfig } from '@webecke/sdk';
import { ICON_FILE } from '@webecke/ui/icons';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appsDir = join(root, 'apps');
const out = join(root, 'platform', 'registry.json');

/** An app as the gate and Account see it: its app.json, plus what the build found. */
export interface RegistryApp extends AppConfig {
  /** It has an icon.svg; Account shows it on "Your apps" (scripts/app-icons.ts renders it). */
  icon?: true;
}

export interface Registry {
  apps: RegistryApp[];
}

export function buildRegistry(dir: string): { registry: Registry; errors: string[] } {
  const errors: string[] = [];
  const apps: RegistryApp[] = [];
  const folders = existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('_') && !d.name.startsWith('.'))
    : [];
  for (const folder of folders.map((d) => d.name).sort()) {
    const file = join(dir, folder, 'app.json');
    if (!existsSync(file)) {
      errors.push(`apps/${folder}: missing app.json`);
      continue;
    }
    let app: AppConfig;
    try {
      app = JSON.parse(readFileSync(file, 'utf8')) as AppConfig;
    } catch (err) {
      errors.push(`apps/${folder}/app.json: invalid JSON (${(err as Error).message})`);
      continue;
    }
    for (const e of validateAppConfig(app)) errors.push(`apps/${folder}/app.json: ${e}`);
    if (app && app.slug !== folder) errors.push(`apps/${folder}/app.json: slug ${JSON.stringify(app.slug)} must match the folder name`);
    apps.push({
      slug: app.slug,
      name: app.name ?? app.slug,
      access: app.access ?? ['family'],
      ...(app.publicPaths ? { publicPaths: app.publicPaths } : {}),
      ...(app.humanCheck ? { humanCheck: app.humanCheck } : {}),
      ...(app.notify === true ? { notify: true as const } : {}),
      ...(existsSync(join(dir, folder, ICON_FILE)) ? { icon: true as const } : {}),
    });
  }
  return { registry: { apps }, errors };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { registry, errors } = buildRegistry(appsDir);
  if (errors.length) {
    console.error(errors.map((e) => `✗ ${e}`).join('\n'));
    process.exit(1);
  }
  if (!process.argv.includes('--check')) {
    writeFileSync(out, `${JSON.stringify(registry, null, 2)}\n`);
    console.log(`registry: ${registry.apps.length} app(s) → platform/registry.json`);
  }
}
