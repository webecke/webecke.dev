/**
 * Couches you could join: ones whose owner shares a webecke.dev group with you and left
 * them on invite (ask to join) or open (join now). Private couches never show here.
 *
 * - `GroupCouches`: a row of them on the home (and an empty couch's screen), shown
 *   whenever there are any.
 * - `FindCouchesDialog`: the full list, from the couch bar's button.
 * Both use the same data (src/lib/useFoundCouches.ts).
 */
import { usePeople } from '@webecke/sdk/react';
import { Avatar, Button, cn, Dialog } from '@webecke/ui';
import { Hourglass, LoaderCircle, LogIn, Mail, Undo2, Users } from 'lucide-react';
import type { FoundCouch } from '../../shared/types';
import type { FoundCouches } from '../lib/useFoundCouches';

const peopleText = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** Join, Ask, or (once asked) Take back. */
function CouchAction({ c, found, onJoined, className }: { c: FoundCouch; found: FoundCouches; onJoined?: () => void; className?: string }) {
  const busy = found.busy === c.id;
  const disabled = found.busy !== null;
  if (c.visibility === 'open')
    return (
      <Button variant="default" disabled={disabled} onClick={async () => (await found.join(c)) && onJoined?.()} aria-label={`Join ${c.name}`} className={className}>
        {busy ? <LoaderCircle className="animate-spin" /> : <LogIn />} Join
      </Button>
    );
  if (c.requested)
    return (
      <Button variant="ghost" disabled={disabled} onClick={() => found.takeBack(c)} aria-label={`Take back asking to join ${c.name}`} className={className}>
        {busy ? <LoaderCircle className="animate-spin" /> : <Undo2 />} Take back
      </Button>
    );
  return (
    <Button variant="outline" disabled={disabled} onClick={() => found.join(c)} aria-label={`Ask to join ${c.name}`} className={className}>
      {busy ? <LoaderCircle className="animate-spin" /> : <Mail />} Ask to join
    </Button>
  );
}

function Subline({ c, ownerName }: { c: FoundCouch; ownerName: string }) {
  return (
    <p className="text-muted-foreground flex items-center gap-1 truncate text-sm">
      {c.requested ? (
        <>
          <Hourglass className="size-3.5 shrink-0" aria-hidden /> Asked {ownerName}
        </>
      ) : (
        <>
          {ownerName} · {peopleText(c.people)}
        </>
      )}
    </p>
  );
}

/** The home's row of couches in your groups. Nothing at all when there are none. */
export function GroupCouches({ found, onSeeAll }: { found: FoundCouches; onSeeAll: () => void }) {
  const list = found.couches ?? [];
  const { people } = usePeople(list.map((c) => c.ownerId));
  if (!list.length) return null;
  return (
    <section aria-labelledby="group-couches" className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 id="group-couches" className="text-lg font-bold">
            Couches in your groups
          </h2>
          <p className="text-muted-foreground text-sm">Watch along with family and friends.</p>
        </div>
        {list.length > 1 && (
          <Button variant="ghost" onClick={onSeeAll} className="shrink-0 px-3">
            See all {list.length}
          </Button>
        )}
      </div>
      <ul className="cl-shelf -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pt-1 pb-2 sm:mx-0 sm:px-0">
        {list.map((c) => {
          const owner = people[c.ownerId];
          const ownerName = owner?.name ?? 'Someone';
          return (
            <li key={c.id} className={cn('cl-card bg-card shadow-card flex shrink-0 snap-start flex-col gap-3 rounded-xl border p-3', list.length === 1 ? 'w-full' : 'w-64')}>
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={ownerName} src={owner?.picture ?? null} className="size-11" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 leading-tight font-semibold break-words">{c.name}</p>
                  <Subline c={c} ownerName={ownerName} />
                </div>
              </div>
              <CouchAction c={c} found={found} className="mt-auto w-full" />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The full list, from the couch bar. */
export function FindCouchesDialog({ open, onClose, found }: { open: boolean; onClose: () => void; found: FoundCouches }) {
  const { people } = usePeople(found.couches?.map((c) => c.ownerId) ?? []);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Couches in your groups"
      description="Couches of people in your webecke.dev groups. Join an open one, or ask to join and the owner says yes or no."
    >
      {found.error && !found.couches && <p className="text-destructive text-sm">{found.error}</p>}
      {!found.couches ? (
        !found.error && (
          <p className="text-muted-foreground flex items-center gap-2 py-1 text-sm">
            <LoaderCircle className="size-4 animate-spin" /> Looking for couches…
          </p>
        )
      ) : found.couches.length === 0 ? (
        <div className="text-muted-foreground flex flex-col items-center gap-2 py-6 text-center">
          <Users className="size-8" aria-hidden />
          {found.inGroups ? (
            <p>No couches to join yet. Someone's couches show up here once they've opened Couch Log, or when they start a new one.</p>
          ) : (
            <p>You're not in any webecke.dev groups yet, so there are no couches to find. Whoever runs webecke.dev can add you to one.</p>
          )}
        </div>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {found.couches.map((c) => {
            const owner = people[c.ownerId];
            const ownerName = owner?.name ?? 'Someone';
            return (
              <li key={c.id} className="flex flex-col gap-2 py-2.5 pr-2.5 pl-3 sm:flex-row sm:items-center sm:gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={ownerName} src={owner?.picture ?? null} className="size-10" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-semibold break-words">{c.name}</p>
                    <Subline c={c} ownerName={ownerName} />
                  </div>
                </div>
                <CouchAction c={c} found={found} onJoined={onClose} className="w-full shrink-0 sm:w-auto" />
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
