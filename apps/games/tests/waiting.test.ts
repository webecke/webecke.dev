// What waits on the phone to go to the server (src/waiting.ts), for Birdle, Tack and the
// arcade games, and Star Slice's levels finished for each person on the phone.
import { noteSignedIn } from '@webecke/sdk/offline';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArcadeReport } from '../shared/arcade';
import type { BirdleReport } from '../shared/birdle-board';
import type { ComputerResult } from '../shared/tack/online';
import { queueRun, unsentRuns } from '../src/games/arcade/storage';
import { sendRuns } from '../src/games/arcade/sync';
import { queueResult as queueDay, unsentResults as waitingDays } from '../src/games/birdle/storage';
import { sendResults as sendDays } from '../src/games/birdle/sync';
import { loadDone, saveDone } from '../src/games/starslice/storage';
import { queueResult as queueGame, results as tackResults, unsentResults as waitingGames } from '../src/games/tack/storage';
import { api } from '../src/api';
import { waiting } from '../src/waiting';

/** The browser's localStorage, in memory. */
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

const PAT = { id: 'u-pat', name: 'Pat', email: 'pat@example.com', picture: null };
const SAM = { id: 'u-sam', name: 'Sam', email: 'sam@example.com', picture: null };
const names = () => [...Array(localStorage.length).keys()].map((i) => localStorage.key(i)!).sort();

/**
 * fetch(): the gate says `who` is signed in (null: nobody; 'offline': no signal), and each
 * POST gets the next status in `statuses` (0: no signal). Returns the bodies that arrived.
 */
function server(who: typeof PAT | null | 'offline', statuses: number[] = []) {
  const sent: { path: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/_webecke/me') {
        if (who === 'offline') throw new TypeError('Failed to fetch');
        return new Response(JSON.stringify({ user: who }));
      }
      const status = statuses.shift() ?? 200;
      if (status === 0) throw new TypeError('Failed to fetch');
      sent.push({ path, body: JSON.parse(init!.body as string) });
      return new Response(JSON.stringify(status === 200 ? {} : { error: 'no' }), { status });
    }),
  );
  return sent;
}

const day = (d: string, extra: Partial<BirdleReport> = {}): BirdleReport => ({ day: d, guesses: ['crane', 'slate'], ...extra });
const run = (d: string, score: number): ArcadeReport => ({ game: 'dash', day: d, score, reached: 3, seconds: 60, playedAt: 1 }) as ArcadeReport;
const game = (n: number): ComputerResult => ({ id: `6f1c2a4e-1b2c-4d3e-8f9a-0b1c2d3e4f5${n}`, variant: 'classic', level: 'easy', mark: 'X', moves: [0, 3, 1, 4, 2] });

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal('localStorage', new MemoryStorage());
});

describe('the queue (src/waiting.ts)', () => {
  const isNote = (v: unknown): v is { n: number } => typeof (v as { n?: unknown })?.n === 'number';

  it('sends what was played while signed in to that person, unmarked', async () => {
    noteSignedIn(PAT);
    const q = waiting('notes', { isBody: isNote });
    q.add('a', { n: 1 });
    const sent: unknown[] = [];
    server(PAT);
    expect(await q.send(async (b) => void sent.push(b))).toBe(1);
    expect(sent).toEqual([{ n: 1 }]);
    expect(q.list()).toEqual([]);
  });

  it('marks the guest’s as claimed when the next person signs in', async () => {
    const q = waiting('notes', { isBody: isNote });
    q.add('a', { n: 1 });
    const sent: unknown[] = [];
    server(PAT);
    expect(await q.send(async (b) => void sent.push(b))).toBe(1);
    expect(sent).toEqual([{ n: 1, claimed: true }]);
  });

  it('never sends one person’s for another', async () => {
    noteSignedIn(PAT);
    const q = waiting('notes', { isBody: isNote });
    q.add('a', { n: 1 });
    const sent: unknown[] = [];
    server(SAM);
    expect(await q.send(async (b) => void sent.push(b))).toBe(0);
    expect(sent).toEqual([]);
    // Pat's is still there for Pat.
    noteSignedIn(PAT);
    expect(q.list()).toEqual([{ n: 1 }]);
  });

  it('keeps everything when nobody is signed in or there’s no signal', async () => {
    const q = waiting('notes', { isBody: isNote });
    q.add('a', { n: 1 });
    const post = vi.fn(async () => {});
    server(null);
    expect(await q.send(post)).toBe(0);
    server('offline');
    expect(await q.send(post)).toBe(0);
    expect(post).not.toHaveBeenCalled();
    expect(q.list()).toEqual([{ n: 1 }]);
  });

  it('moves what waited before the outbox in, as the guest’s, and takes it from where it was', () => {
    localStorage.setItem('old', JSON.stringify([{ n: 1 }, { n: 2 }]));
    const moveOld = vi.fn((add: (id: string, body: { n: number }) => void) => {
      for (const b of JSON.parse(localStorage.getItem('old') ?? '[]') as { n: number }[]) add(String(b.n), b);
      localStorage.removeItem('old');
    });
    const q = waiting('notes', { isBody: isNote, moveOld });
    noteSignedIn(PAT);
    expect(q.list()).toEqual([{ n: 1 }, { n: 2 }]);
    expect(names()).toEqual(['webecke:known-user:v1', 'webecke:outbox:v1:notes']);
    expect(q.list()).toEqual([{ n: 1 }, { n: 2 }]);
  });
});

describe('Birdle’s finished days', () => {
  it('keeps the first finish of a day, and sends oldest first', async () => {
    noteSignedIn(PAT);
    queueDay(day('2026-12-14'));
    queueDay(day('2026-12-14', { guesses: ['other'] }));
    queueDay(day('2026-12-13'));
    expect(waitingDays().map((d) => [d.day, d.guesses[0]])).toEqual([
      ['2026-12-13', 'crane'],
      ['2026-12-14', 'crane'],
    ]);
    const sent = server(PAT);
    expect(await sendDays()).toBe(2);
    expect(sent.map((s) => [s.path, s.body.day])).toEqual([
      ['/api/birdle/results', '2026-12-14'],
      ['/api/birdle/results', '2026-12-13'],
    ]);
    expect(waitingDays()).toEqual([]);
  });

  it('moves days that waited under unsent:<day> in, for the next person to sign in', async () => {
    localStorage.setItem('games:birdle:v1:unsent:2026-12-12', JSON.stringify(day('2026-12-12')));
    localStorage.setItem('games:birdle:v1:stats', '{}');
    expect(waitingDays()).toEqual([day('2026-12-12')]);
    expect(names()).toEqual(['games:birdle:v1:stats', 'webecke:outbox:v1:birdle-results']);
    const sent = server(PAT);
    expect(await sendDays()).toBe(1);
    expect(sent[0]!.body).toEqual({ ...day('2026-12-12'), claimed: true });
  });

  it('stops at a 401 and keeps the rest, and drops one turned down for good', async () => {
    noteSignedIn(PAT);
    queueDay(day('2026-12-12'));
    queueDay(day('2026-12-13'));
    queueDay(day('2026-12-14'));
    server(PAT, [400, 401]);
    expect(await sendDays()).toBe(0);
    expect(waitingDays().map((d) => d.day)).toEqual(['2026-12-13', '2026-12-14']);
  });
});

describe('Tack’s games against the computer', () => {
  it('moves the old list in, and sends each for whoever played it', async () => {
    localStorage.setItem('games:tack:v1:unsent', JSON.stringify([game(1)]));
    noteSignedIn(PAT);
    queueGame(game(2));
    expect(waitingGames().map((g) => g.id)).toEqual([game(1).id, game(2).id]);
    expect(names()).not.toContain('games:tack:v1:unsent');
    const sent = server(PAT);
    // As sendResults in src/games/tack/api.ts sends them (that file is the page's, with sign-in).
    expect(await tackResults.send((r) => api('/api/tack/computer', { method: 'POST', body: JSON.stringify(r) }))).toBe(2);
    expect(sent.map((s) => s.body)).toEqual([{ ...game(1), claimed: true }, game(2)]);
  });
});

describe('the arcade games’ runs', () => {
  it('keeps each day’s best, moves old ones in, and sends them for whoever is signed in', async () => {
    localStorage.setItem('games:dash:v1:unsent:2026-12-12', JSON.stringify(run('2026-12-12', 50)));
    noteSignedIn(PAT);
    queueRun(run('2026-12-13', 10));
    queueRun(run('2026-12-13', 30));
    queueRun(run('2026-12-13', 20));
    expect(unsentRuns('dash').map((r) => [r.day, r.score])).toEqual([
      ['2026-12-12', 50],
      ['2026-12-13', 30],
    ]);
    const sent = server(PAT);
    expect(await sendRuns('dash')).toBe(2);
    expect(sent.map((s) => [s.path, s.body.score, s.body.claimed])).toEqual([
      ['/api/dash/scores', 50, true],
      ['/api/dash/scores', 30, undefined],
    ]);
  });
});

describe('Star Slice’s levels finished', () => {
  it('are each person’s own on a shared phone', () => {
    noteSignedIn(PAT);
    saveDone(5);
    noteSignedIn(SAM);
    expect(loadDone()).toBe(0);
    saveDone(2);
    noteSignedIn(PAT);
    expect(loadDone()).toBe(5);
  });

  it('played signed out go to the next person who signs in, if further than theirs', () => {
    noteSignedIn(PAT);
    saveDone(3);
    noteSignedIn(null);
    saveDone(7);
    noteSignedIn(PAT);
    expect(loadDone()).toBe(7);
    // The guest's is gone: the next person doesn't get it too.
    noteSignedIn(SAM);
    expect(loadDone()).toBe(0);
  });

  it('never set someone back', () => {
    noteSignedIn(null);
    saveDone(2);
    noteSignedIn(PAT);
    saveDone(9);
    noteSignedIn(null);
    saveDone(1);
    noteSignedIn(PAT);
    expect(loadDone()).toBe(9);
  });

  it('keep what was there before people had their own, as the guest’s', () => {
    localStorage.setItem('games:starslice:v1:done', '4');
    noteSignedIn(PAT);
    expect(loadDone()).toBe(4);
  });
});
