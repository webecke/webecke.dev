/**
 * Chess for anyone: start a game, someone joins it, and you play. Two pages:
 * "/" is the lobby, "/g/<id>" is a game. Built for phones first.
 */
import { Container } from '@webecke/ui';
import appJson from '../app.json';
import { Header } from './components/Header';
import { GamePage } from './GamePage';
import { usePath } from './hooks';
import { Lobby } from './Lobby';

export function App() {
  const path = usePath();
  const gameId = path.match(/^\/g\/([0-9a-f-]{36})$/)?.[1];

  return (
    <div className="flex min-h-svh flex-col">
      <Header appName={appJson.name} />
      <Container className="flex flex-1 flex-col gap-5 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-8">
        {gameId ? <GamePage key={gameId} id={gameId} /> : <Lobby />}
      </Container>
    </div>
  );
}
