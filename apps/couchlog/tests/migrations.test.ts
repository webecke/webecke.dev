/// <reference types="node" />
// The seed migrations against a catalog that already has data in it, the way production
// does. testDb() starts empty, so these apply the migrations one at a time and add rows
// in between.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = join(import.meta.dirname, '..', 'migrations');
const FILES = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();

/** Applies every migration, running `before[file]` just before that file. */
function migrate(before: Record<string, (raw: DatabaseSync) => void> = {}): DatabaseSync {
  const raw = new DatabaseSync(':memory:');
  raw.exec('pragma foreign_keys = on');
  for (const f of FILES) {
    before[f]?.(raw);
    raw.exec(readFileSync(join(MIGRATIONS, f), 'utf8'));
  }
  return raw;
}

const T = '2026-12-01T00:00:00.000Z';
const blank = (...counts: number[]) => JSON.stringify(counts.map((n) => ({ episodes: Array(n).fill('') })));

/** Someone added Gravity Falls by hand, with one 40-episode season and no year. */
function addByHand(raw: DatabaseSync, title = 'gravity falls') {
  raw
    .prepare(`insert into shows (id, title, title_key, year, seasons, episode_count, created_by, created_at, updated_at) values (?, ?, ?, null, ?, 40, ?, ?, ?)`)
    .run('show-hand', title, 'gravityfalls', blank(40), 'usr_sam', T, T);
  raw.prepare(`insert into couches (id, name, owner_id, created_at) values ('home-sam', 'Sam''s couch', 'usr_sam', ?)`).run(T);
  raw.prepare(`insert into couch_shows (couch_id, show_id, color, added_by, added_at) values ('home-sam', 'show-hand', '#123456', 'usr_sam', ?)`).run(T);
}

type Row = { id: string; title: string; year: number | null; seasons: string; episode_count: number; created_by: string | null };
const gravityFalls = (raw: DatabaseSync) => raw.prepare(`select id, title, year, seasons, episode_count, created_by from shows where title_key = 'gravityfalls'`).all() as Row[];

describe('Gravity Falls in the catalog', () => {
  it('is added when nobody has it yet', () => {
    const [row, ...rest] = gravityFalls(migrate());
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ id: 'gravity-falls', title: 'Gravity Falls', year: 2012, episode_count: 40, created_by: null });
  });

  it('fills in a hand-added copy of another shape, keeping its id and couches', () => {
    const raw = migrate({ '0003_seed_gravity_falls.sql': (raw) => addByHand(raw) });
    const rows = gravityFalls(raw);
    expect(rows.map((r) => r.id)).toEqual(['show-hand']);
    const row = rows[0]!;
    expect(row).toMatchObject({ title: 'Gravity Falls', year: 2012, episode_count: 40, created_by: 'usr_sam' });
    const seasons = JSON.parse(row.seasons) as { episodes: string[] }[];
    expect(seasons.map((s) => s.episodes.length)).toEqual([20, 20]);
    expect(seasons[0]!.episodes[0]).toBe('Tourist Trapped');
    expect(seasons[1]!.episodes[19]).toBe('Weirdmageddon 3: Take Back The Falls');
    expect(raw.prepare(`select show_id from couch_shows`).all()).toEqual([{ show_id: 'show-hand' }]);
  });

  it('links the shows loaded by migrations to TVmaze, with their posters', () => {
    const rows = migrate().prepare(`select id, tvmaze_id, poster from shows order by id`).all();
    expect(rows).toEqual([
      { id: 'gilmore-girls', tvmaze_id: 525, poster: '4/11308.jpg' },
      { id: 'gravity-falls', tvmaze_id: 396, poster: '2/6140.jpg' },
    ]);
  });

  it('links a hand-added Gravity Falls instead, and only one copy when there are two', () => {
    const raw = migrate({
      '0003_seed_gravity_falls.sql': (raw) => addByHand(raw),
      '0005_tvmaze.sql': (raw) =>
        raw
          .prepare(`insert into shows (id, title, title_key, year, seasons, episode_count, created_by, created_at, updated_at) values ('show-two', 'Gravity Falls', 'gravityfalls', 2012, ?, 40, 'usr_alex', ?, ?)`)
          .run(blank(20, 20), '2026-12-02T00:00:00.000Z', T),
    });
    expect(raw.prepare(`select id, tvmaze_id, poster from shows where title_key = 'gravityfalls' order by id`).all()).toEqual([
      { id: 'show-hand', tvmaze_id: 396, poster: '2/6140.jpg' },
      { id: 'show-two', tvmaze_id: null, poster: null },
    ]);
  });

  it('leaves a hand-added copy alone once someone has marked an episode watched', () => {
    const raw = migrate({
      '0003_seed_gravity_falls.sql': (raw) => {
        addByHand(raw);
        raw.prepare(`insert into watched (couch_id, show_id, season, episode, by_user, at) values ('home-sam', 'show-hand', 1, 25, 'usr_sam', ?)`).run(T);
      },
    });
    expect(gravityFalls(raw)).toEqual([{ id: 'show-hand', title: 'gravity falls', year: null, seasons: blank(40), episode_count: 40, created_by: 'usr_sam' }]);
  });
});

describe('invite by default', () => {
  it('moves every couch that was private to invite, and leaves open ones open', () => {
    const raw = migrate({
      '0010_invite_by_default.sql': (db) => {
        db.prepare(`insert into couches (id, name, owner_id, created_at) values ('c-private', 'Private', 'usr_sam', ?)`).run(T);
        db.prepare(`insert into couches (id, name, owner_id, created_at, visibility) values ('c-open', 'Open', 'usr_sam', ?, 'open')`).run(T);
      },
    });
    expect(raw.prepare('select id, visibility from couches order by id').all()).toEqual([
      { id: 'c-open', visibility: 'open' },
      { id: 'c-private', visibility: 'invite' },
    ]);
  });
});
