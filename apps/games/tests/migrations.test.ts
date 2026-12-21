/// <reference types="node" />
// The database migrations, run in order on SQLite as D1 would.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';

const sql = (name: string) => readFileSync(join(import.meta.dirname, '..', 'migrations', name), 'utf8');

describe('0002: super penguin times', () => {
  it('keeps every time already there, as a run without super penguin', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(sql('0001_floes_leaderboards.sql'));
    db.prepare('insert into floes_times (user_id, round, seconds, solved_at) values (?, ?, ?, ?)').run('dev:ann@example.com', 'level:1', 30, '2026-12-13T10:00:00Z');
    db.prepare('insert into floes_times (user_id, round, seconds, solved_at) values (?, ?, ?, ?)').run('dev:ben@example.com', 'daily:2026-12-13', 99, '2026-12-13T11:00:00Z');
    db.exec(sql('0002_floes_super_penguin_times.sql'));
    expect(db.prepare('select user_id, round, super, seconds, solved_at from floes_times order by user_id').all()).toEqual([
      { user_id: 'dev:ann@example.com', round: 'level:1', super: 0, seconds: 30, solved_at: '2026-12-13T10:00:00Z' },
      { user_id: 'dev:ben@example.com', round: 'daily:2026-12-13', super: 0, seconds: 99, solved_at: '2026-12-13T11:00:00Z' },
    ]);
    // One time with and one without super penguin per person and round, no more.
    db.prepare('insert into floes_times (user_id, round, super, seconds, solved_at) values (?, ?, 1, ?, ?)').run('dev:ann@example.com', 'level:1', 10, 'x');
    expect(() => db.prepare('insert into floes_times (user_id, round, super, seconds, solved_at) values (?, ?, 1, ?, ?)').run('dev:ann@example.com', 'level:1', 9, 'y')).toThrow();
    expect(() => db.prepare('insert into floes_times (user_id, round, super, seconds, solved_at) values (?, ?, 2, ?, ?)').run('dev:cat@example.com', 'level:1', 9, 'y')).toThrow();
  });
});

describe('0003: the game is Waddle now', () => {
  it('renames the tables and their indexes, keeping every row', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(sql('0001_floes_leaderboards.sql'));
    db.exec(sql('0002_floes_super_penguin_times.sql'));
    db.prepare('insert into floes_progress (user_id, solved, reached_at) values (?, ?, ?)').run('dev:ann@example.com', 41, '2026-12-13T10:00:00Z');
    db.prepare('insert into floes_times (user_id, round, super, seconds, solved_at) values (?, ?, ?, ?, ?)').run('dev:ann@example.com', 'level:1', 1, 30, '2026-12-13T10:00:00Z');
    db.exec(sql('0003_rename_floes_to_waddle.sql'));
    expect(db.prepare('select user_id, solved, reached_at from waddle_progress').all()).toEqual([{ user_id: 'dev:ann@example.com', solved: 41, reached_at: '2026-12-13T10:00:00Z' }]);
    expect(db.prepare('select user_id, round, super, seconds, solved_at from waddle_times').all()).toEqual([
      { user_id: 'dev:ann@example.com', round: 'level:1', super: 1, seconds: 30, solved_at: '2026-12-13T10:00:00Z' },
    ]);
    const objects = db.prepare("select type, name from sqlite_master where name not like 'sqlite_%' order by name").all();
    expect(objects).toEqual([
      { type: 'table', name: 'waddle_progress' },
      { type: 'index', name: 'waddle_progress_rank' },
      { type: 'table', name: 'waddle_times' },
      { type: 'index', name: 'waddle_times_rank' },
    ]);
    // The rules came along: still one time per person, round and kind of run.
    expect(() => db.prepare('insert into waddle_times (user_id, round, super, seconds, solved_at) values (?, ?, 1, ?, ?)').run('dev:ann@example.com', 'level:1', 9, 'y')).toThrow();
  });
});

describe('0004: first solves', () => {
  it('keeps every time already there as a 3-lives run without a hint, its lives and when it was played not known', () => {
    const db = new DatabaseSync(':memory:');
    for (const f of ['0001_floes_leaderboards.sql', '0002_floes_super_penguin_times.sql', '0003_rename_floes_to_waddle.sql']) db.exec(sql(f));
    db.prepare('insert into waddle_times (user_id, round, super, seconds, solved_at) values (?, ?, ?, ?, ?)').run('dev:ann@example.com', 'level:1', 1, 30, '2026-12-13T10:00:00Z');
    db.exec(sql('0004_first_solves.sql'));
    expect(db.prepare('select user_id, round, super, seconds, solved_at, mode, hinted, played_at, lives from waddle_times').all()).toEqual([
      { user_id: 'dev:ann@example.com', round: 'level:1', super: 1, seconds: 30, solved_at: '2026-12-13T10:00:00Z', mode: 'lives', hinted: 0, played_at: null, lives: null },
    ]);
    // Only the two modes, and hinted is yes or no.
    const insert = db.prepare('insert into waddle_times (user_id, round, super, seconds, solved_at, mode, hinted) values (?, ?, 0, 9, ?, ?, ?)');
    expect(() => insert.run('dev:ben@example.com', 'level:1', 'x', 'easy', 0)).toThrow();
    expect(() => insert.run('dev:ben@example.com', 'level:1', 'x', 'relaxed', 2)).toThrow();
    insert.run('dev:ben@example.com', 'level:1', 'x', 'relaxed', 1);
    // Lives left: one to three, or not known.
    const withLives = db.prepare("insert into waddle_times (user_id, round, super, seconds, solved_at, lives) values (?, 'level:2', 0, 9, 'x', ?)");
    expect(() => withLives.run('dev:cat@example.com', 0)).toThrow();
    expect(() => withLives.run('dev:cat@example.com', 4)).toThrow();
    withLives.run('dev:cat@example.com', 2);
  });
});

describe('0008: Tiles on the arcade leaderboards', () => {
  it('keeps every run and both indexes, and lets Tiles in', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(sql('0007_arcade_scores.sql'));
    const add = (game: string) => db.prepare('insert into arcade_scores (user_id, game, day, score, reached, seconds, played_at, solved_at) values (?, ?, ?, ?, ?, ?, ?, ?)').run('dev:ann@example.com', game, '2026-12-13', 90, 4, 60, 'p', 's');
    add('dash');
    expect(() => add('tiles')).toThrow();
    db.exec(sql('0008_arcade_tiles.sql'));
    expect(db.prepare('select user_id, game, day, score, reached, seconds, played_at, solved_at from arcade_scores').all()).toEqual([
      { user_id: 'dev:ann@example.com', game: 'dash', day: '2026-12-13', score: 90, reached: 4, seconds: 60, played_at: 'p', solved_at: 's' },
    ]);
    add('tiles');
    expect(() => add('tiles')).toThrow(); // Still one row per person, game and day.
    expect(() => add('chess')).toThrow();
    const objects = db.prepare("select type, name from sqlite_master where name not like 'sqlite_%' order by name").all();
    expect(objects).toEqual([
      { type: 'table', name: 'arcade_scores' },
      { type: 'index', name: 'arcade_scores_by_day' },
      { type: 'index', name: 'arcade_scores_by_game' },
    ]);
  });
});

describe('0012: Spellweave on the arcade leaderboards', () => {
  it('keeps every run and both indexes, and lets Spellweave in', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(sql('0007_arcade_scores.sql'));
    db.exec(sql('0008_arcade_tiles.sql'));
    const add = (game: string) => db.prepare('insert into arcade_scores (user_id, game, day, score, reached, seconds, played_at, solved_at) values (?, ?, ?, ?, ?, ?, ?, ?)').run('dev:ann@example.com', game, '2026-12-13', 90, 4, 60, 'p', 's');
    add('tiles');
    expect(() => add('weave')).toThrow();
    db.exec(sql('0012_arcade_weave.sql'));
    expect(db.prepare('select user_id, game, day, score, reached, seconds, played_at, solved_at from arcade_scores').all()).toEqual([
      { user_id: 'dev:ann@example.com', game: 'tiles', day: '2026-12-13', score: 90, reached: 4, seconds: 60, played_at: 'p', solved_at: 's' },
    ]);
    add('weave');
    expect(() => add('weave')).toThrow(); // Still one row per person, game and day.
    expect(() => add('chess')).toThrow();
    const objects = db.prepare("select type, name from sqlite_master where name not like 'sqlite_%' order by name").all();
    expect(objects).toEqual([
      { type: 'table', name: 'arcade_scores' },
      { type: 'index', name: 'arcade_scores_by_day' },
      { type: 'index', name: 'arcade_scores_by_game' },
    ]);
  });
});

describe('0018: every solve is an attempt', () => {
  const upTo17 = () => {
    const db = new DatabaseSync(':memory:');
    for (const f of ['0001_floes_leaderboards.sql', '0002_floes_super_penguin_times.sql', '0003_rename_floes_to_waddle.sql', '0004_first_solves.sql', '0017_waddle_supers_penguin.sql']) db.exec(sql(f));
    return db;
  };

  it('moves every first solve over, naming each as the Worker would, and drops the old table', () => {
    const db = upTo17();
    const add = db.prepare('insert into waddle_times (user_id, round, super, seconds, solved_at, mode, hinted, played_at, lives, supers) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const played = Date.parse('2026-12-13T09:59:58.123Z');
    add.run('dev:ann@example.com', 'level:1', 0, 30, '2026-12-13T10:00:00.000Z', 'lives', 0, new Date(played).toISOString(), 2, 0);
    add.run('dev:ann@example.com', 'level:1', 1, 25, '2026-12-13T10:05:00.000Z', 'relaxed', 1, null, null, 1);
    db.exec(sql('0018_waddle_every_solve.sql'));
    expect(db.prepare('select user_id, round, solve_id, super, supers, seconds, mode, hinted, lives, played_at, solved_at from waddle_solves order by solved_at').all()).toEqual([
      { user_id: 'dev:ann@example.com', round: 'level:1', solve_id: `${played}:30:0`, super: 0, supers: 0, seconds: 30, mode: 'lives', hinted: 0, lives: 2, played_at: '2026-12-13T09:59:58.123Z', solved_at: '2026-12-13T10:00:00.000Z' },
      { user_id: 'dev:ann@example.com', round: 'level:1', solve_id: 'old:1', super: 1, supers: 1, seconds: 25, mode: 'relaxed', hinted: 1, lives: null, played_at: null, solved_at: '2026-12-13T10:05:00.000Z' },
    ]);
    const objects = db.prepare("select type, name from sqlite_master where name like 'waddle_%' order by name").all();
    expect(objects).toEqual([
      { type: 'table', name: 'waddle_progress' },
      { type: 'index', name: 'waddle_progress_rank' },
      { type: 'table', name: 'waddle_solves' },
      { type: 'index', name: 'waddle_solves_round' },
    ]);
  });

  it('takes any number of solves per person and round, but each solve once', () => {
    const db = upTo17();
    db.exec(sql('0018_waddle_every_solve.sql'));
    const add = (id: string) => db.prepare("insert into waddle_solves (user_id, round, solve_id, seconds, mode, solved_at) values ('dev:ann@example.com', 'level:1', ?, 30, 'lives', 's')").run(id);
    add('1:30:0');
    add('2:30:0');
    add('3:30:1');
    expect(() => add('2:30:0')).toThrow();
    expect(() => db.prepare("insert into waddle_solves (user_id, round, solve_id, seconds, mode, solved_at) values ('a', 'level:1', 'x', 30, 'easy', 's')").run()).toThrow();
  });
});

describe('0019: Supers Penguin is taken out', () => {
  const upTo18 = () => {
    const db = new DatabaseSync(':memory:');
    for (const f of ['0001_floes_leaderboards.sql', '0002_floes_super_penguin_times.sql', '0003_rename_floes_to_waddle.sql', '0004_first_solves.sql', '0017_waddle_supers_penguin.sql', '0018_waddle_every_solve.sql']) db.exec(sql(f));
    return db;
  };
  const solve = (db: DatabaseSync, user: string, round: string, id: string, supers: number, at: string) =>
    db.prepare("insert into waddle_solves (user_id, round, solve_id, super, supers, seconds, mode, solved_at) values (?, ?, ?, ?, ?, 30, 'lives', ?)").run(user, round, id, supers, supers, at);
  const progress = (db: DatabaseSync, user: string, solved: number, at: string) =>
    db.prepare('insert into waddle_progress (user_id, solved, reached_at) values (?, ?, ?)').run(user, solved, at);

  it('deletes every solve that used it, keeps the rest, and drops the column', () => {
    const db = upTo18();
    solve(db, 'dev:ann@example.com', 'level:3', 'a', 1, 't1');
    solve(db, 'dev:ann@example.com', 'level:3', 'b', 0, 't2');
    solve(db, 'dev:ann@example.com', 'daily:2026-12-14', 'c', 1, 't3');
    solve(db, 'dev:bob@example.com', 'daily:2026-12-14', 'd', 0, 't4');
    db.exec(sql('0019_waddle_remove_supers_penguin.sql'));
    expect(db.prepare('select user_id, round, solve_id from waddle_solves order by solve_id').all()).toEqual([
      { user_id: 'dev:ann@example.com', round: 'level:3', solve_id: 'b' },
      { user_id: 'dev:bob@example.com', round: 'daily:2026-12-14', solve_id: 'd' },
    ]);
    const columns = db.prepare('select name from pragma_table_info(?)').all('waddle_solves').map((c) => (c as { name: string }).name);
    expect(columns).not.toContain('supers');
    expect(columns).toContain('super');
  });

  it('puts the furthest board back where each person got without it', () => {
    const db = upTo18();
    // Ann reached level 5 only with Supers Penguin; she solved 2 and 4 without it.
    solve(db, 'dev:ann@example.com', 'level:2', 'a2', 0, '2026-12-01');
    solve(db, 'dev:ann@example.com', 'level:4', 'a4', 0, '2026-12-03');
    solve(db, 'dev:ann@example.com', 'level:4', 'a4b', 0, '2026-12-04');
    solve(db, 'dev:ann@example.com', 'level:5', 'a5', 1, '2026-12-05');
    progress(db, 'dev:ann@example.com', 5, '2026-12-05');
    // Bob reached level 6 both ways: he keeps it.
    solve(db, 'dev:bob@example.com', 'level:6', 'b6s', 1, '2026-12-05');
    solve(db, 'dev:bob@example.com', 'level:6', 'b6', 0, '2026-12-06');
    progress(db, 'dev:bob@example.com', 6, '2026-12-05');
    // Cy only ever solved with it: off the board.
    solve(db, 'dev:cy@example.com', 'level:1', 'c1', 1, '2026-12-05');
    progress(db, 'dev:cy@example.com', 1, '2026-12-05');
    // Dee used it on a lower level; her furthest (from her phone, no solve row) stays.
    solve(db, 'dev:dee@example.com', 'level:2', 'd2', 1, '2026-12-05');
    progress(db, 'dev:dee@example.com', 9, '2026-12-02');
    db.exec(sql('0019_waddle_remove_supers_penguin.sql'));
    expect(db.prepare('select user_id, solved, reached_at from waddle_progress order by user_id').all()).toEqual([
      { user_id: 'dev:ann@example.com', solved: 4, reached_at: '2026-12-03' },
      { user_id: 'dev:bob@example.com', solved: 6, reached_at: '2026-12-05' },
      { user_id: 'dev:dee@example.com', solved: 9, reached_at: '2026-12-02' },
    ]);
  });
});

describe('0027: Star Slice levels past 100', () => {
  it('keeps every row already there, and lets a count past 100 in', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(sql('0020_starslice_progress.sql'));
    db.prepare('insert into starslice_progress (user_id, levels_done, reached_at) values (?, ?, ?)').run('dev:ann@example.com', 12, '2026-12-17T18:00:00Z');
    db.exec(sql('0027_starslice_levels.sql'));
    expect(db.prepare('select user_id, levels_done, reached_at from starslice_progress').all()).toEqual([
      { user_id: 'dev:ann@example.com', levels_done: 12, reached_at: '2026-12-17T18:00:00Z' },
    ]);
    db.prepare('insert into starslice_progress_far (user_id, levels_done, reached_at) values (?, ?, ?)').run('dev:ben@example.com', 150, '2026-12-21T04:00:00Z');
    expect(db.prepare('select levels_done from starslice_progress_far where user_id = ?').get('dev:ben@example.com')).toEqual({ levels_done: 150 });
    expect(() => db.prepare('insert into starslice_progress_far (user_id, levels_done, reached_at) values (?, ?, ?)').run('dev:cat@example.com', 100, 'x')).toThrow();
    expect(() => db.prepare('insert into starslice_progress (user_id, levels_done, reached_at) values (?, ?, ?)').run('dev:cat@example.com', 0, 'x')).toThrow();
  });
});

describe('0025: Maki Loop times', () => {
  it('keeps one time per person and round, in ticks from 1 to an hour', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(sql('0025_maki_times.sql'));
    const add = (user: string, round: string, ticks: number) => db.prepare('insert into maki_times (user_id, round, ticks, cleared_at) values (?, ?, ?, ?)').run(user, round, ticks, '2026-12-20T10:00:00Z');
    add('dev:ann@example.com', 'level:1', 300);
    add('dev:ann@example.com', 'daily:2026-12-20', 24_000);
    add('dev:ben@example.com', 'level:1', 1);
    expect(() => add('dev:ann@example.com', 'level:1', 200)).toThrow();
    expect(() => add('dev:cat@example.com', 'level:1', 0)).toThrow();
    expect(() => add('dev:cat@example.com', 'level:1', 24_001)).toThrow();
    expect(db.prepare('select count(*) as n from maki_times').get()).toEqual({ n: 3 });
  });
});
