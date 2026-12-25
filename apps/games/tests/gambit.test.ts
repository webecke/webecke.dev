// Gambit Grove (shared/gambit/): the engine, the coach, the computer players, the
// lessons, the puzzles and the account save.
import { describe, expect, it } from 'vitest';
import { BOTS, botMove, seeded } from '../shared/gambit/bots';
import { gradeFor, hintFor, ideaOf, moveAccuracy, planFor, positionOf, reviewMove, threatOf } from '../shared/gambit/coach';
import { MATE_BOUND, Position, START_FEN, mateIn, parseSquare, squareName, winChance } from '../shared/gambit/engine';
import { playablePremove, premoveTargets } from '../shared/gambit/premove';
import { LESSONS } from '../shared/gambit/lessons';
import { BOT_IDS, THEME_IDS } from '../shared/gambit/names';
import { dailyFor, dayNumber, fromRow, isRight, newRating, pickPuzzle, solverSide, THEMES, type PuzzleRow } from '../shared/gambit/puzzles';
import { cleanSave, emptySave, mergeSave, streak } from '../shared/gambit/save';
import ROWS from '../shared/gambit/puzzles.json';

const PUZZLES = (ROWS as unknown as PuzzleRow[]).map(fromRow);
const line = (moves: string) => ({ start: START_FEN, moves: moves.split(' ').filter(Boolean) });

describe('the engine', () => {
  it('generates exactly the legal moves (perft)', () => {
    expect(new Position().perft(3)).toBe(8902);
    // Castling, en passant, promotions and pins all at once.
    const kiwi = new Position('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
    expect(kiwi.perft(1)).toBe(48);
    expect(kiwi.perft(2)).toBe(2039);
    expect(new Position('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1').perft(3)).toBe(2812);
    expect(new Position('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8').perft(2)).toBe(1486);
  });

  it('reads and writes positions', () => {
    for (const fen of [START_FEN, 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', '8/8/8/4k3/8/8/8/4K2Q w - - 0 1']) expect(new Position(fen).fen()).toBe(fen);
    expect(() => new Position('not a position')).toThrow();
    const p = new Position();
    p.play('e2e4');
    // No black pawn can take en passant, so no en passant square.
    expect(p.fen()).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  });

  it('writes moves the usual way', () => {
    const p = positionOf(line('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6'));
    expect(p.sanOf('b5c6')).toBe('Bxc6');
    expect(p.sanOf('e1g1')).toBe('O-O');
    expect(new Position('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1').sanOf('d1d8')).toBe('Rd8#');
    // Two knights that can reach the same square.
    expect(new Position('4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1').sanOf('b1d2')).toBe('Nbd2');
    expect(new Position('4k3/P7/8/8/8/8/8/4K3 w - - 0 1').sanOf('a7a8q')).toBe('a8=Q+');
  });

  it('knows how a game ends', () => {
    expect(positionOf(line('f2f3 e7e5 g2g4 d8h4')).status()).toBe('checkmate');
    expect(new Position('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status()).toBe('stalemate');
    expect(new Position('8/8/8/4k3/8/8/8/4K1N1 w - - 0 1').status()).toBe('material');
    expect(positionOf(line('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')).status()).toBe('repetition');
  });

  it('finds mates and wins material', () => {
    const mate = new Position('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1').search({ depth: 4 });
    expect(mate.move).toBe('d1d8');
    expect(mateIn(mate.score)).toBe(1);
    const fork = new Position('r3k3/pp3ppp/8/3N4/8/8/PPP2PPP/4K3 w - - 0 1').search({ depth: 6 });
    expect(fork.move).toBe('d5c7');
    expect(fork.score).toBeGreaterThan(250);
    // "The best other than…".
    const other = new Position('r3k3/pp3ppp/8/3N4/8/8/PPP2PPP/4K3 w - - 0 1').search({ depth: 5, exclude: ['d5c7'] });
    expect(other.score).toBeLessThan(fork.score - 200);
    expect(winChance(0)).toBeCloseTo(50);
    expect(winChance(MATE_BOUND + 10)).toBe(100);
  });
});

describe('the coach', () => {
  it('grades a blunder and says what it allows', () => {
    const r = reviewMove(line('e2e4 e7e5 d1h5 b8c6 f1c4'), 'g8f6', { them: 'Pip', depth: 5, timeMs: 2000 });
    expect(r.grade).toBe('blunder');
    expect(r.why).toContain('checkmate');
    expect(r.punish).toBe('h5f7');
    expect(r.better).toBeTruthy();
  });

  it('praises a good move', () => {
    const r = reviewMove(line('e2e4 e7e5'), 'g1f3', { depth: 4, timeMs: 2000 });
    expect(['best', 'excellent', 'good']).toContain(r.grade);
    expect(r.why.length).toBeGreaterThan(5);
  });

  it('names the tactic in a move', () => {
    const fork = new Position('r3k3/pp3ppp/8/3N4/8/8/PPP2PPP/4K3 w - - 0 1');
    expect(ideaOf(fork, 'd5c7', 0, 300, ['e8d7', 'c7a8']).motif).toBe('fork');
    const pin = new Position('4k3/3q1ppp/8/8/P7/3B4/5PPP/4K2R w K - 0 1');
    expect(ideaOf(pin, 'd3b5', 0).motif).toBe('pin');
    expect(ideaOf(new Position('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'), 'd1d8', 0).motif).toBe('mate');
  });

  it('gives hints, plans and warnings', () => {
    const h = hintFor(line('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6'), { depth: 4, timeMs: 2000 })!;
    expect(h.move).toBe('h5f7');
    expect(h.nudge).toMatch(/checkmate/i);
    expect(h.piece).toBe('h5');
    const threat = threatOf(positionOf(line('e2e4 e7e5 d1h5 b8c6 f1c4')));
    expect(threat?.kind).toBe('mate');
    expect(planFor(new Position()).length).toBeGreaterThan(0);
  });

  it('grades and scores by the drop in winning chances', () => {
    expect(gradeFor(0, true)).toBe('best');
    expect(gradeFor(5, false)).toBe('good');
    expect(gradeFor(30, false)).toBe('blunder');
    expect(moveAccuracy(0)).toBeCloseTo(100, 0);
    expect(moveAccuracy(40)).toBeLessThan(25);
  });
});

describe('the coaches', () => {
  it('are the six named, each playing legal moves', () => {
    expect(BOTS.map((b) => b.id)).toEqual([...BOT_IDS]);
    const mid = line('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6');
    for (const b of BOTS) {
      if (b.level >= 5) continue; // the strong ones think for seconds; checked below with less time
      const m = botMove(mid, b.id, seeded(b.level));
      expect(positionOf(mid).findMove(m!)).not.toBe(0);
    }
    // Every coach takes a free queen.
    const free = { start: '4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1', moves: [] };
    expect(botMove(free, 'hazel', seeded(1))).toBe('d2d5');
    expect(botMove(free, 'juno', seeded(1))).toBe('d2d5');
  });
});

describe('lessons', () => {
  it('have unique ids, and every position and move is legal', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const l of LESSONS) {
      expect(l.steps.length).toBeGreaterThan(0);
      if (l.practice) expect(THEMES[l.practice]).toBeTruthy();
      for (const s of l.steps) {
        if (s.type === 'read') {
          if (s.fen) new Position(s.fen);
          continue;
        }
        const p = new Position(s.fen);
        if (s.type === 'play') {
          expect(p.status()).toBe('playing');
          continue;
        }
        for (const a of s.accept) expect(p.findMove(a), `${l.id}: ${a}`).not.toBe(0);
        const q = new Position(s.fen);
        q.play(s.accept[0]!);
        for (const m of s.line ?? []) q.play(m);
      }
    }
  });

  it('answers are what the engine plays', () => {
    for (const l of LESSONS)
      for (const s of l.steps) {
        if (s.type !== 'find' || s.engine === false) continue;
        const best = new Position(s.fen).search({ depth: 6, timeMs: 4000 });
        expect(s.accept, `${l.id}: ${s.title}`).toContain(best.move);
        expect(best.score, `${l.id}: ${s.title}`).toBeGreaterThan(150);
      }
  }, 60_000);

  it('habit answers are all reasonable moves', () => {
    for (const l of LESSONS)
      for (const s of l.steps) {
        if (s.type !== 'find' || s.engine !== false) continue;
        const p = new Position(s.fen);
        const best = p.search({ depth: 4, timeMs: 2000 }).score;
        for (const a of s.accept) expect(p.scoreMove(a, { depth: 3, timeMs: 2000 }).score, `${l.id}: ${a}`).toBeGreaterThan(best - 80);
      }
  }, 60_000);
});

describe('puzzles', () => {
  it('are many, each with a unique id and a legal line', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(300);
    expect(new Set(PUZZLES.map((p) => p.id)).size).toBe(PUZZLES.length);
    for (const p of PUZZLES) {
      expect(p.moves.length % 2, p.id).toBe(0);
      expect(p.rating).toBeGreaterThanOrEqual(600);
      expect(p.rating).toBeLessThanOrEqual(2400);
      for (const t of p.themes) expect(THEME_IDS, p.id).toContain(t);
      const pos = new Position(p.fen);
      for (const m of p.moves) pos.play(m);
      // Mate puzzles end in mate.
      if (p.themes.some((t) => t.startsWith('mate'))) expect(pos.status(), p.id).toBe('checkmate');
    }
  });

  it('gives everyone the same puzzle each day, and a different one the next', () => {
    expect(dayNumber('2026-12-24')).toBe(0);
    const a = dailyFor('2026-12-25', PUZZLES);
    expect(dailyFor('2026-12-25', PUZZLES).id).toBe(a.id);
    expect(dailyFor('2026-12-26', PUZZLES).id).not.toBe(a.id);
  });

  it('takes the line’s move, or any mate', () => {
    const p = fromRow(['t', '6k1/5ppp/8/8/8/8/5PPP/3RR1K1 b - - 0 1', 'g8h8 d1d8', 900, 'mate1']);
    expect(solverSide(p)).toBe('w');
    expect(isRight(p, 1, 'd1d8')).toBe(true);
    expect(isRight(p, 1, 'e1e8')).toBe(true);
    expect(isRight(p, 1, 'g2g3')).toBe(false);
  });

  it('picks puzzles near your rating, by theme', () => {
    const p = pickPuzzle(PUZZLES, 1200, new Set(), null, seeded(3))!;
    expect(Math.abs(p.rating - 1200)).toBeLessThanOrEqual(600);
    const mates = pickPuzzle(PUZZLES, 1200, new Set(), 'mate1', seeded(3));
    expect(mates?.themes).toContain('mate1');
    expect(newRating(1000, 1000, true, 0)).toBeGreaterThan(1000);
    expect(newRating(1000, 1000, false, 0)).toBeLessThan(1000);
  });
});

describe('the save', () => {
  it('reads anything, and keeps only what it knows', () => {
    expect(cleanSave(null)).toEqual(emptySave());
    const s = cleanSave({ lessons: ['forks', 'nope', 3], days: ['2026-12-24', 'x'], rating: 99999, tries: -2, bots: { pip: { win: 2 }, nobody: { win: 9 } } });
    expect(s.lessons).toEqual(['forks']);
    expect(s.days).toEqual(['2026-12-24']);
    expect(s.rating).toBe(3000);
    expect(s.tries).toBe(0);
    expect(s.bots).toEqual({ pip: { win: 2, draw: 0, loss: 0 } });
  });

  it('merges without going backwards', () => {
    const a = { ...emptySave(), lessons: ['forks'], days: ['2026-12-23'], rating: 1300, tries: 20, solved: 12, bots: { pip: { win: 3, draw: 0, loss: 1 } } };
    const b = { ...emptySave(), lessons: ['pins'], days: ['2026-12-24'], rating: 1100, tries: 5, solved: 3, bots: { pip: { win: 1, draw: 2, loss: 0 }, juno: { win: 0, draw: 0, loss: 2 } } };
    const m = mergeSave(a, b);
    expect(m.lessons.sort()).toEqual(['forks', 'pins']);
    expect(m.days).toEqual(['2026-12-23', '2026-12-24']);
    expect(m.rating).toBe(1300);
    expect(m.tries).toBe(20);
    expect(m.bots.pip).toEqual({ win: 3, draw: 2, loss: 1 });
    expect(m.bots.juno).toEqual({ win: 0, draw: 0, loss: 2 });
  });

  it('counts the daily streak', () => {
    const s = { ...emptySave(), days: ['2026-12-20', '2026-12-22', '2026-12-23', '2026-12-24'] };
    expect(streak(s, '2026-12-24')).toBe(3);
    // Today's not done yet: the streak still stands from yesterday.
    expect(streak(s, '2026-12-25')).toBe(3);
    expect(streak(s, '2026-12-27')).toBe(0);
  });
});

describe('premoves', () => {
  const names = (board: ArrayLike<number>, from: string) => premoveTargets(board, parseSquare(from)).map(squareName).sort();

  it('queues by how pieces move on an empty board', () => {
    const p = new Position();
    // A pawn at home: one or two ahead, and both captures (something may land there).
    expect(names(p.board, 'e2')).toEqual(['d3', 'e3', 'e4', 'f3']);
    expect(names(p.board, 'g1')).toEqual(['e2', 'f3', 'h3']);
    // A rook sees through its own pieces: a trade may clear the way.
    expect(names(p.board, 'a1')).toEqual(['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'b1', 'c1', 'd1', 'e1', 'f1', 'g1', 'h1']);
    // Black's pawns go down the board.
    expect(names(p.board, 'd7')).toEqual(['c6', 'd5', 'd6', 'e6']);
    expect(names(p.board, 'e5')).toEqual([]);
  });

  it('lets a king at home queue castling while the rook is there', () => {
    const p = new Position('r3k2r/8/8/8/8/8/8/R3K3 w Qkq - 0 1');
    expect(names(p.board, 'e1')).toContain('c1');
    expect(names(p.board, 'e1')).not.toContain('g1');
    expect(names(p.board, 'e8')).toEqual(expect.arrayContaining(['c8', 'g8']));
  });

  it('plays a queued move only if it is legal when the turn comes', () => {
    const p = new Position('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
    // White queues d2-d4, then Black replies.
    p.play('e7e5');
    expect(playablePremove(p, parseSquare('d2'), parseSquare('d4'))).toBe('d2d4');
    // A capture that only works if Black put a piece there.
    expect(playablePremove(p, parseSquare('e4'), parseSquare('d5'))).toBeNull();
    // A pawn that reaches the end becomes a queen.
    const q = new Position('8/4P3/8/8/8/k7/8/4K3 w - - 0 1');
    expect(playablePremove(q, parseSquare('e7'), parseSquare('e8'))).toBe('e7e8q');
  });
});
