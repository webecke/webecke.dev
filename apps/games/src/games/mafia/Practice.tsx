/**
 * Practice (/mafia/practice): pick any role and play a whole game with it on this phone,
 * against computer townsfolk. It's the real game, with its rules (shared/mafia/game.ts)
 * running here instead of on the server, so it plays exactly like the online one. Nobody
 * else sees it, nothing is recorded, and you don't need to sign in.
 */
import { Button, ButtonLink, cn } from '@webecke/ui';
import { Dices, Play as PlayIcon, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ClientMessage } from '../../../shared/mafia/online';
import { PRACTICE_SIZE, PRACTICE_YOU, botMove, startPractice } from '../../../shared/mafia/practice';
import { applyMessage, timeout, view, type Ctx, type GameData } from '../../../shared/mafia/game';
import { ROLES, ROLE_IDS, type RoleId, type Team } from '../../../shared/mafia/roles';
import { Link, navigate } from '../../router';
import { RoleIcon, Scene, TEAM_NAMES } from './art';
import { GameScreen } from './MafiaGame';
import { MafiaPage, Panel } from './parts';
import { usePlayStart } from '../../plays';

const ctxNow = (): Ctx => ({ now: new Date(), rand: Math.random });
const TEAMS: Team[] = ['town', 'mafia', 'neutral'];

const isRole = (s: string): s is RoleId => (ROLE_IDS as readonly string[]).includes(s);

/** The role picker. */
export function PracticePicker() {
  return (
    <MafiaPage title="Practice a role">
      <Scene time="dusk" seed={5} className="min-h-40 sm:min-h-52">
        <div className="flex min-h-40 flex-col justify-end gap-1 bg-linear-to-t from-black/85 via-black/40 to-transparent p-5 sm:min-h-52 sm:p-6">
          <p className="text-(--gold) text-sm font-semibold tracking-[0.3em] uppercase">Practice</p>
          <h3 className="font-heading text-4xl font-bold text-white italic sm:text-5xl">Try on a role</h3>
          <p className="max-w-lg text-white/85">
            Pick one and play a whole game as it, against {PRACTICE_SIZE - 1} computer players. Only you see it, and nothing is recorded.
          </p>
        </div>
      </Scene>
      <div>
        <Button size="lg" variant="outline" onClick={() => navigate(`/mafia/practice/${ROLE_IDS[Math.floor(Math.random() * ROLE_IDS.length)]}`)}>
          <Dices /> Surprise me
        </Button>
      </div>
      {TEAMS.map((team) => (
        <section key={team} className="flex flex-col gap-3">
          <h3 className={`team-${team} text-sm font-bold tracking-[0.2em] text-(--team) uppercase`}>{TEAM_NAMES[team]}</h3>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ROLE_IDS.filter((id) => ROLES[id].team === team).map((id) => (
              <li key={id}>
                <RoleChoice role={id} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </MafiaPage>
  );
}

function RoleChoice({ role }: { role: RoleId }) {
  const r = ROLES[role];
  return (
    <Link
      href={`/mafia/practice/${role}`}
      className={cn(
        `team-${r.team} bg-card shadow-card group flex h-full gap-3 rounded-2xl border border-l-4 border-l-(--team) p-3 transition-colors`,
        'hover:border-(--team)/60 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
      )}
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-(--team)/12 transition-transform group-hover:scale-110">
        <RoleIcon role={role} className="size-6" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-bold">{r.name}</span>
        <span className="text-muted-foreground text-sm">{r.card}</span>
        <span className="mt-1 flex items-center gap-1 text-sm font-semibold text-(--team)">
          <PlayIcon className="size-3.5" /> Play as the {r.name}
        </span>
      </span>
    </Link>
  );
}

/** How long a computer player takes to move, so the town seems to think. */
function thinking(d: GameData): number {
  if (d.phase === 'roles') return 250 + Math.random() * 400;
  if (d.phase === 'hunter') return 1500;
  if (d.phase === 'day') return 900 + Math.random() * 1400;
  return 600 + Math.random() * 900;
}

/** /mafia/practice/<role>: a practice game, or the picker for a role that doesn't exist. */
export function MafiaPractice({ role }: { role: string }) {
  return isRole(role) ? <PracticeGame role={role} /> : <PracticePicker />;
}

/** A practice game as one role. */
function PracticeGame({ role }: { role: RoleId }) {
  const [d, setD] = useState(() => startPractice(role, ctxNow()));
  const [error, setError] = useState<string | null>(null);
  // A go each time a practice game starts: opening it, and Play again or Start over.
  const [go, setGo] = useState(0);
  usePlayStart('mafia', `${role}:${go}`);
  const current = useRef(d);
  current.current = d;
  const step = useCallback((next: (cur: GameData) => ReturnType<typeof timeout>) => {
    const change = next(current.current);
    if (change && 'data' in change) setD(change.data);
  }, []);

  // The computer players' moves, one at a time; then the clock, if one is running.
  useEffect(() => {
    if (d.phase === 'over' || d.phase === 'cancelled') return;
    if (botMove(d, ctxNow())) {
      const t = setTimeout(() => step((cur) => botMove(cur, ctxNow())), thinking(d));
      return () => clearTimeout(t);
    }
    if (d.deadline !== null) {
      const t = setTimeout(() => step((cur) => timeout(cur, ctxNow())), Math.max(0, d.deadline - Date.now()) + 50);
      return () => clearTimeout(t);
    }
  }, [d, step]);

  const restart = useCallback(() => {
    setError(null);
    setD(startPractice(role, ctxNow()));
    setGo((n) => n + 1);
  }, [role]);
  const send = useCallback(
    (m: ClientMessage) => {
      if (m.t === 'again') return restart();
      if (m.t === 'cancel' || m.t === 'leave') return navigate('/mafia/practice');
      const change = applyMessage(current.current, PRACTICE_YOU, m, ctxNow());
      if ('error' in change) return setError(change.error);
      setError(null);
      setD(change.data);
    },
    [restart],
  );

  const everyone = useMemo(() => new Set(d.players.map((p) => p.id)), [d.players]);
  const g = useMemo(() => view(d, PRACTICE_YOU.id, everyone, 0, Date.now()), [d, everyone]);
  const stamp = useMemo(() => (g ? Date.now() : 0), [g]);
  const byKey = useMemo(() => new Map(g.players.map((p) => [p.key, p])), [g]);
  const who = useCallback((key: string) => byKey.get(key), [byKey]);
  const r = ROLES[role];

  return (
    <GameScreen
      g={g}
      send={send}
      connected
      who={who}
      back="/mafia/practice"
      backLabel="Pick another role"
      stamp={stamp}
      title={
        <span className="flex items-baseline gap-2">
          Practice <span className={`team-${r.team} font-heading text-(--team)`}>{r.name}</span>
        </span>
      }
      notice={error && <p className="text-destructive text-sm">{error}</p>}
      aside={
        <Panel title="Practice">
          <p className="text-muted-foreground text-sm">Everyone else here is the computer. Only you see this game, and nothing is recorded.</p>
          <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
            <Button variant="secondary" className="sm:flex-1 lg:flex-none" onClick={restart}>
              <RotateCcw /> Start over as the {r.name}
            </Button>
            <ButtonLink href="/mafia/practice" variant="outline" className="sm:flex-1 lg:flex-none">
              <Dices /> Try another role
            </ButtonLink>
          </div>
        </Panel>
      }
    />
  );
}
