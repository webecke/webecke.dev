import type { AppConfig } from '@webecke/sdk';
import data from '../../registry.json';

/** An app: its app.json, plus whether it has an icon (public/app-icons/<slug>.png). */
export interface RegistryApp extends AppConfig {
  icon?: true;
}

/** Every app, from apps/<slug>/app.json (built by scripts/gen-registry.ts). */
export interface Registry {
  apps: RegistryApp[];
}

export const registry = data as Registry;

export function findApp(reg: Registry, slug: string | null | undefined): RegistryApp | null {
  if (!slug) return null;
  return reg.apps.find((a) => a.slug === slug) ?? null;
}
