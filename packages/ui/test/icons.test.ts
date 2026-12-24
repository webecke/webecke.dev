import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { APP_ICON_SIZES, IconError, MAX_ICON_BYTES, checkIcon, fingerprint, renderIcon, themeColorOf, webManifest } from '../src/icons';
import { iconFiles, iconTags, webeckeIcons } from '../src/vite';

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const svg = (body: string, attrs = `${NS} viewBox="0 0 512 512"`) => `<svg ${attrs}>${body}</svg>`;
const GOOD = svg('<rect width="512" height="512" fill="#1b2550"/><circle cx="256" cy="256" r="120" fill="#2bd4f0"/>');
const TEMPLATE_ICON = readFileSync(new URL('../../../apps/_template/icon.svg', import.meta.url), 'utf8');

/** PNG width and height, from its header. */
function pngSize(png: Uint8Array): [number, number] {
  expect([...png.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return [view.getUint32(16), view.getUint32(20)];
}

describe('checkIcon', () => {
  it('accepts a full-bleed square icon, and the template ships one', async () => {
    expect(await checkIcon(GOOD)).toEqual([]);
    expect(await checkIcon(new TextEncoder().encode(GOOD))).toEqual([]);
    expect(await checkIcon(TEMPLATE_ICON)).toEqual([]);
  });

  it('ignores comments, so they can mention anything', async () => {
    expect(await checkIcon(svg('<!-- no <text> or <script> here --><rect width="512" height="512"/>'))).toEqual([]);
  });

  it.each([
    ['too big', svg(`<rect width="512" height="512"/><!--${'x'.repeat(MAX_ICON_BYTES)}-->`), /keep it under 64 KB/],
    ['not an SVG', '<html></html>', /not an SVG/],
    ['no xmlns', svg('<rect width="512" height="512"/>', 'viewBox="0 0 512 512"'), /needs xmlns/],
    ['no viewBox', svg('<rect width="512" height="512"/>', `${NS} width="512" height="512"`), /needs a viewBox/],
    ['not square', svg('<rect width="512" height="256"/>', `${NS} viewBox="0 0 512 256"`), /must be square \(its viewBox is 512 × 256\)/],
    ['a script', svg('<rect width="512" height="512"/><script>alert(1)</script>'), /cannot have <script>/],
    ['an event attribute', svg('<rect width="512" height="512" onload="alert(1)"/>'), /event attributes/],
    ['foreignObject', svg('<rect width="512" height="512"/><foreignObject><div/></foreignObject>'), /foreignObject/],
    ['text', svg('<rect width="512" height="512"/><text x="10" y="10">Hi</text>'), /cannot have <text>/],
    ['a link to a site', svg('<rect width="512" height="512"/><image href="https://example.com/a.png" width="10" height="10"/>'), /cannot link to "https:\/\/example.com\/a.png"/],
    ['a link to a file', svg('<rect width="512" height="512"/><use xlink:href="other.svg#x"/>'), /cannot link to "other.svg#x"/],
    ['a data URL', svg('<rect width="512" height="512"/><image href="data:image/png;base64,AAAA" width="1" height="1"/>'), /cannot link to "data:image/],
    ['an outside url()', svg('<rect width="512" height="512" fill="url(https://example.com/x)"/>'), /cannot load "https:\/\/example.com\/x"/],
    ['@import', svg('<style>@import "x.css";</style><rect width="512" height="512"/>'), /@import/],
    ['entities', `<!DOCTYPE svg [<!ENTITY a "b">]>${GOOD}`, /DOCTYPE or entities/],
    ['see-through corners', svg('<circle cx="256" cy="256" r="256" fill="#1b2550"/>'), /opaque background/],
    ['a half see-through background', svg('<rect width="512" height="512" fill="#1b2550" fill-opacity="0.5"/>'), /opaque background/],
    ['broken markup', `<svg ${NS} viewBox="0 0 512 512"><rect width="512" height="512">`, /can't be drawn/],
  ])('refuses %s', async (_name, source, problem) => {
    const problems = await checkIcon(source);
    expect(problems.join('\n')).toMatch(problem);
  });

  it('refuses text that isn\'t UTF-8', async () => {
    expect(await checkIcon(new Uint8Array([0x3c, 0x73, 0xff, 0xfe]))).toEqual(['is not UTF-8 text']);
  });

  it('allows links to its own parts (gradients, reused shapes)', async () => {
    const icon = svg(
      '<defs><linearGradient id="g"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><path id="p" d="M0 0h512v512H0z"/></defs>' +
        '<use href="#p" fill="url(#g)"/>',
    );
    expect(await checkIcon(icon)).toEqual([]);
  });
});

describe('renderIcon', () => {
  it('draws each size as a square PNG', async () => {
    const pngs = await renderIcon(GOOD, APP_ICON_SIZES);
    for (const [file, size] of Object.entries(APP_ICON_SIZES)) expect(pngSize(pngs[file as keyof typeof APP_ICON_SIZES])).toEqual([size, size]);
  });

  it('refuses to draw a bad icon', async () => {
    await expect(renderIcon(svg('<script/>'), { a: 32 })).rejects.toBeInstanceOf(IconError);
    await expect(renderIcon(svg('<script/>'), { a: 32 })).rejects.toThrow(/icon.svg cannot have <script>/);
  });
});

describe('the manifest', () => {
  it('opens the app full screen at its front page, with its icons', () => {
    const m = JSON.parse(webManifest({ name: 'Family Recipes', themeColor: '#9f1d2d' }));
    expect(m).toMatchObject({ name: 'Family Recipes', short_name: 'Family Recipes', start_url: '/', scope: '/', display: 'standalone', theme_color: '#9f1d2d' });
    expect(m.icons.map((i: { src: string; sizes: string }) => `${i.src} ${i.sizes}`)).toEqual([
      '/icons/icon-192.png 192x192',
      '/icons/icon-512.png 512x512',
      '/icons/icon-512.png 512x512',
    ]);
  });

  it('uses the default color for anything but a plain hex color', () => {
    expect(JSON.parse(webManifest({ name: 'A', themeColor: 'red;}' })).theme_color).toBe('#1b2550');
    expect(JSON.parse(webManifest({ name: 'A' })).theme_color).toBe('#1b2550');
  });

  it("reads the page's theme-color", () => {
    expect(themeColorOf('<meta name="theme-color" content="#abcdef" />')).toBe('#abcdef');
    expect(themeColorOf('<meta content="#abc" name="theme-color">')).toBe('#abc');
    expect(themeColorOf('<meta name="theme-color" content="red">')).toBeNull();
    expect(themeColorOf('<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#000000">')).toBeNull();
    expect(themeColorOf('<title>x</title>')).toBeNull();
  });
});

describe('webeckeIcons (the Vite plugin)', () => {
  let dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    dirs = [];
  });
  function appDir(files: Record<string, string>): string {
    const dir = mkdtempSync(join(tmpdir(), 'webecke-icons-'));
    dirs.push(dir);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    return dir;
  }

  it('makes every icon and the manifest from icon.svg and app.json', async () => {
    const dir = appDir({
      'icon.svg': GOOD,
      'app.json': '{ "slug": "recipes", "name": "Family Recipes" }',
      'index.html': '<meta name="theme-color" content="#9f1d2d" />',
    });
    const { name, files } = await iconFiles(dir);
    expect(name).toBe('Family Recipes');
    expect([...files.keys()].sort()).toEqual(['icon-180.png', 'icon-192.png', 'icon-32.png', 'icon-512.png', 'manifest.webmanifest']);
    expect(pngSize(files.get('icon-180.png') as Uint8Array)).toEqual([180, 180]);
    expect(JSON.parse(files.get('manifest.webmanifest') as string)).toMatchObject({ name: 'Family Recipes', theme_color: '#9f1d2d' });
  });

  it('fails with what to fix when icon.svg is missing or bad', async () => {
    await expect(iconFiles(appDir({ 'app.json': '{ "slug": "recipes" }' }))).rejects.toThrow(/icon.svg is missing/);
    await expect(iconFiles(appDir({ 'app.json': '{ "slug": "recipes" }', 'icon.svg': svg('<text>Hi</text>') }))).rejects.toThrow(/cannot have <text>/);
  });

  it('links the icons and manifest from the page, replacing older icon links', async () => {
    const dir = appDir({ 'icon.svg': GOOD, 'app.json': '{ "slug": "recipes", "name": "Recipes" }' });
    const plugin = webeckeIcons();
    (plugin.configResolved as (c: unknown) => void)({ root: dir, command: 'build', logger: console });
    const transform = plugin.transformIndexHtml as { handler: (html: string) => Promise<{ html: string; tags: unknown[] }> };
    const page = [
      '<head>',
      '    <link rel="icon" type="image/png" href="https://account.webecke.dev/favicon.png" />',
      '    <link rel="apple-touch-icon" href="https://account.webecke.dev/apple-touch-icon.png" />',
      '    <link rel="stylesheet" href="/x.css" />',
      '</head>',
    ].join('\n');
    const out = await transform.handler(page);
    expect(out.html).not.toContain('account.webecke.dev');
    expect(out.html).toContain('<link rel="stylesheet" href="/x.css" />');
    const { files } = await iconFiles(dir);
    expect(out.tags).toEqual(iconTags('Recipes', files));
    expect(out.tags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tag: 'link', attrs: expect.objectContaining({ rel: 'icon', href: `/icons/icon-32.png?v=${fingerprint(files.get('icon-32.png')!)}` }) }),
        expect.objectContaining({ tag: 'link', attrs: expect.objectContaining({ rel: 'apple-touch-icon', href: `/icons/icon-180.png?v=${fingerprint(files.get('icon-180.png')!)}` }) }),
        expect.objectContaining({ tag: 'link', attrs: expect.objectContaining({ rel: 'manifest', href: `/icons/manifest.webmanifest?v=${fingerprint(files.get('manifest.webmanifest')!)}` }) }),
        expect.objectContaining({ tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: 'Recipes' } }),
      ]),
    );
  });

  it('gives a changed icon new URLs, so browsers drop the old one, and the same icon the same URLs', async () => {
    const hrefs = async (icon: string) => {
      const { name, files } = await iconFiles(appDir({ 'icon.svg': icon, 'app.json': '{ "slug": "recipes" }' }));
      const manifest = JSON.parse(files.get('manifest.webmanifest') as string) as { icons: { src: string }[] };
      return [...iconTags(name, files).flatMap((t) => (t.attrs?.href ? [String(t.attrs.href)] : [])), ...manifest.icons.map((i) => i.src)];
    };
    const before = await hrefs(GOOD);
    expect(before).toHaveLength(6);
    for (const href of before) expect(href).toMatch(/^\/icons\/[\w.-]+\?v=[0-9a-f]{10}$/);
    expect(await hrefs(GOOD)).toEqual(before);
    const after = await hrefs(GOOD.replace('#2bd4f0', '#c8102e'));
    for (let i = 0; i < before.length; i++) expect(after[i]).not.toBe(before[i]);
  });

  it('refuses to link an icon it did not make', () => {
    expect(() => iconTags('Recipes', new Map())).toThrow(/no icon-32.png/);
  });
});
