// Sending solves that didn't reach the leader bird when they were made (src/games/floes/sync.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveGame, unsentSolves, type SavedGame } from '../src/games/floes/storage';
import { sendUnsent } from '../src/games/floes/sync';

/** The phone's localStorage, in memory. */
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

const solved = (extra: Partial<SavedGame> = {}): SavedGame => ({
  board: new Array(25).fill(0),
  seconds: 42,
  done: true,
  mode: 'lives',
  lives: 3,
  hinted: false,
  posted: false,
  superPenguin: false,
  ...extra,
});
const PREFIX = 'games:floes:v1:';
const posted = (key: string) => JSON.parse(localStorage.getItem(`${PREFIX}game:${key}`)!).posted;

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
});

describe('unsent solves', () => {
  it('are solved rounds not yet sent, and nothing else', () => {
    saveGame('level:1', solved());
    saveGame('level:2', solved({ posted: true }));
    saveGame('level:3', solved({ done: false }));
    // Saved before leader birds existed: no "posted" at all, so never sent.
    localStorage.setItem(`${PREFIX}game:level:4`, JSON.stringify({ ...solved(), posted: undefined }));
    expect(unsentSolves().map((u) => u.key)).toEqual(['level:1']);
  });

  it('keeps an unsent daily puzzle when the next day’s is saved, until it’s sent', () => {
    saveGame('daily:2026-12-12', solved());
    saveGame('daily:2026-12-11', solved({ posted: true }));
    saveGame('daily:2026-12-13', solved({ done: false }));
    expect(localStorage.getItem(`${PREFIX}game:daily:2026-12-12`)).not.toBeNull();
    expect(localStorage.getItem(`${PREFIX}game:daily:2026-12-11`)).toBeNull();
  });
});

describe('sending them', () => {
  it('sends each one as it was played, and marks it sent', async () => {
    saveGame('level:1', solved({ seconds: 30, superPenguin: true }));
    saveGame('level:2', solved({ seconds: 50, lives: 1 }));
    const sent = server([200, 200]);
    expect(await sendUnsent()).toEqual({ sent: 2, signedOut: false });
    expect(sent).toEqual([
      { round: 'level:1', seconds: 30, mode: 'lives', lives: 3, hinted: false, superPenguin: true },
      { round: 'level:2', seconds: 50, mode: 'lives', lives: 1, hinted: false, superPenguin: false },
    ]);
    expect(unsentSolves()).toEqual([]);
  });

  it('stops when not signed in, and keeps the rest for later', async () => {
    saveGame('level:1', solved());
    saveGame('level:2', solved());
    server([401]);
    expect(await sendUnsent()).toEqual({ sent: 0, signedOut: true });
    expect(unsentSolves()).toHaveLength(2);
  });

  it('stops with no signal, and keeps the rest for later', async () => {
    saveGame('level:1', solved());
    saveGame('level:2', solved());
    server([200, 0]);
    expect(await sendUnsent()).toEqual({ sent: 1, signedOut: false });
    expect(posted('level:1')).toBe(true);
    expect(posted('level:2')).toBe(false);
  });

  it('gives up on one the leader bird refuses, and carries on', async () => {
    saveGame('level:1', solved());
    saveGame('level:2', solved());
    server([400, 200]);
    expect(await sendUnsent()).toEqual({ sent: 1, signedOut: false });
    expect(unsentSolves()).toEqual([]);
  });
});
