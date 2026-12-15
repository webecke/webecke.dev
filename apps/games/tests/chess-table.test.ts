// Chess as a table game (shared/chess-table.ts): the moves, how a game ends, the clock,
// the computer players, a table played through, and its API beside the old one.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { botMove, chess, deadlineOf, newGame, parseMove, parseOptions, play, viewOf, type Options, type State } from '../shared/chess-table';
import { applyMessage, createTable, type Change, type Person, type TableData } from '../shared/table/table';
import type { BotLevel, Ctx } from '../shared/table/rules';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { testDb } from './d1';

const T = Date.parse('2026-12-14T12:00:00Z');
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const ctx = (now = T): Ctx => ({ now, rand });
const NO_CLOCK: Options = { side: 'white', clock: null };

function ok(r: State | { error: string }): State {
  if ('error' in r) throw new Error(r.error);
  return r;
}
/** Plays the moves in turn from the seat to move, all at time `now`. */
function moves(s: State, list: string[], now = T): State {
  for (const m of list) s = ok(play(s, chess.toAct(s)[0]!, m, now));
  return s;
}

describe('the moves', () => {
  it('gives white to the seat the host’s setting says', () => {
    expect(newGame({ side: 'white', clock: null }, rand).white).toBe(0);
    expect(newGame({ side: 'black', clock: null }, rand).white).toBe(1);
    const sides = new Set(Array.from({ length: 20 }, () => newGame({ side: 'random', clock: null }, rand).white));
    expect([...sides].sort()).toEqual([0, 1]);
  });

  it('takes legal moves from the seat to move, and nothing else', () => {
    const s = newGame(NO_CLOCK, rand);
    expect(chess.toAct(s)).toEqual([0]);
    expect(play(s, 1, 'e7e5', T)).toEqual({ error: 'It’s not your move.' });
    expect(play(s, 0, 'e2e5', T)).toEqual({ error: 'That move isn’t allowed.' });
    const after = ok(play(s, 0, 'e2e4', T));
    expect(after.moves).toEqual(['e2e4']);
    expect(chess.toAct(after)).toEqual([1]);
    expect(viewOf(after, null, T)).toMatchObject({ turn: 'b', moves: ['e2e4'], result: null });
  });

  it('promotes to what the player picked', () => {
    const s = moves(newGame(NO_CLOCK, rand), ['e2e4', 'd7d5', 'e4d5', 'c7c6', 'd5c6', 'g8f6', 'c6b7', 'b8d7', 'b7a8n']);
    expect(new Chess(s.fen).get('a8')).toMatchObject({ type: 'n', color: 'w' });
    expect(s.moves.at(-1)).toBe('b7a8n');
    expect(parseMove('a7a8n')).toBe('a7a8n');
    for (const bad of ['a7a8k', 'a9a8', 'e2', 12, null]) expect(parseMove(bad)).toBeNull();
  });

  it('checks the settings', () => {
    expect(parseOptions({ side: 'black', clock: { minutes: 5, increment: 0 } })).toEqual({ side: 'black', clock: { minutes: 5, increment: 0 } });
    expect(parseOptions({ side: 'random', clock: null })).toEqual({ side: 'random', clock: null });
    for (const bad of [null, {}, { side: 'red', clock: null }, { side: 'white', clock: { minutes: 7, increment: 0 } }, { side: 'white' }]) expect(parseOptions(bad)).toBeNull();
  });
});

describe('how a game ends', () => {
  it('ends in checkmate, with the winner first', () => {
    // Fool's mate: black mates. White is seat 1 here, so seat 0 (black) wins.
    const s = moves(newGame({ side: 'black', clock: null }, rand), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(s.result).toEqual({ places: [1, 2], reason: 'checkmate' });
    expect(chess.result(s)).toEqual([1, 2]);
    expect(chess.toAct(s)).toEqual([]);
    expect(play(s, 1, 'a2a3', T)).toEqual({ error: 'The game is over.' });
  });

  it('draws by the same position three times', () => {
    const s = moves(newGame(NO_CLOCK, rand), ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
    expect(s.result).toEqual({ places: [1, 1], reason: 'repetition' });
  });

  it('draws by stalemate', () => {
    // The shortest known stalemate (Sam Loyd's, 10 moves).
    const s = moves(newGame(NO_CLOCK, rand), ['e2e3', 'a7a5', 'd1h5', 'a8a6', 'h5a5', 'h7h5', 'h2h4', 'a6h6', 'a5c7', 'f7f6', 'c7d7', 'e8f7', 'd7b7', 'd8d3', 'b7b8', 'd3h7', 'b8c8', 'f7g6', 'c8e6']);
    expect(s.result).toEqual({ places: [1, 1], reason: 'stalemate' });
  });
});

describe('the clock', () => {
  const FIVE: Options = { side: 'white', clock: { minutes: 5, increment: 2 } };

  it('waits for white’s first move, then runs for the side to move', () => {
    let s = newGame(FIVE, rand);
    expect(deadlineOf(s)).toBeNull();
    expect(viewOf(s, 0, T + 60_000).clock).toMatchObject({ white: 300_000, black: 300_000, running: null });
    s = ok(play(s, 0, 'e2e4', T + 60_000));
    // White's first move starts black's clock and costs white nothing.
    expect(deadlineOf(s)).toBe(T + 60_000 + 300_000);
    expect(viewOf(s, 1, T + 70_000).clock).toMatchObject({ white: 300_000, black: 290_000, running: 'b' });
    s = ok(play(s, 1, 'e7e5', T + 70_000));
    // Black spent 10 seconds and gets 2 back.
    expect(s.clock).toMatchObject({ white: 300_000, black: 292_000, since: T + 70_000 });
  });

  it('loses on time, unless the other side can’t mate', () => {
    let s = moves(newGame(FIVE, rand), ['e2e4', 'e7e5'], T);
    const at = deadlineOf(s)!;
    expect(chess.timeout!(s, ctx(at - 1))).toBeNull();
    const out = chess.timeout!(s, ctx(at))!;
    expect(out.result).toEqual({ places: [2, 1], reason: 'time' });
    expect(out.clock).toMatchObject({ white: 0, since: null });
    // A move that comes after the time ran out doesn't count: the clock already decided it.
    expect(ok(play(s, 0, 'g1f3', at + 5)).result).toEqual({ places: [2, 1], reason: 'time' });
    // Black with a bare king can't mate, so white's flag is a draw.
    s = { ...s, fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1' };
    expect(chess.timeout!(s, ctx(at))!.result).toEqual({ places: [1, 1], reason: 'time' });
  });
});

describe('the computer players', () => {
  it('make a legal move at every level, quickly', () => {
    const positions = [newGame(NO_CLOCK, rand), moves(newGame(NO_CLOCK, rand), ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'])];
    for (const s of positions) {
      for (const level of ['easy', 'medium', 'hard'] as BotLevel[]) {
        const t = performance.now();
        const m = botMove(s, chess.toAct(s)[0]!, level, rand);
        expect(performance.now() - t).toBeLessThan(2000);
        expect(() => ok(play(s, chess.toAct(s)[0]!, m, T))).not.toThrow();
      }
    }
  });

  it('takes a free queen, and mates when it can', () => {
    // White's queen hangs on d5, where black's knight can take it.
    const queen: State = { ...newGame(NO_CLOCK, rand), fen: 'rnbqkb1r/pppppppp/5n2/3Q4/8/8/PPPP1PPP/RNB1KBNR b KQkq - 0 3', white: 0 };
    for (const level of ['medium', 'hard'] as BotLevel[]) expect(botMove(queen, 1, level, rand)).toBe('f6d5');
    // Black to mate in one: Qh4#.
    const mate: State = { ...newGame(NO_CLOCK, rand), fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', white: 0 };
    for (const level of ['medium', 'hard'] as BotLevel[]) expect(botMove(mate, 1, level, rand)).toBe('d8h4');
  });
});

describe('at a table', () => {
  const ann: Person = { id: 'u-ann', name: 'Ann', picture: null };
  const done = (c: Change): TableData => {
    if ('error' in c) throw new Error(c.error);
    return c.data;
  };

  it('plays against a computer player, which answers at once, and records the result', () => {
    let d = createTable({ code: 'BCDF', game: 'chess', host: ann, ctx: ctx(), options: { side: 'white', clock: null } });
    d = done(applyMessage(d, ann, { t: 'bot', level: 'medium' }, ctx()));
    d = done(applyMessage(d, ann, { t: 'start' }, ctx()));
    expect(d.phase).toBe('playing');
    d = done(applyMessage(d, ann, { t: 'move', move: 'e2e4' }, ctx()));
    // The computer has already replied.
    expect((d.state as State).moves).toHaveLength(2);
    expect(applyMessage(d, ann, { t: 'move', move: 'e4e5e' }, ctx())).toEqual({ error: 'That move didn’t make sense.' });
    d = done(applyMessage(d, ann, { t: 'resign' }, ctx()));
    expect(d.phase).toBe('over');
    expect(d.unreported).toMatchObject([{ game: 'chess', userId: 'u-ann', place: 2, seats: 2, bots: 1 }]);
  });
});

describe('its API', () => {
  const ann = { id: 'dev:ann@example.com', name: 'ann', email: 'ann@example.com', picture: null, groups: [], role: 'member' } as unknown as WebeckeUser;
  const env = () => ({ DB: testDb().db }) as unknown as Env;
  const call = async (path: string, user: WebeckeUser | null, method = 'GET') => {
    const res = await routeApi(new Request(`https://games.webecke.dev${path}`, { method }), env(), user);
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };

  it('answers tables as a table game, and old games as before', async () => {
    expect(await call('/api/chess/tables/BCDF', ann)).toMatchObject({ status: 404, body: { error: 'There’s no table with that code.' } });
    expect((await call('/api/chess/tables', null, 'POST')).status).toBe(401);
    expect(await call('/api/chess/records', ann)).toMatchObject({ status: 200, body: { played: 0 } });
    expect(await call('/api/chess/games', null)).toMatchObject({ status: 200, body: { waiting: [], live: [] } });
    expect((await call('/api/chess/nothing', ann)).status).toBe(404);
  });
});
