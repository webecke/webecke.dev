/** Leaderboards: one contest's, and the All-Around. */
import { Avatar, cn } from '@webecke/ui';
import { ChevronRight, Trophy } from 'lucide-react';
import { CONTEST_IDS, CONTESTS } from '../../shared/contests';
import type { AllAroundRow, StandingRow } from '../../shared/scoring';
import type { ContestId } from '../../shared/types';
import { useBoard, usePlayerNames } from '../data';
import { Link } from '../router';

const MEDAL = ['bg-brand-accent text-brand-accent-foreground', 'bg-zinc-300 text-zinc-900', 'bg-amber-700 text-white'];

function Rank({ rank }: { rank: number }) {
  return (
    <span
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums',
        MEDAL[rank - 1] ?? 'bg-muted text-muted-foreground',
      )}
    >
      {rank}
    </span>
  );
}

function SignInToSeeNames() {
  const { namesHidden } = usePlayerNames();
  if (!namesHidden) return null;
  return <p className="text-muted-foreground px-4 pb-3 text-sm">Sign in to see who’s who.</p>;
}

export function ContestStandings({ contest, rows, viewing }: { contest: ContestId; rows: StandingRow[]; viewing?: string | null }) {
  const { nameOf } = usePlayerNames();
  const { board } = useBoard();
  if (!rows.length) return <p className="text-muted-foreground px-4 py-6 text-center">No picks yet. Be the first!</p>;
  return (
    <div>
      <ol className="divide-y">
        {rows.map((r) => {
          const who = nameOf(r.player);
          const me = r.player === board?.me?.id;
          return (
            <li key={r.player}>
              <Link
                href={`/c/${contest}?p=${encodeURIComponent(r.player)}`}
                className={cn(
                  'hover:bg-accent flex min-h-14 items-center gap-3 px-4 py-2',
                  me && 'bg-highlight/40',
                  viewing === r.player && 'ring-primary ring-2 ring-inset',
                )}
              >
                <Rank rank={r.rank} />
                <Avatar name={who.name} src={who.picture} className="size-8" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{who.name}</span>
                  <span className="text-muted-foreground block text-xs">
                    {r.scored ? `${r.right} of ${r.scored} right · margins off by ${r.off}` : 'Waiting on games'}
                  </span>
                </span>
                <span className="text-xl font-bold tabular-nums">{r.points}</span>
                <ChevronRight className="text-muted-foreground size-4" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ol>
      <SignInToSeeNames />
    </div>
  );
}

export function AllAroundStandings({ rows }: { rows: AllAroundRow[] }) {
  const { nameOf } = usePlayerNames();
  const { board } = useBoard();
  if (!rows.length) return <p className="text-muted-foreground px-4 py-6 text-center">No picks yet.</p>;
  return (
    <div>
      <ol className="divide-y">
        {rows.map((r) => {
          const who = nameOf(r.player);
          return (
            <li key={r.player} className={cn('flex min-h-14 items-center gap-3 px-4 py-2', r.player === board?.me?.id && 'bg-highlight/40')}>
              <Rank rank={r.rank} />
              <Avatar name={who.name} src={who.picture} className="size-8" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{who.name}</span>
                <span className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
                  {CONTEST_IDS.filter((c) => r.parts[c] != null).map((c) => (
                    <span key={c}>
                      {CONTESTS[c].name} {r.parts[c]}
                    </span>
                  ))}
                </span>
              </span>
              <span className="flex items-center gap-1 text-xl font-bold tabular-nums">
                {r.rank === 1 && r.total > 0 && <Trophy className="text-brand-accent size-5" aria-label="Leader" />}
                {r.total}
              </span>
            </li>
          );
        })}
      </ol>
      <SignInToSeeNames />
    </div>
  );
}
