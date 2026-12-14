// Spellweave's rules.
import { describe, expect, it } from 'vitest';
import { plausible } from '../shared/arcade';
import {
  CELLS,
  COLS,
  FROST_MOVES,
  KINDS,
  ROWS,
  START_HEARTS,
  at,
  canSwap,
  choose,
  findMatches,
  findMove,
  need,
  newRun,
  riseEvery,
  rowOf,
  swap,
  type Grid,
  type WeaveState,
} from '../shared/weave';

/**
 * A board from text, a row a line: 0–4 a gem of that kind, x a hex stone, X one that
 * takes two cracks. Rows left out at the top are filled with a pattern that matches
 * nothing, so each test only draws the rows it's about.
 */
function board(rows: string[]): Grid {
  let id = 1000;
  const filler = ['01234012', '23401234', '40123401', '12340123'];
  const all = [...Array.from({ length: ROWS - rows.length }, (_, r) => filler[r % filler.length]!.slice(0, COLS)), ...rows];
  return all.flatMap((line) =>
    [...line].map((ch) => {
      if (ch === 'x' || ch === 'X') return { id: id++, kind: 'hex' as const, hp: ch === 'X' ? 2 : 1 };
      return { id: id++, kind: 'gem' as const, color: Number(ch) };
    }),
  );
}

/** A run whose board is `rows`, with the hex far from rising unless asked. */
function runOn(rows: string[], extra: Partial<WeaveState> = {}): WeaveState {
  const s = newRun(1);
  s.grid = board(rows);
  s.untilRise = 99;
  Object.assign(s, extra);
  return s;
}

const spells = (s: WeaveState) => s.frames.flatMap((f) => (f.kind === 'clear' ? f.casts.map((c) => c.spell) : []));
const ids = (g: Grid) => g.map((p) => p!.id);

/** Makes the first move it finds, as a person might, until the run ends or `moves` run out. */
function play(s: WeaveState, moves: number) {
  for (let n = 0; n < moves && s.phase !== 'dead'; n++) {
    if (s.phase === 'boon') choose(s, s.offer[0]!);
    const m = findMove(s.grid);
    expect(m).not.toBeNull();
    expect(swap(s, m![0], m![1])).toBe(true);
  }
}

describe('a new run', () => {
  it('comes from the seed', () => {
    const a = newRun(7);
    const b = newRun(7);
    play(a, 60);
    play(b, 60);
    expect(a).toEqual(b);
    expect(newRun(8).grid).not.toEqual(newRun(7).grid);
  });

  it('starts full, with no match, a move to make, and hex in the bottom two rows only', () => {
    for (let seed = 0; seed < 30; seed++) {
      const s = newRun(seed);
      expect(s.grid).toHaveLength(CELLS);
      expect(s.grid.every(Boolean)).toBe(true);
      expect(findMatches(s.grid)).toEqual([]);
      expect(findMove(s.grid)).not.toBeNull();
      s.grid.forEach((p, i) => {
        if (p!.kind === 'hex') expect(i).toBeGreaterThanOrEqual(at(ROWS - 2, 0));
      });
      expect(s.grid.filter((p) => p!.kind === 'hex').length).toBeGreaterThan(0);
      expect(new Set(ids(s.grid)).size).toBe(CELLS);
      expect([s.hearts, s.chapter, s.score, s.phase]).toEqual([START_HEARTS, 1, 0, 'play']);
    }
  });
});

describe('matches and their spells', () => {
  it('sees a line of three, with no spell', () => {
    const m = findMatches(board(['1112340']));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ cells: [at(8, 0), at(8, 1), at(8, 2)], color: 1, spell: null });
  });

  it('casts Fire for four in a line and Inferno for five', () => {
    expect(findMatches(board(['1111340']))[0]!.spell).toBe('fire');
    expect(findMatches(board(['1111140']))[0]!.spell).toBe('inferno');
    const down = findMatches(board(['2340123', '2401234', '2012340', '2123401']));
    expect(down[0]).toMatchObject({ spell: 'fire', dir: 'v', color: 2 });
  });

  it('casts Frost for an L and Storm for a T', () => {
    const l = findMatches(board(['3401234', '3012340', '3332401']));
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ spell: 'frost', at: at(8, 0), color: 3 });
    expect(l[0]!.cells).toHaveLength(5);
    const t = findMatches(board(['1020012', '4443120', '2410323', '3420134']));
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ spell: 'storm', at: at(6, 1), color: 4 });
  });

  it('casts Ward for a 2×2 square, but not for a square inside a line', () => {
    expect(findMatches(board(['3412340', '0012340', '0034012']))).toEqual([expect.objectContaining({ spell: 'ward', color: 0 })]);
    expect(findMatches(board(['3412340', '0002341', '0034012'])).map((m) => m.spell)).toEqual([null]);
  });

  it('never counts hex as part of a match', () => {
    expect(findMatches(board(['11x1x11']))).toEqual([]);
  });
});

describe('swapping', () => {
  it('takes only side-by-side gems that make a match', () => {
    const s = runOn(['0121340', 'x340123']);
    const before = structuredClone(s);
    expect(canSwap(s.grid, at(7, 0), at(7, 1))).toBe(false); // makes nothing
    expect(swap(s, at(7, 0), at(8, 2))).toBe(false); // not beside it
    expect(swap(s, at(7, 0), at(8, 0))).toBe(false); // hex
    expect({ ...s, frames: [] }).toEqual({ ...before, frames: [] });
  });

  it('clears the match, cracks the hex beside it, and fills the board again', () => {
    // Swapping the 2 and the 1 makes 1 1 1 along row 7; the hex under it cracks.
    const s = runOn(['3401234', '1121034', 'xX24013']);
    expect(findMatches(s.grid)).toEqual([]);
    const thick = s.grid[at(8, 1)]!;
    expect(swap(s, at(7, 2), at(7, 3))).toBe(true);
    const clear = s.frames.find((f) => f.kind === 'clear')!;
    if (clear.kind !== 'clear') throw new Error();
    expect(clear.chain).toBe(1);
    expect(clear.hits.filter((h) => h.piece.kind === 'gem').map((h) => h.at)).toEqual([at(7, 0), at(7, 1), at(7, 2)]);
    expect(clear.hits.filter((h) => h.piece.kind === 'hex')).toEqual([
      { at: at(8, 0), piece: expect.objectContaining({ hp: 1 }), broke: true },
      { at: at(8, 1), piece: thick, broke: false },
    ]);
    expect(clear.grid[at(8, 1)]).toEqual({ ...thick, hp: 1 });
    expect(s.broken).toBeGreaterThanOrEqual(1);
    expect(s.grid.every(Boolean)).toBe(true);
    expect(findMatches(s.grid)).toEqual([]);
    expect(new Set(ids(s.grid)).size).toBe(CELLS);
    expect(s.score).toBeGreaterThan(0);
    expect(s.moves).toBe(1);
  });

  it('burns the whole row with Fire', () => {
    // Swapping the 1 at the bottom with the 2 above it makes 2 2 2 2 along the bottom row,
    // which also holds two hex stones, one of them thick: Fire breaks both at once.
    const s = runOn(['3401340', '0122034', '2212xX3']);
    expect(findMatches(s.grid)).toEqual([]);
    expect(swap(s, at(8, 2), at(7, 2))).toBe(true);
    expect(spells(s)[0]).toBe('fire');
    const clear = s.frames.find((f) => f.kind === 'clear');
    expect(clear?.kind === 'clear' && clear.hits.filter((h) => h.piece.kind === 'hex' && h.broke)).toHaveLength(2);
    expect(clear?.kind === 'clear' && clear.hits.filter((h) => rowOf(h.at) === 8)).toHaveLength(COLS);
  });

  it('holds the hex back with Frost', () => {
    // Swapping the 3 and the 1 at the bottom makes 1 1 1 along it and up column 2: an L.
    const s = runOn(['2314023', '0412340', '1131402'], { untilRise: 3 });
    expect(findMatches(s.grid)).toEqual([]);
    expect(swap(s, at(8, 2), at(8, 3))).toBe(true);
    expect(spells(s)[0]).toBe('frost');
    expect(s.untilRise).toBeGreaterThanOrEqual(3 + FROST_MOVES - 1);
  });

  it('strikes every gem of its kind with Storm', () => {
    // Moving the 4 down into row 6 makes 4 4 4 across it and down column 1: a T.
    const s = runOn(['1420012', '4043120', '2410323', '3420134']);
    expect(findMatches(s.grid)).toEqual([]);
    const fours = s.grid.filter((p) => p!.kind === 'gem' && p!.color === 4).length;
    expect(swap(s, at(5, 1), at(6, 1))).toBe(true);
    expect(spells(s)).toContain('storm');
    const clear = s.frames.find((f) => f.kind === 'clear');
    expect(clear?.kind === 'clear' && clear.hits.filter((h) => h.piece.kind === 'gem' && (h.piece as { color: number }).color === 4).length).toBe(fours);
  });

  it('gives a ward for a square, and the ward stops the next breakthrough', () => {
    const s = runOn(['0012340', '0304012', 'x1x2x3x']);
    expect(findMatches(s.grid)).toEqual([]);
    // Swapping (7,1)=3 and (7,2)=0 makes 0 0 / 0 0 at rows 6–7, columns 0–1.
    expect(swap(s, at(7, 1), at(7, 2))).toBe(true);
    expect(spells(s)).toContain('ward');
    expect(s.ward).toBe(1);
  });
});

describe('the hex', () => {
  it('rises every few moves: everything moves up a row and a new row comes in', () => {
    const s = newRun(3);
    s.untilRise = 1;
    const top = s.grid.slice(COLS, 2 * COLS).map((p) => p!.id);
    const m = findMove(s.grid)!;
    swap(s, m[0], m[1]);
    const rise = s.frames.find((f) => f.kind === 'rise');
    expect(rise).toBeDefined();
    expect(s.untilRise).toBe(riseEvery(1));
    // What was in row 1 before the rise and wasn't touched by the move is now in row 0.
    const nowTop = s.grid.slice(0, COLS).map((p) => p!.id);
    expect(top.filter((id) => nowTop.includes(id)).length).toBeGreaterThan(0);
    expect(s.grid.slice(at(ROWS - 1, 0)).some((p) => p!.kind === 'hex')).toBe(true);
  });

  /** A run one move from a rise, with a hex stone in the top right that the move doesn't touch. */
  function nearTheTop(): WeaveState {
    const rows = ['012340x', ...Array.from({ length: ROWS - 1 }, (_, r) => ['1234012', '3401234', '0123401', '2340123'][r % 4]!)];
    rows[7] = '0113401';
    rows[8] = '1140123';
    const s = runOn(rows, { untilRise: 1 });
    expect(findMatches(s.grid)).toEqual([]);
    return s;
  }

  it('costs a heart when it breaks through the top, unless a ward blocks it', () => {
    const s = nearTheTop();
    expect(swap(s, at(8, 2), at(7, 2))).toBe(true);
    expect(s.hearts).toBe(START_HEARTS - 1);
    expect(s.frames.find((f) => f.kind === 'rise')).toMatchObject({ hurt: true, blocked: false, hearts: START_HEARTS - 1 });

    const w = nearTheTop();
    w.ward = 1;
    expect(swap(w, at(8, 2), at(7, 2))).toBe(true);
    expect([w.hearts, w.ward]).toEqual([START_HEARTS, 0]);
    expect(w.frames.find((f) => f.kind === 'rise')).toMatchObject({ hurt: false, blocked: true });
  });

  it('ends the run when the last heart goes', () => {
    const s = nearTheTop();
    s.hearts = 1;
    expect(swap(s, at(8, 2), at(7, 2))).toBe(true);
    expect(s.phase).toBe('dead');
    const m = findMove(s.grid);
    if (m) expect(swap(s, m[0], m[1])).toBe(false);
  });
});

describe('chapters', () => {
  it('ends a chapter with a boon pick once enough hex is broken, and starts the next', () => {
    const s = runOn(['3401234', '1121034', 'xx2x401'], { broken: need(1) - 1, untilRise: 1 });
    expect(swap(s, at(7, 2), at(7, 3))).toBe(true);
    expect(s.phase).toBe('boon');
    expect(s.offer).toHaveLength(3);
    expect(new Set(s.offer).size).toBe(3);
    expect(s.frames.some((f) => f.kind === 'rise')).toBe(false); // no rise on the move that ends it
    expect(s.offer).not.toContain('mend'); // hearts are full
    const score = s.score;
    expect(swap(s, 0, 1)).toBe(false);
    choose(s, s.offer[0]!);
    expect([s.phase, s.chapter, s.broken]).toEqual(['play', 2, 0]);
    expect(s.score).toBeGreaterThanOrEqual(score);
  });

  it('takes only a boon on offer', () => {
    const s = runOn([], { phase: 'boon', offer: ['glory', 'ward', 'slow'] });
    choose(s, 'scholar');
    expect(s.phase).toBe('boon');
    choose(s, 'glory');
    expect([s.phase, s.score]).toEqual(['play', 750]);
  });
});

describe('a long run', () => {
  it('always leaves a full board with a move and no match, and its score passes the leaderboards', () => {
    for (const seed of [1, 2, 3]) {
      const s = newRun(seed);
      let moves = 0;
      while (s.phase !== 'dead' && moves < 400) {
        if (s.phase === 'boon') choose(s, s.offer[0]!);
        const m = findMove(s.grid)!;
        expect(swap(s, m[0], m[1])).toBe(true);
        moves++;
        expect(s.grid.every(Boolean)).toBe(true);
        expect(new Set(ids(s.grid)).size).toBe(CELLS);
        if (s.phase === 'play') {
          expect(findMatches(s.grid)).toEqual([]);
          expect(findMove(s.grid)).not.toBeNull();
        }
        for (const p of s.grid) if (p!.kind === 'gem') expect(p!.color).toBeLessThan(KINDS);
      }
      // A quick player: a second a move.
      expect(plausible('weave', s.score, s.chapter, Math.max(1, moves))).toBe(true);
    }
  });
});
