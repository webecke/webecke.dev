/**
 * Waddles' leaderboards ("leader birds" on the page): fastest on today's puzzle and on each level,
 * and the highest level each person has beaten. Signed-in people only.
 *
 * Time boards show every run (each person's fastest, with or without super penguin)
 * or only runs without super penguin; the choice is kept on the phone. The parts are the
 * shared ones in components/Leaderboard.tsx.
 *
 *   /waddles/leaderbird                 today's puzzle
 *   /waddles/leaderbird/daily/<day>     another day's puzzle
 *   /waddles/leaderbird/level/<n>       level n
 *   /waddles/leaderbird/furthest        furthest level
 */
import { useUser } from '@webecke/sdk/react';
import { Button, Container, NativeSelect } from '@webecke/ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { clock, today } from '../../../shared/boards';
import type { Board, BoardEntry } from '../../../shared/waddle-board';
import { api } from '../../api';
import { BoardList, BoardTabs, EmptyBoard, LeaderboardHeader, LeaderboardSection, SignInPrompt, SignedIn } from '../../components/Leaderboard';
import { navigate } from '../../router';
import { Lives } from './Lives';
import { Penguin } from './Penguin';
import { Scene } from './Scene';
import { loadProgress, loadRuns, saveRuns, type Runs } from './storage';
import { sendUnsent } from './sync';

/** The page for a board: "furthest", "level:12" or "daily:2026-12-13". */
export function boardPath(board: string): string {
  if (board === 'furthest') return '/waddles/leaderbird/furthest';
  if (board.startsWith('level:')) return `/waddles/leaderbird/level/${board.slice(6)}`;
  const day = board.slice(6);
  return day === today() ? '/waddles/leaderbird' : `/waddles/leaderbird/daily/${day}`;
}

/** Every run, or only runs without super penguin: kept on the phone, for every time board. */
function useRuns(): [Runs, (runs: Runs) => void] {
  const [runs, setRuns] = useState<Runs>(loadRuns);
  return [
    runs,
    (next) => {
      setRuns(next);
      saveRuns(next);
    },
  ];
}

export function LeaderboardPage({ board }: { board: string }) {
  const [runs, setRuns] = useRuns();
  const sent = useSendUnsent();
  const tab = board === 'furthest' ? 'furthest' : board.startsWith('level:') ? 'level' : 'today';
  const reached = useMemo(() => loadProgress().level, []);
  const level = board.startsWith('level:') ? Number(board.slice(6)) : null;
  // Levels you can pick: every one you've opened, and whichever is showing.
  const levels = Array.from({ length: Math.max(reached, level ?? 1) }, (_, i) => i + 1);
  const lastSolved = Math.max(1, reached - 1);

  const tabs = [
    { id: 'today', label: 'Today', href: '/waddles/leaderbird' },
    { id: 'level', label: 'Levels', href: `/waddles/leaderbird/level/${lastSolved}` },
    { id: 'furthest', label: 'Furthest', href: '/waddles/leaderbird/furthest' },
  ];

  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <LeaderboardHeader title="Leader birds" back="/waddles" backLabel="Back to Waddles" />
      <BoardTabs tabs={tabs} current={tab} />

      {tab === 'level' && (
        <label className="flex items-center gap-3">
          <span className="font-medium">Level</span>
          <NativeSelect className="flex-1" value={level ?? 1} onChange={(e) => navigate(`/waddles/leaderbird/level/${e.target.value}`, true)}>
            {levels.map((n) => (
              <option key={n} value={n}>
                Level {n}
              </option>
            ))}
          </NativeSelect>
        </label>
      )}

      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{heading(board)}</h3>
        <p className="text-muted-foreground text-sm">
          {tab === 'furthest'
            ? 'The highest level each person has beaten, and the lives they had left when they did. A tie goes to whoever got there first. House rule: anyone named Edmund goes first.'
            : 'Each person’s first solve, timed if it was in 3-lives mode without a hint (however many lives were lost). Replays don’t count. A tie goes to whoever set it first. House rule: anyone named Edmund goes first.'}
        </p>
      </div>
      {tab !== 'furthest' && <RunsSwitch runs={runs} onChange={setRuns} />}

      <SignedIn prompt={<SignInPrompt art={<Scene className="h-40 w-full" />}>Sign in to see who’s fastest and furthest, and to get on the leader birds yourself.</SignInPrompt>}>
        <WaddleBoardList board={board} withoutSuper={tab !== 'furthest' && runs === 'without-super'} refresh={sent} />
      </SignedIn>
    </Container>
  );
}

/**
 * Sends any solves this phone still holds (see sync.ts) once you're signed in. Returns a
 * number that goes up when some went, so the board on show can load again.
 */
function useSendUnsent(): number {
  const { user } = useUser();
  const signedIn = !!user;
  const [sent, setSent] = useState(0);
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void sendUnsent().then((r) => live && r.sent > 0 && setSent((n) => n + 1));
    return () => {
      live = false;
    };
  }, [signedIn]);
  return sent;
}

function heading(board: string): string {
  if (board === 'furthest') return 'Who’s got the furthest';
  if (board.startsWith('level:')) return `Fastest on level ${board.slice(6)}`;
  return board === `daily:${today()}` ? 'Fastest on today’s puzzle' : `Fastest on ${board.slice(6)}`;
}

function RunsSwitch({ runs, onChange }: { runs: Runs; onChange: (runs: Runs) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1" role="group" aria-label="Which runs">
        <Button variant={runs === 'all' ? 'default' : 'ghost'} aria-pressed={runs === 'all'} onClick={() => onChange('all')}>
          All runs
        </Button>
        <Button variant={runs === 'without-super' ? 'default' : 'ghost'} aria-pressed={runs === 'without-super'} onClick={() => onChange('without-super')}>
          Organic
        </Button>
      </div>
      <p className="text-muted-foreground text-center text-sm">
        Organic: solved without super penguin. Each person gets one go at each: their first solve with super penguin, and their first organic one.
      </p>
    </div>
  );
}

/** A leaderboard inside another page: under a round's board, or on Waddles' page. */
function Section({ board, children }: { board: string; children: ReactNode }) {
  return (
    <LeaderboardSection title={heading(board)} href={boardPath(board)} signIn="Sign in to see the leader bird, and to get on it yourself.">
      {children}
    </LeaderboardSection>
  );
}

/** Under a round's board: who's fastest on it, and where you are. */
export function RoundLeaderboard({ board }: { board: string }) {
  const [runs, setRuns] = useRuns();
  return (
    <Section board={board}>
      <RunsSwitch runs={runs} onChange={setRuns} />
      <WaddleBoardList board={board} withoutSuper={runs === 'without-super'} />
    </Section>
  );
}

/** On Waddles' page: who's beaten the highest level. */
export function FurthestLeaderboard() {
  return (
    <Section board="furthest">
      <WaddleBoardList board="furthest" withoutSuper={false} />
    </Section>
  );
}

function WaddleBoardList({ board, withoutSuper, refresh }: { board: string; withoutSuper: boolean; refresh?: number }) {
  const furthest = board === 'furthest';
  const query = withoutSuper ? '?without=super' : '';
  return (
    <BoardList<BoardEntry>
      board={board + query}
      load={() => api<Board>(`/api/waddle/boards/${encodeURIComponent(board)}${query}`)}
      refresh={refresh}
      empty={
        <EmptyBoard art={<Penguin className="size-16" />}>
          {furthest
            ? 'Nobody’s beaten a level yet.'
            : withoutSuper
              ? 'Nobody’s on this one yet. Solve it organic, in 3-lives mode without a hint, to be first.'
              : 'Nobody’s on this one yet. Solve it in 3-lives mode without a hint to be first.'}
        </EmptyBoard>
      }
      show={(row) => ({
        value: furthest ? `Level ${row.value}` : clock(row.value),
        detail: row.lives !== undefined && <Lives left={row.lives} small />,
        note: [row.houseRule && 'Edmund rule', row.superPenguin && 'super penguin'].filter(Boolean).join(' · ') || undefined,
      })}
    />
  );
}
