// Pulse's account save (each chart's best play): reading it back, putting two together
// without going backwards, and keeping it through localSave on a phone's storage.
import { noteSignedIn, type KV } from '@webecke/sdk/offline';
import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../shared/pulse/chart';
import { GRADES } from '../shared/pulse/play';
import { PULSE_BESTS, chartKey, type Best, type Bests } from '../shared/pulse/save';
import { SONGS } from '../shared/pulse/songs';
import { SAVE_KEYS } from '../shared/saves';
import { localSave, type SaveDeps } from '../src/saves';

const { parse, merge } = PULSE_BESTS;
const KEY = SAVE_KEYS['pulse-bests'];
const CHARTS = SONGS.flatMap((s) => DIFFICULTIES.map((d) => chartKey(s.id, d)));
const first = chartKey(SONGS[0]!.id, 'easy');

function memory(): KV {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const best = (score: number, extra: Partial<Best> = {}): Best => ({ score, accuracy: score / 10_000, grade: 'A', fullCombo: false, allPerfect: false, at: '2026-12-19T18:00:00.000Z', ...extra });

function randomBests(rnd: () => number): Bests {
  const out: Bests = {};
  for (const k of CHARTS) {
    if (rnd() < 0.4) continue;
    out[k] = best(Math.floor(rnd() * 1_000_001), { grade: GRADES[Math.floor(rnd() * GRADES.length)]!, fullCombo: rnd() < 0.3, allPerfect: rnd() < 0.1 });
  }
  return out;
}

describe('Pulse’s bests: reading them back', () => {
  it('reads nothing, or junk, as no bests', () => {
    expect(parse(null)).toEqual({});
    expect(parse(undefined)).toEqual({});
    expect(parse('junk')).toEqual({});
    expect(parse([best(5)])).toEqual({});
    expect(merge({}, {})).toEqual({});
  });

  it('keeps only real charts and real plays, put right', () => {
    const got = parse({
      [first]: { score: 1_500_000.5, accuracy: 140, grade: 'S', fullCombo: 'yes', at: 7 },
      'gone:easy': best(10),
      [`${SONGS[0]!.id}:impossible`]: best(10),
      [chartKey(SONGS[0]!.id, 'hard')]: { score: 'lots', grade: 'A' },
      [chartKey(SONGS[0]!.id, 'master')]: { score: 10, grade: 'Z' },
    });
    expect(got).toEqual({ [first]: { score: 1_000_000, accuracy: 100, grade: 'S', fullCombo: false, allPerfect: false, at: '' } });
  });

  it('still reads bests kept before (with only a score and grade)', () => {
    expect(parse({ [first]: { score: 900_000, grade: 'S' } })[first]).toMatchObject({ score: 900_000, grade: 'S', fullCombo: false });
  });

  it('reads back what it kept, the same', () => {
    const rnd = seeded(3);
    for (let i = 0; i < 100; i++) {
      const b = randomBests(rnd);
      expect(parse(JSON.parse(JSON.stringify(parse(b))))).toEqual(parse(b));
    }
  });
});

describe('Pulse’s bests: putting two together', () => {
  it('keeps the higher score on each chart, and a full combo or all perfect from either', () => {
    const m = merge({ [first]: best(800_000, { fullCombo: true }) }, { [first]: best(900_000, { grade: 'S', at: 'later' }) });
    expect(m[first]).toEqual(best(900_000, { grade: 'S', at: 'later', fullCombo: true }));
  });

  it('never goes backwards', () => {
    const rnd = seeded(2026);
    for (let i = 0; i < 300; i++) {
      const [a, b] = [randomBests(rnd), randomBests(rnd)];
      const m = merge(a, b);
      for (const k of CHARTS) {
        const sides = [a[k], b[k]].filter((x): x is Best => !!x);
        if (!sides.length) {
          expect(m[k]).toBeUndefined();
          continue;
        }
        expect(m[k]!.score).toBe(Math.max(...sides.map((s) => s.score)));
        expect(m[k]!.fullCombo).toBe(sides.some((s) => s.fullCombo));
        expect(m[k]!.allPerfect).toBe(sides.some((s) => s.allPerfect));
      }
      expect(parse(JSON.parse(JSON.stringify(m)))).toEqual(m);
    }
  });
});

describe('Pulse’s bests on a phone', () => {
  it('keeps them through localSave, and hands an old phone’s to whoever signs in', () => {
    const kv = memory();
    const deps: Partial<SaveDeps> = { kv: () => kv, fetch: (async () => Promise.reject(new TypeError('Failed to fetch'))) as typeof fetch };
    // Kept before account saves, under the same key: the guest's.
    kv.setItem(KEY, JSON.stringify({ [first]: best(700_000) }));
    const save = localSave('pulse-bests', PULSE_BESTS, deps);
    expect(save.load()).toEqual({ [first]: best(700_000) });
    save.store({ ...save.load(), [chartKey(SONGS[0]!.id, 'hard')]: best(400_000) });
    noteSignedIn({ id: 'dev:ann@example.com', name: 'Ann', picture: null }, kv);
    expect(Object.keys(localSave('pulse-bests', PULSE_BESTS, deps).load()).sort()).toEqual([first, chartKey(SONGS[0]!.id, 'hard')].sort());
    expect(kv.getItem(KEY)).toBeNull();
  });
});
