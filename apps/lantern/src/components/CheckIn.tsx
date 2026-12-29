/**
 * The weekly check-in, a step at a time: a win first, then how each focus went, any theme
 * whose time is over, and the week after. Nothing is saved until the end.
 */
import { Alert, Button, Container, Input, Label, Textarea } from '@webecke/ui';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { addDays, daysDone, inPlay, openIn, periodLabel, periodOf, toWrapUp, weekLabel } from '../../shared/calendar';
import { MAX, type CheckInInput, type Decision, type Focus, type FocusInput, type Journal, type Outcome, type WrapInput } from '../../shared/types';
import { useSave, type Change } from '../journal';
import { Choice } from './Choice';
import { Patch, Scene } from './Scene';
import { EMPTY, filled, FocusFields } from './FocusFields';

const OUTCOMES = [
  { value: 'yes', label: 'Yes' },
  { value: 'some', label: 'Kind of' },
  { value: 'no', label: 'Not this week' },
] as const;
const DECISIONS = [
  { value: 'keep', label: 'Keep it' },
  { value: 'change', label: 'Change it' },
  { value: 'drop', label: 'Let it go' },
] as const;
const THEN = [
  { value: 'continue', label: 'Keep going' },
  { value: 'new', label: 'New theme' },
  { value: 'none', label: 'Go without' },
] as const;

type Step = 'win' | 'focuses' | 'themes' | 'next';
type Answer = { outcome: Outcome | null; decision: Decision };

/** What to offer again: anything they do repeatedly, and one-time things still to do. */
const carriedSteps = (f: Focus) => f.steps.filter((s) => s.times > 1 || !s.done.length).map(({ body, times }) => ({ body, times }));

export function CheckIn({ journal, start, today, change, onClose }: { journal: Journal; start: string; today: string; change: Change; onClose: () => void }) {
  const id = useId();
  const next = addDays(start, 7);
  // As they were when the check-in opened: saving it changes the journal underneath.
  const [focuses] = useState(() => journal.focuses.filter((f) => f.weekStart === start));
  const [due] = useState(() => toWrapUp(journal.themes, start));
  const [lastNote] = useState(() => journal.weeks.filter((w) => w.start < start && w.note).at(-1)?.note);
  const steps: Step[] = due.length ? ['win', 'focuses', 'themes', 'next'] : ['win', 'focuses', 'next'];

  const [step, setStep] = useState<Step>('win');
  const [win, setWin] = useState('');
  const [note, setNote] = useState('');
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => Object.fromEntries(focuses.map((f) => [f.id, { outcome: null, decision: 'keep' }])));
  const [wraps, setWraps] = useState<WrapInput[]>(() => due.map((t) => ({ id: t.id, learned: '', then: 'continue', name: '' })));
  const [plan, setPlan] = useState<FocusInput[]>(EMPTY);
  const { saving, error, save } = useSave();

  // Each step starts at the top, with its heading read out.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  const at = steps.indexOf(step);
  const answered = focuses.every((f) => answers[f.id]!.outcome);
  const named = wraps.every((w) => w.then !== 'new' || w.name!.trim());

  function answer(fid: string, patch: Partial<Answer>) {
    setAnswers((a) => ({ ...a, [fid]: { ...a[fid]!, ...patch } }));
  }
  const wrap = (wid: string, patch: Partial<WrapInput>) => setWraps((all) => all.map((w) => (w.id === wid ? { ...w, ...patch } : w)));

  async function submit(later = false) {
    const body: CheckInInput = {
      win,
      note,
      outcomes: focuses.map((f) => ({ id: f.id, outcome: answers[f.id]!.outcome!, decision: answers[f.id]!.decision })),
      wraps,
      next: later ? [] : filled(plan),
    };
    if (await save(() => change('POST', `/api/weeks/${start}/check-in`, body))) onClose();
  }

  function forward(e: FormEvent) {
    e.preventDefault();
    if (step === 'next') return void submit();
    if (step === 'focuses') {
      // What's kept or changed is already filled in for next week.
      const carried = focuses
        .filter((f) => answers[f.id]!.decision !== 'drop')
        .map((f) => ({ from: f.id, body: f.body, plan: f.plan, offTheme: f.offTheme, steps: carriedSteps(f), main: f.position === 0 }));
      const main = carried.find((f) => f.main);
      setPlan([main ?? { body: '' }, ...carried.filter((f) => !f.main)].map((f) => ({ ...f, main: undefined })));
    }
    setStep(steps[at + 1]!);
  }

  const title = { win: 'What went well?', focuses: 'How did it go?', themes: due.length === 1 ? 'A theme is wrapping up' : 'Your themes are wrapping up', next: 'What’s next week about?' }[step];
  const changing = focuses.filter((f) => answers[f.id]!.decision === 'change');

  return (
    <>
      <Scene today={today} />
      <Container className="relative -mt-6 pb-8 sm:-mt-10">
      <Patch>
      <form onSubmit={forward} className="flex flex-col gap-8">
        <div>
          <div className="mb-4 flex items-center justify-between gap-2">
            <Button type="button" variant="ghost" className="-ml-3" onClick={() => (at ? setStep(steps[at - 1]!) : onClose())}>
              <ArrowLeft /> {at ? 'Back' : 'Not now'}
            </Button>
            <p className="text-muted-foreground text-sm">Step {at + 1} of {steps.length}</p>
          </div>
          <p className="text-muted-foreground">{weekLabel(step === 'next' ? next : start)}</p>
          <h2 ref={heading} tabIndex={-1} className="text-3xl font-bold outline-none">{step === 'next' && next <= today ? 'What’s this week about?' : title}</h2>
        </div>

        {step === 'win' && (
          <>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-win`}>One good thing, big or small</Label>
              <Textarea id={`${id}-win`} value={win} maxLength={MAX.win} onChange={(e) => setWin(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-note`}>Anything else to remember? (optional)</Label>
              {lastNote && <p className="text-muted-foreground border-l-2 pl-3 text-sm whitespace-pre-line break-words">Last time you wrote: {lastNote}</p>}
              <Textarea id={`${id}-note`} value={note} maxLength={MAX.note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </>
        )}

        {step === 'focuses' &&
          focuses.map((f) => {
            const a = answers[f.id]!;
            const again = a.outcome === 'no' && f.passes > 0;
            return (
              <section key={f.id} className="flex flex-col gap-4 border-b pb-8 last-of-type:border-0 last-of-type:pb-0">
                <h3 className="text-xl font-semibold break-words">{f.body}</h3>
                {/* What they did, never what they didn't. */}
                {f.steps.some((s) => s.done.length) && (
                  <ul aria-label="What you did" className="-mt-2 flex flex-col gap-1">
                    {f.steps.filter((s) => s.done.length).map((s) => (
                      <li key={s.id} className="break-words">{s.body} <span className="text-muted-foreground">{daysDone(s.done)}</span></li>
                    ))}
                  </ul>
                )}
                <Choice
                  legend={`Did it happen? ${f.body}`}
                  hideLegend
                  options={OUTCOMES}
                  value={a.outcome}
                  onChange={(outcome) => answer(f.id, { outcome, ...(outcome === 'no' && f.passes > 0 && { decision: 'change' }) })}
                />
                {a.outcome && (
                  <>
                    {again && <p>This one hasn’t fit for a couple of weeks. Would a smaller version work, or is it time to let it go?</p>}
                    <Choice legend="And next week?" options={DECISIONS} value={a.decision} onChange={(decision) => answer(f.id, { decision })} />
                  </>
                )}
              </section>
            );
          })}

        {step === 'themes' &&
          due.map((t) => {
            const w = wraps.find((x) => x.id === t.id)!;
            const period = periodOf(t.level, next);
            const ready = openIn(journal.themes, period);
            return (
              <section key={t.id} className="flex flex-col gap-4 border-b pb-8 last-of-type:border-0 last-of-type:pb-0">
                <div>
                  <p className="text-muted-foreground text-sm">{periodLabel(t.period)}</p>
                  <h3 className="text-xl font-semibold break-words">{t.name}</h3>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`${id}-${t.id}`}>What did you learn? (optional)</Label>
                  <Textarea id={`${id}-${t.id}`} className="min-h-20" rows={2} value={w.learned} maxLength={MAX.learned} onChange={(e) => wrap(t.id, { learned: e.target.value })} />
                </div>
                {ready ? (
                  <p className="text-muted-foreground">Next up for {periodLabel(period)}: {ready.name}.</p>
                ) : (
                  <Choice legend={`For ${periodLabel(period)}`} options={THEN} value={w.then} onChange={(then) => wrap(t.id, { then })} />
                )}
                {w.then === 'new' && (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={`${id}-${t.id}-new`}>The new theme</Label>
                    <Input id={`${id}-${t.id}-new`} value={w.name} maxLength={MAX.name} autoComplete="off" onChange={(e) => wrap(t.id, { name: e.target.value })} />
                  </div>
                )}
              </section>
            );
          })}

        {step === 'next' && (
          <>
            {changing.length > 0 && <p className="text-muted-foreground">You wanted to change {changing.map((f) => `“${f.body}”`).join(' and ')}. Edit it here.</p>}
            <FocusFields value={plan} onChange={setPlan} hasTheme={inPlay(journal.themes, today).length > 0 || wraps.some((w) => w.then !== 'none')} />
          </>
        )}

        {error && <Alert variant="destructive">{error}</Alert>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" disabled={saving || (step === 'focuses' && !answered) || (step === 'themes' && !named) || (step === 'next' && !plan[0]!.body.trim())}>
            {saving && <LoaderCircle className="animate-spin" />}
            {step === 'next' ? 'Finish' : 'Continue'}
          </Button>
          {step === 'next' && (
            <Button type="button" size="lg" variant="ghost" disabled={saving} onClick={() => void submit(true)}>Decide later</Button>
          )}
        </div>
      </form>
      </Patch>
      </Container>
    </>
  );
}
