// A page open across a deploy moves onto the new build: the Worker says which build is
// live, and the page reloads at most a few times (src/build.ts, worker/build.ts).
import { describe, expect, it } from 'vitest';
import { MAX_RELOADS, RELOAD_WINDOW_MS, entryOf, mayReload } from '../shared/build';
import { handleBuild } from '../worker/build';
import type { Env } from '../worker/env';

const PAGE = `<!doctype html><html><head>
<link rel="icon" href="/icons/icon.svg">
<script type="module" crossorigin src="/assets/index-AbC123.js"></script>
<link rel="modulepreload" crossorigin href="/assets/react-XyZ.js">
</head><body><div id="root"></div></body></html>`;

const env = (html: string | null) =>
  ({ ASSETS: { fetch: async () => (html === null ? new Response('nope', { status: 404 }) : new Response(html)) } }) as unknown as Env;

describe('which build is live', () => {
  it('reads the main script from the built page', () => {
    expect(entryOf(PAGE)).toBe('/assets/index-AbC123.js');
    expect(entryOf('<html><body>no scripts</body></html>')).toBeNull();
  });

  it('answers GET /api/build with it, never cached', async () => {
    const res = await handleBuild(new Request('https://games.example.com/api/build'), env(PAGE));
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ entry: '/assets/index-AbC123.js' });
  });

  it('says null when the page is missing, and refuses anything but GET', async () => {
    expect(await (await handleBuild(new Request('https://games.example.com/api/build'), env(null))).json()).toEqual({ entry: null });
    expect((await handleBuild(new Request('https://games.example.com/api/build', { method: 'POST' }), env(PAGE))).status).toBe(400);
  });
});

describe('the page', () => {
  it('reloads at most a few times in a while, so a page that keeps breaking stops', () => {
    const now = 1_000_000;
    expect(mayReload([], now).ok).toBe(true);
    const many = Array.from({ length: MAX_RELOADS }, (_, i) => now - 1000 * (i + 1));
    expect(mayReload(many, now).ok).toBe(false);
    // Old ones drop out of the window.
    const old = many.map((t) => t - RELOAD_WINDOW_MS);
    expect(mayReload(old, now)).toEqual({ ok: true, times: [] });
  });
});

describe('with no page (tests that render screens to HTML)', () => {
  it("doesn't throw: a minigame that fails to load there must not leave an error behind", async () => {
    // The tests' tsconfig has no DOM, so the page's code loads by a path tsc doesn't follow.
    const BUILD = '../src/build';
    const page = (await import(/* @vite-ignore */ BUILD)) as { pageEntry(): string | null; checkBuild(urgent?: boolean): Promise<boolean> };
    expect(page.pageEntry()).toBeNull();
    await expect(page.checkBuild(true)).resolves.toBe(false);
  });
});
