/**
 * The fields of a quote, for pinning a new one and editing one. A quote starts as one
 * part (what was said, and who said it); more can be added for a back-and-forth.
 */
import { Alert, Button, Input, Label, Textarea } from '@webecke/ui';
import { LoaderCircle, MessageCirclePlus, Pin, X } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { COLOR_LABELS, MAX_PARTS, MAX_QUOTE_LENGTH, MIN_SAID_ON, QUOTE_COLORS, type Quote, type QuoteColor, type QuoteInput } from '../../shared/quotes';
import { today } from '../dates';
import { pickPerson, type NamedPerson, type Picked } from '../people';
import { PersonPicker } from './PeoplePicker';

interface PartDraft {
  key: string;
  text: string;
  picked: Picked | null;
  /** Added just now, so typing goes there. */
  added?: boolean;
}

const emptyPart = (): PartDraft => ({ key: crypto.randomUUID(), text: '', picked: null });

/** With `editing`, starts from that quote. `onSave` throws to say what went wrong. */
export function QuoteForm({ people, editing, onSave }: { people: NamedPerson[]; editing?: Quote; onSave: (input: QuoteInput) => Promise<void> }) {
  const id = useId();
  const [parts, setParts] = useState<PartDraft[]>(() =>
    editing
      ? editing.parts.map((part) => {
          const person = people.find((p) => p.id === part.person);
          return { ...emptyPart(), text: part.text, picked: person ? pickPerson(person) : null };
        })
      : [emptyPart()],
  );
  const [saidOn, setSaidOn] = useState(editing ? (editing.saidOn ?? '') : today);
  const [color, setColor] = useState<QuoteColor>(editing?.color ?? 'yellow');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = parts.every((p) => p.text.trim() && p.picked);
  const update = (key: string, change: Partial<PartDraft>) => setParts((all) => all.map((p) => (p.key === key ? { ...p, ...change } : p)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave({ parts: parts.map((p) => ({ text: p.text, speaker: p.picked!.speaker })), color, saidOn: saidOn || null });
      if (!editing) {
        setParts([emptyPart()]);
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
      {parts.map((part, i) => {
        const several = parts.length > 1;
        return (
          <div key={part.key} role={several ? 'group' : undefined} aria-label={several ? `Part ${i + 1}` : undefined} className={several ? 'flex flex-col gap-4 rounded-lg border p-3' : 'flex flex-col gap-4'}>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor={`${id}-${part.key}`}>{several ? `Part ${i + 1}` : 'Quote'}</Label>
                {several && (
                  <Button type="button" variant="ghost" size="icon" className="-my-2" aria-label={`Remove part ${i + 1}`} onClick={() => setParts(parts.filter((p) => p.key !== part.key))}>
                    <X />
                  </Button>
                )}
              </div>
              <Textarea
                id={`${id}-${part.key}`}
                autoFocus={part.added}
                value={part.text}
                maxLength={MAX_QUOTE_LENGTH}
                required
                rows={several ? 2 : 3}
                className={several ? 'min-h-16' : undefined}
                autoComplete="off"
                placeholder={i === 0 ? 'What was said?' : 'Then what was said?'}
                onChange={(e) => update(part.key, { text: e.target.value })}
              />
            </div>
            <PersonPicker people={people} picked={part.picked} onChange={(picked) => update(part.key, { picked })} />
          </div>
        );
      })}
      {parts.length < MAX_PARTS && (
        <Button type="button" variant="outline" className="self-start" onClick={() => setParts([...parts, { ...emptyPart(), added: true }])}>
          <MessageCirclePlus /> Add a reply
        </Button>
      )}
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
        {!ready && parts.some((p) => p.text.trim()) && <p className="text-muted-foreground text-sm">{parts.length > 1 ? 'Every part needs words and who said it.' : 'Pick or add who said it first.'}</p>}
        <Button type="submit" className="w-full sm:w-auto" disabled={!ready || saving}>
          {saving ? <LoaderCircle className="animate-spin" /> : !editing && <Pin />}
          {saving ? 'Saving…' : editing ? 'Save' : 'Pin quote'}
        </Button>
      </div>
    </form>
  );
}
