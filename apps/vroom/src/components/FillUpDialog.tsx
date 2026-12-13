/**
 * Log a fill-up, or fix one. It saves to the phone first, so it works with no signal.
 *
 * The gas station: the phone's location (GPS works offline) picks a station you've used
 * within 150 m. Somewhere new, you name it once, and Vroom knows it next time. A station
 * imported from a spreadsheet doesn't know where it is: picked here at the pump, it learns.
 */
import { Button, Checkbox, Dialog, Input, Label, NativeSelect } from '@webecke/ui';
import { LoaderCircle, LocateFixed, MapPin, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { isLocated, lastOdometer, stationHere, stationsByDistance } from '../../shared/stats';
import type { Car, FillUpInput, Station } from '../../shared/types';
import { MAX_STATION_NAME, parseDollars } from '../../shared/validate';
import { mi, perGallon, parseNumber, toLocalInput } from '../lib/format';
import { locate, type Here } from '../lib/location';
import type { Vroom } from '../lib/useVroom';

export interface FillUpDraft {
  id: string;
  body: FillUpInput;
}

type Where = { state: 'idle' } | { state: 'locating' } | { state: 'found'; here: Here } | { state: 'denied' } | { state: 'unavailable' };

const NONE = '';
const NEW = 'new';

function distance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1609.34).toFixed(1)} mi`;
}

export function FillUpDialog({ vroom, car, stations, draft, open, onClose, onSaved }: { vroom: Vroom; car: Car; stations: Station[]; draft: FillUpDraft | null; open: boolean; onClose: () => void; onSaved: (message: string) => void }) {
  const editing = !!draft && car.fillups.some((f) => f.id === draft.id);
  const [odometer, setOdometer] = useState('');
  const [gallons, setGallons] = useState('');
  const [cost, setCost] = useState('');
  const [when, setWhen] = useState('');
  const [choice, setChoice] = useState(NONE);
  const [newName, setNewName] = useState('');
  const [missed, setMissed] = useState(false);
  // Save where the phone is as the picked station's location, when it has none yet.
  const [placeIt, setPlaceIt] = useState(true);
  const [where, setWhere] = useState<Where>({ state: 'idle' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stations named offline but not yet sent are in `stations` too (withPending).
  const known = useMemo(() => {
    const all = new Map(stations.map((s) => [s.id, s]));
    if (draft?.body.station && !all.has(draft.body.station.id)) all.set(draft.body.station.id, draft.body.station);
    return [...all.values()];
  }, [stations, draft]);

  async function findMe(pickNearest: boolean) {
    setWhere({ state: 'locating' });
    const r = await locate();
    if (!r.ok) {
      setWhere({ state: r.reason });
      return;
    }
    setWhere({ state: 'found', here: r.here });
    if (pickNearest) {
      const at = stationHere(known, r.here);
      setChoice(at ? at.id : NEW);
    }
  }

  useEffect(() => {
    if (!open) return;
    const b = draft?.body;
    setOdometer(b ? String(b.odometer) : '');
    setGallons(b ? String(b.gallons) : '');
    setCost(b ? (b.costCents / 100).toFixed(2) : '');
    setWhen(toLocalInput(b?.at ?? new Date().toISOString()));
    setChoice(b?.station?.id ?? NONE);
    setNewName('');
    setMissed(b?.missedBefore ?? false);
    // At the pump for a new fill-up; maybe not when fixing an old one.
    setPlaceIt(!draft);
    setError(null);
    setWhere({ state: 'idle' });
    // A new fill-up: you're probably at the pump, so find the station.
    if (!draft) void findMe(true);
  }, [open]); // Only when it opens: a re-render mustn't reset what they typed.

  const here = where.state === 'found' ? where.here : null;
  const byName = (list: Station[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));
  // Nearest first when the phone knows where it is; stations that don't know where they are after, by name.
  const options = here
    ? [...stationsByDistance(known, here).map((x) => ({ station: x.station as Station, label: `${x.station.name} · ${distance(x.meters)}` })), ...byName(known.filter((s) => !isLocated(s))).map((station) => ({ station, label: station.name }))]
    : byName(known).map((station) => ({ station, label: station.name }));
  const picked = choice !== NONE && choice !== NEW ? (known.find((s) => s.id === choice) ?? null) : null;
  const unplaced = picked !== null && !isLocated(picked);

  const odo = parseNumber(odometer);
  const gal = parseNumber(gallons);
  const cents = parseDollars(cost);
  const before = lastOdometer({ fillups: car.fillups.filter((f) => f.id !== draft?.id), services: car.services });
  const odoLow = odo !== null && before !== null && odo < before && !editing;
  const needsName = choice === NEW && !newName.trim();
  const ready = odo !== null && gal !== null && gal > 0 && cents !== null && !!when && !needsName && !(choice === NEW && !here);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    let station: Station | null = null;
    if (choice === NEW && here) station = { id: crypto.randomUUID(), name: newName.trim().slice(0, MAX_STATION_NAME), lat: here.lat, lng: here.lng };
    else if (picked) station = unplaced && here && placeIt ? { ...picked, lat: here.lat, lng: here.lng } : picked;
    const body: FillUpInput = { carId: car.id, at: new Date(when).toISOString(), odometer: odo!, gallons: gal!, costCents: cents!, station, missedBefore: missed };
    vroom.saveFillUp(draft?.id ?? crypto.randomUUID(), body);
    onSaved(vroom.connection === 'online' ? 'Fill-up saved.' : 'Fill-up saved on this phone. It sends when you’re back online.');
    onClose();
  }

  async function remove() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      await vroom.deleteEntry('fillup', draft.id);
      onSaved('Fill-up deleted.');
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={editing ? 'Edit fill-up' : `Fill up ${car.name}`}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="f-station">Gas station</Label>
          <NativeSelect id="f-station" className="w-full" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value={NONE}>No station</option>
            {options.map((o) => (
              <option key={o.station.id} value={o.station.id}>
                {o.label}
              </option>
            ))}
            <option value={NEW}>New station here…</option>
          </NativeSelect>
          {where.state === 'locating' && (
            <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
              <LoaderCircle className="size-4 animate-spin" /> Finding where you are…
            </p>
          )}
          {where.state === 'found' && choice !== NEW && choice !== NONE && stationHere(known, where.here)?.id === choice && (
            <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
              <MapPin className="size-4" /> You’re here, so it’s picked for you.
            </p>
          )}
          {(where.state === 'denied' || where.state === 'unavailable') && (
            <p className="text-muted-foreground text-sm">
              {where.state === 'denied' ? 'Location is off for Vroom, so it can’t tell which station you’re at.' : 'Couldn’t find where you are.'}{' '}
              <button type="button" className="text-primary min-h-11 font-semibold underline-offset-4 hover:underline" onClick={() => findMe(true)}>
                Try again
              </button>
            </p>
          )}
          {unplaced &&
            (here ? (
              <Label className="min-h-11 text-base font-normal">
                <Checkbox checked={placeIt} onChange={(e) => setPlaceIt(e.target.checked)} />
                I’m at this station: save where it is, so Vroom knows it next time
              </Label>
            ) : (
              <div className="flex flex-col items-start gap-2">
                <p className="text-muted-foreground text-sm">Vroom doesn’t know where this station is yet. At the pump? Save where it is.</p>
                {where.state !== 'locating' && (
                  <Button type="button" variant="outline" size="sm" onClick={() => findMe(false)}>
                    <LocateFixed /> Use my location
                  </Button>
                )}
              </div>
            ))}
          {choice === NEW &&
            (here ? (
              <Input aria-label="New station's name" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={MAX_STATION_NAME} placeholder="Name it: Costco on State St…" autoComplete="off" enterKeyHint="next" />
            ) : (
              <div className="flex flex-col items-start gap-2">
                <p className="text-muted-foreground text-sm">A new station needs your location, so Vroom can find it next time.</p>
                {where.state !== 'locating' && (
                  <Button type="button" variant="outline" size="sm" onClick={() => findMe(false)}>
                    <LocateFixed /> Use my location
                  </Button>
                )}
              </div>
            ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="f-gallons">Gallons</Label>
            <Input id="f-gallons" inputMode="decimal" value={gallons} onChange={(e) => setGallons(e.target.value)} placeholder="11.42" autoComplete="off" enterKeyHint="next" required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="f-cost">Paid</Label>
            <div className="relative">
              <span className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" aria-hidden>
                $
              </span>
              <Input id="f-cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="38.50" autoComplete="off" enterKeyHint="next" className="pl-7" required />
            </div>
          </div>
        </div>
        {gal !== null && gal > 0 && cents !== null && <p className="text-muted-foreground -mt-2 text-sm">{perGallon(cents / 100 / gal)}</p>}

        <div className="flex flex-col gap-2">
          <Label htmlFor="f-odo">Odometer</Label>
          <Input id="f-odo" inputMode="decimal" value={odometer} onChange={(e) => setOdometer(e.target.value)} placeholder={before !== null ? `Last: ${mi(before)}` : 'Miles'} autoComplete="off" enterKeyHint="done" required />
          {odoLow && <p className="text-highlight-foreground bg-highlight rounded-md px-2 py-1 text-sm">That’s less than the last reading ({mi(before!)}). Double-check it?</p>}
          <Label className="min-h-11 text-base font-normal">
            <Checkbox checked={missed} onChange={(e) => setMissed(e.target.checked)} />
            I missed logging a fill-up before this one
          </Label>
          {missed && <p className="text-muted-foreground -mt-2 text-sm">MPG skips the miles before this one, since some of their gas wasn’t logged.</p>}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="f-when">When</Label>
          <Input id="f-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />
        </div>

        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={!ready || busy}>
          {editing ? 'Save changes' : 'Save fill-up'}
        </Button>
        {draft && (
          <Button type="button" variant="ghost" className="text-destructive self-center" onClick={remove} disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Trash2 />} Delete fill-up
          </Button>
        )}
      </form>
    </Dialog>
  );
}
