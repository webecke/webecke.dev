/**
 * The live connection to one online game (its Durable Object, through a path like
 * /api/tack/games/<id>/socket), for Tack and Mafia. It gets the whole game after every
 * change, reconnects by itself (sooner when the phone wakes the page), and sends "ping"
 * now and then so the connection isn't dropped while nobody moves.
 *
 * The game sends `{ t: 'state', game }` after every change, `{ t: 'error', message }` when
 * it refuses something, and `{ t: 'gone' }` when there's no such game.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
const PING_MS = 25_000;
/**
 * `path`: the game's socket, e.g. /api/tack/games/<id>/socket. `signedInAs`: who's signed
 * in ('' for nobody), or undefined while that's still loading; it waits, so the game sees
 * the right person.
 */
export function useLiveSocket(path, signedInAs) {
    const [game, setGame] = useState(null);
    const [gone, setGone] = useState(false);
    const [connected, setConnected] = useState(false);
    const [error, setError] = useState(null);
    const socket = useRef(null);
    useEffect(() => {
        if (signedInAs === undefined)
            return;
        let stopped = false;
        let retry;
        let ping;
        let failures = 0;
        const connect = () => {
            if (stopped || (socket.current && socket.current.readyState <= WebSocket.OPEN))
                return;
            clearTimeout(retry);
            const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`);
            socket.current = ws;
            let opened = false;
            ws.onopen = () => {
                opened = true;
                failures = 0;
                setConnected(true);
                clearInterval(ping);
                ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), PING_MS);
            };
            ws.onmessage = (e) => {
                if (e.data === 'pong')
                    return;
                const m = JSON.parse(e.data);
                if (m.t === 'state') {
                    setGame(m.game);
                    setError(null);
                }
                else if (m.t === 'error')
                    setError(m.message);
                else if (m.t === 'gone') {
                    setGone(true);
                    stopped = true;
                    ws.close();
                }
            };
            ws.onclose = () => {
                clearInterval(ping);
                if (socket.current === ws)
                    socket.current = null;
                setConnected(false);
                if (stopped)
                    return;
                failures++;
                // A socket that never opened may be for a game that doesn't exist: a plain
                // request to the same address says (404), where a WebSocket can't.
                if (!opened && failures === 2) {
                    void fetch(path).then((r) => {
                        if (r.status === 404) {
                            setGone(true);
                            stopped = true;
                        }
                    }, () => { });
                }
                retry = setTimeout(connect, Math.min(15_000, 500 * 2 ** Math.min(failures, 5)));
            };
        };
        const onShow = () => {
            if (document.visibilityState === 'visible')
                connect();
        };
        connect();
        document.addEventListener('visibilitychange', onShow);
        return () => {
            stopped = true;
            clearTimeout(retry);
            clearInterval(ping);
            document.removeEventListener('visibilitychange', onShow);
            socket.current?.close();
            socket.current = null;
        };
        // A new sign-in means a new connection, as someone else.
    }, [path, signedInAs]);
    const send = useCallback((message) => {
        const ws = socket.current;
        if (ws?.readyState === WebSocket.OPEN)
            ws.send(JSON.stringify(message));
        else
            setError('Reconnecting… try again in a moment.');
    }, []);
    return { game, gone, connected, error, send };
}
