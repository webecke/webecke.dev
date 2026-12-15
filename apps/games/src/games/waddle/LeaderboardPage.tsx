/**
 * Waddles' leaderboards ("leader birds" on the page): fastest on today's puzzle and on each level,
 * and the highest level each person has beaten. Signed-in people only.
 *
 * Time boards rank each person's best attempt or their first, and show every run or only
 * runs without super penguin ("organic"); both choices are kept on the phone. On the best
 * board, a row whose best wasn't the first try says how many tries it took and the first
 * try's time. The parts are the shared ones in components/Leaderboard.tsx.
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
import type { Attempts, Board, BoardEntry } from '../../../shared/waddle-board';
import { api } from '../../api';
import { BoardList, BoardTabs, EmptyBoard, LeaderboardHeader, LeaderboardSection, SignInPrompt, SignedIn } from '../../components/Leaderboard';
import { navigate } from '../../router';
import { Lives } from './Lives';
import { Penguin } from './Penguin';
import { Scene } from './Scene';
import { ordinal } from './ranking';
import { loadAttempts, loadProgress, loadRuns, saveAttempts, saveRuns, type Runs } from './storage';
import { sendUnsent } from './sync';

/** The page for a board: "furthest", "level:12" or "daily:2026-12-13". */
export function boardPath(board: string): string {
  if (board === 'furthest') return '/waddles/leaderbird/furthest';
  if (board.startsWith('level:')) return `/waddles/leaderbird/level/${board.slice(6)}`;
  const day = board.slice(6);
  return day === today() ? '/waddles/leaderbird' : `/waddles/leaderbird/daily/${day}`;
}

/** Which attempt, and which runs, the time boards show: kept on the phone, for every time board. */
interface Choice {
  attempts: Attempts;
  runs: Runs;
}

function useChoice(): [Choice, (next: Partial<Choice>) => void] {
  const [choice, setChoice] = useState<Choice>(() => ({ attempts: loadAttempts(), runs: loadRuns() }));
  return [
    choice,
    (next) => {
      if (next.attempts) saveAttempts(next.attempts);
      if (next.runs) saveRuns(next.runs);
      setChoice((c) => ({ ...c, ...next }));
    },
  ];
}

export function LeaderboardPage({ board }: { board: string }) {
  const [choice, setChoice] = useChoice();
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
            ? 'The highest level each person has beaten, and the lives they had left when they did. A tie goes to whoever got there first.'
            : 'Every solve is a try, in the order played. A try gets a time if it was in 3-lives mode without a hint (however many lives were lost). A tie goes to whoever set it first.'}
        </p>
      </div>
      {tab !== 'furthest' && <Switches choice={choice} onChange={setChoice} />}

      <SignedIn prompt={<SignInPrompt art={<Scene className="h-40 w-full" />}>Sign in to see who’s fastest and furthest, and to get on the leader birds yourself.</SignInPrompt>}>
        <WaddleBoardList board={board} choice={tab === 'furthest' ? FURTHEST_CHOICE : choice} refresh={sent} />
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

/** Two buttons, one of them pressed. */
function Toggle<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }) {
  return (
    <div className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <Button key={id} variant={value === id ? 'default' : 'ghost'} aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </Button>
      ))}
    </div>
  );
}

function Switches({ choice, onChange }: { choice: Choice; onChange: (next: Partial<Choice>) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid gap-2 sm:grid-cols-2">
        <Toggle
          label="Which try"
          value={choice.attempts}
          options={[
            ['best', 'Best try'],
            ['first', 'First try'],
          ]}
          onChange={(attempts) => onChange({ attempts })}
        />
        <Toggle
          label="Which runs"
          value={choice.runs}
          options={[
            ['all', 'All runs'],
            ['without-super', 'Organic'],
          ]}
          onChange={(runs) => onChange({ runs })}
        />
      </div>
      <p className="text-muted-foreground text-center text-sm">
        {choice.attempts === 'best' ? 'Each person’s fastest try, and how many tries it took.' : 'Each person’s first try at it, with super penguin or without.'}{' '}
        Organic: solved without super penguin.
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
  const [choice, setChoice] = useChoice();
  return (
    <Section board={board}>
      <Switches choice={choice} onChange={setChoice} />
      <WaddleBoardList board={board} choice={choice} />
    </Section>
  );
}

/** On Waddles' page: who's beaten the highest level. */
export function FurthestLeaderboard() {
  return (
    <Section board="furthest">
      <WaddleBoardList board="furthest" choice={FURTHEST_CHOICE} />
    </Section>
  );
}

/** The furthest board has no tries or runs to pick. */
const FURTHEST_CHOICE: Choice = { attempts: 'first', runs: 'all' };

/** What a time board row says under the name: how it was played, and on the best board, which try. */
function rowNote(row: BoardEntry, best: boolean): string | false {
  const notes: string[] = [];
  if (row.supersPenguin) notes.push('Supers Penguin');
  else if (row.superPenguin) notes.push('super penguin');
  if (best && row.attempt !== undefined) {
    if (row.attempt === 1) notes.push('first try');
    else notes.push(`${ordinal(row.attempt)} try${row.first !== undefined ? ` · first ${clock(row.first)}` : ''}`);
  }
  return notes.length > 0 && notes.join(' · ');
}

function WaddleBoardList({ board, choice, refresh }: { board: string; choice: Choice; refresh?: number }) {
  const furthest = board === 'furthest';
  const withoutSuper = !furthest && choice.runs === 'without-super';
  const best = !furthest && choice.attempts === 'best';
  const params = [best && 'attempt=best', withoutSuper && 'without=super'].filter(Boolean);
  const query = params.length ? `?${params.join('&')}` : '';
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
              : best
                ? 'Nobody’s on this one yet. Solve it in 3-lives mode without a hint to be first.'
                : 'Nobody’s on this one yet. Solve it in 3-lives mode without a hint on your first try to be first.'}
        </EmptyBoard>
      }
      show={(row) => ({
        value: furthest ? `Level ${row.value}` : clock(row.value),
        detail: row.lives !== undefined && <Lives left={row.lives} small />,
        note: !furthest && rowNote(row, best),
      })}
    />
  );
}
