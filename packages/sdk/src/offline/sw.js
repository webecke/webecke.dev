/*
 * An app's service worker, made by `webeckeOffline()` (@webecke/sdk/vite) when the app
 * builds: this file with its four placeholders filled in, written to dist/sw.js. Every
 * app that works offline gets its own copy, with its own files, from this one source.
 *
 * It keeps a copy of this build's own files (the page, scripts, styles, fonts, icons), so
 * the app opens with no signal.
 *
 * What it never does:
 * - Touch /api/ or /_webecke/: data and sign-in always go to the network, so nobody's
 *   data is ever kept here and a shared phone can't show one person's to another.
 * - Answer anything but GET requests for this site.
 * - Keep an answer that isn't a plain 200 from this site (a sign-in redirect, an error).
 *
 * Pages come from the network first, so the gate still checks the sign-in; the saved
 * copy answers only when the network fails or takes longer than 5 seconds.
 *
 * A new build is a new version. It installs by copying the files whose names change with
 * their contents (REUSABLE: the same name is always the same file) from the version
 * before, so it downloads only what's new. The version before is kept, so a page still
 * running it can load its lazy-loaded files offline; anything older is dropped.
 */
const VERSION = __VERSION__;
const FILES = __FILES__;
const REUSABLE = __REUSABLE__;
const NAVIGATION_TIMEOUT_MS = __TIMEOUT__;

const PREFIX = 'webecke-offline-';
const CACHE = PREFIX + VERSION;
/** What apps' own service workers kept, before they all used this one: dropped once it's in. */
const RETIRED = ['vroom-'];
const SHELL = '/';
const AT_ONCE = 6;
/** The folders the reusable files are in, such as /assets/. */
const REUSABLE_DIRS = [...new Set(REUSABLE.map((p) => p.slice(0, p.lastIndexOf('/') + 1)).filter((dir) => dir !== '/'))];

const isOwnPath = (p) => p === '/api' || p.startsWith('/api/') || p === '/_webecke' || p.startsWith('/_webecke/');

/** This app's saved versions, oldest first (cache names come back in the order they were made). */
async function ourCaches() {
  return (await caches.keys()).filter((name) => name.startsWith(PREFIX));
}

/** A file this build has, from a version before, or null. */
async function fromBefore(path, older) {
  for (let i = older.length - 1; i >= 0; i--) {
    const hit = await caches.match(path, { cacheName: older[i] });
    if (hit) return hit;
  }
  return null;
}

async function download(path) {
  // redirect: 'manual': a sign-in redirect comes back as not ok, and isn't kept.
  const res = await fetch(path, { cache: 'no-store', credentials: 'same-origin', redirect: 'manual' });
  if (!res.ok || res.status !== 200 || res.type !== 'basic') throw new Error(`Couldn't save ${path} (${res.status})`);
  return res;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const ours = await ourCaches();
      const older = ours.filter((name) => name !== CACHE);
      const startedHere = !ours.includes(CACHE);
      const cache = await caches.open(CACHE);
      const queue = [...FILES];
      const worker = async () => {
        for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
          if (REUSABLE.includes(path)) {
            if (await caches.match(path, { cacheName: CACHE })) continue;
            const kept = await fromBefore(path, older);
            if (kept) {
              await cache.put(path, kept);
              continue;
            }
          }
          await cache.put(path, await download(path));
        }
      };
      const failed = (await Promise.allSettled(Array.from({ length: AT_ONCE }, worker))).find((r) => r.status === 'rejected');
      if (failed) {
        // Half a version is no use offline: drop it, and the browser tries again next visit.
        if (startedHere) await caches.delete(CACHE);
        throw failed.reason;
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Keep this version and the one before it (a page may still be running it); drop the rest.
      const older = (await ourCaches()).filter((name) => name !== CACHE);
      for (const name of older.slice(0, -1)) await caches.delete(name);
      for (const name of await caches.keys()) if (RETIRED.some((p) => name.startsWith(p))) await caches.delete(name);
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

/** A saved file: this version's first, then the one before. */
async function saved(path) {
  const names = (await ourCaches()).filter((name) => name !== CACHE);
  return (await caches.match(path, { cacheName: CACHE })) || (await fromBefore(path, names));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isOwnPath(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkWithin(request, NAVIGATION_TIMEOUT_MS).catch(async () => (await saved(SHELL)) || Response.error()));
    return;
  }

  // Only this build's files, and the folders that hold files of builds before it (an open
  // page may still ask for one of those). Icons are linked with ?v=, so it's by path.
  if (!FILES.includes(url.pathname) && !REUSABLE_DIRS.some((dir) => url.pathname.startsWith(dir))) return;
  event.respondWith(
    (async () => {
      const hit = await saved(url.pathname);
      if (hit) return hit;
      return fetch(request);
    })(),
  );
});
