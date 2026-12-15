import { describe, expect, it, vi } from 'vitest';
import { PUSH_SW_SOURCE } from '../src/push-sw';

/** Runs the service worker's source against a stand-in `self`. */
function load(origin = 'https://recipes.webecke.dev') {
  const handlers: Record<string, (e: unknown) => void> = {};
  const self = {
    location: new URL(`${origin}/_webecke/push/sw.js`),
    addEventListener: (type: string, fn: (e: unknown) => void) => {
      handlers[type] = fn;
    },
    skipWaiting: vi.fn(),
    registration: { showNotification: vi.fn(async () => {}) },
    clients: { openWindow: vi.fn(async () => null) },
  };
  new Function('self', PUSH_SW_SOURCE)(self);
  const waited: Promise<unknown>[] = [];
  const push = (data: unknown) =>
    handlers.push({
      data: data === undefined ? null : { json: () => (typeof data === 'string' ? JSON.parse(data) : data) },
      waitUntil: (p: Promise<unknown>) => waited.push(p),
    });
  const click = (data: unknown) => {
    const close = vi.fn();
    handlers.notificationclick({ notification: { data, close }, waitUntil: (p: Promise<unknown>) => waited.push(p) });
    return close;
  };
  return { self, handlers, push, click, waited };
}

describe('push service worker', () => {
  it('handles only install, push and notification taps: no fetch handler, so it caches nothing', () => {
    const { handlers, self } = load();
    expect(Object.keys(handlers).sort()).toEqual(['install', 'notificationclick', 'push']);
    handlers.install({});
    expect(self.skipWaiting).toHaveBeenCalled();
    expect(PUSH_SW_SOURCE).not.toMatch(/\bcaches\.|['"]fetch['"]|\bfetch\(|importScripts\(/);
  });

  it('shows the Declarative Web Push message', () => {
    const { push, self, waited } = load();
    push({ web_push: 8030, notification: { title: 'New recipe', body: 'Lemon Bars', navigate: 'https://recipes.webecke.dev/r/42', tag: 'r42' } });
    expect(self.registration.showNotification).toHaveBeenCalledWith('New recipe', {
      body: 'Lemon Bars',
      tag: 'r42',
      data: { navigate: 'https://recipes.webecke.dev/r/42' },
    });
    expect(waited).toHaveLength(1);
  });

  it('ignores anything that isn’t a declarative push message', () => {
    const { push, self } = load();
    push(undefined);
    push({ notification: { title: 'x', navigate: '/' } });
    push({ web_push: 8030 });
    push({ web_push: 8030, notification: { title: 'x' } });
    push('not json {');
    expect(self.registration.showNotification).not.toHaveBeenCalled();
  });

  it('falls back to the host name for a missing title', () => {
    const { push, self } = load();
    push({ web_push: 8030, notification: { navigate: '/' } });
    expect(self.registration.showNotification).toHaveBeenCalledWith('recipes.webecke.dev', expect.anything());
  });

  it('opens the message’s page on a tap, but only on the app’s own site', () => {
    const { click, self } = load();
    const close = click({ navigate: 'https://recipes.webecke.dev/r/42?x=1' });
    expect(close).toHaveBeenCalled();
    expect(self.clients.openWindow).toHaveBeenLastCalledWith('https://recipes.webecke.dev/r/42?x=1');
    for (const navigate of ['https://evil.example/', 'https://chores.webecke.dev/', 'javascript:alert(1)', 'data:text/html,hi', 42]) {
      click({ navigate });
      expect(self.clients.openWindow, String(navigate)).toHaveBeenLastCalledWith('https://recipes.webecke.dev/');
    }
    click(null);
    expect(self.clients.openWindow).toHaveBeenLastCalledWith('https://recipes.webecke.dev/');
  });

  it('checks the page again when shown, in case a message names another site', () => {
    const { push, self } = load();
    push({ web_push: 8030, notification: { title: 'x', navigate: 'https://evil.example/' } });
    expect(self.registration.showNotification).toHaveBeenCalledWith('x', { body: undefined, data: { navigate: 'https://recipes.webecke.dev/' } });
  });
});
