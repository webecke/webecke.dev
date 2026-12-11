import type { AppConfig } from '@webecke/sdk';
import data from '../../registry.json';

/** Every app, from apps/<slug>/app.json (built by scripts/gen-registry.ts). */
export interface Registry {
  apps: AppConfig[];
}

export const registry = data as Registry;

export function findApp(reg: Registry, slug: string | null | undefined): AppConfig | null {
  if (!slug) return null;
  return reg.apps.find((a) => a.slug === slug) ?? null;
}
