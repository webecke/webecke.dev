/**
 * Kangaroo Court's front page (/court): host a game (signed in), join one with its code
 * (anyone), and how it plays. Everyone plays on their own phone; a TV or laptop the whole
 * room can see is the courtroom, if there is one.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button } from '@webecke/ui';
import { ArrowRight, BookOpen, Gavel, LoaderCircle, LogIn, PenLine, Scale, Trophy, Tv, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { MAX_PLAYERS, MIN_PLAYERS, ROUNDS } from '../../../shared/court/online';
import { ApiError, api } from '../../api';
import { CodeJoin } from '../../components/CodeJoin';
import { navigate } from '../../router';
import { JudgeRoo } from './art';
import { CourtPage, Panel } from './parts';
import { lastGame } from './storage';

export function CourtHome() {
  const { user, loading, login } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recent = lastGame();

  async function host() {
    if (!user) return login();
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>('/api/court/games', { method: 'POST' });
      navigate(`/court/${code}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return login();
      setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t start a game. Check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <CourtPage title="Kangaroo Court" back="/" backLabel="All games">
      <section className="court-bench relative overflow-hidden rounded-3xl border">
        <div className="flex flex-col items-center gap-4 p-5 sm:flex-row sm:gap-8 sm:p-8">
          <JudgeRoo mood="gavel" className="size-40 shrink-0 sm:size-52" />
          <div className="flex flex-col gap-2 text-center sm:text-left">
            <p className="text-(--brass) text-sm font-semibold tracking-[0.3em] uppercase">All rise!</p>
            <h1 className="font-heading text-5xl leading-none font-bold sm:text-6xl">Kangaroo Court</h1>
            <p className="text-muted-foreground max-w-md sm:text-lg">
              Two players answer the same prompt. The jury picks the funnier one. Judge Roo keeps score. {MIN_PLAYERS} to {MAX_PLAYERS} players, each on their own phone.
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Host a game" icon={<Gavel className="text-(--brass) size-5" />}>
          <p className="text-muted-foreground">Start a game and get a code. Put this page on a TV or laptop so the whole room can see, and play on your phone.</p>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button size="lg" onClick={host} disabled={busy || loading} className="sm:self-start">
            {busy ? <LoaderCircle className="animate-spin" /> : user || loading ? <Gavel /> : <LogIn />}
            {user || loading ? 'Host a game' : 'Sign in to host'}
          </Button>
          {recent && (
            <Button variant="outline" onClick={() => navigate(`/court/${recent}`)} className="sm:self-start">
              Back to court {recent} <ArrowRight />
            </Button>
          )}
        </Panel>
        <Panel title="Join a game" icon={<ArrowRight className="text-(--brass) size-5" />}>
          <p className="text-muted-foreground">Got a code? Type it here. You don’t need to sign in to play.</p>
          <CodeJoin notFound="There’s no game with that code. Check it with the host." />
        </Panel>
      </div>

      <Panel title="How it works" icon={<BookOpen className="text-(--brass) size-5" />}>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Step n={1} icon={<Users className="size-5" />} title="Take the stand">
            The host shares the code. Everyone joins on their phone. Show the host’s page on a TV if you have one.
          </Step>
          <Step n={2} icon={<PenLine className="size-5" />} title="Write your answers">
            You get two prompts, and someone else answers each one too. Stuck? Plead the Fifth and Judge Roo answers for you, for half the points.
          </Step>
          <Step n={3} icon={<Scale className="size-5" />} title="The jury decides">
            Everyone else votes for the funnier answer without knowing who wrote it. Every vote for you? Case Closed: bonus points.
          </Step>
          <Step n={4} icon={<Trophy className="size-5" />} title="Closing arguments">
            {ROUNDS[1].name} pays double. Then everyone answers one last prompt and hands out three votes. Most points wins.
          </Step>
        </ol>
        <p className="text-muted-foreground flex items-start gap-2 text-sm">
          <Tv className="mt-0.5 size-4 shrink-0" />
          Anyone who joins after the game starts sits in the gallery and votes too. Same answer as your rival? That’s a mistrial: nobody scores.
        </p>
      </Panel>
    </CourtPage>
  );
}

function Step({ n, icon, title, children }: { n: number; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      <span className="text-(--brass) flex items-center gap-2 font-semibold">
        <span className="bg-(--brass)/15 flex size-8 items-center justify-center rounded-full text-sm">{n}</span>
        {icon}
      </span>
      <span className="font-bold">{title}</span>
      <span className="text-muted-foreground text-sm">{children}</span>
    </li>
  );
}
