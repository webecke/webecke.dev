/// <reference types="node" />
// webeckeOffline(): a real Vite build of a tiny app, and what it writes to dist/sw.js.
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { build } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';
import { offlineBuild, webeckeOffline } from '../src/vite';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function app(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'webecke-offline-'));
  dirs.push(root);
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(join(root, name, '..'), { recursive: true });
    writeFileSync(join(root, name), body);
  }
  return root;
}

const TINY = {
  'index.html': '<!doctype html><html><body><script type="module" src="/main.js"></script></body></html>',
  'main.js': "import('./game.js').then((m) => m.play());",
  'game.js': 'export const play = () => 1;',
  'public/robots.txt': 'User-agent: *',
};

async function buildApp(root: string) {
  await build({ root, logLevel: 'silent', configFile: false, plugins: [webeckeOffline()], build: { outDir: join(root, 'dist'), emptyOutDir: true } });
}

/** The filled-in constants from a built sw.js. */
function constants(code: string): { VERSION: string; FILES: string[]; REUSABLE: string[] } {
  const pick = (name: string) => JSON.parse(code.match(new RegExp(`const ${name} = (.*);`))![1]!);
  return { VERSION: pick('VERSION'), FILES: pick('FILES'), REUSABLE: pick('REUSABLE') };
}

describe('webeckeOffline()', () => {
  it('writes dist/sw.js with every file the build writes, the page as "/"', async () => {
    const root = app(TINY);
    await buildApp(root);
    const code = readFileSync(join(root, 'dist', 'sw.js'), 'utf8');
    const { VERSION, FILES, REUSABLE } = constants(code);
    expect(VERSION).toMatch(/^[0-9a-f]{16}$/);
    expect(FILES).toContain('/');
    expect(FILES).toContain('/robots.txt');
    expect(FILES).not.toContain('/index.html');
    expect(FILES).not.toContain('/sw.js');
    // Every built script, the lazy-loaded game included, can be reused by later builds.
    const scripts = FILES.filter((f) => f.endsWith('.js'));
    expect(scripts).toHaveLength(2);
    expect(REUSABLE.sort()).toEqual(scripts.sort());
    for (const f of FILES) expect(existsSync(join(root, 'dist', f === '/' ? 'index.html' : f)), f).toBe(true);
    // It's a script a browser can run: it only registers its listeners.
    const listeners: string[] = [];
    runInNewContext(code, { self: { addEventListener: (t: string) => listeners.push(t), location: { origin: 'https://x' } } });
    expect(listeners.sort()).toEqual(['activate', 'fetch', 'install']);
  });

  it('gives a new build a new version, and the same build the same one', async () => {
    const root = app(TINY);
    await buildApp(root);
    const first = constants(readFileSync(join(root, 'dist', 'sw.js'), 'utf8'));
    await buildApp(root);
    expect(constants(readFileSync(join(root, 'dist', 'sw.js'), 'utf8')).VERSION).toBe(first.VERSION);
    writeFileSync(join(root, 'main.js'), "import('./game.js').then((m) => m.play() + 1);");
    await buildApp(root);
    const next = constants(readFileSync(join(root, 'dist', 'sw.js'), 'utf8'));
    expect(next.VERSION).not.toBe(first.VERSION);
    // The game didn't change, so it keeps its name and the new build can reuse it.
    const game = first.REUSABLE.find((f) => f.includes('game-'))!;
    expect(next.REUSABLE).toContain(game);
    expect(next.REUSABLE.find((f) => f.includes('index-'))).not.toBe(first.REUSABLE.find((f) => f.includes('index-')));
  });

  it('refuses an app that writes its own sw.js', async () => {
    const root = app({ ...TINY, 'public/sw.js': 'self.addEventListener("fetch", () => {});' });
    await expect(buildApp(root)).rejects.toThrow(/comes from webeckeOffline/);
  });
});

describe('offlineBuild', () => {
  it('reuses only hashed files in the assets folder', () => {
    const b = offlineBuild(
      new Map<string, string>([
        ['index.html', 'x'],
        ['assets/index-B3b4YujQ.js', 'x'],
        ['assets/index-B3b4YujQ.js.map', 'x'],
        ['assets/logo.svg', 'x'],
        ['icons/icon-180.png', 'x'],
        ['other/thing-B3b4YujQ.js', 'x'],
      ]),
    );
    expect(b.files).toEqual(['/assets/index-B3b4YujQ.js', '/assets/logo.svg', '/icons/icon-180.png', '/', '/other/thing-B3b4YujQ.js']);
    expect(b.reusable).toEqual(['/assets/index-B3b4YujQ.js']);
  });

  it('changes version when a file’s contents or name change', () => {
    const a = offlineBuild(new Map([['index.html', 'a']])).version;
    expect(offlineBuild(new Map([['index.html', 'a']])).version).toBe(a);
    expect(offlineBuild(new Map([['index.html', 'b']])).version).not.toBe(a);
    expect(offlineBuild(new Map([['index.html', 'a'], ['x.js', '']])).version).not.toBe(a);
  });
});
