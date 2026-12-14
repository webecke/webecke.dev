import { jsx as _jsx } from "react/jsx-runtime";
/**
 * A tiny router: the page reads location.pathname and links change it without a reload.
 * The Worker serves index.html for every path (not_found_handling), so deep links work.
 */
import { useEffect, useState } from 'react';
const CHANGE = 'games:navigate';
export function navigate(to, replace = false) {
    if (to === location.pathname)
        return;
    history[replace ? 'replaceState' : 'pushState'](null, '', to);
    window.dispatchEvent(new Event(CHANGE));
    window.scrollTo(0, 0);
}
export function usePath() {
    const [path, setPath] = useState(location.pathname);
    useEffect(() => {
        const update = () => setPath(location.pathname);
        window.addEventListener('popstate', update);
        window.addEventListener(CHANGE, update);
        return () => {
            window.removeEventListener('popstate', update);
            window.removeEventListener(CHANGE, update);
        };
    }, []);
    return path;
}
/** An ordinary link that moves within the app without reloading the page. */
export function Link({ href, onClick, ...props }) {
    function go(e) {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
            return;
        e.preventDefault();
        navigate(href);
    }
    return _jsx("a", { href: href, onClick: go, ...props });
}
