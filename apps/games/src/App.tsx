/**
 * Games: little games for phones, with no ads. Each game runs in the browser and
 * keeps its progress on the phone; Waddle's leader birds live in the app's database.
 *
 * Pages:  /  the list of games
 *         /waddle  Waddle's levels;  /waddle/<n>  level n;  /waddle/today  today's puzzle
 *         /waddle/leaderbird…   Waddle's leader birds, its leaderboards (see LeaderboardPage.tsx)
 *         /birdle  Birdle's page;  /birdle/today  today's word;  /birdle/practice  practice words
 *
 * Old links still work: the game was Floes (/floes…), and leader birds were leaderboards.
 */
import { ButtonLink, Container } from '@webecke/ui';
import { Suspense, lazy, useEffect, useMemo } from 'react';
import appJson from '../app.json';
import { Header } from './components/Header';
import { BirdleHome } from './games/birdle/BirdleHome';
import { WaddleHome } from './games/waddle/WaddleHome';
import { WaddlePlay } from './games/waddle/WaddlePlay';
import { LeaderboardPage } from './games/waddle/LeaderboardPage';
import { dailyRound, levelRound, today } from './games/waddle/levels';
import { loadProgress } from './games/waddle/storage';
import { Hub } from './Hub';
import { Link, navigate, usePath } from './router';
import { useFreshSignIn } from './session';

// Birdle's word lists are big, so its game loads only when someone plays it.
const BirdlePlay = lazy(() => import('./games/birdle/BirdlePlay').then((m) => ({ default: m.BirdlePlay })));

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
  // The game was Floes and the leader birds were "leaderboards" at first; old links
  // (and home-screen shortcuts) still land in the right place.
  const path = asked.replace(/^\/floes(?=\/|$)/, '/waddle').replace(/^\/waddle\/leaderboard(?=\/|$)/, '/waddle/leaderbird');
  useEffect(() => {
    if (path !== asked) navigate(path, true);
  }, [path, asked]);
  if (path === '/') return <Hub />;
  if (path === '/waddle') return <WaddleHome />;
  if (path === '/birdle') return <BirdleHome />;
  if (path === '/birdle/today' || path === '/birdle/practice') {
    const kind = path === '/birdle/today' ? 'daily' : 'practice';
    return (
      <Suspense fallback={<p className="text-muted-foreground py-10 text-center">Loading the nest…</p>}>
        <BirdlePlay key={kind} kind={kind} />
      </Suspense>
    );
  }
  if (path === '/waddle/today') return <DailyWaddle />;
  if (path === '/waddle/leaderbird') return <LeaderboardPage board={`daily:${today()}`} />;
  if (path === '/waddle/leaderbird/furthest') return <LeaderboardPage board="furthest" />;
  const board = path.match(/^\/waddle\/leaderbird\/(level\/[1-9]\d{0,4}|daily\/\d{4}-\d{2}-\d{2})$/);
  if (board) return <LeaderboardPage board={board[1]!.replace('/', ':')} />;
  const level = path.match(/^\/waddle\/([1-9]\d{0,4})$/);
  if (level) return <LevelWaddle level={Number(level[1])} />;
  return <NotFound />;
}

function DailyWaddle() {
  const round = useMemo(() => dailyRound(), []);
  return <WaddlePlay key={round.key} round={round} />;
}

function LevelWaddle({ level }: { level: number }) {
  const round = useMemo(() => levelRound(level), [level]);
  // Levels open one at a time, by solving the one before.
  if (level > loadProgress().level) return <NotFound text={`Level ${level} isn’t open yet. Solve the levels before it first.`} back="/waddle" />;
  return <WaddlePlay key={round.key} round={round} />;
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
