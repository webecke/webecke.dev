/**
 * Keeps a signed-in person signed in while the page stays open.
 *
 * The gate's pass lasts 30 minutes and is renewed whenever the page talks to the server
 * (see "The user token" in docs/platform-spec.md). A game makes no requests while you
 * play, so a phone left on a level for half an hour would lose its pass without anyone
 * noticing: useUser() only asks who's signed in when the page loads, and a solve sent
 * after that went up as nobody and was turned away.
 *
 * So while someone is signed in, this asks again every 10 minutes (renewing the pass)
 * and whenever the page comes back on screen (finding out if the pass ran out while the
 * phone slept, so the page offers Sign in instead of looking signed in).
 */
import { useUser } from '@webecke/sdk/react';
import { useEffect } from 'react';
const EVERY_MS = 10 * 60 * 1000;
export function useFreshSignIn() {
    const { user, refresh } = useUser();
    const signedIn = !!user;
    useEffect(() => {
        if (!signedIn)
            return;
        const check = () => {
            if (document.visibilityState === 'visible')
                void refresh();
        };
        const timer = setInterval(check, EVERY_MS);
        document.addEventListener('visibilitychange', check);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', check);
        };
    }, [signedIn, refresh]);
}
