/** The front page: the theme, this week's focuses, and whichever way into the week fits. */
import { Alert, Button, Container, Dialog, cn } from '@webecke/ui';
import { Check, LoaderCircle, Pencil } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { addDays, dayOfWeek, inPlay, weekLabel, weekStart, weeksTouched } from '../../shared/calendar';
import type { Focus, FocusInput, Journal, Theme } from '../../shared/types';
import { useSave, type Change } from '../journal';
import { EMPTY, filled, FocusFields } from './FocusFields';
import { Reminder } from './Reminder';
import { ThemeDialog, ThemeForm } from './ThemeForm';

interface Props {
  journal: Journal;
  today: string;
  change: Change;
  /** Opens the check-in for a week. */
  onCheckIn: (start: string) => void;
}

/** A compass rose, faint behind the theme's name. */
const Rose = () => (
  <svg viewBox="0 0 200 200" aria-hidden className="pointer-events-none absolute -top-10 -right-16 size-72 opacity-10 sm:right-0" fill="currentColor">
    <path d="M100 0 112 88 100 100 88 88ZM200 100 112 112 100 100 112 88ZM100 200 88 112 100 100 112 112ZM0 100 88 88 100 100 88 112Z" />
    <circle cx="100" cy="100" r="62" fill="none" stroke="currentColor" strokeWidth="3" />
  </svg>
);

function Hero({ themes, label }: { themes: Theme[]; label: string }) {
  const headline = themes.at(-1);
  return (
    <div className="bg-header text-header-foreground relative overflow-hidden">
      <Rose />
      <Container wide className="relative py-8 sm:py-12">
        {themes.length > 1 && <p className="mb-1 opacity-80">{themes.slice(0, -1).map((t) => t.name).join(' › ')}</p>}
        <h2 className="text-3xl font-bold text-balance break-words sm:text-5xl">{headline?.name ?? 'This week'}</h2>
        <p className="mt-3 text-sm opacity-80">{label}</p>
      </Container>
    </div>
  );
}

function FocusList({ focuses, onTouch }: { focuses: Focus[]; onTouch?: (f: Focus) => void }) {
  const tap = (f: Focus) =>
    onTouch && (
      <Button variant={f.touched ? 'secondary' : 'outline'} aria-pressed={f.touched} aria-label={`Did some: ${f.body}`} onClick={() => onTouch(f)} className="self-start">
        {f.touched && <Check />} Did some
      </Button>
    );
  const [main, ...extras] = focuses;
  return (
    <div className="flex flex-col gap-6">
      {main && (
        <div className="flex flex-col gap-3">
          <div>
            <p className="font-heading text-2xl leading-tight font-semibold break-words sm:text-3xl">{main.body}</p>
            {main.plan && <p className="text-muted-foreground mt-2 text-lg break-words">{main.plan}</p>}
          </div>
          {tap(main)}
        </div>
      )}
      {extras.length > 0 && (
        <div className="border-t pt-4">
          <h4 className="text-muted-foreground text-sm">If there’s room</h4>
          <ul>
            {extras.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 break-words">{f.body}</span>
                {tap(f)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function WeekForm({ start, initial, hasTheme, change, submit, onDone, onCancel }: {
  start: string;
  initial: FocusInput[];
  hasTheme: boolean;
  change: Change;
  submit: string;
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const [focuses, setFocuses] = useState(initial);
  const { saving, error, save } = useSave();
  async function go(e: FormEvent) {
    e.preventDefault();
    if (await save(() => change('PUT', `/api/weeks/${start}`, { focuses: filled(focuses) }))) onDone ? onDone() : window.scrollTo(0, 0);
  }
  return (
    <form onSubmit={go} className="flex flex-col gap-5">
      <FocusFields value={focuses} onChange={setFocuses} hasTheme={hasTheme} />
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving || !focuses[0]!.body.trim()}>
          {saving && <LoaderCircle className="animate-spin" />}
          {submit}
        </Button>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

export function WeekPage({ journal, today, change, onCheckIn }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [addingTheme, setAddingTheme] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const touching = useSave();

  const { themes, weeks, focuses, reminder } = journal;
  const start = weekStart(today);
  const next = addDays(start, 7);
  const last = addDays(start, -7);
  const week = weeks.find((w) => w.start === start);
  const nextWeek = weeks.find((w) => w.start === next);
  const lastOpen = !week && weeks.find((w) => w.start === last && !w.checkedInAt);
  const of = (s: string) => focuses.filter((f) => f.weekStart === s);
  const current = inPlay(themes, today);
  const headline = current.at(-1);
  // The shorter theme often leaves these to the longer one.
  const why = current.filter((t) => t.why).at(-1);
  const signs = current.filter((t) => t.signs.length).at(-1)?.signs;

  if (!themes.length && !weeks.length && !skipped) {
    return (
      <Container className="flex flex-col gap-6 py-8 sm:py-12">
        <div className="flex flex-col gap-2">
          <h2 className="text-3xl font-bold">Which way are you heading?</h2>
          <p className="text-muted-foreground text-lg">A theme is a direction, not a target. Pick one for a year, a quarter or a month. You can add the others later, or never.</p>
        </div>
        <ThemeForm themes={themes} today={today} change={change} onDone={() => window.scrollTo(0, 0)} cancel={{ label: 'Skip for now', onClick: () => setSkipped(true) }} />
      </Container>
    );
  }

  const away = weeks.length > 0 && !lastOpen && weeks.at(-1)!.start < last;
  const edited = editing ? of(editing) : [];
  // Friday on, checking in is the thing to do.
  const closing = [5, 6, 0].includes(dayOfWeek(today));

  return (
    <>
      <Hero themes={current} label={weekLabel(start)} />
      <Container wide className="grid gap-x-16 gap-y-10 py-8 sm:py-10 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="This week" className="flex min-w-0 flex-col gap-8">
          {week && !week.checkedInAt && (
            <>
              <FocusList focuses={of(start)} onTouch={(f) => void touching.save(() => change('PUT', `/api/focuses/${f.id}`, { touched: !f.touched }))} />
              {touching.error && <Alert variant="destructive">{touching.error}</Alert>}
              <div className="flex flex-wrap gap-2">
                <Button variant={closing ? 'default' : 'outline'} onClick={() => onCheckIn(start)}>Check in</Button>
                <Button variant="ghost" onClick={() => setEditing(start)}>
                  <Pencil /> Change this week
                </Button>
              </div>
            </>
          )}

          {week?.checkedInAt && (
            <>
              <div>
                <h3 className="flex items-center gap-2 text-xl font-semibold">
                  <Check className="text-primary size-5" aria-hidden /> You’ve checked in
                </h3>
                {week.win && <p className="mt-2 text-lg whitespace-pre-line break-words">{week.win}</p>}
              </div>
              {nextWeek ? (
                <div className="flex flex-col gap-4 border-t pt-6">
                  <h3 className="text-muted-foreground">Next week</h3>
                  <FocusList focuses={of(next)} />
                  <Button variant="ghost" className="-ml-3 self-start" onClick={() => setEditing(next)}>
                    <Pencil /> Change next week
                  </Button>
                </div>
              ) : (
                <p className="text-muted-foreground">Nothing’s set for next week. You can pick a focus on Monday.</p>
              )}
            </>
          )}

          {!week && (
            <>
              {lastOpen && (
                <div className="bg-secondary text-secondary-foreground flex flex-col gap-3 rounded-xl p-4 sm:p-6">
                  <p>
                    Last week was about <strong className="break-words">{of(last)[0]?.body}</strong>. Want to look back on it first?
                  </p>
                  <Button className="self-start" onClick={() => onCheckIn(last)}>Quick check-in</Button>
                </div>
              )}
              <div className="flex flex-col gap-5">
                <h3 className="text-2xl font-semibold">{lastOpen ? 'Or just start this week' : away ? 'Welcome back. What’s this week about?' : 'What’s this week about?'}</h3>
                <WeekForm start={start} initial={EMPTY} hasTheme={current.length > 0} change={change} submit="Start the week" />
              </div>
            </>
          )}
        </section>

        <aside className="flex min-w-0 flex-col gap-8 md:border-l md:pl-10">
          {headline ? (
            <>
              {why && (
                <section>
                  <h3 className="font-semibold">Why {why.name}</h3>
                  <p className="text-muted-foreground mt-1 whitespace-pre-line break-words">{why.why}</p>
                </section>
              )}
              {signs && (
                <section>
                  <h3 className="font-semibold">It’s working when</h3>
                  <ul className="text-muted-foreground mt-1 list-disc space-y-1 pl-5 break-words">
                    {signs.map((s) => <li key={s}>{s}</li>)}
                  </ul>
                </section>
              )}
              <Touched count={weeksTouched(headline, themes, focuses)} name={headline.name} />
            </>
          ) : (
            <section className="flex flex-col gap-3">
              <h3 className="font-semibold">No theme right now</h3>
              <p className="text-muted-foreground text-sm">That’s fine. Add one whenever you want a direction.</p>
              <Button variant="outline" className="self-start" onClick={() => setAddingTheme(true)}>Pick a theme</Button>
            </section>
          )}
          <Reminder reminder={reminder} change={change} />
        </aside>
      </Container>

      <ThemeDialog open={addingTheme} onClose={() => setAddingTheme(false)} themes={themes} today={today} change={change} />
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === next ? 'Change next week' : 'Change this week'}>
        {editing && (
          <WeekForm
            start={editing}
            initial={edited.length ? edited.map(({ id, body, plan, offTheme }) => ({ id, body, plan, offTheme })) : EMPTY}
            hasTheme={current.length > 0}
            change={change}
            submit="Save"
            onDone={() => setEditing(null)}
            onCancel={() => setEditing(null)}
          />
        )}
      </Dialog>
    </>
  );
}

/** Weeks that moved a theme along: only ever a count of what happened. */
export function Touched({ count, name, className }: { count: number; name: string; className?: string }) {
  if (!count) return null;
  return (
    <p className={cn('text-muted-foreground', className)}>
      <strong className="text-foreground">{count} {count === 1 ? 'week' : 'weeks'}</strong> touched {name}.
    </p>
  );
}
