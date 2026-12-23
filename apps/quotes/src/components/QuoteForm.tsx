/** The fields of a quote, for pinning a new one and editing one. */
import { Alert, Button, Input, Label, Textarea } from '@webecke/ui';
import { LoaderCircle, Pin } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { COLOR_LABELS, MAX_QUOTE_LENGTH, MIN_SAID_ON, QUOTE_COLORS, type Quote, type QuoteColor, type QuoteInput } from '../../shared/quotes';
import { today } from '../dates';
import { pickPerson, type NamedPerson, type Picked } from '../people';
import { PeoplePicker } from './PeoplePicker';

/** With `editing`, starts from that quote. `onSave` throws to say what went wrong. */
export function QuoteForm({ people, editing, onSave }: { people: NamedPerson[]; editing?: Quote; onSave: (input: QuoteInput) => Promise<void> }) {
  const id = useId();
  const [quote, setQuote] = useState(editing?.quote ?? '');
  const [picked, setPicked] = useState<Picked[]>(() => (editing?.people ?? []).flatMap((p) => people.find((x) => x.id === p) ?? []).map(pickPerson));
  const [saidOn, setSaidOn] = useState(editing ? (editing.saidOn ?? '') : today);
  const [color, setColor] = useState<QuoteColor>(editing?.color ?? 'yellow');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave({ quote, speakers: picked.map((p) => p.speaker), color, saidOn: saidOn || null });
      if (!editing) {
        setQuote('');
        setPicked([]);
        setSaidOn(today());
        setColor('yellow');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-quote`}>Quote</Label>
        <Textarea id={`${id}-quote`} value={quote} maxLength={MAX_QUOTE_LENGTH} required rows={3} autoComplete="off" placeholder="What was said?" onChange={(e) => setQuote(e.target.value)} />
      </div>
      <PeoplePicker people={people} picked={picked} onChange={setPicked} />
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-date`}>When was it said?</Label>
        <Input id={`${id}-date`} type="date" className="appearance-none sm:w-52" value={saidOn} min={MIN_SAID_ON} max={today()} aria-describedby={`${id}-date-help`} onChange={(e) => setSaidOn(e.target.value)} />
        <p id={`${id}-date-help`} className="text-muted-foreground text-sm">
          Leave it empty if you don’t know.
        </p>
      </div>
      <fieldset>
        <legend className="mb-3 text-sm leading-snug font-medium">Note color</legend>
        <div className="flex flex-wrap gap-2">
          {QUOTE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className="color-swatch focus-visible:ring-ring/60 cursor-pointer focus-visible:ring-[3px] focus-visible:outline-none"
              data-color={c}
              aria-label={`${COLOR_LABELS[c]} sticky note`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </fieldset>
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        {quote.trim() && picked.length === 0 && <p className="text-muted-foreground text-sm">Pick or add who said it first.</p>}
        <Button type="submit" className="w-full sm:w-auto" disabled={!quote.trim() || picked.length === 0 || saving}>
          {saving ? <LoaderCircle className="animate-spin" /> : !editing && <Pin />}
          {saving ? 'Saving…' : editing ? 'Save' : 'Pin quote'}
        </Button>
      </div>
    </form>
  );
}
