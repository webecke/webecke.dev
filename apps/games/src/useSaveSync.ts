/** Keeps account saves in step while the app is open (src/saves.ts). */
import { useEffect } from 'react';
import { syncSaves } from './saves';

/**
 * Keeps the saves in step while the app is open: now, when someone signs in (`owner`
 * changes), when the phone comes back online and when the app comes back to the front.
 */
export function useSaveSync(owner: string | null) {
  useEffect(() => {
    if (!owner) return;
    const run = () => {
      if (document.visibilityState === 'visible') void syncSaves();
    };
    run();
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.removeEventListener('online', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, [owner]);
}
