/**
 * One Pen Pals book on a page: fetched from the server, fetched again whenever it changes
 * (the live connection says so), and each other's strokes as they're drawn. What it shows
 * always comes from the server's answer; the live connection only carries strokes.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BookView, Invitation, LiveMessage, LiveNews } from '../../../shared/penpals/game';
import { parseSketch, type Sketch } from '../../../shared/sketch';
import { ApiError, api } from '../../api';
import { useLiveSocket } from '../../useLiveSocket';

export type Loaded = BookView | Invitation;

export function useBook(id: string, userId: string | undefined) {
  const [book, setBook] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  /** Your pen pal has the book open too. */
  const [here, setHere] = useState(false);
  /** Their drawing as it goes: for drawing `n`, before it's sent. */
  const [live, setLive] = useState<{ n: number; sketch: Sketch }>({ n: 0, sketch: [] });
  const liveNow = useRef(live);
  /** What this page is drawing, to send whole when they arrive or miss a stroke. */
  const mine = useRef<{ n: number; sketch: Sketch } | null>(null);
  const say = useRef<(m: LiveMessage) => void>(() => {});

  /** Takes a newer copy, never an older one that arrived late. */
  const take = useCallback((next: Loaded) => {
    setBook((was) => (was && 'version' in was && 'version' in next && next.version < was.version ? was : next));
    setError(null);
  }, []);
  const load = useCallback(async () => {
    try {
      take(await api<Loaded>(`/api/penpals/books/${id}`));
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setGone(true);
      else setError('Couldn’t open the book. Check your connection.');
    }
  }, [id, take]);

  const show = useCallback((next: { n: number; sketch: Sketch }) => {
    liveNow.current = next;
    setLive(next);
  }, []);
  const hear = useCallback(
    (raw: unknown) => {
      const m = raw as LiveMessage | LiveNews;
      if (m.t === 'changed') return void load();
      if (m.t === 'here') {
        setHere(m.them);
        if (m.them && mine.current) say.current({ t: 'sketch', ...mine.current });
        return;
      }
      if (m.t === 'ask') return void (mine.current && say.current({ t: 'sketch', ...mine.current }));
      if (m.t === 'sketch') {
        const sketch = parseSketch(m.sketch);
        if (sketch) show({ n: m.n, sketch });
        return;
      }
      if (m.t !== 'stroke') return;
      const stroke = parseSketch([m.s]);
      const now = liveNow.current.n === m.n ? liveNow.current.sketch : [];
      if (stroke && m.at === now.length) show({ n: m.n, sketch: [...now, ...stroke] });
      else say.current({ t: 'ask' });
    },
    [load, show],
  );

  const member = !!book && !('invite' in book);
  // Only a member may connect, so it waits until the book says so.
  const socket = useLiveSocket<never, LiveMessage>(`/api/penpals/books/${id}/socket`, member ? userId : undefined, hear, { closeWhenHidden: true });
  say.current = socket.sendQuiet;
  useEffect(() => {
    if (userId) void load();
  }, [userId, load]);
  // Connected again: something may have changed meanwhile. Gone: nobody's known to be here.
  useEffect(() => {
    if (socket.connected) void load();
    else setHere(false);
  }, [socket.connected, load]);

  /** This page's own drawing changed: their page draws it too. */
  const drew = useCallback((n: number, sketch: Sketch) => {
    const was = mine.current?.n === n ? mine.current.sketch : [];
    mine.current = { n, sketch };
    const one = sketch.length === was.length + 1 && was.every((s, i) => s === sketch[i]);
    say.current(one ? { t: 'stroke', n, at: was.length, s: sketch.at(-1)! } : { t: 'sketch', n, sketch });
  }, []);

  return { book, take, load, error, gone, here, live, drew };
}
