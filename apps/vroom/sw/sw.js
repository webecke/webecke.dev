/*
 * Vroom's service worker: it keeps this build's own files (the page, its scripts and
 * styles, the icons) so the app opens with no signal. Then the page saves fill-ups to
 * its outbox and sends them when it can (shared/outbox.ts).
 *
 * What it never does:
 * - Touch /api/ or /_webecke/: data and sign-in always go to the network, so nobody's
 *   data is ever cached here and a shared phone can't show one person's to another.
 * - Answer anything but GET requests for this site.
 * - Keep a page the gate redirected to sign-in, or any answer that wasn't a plain 200.
 *
 * Pages are fetched from the network first (so the gate still checks the sign-in), and
 * only when that fails, or takes too long, does the saved copy of the app answer.
 *
 * vite.config.ts fills in __VERSION__ and __FILES__ when it builds, and writes this to
 * dist/sw.js. A new build has a new version: it saves the new files and drops the old.
 */
const VERSION = __VERSION__;
const FILES = __FILES__;
const CACHE = `vroom-${VERSION}`;
const SHELL = '/';
const NAVIGATION_TIMEOUT_MS = 5000;

const isOwnPath = (pathname) => pathname.startsWith('/api/') || pathname.startsWith('/_webecke/') || pathname === '/api' || pathname === '/_webecke';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const path of FILES) {
        // redirect: 'manual': a sign-in redirect comes back as not ok, and isn't kept.
        const res = await fetch(path, { cache: 'no-store', credentials: 'same-origin', redirect: 'manual' });
        if (!res.ok || res.status !== 200 || res.type !== 'basic') throw new Error(`Couldn't save ${path} (${res.status})`);
        await cache.put(path, res);
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith('vroom-') && name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

/** The network, or a failure after `ms`, so a weak signal doesn't leave a blank screen. */
function networkWithin(request, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    fetch(request).then(
      (res) => {
        clearTimeout(timer);
        resolve(res);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isOwnPath(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      networkWithin(request, NAVIGATION_TIMEOUT_MS).catch(async () => {
        const shell = await caches.match(SHELL, { cacheName: CACHE });
        return shell || Response.error();
      }),
    );
    return;
  }

  if (FILES.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname, { cacheName: CACHE }).then((hit) => hit || fetch(request)));
  }
});
