/** Setting up a theme, or changing one. The same fields sit on the first-run page and in a dialog. */
import { Alert, Button, Dialog, Input, Label, NativeSelect, Textarea } from '@webecke/ui';
import { LoaderCircle } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { addDays, nextPeriod, openIn, periodLabel, periodOf, periodRange } from '../../shared/calendar';
import { LEVELS, MAX, type Level, type Theme } from '../../shared/types';
import { useSave, type Change } from '../journal';
import { Choice } from './Choice';

const LEVEL_NAMES: Record<Level, string> = { year: 'Year', quarter: 'Quarter', month: 'Month' };
const EXAMPLES: Record<Level, string> = { year: 'Year of Health', quarter: 'Build the base', month: 'Sleep first' };
/** This close to the end of a period, offer the next one first. */
const NEARLY_OVER: Record<Level, number> = { year: 21, quarter: 14, month: 5 };

/** This period and the next, without any that already has a theme. */
function periods(level: Level, today: string, themes: Theme[]) {
  return [periodOf(level, today), nextPeriod(level, today)].filter((p) => !openIn(themes, p));
}
function firstPeriod(level: Level, today: string, themes: Theme[]) {
  const free = periods(level, today, themes);
  const soon = periodRange(periodOf(level, today)).end <= addDays(today, NEARLY_OVER[level]);
  return (soon ? free.at(-1) : free[0]) ?? '';
}

export function ThemeForm({ theme, themes, today, change, onDone, cancel }: {
  /** The one to change; leave out for a new one. */
  theme?: Theme;
  themes: Theme[];
  today: string;
  change: Change;
  onDone: () => void;
  cancel: { label: string; onClick: () => void };
}) {
  const id = useId();
  const [level, setLevel] = useState<Level>(theme?.level ?? LEVELS.find((l) => periods(l, today, themes).length === 2) ?? 'year');
  const [period, setPeriod] = useState(theme?.period ?? firstPeriod(level, today, themes));
  const [name, setName] = useState(theme?.name ?? '');
  const [why, setWhy] = useState(theme?.why ?? '');
  const [signs, setSigns] = useState<string[]>([...(theme?.signs ?? []), '', '', ''].slice(0, MAX.signs));
  const { saving, error, save } = useSave();
  const free = periods(level, today, themes);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = { name, why, signs: level === 'month' ? [] : signs.filter((s) => s.trim()) };
    if (await save(() => (theme ? change('PUT', `/api/themes/${theme.id}`, body) : change('POST', '/api/themes', { ...body, level, period })))) onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {!theme && (
        <>
          <Choice
            legend="How long?"
            options={LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }))}
            value={level}
            onChange={(l) => {
              setLevel(l);
              setPeriod(firstPeriod(l, today, themes));
            }}
          />
          {free.length > 0 ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-when`}>When?</Label>
              <NativeSelect id={`${id}-when`} className="self-start" value={period} onChange={(e) => setPeriod(e.target.value)}>
                {free.map((p) => (
                  <option key={p} value={p}>{periodLabel(p)}</option>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <p className="text-muted-foreground">You already have a theme for this {level} and the next.</p>
          )}
        </>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-name`}>Name</Label>
        <Input id={`${id}-name`} required value={name} maxLength={MAX.name} autoComplete="off" placeholder={EXAMPLES[level]} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-why`}>{level === 'month' ? 'What’s it about? (optional)' : 'Why do you want this? (optional)'}</Label>
        <Textarea id={`${id}-why`} rows={2} className="min-h-20" value={why} maxLength={MAX.why} onChange={(e) => setWhy(e.target.value)} />
      </div>
      {level !== 'month' && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">How will you know it’s working? (optional)</legend>
          {signs.map((s, i) => (
            <Input
              key={i}
              aria-label={`Sign ${i + 1}`}
              value={s}
              maxLength={MAX.sign}
              autoComplete="off"
              placeholder={['I wake up rested', 'Stairs feel easy', ''][i]}
              onChange={(e) => setSigns(signs.map((x, n) => (n === i ? e.target.value : x)))}
            />
          ))}
        </fieldset>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving || !name.trim() || (!theme && !period)}>
          {saving && <LoaderCircle className="animate-spin" />}
          {theme ? 'Save changes' : 'Set theme'}
        </Button>
        <Button type="button" variant="ghost" onClick={cancel.onClick}>{cancel.label}</Button>
      </div>
    </form>
  );
}

export function ThemeDialog({ open, onClose, ...props }: { open: boolean; onClose: () => void; theme?: Theme; themes: Theme[]; today: string; change: Change }) {
  return (
    <Dialog open={open} onClose={onClose} title={props.theme ? 'Change this theme' : 'New theme'}>
      {/* Mounted only while open, so each time starts fresh. */}
      {open && <ThemeForm {...props} onDone={onClose} cancel={{ label: 'Cancel', onClick: onClose }} />}
    </Dialog>
  );
}
