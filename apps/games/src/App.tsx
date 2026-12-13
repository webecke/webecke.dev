/**
 * Games: little games for phones, with no ads. Each game runs in the browser and
 * keeps its progress on the phone; Floes' leader birds live in the app's database.
 *
 * Pages:  /  the list of games
 *         /floes  Floes' levels;  /floes/<n>  level n;  /floes/today  today's puzzle
 *         /floes/leaderbird…   Floes' leader birds, its leaderboards (see LeaderboardPage.tsx;
 *                              the old /floes/leaderboard… paths still work)
 */
import { ButtonLink, Container } from '@webecke/ui';
import { useEffect, useMemo } from 'react';
import appJson from '../app.json';
import { Header } from './components/Header';
import { FloesHome } from './games/floes/FloesHome';
import { FloesPlay } from './games/floes/FloesPlay';
import { LeaderboardPage } from './games/floes/LeaderboardPage';
import { dailyRound, levelRound, today } from './games/floes/levels';
import { loadProgress } from './games/floes/storage';
import { Hub } from './Hub';
import { Link, navigate, usePath } from './router';
import { useFreshSignIn } from './session';

export function App() {
  const path = usePath().replace(/\/+$/, '') || '/';
  useFreshSignIn();
  return (
    <div className="flex min-h-svh flex-col">
      <Header appName={appJson.name} />
      <Page path={path} />
    </div>
  );
}

function Page({ path: asked }: { path: string }) {
  // The leader birds were "leaderboards" at first; old links still land on them.
  const path = asked.replace(/^\/floes\/leaderboard(?=\/|$)/, '/floes/leaderbird');
  useEffect(() => {
    if (path !== asked) navigate(path, true);
  }, [path, asked]);
  if (path === '/') return <Hub />;
  if (path === '/floes') return <FloesHome />;
  if (path === '/floes/today') return <DailyFloes />;
  if (path === '/floes/leaderbird') return <LeaderboardPage board={`daily:${today()}`} />;
  if (path === '/floes/leaderbird/furthest') return <LeaderboardPage board="furthest" />;
  const board = path.match(/^\/floes\/leaderbird\/(level\/[1-9]\d{0,4}|daily\/\d{4}-\d{2}-\d{2})$/);
  if (board) return <LeaderboardPage board={board[1]!.replace('/', ':')} />;
  const level = path.match(/^\/floes\/([1-9]\d{0,4})$/);
  if (level) return <LevelFloes level={Number(level[1])} />;
  return <NotFound />;
}

function DailyFloes() {
  const round = useMemo(() => dailyRound(), []);
  return <FloesPlay key={round.key} round={round} />;
}

function LevelFloes({ level }: { level: number }) {
  const round = useMemo(() => levelRound(level), [level]);
  // Levels open one at a time, by solving the one before.
  if (level > loadProgress().level) return <NotFound text={`Level ${level} isn’t open yet. Solve the levels before it first.`} back="/floes" />;
  return <FloesPlay key={round.key} round={round} />;
}

function NotFound({ text = 'There’s no page here.', back = '/' }: { text?: string; back?: string }) {
  return (
    <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
      <p className="text-lg">{text}</p>
      <ButtonLink href={back}>Back</ButtonLink>
      <Link href="/" className="text-muted-foreground text-sm underline">
        All games
      </Link>
    </Container>
  );
}
