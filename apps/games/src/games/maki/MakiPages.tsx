/** Maki Loop's pages, loaded only when someone opens the game (src/App.tsx). */
import { ButtonLink, Container } from '@webecke/ui';
import { MakiHome } from './MakiHome';
import { MakiPlay } from './MakiPlay';
import { dailyRound, levelRound } from './levels';
import { loadProgress } from './storage';

export { MakiHome };
export { MakiLeaderboardPage } from './MakiLeaderboard';

/** `/maki/today` or `/maki/<n>`. */
export function MakiRound({ level }: { level: number | 'today' }) {
  if (level === 'today') {
    const round = dailyRound();
    return <MakiPlay key={round.key} round={round} />;
  }
  if (level > loadProgress().level) {
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <p className="text-lg">Level {level} isn’t open yet. Clear the levels before it first.</p>
        <ButtonLink href="/maki">Back to Maki Loop</ButtonLink>
      </Container>
    );
  }
  const round = levelRound(level);
  return <MakiPlay key={round.key} round={round} />;
}
