/**
 * Floes' leaderboards: fastest on today's puzzle and on each level, and furthest level
 * reached. Signed-in people only; names and pictures come from usePeople(), as the
 * leaderboard stores account ids only.
 *
 *   /floes/leaderboard                  today's puzzle
 *   /floes/leaderboard/daily/<day>      another day's puzzle
 *   /floes/leaderboard/level/<n>        level n
 *   /floes/leaderboard/furthest         furthest level
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Avatar, Button, Container, NativeSelect, cn } from '@webecke/ui';
import { ArrowLeft, LoaderCircle, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Board, BoardEntry } from '../../../shared/leaderboard';
import { api } from '../../api';
import { Link, navigate } from '../../router';
import { today } from './levels';
import { Penguin } from './Penguin';
import { Scene } from './Scene';
import { clock, loadProgress } from './storage';

/** The page for a board: "furthest", "level:12" or "daily:2026-12-13". */
export function boardPath(board: string): string {
  if (board === 'furthest') return '/floes/leaderboard/furthest';
  if (board.startsWith('level:')) return `/floes/leaderboard/level/${board.slice(6)}`;
  const day = board.slice(6);
  return day === today() ? '/floes/leaderboard' : `/floes/leaderboard/daily/${day}`;
}

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'level', label: 'Levels' },
  { id: 'furthest', label: 'Furthest' },
] as const;

export function LeaderboardPage({ board }: { board: string }) {
  const { user, loading, login } = useUser();
  const tab = board === 'furthest' ? 'furthest' : board.startsWith('level:') ? 'level' : 'today';
  const reached = useMemo(() => loadProgress().level, []);
  const level = board.startsWith('level:') ? Number(board.slice(6)) : null;
  // Levels you can pick: every one you've opened, and whichever is showing.
  const levels = Array.from({ length: Math.max(reached, level ?? 1) }, (_, i) => i + 1);
  const lastSolved = Math.max(1, reached - 1);

  const tabPath = { today: '/floes/leaderboard', level: `/floes/leaderboard/level/${lastSolved}`, furthest: '/floes/leaderboard/furthest' };
  const heading = tab === 'furthest' ? 'Who’s got the furthest' : tab === 'level' ? `Fastest on level ${level}` : board === `daily:${today()}` ? 'Fastest on today’s puzzle' : `Fastest on ${board.slice(6)}`;

  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Back to Floes" onClick={() => navigate('/floes')}>
          <ArrowLeft />
        </Button>
        <h2 className="flex-1 text-2xl font-bold">Leaderboards</h2>
        <Trophy className="size-6 text-[#f59e0b]" aria-hidden />
      </div>

      <nav className="bg-muted grid grid-cols-3 gap-1 rounded-lg p-1" aria-label="Leaderboards">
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
          <NativeSelect className="flex-1" value={level ?? 1} onChange={(e) => navigate(`/floes/leaderboard/level/${e.target.value}`, true)}>
            {levels.map((n) => (
              <option key={n} value={n}>
                Level {n}
              </option>
            ))}
          </NativeSelect>
        </label>
      )}

      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{heading}</h3>
        <p className="text-muted-foreground text-sm">
          {tab === 'furthest' ? 'The highest level each person has solved. A tie goes to whoever got there first.' : 'Best times with 3 lives, no hints and no super penguin. A tie goes to whoever set it first.'}
        </p>
      </div>

      {loading ? (
        <Spinner />
      ) : !user ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <Scene className="h-40 w-full" />
          <p>Sign in to see who’s fastest, and to get on the leaderboards yourself.</p>
          <Button onClick={() => login()}>
            <Trophy /> Sign in
          </Button>
        </div>
      ) : (
        <BoardList key={board} board={board} />
      )}
    </Container>
  );
}

/** Under a round's board: who's fastest on it, and where you are. */
export function RoundLeaderboard({ board }: { board: string }) {
  const { user, loading, login } = useUser();
  const heading = board.startsWith('level:') ? `Fastest on level ${board.slice(6)}` : board === `daily:${today()}` ? 'Fastest on today’s puzzle' : `Fastest on ${board.slice(6)}`;
  return (
    <section className="flex w-full max-w-md flex-col gap-3 pt-2" aria-label="Leaderboard">
      <div className="flex items-center gap-2">
        <Trophy className="size-5 text-[#f59e0b]" aria-hidden />
        <h3 className="flex-1 text-lg font-bold">{heading}</h3>
        <Link href={boardPath(board)} className="text-primary -my-2 flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline">
          All boards
        </Link>
      </div>
      {loading ? (
        <Spinner />
      ) : !user ? (
        <div className="bg-card shadow-card flex flex-col items-center gap-3 rounded-xl border p-4 text-center">
          <p className="text-muted-foreground text-sm">Sign in to see who’s fastest, and to get on the leaderboard yourself.</p>
          <Button variant="outline" size="sm" onClick={() => login()}>
            <Trophy /> Sign in
          </Button>
        </div>
      ) : (
        <BoardList board={board} />
      )}
    </section>
  );
}

function BoardList({ board }: { board: string }) {
  const [data, setData] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Board>(`/api/floes/boards/${encodeURIComponent(board)}`).then(setData, (e: Error) => setError(e.message));
  }, [board]);

  const rows = data ? [...data.entries, ...(data.me && !data.entries.some((e) => e.userId === data.me!.userId) ? [data.me] : [])] : [];
  const { people } = usePeople(rows.map((r) => r.userId));

  if (error) return <p className="text-destructive text-center">{error}</p>;
  if (!data) return <Spinner />;
  if (rows.length === 0) {
    return (
      <div className="text-muted-foreground flex flex-col items-center gap-2 py-8 text-center">
        <Penguin className="size-16" />
        <p>{board === 'furthest' ? 'Nobody’s solved a level yet.' : 'Nobody’s on this one yet. Solve it with 3 lives, no hints and no super penguin to be first.'}</p>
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
        <span className="min-w-0 flex-1 truncate font-medium">
          {name}
          {me && <span className="text-muted-foreground font-normal"> (you)</span>}
        </span>
        <span className="font-semibold tabular-nums">{value}</span>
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
