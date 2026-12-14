/**
 * Mafia's front page (/mafia): host a game, join one with its code, your record, and the
 * roles (each opens a practice game as it). A game is played with everyone in the same room (or on a call), each on their
 * own phone; the host can play too, or narrate from a laptop on the TV.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, ButtonLink, Input } from '@webecke/ui';
import { ArrowRight, BookOpen, ChevronRight, Drama, GraduationCap, LoaderCircle, LogIn, Moon, Sun, Trophy, Users, Vote } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { CODE_LENGTH, isCode, normalizeCode, type GameSummary, type MafiaRecord } from '../../../shared/mafia/online';
import { MAX_PLAYERS, MIN_PLAYERS, ROLES, ROLE_IDS, type Team } from '../../../shared/mafia/roles';
import { ApiError, api } from '../../api';
import { Link, navigate } from '../../router';
import { RoleIcon, Scene, TEAM_NAMES } from './art';
import { MafiaPage, Panel } from './parts';
import { lastGame } from './storage';

export function MafiaHome() {
  const { user, loading, login } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recent = lastGame();

  async function host() {
    if (!user) return login();
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>('/api/mafia/games', { method: 'POST' });
      navigate(`/mafia/${code}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return login();
      setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t start a game. Check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <MafiaPage title="Mafia" back="/" backLabel="All games">
      <Scene time="night" seed={11} className="min-h-64 sm:min-h-80">
        <div className="flex h-full min-h-64 flex-col justify-end gap-2 bg-linear-to-t from-black/85 via-black/40 to-transparent p-5 sm:min-h-80 sm:p-8">
          <p className="text-(--gold) text-sm font-semibold tracking-[0.3em] uppercase">A party game of lies</p>
          <h1 className="font-heading text-5xl leading-none font-bold text-white italic sm:text-7xl">Mafia</h1>
          <p className="max-w-md text-white/85 sm:text-lg">
            The town sleeps. Someone in this room is a killer. {MIN_PLAYERS} to {MAX_PLAYERS} players, each on their own phone.
          </p>
        </div>
      </Scene>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Host a game" icon={<Users className="text-(--gold) size-5" />}>
          <p className="text-muted-foreground">Start a game and get a code. Everyone joins on their phone; you pick the roles.</p>
          {error && <Alert variant="destructive">{error}</Alert>}
          <Button size="lg" onClick={host} disabled={busy || loading}>
            {busy ? <LoaderCircle className="animate-spin" /> : user || loading ? <Moon /> : <LogIn />}
            {user || loading ? 'Host a game' : 'Sign in to host'}
          </Button>
          {recent && (
            <Button variant="outline" onClick={() => navigate(`/mafia/${recent}`)}>
              Back to game {recent} <ArrowRight />
            </Button>
          )}
        </Panel>
        <JoinBox />
      </div>

      <Panel title="Practice a role" icon={<GraduationCap className="text-(--gold) size-5" />}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <p className="text-muted-foreground flex-1">
            New to a role? Pick any one and play a whole game as it against the computer, on your own. No code, no sign-in, nothing recorded.
          </p>
          <ButtonLink href="/mafia/practice" variant="outline" size="lg">
            <Drama /> Pick a role
          </ButtonLink>
        </div>
      </Panel>

      {user && <RecordCard />}

      <Panel title="How it works" icon={<BookOpen className="text-(--gold) size-5" />}>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Step n={1} icon={<Users className="size-5" />} title="Gather the town">
            One person hosts and shares the code. Everyone joins on their own phone. The host picks the roles, or takes the suggested ones.
          </Step>
          <Step n={2} icon={<Moon className="size-5" />} title="Night falls">
            Everyone taps something on their phone. The Mafia picks a victim, the Doctor protects, the Detective snoops. Nobody can tell who’s doing what.
          </Step>
          <Step n={3} icon={<Sun className="size-5" />} title="Morning comes">
            The town finds out who didn’t make it. Then talk: accuse, defend, bluff.
          </Step>
          <Step n={4} icon={<Vote className="size-5" />} title="The town votes">
            Vote someone out of town. Get it right and the town is safer. Get it wrong… and night falls again.
          </Step>
        </ol>
        <p className="text-muted-foreground text-sm">
          The town wins when every killer is gone. The Mafia wins when it’s as big as everyone else. Put a laptop on the TV, open the game there, and turn on
          the narrator: it reads the news aloud to the room.
        </p>
      </Panel>

      <section className="flex flex-col gap-3">
        <div>
          <h3 className="text-lg font-bold">The roles</h3>
          <p className="text-muted-foreground text-sm">Tap one to practise it against the computer.</p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ROLE_IDS.map((id) => {
            const r = ROLES[id];
            return (
              <li key={id}>
                <Link
                  href={`/mafia/practice/${id}`}
                  aria-label={`${r.name}: ${r.short} Practise it`}
                  className={`team-${r.team} bg-card shadow-card hover:border-(--team)/60 focus-visible:ring-ring flex h-full gap-3 rounded-2xl border border-l-4 border-l-(--team) p-3 transition-colors focus-visible:ring-2 focus-visible:outline-none`}
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-(--team)/12">
                    <RoleIcon role={id} className="size-6" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-baseline gap-2">
                      <span className="font-bold">{r.name}</span>
                      <span className="text-xs font-semibold tracking-wide text-(--team) uppercase">{TEAM_NAMES[r.team]}</span>
                    </span>
                    <span className="text-muted-foreground text-sm">{r.short}</span>
                  </span>
                  <ChevronRight className="text-muted-foreground size-5 shrink-0 self-center" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </MafiaPage>
  );
}

function Step({ n, icon, title, children }: { n: number; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      <span className="text-(--gold) flex items-center gap-2 font-semibold">
        <span className="bg-(--gold)/15 flex size-8 items-center justify-center rounded-full text-sm">{n}</span>
        {icon}
      </span>
      <span className="font-bold">{title}</span>
      <span className="text-muted-foreground text-sm">{children}</span>
    </li>
  );
}

function JoinBox() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join(e: FormEvent) {
    e.preventDefault();
    const c = normalizeCode(code);
    if (!isCode(c)) return setError(`A code is ${CODE_LENGTH} letters, like BRKT.`);
    setBusy(true);
    setError(null);
    try {
      await api<GameSummary>(`/api/mafia/games/${c}`);
      navigate(`/mafia/${c}`);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? 'There’s no game with that code. Check it with the host.' : 'Couldn’t check that code. Try again.');
      setBusy(false);
    }
  }

  return (
    <Panel title="Join a game" icon={<ArrowRight className="text-(--gold) size-5" />}>
      <p className="text-muted-foreground">Got a code from the host? Type it here.</p>
      <form onSubmit={join} className="flex gap-2">
        <Input
          value={code}
          onChange={(e) => setCode(normalizeCode(e.target.value).slice(0, CODE_LENGTH))}
          placeholder="CODE"
          aria-label="Game code"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="font-heading h-13 flex-1 text-center text-2xl font-bold tracking-[0.4em] uppercase"
        />
        <Button type="submit" size="lg" disabled={busy || code.length < CODE_LENGTH}>
          {busy ? <LoaderCircle className="animate-spin" /> : 'Join'}
        </Button>
      </form>
      {error && <Alert variant="destructive">{error}</Alert>}
    </Panel>
  );
}

function RecordCard() {
  const [record, setRecord] = useState<MafiaRecord | null>(null);
  useEffect(() => {
    api<MafiaRecord>('/api/mafia/records').then(setRecord, () => {});
  }, []);
  if (!record || record.played === 0) return null;
  const pct = (won: number, played: number) => (played ? `${Math.round((won / played) * 100)}%` : '–');
  return (
    <Panel title="Your record" icon={<Trophy className="text-(--gold) size-5" />}>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Games" value={record.played} />
        <Stat label="Won" value={pct(record.won, record.played)} />
        <Stat label="Survived" value={pct(record.survived, record.played)} />
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {(['town', 'mafia', 'neutral'] as Team[]).map((t) => (
          <div key={t} className={`team-${t} flex items-center justify-between rounded-lg border border-(--team)/30 bg-(--team)/8 px-3 py-2`}>
            <span className="font-semibold text-(--team)">As {TEAM_NAMES[t]}</span>
            <span className="tabular-nums">
              {record.bySide[t].won} of {record.bySide[t].played} won
            </span>
          </div>
        ))}
      </div>
      {record.byRole.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {record.byRole.map((r) => (
            <li key={r.role} className="bg-muted flex items-center gap-1.5 rounded-full px-3 py-1 text-sm">
              <RoleIcon role={r.role} className="size-4" />
              {ROLES[r.role].name}
              <span className="text-muted-foreground tabular-nums">
                {r.won}/{r.played}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-muted rounded-lg p-2">
      <div className="font-heading text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-muted-foreground text-sm">{label}</div>
    </div>
  );
}
