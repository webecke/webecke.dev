/** Small hooks: the page's path (a two-page app needs no router library) and polling. */
import { useCallback, useEffect, useRef, useSyncExternalStore, type MouseEvent } from 'react';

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
 * once when it comes back on screen. Returns a function to call it right away.
 */
export function usePoll(fn: () => Promise<unknown> | void, ms: number, active = true): () => void {
  const saved = useRef(fn);
  saved.current = fn;
  const run = useCallback(() => void saved.current(), []);
  useEffect(() => {
    if (!active) return;
    run();
    const t = setInterval(() => document.visibilityState === 'visible' && run(), ms);
    const onShow = () => document.visibilityState === 'visible' && run();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [active, ms, run]);
  return run;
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
