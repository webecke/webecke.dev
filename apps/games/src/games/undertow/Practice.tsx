/**
 * Practice (/undertow/practice/<diver|mimic|any>, and /<map> after it for another map): a whole game on this phone against
 * seven computer divers. The real rules (shared/undertow/game.ts) run here instead of
 * on the server, and the same screens show it. Nothing is saved or recorded, and you
 * don't need to sign in.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, GameView, Role } from '../../../shared/undertow/online';
import type { MapChoice } from '../../../shared/undertow/maps';
import { PRACTICE_YOU, PracticeBots, newPractice } from '../../../shared/undertow/practice';
import { apply, positions, tick, view, type Ctx } from '../../../shared/undertow/game';
import { navigate } from '../../router';
import { Screen } from './Screen';
import type { Snap } from './Stage';
import { usePlayStart } from '../../plays';

const ctxNow = (): Ctx => ({ now: Date.now(), rand: Math.random });

export function UndertowPractice({ role, map }: { role: Role | 'any'; map?: MapChoice }) {
  const [round, setRound] = useState(0);
  // A go each time a practice game starts: opening it, and each Play again.
  usePlayStart('undertow', `${role}:${round}`);
  return <Run key={round} role={role} map={map} onAgain={() => setRound((r) => r + 1)} />;
}

function Run({ role, map, onAgain }: { role: Role | 'any'; map?: MapChoice; onAgain: () => void }) {
  const [data] = useState(() => newPractice(role, ctxNow(), map));
  const [bots] = useState(() => new PracticeBots(Math.random));
  const [game, setGame] = useState<GameView>(() => view(data, PRACTICE_YOU, Date.now()));
  const [error, setError] = useState<string | null>(null);
  const snaps = useRef<Snap[]>([]);
  const shown = useRef(data.version);
  // Local development only (left out of real builds): lets a test script look at and
  // move things in a practice game.
  if (import.meta.env.DEV) (window as unknown as { undertowPractice?: unknown }).undertowPractice = data;

  const refresh = useCallback(() => {
    shown.current = data.version;
    setGame(view(data, PRACTICE_YOU, Date.now()));
  }, [data]);

  useEffect(() => {
    let last = Date.now();
    let phase = data.phase;
    const t = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.5, (now - last) / 1000);
      last = now;
      bots.step(data, now, dt);
      tick(data, { now, rand: Math.random });
      if (data.phase !== phase) {
        phase = data.phase;
        snaps.current = [];
      }
      snaps.current.push({ at: performance.now(), p: positions(data, PRACTICE_YOU, now) });
      if (snaps.current.length > 8) snaps.current.shift();
      if (data.version !== shown.current) refresh();
    }, 100);
    return () => clearInterval(t);
  }, [data, bots, refresh]);

  const send = useCallback(
    (m: ClientMessage) => {
      const out = apply(data, PRACTICE_YOU, m, ctxNow());
      if ('error' in out) {
        setError(out.error);
        setTimeout(() => setError(null), 2500);
        refresh();
      } else if (out.all || out.me) refresh();
    },
    [data, refresh],
  );

  return <Screen game={game} send={send} snaps={snaps} error={error} onLeave={() => navigate('/undertow')} onAgain={onAgain} />;
}
