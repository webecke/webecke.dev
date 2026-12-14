/**
 * Undertow's front page (/undertow): host a game, join one with its code, practise
 * against the computer, your record, and how it's played.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, ButtonLink, Input } from '@webecke/ui';
import { ArrowRight, BookOpen, Dices, Gamepad2, GraduationCap, Keyboard, LoaderCircle, LogIn, Trophy, Users, Vote, Waves, Wrench } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { CODE_LENGTH, MAX_PLAYERS, MIN_PLAYERS, SUITS, isCode, normalizeCode, type GameSummary, type UndertowRecord } from '../../../shared/undertow/online';
import { ApiError, api } from '../../api';
import { navigate } from '../../router';
import { DiverBadge } from './art';
import { HelmetMark, Panel, UndertowPage } from './parts';
import { lastGame } from './storage';

export function UndertowHome() {
  const { user, loading, login } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recent = lastGame();

  async function host() {
    if (!user) return login();
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>('/api/undertow/games', { method: 'POST' });
      navigate(`/undertow/${code}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return login();
      setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t start a game. Check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <UndertowPage title="Undertow" back="/" backLabel="All games">
      <div className="deep relative overflow-hidden rounded-3xl border border-white/10">
        <div className="bubbles pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative flex min-h-64 flex-col justify-end gap-2 p-5 sm:min-h-80 sm:p-8">
          <div className="mb-auto flex gap-1 self-end sm:absolute sm:top-8 sm:right-10 sm:mb-0" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <DiverBadge key={i} suit={[1, 0, 8, 5][i]!} facing={i % 2 ? -1 : 1} className={`drift-${i % 2} size-12 sm:size-20`} />
            ))}
          </div>
          <span className="eyes pointer-events-none absolute top-1/2 left-[62%] flex gap-3" aria-hidden>
            <span className="h-2 w-4 rounded-full bg-(--mimic)" />
            <span className="h-2 w-4 rounded-full bg-(--mimic)" />
          </span>
          <p className="text-(--glow) text-sm font-semibold tracking-[0.3em] uppercase">A party game in the deep</p>
          <h1 className="font-heading text-5xl leading-none font-bold text-white sm:text-7xl">Undertow</h1>
          <p className="max-w-lg text-white/85 sm:text-lg">
            Divers fixing a station on the sea floor. Something down there is wearing a diving suit. {MIN_PLAYERS} to {MAX_PLAYERS} players, each on their own phone.
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Host a game" icon={<Users className="text-(--glow) size-5" />}>
          <p className="text-muted-foreground">Start a game and get a code. Everyone joins on their own phone, in the same room or on a call.</p>
          {error && <Alert variant="destructive">{error}</Alert>}
          <Button size="lg" onClick={host} disabled={busy || loading}>
            {busy ? <LoaderCircle className="animate-spin" /> : user || loading ? <Waves /> : <LogIn />}
            {user || loading ? 'Host a game' : 'Sign in to host'}
          </Button>
          {recent && (
            <Button variant="outline" onClick={() => navigate(`/undertow/${recent}`)}>
              Back to game {recent} <ArrowRight />
            </Button>
          )}
        </Panel>
        <JoinBox />
      </div>

      <Panel title="Practice" icon={<GraduationCap className="text-(--glow) size-5" />}>
        <p className="text-muted-foreground">Play a whole dive on your own against seven computer divers. No code, no sign-in, nothing recorded.</p>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/undertow/practice/diver" size="lg">
            <Wrench /> As a diver
          </ButtonLink>
          <ButtonLink href="/undertow/practice/mimic" size="lg" variant="outline">
            <span className="text-(--mimic)">●</span> As a Mimic
          </ButtonLink>
          <ButtonLink href="/undertow/practice/any" size="lg" variant="outline">
            <Dices /> Surprise me
          </ButtonLink>
        </div>
      </Panel>

      {user && <RecordCard />}

      <Panel title="How it works" icon={<BookOpen className="text-(--glow) size-5" />}>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Step n={1} icon={<Wrench className="size-5" />} title="Do your jobs">
            Walk the station and fix things: calibrate the sonar, rewire the core, scrape the dome glass. Finish every job and the divers win.
          </Step>
          <Step n={2} icon={<span className="text-(--mimic)">●</span>} title="Beware the Mimics">
            One to three players are Mimics in a diving suit. They ambush divers in the dark, slip through pipes, cut the lights and crack the hull.
          </Step>
          <Step n={3} icon={<HelmetMark className="size-5" />} title="Find a helmet? Report it">
            An ambushed diver leaves an empty helmet. Report it, or ring the bell in the moon pool, and everyone meets.
          </Step>
          <Step n={4} icon={<Vote className="size-5" />} title="Vote someone up">
            Talk, accuse, defend. The most votes gets sent up to the surface. Catch every Mimic before they outnumber you.
          </Step>
        </ol>
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <p className="text-muted-foreground flex gap-2">
            <Gamepad2 className="size-5 shrink-0" /> On a phone: touch anywhere on the station and drag to walk. The buttons bottom right do what’s in reach.
          </p>
          <p className="text-muted-foreground flex gap-2">
            <Keyboard className="size-5 shrink-0" /> On a computer: arrow keys or WASD to walk, E to use, R to report, M for the map. Mimics: Q to ambush, V for pipes, X to sabotage.
          </p>
        </div>
        <p className="text-muted-foreground text-sm">Your lamp only lights up what’s near you, and walls hide the rest. Dead divers become ghosts: they drift through walls and can still finish their jobs.</p>
      </Panel>

      <div className="flex flex-wrap justify-center gap-2" aria-hidden>
        {SUITS.map((s, i) => (
          <DiverBadge key={s.name} suit={i} facing={i % 2 ? -1 : 1} className="size-10 opacity-80" />
        ))}
      </div>
    </UndertowPage>
  );
}

function Step({ n, icon, title, children }: { n: number; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      <span className="text-(--glow) flex items-center gap-2 font-semibold">
        <span className="bg-(--glow)/15 flex size-8 items-center justify-center rounded-full text-sm">{n}</span>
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
      await api<GameSummary>(`/api/undertow/games/${c}`);
      navigate(`/undertow/${c}`);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? 'There’s no game with that code. Check it with the host.' : 'Couldn’t check that code. Try again.');
      setBusy(false);
    }
  }

  return (
    <Panel title="Join a game" icon={<ArrowRight className="text-(--glow) size-5" />}>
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
  const [record, setRecord] = useState<UndertowRecord | null>(null);
  useEffect(() => {
    api<UndertowRecord>('/api/undertow/records').then(setRecord, () => {});
  }, []);
  if (!record || record.played === 0) return null;
  const pct = (won: number, played: number) => (played ? `${Math.round((won / played) * 100)}%` : '–');
  return (
    <Panel title="Your record" icon={<Trophy className="text-(--glow) size-5" />}>
      <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        <Stat label="Dives" value={record.played} />
        <Stat label="Won" value={pct(record.won, record.played)} />
        <Stat label="Won as a diver" value={`${record.asDiver.won}/${record.asDiver.played}`} />
        <Stat label="Won as a Mimic" value={`${record.asMimic.won}/${record.asMimic.played}`} />
      </div>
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
