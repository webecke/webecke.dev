/** The one weekly reminder: off until someone turns it on, and they pick when. */
import { usePush } from '@webecke/sdk/react';
import { Alert, Button, Label, NativeSelect } from '@webecke/ui';
import { Bell } from 'lucide-react';
import { useId } from 'react';
import type { Reminder as Setting } from '../../shared/types';
import { useSave, type Change } from '../journal';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const DEFAULT: Setting = { day: 0, hour: 19 };

export function Reminder({ reminder, change }: { reminder: Setting | null; change: Change }) {
  const id = useId();
  const push = usePush();
  const { saving, error, save } = useSave();
  const put = (r: Setting) => save(() => change('PUT', '/api/reminder', { ...r, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }));

  if (push.status === 'loading' || push.status === 'signed-out' || push.status === 'unsupported' || push.status === 'unavailable') return null;
  const problem = error ?? push.error?.message;
  const elsewhere = push.devices.some((d) => !d.thisDevice);

  return (
    <section className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2 font-semibold">
        <Bell className="size-4" aria-hidden /> Weekly reminder
      </h3>
      {push.status === 'install-first' && <p className="text-muted-foreground text-sm">Add Lantern to your Home Screen to get a reminder to check in.</p>}
      {push.status === 'blocked' && <p className="text-muted-foreground text-sm">Notifications are blocked for Lantern in this device’s settings.</p>}
      {push.status === 'off' && (
        <>
          <p className="text-muted-foreground text-sm">
            {reminder && elsewhere ? 'It’s on for another device. Add this one too?' : 'One nudge a week to check in, and nothing else.'}
          </p>
          <Button
            variant="outline"
            className="self-start"
            disabled={push.busy || saving}
            onClick={() => {
              // First, before anything is awaited: browsers only ask straight from a tap.
              void push.turnOn();
              if (!reminder) void put(DEFAULT);
            }}
          >
            {push.busy ? 'Turning on…' : 'Turn on'}
          </Button>
        </>
      )}
      {push.status === 'on' && !reminder && (
        <Button variant="outline" className="self-start" disabled={saving} onClick={() => void put(DEFAULT)}>Turn on</Button>
      )}
      {push.status === 'on' && reminder && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor={`${id}-day`} className="sr-only">Day</Label>
            <NativeSelect id={`${id}-day`} value={reminder.day} disabled={saving} onChange={(e) => void put({ ...reminder, day: Number(e.target.value) })}>
              {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </NativeSelect>
            <Label htmlFor={`${id}-hour`} className="sr-only">Time</Label>
            <NativeSelect id={`${id}-hour`} value={reminder.hour} disabled={saving} onChange={(e) => void put({ ...reminder, hour: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </NativeSelect>
          </div>
          <Button variant="ghost" className="text-muted-foreground -ml-3 self-start" disabled={saving || push.busy} onClick={() => void save(() => change('DELETE', '/api/reminder')).then((ok) => (ok ? push.turnOffEverywhere() : undefined))}>
            Turn off
          </Button>
        </>
      )}
      {problem && <Alert variant="destructive">{problem}</Alert>}
    </section>
  );
}
