import { usePeople, useUser } from '@webecke/sdk/react';
import { Alert, Avatar, Badge, Button } from '@webecke/ui';
import { ChevronLeft, LoaderCircle, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Leader, Leaderboard } from '../../shared/progress';
import { api } from '../api';

export function BoardScreen({ onBack }: { onBack: () => void }) {
  const { user } = useUser();
  const [rows, setRows] = useState<Leader[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    api<Leaderboard>('/api/leaderboard')
      .then((res) => {
        if (!cancel) setRows(res.leaders);
      })
      .catch((err: Error) => {
        if (!cancel) setError(err.message);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const ids = rows?.map((row) => row.userId) ?? [];
  const { people, loading: namesLoading } = usePeople(ids);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Button type="button" variant="ghost" className="w-fit px-2" onClick={onBack}>
          <ChevronLeft />
          Back
        </Button>
        <h2 className="text-2xl font-bold">Leaderboard</h2>
        <p className="text-muted-foreground">How many levels each person has finished.</p>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {rows === null && !error ? (
        <p className="text-muted-foreground flex items-center justify-center gap-2 py-10">
          <LoaderCircle className="size-5 animate-spin" /> Loading…
        </p>
      ) : rows?.length === 0 ? (
        <div className="text-muted-foreground flex flex-col items-center gap-2 py-10 text-center">
          <Trophy className="size-8" />
          <p>Nobody has played yet.</p>
        </div>
      ) : (
        <ol className="flex flex-col gap-2">
          {rows?.map((row, index) => {
            const mine = user?.id === row.userId;
            const known = people[row.userId];
            // usePeople never returns the person asking, so their own row uses useUser.
            const name = mine ? (user?.name ?? 'Someone') : namesLoading && !known ? '…' : (known?.name ?? 'Someone');
            const picture = mine ? user?.picture : known?.picture;
            return (
              <li
                key={row.userId}
                className={mine ? 'bg-highlight border-ring flex items-center gap-3 rounded-lg border px-3 py-2' : 'bg-card flex items-center gap-3 rounded-lg border px-3 py-2'}
                aria-current={mine ? 'true' : undefined}
              >
                <span className="w-8 shrink-0 text-center text-lg font-bold tabular-nums">{index + 1}</span>
                <Avatar name={name} src={picture} />
                <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                {mine && <Badge variant="highlight">You</Badge>}
                <span className="text-muted-foreground shrink-0">{row.levelsDone === 1 ? '1 level' : `${row.levelsDone} levels`}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
