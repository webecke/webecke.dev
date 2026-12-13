/** Add a car, or rename and recolor one. The owner can delete it from here too. */
import { Button, Dialog, Input, Label } from '@webecke/ui';
import { Check, LoaderCircle, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { Car } from '../../shared/types';
import { CAR_COLORS, COLOR_NAMES, MAX_CAR_NAME } from '../../shared/validate';
import type { Vroom } from '../lib/useVroom';

export function CarDialog({ vroom, car, open, onClose, onSaved, onDeleted }: { vroom: Vroom; car?: Car; open: boolean; onClose: () => void; onSaved?: (car: Car) => void; onDeleted?: () => void }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CAR_COLORS[5]);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(car?.name ?? '');
    setColor(car?.color ?? CAR_COLORS[5]);
    setConfirmDelete(false);
    setError(null);
  }, [open, car]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy('save');
    setError(null);
    try {
      if (car) {
        await vroom.updateCar(car.id, { name, color });
        onClose();
      } else {
        onSaved?.(await vroom.addCar(name, color));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!car) return;
    setBusy('delete');
    setError(null);
    try {
      await vroom.deleteCar(car.id);
      onDeleted?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={car ? 'Edit car' : 'Add a car'} description={car ? undefined : 'Give it a name and a color. You can share it with people after.'}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="car-name">Name</Label>
          <Input id="car-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_CAR_NAME} placeholder="The Bean, Mom’s van…" autoComplete="off" enterKeyHint="done" required />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Color</legend>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-9">
            {CAR_COLORS.map((c) => (
              <label key={c} className="relative flex cursor-pointer justify-center">
                <input type="radio" name="car-color" value={c} checked={color === c} onChange={() => setColor(c)} className="peer sr-only" aria-label={COLOR_NAMES[c]} />
                <span
                  className="peer-focus-visible:ring-ring flex size-11 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-card peer-checked:ring-3 peer-checked:ring-foreground peer-focus-visible:ring-3"
                  style={{ backgroundColor: c }}
                >
                  {color === c && <Check className="size-5" aria-hidden />}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <Button type="submit" disabled={!name.trim() || busy !== null}>
          {busy === 'save' && <LoaderCircle className="animate-spin" />}
          {car ? 'Save' : 'Add car'}
        </Button>
        {car?.role === 'owner' &&
          (confirmDelete ? (
            <div className="border-destructive/40 flex flex-col gap-2 rounded-lg border p-3">
              <p className="text-sm">Delete {car.name} and every fill-up and repair on it, for everyone it’s shared with? This can’t be undone.</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="destructive" onClick={remove} disabled={busy !== null}>
                  {busy === 'delete' ? <LoaderCircle className="animate-spin" /> : <Trash2 />} Delete it
                </Button>
                <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>
                  Keep it
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="ghost" className="text-destructive self-center" onClick={() => setConfirmDelete(true)}>
              <Trash2 /> Delete this car
            </Button>
          ))}
      </form>
    </Dialog>
  );
}
