// What Floes keeps on the phone (storage.ts), and sending solves to the leader bird (sync.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY, MARK, PENGUIN, QUESTION } from '../shared/floes';
import { AWAY_MS, loadGame, queueSolve, resetTidyForTests, saveGame, unsentSolves, type SavedGame, type SolveFacts } from '../src/games/floes/storage';
import { sendUnsent } from '../src/games/floes/sync';

/** The browser's localStorage or sessionStorage, in memory. */
class MemoryStorage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  key(i: number) {
    return [...this.items.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.items.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.items.set(k, String(v));
  }
  removeItem(k: string) {
    this.items.delete(k);
  }
}

const PREFIX = 'games:floes:v1:';
const NOW = 1_800_000_000_000;
const facts = (extra: Partial<SolveFacts> = {}): SolveFacts => ({ seconds: 42, mode: 'lives', lives: 3, hinted: false, superPenguin: false, ...extra });
const round = (extra: Partial<SavedGame> = {}): SavedGame => ({
  board: [PENGUIN, MARK, QUESTION, ...new Array(22).fill(EMPTY)],
  seconds: 12,
  done: false,
  mode: 'lives',
  lives: 2,
  hinted: false,
  posted: false,
  superPenguin: false,
  view: { turn: 5, colors: [4, 0, 8, 2, 6] },
  ...extra,
});

/** fetch() answering each POST with the next status in `statuses` (0: no signal). */
function server(statuses: number[]) {
  const sent: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_path: string, init: RequestInit) => {
      const status = statuses.shift() ?? 200;
      if (status === 0) throw new TypeError('Failed to fetch');
      sent.push(JSON.parse(init.body as string));
      return new Response(JSON.stringify(status === 200 ? { counted: true, solved: 1 } : { error: 'no' }), { status });
    }),
  );
  return sent;
}

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal('localStorage', new MemoryStorage());
  vi.stubGlobal('sessionStorage', new MemoryStorage());
  resetTidyForTests();
});

describe('the round you’re partway through', () => {
  it('comes back as it was, turn and colors included, while the browser stays open', () => {
    saveGame('level:1', round(), NOW);
    // Nothing queued for it, so nothing to send: it counts as sent.
    expect(loadGame('level:1', 5, NOW + 60_000)).toEqual({ ...round(), posted: true });
  });

  it('lives in sessionStorage, so it’s gone once the browser closes', () => {
    saveGame('level:1', round(), NOW);
    expect(localStorage.length).toBe(0);
    vi.stubGlobal('sessionStorage', new MemoryStorage()); // a new browser session
    expect(loadGame('level:1', 5, NOW)).toBeNull();
  });

  it('is forgotten after an hour away', () => {
    saveGame('level:1', round(), NOW);
    expect(loadGame('level:1', 5, NOW + AWAY_MS - 1000)).not.toBeNull();
    expect(loadGame('level:1', 5, NOW + AWAY_MS)).toBeNull();
  });

  it('is ignored if it doesn’t fit the board or has no look', () => {
    saveGame('level:1', round(), NOW);
    expect(loadGame('level:1', 6, NOW)).toBeNull();
    saveGame('level:2', { ...round(), view: { turn: 9, colors: [0, 1, 2, 3, 4] } }, NOW);
    expect(loadGame('level:2', 5, NOW)).toBeNull();
    saveGame('level:3', { ...round(), view: { turn: 1, colors: [0, 0, 2, 3, 4] } }, NOW);
    expect(loadGame('level:3', 5, NOW)).toBeNull();
  });

  it('counts as sent unless its solve is still queued', () => {
    saveGame('level:1', round({ done: true }), NOW);
    expect(loadGame('level:1', 5, NOW)!.posted).toBe(true);
    queueSolve('level:1', facts());
    expect(loadGame('level:1', 5, NOW)!.posted).toBe(false);
  });
});

describe('rounds saved before this', () => {
  it('queue the solves the leader bird never got, and forget the rest', () => {
    const old = (extra: object) => JSON.stringify({ board: new Array(25).fill(0), seconds: 30, done: true, mode: 'lives', lives: 2, hinted: false, posted: false, ...extra });
    localStorage.setItem(`${PREFIX}game:level:1`, old({}));
    localStorage.setItem(`${PREFIX}game:level:2`, old({ posted: true }));
    localStorage.setItem(`${PREFIX}game:level:3`, old({ done: false }));
    localStorage.setItem(`${PREFIX}progress`, JSON.stringify({ level: 4, best: {} }));
    expect(unsentSolves()).toEqual([{ key: 'level:1', facts: facts({ seconds: 30, lives: 2 }) }]);
    expect([...Array(localStorage.length).keys()].map((i) => localStorage.key(i)).sort()).toEqual([`${PREFIX}progress`, `${PREFIX}unsent:level:1`]);
  });
});

describe('sending solves', () => {
  it('sends each one as it was played, and takes it off the queue', async () => {
    queueSolve('level:1', facts({ seconds: 30, superPenguin: true }));
    queueSolve('daily:2026-12-13', facts({ seconds: 50, lives: 1 }));
    const sent = server([200, 200]);
    expect(await sendUnsent()).toEqual({ sent: 2, signedOut: false });
    expect(sent).toEqual([
      { round: 'daily:2026-12-13', seconds: 50, mode: 'lives', lives: 1, hinted: false, superPenguin: false },
      { round: 'level:1', seconds: 30, mode: 'lives', lives: 3, hinted: false, superPenguin: true },
    ]);
    expect(unsentSolves()).toEqual([]);
  });

  it('stops when not signed in, and keeps the rest for later', async () => {
    queueSolve('level:1', facts());
    queueSolve('level:2', facts());
    server([401]);
    expect(await sendUnsent()).toEqual({ sent: 0, signedOut: true });
    expect(unsentSolves()).toHaveLength(2);
  });

  it('stops with no signal, and keeps the rest for later', async () => {
    queueSolve('level:1', facts());
    queueSolve('level:2', facts());
    server([200, 0]);
    expect(await sendUnsent()).toEqual({ sent: 1, signedOut: false });
    expect(unsentSolves().map((u) => u.key)).toEqual(['level:2']);
  });

  it('gives up on one the leader bird refuses, and carries on', async () => {
    queueSolve('level:1', facts());
    queueSolve('level:2', facts());
    server([400, 200]);
    expect(await sendUnsent()).toEqual({ sent: 1, signedOut: false });
    expect(unsentSolves()).toEqual([]);
  });
});
