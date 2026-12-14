/**
 * Practice (/undertow/practice/<diver|mimic|any>): a whole game on this phone against
 * seven computer divers. The real rules (shared/undertow/room.ts) run here instead of
 * on the server, and the same screens show it. Nothing is saved or recorded, and you
 * don't need to sign in.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, GameView, Role } from '../../../shared/undertow/online';
import { PRACTICE_YOU, PracticeBots, newPractice } from '../../../shared/undertow/practice';
import { apply, positions, tick, view, type Ctx } from '../../../shared/undertow/room';
import { navigate } from '../../router';
import { Screen } from './Screen';
import type { Snap } from './Stage';

const ctxNow = (): Ctx => ({ now: Date.now(), rand: Math.random });

export function UndertowPractice({ role }: { role: Role | 'any' }) {
  const [round, setRound] = useState(0);
  return <Run key={round} role={role} onAgain={() => setRound((r) => r + 1)} />;
}

function Run({ role, onAgain }: { role: Role | 'any'; onAgain: () => void }) {
  const [room] = useState(() => newPractice(role, ctxNow()));
  const [bots] = useState(() => new PracticeBots(Math.random));
  const [game, setGame] = useState<GameView>(() => view(room, PRACTICE_YOU, Date.now()));
  const [error, setError] = useState<string | null>(null);
  const snaps = useRef<Snap[]>([]);
  const shown = useRef(room.version);
  // Local development only (left out of real builds): lets a test script look at and
  // move things in a practice game.
  if (import.meta.env.DEV) (window as unknown as { undertowPractice?: unknown }).undertowPractice = room;

  const refresh = useCallback(() => {
    shown.current = room.version;
    setGame(view(room, PRACTICE_YOU, Date.now()));
  }, [room]);

  useEffect(() => {
    let last = Date.now();
    let phase = room.phase;
    const t = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.5, (now - last) / 1000);
      last = now;
      bots.step(room, now, dt);
      tick(room, { now, rand: Math.random });
      if (room.phase !== phase) {
        phase = room.phase;
        snaps.current = [];
      }
      snaps.current.push({ at: performance.now(), p: positions(room, PRACTICE_YOU, now) });
      if (snaps.current.length > 8) snaps.current.shift();
      if (room.version !== shown.current) refresh();
    }, 100);
    return () => clearInterval(t);
  }, [room, bots, refresh]);

  const send = useCallback(
    (m: ClientMessage) => {
      const out = apply(room, PRACTICE_YOU, m, ctxNow());
      if ('error' in out) {
        setError(out.error);
        setTimeout(() => setError(null), 2500);
        refresh();
      } else if (out.all || out.me) refresh();
    },
    [room, refresh],
  );

  return <Screen game={game} send={send} snaps={snaps} error={error} onLeave={() => navigate('/undertow')} onAgain={onAgain} />;
}
