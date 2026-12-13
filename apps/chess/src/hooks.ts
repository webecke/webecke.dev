/** Small hooks: the page's path (a two-page app needs no router library), polling and a live socket. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react';

const listeners = new Set<() => void>();
window.addEventListener('popstate', () => listeners.forEach((l) => l()));

export function navigate(path: string) {
  if (path === window.location.pathname) return;
  window.history.pushState(null, '', path);
  window.scrollTo(0, 0);
  listeners.forEach((l) => l());
}

export function usePath(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => window.location.pathname,
  );
}

/** onClick for an <a href>: moves within the app without reloading, but lets ⌘/ctrl-click open a tab. */
export function linkTo(path: string) {
  return {
    href: path,
    onClick: (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      navigate(path);
    },
  };
}

/**
 * Calls `fn` now and then every `ms` while `active` and the page is on screen; again at
 * once when it comes back on screen. Changing `ms` changes the pace without an extra
 * call. Returns a function to call it right away.
 */
export function usePoll(fn: () => Promise<unknown> | void, ms: number, active = true): () => void {
  const saved = useRef(fn);
  saved.current = fn;
  const run = useCallback(() => void saved.current(), []);
  useEffect(() => {
    if (!active) return;
    run();
    const onShow = () => document.visibilityState === 'visible' && run();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [active, run]);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => document.visibilityState === 'visible' && run(), ms);
    return () => clearInterval(t);
  }, [active, ms, run]);
  return run;
}

/** How often an open socket is checked, and how long the answer may take. */
const PING_EVERY_MS = 30_000;
const PONG_WITHIN_MS = 5_000;
const MAX_RETRY_MS = 30_000;

/**
 * Keeps a WebSocket to this site's `path` open while `active` and the page is on screen.
 * `onOpen` runs each time it (re)connects, so the page can fetch what it missed;
 * `onMessage` gets each message. Returns whether it's connected.
 *
 * Phones drop sockets when the screen locks, sometimes without saying so. When the page
 * comes back on screen it reconnects at once, or checks an open socket with a ping and
 * reconnects if nothing comes back. While hidden it doesn't retry.
 */
export function useLiveSocket(path: string, active: boolean, handlers: { onOpen(): void; onMessage(data: string): void }): boolean {
  const saved = useRef(handlers);
  saved.current = handlers;
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!active) return;
    const url = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}${path}`;
    let ws: WebSocket | null = null;
    let stopped = false;
    let attempts = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let pong: ReturnType<typeof setTimeout> | undefined;

    const check = (sock: WebSocket) => {
      if (sock.readyState !== WebSocket.OPEN || pong) return;
      sock.send('ping');
      pong = setTimeout(() => sock.close(), PONG_WITHIN_MS);
    };
    const connect = () => {
      clearTimeout(retry);
      if (stopped || document.visibilityState !== 'visible') return;
      if (ws && ws.readyState <= WebSocket.OPEN) return; // connecting or open
      const sock = new WebSocket(url);
      ws = sock;
      sock.onopen = () => {
        attempts = 0;
        setConnected(true);
        ping = setInterval(() => check(sock), PING_EVERY_MS);
        saved.current.onOpen();
      };
      sock.onmessage = (e) => {
        const data = String(e.data);
        if (data === 'pong') {
          clearTimeout(pong);
          pong = undefined;
        } else saved.current.onMessage(data);
      };
      sock.onclose = () => {
        clearInterval(ping);
        clearTimeout(pong);
        pong = undefined;
        if (ws !== sock) return;
        ws = null;
        setConnected(false);
        if (!stopped) retry = setTimeout(connect, Math.min(MAX_RETRY_MS, 1000 * 2 ** attempts++));
      };
    };
    const onShow = () => {
      if (document.visibilityState !== 'visible') return;
      if (ws?.readyState === WebSocket.OPEN) check(ws);
      else {
        attempts = 0;
        connect();
      }
    };
    connect();
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('online', onShow);
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(ping);
      clearTimeout(pong);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('online', onShow);
      ws?.close();
      ws = null;
      setConnected(false);
    };
  }, [active, path]);
  return connected;
}

/** "just now", "5 min ago", "2 h ago", "3 days ago". */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

/** The time (performance.now()), updated every `ms` while `active`, so a clock can tick. */
export function useNow(active: boolean, ms = 100): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!active) return;
    setNow(performance.now());
    const t = setInterval(() => setNow(performance.now()), ms);
    return () => clearInterval(t);
  }, [active, ms]);
  return now;
}

/** A clock reading: "1:05:00", "9:59", "0:42", and tenths under 10 seconds ("7.3"). */
export function formatClock(ms: number): string {
  const left = Math.max(0, ms);
  if (left < 10_000) return (Math.floor(left / 100) / 10).toFixed(1);
  const total = Math.ceil(left / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
