/**
 * Renders each app's icon.svg as the PNG Account shows on "Your apps", into
 * platform/account/public/app-icons/<slug>.png (not committed; rebuilt every time).
 *
 * Account serves PNGs only, never an app's SVG: an SVG opened on its own can run
 * script, and it would run on account.webecke.dev. Apps without an icon.svg get no
 * file, and Account shows the first letter of their name instead. Fails (exit 1) on
 * an icon check-apps would refuse.
 *
 *   npx tsx scripts/app-icons.ts
 *
 * Account's `npm run dev` and `npm run deploy` run it, and so does the deploy workflow.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACCOUNT_ICON_SIZE, ICON_FILE, IconError, renderIcon } from '@webecke/ui/icons';
import { buildRegistry } from './gen-registry';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Renders every app's icon into `outDir`, replacing what was there. Returns the slugs rendered. */
export async function renderAppIcons(appsDir: string, outDir: string): Promise<{ rendered: string[]; errors: string[] }> {
  const { registry, errors } = buildRegistry(appsDir);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const rendered: string[] = [];
  for (const app of registry.apps) {
    if (!app.icon) continue;
    const file = join(appsDir, app.slug, ICON_FILE);
    if (!existsSync(file)) continue;
    try {
      const { png } = await renderIcon(readFileSync(file), { png: ACCOUNT_ICON_SIZE });
      writeFileSync(join(outDir, `${app.slug}.png`), png);
      rendered.push(app.slug);
    } catch (err) {
      errors.push(err instanceof IconError ? `apps/${app.slug}: ${err.message}` : `apps/${app.slug}: ${ICON_FILE} ${(err as Error).message}`);
    }
  }
  return { rendered, errors };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = join(root, 'platform', 'account', 'public', 'app-icons');
  const { rendered, errors } = await renderAppIcons(join(root, 'apps'), out);
  if (errors.length) {
    console.error(errors.map((e) => `✗ ${e}`).join('\n'));
    process.exit(1);
  }
  console.log(`app icons: ${rendered.length ? rendered.join(', ') : 'none'} → platform/account/public/app-icons/`);
}
