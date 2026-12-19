/// <reference types="node" />
// The platform's service worker (src/offline/sw.js), filled in and run against stand-ins
// for the browser's caches and network. Above all: it never answers for /api/ or
// /_webecke/, never keeps an answer that isn't one of a build's own files, and a new
// build downloads only what changed.
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { fillServiceWorker, serviceWorkerSource, type OfflineBuild } from '../src/vite';

const ORIGIN = 'https://games.webecke.dev';
const V1: OfflineBuild = {
  version: 'v1',
  files: ['/', '/assets/index-aaaaaaaa.js', '/assets/game-bbbbbbbb.js', '/assets/index-cccccccc.css', '/icons/icon-180.png'],
  reusable: ['/assets/index-aaaaaaaa.js', '/assets/game-bbbbbbbb.js', '/assets/index-cccccccc.css'],
};
// The next build: the main script and the page changed, the game and styles didn't.
const V2: OfflineBuild = {
  version: 'v2',
  files: ['/', '/assets/index-dddddddd.js', '/assets/game-bbbbbbbb.js', '/assets/index-cccccccc.css', '/icons/icon-180.png'],
  reusable: ['/assets/index-dddddddd.js', '/assets/game-bbbbbbbb.js', '/assets/index-cccccccc.css'],
};

type Handler = (event: any) => void;
type Stores = Map<string, Map<string, Response>>;
type Network = (url: string, init?: RequestInit) => Promise<Response>;

const basic = (body: string, status = 200) => Object.defineProperty(new Response(body, { status }), 'type', { value: 'basic' });
const fresh: Network = async (url) => basic(`fresh ${new URL(url, ORIGIN).pathname}`);

/** The service worker for `build`, sharing `stores` (the browser's caches) with any before it. */
function load(build: OfflineBuild, network: Network = fresh, stores: Stores = new Map(), timeoutMs = 5000) {
  const code = fillServiceWorker(serviceWorkerSource(), build, timeoutMs)!;
  const handlers: Record<string, Handler> = {};
  const fetched: string[] = [];
  const caches = {
    async open(name: string) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return { put: async (key: string, res: Response) => void store.set(key, res) };
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name: string) {
      return stores.delete(name);
    },
    async match(key: string, { cacheName }: { cacheName: string }) {
      return stores.get(cacheName)?.get(key)?.clone();
    },
  };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, h: Handler) => void (handlers[type] = h),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const fetch = (input: string | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.url;
    fetched.push(new URL(url, ORIGIN).pathname);
    return network(url, init);
  };
  runInNewContext(code, { self, caches, fetch, URL, Response, Set, setTimeout, clearTimeout, Error, Promise, Array, Object });
  return { handlers, stores, fetched };
}

/** Runs an install or activate event to the end. */
async function lifecycle(handlers: Record<string, Handler>, type: 'install' | 'activate') {
  let done: Promise<unknown> = Promise.resolve();
  handlers[type]!({ waitUntil: (p: Promise<unknown>) => void (done = p) });
  await done;
}

async function installed(build: OfflineBuild, network: Network = fresh, stores: Stores = new Map()) {
  const sw = load(build, network, stores);
  await lifecycle(sw.handlers, 'install');
  await lifecycle(sw.handlers, 'activate');
  return sw;
}

/** A fetch event: what the worker answered, or null if it let the browser handle it. */
async function request(handlers: Record<string, Handler>, path: string, { method = 'GET', mode = 'cors', origin = ORIGIN } = {}): Promise<Response | null> {
  let answer: Promise<Response> | null = null;
  handlers.fetch!({ request: { url: origin + path, method, mode }, respondWith: (p: Promise<Response>) => void (answer = p) });
  return answer ? await answer : null;
}

describe('the service worker', () => {
  let sw: ReturnType<typeof load>;
  beforeEach(async () => {
    sw = await installed(V1);
  });

  it('saves exactly this build’s files when it installs', () => {
    expect([...sw.stores.keys()]).toEqual(['webecke-offline-v1']);
    expect([...sw.stores.get('webecke-offline-v1')!.keys()].sort()).toEqual([...V1.files].sort());
  });

  it('never answers for the API or sign-in, whatever the request', async () => {
    for (const path of ['/api/data', '/api/waddle/solves', '/api', '/_webecke/me', '/_webecke/login?return=/', '/_webecke']) {
      for (const mode of ['cors', 'navigate', 'same-origin', 'no-cors']) expect(await request(sw.handlers, path, { mode }), `${mode} ${path}`).toBeNull();
    }
  });

  it('leaves writes, other sites and files no build has alone', async () => {
    expect(await request(sw.handlers, '/assets/index-aaaaaaaa.js', { method: 'POST' })).toBeNull();
    expect(await request(sw.handlers, '/assets/index-aaaaaaaa.js', { origin: 'https://account.webecke.dev' })).toBeNull();
    expect(await request(sw.handlers, '/robots.txt')).toBeNull();
    expect(await request(sw.handlers, '/icons/other.png')).toBeNull();
  });

  it('answers this build’s files from what it saved, icons whatever their ?v=', async () => {
    sw.fetched.length = 0;
    expect(await (await request(sw.handlers, '/assets/index-aaaaaaaa.js'))!.text()).toBe('fresh /assets/index-aaaaaaaa.js');
    expect(await (await request(sw.handlers, '/icons/icon-180.png?v=123'))!.text()).toBe('fresh /icons/icon-180.png');
    expect(sw.fetched).toEqual([]);
  });

  it('loads pages from the network first, so the gate still checks the sign-in', async () => {
    const page = await request(sw.handlers, '/waddle/daily', { mode: 'navigate' });
    expect(await page!.text()).toBe('fresh /waddle/daily');
  });

  it('opens the saved app when there’s no signal, on any page', async () => {
    const offline = load(V1, async () => {
      throw new TypeError('Failed to fetch');
    }, sw.stores);
    expect(await (await request(offline.handlers, '/waddle/daily', { mode: 'navigate' }))!.text()).toBe('fresh /');
    expect(await (await request(offline.handlers, '/assets/game-bbbbbbbb.js'))!.text()).toBe('fresh /assets/game-bbbbbbbb.js');
  });

  it('opens the saved app when the signal is too weak to load the page in time', async () => {
    const slow = load(V1, () => new Promise(() => {}), sw.stores, 20);
    expect(await (await request(slow.handlers, '/', { mode: 'navigate' }))!.text()).toBe('fresh /');
  });

  it('doesn’t install from a sign-in redirect or an error', async () => {
    // What fetch() gives for a redirect with redirect: 'manual', such as the gate sending a
    // signed-out phone to sign in.
    const redirect = Object.defineProperties(new Response(null), { type: { value: 'opaqueredirect' }, status: { value: 0 }, ok: { value: false } });
    const notOurs = Object.defineProperty(new Response('x'), 'type', { value: 'opaque' });
    for (const res of [redirect, notOurs, basic('', 401), basic('oops', 500), basic('moved', 203)]) {
      const bad = load(V2, async () => res);
      await expect(lifecycle(bad.handlers, 'install')).rejects.toThrow(/Couldn't save/);
    }
  });

  it('asks for every file fresh, not from the browser’s own cache, and with no redirects', async () => {
    const inits: (RequestInit | undefined)[] = [];
    await installed(V1, async (url, init) => {
      inits.push(init);
      return fresh(url);
    });
    expect(inits).toHaveLength(V1.files.length);
    for (const init of inits) expect(init).toMatchObject({ cache: 'no-store', credentials: 'same-origin', redirect: 'manual' });
  });
});

describe('a new build', () => {
  it('downloads only the files that changed, and the ones that can’t be told apart by name', async () => {
    const stores: Stores = new Map();
    await installed(V1, fresh, stores);
    const next = await installed(V2, async (url) => basic(`v2 ${new URL(url, ORIGIN).pathname}`), stores);
    // The page and the icon have the same names in every build, so they're always fetched.
    expect(next.fetched.sort()).toEqual(['/', '/assets/index-dddddddd.js', '/icons/icon-180.png']);
    const saved = stores.get('webecke-offline-v2')!;
    expect([...saved.keys()].sort()).toEqual([...V2.files].sort());
    expect(await saved.get('/assets/game-bbbbbbbb.js')!.clone().text()).toBe('fresh /assets/game-bbbbbbbb.js');
    expect(await saved.get('/')!.clone().text()).toBe('v2 /');
  });

  it('keeps the build before it, so a page still running it can load its files offline', async () => {
    const stores: Stores = new Map();
    await installed(V1, fresh, stores);
    const next = await installed(V2, fresh, stores);
    expect([...stores.keys()]).toEqual(['webecke-offline-v1', 'webecke-offline-v2']);
    // The old main script isn't in v2, but an open page running v1 asks for it.
    expect(await (await request(next.handlers, '/assets/index-aaaaaaaa.js'))!.text()).toBe('fresh /assets/index-aaaaaaaa.js');
  });

  it('drops anything older than the build before, and leaves other caches alone', async () => {
    const stores: Stores = new Map([['someone-elses-cache', new Map()]]);
    await installed(V1, fresh, stores);
    await installed(V2, fresh, stores);
    await installed({ ...V2, version: 'v3' }, fresh, stores);
    expect([...stores.keys()]).toEqual(['someone-elses-cache', 'webecke-offline-v2', 'webecke-offline-v3']);
  });

  it('drops what Vroom’s own service worker kept before this one', async () => {
    const stores: Stores = new Map([
      ['vroom-0123456789abcdef', new Map()],
      ['vroomish', new Map()],
    ]);
    await installed(V1, fresh, stores);
    expect([...stores.keys()]).toEqual(['vroomish', 'webecke-offline-v1']);
  });

  it('installs again cleanly after a failed try', async () => {
    const stores: Stores = new Map();
    let calls = 0;
    const flaky = load(V1, async (url) => (++calls === 3 ? basic('down', 503) : fresh(url)), stores);
    await expect(lifecycle(flaky.handlers, 'install')).rejects.toThrow();
    expect([...stores.keys()]).toEqual([]);
    const again = await installed(V1, fresh, stores);
    expect([...again.stores.get('webecke-offline-v1')!.keys()].sort()).toEqual([...V1.files].sort());
  });
});

describe('filling in the service worker', () => {
  it('fills in only the placeholders', () => {
    const code = fillServiceWorker(serviceWorkerSource(), { version: 'abc', files: ['/'], reusable: [] }, 1234)!;
    expect(code).toContain('const VERSION = "abc";');
    expect(code).toContain('const FILES = ["/"];');
    expect(code).toContain('const REUSABLE = [];');
    expect(code).toContain('const NAVIGATION_TIMEOUT_MS = 1234;');
    expect(code).not.toMatch(/__[A-Z]+__/);
    expect(fillServiceWorker('nothing to fill', { version: 'abc', files: ['/'], reusable: [] })).toBeNull();
  });

  it('keeps file names as data, never as code', () => {
    const code = fillServiceWorker(serviceWorkerSource(), { version: '"; evil(); "', files: ['/a"b'], reusable: [] })!;
    expect(code).toContain(String.raw`const VERSION = "\"; evil(); \"";`);
  });
});
