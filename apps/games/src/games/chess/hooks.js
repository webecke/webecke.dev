/** Chess's small hooks: links within the app, polling, and the clock. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { navigate } from '../../router';
export { navigate };
/** onClick for an <a href>: moves within the app without reloading, but lets ⌘/ctrl-click open a tab. */
export function linkTo(path) {
    return {
        href: path,
        onClick: (e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)
                return;
            e.preventDefault();
            navigate(path);
        },
    };
}
/**
 * Calls `fn` now and then every `ms` while `active` and the page is on screen; again at
 * once when it comes back on screen. Returns a function to call it right away.
 */
export function usePoll(fn, ms, active = true) {
    const saved = useRef(fn);
    saved.current = fn;
    const run = useCallback(() => void saved.current(), []);
    useEffect(() => {
        if (!active)
            return;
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
export function ago(iso, now = Date.now()) {
    const s = Math.max(0, (now - Date.parse(iso)) / 1000);
    if (s < 60)
        return 'just now';
    if (s < 3600)
        return `${Math.floor(s / 60)} min ago`;
    if (s < 86400)
        return `${Math.floor(s / 3600)} h ago`;
    const d = Math.floor(s / 86400);
    return `${d} day${d === 1 ? '' : 's'} ago`;
}
/** The time (performance.now()), updated every `ms` while `active`, so a clock can tick. */
export function useNow(active, ms = 100) {
    const [now, setNow] = useState(() => performance.now());
    useEffect(() => {
        if (!active)
            return;
        setNow(performance.now());
        const t = setInterval(() => setNow(performance.now()), ms);
        return () => clearInterval(t);
    }, [active, ms]);
    return now;
}
/** A clock reading: "1:05:00", "9:59", "0:42", and tenths under 10 seconds ("7.3"). */
export function formatClock(ms) {
    const left = Math.max(0, ms);
    if (left < 10_000)
        return (Math.floor(left / 100) / 10).toFixed(1);
    const total = Math.ceil(left / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = String(total % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
