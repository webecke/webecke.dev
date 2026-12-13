/**
 * npm run new-app <slug> [-- --name "Display name"]
 *
 * Makes apps/<slug>/ from apps/_template/: a family-only React app with its own D1
 * database, the shared webecke.dev look, and an AGENTS.md for whoever works on it.
 * Then installs it into the workspace and runs the deploy's app checks.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESERVED_SLUGS, isValidSlug } from '@webecke/sdk';

export const TEMPLATE_DIR = '_template';
const TEMPLATE_SLUG = 'template';

/** Never copied: installs, builds, wrangler's local state, local secrets. */
const SKIP = new Set(['node_modules', 'dist', '.wrangler', '.dev.vars']);

/** "family-recipes" → "Family Recipes". */
export function defaultName(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}

export function slugProblem(slug: string, appsDir: string): string | null {
  if (!isValidSlug(slug)) {
    return RESERVED_SLUGS.includes(slug)
      ? `"${slug}" is taken by the platform`
      : `"${slug}" can't be an app's address: use 1–32 lowercase letters, digits and dashes, starting and ending with a letter or digit`;
  }
  if (slug === TEMPLATE_SLUG) return `"${slug}" is the template's own name`;
  if (existsSync(join(appsDir, slug))) return `apps/${slug} already exists`;
  return null;
}

/** Replaces `from` with `to` in a file, and fails loudly if the template changed underneath. */
function edit(file: string, replacements: [string | RegExp, string][]): void {
  let text = readFileSync(file, 'utf8');
  for (const [from, to] of replacements) {
    const next = text.replace(from, to);
    if (next === text) throw new Error(`new-app: couldn't find ${String(from)} in ${file}; update scripts/new-app.ts to match the template`);
    text = next;
  }
  writeFileSync(file, text);
}

/** Copies the template to apps/<slug> and fills in its names. Returns the new folder. */
export function createApp(appsDir: string, slug: string, name = defaultName(slug)): string {
  const problem = slugProblem(slug, appsDir);
  if (problem) throw new Error(problem);
  if (!name.trim() || name.length > 60 || /[<>"\\\n]/.test(name)) throw new Error('The name must be 1–60 characters, without < > " or \\');

  const from = join(appsDir, TEMPLATE_DIR);
  const to = join(appsDir, slug);
  cpSync(from, to, {
    recursive: true,
    filter: (src) => !relative(from, src).split(sep).some((part) => SKIP.has(part)),
  });

  const worker = `webecke-app-${slug}`;
  edit(join(to, 'app.json'), [[`"slug": "${TEMPLATE_SLUG}"`, `"slug": "${slug}"`], [/"name": "[^"]*"/, `"name": ${JSON.stringify(name)}`]]);
  edit(join(to, 'package.json'), [
    [`"name": "@webecke-app/${TEMPLATE_SLUG}"`, `"name": "@webecke-app/${slug}"`],
    [`webecke-app-${TEMPLATE_SLUG} --local`, `${worker} --local`],
  ]);
  edit(join(to, 'wrangler.jsonc'), [
    [`"name": "webecke-app-${TEMPLATE_SLUG}"`, `"name": "${worker}"`],
    [`"database_name": "webecke-app-${TEMPLATE_SLUG}"`, `"database_name": "${worker}"`],
  ]);
  edit(join(to, 'index.html'), [[/<title>[^<]*<\/title>/, `<title>${name} · webecke.dev</title>`]]);
  edit(join(to, 'AGENTS.md'), [[/^# .*$/m, `# ${name} (${slug}.webecke.dev)`]]);
  return to;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  const nameAt = args.indexOf('--name');
  const name = nameAt >= 0 ? args.splice(nameAt, 2)[1] : undefined;
  const slug = args[0];
  if (!slug || args.length !== 1) {
    console.error('Usage: npm run new-app <slug> [-- --name "Display name"]\n  e.g. npm run new-app recipes -- --name "Family Recipes"');
    process.exit(1);
  }
  try {
    createApp(join(root, 'apps'), slug, name);
  } catch (e) {
    console.error(`✗ ${(e as Error).message}`);
    process.exit(1);
  }
  console.log(`✓ Made apps/${slug}. Installing it into the workspace…`);
  const run = (cmd: string, cmdArgs: string[]) => spawnSync(cmd, cmdArgs, { cwd: root, stdio: 'inherit' }).status === 0;
  if (!run('npm', ['install', '--no-audit', '--no-fund']) || !run('npx', ['tsx', 'scripts/check-apps.ts'])) process.exit(1);
  console.log(`
Next:
  cd apps/${slug} && npm run dev     # then open http://localhost:5173
  Read apps/${slug}/AGENTS.md before changing things.
  It goes live at https://${slug}.webecke.dev when it's merged to main, for the family group.`);
}
