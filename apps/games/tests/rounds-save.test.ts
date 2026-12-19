// Rounds' account saves (shared/rounds/save.ts): progress and written cases, read back,
// put together without going backwards, and a trip through the phone and the account.
import type { WebeckeUser } from '@webecke/sdk';
import { noteSignedIn, type KV } from '@webecke/sdk/offline';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../shared/lowstar/tower';
import { CASES } from '../shared/rounds/cases';
import { choose, emptyProgress, record, startRun, type Progress, type RoundsCase } from '../shared/rounds/rules';
import { ROUNDS_CUSTOM, ROUNDS_PROGRESS } from '../shared/rounds/save';
import { SAVE_KEYS } from '../shared/saves';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { localSave, syncSaves, type SaveDeps } from '../src/saves';
import { testDb } from './d1';

const ann = { id: 'dev:ann@example.com', name: 'ann', email: 'ann@example.com', picture: null, groups: [], role: 'member' } as unknown as WebeckeUser;
const roundTrip = <T>(spec: { parse(raw: unknown): T }, x: unknown) => spec.parse(JSON.parse(JSON.stringify(spec.parse(x))));

const written = (id: string, title = 'A written case'): RoundsCase => ({
  id,
  title,
  diagnosis: 'Testitis',
  cards: [
    {
      id: 'a',
      text: 'What now?',
      left: { label: 'Wait', verdict: 'dangerous', why: 'No.', effects: { stability: -60 } },
      right: { label: 'Treat', verdict: 'best', why: 'Yes.' },
    },
  ],
});

/** Progress after playing random choices through random cases. */
function play(from: Progress, rng: () => number, cases: number): Progress {
  let p = from;
  for (let i = 0; i < cases; i++) {
    const c = CASES[Math.floor(rng() * CASES.length)]!;
    let run = startRun(c);
    while (!run.ended) run = choose(c, run, rng() < 0.7 ? 'right' : 'left');
    p = record(p, c, run).progress;
  }
  return p;
}

function noWorse(m: Progress, x: Progress) {
  for (const [id, c] of Object.entries(x.cases)) {
    const got = m.cases[id]!;
    expect(got.attempts, id).toBeGreaterThanOrEqual(c.attempts);
    expect(got.completions, id).toBeGreaterThanOrEqual(c.completions);
    expect(got.best, id).toBeGreaterThanOrEqual(c.best);
  }
  for (const [d, x2] of Object.entries(x.diagnoses)) {
    const got = m.diagnoses[d]!;
    expect(got.attempts, d).toBeGreaterThanOrEqual(x2.attempts);
    expect(got.best, d).toBeGreaterThanOrEqual(x2.best);
    if (x2.mastered) expect(got.mastered, d).toBe(true);
  }
}

describe('Rounds progress as an account save', () => {
  const { parse, merge } = ROUNDS_PROGRESS;

  it('gives empty progress for nothing or junk', () => {
    for (const raw of [null, undefined, 'junk', 7, [], { cases: 'x', diagnoses: [] }]) expect(parse(raw)).toEqual(emptyProgress());
    expect(merge(emptyProgress(), emptyProgress())).toEqual(emptyProgress());
  });

  it('puts odd values right, and reads back what it wrote', () => {
    const raw = {
      cases: { dka: { attempts: 3.9, completions: -1, best: 2 }, junk: 'x', constructor: { attempts: 2, completions: 1, best: 0.5 } },
      diagnoses: { DKA: { attempts: 'many', best: 0.75, mastered: 'yes' }, Sepsis: { attempts: 1, best: -3, mastered: true } },
    };
    const p = parse(raw);
    expect(p).toEqual({
      cases: { dka: { attempts: 3, completions: 0, best: 1 }, constructor: { attempts: 2, completions: 1, best: 0.5 } },
      diagnoses: { DKA: { attempts: 0, best: 0.75, mastered: false }, Sepsis: { attempts: 1, best: 0, mastered: true } },
    });
    expect(roundTrip(ROUNDS_PROGRESS, raw)).toEqual(p);
    // A case called after something every object has still merges as a number.
    expect(merge(p, p).cases.constructor).toEqual({ attempts: 2, completions: 1, best: 0.5 });
  });

  it('reads progress from before account saves as it was', () => {
    const p = play(emptyProgress(), makeRng(4), 30);
    expect(parse(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('never goes backwards, for many pairs played apart', () => {
    const rng = makeRng(77);
    for (let i = 0; i < 150; i++) {
      const start = play(emptyProgress(), rng, Math.floor(rng() * 10));
      const a = parse(play(start, rng, Math.floor(rng() * 15)));
      const b = parse(play(i % 4 === 0 ? emptyProgress() : start, rng, Math.floor(rng() * 15)));
      for (const m of [merge(a, b), merge(b, a)]) {
        noWorse(m, a);
        noWorse(m, b);
        expect(roundTrip(ROUNDS_PROGRESS, m)).toEqual(m);
      }
    }
  });
});

describe('Rounds’ written cases as an account save', () => {
  const { parse, merge } = ROUNDS_CUSTOM;

  it('gives no cases for nothing or junk', () => {
    for (const raw of [null, undefined, 'junk', {}, 3]) expect(parse(raw)).toEqual([]);
    expect(merge([], [])).toEqual([]);
  });

  it('keeps only cases that check out and aren’t built in, one per id', () => {
    const builtIn = CASES[0]!;
    const raw = [written('mine'), { id: 'broken' }, builtIn, written('mine', 'Edited'), 'x', written('other')];
    expect(parse(raw)).toEqual([written('mine', 'Edited'), written('other')]);
    expect(roundTrip(ROUNDS_CUSTOM, raw)).toEqual(parse(raw));
  });

  it('keeps every case either phone wrote, b’s where both have one', () => {
    const rng = makeRng(9);
    for (let i = 0; i < 100; i++) {
      const pick = () => Array.from({ length: Math.floor(rng() * 6) }, () => written(`c${Math.floor(rng() * 8)}`, `v${Math.floor(rng() * 3)}`));
      const a = parse(pick());
      const b = parse(pick());
      const m = merge(a, b);
      const ids = m.map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const c of a) expect(ids).toContain(c.id);
      for (const c of b) expect(m.find((x) => x.id === c.id)).toEqual(c);
      expect(roundTrip(ROUNDS_CUSTOM, m)).toEqual(m);
    }
  });
});

describe('Rounds on the phone and in the account', () => {
  it('keeps a guest’s progress and cases from before, hands them to whoever signs in, and gives them to their other phone', async () => {
    const { db } = testDb();
    const env = { DB: db } as unknown as Env;
    const phone = () => {
      const data = new Map<string, string>();
      const kv: KV = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
      const deps: Partial<SaveDeps> = {
        kv: () => kv,
        fetch: (async (input: RequestInfo | URL, init?: RequestInit) => routeApi(new Request(`https://games.webecke.dev${String(input)}`, init), env, ann, new Date())) as typeof fetch,
      };
      return { kv, deps };
    };
    const one = phone();
    const progress = play(emptyProgress(), makeRng(1), 12);
    one.kv.setItem(SAVE_KEYS['rounds-progress'], JSON.stringify(progress));
    one.kv.setItem(SAVE_KEYS['rounds-custom'], JSON.stringify([written('mine'), { id: 'broken' }]));
    const p1 = localSave('rounds-progress', ROUNDS_PROGRESS, one.deps);
    const c1 = localSave('rounds-custom', ROUNDS_CUSTOM, one.deps);
    expect(p1.load()).toEqual(progress);
    expect(c1.load()).toEqual([written('mine')]);

    noteSignedIn(ann, one.kv);
    expect(p1.load()).toEqual(progress);
    expect(c1.load()).toEqual([written('mine')]);
    expect(await syncSaves(one.deps)).toBe('done');

    const two = phone();
    noteSignedIn(ann, two.kv);
    expect(await syncSaves(two.deps)).toBe('done');
    expect(localSave('rounds-progress', ROUNDS_PROGRESS, two.deps).load()).toEqual(progress);
    expect(localSave('rounds-custom', ROUNDS_CUSTOM, two.deps).load()).toEqual([written('mine')]);

    // Starting over on phone two goes up to the account, as it carried on from there.
    const p2 = localSave('rounds-progress', ROUNDS_PROGRESS, two.deps);
    p2.load();
    p2.store(emptyProgress());
    expect(await syncSaves(two.deps)).toBe('done');
    expect(await syncSaves(one.deps)).toBe('done');
    expect(p1.load()).toEqual(emptyProgress());
  });
});
