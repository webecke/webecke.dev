/** Your cars: each with its numbers at a glance. */
import { Button } from '@webecke/ui';
import { ChevronRight, Plus, Users } from 'lucide-react';
import { averageMpg, lastOdometer } from '../../shared/stats';
import type { VroomData } from '../../shared/types';
import { day, mi, mpg } from '../lib/format';
import { CarBadge } from './CarIcon';
import { ReminderBadges } from './Reminders';

export function Home({ data, offline, onOpen, onAdd }: { data: VroomData; offline: boolean; onOpen: (carId: string) => void; onAdd: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-2xl font-bold">Your cars</h2>
      {data.cars.length === 0 ? (
        <div className="bg-card shadow-card flex flex-col items-center gap-3 rounded-xl border px-6 py-10 text-center">
          <CarBadge color="var(--brand)" className="size-16" />
          <p className="text-lg font-semibold">No cars yet</p>
          <p className="text-muted-foreground">Add your car, then log fill-ups at the pump. Vroom works out your mileage and remembers your gas stations.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.cars.map((car) => {
            const avg = averageMpg(car.fillups);
            const odo = lastOdometer(car);
            const last = car.fillups[0];
            return (
              <li key={car.id}>
                <button
                  type="button"
                  onClick={() => onOpen(car.id)}
                  className="bg-card shadow-card hover:bg-accent/40 focus-visible:ring-ring/40 flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left focus-visible:ring-3 focus-visible:outline-none"
                >
                  <CarBadge color={car.color} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-lg font-semibold">
                      {car.name}
                      {car.members.length > 1 && <Users className="text-muted-foreground size-4 shrink-0" aria-label="Shared" />}
                    </p>
                    <p className="text-muted-foreground text-sm">
                      {[odo !== null ? mi(odo) : null, avg !== null ? mpg(avg) : null, last ? `filled ${day(last.at)}` : 'no fill-ups yet'].filter(Boolean).join(' · ')}
                    </p>
                    <ReminderBadges car={car} />
                  </div>
                  <ChevronRight className="text-muted-foreground size-5 shrink-0" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Button variant={data.cars.length ? 'outline' : 'default'} size="lg" onClick={onAdd} disabled={offline} className="w-full sm:w-auto sm:self-start">
        <Plus /> Add a car
      </Button>
      {offline && <p className="text-muted-foreground -mt-2 text-sm">Adding a car needs a connection.</p>}
    </div>
  );
}
