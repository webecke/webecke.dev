/** Builds the stylesheet the way an app does and checks the tokens it relies on. */
import { compile } from '@tailwindcss/node';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

async function build(appCss: string, candidates: string[]): Promise<string> {
  const compiler = await compile(`@import "tailwindcss";\n@import "./src/styles.css";\n${appCss}`, { base: root, onDependency: () => {} });
  return compiler.build(candidates);
}

describe('styles.css', () => {
  it('gives every app the default colors', async () => {
    const css = await build('', []);
    for (const name of ['--brand', '--brand-foreground', '--brand-accent', '--brand-accent-foreground']) {
      expect(css).toMatch(new RegExp(`${name}:\\s*#[0-9a-f]{6}`));
    }
  });

  it('works out the rest from the app colors, in light and dark', async () => {
    const css = await build('', []);
    expect(css).toMatch(/--primary:\s*var\(--brand\)/);
    expect(css).toMatch(/--header:\s*var\(--brand\)/);
    expect(css).toMatch(/--ring:\s*var\(--brand-accent\)/);
    const dark = css.slice(css.indexOf('prefers-color-scheme: dark'));
    expect(dark).toMatch(/--primary:\s*var\(--brand-accent\)/);
    expect(dark).toMatch(/--background:\s*color-mix\(in oklab, var\(--brand\)/);
  });

  it('lets an app set its own colors after the import', async () => {
    const css = await build(':root { --brand: #9f1d2d; --brand-accent: #f5b700; }', []);
    expect(css.lastIndexOf('--brand: #9f1d2d')).toBeGreaterThan(css.indexOf('--brand: #1b2550'));
  });

  it('builds the utilities components use', async () => {
    const css = await build('', ['bg-primary', 'bg-header', 'border-header-line', 'bg-highlight', 'font-heading', 'h-11', 'h-13', 'rounded-xl', 'shadow-card', 'bg-spot']);
    expect(css).toContain('background-color: var(--primary)');
    expect(css).toContain('background-color: var(--header)');
    expect(css).toContain('border-color: var(--brand-accent)');
    expect(css).toMatch(/--font-heading:\s*"Space Grotesk"/);
    expect(css).toMatch(/\.font-heading\s*\{[^}]*var\(--font-heading\)/);
    expect(css).toMatch(/\.h-11\s*\{[^}]*calc\(var\(--spacing\) \* 11\)/);
    expect(css).toMatch(/\.rounded-xl\s*\{[^}]*calc\(var\(--radius\) \+ 4px\)/);
  });

  it("builds the Dialog's variants, and keeps the page still behind an open one", async () => {
    const css = await build('', ['backdrop:bg-black/50', 'sticky', 'shadow-lifted', 'max-h-[92svh]', 'sm:h-fit']);
    expect(css).toMatch(/::backdrop/);
    expect(css).toMatch(/\.sticky\s*\{\s*position:\s*sticky/);
    expect(css).toMatch(/height:\s*fit-content/);
    expect(css).toMatch(/html:has\(dialog:modal\)\s*\{\s*overflow:\s*hidden/);
  });

  it('serves its own fonts, no font CDN', () => {
    const fonts = readFileSync(join(root, 'fonts/fonts.css'), 'utf8');
    const urls = [...fonts.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]!);
    expect(urls.length).toBe(4);
    for (const u of urls) expect(u).toMatch(/^\.\/[a-z-]+\.woff2$/);
  });
});
