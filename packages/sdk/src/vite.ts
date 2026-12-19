/**
 * `webeckeOffline()`: the Vite plugin that lets an app open with no signal. When the app
 * builds, it writes `dist/sw.js`: the platform's service worker (src/offline/sw.js),
 * filled in with this build's files and a version made from them. The page registers it
 * with `registerOffline()` from `@webecke/sdk/offline`.
 *
 * Every app that uses it gets its own service worker, with its own files; what the
 * worker does, and never does, is the same for all of them. See README.md, "Working
 * offline".
 *
 * Vite loads this file with Node, so it imports only Node's own modules and types.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

export const SW_FILE = 'sw.js';
/** How long a page may take to load before the saved copy answers instead. */
export const NAVIGATION_TIMEOUT_MS = 5000;

const PLACEHOLDERS = {
  version: 'const VERSION = __VERSION__;',
  files: 'const FILES = __FILES__;',
  reusable: 'const REUSABLE = __REUSABLE__;',
  timeout: 'const NAVIGATION_TIMEOUT_MS = __TIMEOUT__;',
} as const;

export interface OfflineBuild {
  /** Changes whenever any file does. */
  version: string;
  /** Every file to keep, as the paths the page asks for. The page itself is "/". */
  files: string[];
  /** The files whose names change with their contents, so a later build can reuse them. */
  reusable: string[];
}

/** The platform's service worker, as written. */
export function serviceWorkerSource(): string {
  return readFileSync(new URL('./offline/sw.js', import.meta.url), 'utf8');
}

/** The service worker filled in for one build, or null if `source` lacks a placeholder. */
export function fillServiceWorker(source: string, build: OfflineBuild, timeoutMs = NAVIGATION_TIMEOUT_MS): string | null {
  if (!Object.values(PLACEHOLDERS).every((p) => source.includes(p))) return null;
  return source
    .replace(PLACEHOLDERS.version, `const VERSION = ${JSON.stringify(build.version)};`)
    .replace(PLACEHOLDERS.files, `const FILES = ${JSON.stringify(build.files)};`)
    .replace(PLACEHOLDERS.reusable, `const REUSABLE = ${JSON.stringify(build.reusable)};`)
    .replace(PLACEHOLDERS.timeout, `const NAVIGATION_TIMEOUT_MS = ${Math.max(1, Math.floor(timeoutMs))};`);
}

/** Vite's names end in a hash of the contents: index-B3b4YujQ.js. */
const HASHED = /-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/;

/**
 * What a build keeps: every file it writes (by its name in dist/, `index.html` as "/"),
 * leaving out source maps and the service worker itself. A file is reusable when it's in
 * `assetsDir` with a hash in its name.
 */
export function offlineBuild(files: Map<string, string | Uint8Array>, assetsDir = 'assets'): OfflineBuild {
  const names = [...files.keys()].filter((f) => !f.endsWith('.map') && f !== SW_FILE).sort();
  const hash = createHash('sha256');
  for (const name of names) hash.update(name).update('\0').update(files.get(name)!).update('\0');
  const dir = `${assetsDir.replace(/^\/+|\/+$/g, '')}/`;
  return {
    version: hash.digest('hex').slice(0, 16),
    files: names.map((f) => (f === 'index.html' ? '/' : `/${f}`)),
    reusable: names.filter((f) => f.startsWith(dir) && HASHED.test(f)).map((f) => `/${f}`),
  };
}

/** Every file under `dir`, by its path from there with forward slashes. */
function filesIn(dir: string): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  if (!dir || !existsSync(dir)) return out;
  const walk = (at: string) => {
    for (const name of readdirSync(at)) {
      const path = join(at, name);
      if (statSync(path).isDirectory()) walk(path);
      else out.set(relative(dir, path).split(sep).join('/'), readFileSync(path));
    }
  };
  walk(dir);
  return out;
}

export interface OfflineOptions {
  /** How long a page may take before the saved copy answers instead (ms). Default 5000. */
  timeoutMs?: number;
}

export function webeckeOffline(options: OfflineOptions = {}): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'webecke-offline',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const files = new Map<string, string | Uint8Array>();
        for (const [name, out] of Object.entries(bundle)) files.set(name, out.type === 'chunk' ? out.code : out.source);
        // Vite copies public/ into dist/ itself; those files are the app's too.
        for (const [name, body] of filesIn(config.publicDir)) {
          if (name === SW_FILE) this.error(`public/${SW_FILE}: the service worker comes from webeckeOffline(); remove this file`);
          if (!files.has(name)) files.set(name, body);
        }
        if (files.has(SW_FILE)) this.error(`${SW_FILE}: something else in the build writes it; webeckeOffline() does`);
        if (!files.has('index.html')) this.error('webeckeOffline(): the build has no index.html to open offline');
        const code = fillServiceWorker(serviceWorkerSource(), offlineBuild(files, config.build.assetsDir), options.timeoutMs);
        if (!code) this.error('webeckeOffline(): the service worker is missing a placeholder');
        this.emitFile({ type: 'asset', fileName: SW_FILE, source: code });
      },
    },
  };
}
