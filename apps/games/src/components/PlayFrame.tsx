/**
 * Full screen play for the quick, real-time games (the arcade games, Goat Sumo, Goat
 * Royale here): the game, its score and its controls fill the screen, and nothing else on
 * the page can scroll, zoom or bounce while you play fast.
 *
 * - `useFullScreenPlay()` says whether it's on. The choice is kept on the phone, so a
 *   game you played full screen opens that way next time, in every quick game.
 * - Where the browser has real full screen (Android, desktops, iPads), turning it on asks
 *   for that too. iPhones don't, so there it's the page itself filling the screen.
 * - `<Fit>` sizes a game's board: as big as fits, keeping its shape. Outside full screen
 *   it leaves `reserve` of the screen's height for what's above and below it.
 */
import { Button, cn } from '@webecke/ui';
import { Maximize2, Minimize2 } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useWakeLock } from '../tv';

const KEY = 'games:play-full:v1';

function loadChoice(): boolean | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === '1' ? true : v === '0' ? false : null;
  } catch {
    return null;
  }
}

function saveChoice(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // It just won't remember.
  }
}

const isTouch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

export interface FullScreenPlay {
  on: boolean;
  set: (on: boolean) => void;
  toggle: () => void;
}

/**
 * Whether the game fills the screen. With no choice kept yet it's off, unless
 * `touchDefault` and this is a phone or tablet.
 */
export function useFullScreenPlay({ touchDefault = false }: { touchDefault?: boolean } = {}): FullScreenPlay {
  const [on, setOn] = useState(() => loadChoice() ?? (touchDefault && isTouch()));
  const native = useRef(false);

  const set = useCallback((next: boolean) => {
    setOn(next);
    saveChoice(next);
    if (next) {
      // Real full screen too, where there is one (it needs this tap, so only here).
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(
          () => (native.current = true),
          () => {},
        );
      }
    } else if (document.fullscreenElement) {
      native.current = false;
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Leaving the browser's full screen (Esc, a swipe) leaves full screen play too.
  useEffect(() => {
    const change = () => {
      if (!document.fullscreenElement && native.current) {
        native.current = false;
        setOn(false);
        saveChoice(false);
      }
    };
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);

  // Leaving the page leaves the browser's full screen; the choice stays for next time.
  useEffect(
    () => () => {
      if (native.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    },
    [],
  );

  // While it's on, the page under it can't scroll or bounce, and the screen stays awake.
  useLayoutEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    root.classList.add('play-full');
    return () => root.classList.remove('play-full');
  }, [on]);
  useWakeLock(on);

  return { on, set, toggle: () => set(!on) };
}

const InFullScreen = createContext(false);

/**
 * What fills the screen in full screen play: `bar` across the top (the way out, the
 * game's name), then the children in a column. Outside full screen it's just a column, in
 * place on the page. The same elements either way, so a game never restarts when it
 * changes.
 */
export function PlayFrame({ play, bar, className, children }: { play: FullScreenPlay; bar?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2',
        play.on &&
          'bg-background fixed inset-0 z-40 touch-none overscroll-none pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] select-none [-webkit-touch-callout:none]',
        className,
      )}
      role={play.on ? 'region' : undefined}
      aria-label={play.on ? 'Full screen game' : undefined}
    >
      {play.on ? <div className="mx-auto flex w-full max-w-xl items-center gap-2">{bar}</div> : null}
      <InFullScreen.Provider value={play.on}>{children}</InFullScreen.Provider>
    </div>
  );
}

/** True inside a PlayFrame that fills the screen. */
export const useInFullScreen = () => useContext(InFullScreen);

/** The button that turns full screen play on and off. */
export function FullScreenButton({ play, variant = 'ghost', className }: { play: FullScreenPlay; variant?: 'ghost' | 'outline'; className?: string }) {
  return (
    <Button variant={variant} size="icon" className={className} aria-label={play.on ? 'Leave full screen' : 'Play full screen'} title={play.on ? 'Leave full screen' : 'Play full screen'} aria-pressed={play.on} onClick={play.toggle}>
      {play.on ? <Minimize2 /> : <Maximize2 />}
    </Button>
  );
}

/**
 * A game's board, as big as it fits while keeping its shape (`ratio`, width over
 * height). In full screen it takes all the room its column leaves; on the page it's at
 * most the screen's height less `reserve` (what sits above and below it), and at least
 * `minWidth`.
 */
export function Fit({ ratio, reserve, minWidth, className, children }: { ratio: number; reserve: string; minWidth?: string; className?: string; children: ReactNode }) {
  const full = useInFullScreen();
  const outer: CSSProperties | undefined = full ? { containerType: 'size' } : undefined;
  const inner: CSSProperties = full
    ? { width: `min(100cqw, ${(100 * ratio).toFixed(3)}cqh)`, aspectRatio: String(ratio) }
    : { aspectRatio: String(ratio), maxWidth: `calc((100svh - ${reserve}) * ${ratio})`, minWidth };
  return (
    <div className={cn(full ? 'flex min-h-0 w-full !max-w-none flex-1 items-center justify-center' : 'w-full')} style={outer}>
      <div className={cn('relative mx-auto', !full && 'w-full', className)} style={inner}>
        {children}
      </div>
    </div>
  );
}

/** Focuses an element once it shows, without scrolling the page to it. */
export function useQuietFocus<T extends HTMLElement>(delay = 0, deps: unknown[] = []) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const t = setTimeout(() => ref.current?.focus({ preventScroll: true }), delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}
