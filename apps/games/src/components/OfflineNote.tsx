/**
 * A line under the header while the phone has no signal: the games on this phone still
 * work, and what needs the internet waits. Nothing shows while it's online.
 */
import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => globalThis.navigator?.onLine !== false);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

export function OfflineNote() {
  if (useOnline()) return null;
  return (
    <p role="status" className="bg-muted text-muted-foreground flex items-center justify-center gap-2 px-4 py-2 text-center text-sm">
      <WifiOff className="size-4 shrink-0" aria-hidden />
      <span>No signal. Games on this phone still play; online games, leaderboards and saving to your account wait until you’re back.</span>
    </p>
  );
}
