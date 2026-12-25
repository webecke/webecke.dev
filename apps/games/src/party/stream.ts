/**
 * A room page's stream (`stream` in shared/party/activity.ts): many small messages a second,
 * passed on by the room and never saved. A game's screens send with `send` and hear with
 * `listen`, outside React, so sixty sticks a second don't re-render anything.
 */
import { useCallback, useMemo, useRef } from 'react';
import type { ClientMessage } from '../../shared/party/online';

export type Heard = (from: string | null, m: unknown) => void;

export interface StreamPort {
  /** A stream message, dropped quietly while reconnecting. */
  send(m: unknown): void;
  /** Hears every stream message (`from`: the seat that sent it, or null from the runner or the rules) until the returned function is called. */
  listen(fn: Heard): () => void;
}

/**
 * The port, the socket's `onOther` to feed it, and `through`, which the page points at the
 * socket's `sendQuiet` once it has one (the socket needs `onOther` first).
 */
export function useStreamPort() {
  const listeners = useRef(new Set<Heard>());
  const through = useRef<(m: ClientMessage) => void>(() => {});
  const onOther = useCallback((msg: unknown) => {
    const o = msg as { t?: string; from?: string | null; m?: unknown };
    if (o?.t === 's') for (const fn of listeners.current) fn(o.from ?? null, o.m);
  }, []);
  const port = useMemo<StreamPort>(
    () => ({
      send: (m) => through.current({ t: 's', m }),
      listen: (fn) => {
        listeners.current.add(fn);
        return () => void listeners.current.delete(fn);
      },
    }),
    [],
  );
  return { port, onOther, through };
}
