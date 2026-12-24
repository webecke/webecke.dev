/**
 * Maki Loop's leaderboards, for signed-in people. The parts are the shared ones in
 * components/Leaderboard.tsx.
 *
 *   /maki/leaderboard              the farthest level each person has reached
 *   /maki/leaderboard/level/<n>    the fastest clears of level n
 *   /maki/leaderboard/today        the fastest clears of today's rush
 *
 * A round's times are each person's best clear, timed by the server from the clear's taps
 * (worker/maki.ts). Clears wait on the phone until they go (sendClears).
 */
import { Container, NativeSelect } from '@webecke/ui';
import { useMemo } from 'react';
import { today } from '../../../shared/boards';
import type { MakiTimeBoard, MakiTimeEntry } from '../../../shared/maki-board';
import { parseMakiRound } from '../../../shared/maki-levels';
import { api } from '../../api';
import { BoardList, BoardTabs, EmptyBoard, LeaderboardHeader, SignInPrompt, SignedIn } from '../../components/Leaderboard';
import { navigate } from '../../router';
import { MAKI_SIGN_IN, MakiBoardList } from './MakiHome';
import { Sushi } from './Sushi';
import { loadProgress, sendClears, stopwatch } from './storage';

const TIMES_SIGN_IN = 'Sign in to see who’s fastest, and to get on the leaderboard yourself. Rounds you clear signed out count once you sign in.';

/** The page for a board: "levels" (farthest), "level:12" or "daily:2026-12-15". */
export function makiBoardPath(board: string): string {
  if (board.startsWith('level:')) return `/maki/leaderboard/level/${board.slice('level:'.length)}`;
  if (board.startsWith('daily:')) return '/maki/leaderboard/today';
  return '/maki/leaderboard';
}

/** What a round's board is called. */
export function makiBoardTitle(board: string): string {
  const round = parseMakiRound(board);
  if (!round) return 'Farthest level reached';
  if ('level' in round) return `Fastest on level ${round.level}`;
  return round.day === today() ? 'Fastest on today’s rush' : `Fastest on the ${round.day} rush`;
}

export function MakiLeaderboardPage({ board }: { board: string }) {
  const round = parseMakiRound(board);
  const tab = !round ? 'levels' : 'level' in round ? 'level' : 'today';
  const reached = useMemo(() => loadProgress().level, []);
  const level = round && 'level' in round ? round.level : null;
  // Levels you can pick: every one you've opened, and whichever is showing.
  const levels = Array.from({ length: Math.max(reached, level ?? 1) }, (_, i) => i + 1);
  const lastCleared = Math.max(1, reached - 1);

  const tabs = [
    { id: 'levels', label: 'Farthest', href: '/maki/leaderboard' },
    { id: 'level', label: 'Levels', href: `/maki/leaderboard/level/${lastCleared}` },
    { id: 'today', label: 'Today', href: '/maki/leaderboard/today' },
  ];

  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <LeaderboardHeader title="Maki Loop leaderboards" back="/maki" backLabel="Back to Maki Loop" />
      <BoardTabs tabs={tabs} current={tab} />

      {tab === 'level' && (
        <label className="flex items-center gap-3">
          <span className="font-medium">Level</span>
          <NativeSelect className="flex-1" value={level ?? 1} onChange={(e) => navigate(`/maki/leaderboard/level/${e.target.value}`, true)}>
            {levels.map((n) => (
              <option key={n} value={n}>
                Level {n}
              </option>
            ))}
          </NativeSelect>
        </label>
      )}

      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{makiBoardTitle(board)}</h3>
        <p className="text-muted-foreground text-sm">
          {round
            ? 'Each person’s fastest clear, timed on the belt’s normal pace (2x speed doesn’t change it). A tie goes to whoever set it first.'
            : 'The farthest level each person has reached. A tie goes to whoever got there first.'}
        </p>
      </div>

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
            {round ? TIMES_SIGN_IN : MAKI_SIGN_IN}
          </SignInPrompt>
        }
      >
        {round ? <MakiTimeBoardList round={board} /> : <MakiBoardList />}
      </SignedIn>
    </Container>
  );
}

/** A round's board: fastest clear first. Sends any clears waiting on the phone first, so yours is on it. */
export function MakiTimeBoardList({ round, limit, dense }: { round: string; limit?: number; dense?: boolean }) {
  return (
    <BoardList<MakiTimeEntry>
      board={'maki:' + round}
      load={() =>
        sendClears()
          .catch(() => 0)
          .then(() => api<MakiTimeBoard>('/api/maki/boards/' + encodeURIComponent(round)))
      }
      limit={limit}
      dense={dense}
      empty={<EmptyBoard art={<Sushi kind={2} className="size-14" />}>Nobody’s cleared this one yet. Be the first!</EmptyBoard>}
      show={(row) => ({ value: stopwatch(row.ms) })}
    />
  );
}
