/**
 * Every Quest minigame in the list (shared/quest/minigames/index.ts), played to the end the
 * same way, so a new one is tested the moment it's listed: as a round's minigame and as a
 * duel (whichever it can be), with nobody touching their phone, and with someone leaving
 * partway. Then each kit's own rules: the speed duel, the score race and the puzzle race.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import { connect4 as connect4Rules, type State as Connect4State } from '../shared/connect4';
import type { Minigame } from '../shared/quest/minigame';
import { MINIGAMES } from '../shared/quest/minigames/index';
import { DUEL_START_MS, speedDuel, type DuelData, type DuelView } from '../shared/quest/kits/duel';
import { RACE_COUNT_MS, puzzleRace, scoreRace, type RaceData, type RaceView } from '../shared/quest/kits/race';
import { dash } from '../shared/quest/minigames/dash';
import { parry } from '../shared/quest/minigames/parry';
import { tiles } from '../shared/quest/minigames/tiles';
import { waddles, waddlesPuzzle } from '../shared/quest/minigames/waddles';

let t = Date.parse('2026-12-25T19:00:00Z');
let seed = 1;
const ctx = (): ActivityCtx => ({
  now: new Date(t),
  // A steady little generator, so every run is the same.
  rand: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646,
});
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null, accountId: null }) as ActivitySeat);
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });

/** Lets the clock run: every deadline passes, nobody does anything. */
function runOut<D>(game: Minigame<D>, d: D, onStep?: (d: D) => D): D {
  for (let i = 0; i < 2000 && !game.result(d); i++) {
    const due = game.deadline(d);
    expect(due, `${game.id} stalls with no deadline`).not.toBeNull();
    t = Math.max(t, due!);
    d = game.timeout(d, ctx()) ?? d;
    if (onStep) d = onStep(d);
  }
  return d;
}

const ok = <D,>(c: { data: D } | { error: string }): D => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};

describe.each(Object.values(MINIGAMES).map((g) => [g.id, g] as const))('%s', (_id, game) => {
  const tries = [
    ...(game.round ? [['a round of 4', seats('Ann', 'Ben', 'Cat', 'Dan')] as const] : []),
    ...(game.duel ? [['a duel', seats('Ann', 'Ben')] as const] : []),
  ];

  it.each(tries)('plays %s to the end with nobody touching their phone', (_name, players) => {
    let d = game.start(players, ctx());
    for (const k of [...players.map((p) => p.key), null]) expect(() => JSON.stringify(game.view(d, looking(k)))).not.toThrow();
    d = runOut(game, d);
    const result = game.result(d)!;
    expect(result.places!.flat().sort()).toEqual(players.map((p) => p.key).sort());
    for (const k of [...players.map((p) => p.key), null]) expect(() => JSON.stringify(game.view(d, looking(k)))).not.toThrow();
  });

  it.each(tries)('plays %s to the end when someone leaves partway', (_name, players) => {
    let d = game.start(players, ctx());
    let left = false;
    d = runOut(game, d, (x) => {
      if (left) return x;
      left = true;
      return game.leave(x, players[0]!.key, ctx());
    });
    expect(game.result(d)!.places!.flat()).not.toContain(players[0]!.key);
  });

  it('turns down messages that make no sense', () => {
    for (const raw of [null, 7, 'tap', {}, { t: 'nope' }, { t: 'score', score: 'lots' }]) expect(game.parse(raw)).toBeNull();
  });
});

describe('the speed duel kit', () => {
  const duel = speedDuel({ id: 'c4', name: 'C4', how: '', controls: '', rules: connect4Rules, options: { clock: 0 }, maxMs: 150_000 });

  it('lets only the one to move move, and plays a move for them when their time runs out', () => {
    let d = duel.start(seats('Ann', 'Ben'), ctx());
    const v = duel.view(d, looking('ann')) as DuelView;
    const table = v.tables[0]!;
    const toMove = table.seats[table.toAct[0]!]!;
    const other = toMove === 'ann' ? 'ben' : 'ann';
    // Out of turn is let go quietly: nothing changes, and no error.
    expect(duel.apply(d, other, { col: 3 }, ctx())).toEqual({ data: d });
    d = ok(duel.apply(d, toMove, { col: 3 }, ctx()));
    expect((duel.view(d, looking(null)) as DuelView).tables[0]!.toAct).toEqual([table.toAct[0] === 0 ? 1 : 0]);
    // 3 seconds later, a move is made for the other player.
    t += 3_000;
    d = duel.timeout(d, ctx())!;
    expect(((d.tables[0]!.state as { log: unknown[] }).log).length).toBe(2);
  });

  it('lets a tap that just missed the clock go quietly, after the move it missed was played for them', () => {
    let d = duel.start(seats('Ann', 'Ben'), ctx());
    t += DUEL_START_MS + 3_000;
    d = duel.timeout(d, ctx())!;
    const board = d.tables[0]!;
    expect((board.state as { log: unknown[] }).log).toHaveLength(1);
    const late = board.seats[1 - connect4Rules.toAct(board.state as Connect4State)[0]!]!;
    // The one whose time ran out taps a moment later: no error, and the board is as it was.
    const c = duel.apply(d, late, { col: 0 }, ctx());
    expect(c).toEqual({ data: d });
    expect(duel.apply(d, 'cat', { col: 0 }, ctx())).toEqual({ error: 'You’re not in this one.' });
  });

  it('pairs a round off, and a computer plays the odd one out', () => {
    const d = duel.start(seats('Ann', 'Ben', 'Cat'), ctx()) as DuelData;
    expect(d.tables).toHaveLength(2);
    expect(d.tables.flatMap((x) => x.seats).filter((s) => s === null)).toHaveLength(1);
    expect(d.tables.flatMap((x) => x.seats).filter(Boolean).sort()).toEqual(['ann', 'ben', 'cat']);
  });

  it('puts the winners first, together', () => {
    let d = runOut(duel, duel.start(seats('Ann', 'Ben', 'Cat', 'Dan'), ctx()));
    const r = duel.result(d)!;
    expect(r.winners.length).toBeGreaterThan(0);
    expect(r.places![0]!.sort()).toEqual([...r.winners].sort());
    d = { ...d };
  });
});

describe('the score race kit', () => {
  const race = scoreRace({ id: 'r', name: 'R', how: '', controls: '', runMs: 30_000, maxScore: 500 });

  it('counts scores from GO, only ever up, and no higher than a run could reach', () => {
    let d = race.start(seats('Ann', 'Ben'), ctx()) as RaceData;
    d = ok(race.apply(d, 'ann', { t: 'score', score: 50 }, ctx()));
    expect(d.scores).toEqual({}); // before GO
    t += RACE_COUNT_MS;
    d = race.timeout(d, ctx())!;
    d = ok(race.apply(d, 'ann', { t: 'score', score: 50 }, ctx()));
    d = ok(race.apply(d, 'ann', { t: 'score', score: 20 }, ctx()));
    d = ok(race.apply(d, 'ben', { t: 'score', score: 99_999 }, ctx()));
    expect(d.scores).toEqual({ ann: 50, ben: 500 });
  });

  /** A race at GO with these players. */
  const atGo = (...names: string[]) => {
    const d = race.start(seats(...names), ctx()) as RaceData;
    t += RACE_COUNT_MS;
    return race.timeout(d, ctx())!;
  };
  const out = (d: RaceData, seat: string, score: number) => ok(race.apply(d, seat, { t: 'score', score, out: true }, ctx()));

  it('one life each: ends when one is left, who wins whatever their score; then by who lasted longest', () => {
    let d = atGo('Ann', 'Ben', 'Cat');
    d = ok(race.apply(d, 'cat', { t: 'score', score: 5 }, ctx()));
    t += 4_000;
    d = out(d, 'ann', 90);
    expect(d.phase).toBe('play');
    t += 3_000;
    d = out(d, 'ben', 40);
    expect(d.phase).toBe('shown'); // Cat is the last one in: nobody waits for time's up
    d = runOut(race, d);
    expect(race.result(d)).toEqual({ winners: ['cat'], places: [['cat'], ['ben'], ['ann']] });
    expect((race.view(d, looking('ann')) as RaceView).you).toEqual({ score: 90, finished: true });
  });

  it('out at the same moment goes by score, and the same score shares the place', () => {
    let d = atGo('Ann', 'Ben', 'Cat', 'Dee');
    t += 2_000;
    d = out(d, 'ann', 10);
    d = out(d, 'ben', 30);
    d = out(d, 'cat', 10);
    expect(d.phase).toBe('shown');
    d = runOut(race, d);
    expect(race.result(d)).toEqual({ winners: ['dee'], places: [['dee'], ['ben'], ['ann', 'cat']] });
  });

  it('at time’s up, everyone still in goes by score, however their last word arrives', () => {
    let d = atGo('Ann', 'Ben', 'Cat');
    t += 10_000;
    d = out(d, 'cat', 70);
    t += 20_000; // time's up: the phones still in send their last scores
    d = out(d, 'ann', 20);
    d = out(d, 'ben', 50);
    d = runOut(race, d);
    expect(race.result(d)).toEqual({ winners: ['ben'], places: [['ben'], ['ann'], ['cat']] });
  });

  it('a duel ends at the first one out', () => {
    let d = atGo('Ann', 'Ben');
    t += 1_000;
    d = out(d, 'ben', 12);
    expect(d.phase).toBe('shown');
    d = runOut(race, d);
    expect(race.result(d)).toEqual({ winners: ['ann'], places: [['ann'], ['ben']] });
  });

  it('nobody playing wins nobody anything', () => {
    const d = runOut(race, atGo('Ann', 'Ben', 'Cat'));
    expect(race.result(d)).toEqual({ winners: [], places: [['ann', 'ben', 'cat']] });
  });
});

describe('a score race by score (Tiles Race)', () => {
  const atGo = (race: typeof tiles, ...names: string[]) => {
    const d = race.start(seats(...names), ctx()) as RaceData;
    t += RACE_COUNT_MS;
    return race.timeout(d, ctx())!;
  };
  /** A phone's word: this many tiles, a second later. */
  const hit = (d: RaceData, seat: string, score: number, race = tiles) => {
    t += 1_000;
    return ok(race.apply(d, seat, { t: 'score', score }, ctx()));
  };
  const out = (d: RaceData, seat: string, score: number, race = tiles) => {
    t += 1_000;
    return ok(race.apply(d, seat, { t: 'score', score, out: true }, ctx()));
  };
  const places = (d: RaceData) => tiles.result(runOut(tiles, d));

  /** Ann started first and went out on 30; Ben started late and is on 12. */
  const lateStart = () => {
    let d = hit(atGo(tiles, 'Ann', 'Ben'), 'ann', 20);
    d = hit(d, 'ben', 12);
    return out(d, 'ann', 30);
  };

  it('a late starter with fewer tiles plays on, and wins the moment they pass', () => {
    let d = lateStart();
    expect(d.phase).toBe('play');
    d = hit(d, 'ben', 29);
    expect(d.phase).toBe('play');
    d = hit(d, 'ben', 30); // level isn't enough
    expect(d.phase).toBe('play');
    d = hit(d, 'ben', 31);
    expect(d.phase).toBe('shown');
    expect(places(d)).toEqual({ winners: ['ben'], places: [['ben'], ['ann']] });
  });

  it('a late starter who goes out short comes second, though they lasted longer', () => {
    const d = out(lateStart(), 'ben', 25);
    expect(d.phase).toBe('shown');
    expect(places(d)).toEqual({ winners: ['ann'], places: [['ann'], ['ben']] });
  });

  it('counts the tiles that come with going out', () => {
    const d = out(lateStart(), 'ben', 33);
    expect(places(d)).toEqual({ winners: ['ben'], places: [['ben'], ['ann']] });
  });

  it('ends right there if the last one in is already ahead', () => {
    const d = out(hit(atGo(tiles, 'Ann', 'Ben'), 'ben', 31), 'ann', 30);
    expect(d.phase).toBe('shown');
    expect(places(d)).toEqual({ winners: ['ben'], places: [['ben'], ['ann']] });
  });

  it('the same count shares the place', () => {
    expect(places(out(lateStart(), 'ben', 30))).toEqual({ winners: ['ann', 'ben'], places: [['ann', 'ben']] });
  });

  it('with more players, the last one in has to pass the best of them, and the rest place by tiles', () => {
    let d = hit(atGo(tiles, 'Ann', 'Ben', 'Cat', 'Dee'), 'dee', 5);
    d = out(d, 'ann', 40);
    d = out(d, 'ben', 10);
    expect(d.phase).toBe('play');
    d = out(d, 'cat', 22);
    expect(d.phase).toBe('play');
    d = hit(d, 'dee', 23); // past the last one out, not past Ann
    expect(d.phase).toBe('play');
    expect(places(hit(d, 'dee', 41))).toEqual({ winners: ['dee'], places: [['dee'], ['ann'], ['cat'], ['ben']] });
    expect(places(out(d, 'dee', 23))).toEqual({ winners: ['ann'], places: [['ann'], ['dee'], ['cat'], ['ben']] });
  });

  it('at time’s up, someone out with more tiles is ahead of someone still in', () => {
    let d = lateStart();
    t = d.endAt;
    d = out(d, 'ben', 28); // the phone's last word
    expect(d.phase).toBe('shown');
    expect(places(d)).toEqual({ winners: ['ann'], places: [['ann'], ['ben']] });
    // The same if that last word never comes.
    expect(places(lateStart())).toEqual({ winners: ['ann'], places: [['ann'], ['ben']] });
  });

  it('someone who leaves is no longer a count to beat', () => {
    // The leader leaves: Ben, the only one left, has won.
    let d = tiles.leave(lateStart(), 'ann', ctx());
    expect(d.phase).toBe('shown');
    expect(places(d)).toEqual({ winners: ['ben'], places: [['ben']] });
    // Of three: Cat, still in on 15, only has Ben's 10 to beat once Ann's gone.
    d = hit(atGo(tiles, 'Ann', 'Ben', 'Cat'), 'cat', 15);
    d = out(out(d, 'ann', 40), 'ben', 10);
    expect(d.phase).toBe('play');
    expect(places(tiles.leave(d, 'ann', ctx()))).toEqual({ winners: ['cat'], places: [['cat'], ['ben']] });
    // The one still in leaves: nobody's left to play.
    d = tiles.leave(d, 'cat', ctx());
    expect(d.phase).toBe('shown');
    expect(places(d)).toEqual({ winners: ['ann'], places: [['ann'], ['ben']] });
  });

  it('alone, goes on until you’re out', () => {
    let d = hit(atGo(tiles, 'Ann'), 'ann', 50);
    expect(d.phase).toBe('play');
    d = out(d, 'ann', 51);
    expect(d.phase).toBe('shown');
    expect(places(d)).toEqual({ winners: ['ann'], places: [['ann']] });
  });

  it('the other score races still end at the last one in, whatever the scores', () => {
    let d = hit(atGo(parry, 'Ann', 'Ben'), 'ben', 12, parry);
    d = out(d, 'ann', 30, parry);
    expect(d.phase).toBe('shown');
    expect(parry.result(runOut(parry, d))).toEqual({ winners: ['ben'], places: [['ben'], ['ann']] });
    expect(parry.view(d, looking(null))).not.toHaveProperty('byScore');
    // Only Tiles and Dash go by score.
    expect(Object.values(MINIGAMES).filter((g) => (g.view(g.start(seats('Ann', 'Ben'), ctx()) as never, looking(null)) as { byScore?: true }).byScore).map((g) => g.id).sort()).toEqual(['dash', 'tiles']);
  });

  describe('Dash Race, where monsters move only when you do', () => {
    const dashPlaces = (d: RaceData) => dash.result(runOut(dash, d));
    /** Ann dived and died on 312, Ben on 105; Cat has barely moved: alive, on 7. */
    const idler = () => {
      let d = hit(atGo(dash, 'Ann', 'Ben', 'Cat'), 'cat', 7, dash);
      d = out(d, 'ben', 105, dash);
      return out(d, 'ann', 312, dash);
    };

    it('someone who barely moved doesn’t win by being the last one alive', () => {
      const d = idler();
      expect(d.phase).toBe('play');
      // They stand still: time's up ends it, with no last word from their phone needed.
      expect(dash.deadline(d)).toBe(d.goAt + 45_000 + 1_500);
      expect(dashPlaces(d)).toEqual({ winners: ['ann'], places: [['ann'], ['ben'], ['cat']] });
      // The same with it, and it ends there, not after the wait.
      t = d.endAt;
      const last = out(d, 'cat', 7, dash);
      expect(last.phase).toBe('shown');
      expect(dashPlaces(last)).toEqual({ winners: ['ann'], places: [['ann'], ['ben'], ['cat']] });
    });

    it('the last one in wins the moment they pass everyone', () => {
      const level = hit(idler(), 'cat', 312, dash);
      expect(level.phase).toBe('play');
      const d = hit(level, 'cat', 313, dash);
      expect(d.phase).toBe('shown');
      expect(dashPlaces(d)).toEqual({ winners: ['cat'], places: [['cat'], ['ann'], ['ben']] });
    });

    it('equal scores share the place, a win too', () => {
      expect(dashPlaces(out(idler(), 'cat', 312, dash))).toEqual({ winners: ['ann', 'cat'], places: [['ann', 'cat'], ['ben']] });
      expect(dashPlaces(out(idler(), 'cat', 105, dash))).toEqual({ winners: ['ann'], places: [['ann'], ['ben', 'cat']] });
    });

    it('at time’s up everyone goes by score, still in or out', () => {
      let d = out(atGo(dash, 'Ann', 'Ben', 'Cat'), 'ann', 200, dash);
      t = d.endAt;
      d = out(d, 'ben', 150, dash);
      d = out(d, 'cat', 240, dash);
      expect(d.phase).toBe('shown');
      expect(dashPlaces(d)).toEqual({ winners: ['cat'], places: [['cat'], ['ann'], ['ben']] });
    });

    it('alone, goes on until you’re out', () => {
      const d = hit(atGo(dash, 'Ann'), 'ann', 400, dash);
      expect(d.phase).toBe('play');
      expect(dashPlaces(out(d, 'ann', 412, dash))).toEqual({ winners: ['ann'], places: [['ann']] });
    });
  });
});

describe('the puzzle race kit', () => {
  it('checks the answer against the puzzle from the same seed: first right answer wins', () => {
    let d = waddles.start(seats('Ann', 'Ben', 'Cat'), ctx()) as RaceData;
    t += RACE_COUNT_MS;
    d = waddles.timeout(d, ctx())!;
    const puzzle = waddlesPuzzle(d.seed);
    const right = puzzle.solution.map((col, row) => row * puzzle.size + col);
    const wrong = right.map((c) => (c + 1) % (puzzle.size * puzzle.size));
    expect(waddles.apply(d, 'ann', waddles.parse({ t: 'solve', answer: wrong })!, ctx())).toEqual({ error: 'Not quite: keep going.' });
    d = ok(waddles.apply(d, 'cat', { t: 'progress', p: 0.5 }, ctx()));
    t += 5_000;
    d = ok(waddles.apply(d, 'ben', waddles.parse({ t: 'solve', answer: right })!, ctx()));
    t += 2_000;
    expect(d.phase).toBe('play');
    d = ok(waddles.apply(d, 'ann', waddles.parse({ t: 'solve', answer: right })!, ctx()));
    // Only Cat is left solving: it ends now, with no wait for time's up.
    expect(d.phase).toBe('shown');
    d = runOut(waddles, d);
    // Ben first, Ann second, then Cat, half way there.
    expect(waddles.result(d)).toEqual({ winners: ['ben'], places: [['ben'], ['ann'], ['cat']] });
  });

  it('works for any puzzle a game brings', () => {
    const race = puzzleRace<number, number>({ id: 'sum', name: 'Sum', how: '', controls: '', runMs: 10_000, make: (s) => s % 10, parseAnswer: (a) => (typeof a === 'number' ? a : null), check: (p, a) => p === a });
    let d = race.start(seats('Ann', 'Ben'), ctx()) as RaceData;
    t += RACE_COUNT_MS;
    d = race.timeout(d, ctx())!;
    d = ok(race.apply(d, 'ann', { t: 'solve', answer: d.seed % 10 }, ctx()));
    expect(d.finished.map((f) => f.seat)).toEqual(['ann']);
    // Two of them: the first to solve it ends it.
    expect(d.phase).toBe('shown');
  });
});
