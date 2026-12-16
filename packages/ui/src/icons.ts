/**
 * App icons: each app draws one square `icon.svg`, and this turns it into the PNGs a
 * browser tab, a phone's home screen and Account's "Your apps" show. Node only (builds
 * and scripts), never in a browser or a Worker.
 *
 * Used by the Vite plugin (`@webecke/ui/vite`), by scripts/check-apps.ts, which refuses
 * a bad icon before anything deploys, and by scripts/app-icons.ts, which renders the
 * icons Account shows.
 *
 * Only PNGs are ever served. An SVG opened on its own can run script, so app SVGs are
 * never put on account.webecke.dev or an app's own origin.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Resvg, initWasm } from '@resvg/resvg-wasm';

/** The file, in the app's folder next to app.json. */
export const ICON_FILE = 'icon.svg';
export const MAX_ICON_BYTES = 64 * 1024;

/** Where an app serves its icons. It's on the template's publicPaths: phones fetch these without cookies. */
export const ICONS_PATH = '/icons/';

/** The PNGs an app serves, by file name under ICONS_PATH. */
export const APP_ICON_SIZES = {
  /** The browser tab. */
  'icon-32.png': 32,
  /** iPhone and iPad home screens. */
  'icon-180.png': 180,
  /** Android home screens and install prompts. */
  'icon-192.png': 192,
  'icon-512.png': 512,
} as const;

export const MANIFEST_FILE = 'manifest.webmanifest';

/** The size Account renders for "Your apps" (shown at 40px, so sharp on 3x screens). */
export const ACCOUNT_ICON_SIZE = 128;

let ready: Promise<void> | null = null;

/** Loads the renderer once (it's WebAssembly, so it needs no install scripts or native code). */
function renderer(): Promise<void> {
  if (!ready) {
    const require = createRequire(import.meta.url);
    ready = initWasm(readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));
  }
  return ready;
}

/** The first `<svg …>` tag's attributes. */
function rootAttributes(svg: string): string | null {
  const m = svg.match(/<svg\b([^>]*)>/i);
  return m ? m[1] : null;
}

function attribute(attrs: string, name: string): string | null {
  const m = attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
  return m ? (m[1] ?? m[2]) : null;
}

/** Problems a reader can spot without drawing it. */
function textErrors(source: string): string[] {
  const errors: string[] = [];
  // Comments can say anything; only the markup counts.
  const svg = source.replace(/<!--[\s\S]*?-->/g, '');
  const attrs = rootAttributes(svg);
  if (attrs === null) return ['is not an SVG (no <svg> tag)'];
  if (attribute(attrs, 'xmlns') !== 'http://www.w3.org/2000/svg') errors.push('needs xmlns="http://www.w3.org/2000/svg" on its <svg> tag');
  if (/<!DOCTYPE|<!ENTITY/i.test(svg)) errors.push('cannot have a DOCTYPE or entities');
  if (/<script\b/i.test(svg)) errors.push('cannot have <script>');
  if (/<foreignObject\b/i.test(svg)) errors.push('cannot have <foreignObject>');
  if (/<(?:text|tspan|textPath)\b/i.test(svg)) errors.push('cannot have <text>: there are no fonts when it\'s drawn, so turn words into shapes (paths)');
  if (/\son[a-z]+\s*=/i.test(svg)) errors.push('cannot have event attributes (onload=…)');
  // Everything an icon uses must be inside the file: no links to other files or sites.
  for (const m of svg.matchAll(/\b(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const href = (m[1] ?? m[2]).trim();
    if (!href.startsWith('#')) errors.push(`cannot link to ${JSON.stringify(href.slice(0, 60))}; only to its own parts (href="#…")`);
  }
  for (const m of svg.matchAll(/url\(\s*(['"]?)([^)'"]*)\1\s*\)/gi)) {
    if (!m[2].trim().startsWith('#')) errors.push(`cannot load ${JSON.stringify(m[2].slice(0, 60))}; only its own parts (url(#…))`);
  }
  if (/@import/i.test(svg)) errors.push('cannot have @import');

  const viewBox = attribute(attrs, 'viewBox');
  const box = viewBox?.trim().split(/[\s,]+/).map(Number);
  if (!box || box.length !== 4 || box.some((n) => !Number.isFinite(n))) {
    errors.push('needs a viewBox, e.g. viewBox="0 0 512 512"');
  } else if (box[2] <= 0 || box[3] <= 0 || box[2] !== box[3]) {
    errors.push(`must be square (its viewBox is ${box[2]} × ${box[3]})`);
  }
  return errors;
}

/** Draws an SVG that passed textErrors() as a square PNG. */
function draw(svg: string, size: number): { png: Uint8Array; pixels: Uint8Array } {
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: size } });
  try {
    const image = resvg.render();
    try {
      return { png: image.asPng(), pixels: image.pixels };
    } finally {
      image.free();
    }
  } finally {
    resvg.free();
  }
}

/**
 * Problems with an app's icon.svg, or [] if it's fine: under 64 KB, square, shapes only
 * (no text, scripts or links to other files), and filling the whole square with an
 * opaque background, since an iPhone shows any see-through part as black.
 */
export async function checkIcon(source: string | Uint8Array): Promise<string[]> {
  const bytes = typeof source === 'string' ? new TextEncoder().encode(source) : source;
  if (bytes.byteLength > MAX_ICON_BYTES) return [`is ${Math.ceil(bytes.byteLength / 1024)} KB; keep it under ${MAX_ICON_BYTES / 1024} KB`];
  let svg: string;
  try {
    svg = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return ['is not UTF-8 text'];
  }
  const errors = textErrors(svg);
  if (errors.length) return errors;

  await renderer();
  let pixels: Uint8Array;
  try {
    ({ pixels } = draw(svg, 64));
  } catch (err) {
    return [`can't be drawn (${String((err as Error)?.message ?? err).slice(0, 200)})`];
  }
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] !== 255) return ['must fill the whole square with an opaque background (phones show see-through parts as black); start it with a full-size <rect>'];
  }
  return [];
}

export class IconError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`${ICON_FILE} ${problems.join('; ')}`);
    this.name = 'IconError';
    this.problems = problems;
  }
}

/** Checks the icon, then draws it at each size. Throws IconError if it isn't fine. */
export async function renderIcon<S extends Record<string, number>>(source: string | Uint8Array, sizes: S): Promise<Record<keyof S, Uint8Array>> {
  const problems = await checkIcon(source);
  if (problems.length) throw new IconError(problems);
  const svg = typeof source === 'string' ? source : new TextDecoder().decode(source);
  const out = {} as Record<keyof S, Uint8Array>;
  for (const [name, size] of Object.entries(sizes)) out[name as keyof S] = draw(svg, size).png;
  return out;
}

const COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
/** webecke.dev's navy, the template's theme-color. */
export const DEFAULT_THEME_COLOR = '#1b2550';

/** The theme-color in an index.html, if it's a plain hex color. */
export function themeColorOf(html: string): string | null {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    if (attribute(tag, 'name')?.toLowerCase() !== 'theme-color') continue;
    const content = attribute(tag, 'content')?.trim() ?? '';
    if (COLOR_RE.test(content) && !/\bmedia\s*=/i.test(tag)) return content;
  }
  return null;
}

/**
 * A short hash of an icon file. Browsers keep a tab icon by its URL, long after the file
 * changes (Safari for weeks), so each link says `?v=<fingerprint>`: a new icon, a new URL.
 */
export function fingerprint(data: Uint8Array | string): string {
  return createHash('sha256').update(data).digest('hex').slice(0, 10);
}

/** The URL of a file under ICONS_PATH, with its fingerprint when there is one. */
export function iconUrl(file: string, version?: string): string {
  return `${ICONS_PATH}${file}${version ? `?v=${version}` : ''}`;
}

/**
 * The web app manifest: what a phone uses when someone adds the app to their home
 * screen. Opens full screen at the app's front page, with its own icon.
 */
export function webManifest(opts: { name: string; themeColor?: string | null; versions?: Partial<Record<string, string>> }): string {
  const color = opts.themeColor && COLOR_RE.test(opts.themeColor) ? opts.themeColor : DEFAULT_THEME_COLOR;
  const icon = (file: keyof typeof APP_ICON_SIZES, purpose?: string) => ({
    src: iconUrl(file, opts.versions?.[file]),
    sizes: `${APP_ICON_SIZES[file]}x${APP_ICON_SIZES[file]}`,
    type: 'image/png',
    ...(purpose ? { purpose } : {}),
  });
  return `${JSON.stringify(
    {
      name: opts.name,
      short_name: opts.name,
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: color,
      background_color: color,
      // Icons fill the whole square, so Android can also crop them to its own shape.
      icons: [icon('icon-192.png'), icon('icon-512.png'), icon('icon-512.png', 'maskable')],
    },
    null,
    2,
  )}\n`;
}
