// What Waddles keeps on the phone (storage.ts), and sending solves to the leaderboard (sync.ts).
import { noteSignedIn } from '@webecke/sdk/offline';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY, MARK, PENGUIN, QUESTION } from '../shared/waddle';
import { AWAY_MS, MAX_WAITING, loadAttempts, loadGame, loadMode, loadProgress, loadSuperPenguin, queueSolve, resetStorageForTests, saveAttempts, saveGame, solves, unsentSolves, type SavedGame, type SolveFacts } from '../src/games/waddle/storage';
import { reportFor, sendRound, sendUnsent } from '../src/games/waddle/sync';
import { LATEST_WIPE } from '../shared/waddle-save';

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

const PREFIX = 'games:waddle:v1:';
/** Where solves wait to be sent: the SDK's outbox. */
const OUTBOX = 'webecke:outbox:v1:waddle-solves';
const ME = { id: 'u-1', name: 'Pat', email: 'pat@example.com', picture: null };
/** Where it all was when the game was called Floes. */
const OLD = 'games:floes:v1:';
const names = (store: Storage) => [...Array(store.length).keys()].map((i) => store.key(i)).sort();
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

/**
 * fetch() answering each POST with the next status in `statuses` (0: no signal). The gate
 * says `ME` is signed in, unless `signedIn` is false.
 */
function server(statuses: number[], signedIn = true) {
  const sent: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit) => {
      if (path === '/_webecke/me') return new Response(JSON.stringify({ user: signedIn ? ME : null }));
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
  resetStorageForTests();
});

describe('the round you’re partway through', () => {
  it('comes back as it was, turn and colors included, while the browser stays open', () => {
    saveGame('level:1', round(), NOW);
    expect(loadGame('level:1', 5, NOW + 60_000)).toEqual({ ...round(), wipe: LATEST_WIPE });
  });

  it('isn’t sent yet while it’s unfinished, so finishing it after a reload still sends it', () => {
    // A phone reloads the page after switching apps: the round comes back partway through.
    saveGame('level:1', round({ done: false, posted: false }), NOW);
    expect(loadGame('level:1', 5, NOW)!.posted).toBe(false);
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

  it('counts as sent unless its own solve is still queued', () => {
    saveGame('level:1', round({ done: true }), NOW);
    expect(loadGame('level:1', 5, NOW)!.posted).toBe(true);
    // Another solve of the same level waiting doesn't make this one unsent.
    queueSolve('level:1', facts({ seconds: 5, superPenguin: true }));
    expect(loadGame('level:1', 5, NOW)!.posted).toBe(true);
    queueSolve('level:1', facts({ seconds: 12, lives: 2 }));
    expect(loadGame('level:1', 5, NOW)!.posted).toBe(false);
  });
});

describe('rounds saved before this', () => {
  it('queue the solves the leaderboard never got, and forget the rest', () => {
    const old = (extra: object) => JSON.stringify({ board: new Array(25).fill(0), seconds: 30, done: true, mode: 'lives', lives: 2, hinted: false, posted: false, ...extra });
    // Saved in localStorage, back when the game was Floes.
    localStorage.setItem(`${OLD}game:level:1`, old({}));
    localStorage.setItem(`${OLD}game:level:2`, old({ posted: true }));
    localStorage.setItem(`${OLD}game:level:3`, old({ done: false }));
    localStorage.setItem(`${OLD}progress`, JSON.stringify({ level: 4, best: {} }));
    expect(unsentSolves()).toEqual([{ key: 'level:1', facts: facts({ seconds: 30, lives: 2 }) }]);
    expect(names(localStorage)).toEqual([`${PREFIX}progress`, OUTBOX]);
  });
});

describe('moving over from Floes, the game’s old name', () => {
  it('keeps levels, times, settings, queued solves and the round in progress', () => {
    localStorage.setItem(`${OLD}progress`, JSON.stringify({ level: 12, best: { 'level:3': 40 } }));
    localStorage.setItem(`${OLD}mode`, JSON.stringify('relaxed'));
    localStorage.setItem(`${OLD}super`, JSON.stringify(true));
    localStorage.setItem(`${OLD}unsent:level:11`, JSON.stringify(facts({ seconds: 77 })));
    sessionStorage.setItem(`${OLD}round:level:12`, JSON.stringify({ ...round(), savedAt: NOW }));
    localStorage.setItem('someone-else', 'x');

    // The first thing the page reads finds it all under the new name.
    expect(loadMode()).toBe('relaxed');
    expect(loadSuperPenguin()).toBe(true);
    expect(loadProgress()).toEqual({ level: 12, best: { 'level:3': 40 }, wipe: LATEST_WIPE });
    expect(unsentSolves()).toEqual([{ key: 'level:11', facts: facts({ seconds: 77 }) }]);
    // From before the wipe, but level 12 kept its board, so it comes back as it was.
    expect(loadGame('level:12', 5, NOW)).toEqual(round());

    // And nothing is left under the old one; other apps' things are left alone.
    expect(names(localStorage)).toEqual([`${PREFIX}mode`, `${PREFIX}progress`, `${PREFIX}super`, 'someone-else', OUTBOX]);
    expect(names(sessionStorage)).toEqual([`${PREFIX}round:level:12`]);
  });

  it('merges with progress already under the new name, from a tab that was still on the old page', () => {
    localStorage.setItem(`${PREFIX}progress`, JSON.stringify({ level: 9, best: { 'level:1': 20, 'level:2': 50 } }));
    localStorage.setItem(`${OLD}progress`, JSON.stringify({ level: 14, best: { 'level:2': 35, 'level:13': 90 } }));
    expect(loadProgress()).toEqual({ level: 14, best: { 'level:1': 20, 'level:2': 35, 'level:13': 90 }, wipe: LATEST_WIPE });
    expect(names(localStorage)).toEqual([`${PREFIX}progress`]);
  });

  it('keeps a setting already changed under the new name', () => {
    localStorage.setItem(`${PREFIX}mode`, JSON.stringify('lives'));
    localStorage.setItem(`${OLD}mode`, JSON.stringify('relaxed'));
    expect(loadMode()).toBe('lives');
    expect(names(localStorage)).toEqual([`${PREFIX}mode`]);
  });

  it('copes with old progress that doesn’t parse', () => {
    localStorage.setItem(`${OLD}progress`, '{oops');
    expect(loadProgress()).toEqual({ level: 1, best: {}, wipe: LATEST_WIPE });
  });

  it('still plays when storage refuses to be read', () => {
    vi.stubGlobal('localStorage', {
      get length(): number {
        throw new Error('denied');
      },
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('denied');
      },
    });
    expect(loadMode()).toBe('lives');
    expect(loadProgress()).toEqual({ level: 1, best: {}, wipe: LATEST_WIPE });
  });
});

describe('playing a level again before its solve has gone', () => {
  const waiting = () => unsentSolves().map((u) => u.facts);
  beforeEach(() => noteSignedIn(ME));

  it('keeps every solve, in the order they were played: each is an attempt', () => {
    queueSolve('level:1', facts({ seconds: 40, mode: 'relaxed', playedAt: NOW }));
    queueSolve('level:1', facts({ seconds: 30, superPenguin: true, playedAt: NOW + 60_000 }));
    queueSolve('level:1', facts({ seconds: 20, hinted: true, playedAt: NOW + 120_000 }));
    queueSolve('level:1', facts({ seconds: 10, playedAt: NOW + 180_000 }));
    expect(waiting()).toEqual([
      facts({ seconds: 40, mode: 'relaxed', playedAt: NOW }),
      facts({ seconds: 30, superPenguin: true, playedAt: NOW + 60_000 }),
      facts({ seconds: 20, hinted: true, playedAt: NOW + 120_000 }),
      facts({ seconds: 10, playedAt: NOW + 180_000 }),
    ]);
  });

  it('doesn’t queue the same solve twice', () => {
    queueSolve('level:1', facts({ seconds: 40, playedAt: NOW }));
    queueSolve('level:1', facts({ seconds: 40, playedAt: NOW }));
    expect(waiting()).toEqual([facts({ seconds: 40, playedAt: NOW })]);
  });

  it('keeps the first ones when a round has a great many waiting', () => {
    for (let i = 0; i < MAX_WAITING + 5; i++) queueSolve('level:1', facts({ seconds: 10 + i, playedAt: NOW + i }));
    const kept = waiting();
    expect(kept).toHaveLength(MAX_WAITING);
    expect(kept[0]).toEqual(facts({ seconds: 10, playedAt: NOW }));
    expect(kept.at(-1)).toEqual(facts({ seconds: 10 + MAX_WAITING - 1, playedAt: NOW + MAX_WAITING - 1 }));
  });

  it('keeps when it was played', () => {
    queueSolve('level:1', facts({ playedAt: NOW }));
    expect(waiting()).toEqual([facts({ playedAt: NOW })]);
    expect(reportFor('level:1', waiting()[0]!)).toMatchObject({ playedAt: NOW });
  });

  it('sends an earlier waiting solve of a round before the one its page just finished', async () => {
    queueSolve('level:1', facts({ seconds: 40, playedAt: NOW }));
    queueSolve('level:1', facts({ seconds: 20, playedAt: NOW + 60_000 })); // the replay its page just finished
    const sent = server([200, 200]);
    await sendRound('level:1', facts({ seconds: 20, playedAt: NOW + 60_000 }));
    expect(sent).toEqual([reportFor('level:1', facts({ seconds: 40, playedAt: NOW })), reportFor('level:1', facts({ seconds: 20, playedAt: NOW + 60_000 }))]);
    expect(waiting()).toEqual([]);
  });

  it('leaves a round out when its page sends its own', async () => {
    queueSolve('level:1', facts());
    queueSolve('level:2', facts());
    const sent = server([200]);
    expect(await sendUnsent('level:1')).toEqual({ sent: 1, signedOut: false });
    expect(sent).toEqual([reportFor('level:2', facts())]);
    expect(unsentSolves().map((u) => u.key)).toEqual(['level:1']);
  });

  it('reads a solve queued before a level could hold two', () => {
    localStorage.setItem(`${PREFIX}unsent:level:1`, JSON.stringify(facts({ seconds: 40 })));
    queueSolve('level:1', facts({ seconds: 20, superPenguin: true }));
    expect(waiting()).toEqual([facts({ seconds: 40 }), facts({ seconds: 20, superPenguin: true })]);
  });

  it('sends both, the earlier first', async () => {
    queueSolve('level:1', facts({ seconds: 40 }));
    queueSolve('level:1', facts({ seconds: 20, superPenguin: true }));
    // The round's own page sends its solve, the earlier one going first...
    const sent = server([200, 200]);
    await sendRound('level:1', facts({ seconds: 20, superPenguin: true }));
    expect(sent).toEqual([reportFor('level:1', facts({ seconds: 40 })), reportFor('level:1', facts({ seconds: 20, superPenguin: true }))]);
    expect(waiting()).toEqual([]);
  });
});

describe('sending solves', () => {
  beforeEach(() => noteSignedIn(ME));
  it('sends each one as it was played, and takes it off the queue', async () => {
    queueSolve('level:1', facts({ seconds: 30, superPenguin: true }));
    queueSolve('daily:2026-12-13', facts({ seconds: 50, lives: 1 }));
    const sent = server([200, 200]);
    expect(await sendUnsent()).toEqual({ sent: 2, signedOut: false });
    expect(sent).toEqual([
      { round: 'level:1', seconds: 30, mode: 'lives', lives: 3, hinted: false, superPenguin: true },
      { round: 'daily:2026-12-13', seconds: 50, mode: 'lives', lives: 1, hinted: false, superPenguin: false },
    ]);
    expect(unsentSolves()).toEqual([]);
  });

  it('stops when not signed in, and keeps the rest for later', async () => {
    queueSolve('level:1', facts());
    queueSolve('level:2', facts());
    server([], false);
    expect(await sendUnsent()).toEqual({ sent: 0, signedOut: true });
    // Still Pat's, for when they sign in again: the phone is still theirs until they sign out.
    expect(solves.entries().map((e) => e.owner)).toEqual([ME.id, ME.id]);
    expect(unsentSolves()).toHaveLength(2);
  });

  it('stops when the pass ran out on the way, and keeps the rest for later', async () => {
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

  it('gives up on one the leaderboard refuses, and carries on', async () => {
    queueSolve('level:1', facts());
    queueSolve('level:2', facts());
    server([400, 200]);
    expect(await sendUnsent()).toEqual({ sent: 1, signedOut: false });
    expect(unsentSolves()).toEqual([]);
  });
});

describe('solves played with nobody signed in', () => {
  it('go to whoever signs in next, marked claimed, so the leader bird keeps only those that can’t set them back', async () => {
    queueSolve('level:1', facts({ seconds: 30, playedAt: NOW }));
    const sent = server([200]);
    expect(await sendUnsent()).toEqual({ sent: 1, signedOut: false });
    expect(sent).toEqual([{ ...reportFor('level:1', facts({ seconds: 30, playedAt: NOW })), claimed: true }]);
    expect(unsentSolves()).toEqual([]);
  });

  it('stay the guest’s while nobody signs in', async () => {
    queueSolve('level:1', facts());
    server([], false);
    expect(await sendUnsent()).toEqual({ sent: 0, signedOut: true });
    expect(unsentSolves()).toHaveLength(1);
  });

  it('aren’t sent for someone else once a person is signed in, and theirs aren’t the next one’s', async () => {
    noteSignedIn(ME);
    queueSolve('level:1', facts({ seconds: 30 }));
    noteSignedIn({ ...ME, id: 'u-2' });
    const sent: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string, init: RequestInit) => {
        if (path === '/_webecke/me') return new Response(JSON.stringify({ user: { ...ME, id: 'u-2' } }));
        sent.push(JSON.parse(init.body as string));
        return new Response(JSON.stringify({ counted: true, solved: 1 }));
      }),
    );
    expect(await sendUnsent()).toEqual({ sent: 0, signedOut: false });
    expect(sent).toEqual([]);
    // Still waiting for its own player.
    noteSignedIn(ME);
    expect(unsentSolves()).toHaveLength(1);
  });
});

describe('which try the leader birds rank', () => {
  it('is each person’s best until you pick their first, and stays picked', () => {
    expect(loadAttempts()).toBe('best');
    saveAttempts('first');
    expect(loadAttempts()).toBe('first');
    saveAttempts('best');
    expect(loadAttempts()).toBe('best');
  });
});

describe('Supers Penguin, taken out', () => {
  it('drops queued solves that used it, keeping the rest', () => {
    localStorage.setItem(`${PREFIX}unsent:level:3`, JSON.stringify([{ ...facts({ seconds: 9, superPenguin: true }), supersPenguin: true }, facts({ seconds: 30 })]));
    localStorage.setItem(`${PREFIX}unsent:level:4`, JSON.stringify({ ...facts(), supersPenguin: true }));
    expect(unsentSolves()).toEqual([{ key: 'level:3', facts: facts({ seconds: 30 }) }]);
  });

  it('starts a round that used it over', () => {
    sessionStorage.setItem(`${PREFIX}round:level:1`, JSON.stringify({ ...round({ done: true, superPenguin: true }), supersPenguin: true, savedAt: NOW }));
    expect(loadGame('level:1', 5, NOW)).toBeNull();
  });
});
