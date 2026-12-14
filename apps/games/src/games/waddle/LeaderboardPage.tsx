/**
 * Waddles' leader birds (its leaderboards): fastest on today's puzzle and on each level,
 * and the highest level each person has beaten. Signed-in people only; names and
 * pictures come from usePeople(), as the boards store account ids only.
 *
 * Time boards show every run (each person's fastest, with or without super penguin)
 * or only runs without super penguin; the choice is kept on the phone.
 *
 *   /waddles/leaderbird                 today's puzzle
 *   /waddles/leaderbird/daily/<day>     another day's puzzle
 *   /waddles/leaderbird/level/<n>       level n
 *   /waddles/leaderbird/furthest        furthest level
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Avatar, Button, Container, NativeSelect, cn } from '@webecke/ui';
import { ArrowLeft, LoaderCircle, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Board, BoardEntry } from '../../../shared/leaderboard';
import { api } from '../../api';
import { Link, navigate } from '../../router';
import { today } from './levels';
import { Lives } from './Lives';
import { Penguin } from './Penguin';
import { Scene } from './Scene';
import { clock, loadProgress, loadRuns, saveRuns, type Runs } from './storage';
import { sendUnsent } from './sync';

/** The page for a board: "furthest", "level:12" or "daily:2026-12-13". */
export function boardPath(board: string): string {
  if (board === 'furthest') return '/waddles/leaderbird/furthest';
  if (board.startsWith('level:')) return `/waddles/leaderbird/level/${board.slice(6)}`;
  const day = board.slice(6);
  return day === today() ? '/waddles/leaderbird' : `/waddles/leaderbird/daily/${day}`;
}

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'level', label: 'Levels' },
  { id: 'furthest', label: 'Furthest' },
] as const;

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
  const { user, loading, login } = useUser();
  const [runs, setRuns] = useRuns();
  const sent = useSendUnsent();
  const tab = board === 'furthest' ? 'furthest' : board.startsWith('level:') ? 'level' : 'today';
  const reached = useMemo(() => loadProgress().level, []);
  const level = board.startsWith('level:') ? Number(board.slice(6)) : null;
  // Levels you can pick: every one you've opened, and whichever is showing.
  const levels = Array.from({ length: Math.max(reached, level ?? 1) }, (_, i) => i + 1);
  const lastSolved = Math.max(1, reached - 1);

  const tabPath = { today: '/waddles/leaderbird', level: `/waddles/leaderbird/level/${lastSolved}`, furthest: '/waddles/leaderbird/furthest' };

  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Back to Waddles" onClick={() => navigate('/waddles')}>
          <ArrowLeft />
        </Button>
        <h2 className="flex-1 text-2xl font-bold">Leader birds</h2>
        <Trophy className="size-6 text-[#f59e0b]" aria-hidden />
      </div>

      <nav className="bg-muted grid grid-cols-3 gap-1 rounded-lg p-1" aria-label="Leader birds">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={tabPath[t.id]}
            aria-current={tab === t.id ? 'page' : undefined}
            className={cn(
              'flex h-11 items-center justify-center rounded-md font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              tab === t.id ? 'bg-primary text-primary-foreground shadow-card' : 'text-foreground',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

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
            : 'Each person’s first solve, timed if it was in 3-lives mode without a hint (however many lives were lost). Replays don’t count. A tie goes to whoever set it first.'}
        </p>
      </div>
      {tab !== 'furthest' && <RunsSwitch runs={runs} onChange={setRuns} />}

      {loading ? (
        <Spinner />
      ) : !user ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <Scene className="h-40 w-full" />
          <p>Sign in to see who’s fastest and furthest, and to get on the leader birds yourself.</p>
          <Button onClick={() => login()}>
            <Trophy /> Sign in
          </Button>
        </div>
      ) : (
        <BoardList key={`${board}:${runs}:${sent}`} board={board} withoutSuper={tab !== 'furthest' && runs === 'without-super'} />
      )}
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

/** A leader bird inside another page: under a round's board, or on Waddles' page. */
function Section({ board, children }: { board: string; children: ReactNode }) {
  const { user, loading, login } = useUser();
  return (
    <section className="flex w-full flex-col gap-3" aria-label="Leader bird">
      <div className="flex items-center gap-2">
        <Trophy className="size-5 shrink-0 text-[#f59e0b]" aria-hidden />
        <h3 className="min-w-0 flex-1 text-lg font-bold">{heading(board)}</h3>
        <Link href={boardPath(board)} className="text-primary -my-2 flex min-h-11 shrink-0 items-center text-sm font-semibold underline-offset-4 hover:underline">
          All leader birds
        </Link>
      </div>
      {loading ? (
        <Spinner />
      ) : !user ? (
        <div className="bg-card shadow-card flex flex-col items-center gap-3 rounded-xl border p-4 text-center">
          <p className="text-muted-foreground text-sm">Sign in to see the leader bird, and to get on it yourself.</p>
          <Button variant="outline" size="sm" onClick={() => login()}>
            <Trophy /> Sign in
          </Button>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

/** Under a round's board: who's fastest on it, and where you are. */
export function RoundLeaderboard({ board }: { board: string }) {
  const [runs, setRuns] = useRuns();
  return (
    <Section board={board}>
      <RunsSwitch runs={runs} onChange={setRuns} />
      <BoardList key={runs} board={board} withoutSuper={runs === 'without-super'} />
    </Section>
  );
}

/** On Waddles' page: who's beaten the highest level. */
export function FurthestLeaderBird() {
  return (
    <Section board="furthest">
      <BoardList board="furthest" withoutSuper={false} />
    </Section>
  );
}

function BoardList({ board, withoutSuper }: { board: string; withoutSuper: boolean }) {
  const [data, setData] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Board>(`/api/waddle/boards/${encodeURIComponent(board)}${withoutSuper ? '?without=super' : ''}`).then(setData, (e: Error) => setError(e.message));
  }, [board, withoutSuper]);

  const rows = data ? [...data.entries, ...(data.me && !data.entries.some((e) => e.userId === data.me!.userId) ? [data.me] : [])] : [];
  const { people } = usePeople(rows.map((r) => r.userId));

  if (error) return <p className="text-destructive text-center">{error}</p>;
  if (!data) return <Spinner />;
  if (rows.length === 0) {
    return (
      <div className="text-muted-foreground flex flex-col items-center gap-2 py-8 text-center">
        <Penguin className="size-16" />
        <p>
          {board === 'furthest'
            ? 'Nobody’s beaten a level yet.'
            : withoutSuper
              ? 'Nobody’s on this one yet. Solve it organic, in 3-lives mode without a hint, to be first.'
              : 'Nobody’s on this one yet. Solve it in 3-lives mode without a hint to be first.'}
        </p>
      </div>
    );
  }
  const furthest = board === 'furthest';
  return (
    <ol className="flex flex-col gap-2">
      {rows.map((row, i) => (
        <Row
          key={row.userId}
          row={row}
          name={people[row.userId]?.name ?? 'Someone'}
          picture={people[row.userId]?.picture}
          me={row.userId === data.me?.userId}
          gap={i === data.entries.length && i > 0}
          value={furthest ? `Level ${row.value}` : clock(row.value)}
        />
      ))}
    </ol>
  );
}

const MEDAL = ['bg-[#f5c542] text-[#3d2e00]', 'bg-[#cfd8e3] text-[#1f2a37]', 'bg-[#e3a272] text-[#3b1d06]'];

function Row({ row, name, picture, me, gap, value }: { row: BoardEntry; name: string; picture?: string | null; me: boolean; gap: boolean; value: string }) {
  return (
    <li className={cn(gap && 'mt-3 border-t border-dashed pt-3')}>
      <div className={cn('shadow-card flex items-center gap-3 rounded-xl border px-3 py-2', me ? 'bg-highlight text-highlight-foreground border-transparent' : 'bg-card')}>
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums', MEDAL[row.rank - 1] ?? 'bg-muted')}>{row.rank}</span>
        <Avatar name={name} src={picture} className="size-9" />
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate font-medium">
            {name}
            {me && <span className="opacity-70 font-normal"> (you)</span>}
          </span>
          {row.superPenguin && <span className="text-xs font-medium opacity-70">super penguin</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1 leading-tight">
          <span className="font-semibold tabular-nums">{value}</span>
          {row.lives !== undefined && <Lives left={row.lives} small />}
        </span>
      </div>
    </li>
  );
}

function Spinner() {
  return (
    <p className="text-muted-foreground flex items-center justify-center gap-2 py-8">
      <LoaderCircle className="size-5 animate-spin" /> Loading…
    </p>
  );
}
