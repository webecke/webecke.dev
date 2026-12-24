// Spellweave's rules, its levels, and how far you've got.
import { describe, expect, it } from 'vitest';
import {
  CELLS,
  COLS,
  ROWS,
  allMoves,
  at,
  canSwap,
  checkLayout,
  findMatches,
  findMove,
  levelGoals,
  playsOut,
  startLevel,
  swap,
  type Goal,
  type Grid,
  type Level,
  type Piece,
  type WeaveState,
} from '../shared/weave';
import { CHAPTERS, LEVELS, LEVEL_COUNT, PER_CHAPTER, chapterOf, levelAt } from '../shared/weave-levels';
import { emptyProgress, isOpen, nextLevel, parseProgress, totalStars, withWin } from '../src/games/weave/progress';

const FULL = '.......';

/** A level for tests: a full board, four kinds of gem, plenty of moves. */
function testLevel(extra: Partial<Level> = {}): Level {
  return { n: 1, moves: 30, colors: 4, layout: Array<string>(ROWS).fill(FULL), goals: [{ kind: 'score', target: 1_000_000 }], stars: [1, 2, 3], ...extra };
}

/**
 * A board from text, a row a line: 0–4 a gem of that kind, x a hex stone, X one that
 * takes two cracks, r a relic, # nothing (a closed cell). Rows left out at the top are
 * filled with a pattern that matches nothing.
 */
function board(rows: string[]): Grid {
  let id = 1000;
  const filler = ['0123401', '2340123', '4012340', '1234012'];
  const all = [...Array.from({ length: ROWS - rows.length }, (_, r) => filler[r % filler.length]!), ...rows];
  return all.flatMap((line) =>
    [...line].map((ch): Piece | null => {
      if (ch === '#') return null;
      if (ch === 'x' || ch === 'X') return { id: id++, kind: 'hex', hp: ch === 'X' ? 2 : 1 };
      if (ch === 'r') return { id: id++, kind: 'relic' };
      return { id: id++, kind: 'gem', color: Number(ch) };
    }),
  );
}

/** A level being played on `rows`. */
function playing(rows: string[], extra: Partial<Level> = {}, seed = 7): WeaveState {
  const s = startLevel(testLevel(extra), seed);
  s.grid = board(rows);
  return s;
}

const clears = (s: WeaveState) => s.frames.filter((f) => f.kind === 'clear');
const made = (s: WeaveState) => clears(s).flatMap((f) => f.made.map((m) => m.piece));

describe('matches', () => {
  it('finds lines of three, and makes nothing from them', () => {
    const m = findMatches(board(['1112023']));
    expect(m).toHaveLength(1);
    expect(m[0]!.cells).toEqual([at(8, 0), at(8, 1), at(8, 2)]);
    expect(m[0]!.makes).toBeNull();
  });

  it('makes Fire from four in a line, across or down the way it lay', () => {
    expect(findMatches(board(['1111023']))[0]!.makes).toBe('fire-h');
    expect(findMatches(board(['1234012', '1340123', '1012340', '1234012']))[0]!.makes).toBe('fire-v');
  });

  it('makes a Storm from five in a line', () => {
    expect(findMatches(board(['2222203']))[0]!.makes).toBe('storm');
  });

  it('makes a Nova from an L or a T, centered where the lines cross', () => {
    const l = findMatches(board(['3234012', '3340123', '3334012']));
    expect(l).toHaveLength(1);
    expect(l[0]!.makes).toBe('nova');
    expect(l[0]!.at).toBe(at(8, 0));
  });

  it('makes a Wisp from a square', () => {
    const sq = findMatches(board(['3304012', '3312012']));
    expect(sq).toHaveLength(1);
    expect(sq[0]!.makes).toBe('wisp');
    expect(sq[0]!.cells).toHaveLength(4);
  });
});

describe('moves', () => {
  it('only swaps side by side gems that make a match', () => {
    const s = playing(['1121023']);
    expect(canSwap(s.grid, at(8, 2), at(8, 3))).toBe(true);
    expect(canSwap(s.grid, at(8, 0), at(8, 2))).toBe(false); // not side by side
    expect(canSwap(s.grid, at(8, 4), at(8, 5))).toBe(false); // no match
    const before = [...s.grid];
    expect(swap(s, at(8, 4), at(8, 5))).toBe(false);
    expect(s.grid).toEqual(before);
    expect(s.movesLeft).toBe(30);
  });

  it('spends a move, clears the match and scores', () => {
    const s = playing(['1121023']);
    expect(swap(s, at(8, 2), at(8, 3))).toBe(true);
    expect(s.movesLeft).toBe(29);
    expect(s.frames[0]!.kind).toBe('swap');
    const first = clears(s)[0]!;
    expect(first.hits.map((h) => h.at).sort((a, b) => a - b)).toEqual([at(8, 0), at(8, 1), at(8, 2)]);
    expect(s.score).toBeGreaterThan(0);
    expect(s.grid.every((p) => p)).toBe(true); // Everything fell and refilled.
  });

  it('leaves a charged gem where a bigger match was made', () => {
    const s = playing(['0314012', '1121023']);
    expect(swap(s, at(8, 2), at(7, 2))).toBe(true); // 1 1 1 1 along the bottom
    expect(made(s)[0]).toMatchObject({ kind: 'gem', color: 1, power: 'fire-h' });
  });

  it('cracks hex stones beside a match, and a thick one takes two', () => {
    const s = playing(['3xX4x12', '1121023']);
    swap(s, at(8, 2), at(8, 3));
    const hits = clears(s)[0]!.hits;
    expect(hits.find((h) => h.at === at(7, 1))).toMatchObject({ broke: true });
    expect(hits.find((h) => h.at === at(7, 2))).toMatchObject({ broke: false });
    expect(hits.find((h) => h.at === at(7, 4))).toBeUndefined(); // not beside a matched gem
  });

  it('strikes every gem of a kind when a Storm is swapped with one', () => {
    const s = playing(['0121023']);
    s.grid[at(8, 0)] = { id: 1, kind: 'storm' };
    const twos = s.grid.flatMap((p, i) => (p?.kind === 'gem' && p.color === 1 ? [i] : []));
    expect(swap(s, at(8, 0), at(8, 1))).toBe(true);
    const first = clears(s)[0]!;
    expect(first.blasts[0]).toMatchObject({ kind: 'storm', color: 1 });
    for (const i of twos) if (i !== at(8, 1)) expect(first.hits.some((h) => h.at === i)).toBe(true);
  });

  it('crosses the board when two Fire gems are swapped together', () => {
    const s = playing(['0121023']);
    s.grid[at(8, 3)] = { id: 1, kind: 'gem', color: 2, power: 'fire-h' };
    s.grid[at(8, 4)] = { id: 2, kind: 'gem', color: 0, power: 'fire-v' };
    expect(swap(s, at(8, 3), at(8, 4))).toBe(true);
    const kinds = clears(s)[0]!.blasts.map((b) => b.kind);
    expect(kinds).toContain('row');
    expect(kinds).toContain('col');
  });
});

describe('goals', () => {
  it('fades a glyph when the gem on it clears', () => {
    const level = testLevel({ layout: [...Array<string>(ROWS - 1).fill(FULL), '.g.....'], goals: [{ kind: 'glyph', count: 0 }] });
    expect(levelGoals(level)).toEqual([{ kind: 'glyph', count: 1 }]);
    const s = startLevel(level, 3);
    s.grid = board(['1121023']);
    swap(s, at(8, 2), at(8, 3));
    expect(clears(s)[0]!.faded).toEqual([at(8, 1)]);
    expect(s.phase).toBe('won');
  });

  it('collects a relic that reaches the bottom', () => {
    const s = playing(['0r34012', '1121023'], { goals: [{ kind: 'relic', count: 1 }], relics: 1 });
    s.relicsToCome = 0;
    s.goals = [{ goal: { kind: 'relic', count: 1 }, left: 1 }];
    swap(s, at(8, 2), at(8, 3)); // Clears the gem under the relic.
    expect(s.frames.some((f) => f.kind === 'collect')).toBe(true);
    expect(s.phase).toBe('won');
  });

  it('wins once every goal is met, turns moves left into a surge, and earns stars', () => {
    const goal: Goal = { kind: 'gems', color: 1, count: 3 };
    const s = playing(['1121023'], { goals: [goal], stars: [1, 2000, 1_000_000] });
    s.goals = [{ goal, left: 3 }];
    swap(s, at(8, 2), at(8, 3));
    expect(s.phase).toBe('won');
    expect(s.frames.some((f) => f.kind === 'surge')).toBe(true);
    expect(s.frames.at(-1)).toMatchObject({ kind: 'end', won: true });
    expect(s.earned).toBe(2);
    expect(s.movesLeft).toBe(0);
    expect(s.grid.some((p) => p?.kind === 'storm' || (p?.kind === 'gem' && p.power))).toBe(false); // Every charge went off.
  });

  it('spends one move on a swap, however long its cascades run', () => {
    // Real level 1 boards, first moves that set off three clears or more.
    let checked = 0;
    for (let seed = 1; seed <= 400 && checked < 5; seed++) {
      const s = startLevel(levelAt(1)!, seed);
      for (const m of allMoves(s.grid)) {
        const c = structuredClone(s);
        swap(c, m[0], m[1]);
        if (clears(c).length < 3) continue;
        expect(c.frames.filter((f) => f.kind === 'swap')).toHaveLength(1);
        expect(c.phase).toBe('play'); // A score level never ends on its first move.
        expect(c.movesLeft).toBe(s.movesLeft - 1);
        checked++;
        break;
      }
    }
    expect(checked).toBe(5);
  });

  it('keeps a score level going after its score is reached, then wins on the last move', () => {
    const goal: Goal = { kind: 'score', target: 10 };
    const s = playing(['1121023'], { goals: [goal], stars: [10, 1_000_000, 2_000_000] });
    s.goals = [{ goal, left: 10 }];
    expect(playsOut(s)).toBe(true);
    swap(s, at(8, 2), at(8, 3));
    expect(s.goals[0]!.left).toBe(0);
    expect(s.phase).toBe('play'); // Reached, but 29 moves are still to play.
    expect(s.movesLeft).toBe(29);
    expect(s.frames.some((f) => f.kind === 'won' || f.kind === 'surge')).toBe(false);
    while (s.phase === 'play') {
      const m = findMove(s.grid)!;
      swap(s, m[0], m[1]);
    }
    expect(s.phase).toBe('won');
    expect(s.moves).toBe(30); // Every move was played.
    expect(s.frames.at(-1)).toMatchObject({ kind: 'end', won: true });
    expect(s.earned).toBe(1);
  });

  it('wins a score level that runs out of moves with its score reached', () => {
    const goal: Goal = { kind: 'score', target: 10 };
    const s = playing(['1121023'], { goals: [goal], moves: 1 });
    s.goals = [{ goal, left: 10 }];
    s.movesLeft = 1;
    swap(s, at(8, 2), at(8, 3));
    expect(s.phase).toBe('won');
  });

  it('ends a level with other goals as soon as they are met, even with a score goal too', () => {
    const goals: Goal[] = [
      { kind: 'gems', color: 1, count: 3 },
      { kind: 'score', target: 10 },
    ];
    const s = playing(['1121023'], { goals });
    s.goals = goals.map((goal) => ({ goal, left: goal.kind === 'score' ? goal.target : goal.count }));
    expect(playsOut(s)).toBe(false);
    swap(s, at(8, 2), at(8, 3));
    expect(s.phase).toBe('won');
  });

  it('loses when the moves run out', () => {
    const s = playing(['1121023'], { moves: 1 });
    s.movesLeft = 1;
    swap(s, at(8, 2), at(8, 3));
    expect(s.phase).toBe('lost');
    expect(s.lostTo).toBe('moves');
  });

  it('loses when the rising hex is pushed off the top', () => {
    const s = playing(['1121023'], { rise: { every: 1, hex: 3 } });
    for (const c of [4, 5, 6]) s.grid[at(0, c)] = { id: 5 + c, kind: 'hex', hp: 3 }; // Away from the match, so nothing below them falls.
    s.untilRise = 1;
    swap(s, at(8, 2), at(8, 3));
    expect(s.phase).toBe('lost');
    expect(s.lostTo).toBe('hex');
  });

  it('wins a score level whose score is reached when the hex breaks through', () => {
    const goal: Goal = { kind: 'score', target: 10 };
    const s = playing(['1121023'], { goals: [goal], rise: { every: 1, hex: 3 } });
    s.goals = [{ goal, left: 10 }];
    for (const c of [4, 5, 6]) s.grid[at(0, c)] = { id: 5 + c, kind: 'hex', hp: 3 };
    s.untilRise = 1;
    swap(s, at(8, 2), at(8, 3));
    expect(s.phase).toBe('won');
  });
});

/** A simple player: the move that helps the goals most, then scores most. */
function greedy(s: WeaveState): [number, number] {
  let best: [number, number] = findMove(s.grid)!;
  let value = -Infinity;
  for (const m of allMoves(s.grid)) {
    const c = structuredClone(s);
    swap(c, m[0], m[1]);
    const v = c.phase === 'won' ? 1e9 : c.phase === 'lost' && c.lostTo === 'hex' ? -1e9 : s.goals.reduce((a, g, i) => a + (g.left - c.goals[i]!.left) * (g.goal.kind === 'score' ? 1 : 1000), 0) + c.score / 50;
    if (v > value) [best, value] = [m, v];
  }
  return best;
}

describe('the levels', () => {
  it('has fifty levels in five chapters of ten', () => {
    expect(LEVEL_COUNT).toBe(50);
    expect(CHAPTERS).toHaveLength(LEVEL_COUNT / PER_CHAPTER);
    expect(LEVELS.map((l) => l.n)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(chapterOf(1)).toBe(0);
    expect(chapterOf(10)).toBe(0);
    expect(chapterOf(11)).toBe(1);
    expect(levelAt(0)).toBeNull();
    expect(levelAt(51)).not.toBeNull();
    expect(levelAt(2.5)).toBeNull();
  });

  it('keeps the first 50, then makes more from the number, with no last level', () => {
    for (let n = 1; n <= 50; n++) expect(levelAt(n)).toBe(LEVELS[n - 1]);
    for (const n of [51, 150, 300, 1000]) {
      const level = levelAt(n)!;
      expect(level.n).toBe(n);
      expect(() => checkLayout(level)).not.toThrow();
      expect(level.moves).toBeGreaterThanOrEqual(10);
      expect(level.goals.length).toBeGreaterThan(0);
      expect(startLevel(level, 1).grid.length).toBeGreaterThan(0);
    }
    expect(levelAt(1_000_000)).toBeNull();
  });

  it('gives every level a sound layout, goals, rising stars and enough moves', () => {
    for (const level of LEVELS) {
      expect(() => checkLayout(level)).not.toThrow();
      const goals = levelGoals(level);
      expect(goals.length).toBeGreaterThan(0);
      for (const g of goals) expect(g.kind === 'score' ? g.target : (g as Exclude<Goal, { kind: 'score' }>).count).toBeGreaterThan(0);
      expect(level.stars[0]).toBeLessThan(level.stars[1]);
      expect(level.stars[1]).toBeLessThan(level.stars[2]);
      const target = goals.find((g) => g.kind === 'score');
      if (target) expect(level.stars[0]).toBe(target.target);
      if (goals.some((g) => g.kind === 'relic')) expect(level.relics).toBeGreaterThan(0);
      expect(level.moves).toBeGreaterThanOrEqual(10);
    }
  });

  it('starts every level still, with a move to make, the same way for the same seed', () => {
    for (const level of LEVELS) {
      for (const seed of [1, 99]) {
        const s = startLevel(level, seed);
        expect(findMatches(s.grid)).toEqual([]);
        expect(findMove(s.grid)).not.toBeNull();
        expect(s.grid.filter(Boolean).length).toBe(s.open.filter(Boolean).length);
        expect(s.grid.every((p, i) => s.open[i] || !p)).toBe(true);
        expect(startLevel(level, seed).grid).toEqual(s.grid);
      }
    }
    expect(CELLS).toBe(COLS * ROWS);
  });

  it('can be won by a simple player, early on', () => {
    for (const n of [1, 2, 3]) {
      for (const seed of [11, 12]) {
        const s = startLevel(levelAt(n)!, seed);
        for (let k = 0; k < 60 && s.phase === 'play'; k++) {
          const m = greedy(s);
          expect(swap(s, m[0], m[1])).toBe(true);
        }
        expect(s.phase, `level ${n}, seed ${seed}`).toBe('won');
        expect(s.earned).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe('progress', () => {
  it('opens each level after the one before is won', () => {
    let p = emptyProgress();
    expect(isOpen(p, 1)).toBe(true);
    expect(isOpen(p, 2)).toBe(false);
    expect(nextLevel(p)).toBe(1);
    const won = withWin(p, 1, 2, 5000);
    expect(won).toMatchObject({ first: true, newBest: true });
    p = won.progress;
    expect(isOpen(p, 2)).toBe(true);
    expect(isOpen(p, 3)).toBe(false);
    expect(nextLevel(p)).toBe(2);
    const past = { stars: Array.from({ length: 50 }, () => 1), best: [] };
    expect(nextLevel(past)).toBe(51);
    expect(isOpen(past, 51)).toBe(true);
    expect(isOpen(past, 52)).toBe(false);
  });

  it('keeps the most stars and the best score', () => {
    let p = withWin(emptyProgress(), 1, 3, 9000).progress;
    const again = withWin(p, 1, 1, 4000);
    expect(again).toMatchObject({ first: false, newBest: false });
    p = again.progress;
    expect(p.stars[0]).toBe(3);
    expect(p.best[0]).toBe(9000);
    expect(totalStars(p)).toBe(3);
  });

  it('reads anything odd as not played', () => {
    expect(parseProgress(null)).toEqual(emptyProgress());
    expect(parseProgress('not json')).toEqual(emptyProgress());
    expect(parseProgress(JSON.stringify({ stars: [3, 9, -1, 'x', 2.5], best: [100] }))).toEqual({ stars: [3, 3, 0, 0, 0], best: [100] });
  });
});

