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
