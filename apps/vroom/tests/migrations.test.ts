// Migrations run on live data. Each one is tested on rows made by the ones before it.
import { describe, expect, it } from 'vitest';
import { applyMigration, testDb } from './d1';

const NOW = '2026-12-13T12:00:00.000Z';

describe('0002: station groups, stations without a location, missed fill-ups', () => {
  function before() {
    const { raw } = testDb('0002');
    raw.exec(`
      insert into cars values ('car-1', 'The Bean', '#2e7d32', 'usr_sam', '${NOW}');
      insert into car_members values ('car-1', 'usr_sam', 'owner', '${NOW}');
      insert into stations values ('st-1', 'Costco Orem', 40.29671, -111.69411, 'usr_sam', '${NOW}');
      insert into fillups values ('f-1', 'car-1', '${NOW}', 41200, 11.4, 3456, 'st-1', 'usr_sam', '${NOW}', '${NOW}');
      insert into fillups values ('f-2', 'car-1', '${NOW}', 41500, 10.1, 3001, null, 'usr_sam', '${NOW}', '${NOW}');
    `);
    return raw;
  }

  it('keeps every station and fill-up, and the link between them', () => {
    const raw = before();
    applyMigration(raw, '0002_station_groups_import.sql');
    expect(raw.prepare('select * from stations').all()).toEqual([{ id: 'st-1', name: 'Costco Orem', lat: 40.29671, lng: -111.69411, created_by: 'usr_sam', created_at: NOW }]);
    expect(raw.prepare('select id, station_id, missed_before from fillups order by id').all()).toEqual([
      { id: 'f-1', station_id: 'st-1', missed_before: 0 },
      { id: 'f-2', station_id: null, missed_before: 0 },
    ]);
    expect(raw.prepare('pragma foreign_key_check').all()).toEqual([]);
  });

  it('still refuses a fill-up pointing at a station that doesn’t exist', () => {
    const raw = before();
    applyMigration(raw, '0002_station_groups_import.sql');
    expect(() => raw.exec(`insert into fillups (id, car_id, at, odometer, gallons, cost_cents, station_id, added_by, created_at, updated_at) values ('f-3', 'car-1', '${NOW}', 1, 1, 1, 'nope', 'usr_sam', '${NOW}', '${NOW}')`)).toThrow(/FOREIGN KEY/);
  });

  it('lets a station wait for its location, but never half of one', () => {
    const raw = before();
    applyMigration(raw, '0002_station_groups_import.sql');
    raw.exec(`insert into stations values ('st-2', 'Alpine Junction', null, null, 'usr_sam', '${NOW}')`);
    expect(() => raw.exec(`insert into stations values ('st-3', 'Half', 40.1, null, 'usr_sam', '${NOW}')`)).toThrow(/CHECK/);
  });

  it('drops a station’s groups with the station', () => {
    const raw = before();
    applyMigration(raw, '0002_station_groups_import.sql');
    raw.exec(`insert into stations values ('st-2', 'Alpine Junction', null, null, 'usr_sam', '${NOW}'); insert into station_groups values ('st-2', 'family'); delete from stations where id = 'st-2'`);
    expect(raw.prepare('select count(*) as n from station_groups').get()).toEqual({ n: 0 });
  });
});
