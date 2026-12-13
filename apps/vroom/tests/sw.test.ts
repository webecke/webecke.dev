/// <reference types="node" />
// The service worker (sw/sw.js), run against stand-ins for the browser's caches and
// network. Above all: it never answers for /api/ or /_webecke/, and never keeps an
// answer that isn't one of this build's own files.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { fillServiceWorker } from '../sw/fill';

const SOURCE = readFileSync(join(import.meta.dirname, '..', 'sw', 'sw.js'), 'utf8');
const ORIGIN = 'https://vroom.webecke.dev';
const FILES = ['/', '/assets/index-abc.js', '/assets/index-abc.css', '/icons/icon-192.png'];

type Handler = (event: any) => void;

function load(version = 'v1', network: (url: string, init?: RequestInit) => Promise<Response> = async () => new Response('net', { status: 200 })) {
  const code = fillServiceWorker(SOURCE, version, FILES)!;
  const handlers: Record<string, Handler> = {};
  const stores = new Map<string, Map<string, Response>>();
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
    fetched.push(url);
    return network(url, init);
  };
  runInNewContext(code, { self, caches, fetch, URL, Response, setTimeout, clearTimeout, Error, Promise });
  return { handlers, stores, fetched };
}

/** Runs an install or activate event to the end. */
async function lifecycle(handlers: Record<string, Handler>, type: 'install' | 'activate') {
  let done: Promise<unknown> = Promise.resolve();
  handlers[type]!({ waitUntil: (p: Promise<unknown>) => void (done = p) });
  await done;
}

/** A fetch event: what the worker answered, or null if it let the browser handle it. */
async function request(handlers: Record<string, Handler>, path: string, { method = 'GET', mode = 'cors', origin = ORIGIN } = {}): Promise<Response | null> {
  let answer: Promise<Response> | null = null;
  handlers.fetch!({ request: { url: origin + path, method, mode }, respondWith: (p: Promise<Response>) => void (answer = p) });
  return answer ? await answer : null;
}

const basic = (body: string, status = 200) => Object.defineProperty(new Response(body, { status }), 'type', { value: 'basic' });

describe('the service worker', () => {
  let sw: ReturnType<typeof load>;
  beforeEach(async () => {
    sw = load('v1', async (url) => basic(`fresh ${new URL(url, ORIGIN).pathname}`));
    await lifecycle(sw.handlers, 'install');
  });

  it('saves exactly this build’s files when it installs', () => {
    expect([...sw.stores.keys()]).toEqual(['vroom-v1']);
    expect([...sw.stores.get('vroom-v1')!.keys()]).toEqual(FILES);
  });

  it('never answers for the API or sign-in, whatever the request', async () => {
    for (const path of ['/api/data', '/api/fillups/x', '/api', '/_webecke/me', '/_webecke/login?return=/', '/_webecke']) {
      for (const mode of ['cors', 'navigate', 'same-origin']) expect(await request(sw.handlers, path, { mode }), `${mode} ${path}`).toBeNull();
    }
  });

  it('leaves writes and other sites alone', async () => {
    expect(await request(sw.handlers, '/assets/index-abc.js', { method: 'POST' })).toBeNull();
    expect(await request(sw.handlers, '/assets/index-abc.js', { origin: 'https://account.webecke.dev' })).toBeNull();
    expect(await request(sw.handlers, '/assets/other-file.js')).toBeNull();
  });

  it('answers this build’s files from what it saved', async () => {
    sw.fetched.length = 0;
    expect(await (await request(sw.handlers, '/assets/index-abc.js'))!.text()).toBe('fresh /assets/index-abc.js');
    expect(sw.fetched).toEqual([]);
  });

  it('loads pages from the network first, so the gate still checks the sign-in', async () => {
    const page = await request(sw.handlers, '/cars/123', { mode: 'navigate' });
    expect(await page!.text()).toBe('fresh /cars/123');
  });

  it('opens the saved app when there’s no signal', async () => {
    const offline = load('v1', async () => basic('installed'));
    await lifecycle(offline.handlers, 'install');
    const net = { down: false };
    const sw2 = load('v1', async () => {
      if (net.down) throw new TypeError('Failed to fetch');
      return basic('page');
    });
    // Same caches as before: reuse the installed one.
    sw2.stores.set('vroom-v1', offline.stores.get('vroom-v1')!);
    net.down = true;
    expect(await (await request(sw2.handlers, '/cars/123', { mode: 'navigate' }))!.text()).toBe('installed');
  });

  it('doesn’t install from a sign-in redirect or an error', async () => {
    // What fetch() gives for a redirect with redirect: 'manual', such as the gate sending a
    // signed-out phone to sign in.
    const redirect = Object.defineProperties(new Response(null), { type: { value: 'opaqueredirect' }, status: { value: 0 }, ok: { value: false } });
    const notOurs = Object.defineProperty(new Response('x'), 'type', { value: 'opaque' });
    for (const res of [redirect, notOurs, basic('', 401), basic('oops', 500)]) {
      const bad = load('v2', async () => res);
      await expect(lifecycle(bad.handlers, 'install')).rejects.toThrow(/Couldn't save/);
    }
  });

  it('drops the files of earlier builds once a new one takes over', async () => {
    const next = load('v2', async () => basic('new'));
    next.stores.set('vroom-v1', sw.stores.get('vroom-v1')!);
    next.stores.set('someone-elses-cache', new Map());
    await lifecycle(next.handlers, 'install');
    await lifecycle(next.handlers, 'activate');
    expect([...next.stores.keys()].sort()).toEqual(['someone-elses-cache', 'vroom-v2']);
  });
});

describe('filling in the service worker', () => {
  it('fills in only the two placeholders', () => {
    const code = fillServiceWorker(SOURCE, 'abc', ['/'])!;
    expect(code).toContain('const VERSION = "abc";');
    expect(code).toContain('const FILES = ["/"];');
    expect(fillServiceWorker('nothing to fill', 'abc', ['/'])).toBeNull();
  });
});
