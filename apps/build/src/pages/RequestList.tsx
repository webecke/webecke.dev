/**
 * Your requests, sorted by whose move it is: what needs you first, then what the bot is
 * on, then what's finished (folded down to the latest few). Webecke admins can switch to
 * everyone's.
 */
import { usePeople } from '@webecke/sdk/react';
import { Alert, Button } from '@webecke/ui';
import { Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { RequestSummary } from '../../shared/build';
import { api } from '../api';
import { listKey, threadKey } from '../keys';
import { Link, navigate } from '../router';
import { ago, STATUS_LABEL, statusClass, targetLabel, turnLine, turnOf } from '../status';
import { prefetch, useNow, usePolling } from '../usePolling';

/** Finished requests shown before "show all". */
const FINISHED_SHOWN = 4;

export function RequestList({ isAdmin }: { isAdmin: boolean }) {
  const [everyone, setEveryone] = useState(false);
  const [allFinished, setAllFinished] = useState(false);
  const { data, error } = usePolling(
    () => api<{ requests: RequestSummary[] }>(`/api/requests${everyone ? '?scope=all' : ''}`).then((r) => r.requests),
    15_000,
    listKey(everyone),
  );
  const { people } = usePeople(everyone ? (data ?? []).map((r) => r.userId) : []);
  const now = useNow();

  const yours = (data ?? []).filter((r) => turnOf(r) === 'you');
  const bots = (data ?? []).filter((r) => turnOf(r) === 'bot');
  const finished = (data ?? []).filter((r) => turnOf(r) === 'done');
  const shownFinished = allFinished ? finished : finished.slice(0, FINISHED_SHOWN);
  const who = (r: RequestSummary) => (everyone ? `${people[r.userId]?.name ?? 'Someone'} · ` : '');

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold">&gt; {everyone ? 'all builders' : 'your builds'}</h2>
          <p className="text-muted-foreground max-w-prose">
            Ask for a change to an app, or a new one. A bot writes the code, shows you screenshots, and ships it when you say so.
          </p>
        </div>
        <Button onClick={() => navigate('/new')} className="sm:w-auto">
          <Plus /> new request
        </Button>
      </div>

      {isAdmin && (
        <div role="group" aria-label="Whose requests" className="flex gap-2">
          <Button variant={everyone ? 'outline' : 'default'} aria-pressed={!everyone} onClick={() => setEveryone(false)}>
            mine
          </Button>
          <Button variant={everyone ? 'default' : 'outline'} aria-pressed={everyone} onClick={() => setEveryone(true)}>
            all builders
          </Button>
        </div>
      )}

      {error && (
        <Alert variant="destructive">
          {data ? 'Couldn’t check for news. Trying again…' : 'Couldn’t load your requests.'} ({error})
        </Alert>
      )}

      {data === null && !error ? (
        <p className="text-muted-foreground py-10">loading<span className="cursor" aria-hidden="true" /></p>
      ) : data?.length === 0 ? (
        <div className="text-muted-foreground border-border flex flex-col gap-2 rounded-md border border-dashed p-6">
          <p>$ ls ./requests</p>
          <p>total 0</p>
          <p className="text-foreground">Nothing yet. Start with “new request”.</p>
        </div>
      ) : data ? (
        <>
          {/* The whole board in one line, so a glance says whether anything needs you. */}
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <span className={yours.length ? 'amber font-bold' : 'text-muted-foreground'}>
              {yours.length} {everyone ? 'waiting on builders' : yours.length === 1 ? 'needs you' : 'need you'}
            </span>
            <span className="text-muted-foreground">{bots.length} with the bot</span>
            <span className="text-muted-foreground">{finished.length} finished</span>
          </p>

          {yours.length > 0 && (
            <Section title={everyone ? 'waiting on the builder' : 'needs you'} count={yours.length} amber>
              <ul className="grid gap-3 md:grid-cols-2">
                {yours.map((r) => (
                  <li key={r.id}>
                    <Card r={r} who={who(r)} now={now} mine={!everyone} />
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {bots.length > 0 && (
            <Section title="with the bot" count={bots.length}>
              <ul className="grid gap-3 md:grid-cols-2">
                {bots.map((r) => (
                  <li key={r.id}>
                    <Card r={r} who={who(r)} now={now} mine={!everyone} />
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {finished.length > 0 && (
            <Section title="finished" count={finished.length}>
              <ul className="border-border divide-border flex flex-col divide-y rounded-md border">
                {shownFinished.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/r/${r.id}`}
                      {...prefetchProps(r.id)}
                      className="hover:bg-accent focus-visible:ring-ring flex min-h-11 flex-col gap-x-3 gap-y-0.5 px-4 py-2.5 focus-visible:ring-2 focus-visible:outline-none sm:flex-row sm:items-baseline"
                    >
                      <span className={`shrink-0 text-sm ${statusClass(r.status)}`}>[{STATUS_LABEL[r.status]}]</span>
                      <span className="min-w-0 flex-1 truncate">{r.title}</span>
                      <span className="text-muted-foreground shrink-0 text-sm">
                        {who(r)}
                        {targetLabel(r.target, __BUILDER_APPS__)} · {ago(r.updatedAt, now)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {finished.length > FINISHED_SHOWN && (
                <Button variant="ghost" className="self-start" aria-expanded={allFinished} onClick={() => setAllFinished((v) => !v)}>
                  {allFinished ? 'show fewer' : `show all ${finished.length} finished`}
                </Button>
              )}
            </Section>
          )}
        </>
      ) : null}
    </>
  );
}

function Section({ title, count, amber, children }: { title: string; count: number; amber?: boolean; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h3 className={`text-sm font-bold tracking-wide uppercase ${amber ? 'amber' : 'text-muted-foreground'}`}>
        ## {title} ({count})
      </h3>
      {children}
    </section>
  );
}

/** One open request: what it is, where it stands, and whose move it is. */
function Card({ r, who, now, mine }: { r: RequestSummary; who: string; now: number; mine: boolean }) {
  const turn = turnOf(r);
  return (
    <Link
      href={`/r/${r.id}`}
      {...prefetchProps(r.id)}
      className={`bg-card shadow-card hover:border-primary focus-visible:ring-ring flex h-full flex-col gap-2 rounded-md border p-4 focus-visible:ring-2 focus-visible:outline-none ${turn === 'you' ? 'border-highlight' : ''}`}
    >
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className={statusClass(r.status)}>[{STATUS_LABEL[r.status]}]</span>
        <span className="text-muted-foreground">{targetLabel(r.target, __BUILDER_APPS__)}</span>
        {r.prNumber !== null && <span className="text-muted-foreground">PR #{r.prNumber}</span>}
      </span>
      <span className="text-lg font-bold break-words">{r.title}</span>
      {/* Room here for the request's progress (a step line or a tracker) later. */}
      <span className={`text-sm ${turn === 'you' ? 'amber' : 'text-foreground'}`}>
        {turnLine(r, mine)}
        {turn === 'bot' && <span className="cursor" aria-hidden="true" />}
      </span>
      <span className="text-muted-foreground mt-auto text-sm">
        {who}updated {ago(r.updatedAt, now)}
      </span>
    </Link>
  );
}

/** Start loading a request when a link to it is pointed at, touched or tabbed to. */
function prefetchProps(id: string) {
  const go = () => prefetch(threadKey(id), `/api/requests/${id}`);
  return { onPointerEnter: go, onFocus: go, onTouchStart: go };
}
