/**
 * Star Slice. Who is signed in comes from useUser(). The gate has already checked
 * the family, so this page never builds a login of its own.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, Container } from '@webecke/ui';
import { LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import appJson from '../app.json';
import { LEVEL_COUNT } from '../shared/levels';
import type { Progress } from '../shared/progress';
import { api } from './api';
import { BoardScreen } from './components/Board';
import { Header } from './components/Header';
import { HomeScreen } from './components/Home';
import { LevelsScreen } from './components/Levels';
import { PlayScreen } from './components/Play';
import { ResultScreen } from './components/Result';

type Screen =
  | { name: 'home' }
  | { name: 'levels' }
  | { name: 'board' }
  | { name: 'play'; level: number; seed: number }
  | { name: 'result'; level: number; outcome: 'won' | 'lost'; sliced: number };

export function App() {
  const { user, loading, login } = useUser();
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [levelsDone, setLevelsDone] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadTick, setLoadTick] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancel = false;
    setLoadError(null);
    api<Progress>('/api/progress')
      .then((res) => {
        if (!cancel) setLevelsDone(res.levelsDone);
      })
      .catch((err: Error) => {
        if (!cancel) setLoadError(err.message);
      });
    return () => {
      cancel = true;
    };
  }, [user, loadTick]);

  const onSaved = useCallback((done: number) => setLevelsDone(done), []);

  function play(level: number) {
    const rolled = Math.floor(Math.random() * 0x100000000);
    setScreen({ name: 'play', level, seed: rolled === 0 ? 1 : rolled });
  }

  return (
    <div className={screen.name === 'play' ? 'flex h-svh flex-col overflow-hidden' : 'flex min-h-svh flex-col'}>
      <Header appName={appJson.name} />
      {screen.name === 'play' ? (
        <PlayScreen
          key={`${screen.level}:${screen.seed}`}
          level={screen.level}
          seed={screen.seed}
          onExit={() => setScreen({ name: 'levels' })}
          onDone={(outcome, sliced) => setScreen({ name: 'result', level: screen.level, outcome, sliced })}
        />
      ) : (
        <Container className="flex flex-1 flex-col gap-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
          {loading ? (
            <p className="text-muted-foreground flex items-center justify-center gap-2 py-10">
              <LoaderCircle className="size-5 animate-spin" /> Loading…
            </p>
          ) : !user ? (
            <div className="mx-auto flex w-full max-w-md flex-col gap-3 py-6">
              <h2 className="text-2xl font-bold">Star Slice</h2>
              <p className="text-muted-foreground">Sign in to slice stars with the family.</p>
              <Button type="button" className="w-full sm:w-auto" onClick={() => login()}>
                Sign in
              </Button>
            </div>
          ) : screen.name === 'home' ? (
            <HomeScreen
              levelsDone={levelsDone}
              error={loadError}
              onRetry={() => setLoadTick((n) => n + 1)}
              onPlay={play}
              onLevels={() => setScreen({ name: 'levels' })}
              onBoard={() => setScreen({ name: 'board' })}
            />
          ) : screen.name === 'levels' ? (
            levelsDone === null ? (
              <ProgressWait error={loadError} onRetry={() => setLoadTick((n) => n + 1)} onBack={() => setScreen({ name: 'home' })} />
            ) : (
              <LevelsScreen levelsDone={levelsDone} onBack={() => setScreen({ name: 'home' })} onPlay={play} />
            )
          ) : screen.name === 'board' ? (
            <BoardScreen onBack={() => setScreen({ name: 'home' })} />
          ) : (
            <ResultScreen
              level={screen.level}
              outcome={screen.outcome}
              sliced={screen.sliced}
              onSaved={onSaved}
              onRetry={() => play(screen.level)}
              onNext={() => play(Math.min(screen.level + 1, LEVEL_COUNT))}
              onLevels={() => setScreen({ name: 'levels' })}
              onHome={() => setScreen({ name: 'home' })}
            />
          )}
        </Container>
      )}
    </div>
  );
}

function ProgressWait({ error, onRetry, onBack }: { error: string | null; onRetry: () => void; onBack: () => void }) {
  if (error) {
    return (
      <div className="flex flex-col gap-3">
        <Alert variant="destructive">{error}</Alert>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="button" onClick={onRetry}>
            Try again
          </Button>
          <Button type="button" variant="outline" onClick={onBack}>
            Home
          </Button>
        </div>
      </div>
    );
  }
  return (
    <p className="text-muted-foreground flex items-center gap-2 py-10">
      <LoaderCircle className="size-5 animate-spin" /> Loading…
    </p>
  );
}
