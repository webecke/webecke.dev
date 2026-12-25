/**
 * A few seconds of "Waiting for Ben to accept" along the bottom, once you've asked for
 * another game. `asked` turns it on: only when it changes, so opening a page where you had
 * already asked shows nothing.
 */
import { useEffect, useRef, useState } from 'react';

const SHOW_MS = 4000;

export function WaitingToast({ asked, names }: { asked: boolean; /** Who still has to say yes. */ names: string[] }) {
  const [shown, setShown] = useState(false);
  const was = useRef(asked);
  useEffect(() => {
    const now = asked && !was.current;
    was.current = asked;
    setShown(now);
    if (!now) return;
    const t = setTimeout(() => setShown(false), SHOW_MS);
    return () => clearTimeout(t);
  }, [asked]);
  return (
    // Always here, so screen readers say what appears in it.
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-60 flex justify-center">
      {shown && names.length > 0 && (
        <p className="ember-rise bg-foreground text-background rounded-2xl px-4 py-3 text-center font-semibold shadow-lg">Waiting for {new Intl.ListFormat('en', { type: 'conjunction' }).format(names)} to accept</p>
      )}
    </div>
  );
}
