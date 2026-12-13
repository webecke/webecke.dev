/**
 * Chess, for anyone: start a game, someone joins it, and you play. Two pages: /chess is
 * the lobby, /chess/g/<id> is a game. It was its own app at chess.webecke.dev, which now
 * forwards here (/g/<id> there goes to /chess/g/<id>).
 */
import { Container } from '@webecke/ui';
import { ArrowLeft } from 'lucide-react';
import { Link } from '../../router';
import { GamePage } from './GamePage';
import { Lobby } from './Lobby';

export function ChessLobby() {
  return (
    <Container className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-8">
      <div className="flex items-center gap-2">
        <Link href="/" aria-label="All games" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="text-xl font-bold">Chess</h2>
      </div>
      <Lobby />
    </Container>
  );
}

export function ChessGame({ id }: { id: string }) {
  return (
    <Container className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <GamePage key={id} id={id} />
    </Container>
  );
}
