/**
 * The push-only service worker. The gate serves this text at /_webecke/push/sw.js on
 * every app with notifications (the SDK's dev mode does the same locally); `usePush()`
 * registers it with scope /_webecke/push/ on browsers that need a service worker for push
 * (Chrome, Firefox, Edge, Safari before 18.4). Safari 18.4+ subscribes from the page and
 * shows the same message by itself (Declarative Web Push).
 *
 * It has no fetch handler, so it never caches or serves anything, and no page lives
 * under its scope, so it never controls the app's pages. It shows the Declarative Web
 * Push message and, on a tap, opens its page only if that's on the app's own site.
 *
 * Plain ES2017 with no imports: it runs as-is in the browser.
 */
export const PUSH_SW_SOURCE = `// webecke.dev: notifications only. Never caches or serves pages.
'use strict';

self.addEventListener('install', function () {
  self.skipWaiting();
});

function sameSite(url) {
  if (typeof url !== 'string') return new URL('/', self.location.origin).href;
  try {
    var u = new URL(url, self.location.origin);
    if (u.origin === self.location.origin && (u.protocol === 'https:' || u.protocol === 'http:')) return u.href;
  } catch (e) {}
  return new URL('/', self.location.origin).href;
}

function text(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : undefined;
}

self.addEventListener('push', function (event) {
  var message = null;
  try {
    message = event.data ? event.data.json() : null;
  } catch (e) {}
  var n = message && message.web_push === 8030 && message.notification;
  if (!n || typeof n !== 'object' || typeof n.navigate !== 'string') return;
  var options = { body: text(n.body, 1000), data: { navigate: sameSite(n.navigate) } };
  var tag = text(n.tag, 64);
  if (tag) options.tag = tag;
  event.waitUntil(self.registration.showNotification(text(n.title, 200) || self.location.hostname, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var data = event.notification.data;
  event.waitUntil(self.clients.openWindow(sameSite(data && data.navigate)));
});
`;
