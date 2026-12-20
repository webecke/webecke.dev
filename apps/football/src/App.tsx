/**
 * The page: Football Picks. Anyone can watch; signing in lets you play.
 *
 * - /             the three contests, the All-Around, how scoring works
 * - /c/<contest>  a contest's bracket or games, with anyone's picks (?p=<player>)
 * - /play/<id>    making picks, one game at a time
 * - /admin        scores and games, for admins
 */
import { Alert, AlertDescription, Container } from '@webecke/ui';
import { LoaderCircle } from 'lucide-react';
import appJson from '../app.json';
import { isContestId } from '../shared/contests';
import { Header } from './components/Header';
import { BoardProvider, useBoard } from './data';
import { Admin } from './pages/Admin';
import { ContestPage } from './pages/Contest';
import { Home } from './pages/Home';
import { Play } from './pages/Play';
import { usePath } from './router';

export function App() {
  const path = usePath();
  return (
    <BoardProvider>
      <div className="flex min-h-svh flex-col">
        <Header appName={appJson.name} wide={path === '/' || path.startsWith('/c/')} />
        <main className="flex flex-1 flex-col">
          <Page />
        </main>
      </div>
    </BoardProvider>
  );
}

function Page() {
  const path = usePath();
  const { board, error } = useBoard();
  if (error && !board) {
    return (
      <Container className="py-10">
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </Container>
    );
  }
  if (!board) {
    return (
      <p className="text-muted-foreground flex items-center justify-center gap-2 py-16">
        <LoaderCircle className="size-5 animate-spin" /> Loading…
      </p>
    );
  }
  const [, section, id] = path.split('/');
  if (section === 'c' && isContestId(id)) return <ContestPage contest={id} player={new URLSearchParams(location.search).get('p')} />;
  if (section === 'play' && isContestId(id)) return <Play contest={id} />;
  if (section === 'admin') return <Admin />;
  return <Home />;
}
