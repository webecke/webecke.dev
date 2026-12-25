/**
 * Gives each app with notifications its binding to the Notify Worker, during the deploy.
 *
 * An app turns notifications on with `"notify": true` in app.json, but can't declare
 * the binding itself: scripts/check-apps.ts refuses `services` in an app's wrangler.jsonc,
 * so no app can bind another Worker, or claim to be another app. The deploy writes it
 * after the checks, with the app's own slug in `props`, which is how Notify knows which
 * app is sending:
 *
 *   tsx scripts/app-notify.ts connect --plan plan.json
 *
 * `plan.json` comes from check-apps --plan. See docs/platform-spec.md, "Notifications".
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyEdits, modify, parse } from 'jsonc-parser';
import type { AppPlan } from './check-apps';

export const NOTIFY_WORKER = 'webecke-notify';

/** The one service binding an app may have, written only by the deploy. */
export function notifyBinding(slug: string) {
  return { binding: 'WEBECKE_NOTIFY', service: NOTIFY_WORKER, entrypoint: 'AppNotify', props: { app: slug } };
}

/** wrangler.jsonc text with the app's Notify binding as its only service binding. */
export function withNotifyBinding(text: string, slug: string): string {
  const config = parse(text) as Record<string, unknown> | undefined;
  // check-apps refuses these; never merge with one that slipped in.
  if (!config || 'services' in config) throw new Error(`apps/${slug}/wrangler.jsonc already has "services"; apps can't declare them`);
  const edits = modify(text, ['services'], [notifyBinding(slug)], { formattingOptions: { insertSpaces: true, tabSize: 2 } });
  return applyEdits(text, edits);
}

/** Writes the binding into apps/<slug>/wrangler.jsonc for each planned app with notifications. */
export function connectNotify(appsDir: string, plan: AppPlan[]): string[] {
  const connected: string[] = [];
  for (const app of plan) {
    if (!app.notify) continue;
    const file = join(appsDir, app.slug, 'wrangler.jsonc');
    writeFileSync(file, withNotifyBinding(readFileSync(file, 'utf8'), app.slug));
    connected.push(app.slug);
  }
  return connected;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const i = process.argv.indexOf('--plan');
  const planFile = i > 0 ? process.argv[i + 1] : undefined;
  if (process.argv[2] !== 'connect' || !planFile) throw new Error('usage: app-notify.ts connect --plan plan.json');
  const plan = JSON.parse(readFileSync(planFile, 'utf8')) as AppPlan[];
  const connected = connectNotify(join(root, 'apps'), plan);
  console.error(`notifications connected: ${connected.length ? connected.join(', ') : 'none'}`);
}
