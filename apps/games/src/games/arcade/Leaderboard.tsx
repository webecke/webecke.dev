/**
 * The arcade games' leaderboards: each person's best run ever, and their best today.
 * Signed-in people only. The parts are the shared ones in components/Leaderboard.tsx.
 *
 *   /<game>/leaderboard         all time
 *   /<game>/leaderboard/today   today
 *   /<game>/leaderboard/best    all time too (all time was here once, when today came first)
 *
 * (They were /<game>/leaderbird at first; those links still work: src/App.tsx.)
 */
import { Container } from '@webecke/ui';
import { ARCADE_NAMES, arcadePath, reachedLabel, type ArcadeBoard, type ArcadeEntry, type ArcadeGame } from '../../../shared/arcade';
import { clock, today } from '../../../shared/boards';
import { api } from '../../api';
import { BoardList, BoardTabs, DRAWER_TOP, DrawerLeaderboard, EmptyBoard, LeaderboardHeader, LeaderboardSection, SignInPrompt, SignedIn } from '../../components/Leaderboard';
import { raiseBest } from './storage';
import { sendRuns } from './sync';

const SIGN_IN = 'Sign in to see the leaderboards, and to get on them yourself. Today’s runs still count if you sign in later today.';

export function ArcadeLeaderboardPage({ game, board }: { game: ArcadeGame; board: 'today' | 'best' }) {
  const tabs = [
    { id: 'best', label: 'All time', href: `/${arcadePath(game)}/leaderboard` },
    { id: 'today', label: 'Today', href: `/${arcadePath(game)}/leaderboard/today` },
  ];
  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <LeaderboardHeader title={`${ARCADE_NAMES[game]} leaderboards`} back={`/${arcadePath(game)}`} backLabel={`Back to ${ARCADE_NAMES[game]}`} />
      <BoardTabs tabs={tabs} current={board} />
      <p className="text-muted-foreground text-sm">
        {board === 'best' ? 'Everyone’s best run ever.' : 'Everyone’s best run today. Play as many as you like: only your best counts.'} A tie goes to whoever got further, then whoever got there first.
      </p>
      <SignedIn prompt={<SignInPrompt>{SIGN_IN}</SignInPrompt>}>
        <ArcadeBoardList game={game} board={board === 'best' ? 'best' : `daily:${today()}`} />
      </SignedIn>
    </Container>
  );
}

/** Beside or under a game: the all-time leaderboard, after sending anything waiting. */
export function AllTimeLeaderboard({ game, refresh }: { game: ArcadeGame; refresh?: number }) {
  return (
    <LeaderboardSection title="All-time best" href={`/${arcadePath(game)}/leaderboard`} linkLabel="See all" signIn={SIGN_IN}>
      <ArcadeBoardList game={game} board="best" refresh={refresh} limit={5} />
    </LeaderboardSection>
  );
}

/** In the drawer when a run ends: the all-time board's top 3 and you, and See all. */
export function RunLeaderboard({ game }: { game: ArcadeGame }) {
  return (
    <DrawerLeaderboard title="All-time leaderboard" href={`/${arcadePath(game)}/leaderboard`} signIn={SIGN_IN}>
      <ArcadeBoardList game={game} board="best" limit={DRAWER_TOP} dense />
    </DrawerLeaderboard>
  );
}

function ArcadeBoardList({ game, board, refresh, limit, dense }: { game: ArcadeGame; board: string; refresh?: number; limit?: number; dense?: boolean }) {
  return (
    <BoardList<ArcadeEntry>
      board={`${game}:${board}`}
      load={() =>
        sendRuns(game)
          .then(() => api<ArcadeBoard>(`/api/${arcadePath(game)}/boards/${encodeURIComponent(board)}`))
          .then((b) => {
            // Your best on the board counts as your best here too.
            if (board === 'best' && b.me) raiseBest(game, b.me);
            return b;
          })
      }
      refresh={refresh}
      limit={limit}
      compact={limit !== undefined && !dense}
      dense={dense}
      empty={<EmptyBoard>{board === 'best' ? 'Nobody’s played yet.' : 'Nobody’s played today yet. Be the first!'}</EmptyBoard>}
      show={(row) => ({ value: row.score.toLocaleString(), detail: `${reachedLabel(game, row.reached)} · ${clock(row.seconds)}` })}
    />
  );
}
