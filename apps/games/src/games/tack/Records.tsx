/**
 * Your Tack records (/tack/records): against the computer by board and level, online by
 * board, and against each person you've played. Names and goats are looked up by id.
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Alert, Avatar, Button, Card, CardContent, CardHeader, CardTitle, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@webecke/ui';
import { LoaderCircle, LogIn } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LEVELS } from '../../../shared/tack/ai';
import type { Records, Tally } from '../../../shared/tack/online';
import { VARIANTS } from '../../../shared/tack/rules';
import { getRecords, sendResults } from './api';
import { LEVEL_NAMES, TackPage, VARIANT_NAMES } from './parts';

export function TackRecords() {
  const { user, loading, login } = useUser();
  const [records, setRecords] = useState<Records | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { people } = usePeople(records?.opponents.map((o) => o.id) ?? []);

  useEffect(() => {
    if (!user) return;
    void sendResults()
      .then(getRecords)
      .then(setRecords)
      .catch((e: Error) => setError(e.message));
  }, [user]);

  return (
    <TackPage title="Your Tack records">
      <div className="flex w-full max-w-sm flex-col gap-4 sm:max-w-[30rem]">
        {!loading && !user ? (
          <>
            <p className="text-muted-foreground text-center">Sign in to keep a record of your games, online and against the computer.</p>
            <Button size="lg" onClick={() => login()}>
              <LogIn /> Sign in
            </Button>
          </>
        ) : error ? (
          <Alert variant="destructive">{error}</Alert>
        ) : !records ? (
          <p className="text-muted-foreground flex items-center justify-center gap-2 py-10">
            <LoaderCircle className="size-5 animate-spin" /> Loading your records…
          </p>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Against the computer</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TallyHead first="Game" />
                  <TableBody>
                    {VARIANTS.flatMap((v) =>
                      LEVELS.map((l) => <TallyRow key={`${v}-${l}`} label={`${VARIANT_NAMES[v]} · ${LEVEL_NAMES[l]}`} tally={records.computer[v][l]} />),
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Online</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TallyHead first="Game" />
                  <TableBody>
                    {VARIANTS.map((v) => (
                      <TallyRow key={v} label={VARIANT_NAMES[v]} tally={records.online[v]} />
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Against each person</CardTitle>
              </CardHeader>
              <CardContent>
                {records.opponents.length === 0 ? (
                  <p className="text-muted-foreground">No online games yet. Start one from Tack’s page.</p>
                ) : (
                  <Table>
                    <TallyHead first="Person" />
                    <TableBody>
                      {records.opponents.map((o) => {
                        const p = people[o.id];
                        const name = p?.name ?? 'Someone';
                        return (
                          <TallyRow
                            key={o.id}
                            label={
                              <span className="flex items-center gap-2">
                                <Avatar name={name} src={p?.picture} className="size-7" /> {name}
                              </span>
                            }
                            tally={o}
                          />
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </TackPage>
  );
}

function TallyHead({ first }: { first: string }) {
  return (
    <TableHeader>
      <TableRow>
        <TableHead>{first}</TableHead>
        <TableHead className="text-right">Won</TableHead>
        <TableHead className="text-right">Lost</TableHead>
        <TableHead className="text-right">Draw</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function TallyRow({ label, tally }: { label: React.ReactNode; tally: Tally }) {
  return (
    <TableRow>
      <TableCell>{label}</TableCell>
      <TableCell className="text-right tabular-nums">{tally.wins}</TableCell>
      <TableCell className="text-right tabular-nums">{tally.losses}</TableCell>
      <TableCell className="text-right tabular-nums">{tally.draws}</TableCell>
    </TableRow>
  );
}
