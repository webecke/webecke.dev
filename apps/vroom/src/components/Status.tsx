/**
 * What's waiting on this phone, and why: no signal, a sign-in that ended, or an entry the
 * server turned down. Shown above every screen.
 */
import { login } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button } from '@webecke/ui';
import { CircleAlert, CloudOff, CloudUpload, LoaderCircle } from 'lucide-react';
import { SERVICE_LABELS } from '../../shared/validate';
import type { OutboxItem } from '../../shared/outbox';
import type { Vroom } from '../lib/useVroom';
import { day } from '../lib/format';

const entries = (n: number) => (n === 1 ? '1 entry' : `${n} entries`);

function describe(item: OutboxItem, carName: (id: string) => string): string {
  const what = item.kind === 'fillup' ? 'Fill-up' : SERVICE_LABELS[item.body.kind];
  return `${what} for ${carName(item.body.carId)}, ${day(item.body.at)}`;
}

export function Status({ vroom, onEdit }: { vroom: Vroom; onEdit: (item: OutboxItem) => void }) {
  const { connection, waiting, refused, heldForOthers, syncing, data } = vroom;
  const carName = (id: string) => data?.cars.find((c) => c.id === id)?.name ?? 'a car';
  return (
    <div className="flex flex-col gap-2 empty:hidden" aria-live="polite">
      {connection === 'offline' && (
        <Alert>
          <CloudOff />
          <AlertDescription>
            <p>
              <strong>No signal.</strong> Fill-ups and maintenance you save stay on this phone and send when you’re back online.
              {waiting.length > 0 && ` ${entries(waiting.length)} waiting.`}
            </p>
          </AlertDescription>
        </Alert>
      )}
      {connection === 'signed-out' && waiting.length > 0 && (
        <Alert>
          <CircleAlert />
          <AlertDescription className="flex flex-col items-start gap-2">
            <p>Your sign-in ended. Sign in again to send {entries(waiting.length)}.</p>
            <Button size="sm" onClick={() => login()}>
              Sign in
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {connection === 'online' && waiting.length > 0 && (
        <Alert>
          {syncing ? <LoaderCircle className="animate-spin" /> : <CloudUpload />}
          <AlertDescription>
            <p>{syncing ? `Sending ${entries(waiting.length)}…` : `${entries(waiting.length)} waiting to send.`}</p>
          </AlertDescription>
        </Alert>
      )}
      {refused.map((item) => (
        <Alert key={item.id} variant="destructive">
          <CircleAlert />
          <AlertDescription className="flex flex-col items-start gap-2">
            <p>
              <strong>{describe(item, carName)}</strong> wasn’t saved: {item.error}
            </p>
            <div className="flex flex-wrap gap-2">
              {data?.cars.some((c) => c.id === item.body.carId) && (
                <Button size="sm" variant="outline" onClick={() => onEdit(item)}>
                  Fix it
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => vroom.discard(item.id)}>
                Throw it away
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ))}
      {heldForOthers > 0 && (
        <p className="text-muted-foreground text-sm">
          {entries(heldForOthers)} saved by someone else on this phone {heldForOthers === 1 ? 'is' : 'are'} waiting for them to sign in.
        </p>
      )}
    </div>
  );
}
