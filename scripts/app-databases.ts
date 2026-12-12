/**
 * Connects each app to its own D1 database during the deploy.
 *
 * An app names its database (`webecke-app-<slug>`) but never gives its id:
 * scripts/check-apps.ts rejects `database_id`. So an app can't point at another
 * app's data, and nobody has to create a database by hand. The deploy:
 *
 *   1. creates any database that doesn't exist yet:
 *        tsx scripts/app-databases.ts missing --d1 d1.json --plan plan.json
 *      prints their names, one per line, for `wrangler d1 create`;
 *   2. writes each app's database id into its wrangler.jsonc, looked up in
 *      Cloudflare's list by that exact name:
 *        tsx scripts/app-databases.ts connect --d1 d1.json --plan plan.json
 *
 * `d1.json` is `wrangler d1 list --json`; `plan.json` comes from check-apps --plan.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyEdits, modify } from 'jsonc-parser';
import { workerName, type AppPlan } from './check-apps';

/** One entry of `wrangler d1 list --json`. */
export interface D1Database {
  uuid: string;
  name: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The databases the planned apps need that Cloudflare doesn't have yet. */
export function missingDatabases(plan: AppPlan[], d1: D1Database[]): string[] {
  const have = new Set(d1.map((d) => d.name));
  return plan.filter((a) => a.migrate && !have.has(workerName(a.slug))).map((a) => workerName(a.slug));
}

/** The id of the app's own database, by exact name. Throws unless there is exactly one. */
export function databaseIdFor(slug: string, d1: D1Database[]): string {
  const name = workerName(slug);
  const matches = d1.filter((d) => d.name === name);
  if (matches.length !== 1) throw new Error(`expected one D1 database named "${name}", found ${matches.length}`);
  const id = matches[0]!.uuid;
  if (!UUID.test(id)) throw new Error(`D1 database "${name}" has an unexpected id: ${JSON.stringify(id)}`);
  return id;
}

/** wrangler.jsonc text with the (only) database's id set, comments and formatting kept. */
export function withDatabaseId(text: string, id: string): string {
  const edits = modify(text, ['d1_databases', 0, 'database_id'], id, { formattingOptions: { insertSpaces: true, tabSize: 2 } });
  return applyEdits(text, edits);
}

/** Writes each planned app's database id into apps/<slug>/wrangler.jsonc. */
export function connectDatabases(appsDir: string, plan: AppPlan[], d1: D1Database[]): string[] {
  const connected: string[] = [];
  for (const app of plan) {
    if (!app.migrate) continue;
    const file = join(appsDir, app.slug, 'wrangler.jsonc');
    writeFileSync(file, withDatabaseId(readFileSync(file, 'utf8'), databaseIdFor(app.slug, d1)));
    connected.push(app.slug);
  }
  return connected;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const arg = (name: string) => {
    const i = process.argv.indexOf(name);
    const value = i > 0 ? process.argv[i + 1] : undefined;
    if (!value) throw new Error(`usage: app-databases.ts missing|connect --d1 d1.json --plan plan.json (no ${name})`);
    return value;
  };
  const d1 = JSON.parse(readFileSync(arg('--d1'), 'utf8')) as D1Database[];
  const plan = JSON.parse(readFileSync(arg('--plan'), 'utf8')) as AppPlan[];
  const command = process.argv[2];
  if (command === 'missing') {
    for (const name of missingDatabases(plan, d1)) console.log(name);
  } else if (command === 'connect') {
    const connected = connectDatabases(join(root, 'apps'), plan, d1);
    console.error(`databases connected: ${connected.length ? connected.join(', ') : 'none'}`);
  } else {
    throw new Error('usage: app-databases.ts missing|connect --d1 d1.json --plan plan.json');
  }
}
