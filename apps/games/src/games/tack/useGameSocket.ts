/**
 * The live connection to one online game (its Durable Object, through
 * /api/tack/games/<id>/socket). It gets the whole game after every change, reconnects
 * by itself (sooner when the phone wakes the page), and sends "ping" now and then so
 * the connection isn't dropped while nobody moves.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, GameView, ServerMessage } from '../../../shared/tack/online';

export interface GameSocket {
  game: GameView | null;
  /** The game doesn't exist (or was deleted after a month unused). */
  gone: boolean;
  connected: boolean;
  /** The last thing the game refused, until the next change. */
  error: string | null;
  send: (message: ClientMessage) => void;
}

const PING_MS = 25_000;

/**
 * `signedInAs`: who's signed in ('' for nobody), or undefined while that's still
 * loading; it waits, so the game sees the right person.
 */
export function useGameSocket(id: string, signedInAs: string | undefined): GameSocket {
  const [game, setGame] = useState<GameView | null>(null);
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

    const connect = () => {
      if (stopped || (socket.current && socket.current.readyState <= WebSocket.OPEN)) return;
      clearTimeout(retry);
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/tack/games/${id}/socket`);
      socket.current = ws;
      let opened = false;
      ws.onopen = () => {
        opened = true;
        failures = 0;
        setConnected(true);
        clearInterval(ping);
        ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), PING_MS);
      };
      ws.onmessage = (e: MessageEvent<string>) => {
        if (e.data === 'pong') return;
        const m = JSON.parse(e.data) as ServerMessage;
        if (m.t === 'state') {
          setGame(m.game);
          setError(null);
        } else if (m.t === 'error') setError(m.message);
        else if (m.t === 'gone') {
          setGone(true);
          stopped = true;
          ws.close();
        }
      };
      ws.onclose = () => {
        clearInterval(ping);
        if (socket.current === ws) socket.current = null;
        setConnected(false);
        if (stopped) return;
        failures++;
        // A socket that never opened may be for a game that doesn't exist: a plain
        // request to the same address says (404), where a WebSocket can't.
        if (!opened && failures === 2) {
          void fetch(`/api/tack/games/${id}/socket`).then((r) => {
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
      if (document.visibilityState === 'visible') connect();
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
  }, [id, signedInAs]);

  const send = useCallback((message: ClientMessage) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
    else setError('Reconnecting… try again in a moment.');
  }, []);

  return { game, gone, connected, error, send };
}
