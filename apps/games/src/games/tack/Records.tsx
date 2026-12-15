/**
 * Your Tack records (/tack/records): against each computer by game, online by game, and
 * against each person you've played. Names and goats are looked up by id.
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Avatar, Button } from '@webecke/ui';
import { LoaderCircle, LogIn } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { LEVELS } from '../../../shared/tack/ai';
import type { Records, Tally } from '../../../shared/tack/online';
import { VARIANTS } from '../../../shared/tack/rules';
import { getRecords, sendResults } from './api';
import { COMPUTERS, ComputerFace } from './computers';
import { ChalkHeading, TackPage, VARIANT_NAMES, tallyText } from './parts';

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
    <TackPage wide title="Your Tack records">
      {!loading && !user ? (
        <div className="chalk-card flex flex-col items-start gap-3 p-4">
          <p>Sign in to keep a record of your games, online and against each computer.</p>
          <Button size="lg" onClick={() => login()}>
            <LogIn /> Sign in
          </Button>
        </div>
      ) : error ? (
        <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
      ) : !records ? (
        <p className="text-muted-foreground flex items-center justify-center gap-2 py-10">
          <LoaderCircle className="size-5 animate-spin" /> Loading your records…
        </p>
      ) : (
        <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-10">
          <section className="flex flex-col gap-3">
            <ChalkHeading>Against the computer</ChalkHeading>
            {LEVELS.map((l) => (
              <div key={l} className="chalk-card flex flex-col gap-2 p-4">
                <div className="flex items-center gap-3">
                  <ComputerFace level={l} className="size-11" />
                  <div>
                    <p className="chalk-text font-heading text-lg leading-tight font-bold">{COMPUTERS[l].name}</p>
                    <p className="text-muted-foreground text-sm">{COMPUTERS[l].levelName}</p>
                  </div>
                </div>
                <Tallies>
                  {VARIANTS.map((v) => (
                    <TallyRow key={v} label={VARIANT_NAMES[v]} tally={records.computer[v][l]} />
                  ))}
                </Tallies>
              </div>
            ))}
          </section>

          <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-3">
              <ChalkHeading>Online</ChalkHeading>
              <div className="chalk-card p-4">
                <Tallies>
                  {VARIANTS.map((v) => (
                    <TallyRow key={v} label={VARIANT_NAMES[v]} tally={records.online[v]} />
                  ))}
                </Tallies>
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <ChalkHeading>Against each person</ChalkHeading>
              <div className="chalk-card p-4">
                {records.opponents.length === 0 ? (
                  <p className="text-muted-foreground">No online games yet. Start one from New game on Tack’s page.</p>
                ) : (
                  <Tallies>
                    {records.opponents.map((o) => {
                      const p = people[o.id];
                      const name = p?.name ?? 'Someone';
                      return (
                        <TallyRow
                          key={o.id}
                          label={
                            <span className="flex min-w-0 items-center gap-2">
                              <Avatar name={name} src={p?.picture} className="size-7 shrink-0" /> <span className="truncate">{name}</span>
                            </span>
                          }
                          tally={o}
                        />
                      );
                    })}
                  </Tallies>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </TackPage>
  );
}

/** Rows of tallies under a Won / Lost / Draw heading. */
function Tallies({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col" role="table">
      <div role="row" className="text-muted-foreground flex items-center gap-2 pb-1 text-xs font-semibold tracking-wide uppercase">
        <span role="columnheader" className="flex-1">
          <span className="sr-only">Game</span>
        </span>
        <span role="columnheader" className="w-12 text-right">
          Won
        </span>
        <span role="columnheader" className="w-12 text-right">
          Lost
        </span>
        <span role="columnheader" className="w-12 text-right">
          Draw
        </span>
      </div>
      {children}
    </div>
  );
}

function TallyRow({ label, tally }: { label: ReactNode; tally: Tally }) {
  return (
    <div role="row" className="border-foreground/15 flex min-h-11 items-center gap-2 border-t border-dashed" aria-label={typeof label === 'string' ? `${label}: ${tallyText(tally)}` : undefined}>
      <span role="cell" className="min-w-0 flex-1">
        {label}
      </span>
      <span role="cell" className="text-tack-x w-12 text-right font-bold tabular-nums">
        {tally.wins}
      </span>
      <span role="cell" className="text-tack-o w-12 text-right font-bold tabular-nums">
        {tally.losses}
      </span>
      <span role="cell" className="w-12 text-right font-bold tabular-nums">
        {tally.draws}
      </span>
    </div>
  );
}
