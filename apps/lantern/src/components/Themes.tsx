/** Every theme, nested by the calendar, with the weeks that belong to each: the story so far. */
import { Alert, Badge, Button, Container, Dialog, Label, Textarea } from '@webecke/ui';
import { LoaderCircle, Pencil, Plus } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { addDays, moved, periodLabel, periodRange, stepsDone, themesOfWeek, weekLabel, weeksTouched } from '../../shared/calendar';
import { LEVELS, MAX, type Focus, type Journal, type Theme, type Week } from '../../shared/types';
import { useSave, type Change } from '../journal';
import { Patch, Scene } from './Scene';
import { ThemeDialog, ThemeForm } from './ThemeForm';
import { Touched } from './Week';

/** The nearest longer theme whose period holds this one's. */
function parentOf(t: Theme, themes: Theme[]): Theme | undefined {
  const { start, end } = periodRange(t.period);
  for (const level of LEVELS.slice(0, LEVELS.indexOf(t.level)).reverse()) {
    const around = themes.filter((p) => p.level === level && periodRange(p.period).start <= start && p.endsOn >= end);
    // Two in one period (the first was finished early): the one running when this began.
    const parent = around.filter((p) => p.startedOn <= t.startedOn).at(-1) ?? around[0];
    if (parent) return parent;
  }
  return undefined;
}

const LEVEL_SIZE = { year: 'text-3xl', quarter: 'text-2xl', month: 'text-xl' } as const;

export function ThemesPage({ at, journal, today, change }: { /** A theme's id, to open the page there. */ at?: string; journal: Journal; today: string; change: Change }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Theme | null>(null);
  const [finishing, setFinishing] = useState<Theme | null>(null);
  const { themes, focuses } = journal;

  useEffect(() => {
    if (at) document.getElementById(`theme-${at}`)?.scrollIntoView();
  }, [at]);

  // Weeks with something to tell. The others aren't gaps, so they aren't shown.
  const told = journal.weeks.filter((w) => w.win || w.note || focuses.some((f) => f.weekStart === w.start && moved(f)));
  const home = new Map(told.map((w) => [w.start, themesOfWeek(themes, w.start).at(-1)?.id]));
  const weeksOf = (id: string | undefined) => told.filter((w) => home.get(w.start) === id).reverse();

  const parents = new Map(themes.map((t) => [t.id, parentOf(t, themes)?.id]));
  const childrenOf = (id: string) => themes.filter((t) => parents.get(t.id) === id).reverse();
  const yearOf = (w: Week) => addDays(w.start, 3).slice(0, 4);
  const roots = themes.filter((t) => !parents.get(t.id)).reverse();
  const loose = weeksOf(undefined);
  const years = [...new Set([...roots.map((t) => t.period.slice(0, 4)), ...loose.map(yearOf)])].sort().reverse();

  const block = (t: Theme) => (
    <section key={t.id} id={`theme-${t.id}`} className="flex scroll-mt-36 sm:scroll-mt-24 flex-col gap-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
            {periodLabel(t.period)}
            {t.closedOn && t.closedOn <= today ? <Badge variant="outline">Finished</Badge> : t.startedOn > today ? <Badge variant="secondary">Up next</Badge> : null}
          </p>
          <h3 className={`font-bold break-words ${LEVEL_SIZE[t.level]}`}>{t.name}</h3>
        </div>
        <Button variant="ghost" size="icon" aria-label={`Change ${t.name}`} onClick={() => setEditing(t)}>
          <Pencil />
        </Button>
      </div>
      {t.why && <p className="text-muted-foreground max-w-2xl whitespace-pre-line break-words">{t.why}</p>}
      {t.signs.length > 0 && (
        <ul className="text-muted-foreground max-w-2xl list-disc space-y-1 pl-5 break-words">
          {t.signs.map((s) => <li key={s}>{s}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-2">
        <Touched count={weeksTouched(t, themes, focuses)} name="this theme" />
        {!t.closedOn && t.startedOn <= today && (
          <Button variant="ghost" className="text-muted-foreground px-1 underline underline-offset-4" aria-label={`Finish ${t.name}`} onClick={() => setFinishing(t)}>Finish it</Button>
        )}
      </div>
      {t.learned && (
        <p className="max-w-2xl whitespace-pre-line break-words">
          <strong>What you learned:</strong> {t.learned}
        </p>
      )}
      <Weeks weeks={weeksOf(t.id)} focuses={focuses} />
      {childrenOf(t.id).length > 0 && <div className="mt-2 flex flex-col gap-10 border-l-2 pl-4 sm:pl-8">{childrenOf(t.id).map(block)}</div>}
    </section>
  );

  return (
    <>
    <Scene today={today} lights={told.length} wide>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-4xl font-bold sm:text-5xl">Themes</h2>
        <Button className="bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90" onClick={() => setAdding(true)}>
          <Plus /> New theme
        </Button>
      </div>
    </Scene>
    <Container wide className="relative -mt-6 flex flex-col gap-8 pb-8 sm:-mt-10">
      {years.length === 0 && (
        <Patch>
          <p className="text-lg">Your themes will collect here, with the wins from each week.</p>
        </Patch>
      )}
      {years.map((y) => (
        <Patch key={y} className="flex flex-col gap-10">
          {roots.filter((t) => t.period.startsWith(y)).map(block)}
          {loose.some((w) => yearOf(w) === y) && (
            <section className="flex flex-col gap-4">
              <h3 className="text-xl font-semibold">Weeks without a theme, {y}</h3>
              <Weeks weeks={loose.filter((w) => yearOf(w) === y)} focuses={focuses} />
            </section>
          )}
        </Patch>
      ))}
      <ThemeDialog open={adding} onClose={() => setAdding(false)} themes={themes} today={today} change={change} />
      <Dialog open={!!editing} onClose={() => setEditing(null)} title="Change this theme">
        {editing && <EditTheme key={editing.id} theme={editing} journal={journal} today={today} change={change} onClose={() => setEditing(null)} />}
      </Dialog>
      <Dialog open={!!finishing} onClose={() => setFinishing(null)} title={finishing ? `Finish ${finishing.name}` : ''}>
        {finishing && <FinishTheme key={finishing.id} theme={finishing} journal={journal} change={change} onClose={() => setFinishing(null)} />}
      </Dialog>
    </Container>
    </>
  );
}

function Weeks({ weeks, focuses }: { weeks: Week[]; focuses: Focus[] }) {
  if (!weeks.length) return null;
  return (
    <ul className="grid gap-x-10 gap-y-6 md:grid-cols-2">
      {weeks.map((w) => {
        const did = focuses.filter((f) => f.weekStart === w.start && moved(f));
        return (
          <li key={w.start} className="min-w-0 border-t pt-3">
            <p className="text-muted-foreground text-sm">{weekLabel(w.start)}</p>
            {w.win && <p className="font-heading mt-1 text-lg whitespace-pre-line break-words">{w.win}</p>}
            {did.length > 0 && <p className="text-muted-foreground mt-1 break-words">{did.map((f) => (stepsDone(f) ? `${f.body}: ${stepsDone(f)}` : f.body)).join(' · ')}</p>}
            {w.note && <p className="text-muted-foreground mt-1 text-sm whitespace-pre-line break-words">{w.note}</p>}
          </li>
        );
      })}
    </ul>
  );
}

function FinishTheme({ theme, journal, change, onClose }: { theme: Theme; journal: Journal; change: Change; onClose: () => void }) {
  const id = useId();
  const [learned, setLearned] = useState('');
  const { saving, error, save } = useSave();
  const wins = journal.weeks.filter((w) => w.win && themesOfWeek(journal.themes, w.start).some((t) => t.id === theme.id));
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await save(() => change('POST', `/api/themes/${theme.id}/finish`, { learned }))) onClose();
      }}
    >
      {wins.length > 0 && (
        <div>
          <h3 className="mb-2 font-semibold">Your wins along the way</h3>
          <ul className="list-disc space-y-1 pl-5 break-words">{wins.map((w) => <li key={w.start}>{w.win}</li>)}</ul>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>What did you learn? (optional)</Label>
        <Textarea id={id} value={learned} maxLength={MAX.learned} onChange={(e) => setLearned(e.target.value)} />
      </div>
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>{saving && <LoaderCircle className="animate-spin" />} Finish theme</Button>
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </form>
  );
}

/** The theme's fields, plus deleting it. Its weeks stay: they were never tied to it. */
function EditTheme({ theme, journal, today, change, onClose }: { theme: Theme; journal: Journal; today: string; change: Change; onClose: () => void }) {
  const [sure, setSure] = useState(false);
  const { saving, error, save } = useSave();
  return (
    <div className="flex flex-col gap-6">
      <ThemeForm theme={theme} themes={journal.themes} today={today} change={change} onDone={onClose} cancel={{ label: 'Cancel', onClick: onClose }} />
      <div className="flex flex-col gap-3 border-t pt-4">
        {sure ? (
          <>
            <p>Delete this theme? Your weeks and wins stay.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={saving} onClick={async () => (await save(() => change('DELETE', `/api/themes/${theme.id}`))) && onClose()}>Delete theme</Button>
              <Button variant="ghost" onClick={() => setSure(false)}>Keep it</Button>
            </div>
          </>
        ) : (
          <Button variant="ghost" className="text-destructive -ml-3 self-start" onClick={() => setSure(true)}>Delete this theme</Button>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
      </div>
    </div>
  );
}
