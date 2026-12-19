/** One car: its numbers, a big Fill up button, and its fill-up and maintenance history. */
import { usePeople } from '@webecke/sdk/react';
import { Badge, Button, Card } from '@webecke/ui';
import { ArrowLeft, CloudUpload, Droplet, FileUp, Fuel, MapPin, Pencil, Users, Wrench } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { averageMpg, lastOdometer, mpgById, pricePerGallon, spentSince } from '../../shared/stats';
import type { Car, FillUp, Service, ServiceKind, Station } from '../../shared/types';
import { SERVICE_LABELS } from '../../shared/validate';
import { day, dayAndTime, dollars, gal, mi, mpg, perGallon } from '../lib/format';
import type { Vroom } from '../lib/useVroom';
import { CarBadge } from './CarIcon';
import { CarDialog } from './CarDialog';
import { FillUpDialog, type FillUpDraft } from './FillUpDialog';
import { ImportDialog } from './ImportDialog';
import { LocationsDialog } from './LocationsDialog';
import { PeopleDialog } from './PeopleDialog';
import { ReminderSchedule, ReminderWarnings, RemindersDialog } from './Reminders';
import { ServiceDialog, type ServiceDraft } from './ServiceDialog';

export type Open = { kind: 'fillup'; draft: FillUpDraft | null } | { kind: 'service'; draft: ServiceDraft | null; preset?: ServiceKind } | { kind: 'edit' } | { kind: 'people' } | { kind: 'reminders' } | { kind: 'import' } | { kind: 'locations' } | null;

export function CarPage({ vroom, car, stations, open, setOpen, onBack, toast }: { vroom: Vroom; car: Car; stations: Station[]; open: Open; setOpen: (o: Open) => void; onBack: () => void; toast: (m: string) => void }) {
  const [tab, setTab] = useState<'fillups' | 'services'>('fillups');
  const shared = car.members.length > 1;
  const { people } = usePeople(shared ? car.members.map((m) => m.userId) : []);
  const who = (id: string) => (id === vroom.me?.id ? 'You' : (people[id]?.name.split(' ')[0] ?? 'Someone'));
  const stationName = useMemo(() => new Map(stations.map((s) => [s.id, s.name])), [stations]);
  const mpgs = useMemo(() => mpgById(car.fillups), [car.fillups]);

  const avg = averageMpg(car.fillups);
  const odo = lastOdometer(car);
  const lastFill = car.fillups[0];
  const yearStart = new Date(new Date().getFullYear(), 0, 1).toISOString();
  const close = () => setOpen(null);

  const editFillUp = (f: FillUp) => {
    const s = f.stationId ? stations.find((x) => x.id === f.stationId) : undefined;
    setOpen({ kind: 'fillup', draft: { id: f.id, body: { carId: f.carId, at: f.at, odometer: f.odometer, gallons: f.gallons, costCents: f.costCents, station: s ?? null, missedBefore: f.missedBefore } } });
  };
  const editService = (s: Service) => setOpen({ kind: 'service', draft: { id: s.id, body: { carId: s.carId, kind: s.kind, at: s.at, odometer: s.odometer, costCents: s.costCents, notes: s.notes } } });

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="-ml-2" aria-label="All cars" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <CarBadge color={car.color} className="size-11" />
        <h2 className="min-w-0 flex-1 truncate text-2xl font-bold">{car.name}</h2>
        <Button variant="ghost" size="icon" aria-label={shared ? `Shared with ${car.members.length - 1} ${car.members.length === 2 ? 'person' : 'people'}` : 'Share this car'} onClick={() => setOpen({ kind: 'people' })}>
          <Users />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Edit car" onClick={() => setOpen({ kind: 'edit' })}>
          <Pencil />
        </Button>
      </div>

      <ReminderWarnings car={car} onLog={(kind) => setOpen({ kind: 'service', draft: null, preset: kind })} />

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Average" value={avg !== null ? mpg(avg) : '—'} hint={avg === null ? 'After 2 fill-ups' : undefined} />
        <Stat label="Odometer" value={odo !== null ? mi(odo) : '—'} />
        <Stat label="Last gas price" value={lastFill ? perGallon(pricePerGallon(lastFill)) : '—'} hint={lastFill ? day(lastFill.at) : undefined} />
        <Stat label={`Spent in ${new Date().getFullYear()}`} value={dollars(spentSince(car, yearStart))} />
      </dl>

      <div className="grid grid-cols-2 gap-2">
        <Button size="lg" onClick={() => setOpen({ kind: 'fillup', draft: null })}>
          <Fuel /> Fill up
        </Button>
        <Button size="lg" variant="outline" onClick={() => setOpen({ kind: 'service', draft: null })}>
          <Wrench /> Maintenance
        </Button>
      </div>

      <div role="tablist" aria-label="History" className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1">
        {(['fillups', 'services'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className="aria-selected:bg-card aria-selected:shadow-card text-muted-foreground aria-selected:text-foreground min-h-11 cursor-pointer rounded-md text-base font-semibold"
          >
            {t === 'fillups' ? `Fill-ups (${car.fillups.length})` : `Maintenance (${car.services.length})`}
          </button>
        ))}
      </div>

      {tab === 'fillups' ? (
        car.fillups.length ? (
          <ul className="flex flex-col gap-2">
            {car.fillups.map((f) => (
              <li key={f.id}>
                <Row onClick={() => editFillUp(f)} label={`Edit fill-up from ${dayAndTime(f.at)}`}>
                  <div className="flex items-baseline gap-2">
                    <p className="min-w-0 flex-1 truncate font-semibold">{(f.stationId && stationName.get(f.stationId)) || 'Fill-up'}</p>
                    <p className="font-semibold tabular-nums">{dollars(f.costCents)}</p>
                  </div>
                  <p className="text-muted-foreground text-sm">
                    {[dayAndTime(f.at), gal(f.gallons), perGallon(pricePerGallon(f)), mpgs.has(f.id) ? mpg(mpgs.get(f.id)!) : f.missedBefore ? 'after a missed fill-up' : null, mi(f.odometer), shared ? who(f.addedBy) : null].filter(Boolean).join(' · ')}
                  </p>
                  {vroom.pendingIds.has(f.id) && <Waiting />}
                </Row>
              </li>
            ))}
            <li className="flex flex-col items-center sm:flex-row sm:justify-center">
              <ImportButton onClick={() => setOpen({ kind: 'import' })} />
              {stations.some((s) => s.lat === null) && <LocationsButton onClick={() => setOpen({ kind: 'locations' })} />}
            </li>
          </ul>
        ) : (
          <div className="flex flex-col items-center">
            <Empty icon={<Fuel className="size-8" />} text="No fill-ups yet. Tap Fill up at the pump, or bring in the ones you’ve kept in a spreadsheet." />
            <ImportButton onClick={() => setOpen({ kind: 'import' })} />
          </div>
        )
      ) : car.services.length ? (
        <ul className="flex flex-col gap-2">
          <li>
            <ReminderSchedule car={car} onEdit={() => setOpen({ kind: 'reminders' })} />
          </li>
          {car.services.map((s) => (
            <li key={s.id}>
              <Row onClick={() => editService(s)} label={`Edit ${SERVICE_LABELS[s.kind]} from ${day(s.at)}`}>
                <div className="flex items-baseline gap-2">
                  <p className="min-w-0 flex-1 truncate font-semibold">{s.kind === 'other' ? s.notes : SERVICE_LABELS[s.kind]}</p>
                  {s.costCents !== null && <p className="font-semibold tabular-nums">{dollars(s.costCents)}</p>}
                </div>
                <p className="text-muted-foreground text-sm">{[day(s.at), s.odometer !== null ? mi(s.odometer) : null, shared ? who(s.addedBy) : null].filter(Boolean).join(' · ')}</p>
                {s.kind !== 'other' && s.notes && <p className="text-sm break-words">{s.notes}</p>}
                {vroom.pendingIds.has(s.id) && <Waiting />}
              </Row>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col gap-2">
          <ReminderSchedule car={car} onEdit={() => setOpen({ kind: 'reminders' })} />
          <Empty icon={<Droplet className="size-8" />} text="No maintenance yet. Log your last oil change, rotation and tires, and Vroom will warn you before the next ones are due." />
        </div>
      )}

      <FillUpDialog vroom={vroom} car={car} stations={stations} draft={open?.kind === 'fillup' ? open.draft : null} open={open?.kind === 'fillup'} onClose={close} onSaved={toast} />
      <ServiceDialog vroom={vroom} car={car} draft={open?.kind === 'service' ? open.draft : null} preset={open?.kind === 'service' ? open.preset : undefined} open={open?.kind === 'service'} onClose={close} onSaved={toast} />
      <RemindersDialog vroom={vroom} car={car} open={open?.kind === 'reminders'} onClose={close} onSaved={toast} />
      <CarDialog vroom={vroom} car={car} open={open?.kind === 'edit'} onClose={close} onDeleted={onBack} />
      <PeopleDialog vroom={vroom} car={car} open={open?.kind === 'people'} onClose={close} onLeft={onBack} />
      <ImportDialog vroom={vroom} car={car} stations={stations} open={open?.kind === 'import'} onClose={close} onDone={toast} />
      <LocationsDialog vroom={vroom} stations={stations} open={open?.kind === 'locations'} onClose={close} onDone={toast} />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="gap-0.5 px-3 py-2.5">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="font-heading text-lg leading-tight font-bold tabular-nums">{value}</dd>
      {hint && <dd className="text-muted-foreground text-xs">{hint}</dd>}
    </Card>
  );
}

function Row({ onClick, label, children }: { onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={label} className="bg-card shadow-card hover:bg-accent/40 focus-visible:ring-ring/40 flex w-full cursor-pointer flex-col gap-0.5 rounded-lg border px-4 py-3 text-left focus-visible:ring-3 focus-visible:outline-none">
      {children}
    </button>
  );
}

function ImportButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" className="text-muted-foreground self-center" onClick={onClick}>
      <FileUp /> Import fill-ups from a spreadsheet
    </Button>
  );
}

function LocationsButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" className="text-muted-foreground self-center" onClick={onClick}>
      <MapPin /> Import station locations
    </Button>
  );
}

function Waiting() {
  return (
    <Badge variant="highlight" className="mt-1">
      <CloudUpload /> Waiting to send
    </Badge>
  );
}

function Empty({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="text-muted-foreground flex flex-col items-center gap-2 py-10 text-center">
      {icon}
      <p>{text}</p>
    </div>
  );
}
