/** Maki Loop's leaderboard page, /maki/leaderboard: the farthest level each signed-in person has reached. */
import { Container } from '@webecke/ui';
import { LeaderboardHeader, SignInPrompt, SignedIn } from '../../components/Leaderboard';
import { MAKI_SIGN_IN, MakiBoardList } from './MakiHome';
import { Sushi } from './Sushi';

export function MakiLeaderboardPage() {
  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <LeaderboardHeader title="Maki Loop leaderboard" back="/maki" backLabel="Back to Maki Loop" />
      <p className="text-muted-foreground text-sm">The farthest level each person has reached. A tie goes to whoever got there first.</p>
      <SignedIn
        prompt={
          <SignInPrompt
            art={
              <span className="flex gap-1">
                <Sushi kind={0} className="size-16" />
                <Sushi kind={3} className="size-16" />
                <Sushi kind={5} className="size-16" />
              </span>
            }
          >
            {MAKI_SIGN_IN}
          </SignInPrompt>
        }
      >
        <MakiBoardList />
      </SignedIn>
    </Container>
  );
}
