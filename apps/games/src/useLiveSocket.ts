/**
 * The live connection to one online game (its Durable Object, through a path like
 * /api/tack/games/<id>/socket), for Tack and Mafia. It gets the whole game after every
 * change, reconnects by itself (sooner when the phone wakes the page), and sends "ping"
 * now and then so the connection isn't dropped while nobody moves.
 *
 * The game sends `{ t: 'state', game }` after every change, `{ t: 'error', message }` when
 * it refuses something, and `{ t: 'gone' }` when there's no such game. Anything else goes
 * to `onOther`, outside React (Undertow's positions, ten times a second).
 *
 * `closeWhenHidden` (Tack and the table games) lets go of the connection the moment the
 * page is hidden and connects again when it's shown. A game counts whoever is connected as
 * looking at it, and skips their turn notifications (worker/turns.ts); a phone keeps a
 * hidden page's connection open for a while, so without this the notification for a move
 * made just after someone switched away never came.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { checkBuild } from './build';

type ServerMessage<G> = { t: 'state'; game: G } | { t: 'error'; message: string } | { t: 'gone' };

export interface LiveSocket<G, C> {
  game: G | null;
  /** The game doesn't exist (or was deleted after a month unused). */
  gone: boolean;
  connected: boolean;
  /** The last thing the game refused, until the next change. */
  error: string | null;
  send: (message: C) => void;
  /** Sends if connected, else drops it without a word: for many small messages a second (a stick, a position). */
  sendQuiet: (message: C) => void;
}

const PING_MS = 25_000;

/**
 * `path`: the game's socket, e.g. /api/tack/games/<id>/socket. `signedInAs`: who's signed
 * in ('' for nobody), or undefined while that's still loading; it waits, so the game sees
 * the right person.
 */
export function useLiveSocket<G, C>(
  path: string,
  signedInAs: string | undefined,
  onOther?: (message: unknown) => void,
  options: { closeWhenHidden?: boolean } = {},
): LiveSocket<G, C> {
  const closeWhenHidden = options.closeWhenHidden === true;
  const [game, setGame] = useState<G | null>(null);
  const other = useRef(onOther);
  other.current = onOther;
  const [gone, setGone] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (signedInAs === undefined) return;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let failures = 0;
    /** Whether this connection has been open before: opening again means it dropped. */
    let wasOpen = false;
    /** Hidden, with `closeWhenHidden`: not connected on purpose until it's shown. */
    let away = false;

    const connect = () => {
      if (stopped || away || (socket.current && socket.current.readyState <= WebSocket.OPEN)) return;
      clearTimeout(retry);
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`);
      socket.current = ws;
      let opened = false;
      ws.onopen = () => {
        opened = true;
        failures = 0;
        // Back after a drop, which a deploy causes (it restarts every game): if this page
        // is from before it, move onto the new build (src/build.ts).
        if (wasOpen) void checkBuild();
        wasOpen = true;
        setConnected(true);
        clearInterval(ping);
        ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), PING_MS);
      };
      ws.onmessage = (e: MessageEvent<string>) => {
        if (e.data === 'pong') return;
        const m = JSON.parse(e.data) as ServerMessage<G> | { t: '' };
        if (m.t === 'state') {
          setGame(m.game);
          setError(null);
        } else if (m.t === 'error') setError(m.message);
        else if (m.t === 'gone') {
          setGone(true);
          stopped = true;
          ws.close();
        } else other.current?.(m);
      };
      ws.onclose = () => {
        clearInterval(ping);
        if (socket.current === ws) socket.current = null;
        setConnected(false);
        if (stopped || away) return;
        failures++;
        // A socket that never opened may be for a game that doesn't exist: a plain
        // request to the same address says (404), where a WebSocket can't.
        if (!opened && failures === 2) {
          void fetch(path).then((r) => {
            if (r.status === 404) {
              setGone(true);
              stopped = true;
            }
          }, () => {});
        }
        retry = setTimeout(connect, Math.min(15_000, 500 * 2 ** Math.min(failures, 5)));
      };
    };

    const onShow = () => {
      if (document.visibilityState === 'visible') {
        away = false;
        connect();
      } else if (closeWhenHidden) {
        away = true;
        clearTimeout(retry);
        socket.current?.close();
      }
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
  }, [path, signedInAs, closeWhenHidden]);

  const send = useCallback((message: C) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
    else setError('Reconnecting… try again in a moment.');
  }, []);

  const sendQuiet = useCallback((message: C) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  }, []);

  return { game, gone, connected, error, send, sendQuiet };
}
