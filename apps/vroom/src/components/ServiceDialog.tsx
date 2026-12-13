/** Log maintenance (oil, tires, a rotation, anything else), or fix one. Saves to the phone first, like fill-ups. */
import { Button, Dialog, Input, Label, Textarea } from '@webecke/ui';
import { LoaderCircle, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { lastOdometer } from '../../shared/stats';
import type { Car, ServiceInput, ServiceKind } from '../../shared/types';
import { MAX_NOTES, SERVICE_KINDS, SERVICE_LABELS, parseDollars } from '../../shared/validate';
import { fromDateInput, mi, parseNumber, toDateInput } from '../lib/format';
import type { Vroom } from '../lib/useVroom';

export interface ServiceDraft {
  id: string;
  body: ServiceInput;
}

export function ServiceDialog({ vroom, car, draft, preset, open, onClose, onSaved }: { vroom: Vroom; car: Car; draft: ServiceDraft | null; preset?: ServiceKind; open: boolean; onClose: () => void; onSaved: (message: string) => void }) {
  const editing = !!draft && car.services.some((s) => s.id === draft.id);
  const [kind, setKind] = useState<ServiceKind>('oil');
  const [date, setDate] = useState('');
  const [odometer, setOdometer] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const b = draft?.body;
    setKind(b?.kind ?? preset ?? 'oil');
    setDate(toDateInput(b?.at ?? new Date().toISOString()));
    setOdometer(b?.odometer != null ? String(b.odometer) : '');
    setCost(b?.costCents != null ? (b.costCents / 100).toFixed(2) : '');
    setNotes(b?.notes ?? '');
    setError(null);
  }, [open]); // Only when it opens: a re-render mustn't reset what they typed.

  const before = lastOdometer({ fillups: car.fillups, services: car.services.filter((s) => s.id !== draft?.id) });
  const odo = odometer.trim() ? parseNumber(odometer) : null;
  const cents = cost.trim() ? parseDollars(cost) : null;
  const odoBad = !!odometer.trim() && odo === null;
  const costBad = !!cost.trim() && cents === null;
  const ready = !!date && !odoBad && !costBad && (kind !== 'other' || !!notes.trim());

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    vroom.saveService(draft?.id ?? crypto.randomUUID(), { carId: car.id, kind, at: fromDateInput(date), odometer: odo, costCents: cents, notes: notes.trim() });
    onSaved(vroom.connection === 'online' ? `${SERVICE_LABELS[kind]} saved.` : `${SERVICE_LABELS[kind]} saved on this phone. It sends when you’re back online.`);
    onClose();
  }

  async function remove() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      await vroom.deleteEntry('service', draft.id);
      onSaved('Deleted.');
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={editing ? 'Edit maintenance' : 'Log maintenance'}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">What was done</legend>
          <div className="grid grid-cols-2 gap-2">
            {SERVICE_KINDS.map((k) => (
              <label key={k} className="relative">
                <input type="radio" name="s-kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="peer sr-only" />
                <span className="border-input bg-card shadow-card peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-ring/40 flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-2 text-center text-base font-semibold peer-focus-visible:ring-3">
                  {SERVICE_LABELS[k].replace(' maintenance', '')}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-2">
          <Label htmlFor="s-notes">{kind === 'other' ? 'What was it?' : 'Notes (optional)'}</Label>
          <Textarea id="s-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={MAX_NOTES} rows={2} placeholder={kind === 'other' ? 'New wipers, brake pads…' : kind === 'oil' ? '5W-30 synthetic, Jiffy Lube…' : kind === 'tires' ? 'Brand, size, which ones…' : ''} required={kind === 'other'} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="s-odo">Odometer</Label>
            <Input id="s-odo" inputMode="decimal" value={odometer} onChange={(e) => setOdometer(e.target.value)} placeholder={before !== null ? mi(before) : 'Miles'} aria-invalid={odoBad || undefined} autoComplete="off" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="s-cost">Cost</Label>
            <div className="relative">
              <span className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" aria-hidden>
                $
              </span>
              <Input id="s-cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" aria-invalid={costBad || undefined} autoComplete="off" className="pl-7" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="s-date">Date</Label>
          <Input id="s-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>

        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={!ready || busy}>
          {editing ? 'Save changes' : 'Save'}
        </Button>
        {draft && (
          <Button type="button" variant="ghost" className="text-destructive self-center" onClick={remove} disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Trash2 />} Delete
          </Button>
        )}
      </form>
    </Dialog>
  );
}
