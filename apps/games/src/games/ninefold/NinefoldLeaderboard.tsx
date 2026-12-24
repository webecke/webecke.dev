/**
 * Ninefold's leaderboards, laid out like Wordwood's: fastest on today's puzzle and on each
 * level, and the highest level each person has finished. Signed-in people only.
 *
 * Time boards show each person's first try, or (Best try) their first try and, when a
 * later one was faster, that one too as its own row. The choice is kept on the phone. The
 * parts are the shared ones in components/Leaderboard.tsx.
 *
 *   /ninefold/leaderboard                 today's puzzle
 *   /ninefold/leaderboard/daily/<day>     another day's puzzle
 *   /ninefold/leaderboard/level/<n>       level n
 *   /ninefold/leaderboard/furthest        furthest level
 */
import { useUser } from '@webecke/sdk/react';
import { Button, Container, NativeSelect } from '@webecke/ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { clock, today } from '../../../shared/boards';
import { starsFor } from '../../../shared/ninefold';
import type { Attempts, Board, BoardEntry } from '../../../shared/ninefold-board';
import { api } from '../../api';
import { BoardList, BoardTabs, DRAWER_TOP, DrawerLeaderboard, EmptyBoard, LeaderboardHeader, LeaderboardSection, SignInPrompt, SignedIn } from '../../components/Leaderboard';
import { navigate } from '../../router';
import { ordinal } from '../waddle/ranking';
import { Stars } from './Stars';
import { NinefoldIcon } from './art';
import { loadAttempts, loadProgress, nextLevel, saveAttempts } from './storage';
import { shareProgress } from './sync';

/** The page for a board: "furthest", "level:12" or "daily:2026-12-24". */
export function boardPath(board: string): string {
  if (board === 'furthest') return '/ninefold/leaderboard/furthest';
  if (board.startsWith('level:')) return `/ninefold/leaderboard/level/${board.slice(6)}`;
  const day = board.slice(6);
  return day === today() ? '/ninefold/leaderboard' : `/ninefold/leaderboard/daily/${day}`;
}

function heading(board: string): string {
  if (board === 'furthest') return 'Who’s got the furthest';
  if (board.startsWith('level:')) return `Fastest on level ${board.slice(6)}`;
  return board === `daily:${today()}` ? 'Fastest on today’s puzzle' : `Fastest on ${board.slice(6)}`;
}

function useAttempts(): [Attempts, (next: Attempts) => void] {
  const [attempts, setAttempts] = useState(loadAttempts);
  return [
    attempts,
    (next) => {
      saveAttempts(next);
      setAttempts(next);
    },
  ];
}

/**
 * Once you're signed in, sends this phone's waiting finishes and how far you've got.
 * Returns a number that goes up when that's done, so a board on show can load again.
 */
export function useShareProgress(): number {
  const { user } = useUser();
  const signedIn = !!user;
  const [shared, setShared] = useState(0);
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void shareProgress().then(() => live && setShared((n) => n + 1));
    return () => {
      live = false;
    };
  }, [signedIn]);
  return shared;
}

export function NinefoldLeaderboardPage({ board }: { board: string }) {
  const [attempts, setAttempts] = useAttempts();
  const shared = useShareProgress();
  const tab = board === 'furthest' ? 'furthest' : board.startsWith('level:') ? 'level' : 'today';
  const next = useMemo(() => nextLevel(loadProgress()), []);
  const level = tab === 'level' ? Number(board.slice(6)) : null;
  // Levels you can pick: every one you've opened, and whichever is showing.
  const levels = Array.from({ length: next }, (_, i) => i + 1);
  if (level !== null && level > next) levels.push(level);

  const tabs = [
    { id: 'today', label: 'Today', href: '/ninefold/leaderboard' },
    { id: 'level', label: 'Levels', href: boardPath(`level:${Math.max(1, next - 1)}`) },
    { id: 'furthest', label: 'Furthest', href: boardPath('furthest') },
  ];

  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <LeaderboardHeader title="Ninefold leaderboards" back="/ninefold" backLabel="Back to Ninefold" />
      <BoardTabs tabs={tabs} current={tab} />

      {level !== null && (
        <label className="flex items-center gap-3">
          <span className="font-medium">Level</span>
          <NativeSelect className="flex-1" value={level} onChange={(e) => navigate(boardPath(`level:${e.target.value}`), true)}>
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
            ? 'The highest level each person has solved, and the stars they got the first time. A tie goes to whoever got there first.'
            : 'Every solve is a try, in the order played. A try gets a time if it was done without a hint. A tie goes to whoever set it first.'}
        </p>
      </div>
      {tab !== 'furthest' && <TrySwitch attempts={attempts} onChange={setAttempts} />}

      <SignedIn
        prompt={
          <SignInPrompt art={<NinefoldIcon className="size-28" />}>
            Sign in to see who’s fastest and furthest, and to get on the leaderboards yourself.
          </SignInPrompt>
        }
      >
        <NinefoldBoardList board={board} attempts={attempts} refresh={shared} />
      </SignedIn>
    </Container>
  );
}

function TrySwitch({ attempts, onChange }: { attempts: Attempts; onChange: (next: Attempts) => void }) {
  const options: [Attempts, string][] = [
    ['best', 'Best try'],
    ['first', 'First try'],
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1" role="group" aria-label="Which try">
        {options.map(([id, text]) => (
          <Button key={id} variant={attempts === id ? 'default' : 'ghost'} aria-pressed={attempts === id} onClick={() => onChange(id)}>
            {text}
          </Button>
        ))}
      </div>
      <p className="text-muted-foreground text-center text-sm">
        {attempts === 'best' ? 'Each person’s first try, and their fastest too if it came later.' : 'Each person’s first try at it.'}
      </p>
    </div>
  );
}

/** A leaderboard inside another page: beside a round's grid, or on Ninefold's page. */
function Section({ board, children }: { board: string; children: ReactNode }) {
  return (
    <LeaderboardSection title={heading(board)} href={boardPath(board)} signIn="Sign in to see the leaderboard, and to get on it yourself.">
      {children}
    </LeaderboardSection>
  );
}

/** Who's fastest on a round, and where you are. `refresh` going up loads it again. */
export function RoundLeaderboard({ board, refresh }: { board: string; refresh?: number }) {
  const [attempts, setAttempts] = useAttempts();
  return (
    <Section board={board}>
      <TrySwitch attempts={attempts} onChange={setAttempts} />
      <NinefoldBoardList board={board} attempts={attempts} refresh={refresh} />
    </Section>
  );
}

/** On Ninefold's page: who's solved the highest level. */
export function FurthestLeaderboard({ refresh }: { refresh?: number }) {
  return (
    <Section board="furthest">
      <NinefoldBoardList board="furthest" attempts="first" refresh={refresh} />
    </Section>
  );
}

/** In the drawer when a round is finished: the top 3 on its board and you, on the tries picked on the leaderboard page. */
export function DrawerBoard({ board }: { board: string }) {
  const attempts = loadAttempts();
  return (
    <DrawerLeaderboard
      title={board.startsWith('level:') ? `Level ${board.slice(6)} leaderboard` : board === `daily:${today()}` ? 'Today’s leaderboard' : `${board.slice(6)} leaderboard`}
      note={attempts === 'best' ? 'Best tries, no hints' : 'First tries, no hints'}
      href={boardPath(board)}
      signIn="Sign in to put your time on the leaderboard. This one counts once you do."
    >
      <NinefoldBoardList board={board} attempts={attempts} limit={DRAWER_TOP} dense />
    </DrawerLeaderboard>
  );
}

function NinefoldBoardList({ board, attempts, refresh, limit, dense }: { board: string; attempts: Attempts; refresh?: number; limit?: number; dense?: boolean }) {
  const furthest = board === 'furthest';
  const best = !furthest && attempts === 'best';
  const query = best ? '?attempt=best' : '';
  return (
    <BoardList<BoardEntry>
      board={`ninefold:${board}${query}`}
      load={() => api<Board>(`/api/ninefold/boards/${encodeURIComponent(board)}${query}`)}
      refresh={refresh}
      limit={limit}
      dense={dense}
      empty={
        <EmptyBoard art={<NinefoldIcon className="size-14" />}>
          {furthest ? 'Nobody’s solved a level yet.' : `Nobody’s on this one yet. Finish it without a hint${best ? '' : ' on your first try'} to be first.`}
        </EmptyBoard>
      }
      show={(row) => ({
        value: furthest ? `Level ${row.value}` : clock(row.value),
        detail: furthest && row.hints !== undefined && <Stars n={starsFor(row.hints, row.mistakes ?? 0)} className="text-xs" />,
        note: best && row.attempt !== undefined && (row.attempt === 1 ? 'first try' : `${ordinal(row.attempt)} try`),
      })}
    />
  );
}
