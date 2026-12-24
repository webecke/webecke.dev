/**
 * Birdle's leaderboards: who got each day's word in the fewest tries (then fastest), and
 * who's won the most days. Signed-in people only. The parts are the shared ones in
 * components/Leaderboard.tsx.
 *
 *   /birdle/leaderbird        today's word
 *   /birdle/leaderbird/wins   every day: most wins
 */
import { Container } from '@webecke/ui';
import { TRIES } from '../../../shared/birdle';
import type { BirdleBoard, BirdleEntry } from '../../../shared/birdle-board';
import { clock, today } from '../../../shared/boards';
import { api } from '../../api';
import { BoardList, BoardTabs, EmptyBoard, LeaderboardHeader, LeaderboardSection, SignInPrompt, SignedIn, type RowShows } from '../../components/Leaderboard';
import { Bird } from './Bird';
import { sendResults } from './sync';

export function BirdleLeaderboardPage({ board }: { board: 'today' | 'wins' }) {
  const tabs = [
    { id: 'today', label: 'Today', href: '/birdle/leaderbird' },
    { id: 'wins', label: 'All time', href: '/birdle/leaderbird/wins' },
  ];
  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <LeaderboardHeader title="Leader birds" back="/birdle" backLabel="Back to Birdle" />
      <BoardTabs tabs={tabs} current={board} label="Leader birds" />

      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{board === 'wins' ? 'Most days won' : 'Today’s word'}</h3>
        <p className="text-muted-foreground text-sm">
          {board === 'wins'
            ? 'Every day’s word, counted once each. A tie goes to fewer tries on average.'
            : 'Fewest tries wins; a tie goes to whoever was quicker, from their first letter to their last guess. Your first go at the day’s word is the one that counts.'}
        </p>
      </div>

      <SignedIn prompt={<SignInPrompt art={<Bird className="size-24" />}>Sign in to see who’s hatched it fastest, and to get on the leader birds yourself.</SignInPrompt>}>
        <BirdleBoardList board={board === 'wins' ? 'wins' : `daily:${today()}`} />
      </SignedIn>
    </Container>
  );
}

/** On Birdle's page and under a finished daily word: who did best on that day's word, and where you are. */
export function DayLeaderboard({ day }: { day: string }) {
  return (
    <LeaderboardSection title="Today’s leader bird" href="/birdle/leaderbird" linkLabel="All leader birds" signIn="Sign in to see the leader bird, and to get on it yourself. Today’s word still counts if you sign in later today.">
      <BirdleBoardList board={`daily:${day}`} />
    </LeaderboardSection>
  );
}

/** Sends anything waiting on the phone first, so your own result is on the board it shows. */
function BirdleBoardList({ board }: { board: string }) {
  return (
    <BoardList<BirdleEntry>
      board={board}
      load={() => sendResults().then(() => api<BirdleBoard>(`/api/birdle/boards/${encodeURIComponent(board)}`))}
      empty={<EmptyBoard art={<Bird className="size-16" />}>{board === 'wins' ? 'Nobody’s finished a daily word yet.' : 'Nobody’s finished today’s word yet. Be the first!'}</EmptyBoard>}
      show={show}
    />
  );
}

function show(row: BirdleEntry): RowShows {
  if (row.wins !== undefined) {
    return { value: `${row.wins} ${row.wins === 1 ? 'win' : 'wins'}`, detail: `${row.played} played${row.average !== undefined ? ` · ${row.average} tries avg` : ''}` };
  }
  return {
    value: row.won ? `${row.tries}/${TRIES}` : `X/${TRIES}`,
    detail: row.seconds !== undefined ? clock(row.seconds) : row.won ? 'untimed' : 'didn’t get it',
  };
}
