/**
 * `webeckeIcons()`: the Vite plugin that gives an app its icon everywhere. From the
 * app's `icon.svg` and `app.json` it makes
 *
 * - /icons/icon-32.png: the browser tab;
 * - /icons/icon-180.png: the icon when someone adds the app to an iPhone's home screen;
 * - /icons/icon-192.png and icon-512.png, and /icons/manifest.webmanifest: the same on
 *   Android, opening full screen like an app;
 *
 * and links them all from index.html, each as `?v=<fingerprint>` so a new icon gets a
 * new URL (browsers keep a tab icon by its URL). `vite build` writes them to dist/icons/, and
 * `vite` (dev) serves them. A bad icon.svg fails the build with what to fix.
 *
 * Phones fetch these without cookies, so /icons/ must be on the app's publicPaths
 * (the template's app.json has it). They're the same for everyone, so that's safe.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { HtmlTagDescriptor, Plugin, ResolvedConfig, ViteDevServer } from 'vite';
// By package name, not './icons': Vite loads this config file with Node, which needs
// the exact file, and the package's exports name it.
import { APP_ICON_SIZES, ICON_FILE, ICONS_PATH, IconError, MANIFEST_FILE, fingerprint, iconUrl, renderIcon, themeColorOf, webManifest } from '@webecke/ui/icons';

/** Icon links an app may already have; the plugin's replace them. */
const OLD_LINKS = /[ \t]*<link\b[^>]*\brel\s*=\s*["']?(?:shortcut icon|icon|apple-touch-icon|manifest)["'\s>][^>]*>[ \t]*\r?\n?/gi;

/** The tags the plugin adds to index.html's <head>. */
export function iconTags(name: string, files: Map<string, Uint8Array | string>): HtmlTagDescriptor[] {
  const head = (tag: string, attrs: Record<string, string>): HtmlTagDescriptor => ({ tag, attrs, injectTo: 'head' });
  const url = (file: string) => {
    const body = files.get(file);
    if (body === undefined) throw new Error(`webeckeIcons: no ${file} to link`);
    return iconUrl(file, fingerprint(body));
  };
  return [
    head('link', { rel: 'icon', type: 'image/png', sizes: '32x32', href: url('icon-32.png') }),
    head('link', { rel: 'apple-touch-icon', href: url('icon-180.png') }),
    head('link', { rel: 'manifest', href: url(MANIFEST_FILE) }),
    // The name under the icon on an iPhone's home screen.
    head('meta', { name: 'apple-mobile-web-app-title', content: name }),
    // Open from the home screen without the browser's bars (the manifest says so too).
    head('meta', { name: 'mobile-web-app-capable', content: 'yes' }),
    head('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }),
  ];
}

/** Every file under /icons/, by its path there, e.g. "icon-32.png". */
export async function iconFiles(appDir: string): Promise<{ name: string; files: Map<string, Uint8Array | string> }> {
  const read = (file: string) => {
    try {
      return readFileSync(join(appDir, file));
    } catch {
      throw new Error(`webeckeIcons: ${join(appDir, file)} is missing`);
    }
  };
  const app = JSON.parse(read('app.json').toString('utf8')) as { slug?: string; name?: string };
  const name = app.name || app.slug || 'App';
  let themeColor: string | null = null;
  try {
    themeColor = themeColorOf(readFileSync(join(appDir, 'index.html'), 'utf8'));
  } catch {
    // No index.html: the default color.
  }
  const pngs = await renderIcon(read(ICON_FILE), APP_ICON_SIZES);
  const files = new Map<string, Uint8Array | string>(Object.entries(pngs));
  const versions = Object.fromEntries(Object.entries(pngs).map(([file, png]) => [file, fingerprint(png)]));
  files.set(MANIFEST_FILE, webManifest({ name, themeColor, versions }));
  return { name, files };
}

const TYPES: Record<string, string> = { png: 'image/png', webmanifest: 'application/manifest+json' };

export function webeckeIcons(): Plugin {
  let config: ResolvedConfig;
  let built: Promise<{ name: string; files: Map<string, Uint8Array | string> }> | null = null;
  const build = () => {
    built = iconFiles(config.root);
    // Errors are reported where the files are needed; don't crash on an unhandled rejection.
    built.catch(() => {});
    return built;
  };
  const describe = (err: unknown) => `webeckeIcons: ${err instanceof IconError ? `${ICON_FILE} in ${config.root} ${err.problems.join('; ')}` : String((err as Error)?.message ?? err).replace(/^webeckeIcons: /, '')}`;

  return {
    name: 'webecke-icons',
    configResolved(resolved) {
      config = resolved;
    },
    async buildStart() {
      if (config.command !== 'build') return;
      this.addWatchFile(join(config.root, ICON_FILE));
      this.addWatchFile(join(config.root, 'app.json'));
      try {
        await build();
      } catch (err) {
        this.error(describe(err));
      }
    },
    async generateBundle() {
      if (config.command !== 'build' || !built) return;
      const { files } = await built;
      for (const [file, source] of files) this.emitFile({ type: 'asset', fileName: `${ICONS_PATH.slice(1)}${file}`, source });
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html) {
        let name: string;
        let files: Map<string, Uint8Array | string>;
        try {
          ({ name, files } = await (built ?? build()));
        } catch (err) {
          if (config.command === 'build') throw new Error(describe(err));
          config.logger.error(describe(err));
          return html;
        }
        return { html: html.replace(OLD_LINKS, ''), tags: iconTags(name, files) };
      },
    },
    configureServer(server: ViteDevServer) {
      const watched = ['app.json', ICON_FILE, 'index.html'].map((f) => resolve(config.root, f));
      server.watcher.add(watched);
      server.watcher.on('change', (file) => {
        if (!watched.includes(resolve(file))) return;
        built = null;
        server.ws.send({ type: 'full-reload' });
      });
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (!path.startsWith(ICONS_PATH)) return next();
        const file = path.slice(ICONS_PATH.length);
        try {
          const { files } = await (built ?? build());
          const body = files.get(file);
          if (body === undefined) return next();
          res.setHeader('content-type', TYPES[file.split('.').pop() ?? ''] ?? 'application/octet-stream');
          res.setHeader('cache-control', 'no-cache');
          res.end(typeof body === 'string' ? body : Buffer.from(body));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('content-type', 'text/plain; charset=utf-8');
          res.end(describe(err));
        }
      });
    },
  };
}
