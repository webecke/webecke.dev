/**
 * Maintenance reminders: oil changes, tire rotations and new tires, due by miles or time
 * (shared/reminders.ts). Warnings show at the top of a car and on its row on the home
 * screen; the full schedule and its intervals live under the Maintenance tab.
 */
import { Badge, Button, Card, Dialog, Input, Label } from '@webecke/ui';
import { CircleAlert, Clock, LoaderCircle, Settings2, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_REMINDERS, MAX_EVERY_MILES, MAX_EVERY_MONTHS, REMINDER_KINDS, REMINDER_LABELS, reminderStatuses, warnings, type ReminderKind, type ReminderStatus, type Reminders } from '../../shared/reminders';
import type { Car } from '../../shared/types';
import { day, mi } from '../lib/format';
import type { Vroom } from '../lib/useVroom';

/** "in 900 mi or by Jan 2", "1,200 mi overdue", … */
export function describe(s: ReminderStatus): string {
  if (s.state === 'off') return 'Off';
  if (s.state === 'unknown') return s.missingOdometer ? 'Add the odometer to the last one to count miles' : 'Log the last one to start counting';
  const over: string[] = [];
  const ahead: string[] = [];
  if (s.milesLeft !== null) (s.milesLeft <= 0 ? over : ahead).push(s.milesLeft <= 0 ? `${mi(-s.milesLeft)} overdue` : `in ${mi(s.milesLeft)}`);
  if (s.daysLeft !== null && s.dueAt) (s.daysLeft <= 0 ? over : ahead).push(s.daysLeft <= 0 ? `was due ${day(s.dueAt)}` : `by ${day(s.dueAt)}`);
  if (over.length) return over.map((x, i) => (i ? x : x[0]!.toUpperCase() + x.slice(1))).join(', ');
  return `Due ${ahead.join(' or ')}`;
}

function StateBadge({ state }: { state: ReminderStatus['state'] }) {
  if (state === 'overdue') return <Badge variant="destructive">Overdue</Badge>;
  if (state === 'soon') return <Badge variant="highlight">Soon</Badge>;
  return null;
}

/** At the top of a car: only what's due soon or overdue, each with a button to log it. */
export function ReminderWarnings({ car, onLog }: { car: Car; onLog: (kind: ReminderKind) => void }) {
  const due = warnings(car);
  if (!due.length) return null;
  const overdue = due.some((s) => s.state === 'overdue');
  return (
    <Card className={`gap-0 p-0 ${overdue ? 'border-destructive/50' : 'border-highlight'}`} aria-label="Maintenance due">
      <ul className="divide-y">
        {due.map((s) => (
          <li key={s.kind} className="flex items-center gap-3 py-2 pr-2 pl-3">
            {s.state === 'overdue' ? <CircleAlert className="text-destructive size-5 shrink-0" aria-hidden /> : <TriangleAlert className="text-highlight-foreground bg-highlight size-6 shrink-0 rounded-full p-1" aria-hidden />}
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-semibold">
                {REMINDER_LABELS[s.kind]} <StateBadge state={s.state} />
              </p>
              <p className="text-muted-foreground text-sm">{describe(s)}</p>
            </div>
            <Button variant="outline" size="sm" className="h-11" onClick={() => onLog(s.kind)} aria-label={`Log ${REMINDER_LABELS[s.kind].toLowerCase()}`}>
              Log it
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** On the home screen: a badge for each warning. */
export function ReminderBadges({ car }: { car: Car }) {
  const due = warnings(car);
  if (!due.length) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {due.map((s) => (
        <Badge key={s.kind} variant={s.state === 'overdue' ? 'destructive' : 'highlight'}>
          {s.state === 'overdue' ? <CircleAlert /> : <Clock />}
          {REMINDER_LABELS[s.kind]} {s.state === 'overdue' ? 'overdue' : 'soon'}
        </Badge>
      ))}
    </span>
  );
}

/** Under the Maintenance tab: every reminder, and a way to change the intervals. */
export function ReminderSchedule({ car, onEdit }: { car: Car; onEdit: () => void }) {
  const all = reminderStatuses(car);
  return (
    <Card className="gap-2 px-4 py-3">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 font-semibold">Schedule</h3>
        <Button variant="ghost" size="sm" className="h-11" onClick={onEdit}>
          <Settings2 /> Intervals
        </Button>
      </div>
      <ul className="flex flex-col gap-2">
        {all.map((s) => (
          <li key={s.kind}>
            <p className="flex items-center gap-2 text-base font-medium">
              {REMINDER_LABELS[s.kind]} <StateBadge state={s.state} />
            </p>
            <p className="text-muted-foreground text-sm">{describe(s)}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const EVERY_HINT: Record<ReminderKind, string> = {
  oil: 'Your owner’s manual has your car’s interval. Many cars on synthetic oil go 7,500–10,000 miles.',
  rotation: 'Usually every 5,000–8,000 miles, or every other oil change. New tires start this over.',
  tires: 'Good tires last about 50,000 miles; replace them by about 6 years old either way.',
};

type Fields = Record<ReminderKind, { miles: string; months: string }>;
const toFields = (r: Reminders): Fields =>
  Object.fromEntries(REMINDER_KINDS.map((k) => [k, { miles: r[k].everyMiles?.toString() ?? '', months: r[k].everyMonths?.toString() ?? '' }])) as Fields;

/** Change how often each is due. Blank means "don't count this". Needs a connection. */
export function RemindersDialog({ vroom, car, open, onClose, onSaved }: { vroom: Vroom; car: Car; open: boolean; onClose: () => void; onSaved: (m: string) => void }) {
  const [fields, setFields] = useState<Fields>(() => toFields(car.reminders));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setFields(toFields(car.reminders));
    setError(null);
  }, [open]); // Only when it opens: a re-render mustn't reset what they typed.

  const parse = (s: string, max: number) => (s.trim() === '' ? null : /^\d+$/.test(s.replace(/,/g, '').trim()) ? Math.min(parseInt(s.replace(/,/g, ''), 10), max) : NaN);
  const value: Reminders = Object.fromEntries(REMINDER_KINDS.map((k) => [k, { everyMiles: parse(fields[k].miles, MAX_EVERY_MILES), everyMonths: parse(fields[k].months, MAX_EVERY_MONTHS) }])) as Reminders;
  const bad = REMINDER_KINDS.some((k) => Number.isNaN(value[k].everyMiles) || Number.isNaN(value[k].everyMonths) || value[k].everyMiles === 0 || value[k].everyMonths === 0);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (bad) return;
    setBusy(true);
    setError(null);
    try {
      await vroom.setReminders(car.id, value);
      onSaved('Reminders saved.');
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const set = (k: ReminderKind, part: 'miles' | 'months', v: string) => setFields((f) => ({ ...f, [k]: { ...f[k], [part]: v } }));

  return (
    <Dialog open={open} onClose={onClose} title="Reminder intervals" description={`Whichever comes first. Leave one blank to not count it; both blank turns the reminder off. For everyone on ${car.name}.`}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        {REMINDER_KINDS.map((k) => (
          <fieldset key={k} className="flex flex-col gap-2">
            <legend className="mb-1 font-semibold">{REMINDER_LABELS[k]}</legend>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`r-${k}-mi`}>Every … miles</Label>
                <Input id={`r-${k}-mi`} inputMode="numeric" value={fields[k].miles} onChange={(e) => set(k, 'miles', e.target.value)} placeholder="Don’t count" autoComplete="off" aria-invalid={Number.isNaN(value[k].everyMiles) || value[k].everyMiles === 0 || undefined} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`r-${k}-mo`}>or … months</Label>
                <Input id={`r-${k}-mo`} inputMode="numeric" value={fields[k].months} onChange={(e) => set(k, 'months', e.target.value)} placeholder="Don’t count" autoComplete="off" aria-invalid={Number.isNaN(value[k].everyMonths) || value[k].everyMonths === 0 || undefined} />
              </div>
            </div>
            <p className="text-muted-foreground text-sm">{EVERY_HINT[k]}</p>
          </fieldset>
        ))}
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={bad || busy}>
          {busy && <LoaderCircle className="animate-spin" />} Save
        </Button>
        <Button type="button" variant="ghost" className="self-center" onClick={() => setFields(toFields(DEFAULT_REMINDERS))}>
          Back to the usual intervals
        </Button>
      </form>
    </Dialog>
  );
}
