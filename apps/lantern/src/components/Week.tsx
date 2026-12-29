/** The front page: the year's theme, the shorter ones inside it, this week's focuses, and whichever way into the week fits. */
import { Alert, Button, cn, Container, Dialog } from '@webecke/ui';
import { ArrowRight, Check, LoaderCircle, Pencil } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { addDays, dayOfWeek, daysDone, inPlay, periodLabel, weekLabel, weekStart, weeksTouched } from '../../shared/calendar';
import type { Focus, FocusInput, Journal, Step } from '../../shared/types';
import { useSave, type Change } from '../journal';
import { ReadButton } from './Anchors';
import { EMPTY, filled, FocusFields } from './FocusFields';
import { Patch, Scene } from './Scene';
import { Reminder } from './Reminder';
import { ThemeDialog, ThemeForm } from './ThemeForm';

interface Props {
  journal: Journal;
  today: string;
  change: Change;
  /** Opens the check-in for a week. */
  onCheckIn: (start: string) => void;
  /** Opens today's anchors. */
  onRead: () => void;
  /** Opens Themes, at one of them if it was tapped. */
  onThemes: (id?: string) => void;
}

/** A circle for each time planned. Tapping an empty one fills the next; a filled one takes back the latest. */
function Steps({ steps, onDone }: { steps: Step[]; onDone?: (s: Step, done: number) => void }) {
  return (
    <ul className="flex flex-col gap-2">
      {steps.map((s) => (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-3">
          <span className="min-w-0 py-2 text-lg break-words">
            {s.body}
            {!onDone && s.times > 1 && <span className="text-muted-foreground"> ×{s.times}</span>}
            {s.done.length > 0 && <span className="text-muted-foreground ml-2 text-base">{daysDone(s.done)}</span>}
          </span>
          {onDone && (
            <span className="-mr-2 ml-auto flex flex-wrap justify-end">
              {Array.from({ length: Math.max(s.times, s.done.length) }, (_, i) => {
                const did = i < s.done.length;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={did}
                    aria-label={s.times > 1 ? `${s.body}, time ${i + 1}` : s.body}
                    onClick={() => onDone(s, s.done.length + (did ? -1 : 1))}
                    className="group focus-visible:ring-ring/60 grid size-11 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-[3px]"
                  >
                    <span className={cn('grid size-8 place-items-center rounded-full border-2 transition-colors', did ? 'border-primary bg-primary text-primary-foreground' : 'border-input group-hover:border-primary')}>
                      {did && <Check className="size-5" aria-hidden />}
                    </span>
                  </button>
                );
              })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function FocusList({ focuses, onTouch, onStep }: { focuses: Focus[]; onTouch?: (f: Focus) => void; onStep?: (s: Step, done: number) => void }) {
  const tap = (f: Focus) =>
    onTouch && f.steps.length === 0 && (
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
            <p className="font-heading text-3xl leading-tight font-bold break-words sm:text-4xl">{main.body}</p>
            {main.plan && <p className="text-muted-foreground mt-2 text-lg break-words">{main.plan}</p>}
          </div>
          {main.steps.length > 0 && <Steps steps={main.steps} onDone={onStep} />}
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

export function WeekPage({ journal, today, change, onCheckIn, onRead, onThemes }: Props) {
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
  // The year's, or the longest there is; the shorter ones are what it means for now.
  const [headline, ...shorter] = current;
  const lights = headline ? weeksTouched(headline, themes, focuses) : 0;
  const why = current.find((t) => t.why);
  const signs = current.find((t) => t.signs.length)?.signs;

  if (!themes.length && !weeks.length && !skipped) {
    return (
      <>
        <Scene today={today}>
          <h2 className="text-3xl font-bold text-balance sm:text-5xl">Which way are you heading?</h2>
          <ReadButton journal={journal} today={today} onRead={onRead} className="mt-4" />
        </Scene>
        <Container className="relative -mt-6 pb-8 sm:-mt-10">
          <Patch className="flex flex-col gap-7">
            <p className="text-lg">A theme is a direction, not a target. Pick one for a year, a quarter or a month. You can add the others later, or never.</p>
            <ThemeForm themes={themes} today={today} change={change} onDone={() => window.scrollTo(0, 0)} cancel={{ label: 'Skip for now', onClick: () => setSkipped(true) }} />
          </Patch>
        </Container>
      </>
    );
  }

  const away = weeks.length > 0 && !lastOpen && weeks.at(-1)!.start < last;
  const edited = editing ? of(editing) : [];
  // Friday on, checking in is the thing to do.
  const closing = [5, 6, 0].includes(dayOfWeek(today));

  return (
    <>
      <Scene today={today} lights={lights} wide>
        {headline && <p className="mb-1 text-lg opacity-85">{periodLabel(headline.period)}</p>}
        <h2 className="text-4xl font-bold text-balance break-words sm:text-6xl">{headline?.name ?? 'This week'}</h2>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          <ReadButton journal={journal} today={today} onRead={onRead} />
          {themes.length > 0 && (
            <Button variant="ghost" className="border border-current/40 text-current hover:bg-white/15 hover:text-current" onClick={() => onThemes()}>
              All themes
            </Button>
          )}
        </div>
      </Scene>
      <Container wide className="relative -mt-6 grid items-start gap-x-12 gap-y-10 pb-8 sm:-mt-10 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="This week">
          <Patch className="flex flex-col gap-8">
          {shorter.length > 0 && (
            <ul aria-label="Themes for now" className="-mt-2 border-b pb-4">
              {shorter.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => onThemes(t.id)}
                    className="hover:bg-accent focus-visible:ring-ring/60 -mx-2 flex min-h-11 w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left outline-none focus-visible:ring-[3px]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="text-muted-foreground block text-sm">{periodLabel(t.period)}</span>
                      <span className="font-heading block text-xl font-bold break-words">{t.name}</span>
                    </span>
                    <ArrowRight className="text-muted-foreground size-5 shrink-0" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-muted-foreground -mb-5">{headline ? 'This week, ' : ''}{weekLabel(start)}</p>
          {week && !week.checkedInAt && (
            <>
              <FocusList
                focuses={of(start)}
                onTouch={(f) => void touching.save(() => change('PUT', `/api/focuses/${f.id}`, { touched: !f.touched }))}
                onStep={(s, done) => {
                  if (!touching.saving) void touching.save(() => change('PUT', `/api/steps/${s.id}`, { done }));
                }}
              />
              {touching.error && <Alert variant="destructive">{touching.error}</Alert>}
              <div className="flex flex-wrap gap-2">
                <Button variant={closing ? 'default' : 'outline'} onClick={() => onCheckIn(start)}>Check in</Button>
                <Button variant="ghost" className="px-2 has-[>svg]:px-2" onClick={() => setEditing(start)}>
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
                {week.win && <p className="font-heading mt-2 text-xl whitespace-pre-line break-words">{week.win}</p>}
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
                <div className="bg-secondary text-secondary-foreground flex flex-col gap-3 rounded-lg p-4 sm:p-6">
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
          </Patch>
        </section>

        <aside className="flex min-w-0 flex-col gap-8 px-2 md:pt-20">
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
              <Touched count={lights} name={headline.name}>Each one lights a lantern.</Touched>
              {headline.level !== 'year' && (
                <Button variant="outline" className="self-start" onClick={() => setAddingTheme(true)}>Pick a theme for the year</Button>
              )}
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
            initial={edited.length ? edited.map(({ id, body, plan, offTheme, steps }) => ({ id, body, plan, offTheme, steps: steps.map((s) => ({ id: s.id, body: s.body, times: s.times })) })) : EMPTY}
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
export function Touched({ count, name, children }: { count: number; name: string; children?: ReactNode }) {
  if (!count) return null;
  return (
    <p className="text-muted-foreground">
      <strong className="text-foreground">{count} {count === 1 ? 'week' : 'weeks'}</strong> touched {name}. {children}
    </p>
  );
}
