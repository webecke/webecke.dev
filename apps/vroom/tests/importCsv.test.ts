import { describe, expect, it } from 'vitest';
import { defaultChoice, groupStations, parseAmount, parseDate, parseDelimited, planImport, readFillUps, rowId, stationKey, stationsUsedBefore, type StationChoice } from '../shared/importCsv';
import { checkImport, ID_RE } from '../shared/validate';

const NOW = new Date('2026-12-13T12:00:00Z');

// The shape of a real export: a starting row, money and miles with commas, columns Vroom
// works out itself, a row with no date, empty "Idk" rows, and stray spaces.
const SHEET = [
  'Date,Odometer,Distance,Cost,Gallons,$ Per Gallon,MPG,Station',
  ',"10,000",0,$0.00,0,$0.000,,At Purchase',
  'Aug 3 2024,"10,300",300,$40.00,10.000,$4.000,30.00,Main St Chevron',
  'Aug 17 2024,"10,600",300,$41.00,10.250,$4.000,29.27,Chevron  Main St ',
  '?????,?????,#VALUE!,$26.41,8.387,$3.149,#VALUE!,Main St Chevron',
  'September 2 2024,"11,200",#VALUE!,$40.00,10.000,$4.000,60.00,Corner Maverick',
  ',,0,,,Idk,#DIV/0!,',
  ',,0,,,Idk,#DIV/0!,',
].join('\n');

describe('reading cells', () => {
  it('splits CSV with quotes, and rows pasted from a spreadsheet with tabs', () => {
    expect(parseDelimited('a,"b,c","say ""hi"""\r\n1,2,3')).toEqual([
      ['a', 'b,c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
    expect(parseDelimited('Date\tOdometer\nAug 3 2024\t32,290\n')).toEqual([
      ['Date', 'Odometer'],
      ['Aug 3 2024', '32,290'],
    ]);
    expect(parseDelimited('﻿a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('reads money and miles as people write them', () => {
    expect(parseAmount('$1,234.56')).toBe(1234.56);
    expect(parseAmount(' 32,129 ')).toBe(32129);
    expect(parseAmount('.5')).toBe(0.5);
    for (const bad of ['', 'Idk', '#VALUE!', '-3', '?????']) expect(parseAmount(bad), bad).toBeNull();
  });

  it('reads dates written many ways, and refuses days that don’t exist', () => {
    const cases: [string, string][] = [
      ['Aug 3 2024', '2024-08-03'],
      ['October 19 2024', '2024-10-19'],
      ['Sept 2 2025', '2025-09-02'],
      ['Sep. 2, 2025', '2025-09-02'],
      ['3 Aug 2024', '2024-08-03'],
      ['2024-08-03', '2024-08-03'],
      ['8/3/2024', '2024-08-03'],
      ['8/3/24', '2024-08-03'],
      ['12/11/2026 14:05', '2026-12-11'],
    ];
    for (const [s, want] of cases) expect(parseDate(s, NOW), s).toBe(want);
    for (const bad of ['', '?????', 'Feb 30 2025', '13/1/2025', 'Smarch 3 2025', 'Aug 3 1975', 'Aug 3 2031']) expect(parseDate(bad, NOW), bad).toBeNull();
  });
});

describe('reading a spreadsheet of fill-ups', () => {
  it('takes the rows it can, and says why it left out the rest', () => {
    const r = readFillUps(SHEET, NOW);
    if (!r.ok) throw new Error(r.error);
    expect(r.rows).toEqual([
      { line: 3, date: '2024-08-03', odometer: 10_300, gallons: 10, costCents: 4000, station: 'Main St Chevron', missedBefore: false },
      { line: 4, date: '2024-08-17', odometer: 10_600, gallons: 10.25, costCents: 4100, station: 'Chevron Main St', missedBefore: false },
      // The undated row between them is a fill-up Vroom can't import, so MPG skips this stretch.
      { line: 6, date: '2024-09-02', odometer: 11_200, gallons: 10, costCents: 4000, station: 'Corner Maverick', missedBefore: true },
    ]);
    expect(r.skipped.map((s) => [s.line, s.reason])).toEqual([
      [2, 'No date'],
      [5, 'Can’t read the date “?????”'],
      [7, 'No date'],
      [8, 'No date'],
    ]);
    expect(r.skipped[0]!.text).toBe('10,000 · $0.00 · 0 · At Purchase');
  });

  it('marks no gap before the first fill-up, or after the last', () => {
    const r = readFillUps(SHEET, NOW);
    if (!r.ok) throw new Error(r.error);
    expect(r.rows[0]!.missedBefore).toBe(false);
  });

  it('finds the columns by name, in any order, under a title row, with Total for the cost', () => {
    const r = readFillUps('My car\n\nstation,gallons,total,odometer,date\nCostco,"11.5","$40.25","40,100",2026-12-01', NOW);
    expect(r).toEqual({ ok: true, skipped: [], rows: [{ line: 4, date: '2026-12-01', odometer: 40_100, gallons: 11.5, costCents: 4025, station: 'Costco', missedBefore: false }] });
  });

  it('works without a station column', () => {
    const r = readFillUps('Date,Odometer,Gallons,Cost\n2026-12-01,100,10,30', NOW);
    expect(r.ok && r.rows[0]!.station).toBeNull();
  });

  it('says which columns it couldn’t find', () => {
    expect(readFillUps('Date,Miles driven,Gallons\nAug 3 2024,300,10', NOW)).toEqual({ ok: false, error: 'Couldn’t find a column for Odometer or Cost. The first row should name the columns: Date, Odometer, Gallons, Cost and Station.' });
    expect(readFillUps('\n \n', NOW)).toEqual({ ok: false, error: 'That file is empty.' });
  });

  it('takes one of two rows with the same date and odometer, without calling it a gap', () => {
    const r = readFillUps('Date,Odometer,Gallons,Cost\n2026-12-01,100,10,30\n2026-12-01,100,10,30\n2026-12-02,400,10,30', NOW);
    if (!r.ok) throw new Error(r.error);
    expect(r.rows.map((x) => [x.odometer, x.missedBefore])).toEqual([
      [100, false],
      [400, false],
    ]);
    expect(r.skipped).toEqual([{ line: 3, reason: 'Same date and odometer as row 2', text: '2026-12-01 · 100 · 30 · 10' }]);
  });

  it('sorts by date, then odometer for fill-ups on the same day', () => {
    const r = readFillUps('Date,Odometer,Gallons,Cost\n2025-08-09,500,10,30\n2025-08-06,100,10,30\n2025-08-09,300,10,30', NOW);
    expect(r.ok && r.rows.map((x) => x.odometer)).toEqual([100, 300, 500]);
  });
});

describe('stations in a spreadsheet', () => {
  it('treats names that differ in capitals, spaces or word order as one', () => {
    expect(stationKey('Provo Chevron ')).toBe(stationKey('chevron  PROVO'));
    expect(stationKey('Chevron Provo Center Street & 1600 W')).not.toBe(stationKey('Provo Chevron'));
  });

  it('groups names, most used first, and matches ones the person already has', () => {
    const r = readFillUps(SHEET, NOW);
    if (!r.ok) throw new Error(r.error);
    const known = [{ id: '11111111-1111-4111-8111-111111111111', name: 'corner maverick', lat: 40, lng: -111 }];
    expect(groupStations(r.rows, known)).toEqual([
      { key: 'chevron main st', name: 'Chevron Main St', spellings: ['Chevron Main St', 'Main St Chevron'], count: 2, existingId: null },
      { key: 'corner maverick', name: 'Corner Maverick', spellings: ['Corner Maverick'], count: 1, existingId: known[0]!.id },
    ]);
  });
});

describe('planning the import', () => {
  const CAR = '99999999-9999-4999-8999-999999999999';
  let n = 0;
  const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const rows = () => {
    const r = readFillUps(SHEET, NOW);
    if (!r.ok) throw new Error(r.error);
    return r.rows;
  };

  it('gives a row the same id every time, and a different one on another car', async () => {
    const a = await rowId(CAR, '2024-08-03', 10_300);
    expect(a).toMatch(ID_RE);
    expect(await rowId(CAR, '2024-08-03', 10_300)).toBe(a);
    expect(await rowId('88888888-8888-4888-8888-888888888888', '2024-08-03', 10_300)).not.toBe(a);
    expect(await rowId(CAR, '2024-08-03', 10_301)).not.toBe(a);
  });

  it('makes the request the API takes, with new stations and the person’s choices', async () => {
    n = 0;
    const r = rows();
    const groups = groupStations(r, []);
    const choices = new Map<string, StationChoice>(groups.map((g) => [g.key, defaultChoice(g)]));
    choices.set('chevron main st', { kind: 'new', name: '  Main  St Chevron ' });
    const plan = await planImport(CAR, r, choices, [], newId);
    expect(plan.input.stations).toEqual([
      { id: '00000000-0000-4000-8000-000000000001', name: 'Main St Chevron' },
      { id: '00000000-0000-4000-8000-000000000002', name: 'Corner Maverick' },
    ]);
    expect(plan.input.fillups.map((f) => [f.odometer, f.stationId, f.missedBefore])).toEqual([
      [10_300, '00000000-0000-4000-8000-000000000001', false],
      [10_600, '00000000-0000-4000-8000-000000000001', false],
      [11_200, '00000000-0000-4000-8000-000000000002', true],
    ]);
    // Noon on the day, wherever the phone is.
    expect(new Date(plan.input.fillups[0]!.at).getHours()).toBe(12);
    // What the API will check, it passes.
    expect(checkImport(plan.input, NOW.getTime()).ok).toBe(true);
  });

  it('folds a name into another, uses existing stations, and leaves a station off when asked', async () => {
    n = 0;
    const r = rows();
    const existing = '11111111-1111-4111-8111-111111111111';
    const choices = new Map<string, StationChoice>([
      ['chevron main st', { kind: 'existing', stationId: existing }],
      ['corner maverick', { kind: 'same', key: 'chevron main st' }],
    ]);
    const plan = await planImport(CAR, r, choices, [], newId);
    expect(plan.input.stations).toEqual([]);
    expect(plan.input.fillups.every((f) => f.stationId === existing)).toBe(true);
    const none = await planImport(CAR, r, new Map([['chevron main st', { kind: 'none' } as StationChoice], ['corner maverick', { kind: 'same', key: 'chevron main st' }]]), [], newId);
    expect(none.input.fillups.every((f) => f.stationId === null)).toBe(true);
  });

  it('makes one new station for names folded together, and survives a loop', async () => {
    n = 0;
    const r = rows();
    const folded = await planImport(CAR, r, new Map<string, StationChoice>([['chevron main st', { kind: 'new', name: 'Main St' }], ['corner maverick', { kind: 'same', key: 'chevron main st' }]]), [], newId);
    expect(folded.input.stations).toHaveLength(1);
    expect(new Set(folded.input.fillups.map((f) => f.stationId)).size).toBe(1);
    const loop = await planImport(CAR, r, new Map<string, StationChoice>([['chevron main st', { kind: 'same', key: 'corner maverick' }], ['corner maverick', { kind: 'same', key: 'chevron main st' }]]), [], newId);
    expect(loop.input.stations.map((s) => s.name).sort()).toEqual(['Corner Maverick', 'Main St Chevron']);
  });

  it('keeps the stations rows got last time, when the same file is imported again', async () => {
    const r = rows();
    // Last time, "Main St Chevron" was renamed, and "Corner Maverick" folded into it.
    const renamed = { id: '55555555-5555-4555-8555-555555555555', name: 'Chevron on Main', lat: null, lng: null };
    const existing = await Promise.all(r.map(async (x) => ({ id: await rowId(CAR, x.date, x.odometer), stationId: renamed.id })));
    const groups = groupStations(r, [renamed], await stationsUsedBefore(CAR, r, existing));
    expect(groups.map((g) => g.existingId)).toEqual([renamed.id, renamed.id]);
    const plan = await planImport(CAR, r, new Map(groups.map((g) => [g.key, defaultChoice(g)])), existing.map((e, i) => ({ id: e.id, odometer: r[i]!.odometer })), newId);
    expect(plan.input.stations).toEqual([]);
    expect(plan.updates).toBe(3);
    // A station the person can no longer see isn't offered.
    expect(groupStations(r, [], await stationsUsedBefore(CAR, r, existing)).map((g) => g.existingId)).toEqual([null, null]);
  });

  it('updates rows imported before, and leaves out fill-ups already logged another way', async () => {
    const r = rows();
    const before = await rowId(CAR, '2024-08-03', 10_300);
    const plan = await planImport(CAR, r, new Map(), [{ id: before, odometer: 10_300 }, { id: 'typed-in', odometer: 11_200 }], newId);
    expect(plan.updates).toBe(1);
    expect(plan.alreadyLogged).toEqual([{ line: 6, reason: 'Already in Vroom at this odometer', text: '2024-09-02 · 11200' }]);
    expect(plan.input.fillups.map((f) => f.odometer)).toEqual([10_300, 10_600]);
  });
});
