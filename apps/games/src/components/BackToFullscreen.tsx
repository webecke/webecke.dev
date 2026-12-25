/**
 * After a page that was full screen reloads (onto a new build, src/build.ts), browsers let
 * it go back to full screen only from a button press. So a TV shows this: any press (a
 * click, a key, the remote's OK) puts it back. Escape stays out of full screen.
 */
import { Maximize } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { WAS_FULLSCREEN } from '../build';

function wanted(): boolean {
  try {
    return sessionStorage.getItem(WAS_FULLSCREEN) === '1' && !!document.fullscreenEnabled && !document.fullscreenElement;
  } catch {
    return false;
  }
}

export function BackToFullscreen() {
  const [show, setShow] = useState(wanted);
  useEffect(() => {
    if (!show) return;
    const done = (full: boolean) => {
      try {
        sessionStorage.removeItem(WAS_FULLSCREEN);
      } catch {
        // No storage: nothing to forget.
      }
      if (full) void document.documentElement.requestFullscreen().catch(() => {});
      setShow(false);
    };
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      done(e.key !== 'Escape');
    };
    const onPress = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      done(true);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerup', onPress, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerup', onPress, true);
    };
  }, [show]);
  if (!show) return null;
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex cursor-pointer flex-col items-center justify-center gap-4 bg-black/75 p-8 text-center text-white">
      <Maximize className="size-16" aria-hidden />
      <p className="font-heading text-4xl font-bold">Press any button for full screen</p>
      <p className="text-xl opacity-80">The games just updated. Escape stays as it is.</p>
    </div>,
    document.body,
  );
}
