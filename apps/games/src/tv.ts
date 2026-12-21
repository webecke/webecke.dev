/**
 * What a page shown on a TV needs (Mafia's and Undertow's TV mode, Goat Royale's TV):
 * growing with the screen, keeping it awake, and going full screen.
 */
import { useEffect, useLayoutEffect, useState } from 'react';

/** Grows the page with the screen (styles.css, `data-tv`) and keeps the screen awake. */
export function useTvScreen() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.tv = '';
    return () => {
      delete root.dataset.tv;
    };
  }, []);
  useWakeLock(true);
}

/** Keeps the screen awake while `on` (and the page is showing). */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const grab = () => {
      if (stopped || document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (stopped) void l.release();
          else lock = l;
        },
        () => {},
      );
    };
    // The browser lets go when the page is hidden; take it again when it's back.
    grab();
    document.addEventListener('visibilitychange', grab);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', grab);
      void lock?.release();
    };
  }, [on]);
}

export function useFullscreen() {
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const update = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen().catch(() => {});
  };
  return { can: !!document.fullscreenEnabled, on, toggle };
}
