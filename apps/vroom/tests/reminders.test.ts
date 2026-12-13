import { describe, expect, it } from 'vitest';
import { DEFAULT_REMINDERS, addMonths, checkReminders, reminderStatus, reminderStatuses, warnings, type Reminders } from '../shared/reminders';
import type { FillUp, Service } from '../shared/types';

const NOW = Date.parse('2026-12-13T12:00:00.000Z');
const fill = (odometer: number, at = '2026-12-10T12:00:00.000Z'): FillUp => ({ id: `f${odometer}`, carId: 'c', at, odometer, gallons: 10, costCents: 3000, stationId: null, addedBy: 'u', missedBefore: false });
const svc = (kind: Service['kind'], at: string, odometer: number | null): Service => ({ id: `${kind}${at}`, carId: 'c', kind, at, odometer, costCents: null, notes: '', addedBy: 'u' });
const car = (services: Service[], odometer = 50_000, reminders: Reminders = DEFAULT_REMINDERS) => ({ fillups: [fill(odometer)], services, reminders });

describe('when maintenance is due', () => {
  it('can’t say until one has been logged', () => {
    expect(reminderStatus(car([]), 'oil', NOW)).toMatchObject({ state: 'unknown', last: null });
  });

  it('is fine well before either limit', () => {
    const s = reminderStatus(car([svc('oil', '2026-10-01T12:00:00.000Z', 48_000)]), 'oil', NOW);
    expect(s).toMatchObject({ state: 'ok', dueOdometer: 55_500, milesLeft: 5500, dueAt: '2027-10-01T12:00:00.000Z' });
  });

  it('warns within 1,000 miles of the oil change (15% of 7,500 is more)', () => {
    expect(reminderStatus(car([svc('oil', '2026-10-01T12:00:00.000Z', 43_000)], 49_400), 'oil', NOW).state).toBe('ok');
    expect(reminderStatus(car([svc('oil', '2026-10-01T12:00:00.000Z', 43_000)], 49_600), 'oil', NOW)).toMatchObject({ state: 'soon', milesLeft: 900 });
  });

  it('warns within 15% of a short interval', () => {
    // A 3,000-mile interval: soon at 450 miles left.
    const short: Reminders = { ...DEFAULT_REMINDERS, oil: { everyMiles: 3000, everyMonths: null } };
    expect(reminderStatus(car([svc('oil', '2026-10-01T12:00:00.000Z', 47_000)], 49_500, short), 'oil', NOW).state).toBe('ok');
    expect(reminderStatus(car([svc('oil', '2026-10-01T12:00:00.000Z', 47_000)], 49_600, short), 'oil', NOW).state).toBe('soon');
  });

  it('warns by time too, whichever comes first', () => {
    // Few miles, but 11 months and a few weeks since the oil change.
    const s = reminderStatus(car([svc('oil', '2026-01-02T12:00:00.000Z', 49_900)]), 'oil', NOW);
    expect(s).toMatchObject({ state: 'soon', milesLeft: 7400, daysLeft: 20 });
  });

  it('is overdue past either limit', () => {
    expect(reminderStatus(car([svc('oil', '2026-11-01T12:00:00.000Z', 40_000)]), 'oil', NOW)).toMatchObject({ state: 'overdue', milesLeft: -2500 });
    expect(reminderStatus(car([svc('rotation', '2026-05-01T12:00:00.000Z', 49_000)]), 'rotation', NOW)).toMatchObject({ state: 'overdue' });
  });

  it('starts the rotation count over with new tires', () => {
    const services = [svc('rotation', '2025-01-01T12:00:00.000Z', 30_000), svc('tires', '2026-11-01T12:00:00.000Z', 49_000)];
    expect(reminderStatus(car(services), 'rotation', NOW)).toMatchObject({ state: 'ok', last: { kind: 'tires' } });
    expect(reminderStatus(car(services), 'tires', NOW)).toMatchObject({ state: 'ok', dueOdometer: 99_000 });
  });

  it('counts only time when the last one has no odometer reading', () => {
    const s = reminderStatus(car([svc('oil', '2026-10-01T12:00:00.000Z', null)]), 'oil', NOW);
    expect(s).toMatchObject({ state: 'ok', missingOdometer: true, milesLeft: null, dueAt: '2027-10-01T12:00:00.000Z' });
    const milesOnly: Reminders = { ...DEFAULT_REMINDERS, oil: { everyMiles: 5000, everyMonths: null } };
    expect(reminderStatus(car([svc('oil', '2026-10-01T12:00:00.000Z', null)], 50_000, milesOnly), 'oil', NOW)).toMatchObject({ state: 'unknown', missingOdometer: true });
  });

  it('is off when neither miles nor time count', () => {
    const off: Reminders = { ...DEFAULT_REMINDERS, tires: { everyMiles: null, everyMonths: null } };
    expect(reminderStatus(car([svc('tires', '2010-01-01T12:00:00.000Z', 1)], 50_000, off), 'tires', NOW).state).toBe('off');
  });

  it('lists the most urgent first, and warns only about soon and overdue', () => {
    const services = [svc('oil', '2026-11-01T12:00:00.000Z', 40_000), svc('rotation', '2026-11-20T12:00:00.000Z', 49_000)];
    expect(reminderStatuses(car(services), NOW).map((s) => [s.kind, s.state])).toEqual([
      ['oil', 'overdue'],
      ['tires', 'unknown'],
      ['rotation', 'ok'],
    ]);
    expect(warnings(car(services), NOW).map((s) => s.kind)).toEqual(['oil']);
  });

  it('adds months the way a calendar does', () => {
    expect(addMonths('2026-01-31T12:00:00.000Z', 1)).toBe('2026-02-28T12:00:00.000Z');
    expect(addMonths('2026-08-15T12:00:00.000Z', 6)).toBe('2027-02-15T12:00:00.000Z');
    expect(addMonths('2026-03-01T12:00:00.000Z', 72)).toBe('2032-03-01T12:00:00.000Z');
  });
});

describe('checking intervals', () => {
  it('takes whole numbers in range, or null', () => {
    const r = checkReminders({ oil: { everyMiles: 10_000, everyMonths: null }, rotation: { everyMiles: 5000, everyMonths: 6 }, tires: { everyMiles: null, everyMonths: null } });
    expect(r).toEqual({ ok: true, value: { oil: { everyMiles: 10_000, everyMonths: null }, rotation: { everyMiles: 5000, everyMonths: 6 }, tires: { everyMiles: null, everyMonths: null } } });
  });

  it('refuses anything else', () => {
    const good = DEFAULT_REMINDERS;
    for (const bad of [null, 'x', { ...good, oil: undefined }, { ...good, oil: { everyMiles: 0, everyMonths: 6 } }, { ...good, oil: { everyMiles: 5000.5, everyMonths: 6 } }, { ...good, tires: { everyMiles: 50_000, everyMonths: 241 } }, { ...good, rotation: { everyMiles: '6000', everyMonths: 6 } }]) {
      expect(checkReminders(bad).ok, JSON.stringify(bad)).toBe(false);
    }
  });
});
