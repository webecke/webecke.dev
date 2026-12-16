/** Your requests, newest activity first. Webecke admins can switch to everyone's. */
import { usePeople } from '@webecke/sdk/react';
import { Alert, Button } from '@webecke/ui';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { RequestSummary } from '../../shared/build';
import { api } from '../api';
import { Link, navigate } from '../router';
import { ago, STATUS_LABEL, statusClass, targetLabel } from '../status';
import { usePolling } from '../usePolling';

export function RequestList({ isAdmin }: { isAdmin: boolean }) {
  const [everyone, setEveryone] = useState(false);
  const { data, error } = usePolling(
    () => api<{ requests: RequestSummary[] }>(`/api/requests${everyone ? '?scope=all' : ''}`).then((r) => r.requests),
    15_000,
    everyone ? 'all' : 'mine',
  );
  const { people } = usePeople(everyone ? (data ?? []).map((r) => r.userId) : []);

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

      {error && <Alert variant="destructive">ERROR: {error}</Alert>}

      {data === null && !error ? (
        <p className="text-muted-foreground py-10">loading<span className="cursor" aria-hidden="true" /></p>
      ) : data?.length === 0 ? (
        <div className="text-muted-foreground border-border flex flex-col gap-2 rounded-md border border-dashed p-6">
          <p>$ ls ./requests</p>
          <p>total 0</p>
          <p className="text-foreground">Nothing yet. Start with “new request”.</p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {data?.map((r) => (
            <li key={r.id}>
              <Link
                href={`/r/${r.id}`}
                className="bg-card shadow-card hover:border-primary focus-visible:ring-ring flex h-full flex-col gap-2 rounded-md border p-4 focus-visible:ring-2 focus-visible:outline-none"
              >
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className={statusClass(r.status)}>[{STATUS_LABEL[r.status]}]</span>
                  <span className="text-muted-foreground">{targetLabel(r.target, __BUILDER_APPS__)}</span>
                  {r.prNumber !== null && <span className="text-muted-foreground">PR #{r.prNumber}</span>}
                </span>
                <span className="text-lg font-bold break-words">{r.title}</span>
                <span className="text-muted-foreground mt-auto text-sm">
                  {everyone && <>{people[r.userId]?.name ?? 'Someone'} · </>}updated {ago(r.updatedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
