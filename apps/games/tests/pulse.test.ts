// Pulse: its songs (shared/pulse/songs.ts), the charts cut from them (chart.ts) and judging a run (play.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DIFFICULTIES, LANES, chartsFor, makeChart, type Chart, type ChartNote } from '../shared/pulse/chart';
import { GRADES, HOLD_GRACE, WINDOWS, finished, gradeFor, judgementFor, liveAccuracy, median, newRun, press, release, resultOf, tick } from '../shared/pulse/play';
import { laneAt } from '../src/games/pulse/pads';
import { DEFAULT_SETTINGS, approachFor, bestOf, loadPick, loadSettings, recordPlay, saveSettings } from '../src/games/pulse/storage';
import { SONGS, STEPS_PER_BAR, checkSong, compose, degreeOf, midiOf, songById, songSeconds } from '../shared/pulse/songs';

describe('Pulse songs', () => {
  it('are written right: every bar 16 steps', () => {
    expect(SONGS.length).toBeGreaterThanOrEqual(3);
    for (const song of SONGS) expect(() => checkSong(song)).not.toThrow();
    expect(new Set(SONGS.map((s) => s.id)).size).toBe(SONGS.length);
    expect(songById('tide')?.name).toBe('Neon Tide');
    expect(songById('nope')).toBeUndefined();
  });

  it('catches a bar that is the wrong length', () => {
    const bad = { ...SONGS[0]!, sections: [{ ...SONGS[0]!.sections[1]!, melody: ['1-2-'] }] };
    expect(() => checkSong(bad)).toThrow(/melody/);
  });

  it('reads scale steps and turns them into notes', () => {
    expect(degreeOf('1')).toBe(0);
    expect(degreeOf('8')).toBe(7);
    expect(degreeOf('A')).toBe(9);
    expect(degreeOf('z')).toBe(-1);
    expect(degreeOf('-')).toBeNull();
    const c = { key: 60, scale: 'major' as const };
    expect([0, 2, 4, 7, -1].map((d) => midiOf(c, d))).toEqual([60, 64, 67, 72, 59]);
    expect(midiOf({ key: 57, scale: 'minor' }, 2)).toBe(60);
  });

  it('turn into notes that last about a minute and a quarter', () => {
    for (const song of SONGS) {
      const score = compose(song);
      expect(score.steps % STEPS_PER_BAR).toBe(0);
      expect(songSeconds(score)).toBeGreaterThan(55);
      expect(songSeconds(score)).toBeLessThan(100);
      expect(score.melody.length).toBeGreaterThan(50);
      expect(score.kicks.length).toBeGreaterThan(20);
      for (const m of score.melody) {
        expect(m.step + m.length).toBeLessThanOrEqual(score.steps);
        expect(m.length).toBeGreaterThanOrEqual(1);
      }
      for (const b of score.bass) expect(b.midi).toBeLessThanOrEqual(64);
    }
  });
});

function checkChart(chart: Chart, seconds: number) {
  const notes = chart.notes;
  expect(notes.length).toBeGreaterThan(30);
  notes.forEach((n, i) => {
    expect(n.id).toBe(i);
    expect(n.lane).toBeGreaterThanOrEqual(0);
    expect(n.lane).toBeLessThan(LANES);
    expect(n.end).toBeGreaterThanOrEqual(n.time);
    expect(n.end).toBeLessThan(seconds);
    if (n.kind === 'tap') expect(n.end).toBe(n.time);
    else expect(n.end - n.time).toBeGreaterThanOrEqual(0.45);
    if (i) expect(n.time).toBeGreaterThanOrEqual(notes[i - 1]!.time);
  });
  // The same pad is never asked for twice too close together, or while it's held.
  const byLane = new Map<number, ChartNote[]>();
  for (const n of notes) byLane.set(n.lane, [...(byLane.get(n.lane) ?? []), n]);
  for (const list of byLane.values()) {
    for (let i = 1; i < list.length; i++) expect(list[i]!.time - list[i - 1]!.end, `${chart.song.id} ${chart.difficulty}`).toBeGreaterThan(0.08);
  }
  // Pairs come two at a time, on different pads, never in a hold.
  const at = new Map<number, ChartNote[]>();
  for (const n of notes) at.set(n.time, [...(at.get(n.time) ?? []), n]);
  for (const group of at.values()) {
    expect(group.length).toBeLessThanOrEqual(2);
    if (group.length === 2) {
      expect(group.every((n) => n.pair)).toBe(true);
      expect(group[0]!.lane).not.toBe(group[1]!.lane);
    } else expect(group[0]!.pair).toBe(false);
  }
}

describe('Pulse charts', () => {
  for (const song of SONGS) {
    it(`${song.name}: four charts, each harder than the last`, () => {
      const charts = chartsFor(song);
      const seconds = songSeconds(compose(song));
      let notes = 0;
      let level = 0;
      for (const d of DIFFICULTIES) {
        const c = charts[d];
        checkChart(c, seconds);
        expect(c.notes.length, d).toBeGreaterThan(notes);
        expect(c.level, d).toBeGreaterThanOrEqual(level);
        expect(c.level).toBeLessThanOrEqual(15);
        notes = c.notes.length;
        level = c.level;
      }
      expect(charts.easy.notes.some((n) => n.pair)).toBe(false);
      expect(charts.normal.notes.some((n) => n.pair)).toBe(true);
      expect(charts.master.level).toBeGreaterThan(charts.easy.level + 4);
    });
  }

  it('come out the same every time', () => {
    const a = makeChart(SONGS[1]!, 'hard');
    const b = makeChart(SONGS[1]!, 'hard');
    expect(a.notes).toEqual(b.notes);
  });

  it('have holds, and easy goes at an easy pace', () => {
    expect(SONGS.every((s) => chartsFor(s).normal.notes.some((n) => n.kind === 'hold'))).toBe(true);
    for (const s of SONGS) {
      const easy = chartsFor(s).easy.notes;
      for (let i = 1; i < easy.length; i++) expect(easy[i]!.time - easy[i - 1]!.time).toBeGreaterThan(0.6);
    }
  });

  it('move round the ring a pad or two at a time on easy and normal', () => {
    for (const s of SONGS) {
      for (const d of ['easy', 'normal'] as const) {
        const notes = chartsFor(s)[d].notes;
        for (let i = 1; i < notes.length; i++) {
          if (notes[i]!.pair || notes[i - 1]!.pair) continue;
          const d1 = Math.abs(notes[i]!.lane - notes[i - 1]!.lane);
          expect(Math.min(d1, 8 - d1), `${s.id} ${d}`).toBeLessThanOrEqual(d === 'easy' ? 2 : 3);
        }
      }
    }
  });
});

/** A small chart by hand: taps on pads 0, 2 and 4, a hold on pad 6, then a pair. */
function tinyChart(): Chart {
  const notes: ChartNote[] = [
    { id: 0, time: 1, lane: 0, kind: 'tap', end: 1, pair: false },
    { id: 1, time: 1.5, lane: 2, kind: 'tap', end: 1.5, pair: false },
    { id: 2, time: 2, lane: 4, kind: 'tap', end: 2, pair: false },
    { id: 3, time: 3, lane: 6, kind: 'hold', end: 4, pair: false },
    { id: 4, time: 5, lane: 1, kind: 'tap', end: 5, pair: true },
    { id: 5, time: 5, lane: 5, kind: 'tap', end: 5, pair: true },
  ];
  return { song: SONGS[0]!, difficulty: 'easy', notes, level: 1, length: 5 };
}

describe('Pulse judging', () => {
  it('grades a press by how close it is', () => {
    expect(judgementFor(0)).toBe('perfect');
    expect(judgementFor(-WINDOWS.perfect)).toBe('perfect');
    expect(judgementFor(0.06)).toBe('great');
    expect(judgementFor(-0.12)).toBe('good');
    expect(judgementFor(0.2)).toBeNull();
  });

  it('a perfect run scores a million', () => {
    const run = newRun(tinyChart());
    for (const [lane, t] of [[0, 1], [2, 1.5], [4, 2], [6, 3]] as const) expect(press(run, lane, t)?.judgement).toBe('perfect');
    expect(tick(run, 3.5)).toEqual([]);
    expect(tick(run, 4).map((j) => j.judgement)).toEqual(['perfect']);
    expect(press(run, 1, 5)?.judgement).toBe('perfect');
    expect(press(run, 5, 5.01)?.judgement).toBe('perfect');
    expect(finished(run)).toBe(true);
    const r = resultOf(run);
    expect(r).toMatchObject({ score: 1_000_000, accuracy: 100, grade: 'S+', maxCombo: 6, fullCombo: true, allPerfect: true });
  });

  it('ignores a press on the wrong pad or too far off', () => {
    const run = newRun(tinyChart());
    expect(press(run, 3, 1)).toBeNull();
    expect(press(run, 0, 0.7)).toBeNull();
    expect(press(run, 0, 1.2)).toBeNull();
    expect(run.done.size).toBe(0);
  });

  it('counts early and late, and misses notes that go by', () => {
    const run = newRun(tinyChart());
    expect(press(run, 0, 0.93)?.judgement).toBe('great');
    expect(run.early).toBe(1);
    expect(press(run, 2, 1.62)?.judgement).toBe('good');
    expect(run.late).toBe(1);
    expect(run.combo).toBe(2);
    const missed = tick(run, 2.2);
    expect(missed.map((j) => [j.note.id, j.judgement])).toEqual([[2, 'miss']]);
    expect(run.combo).toBe(0);
    expect(run.maxCombo).toBe(2);
    expect(liveAccuracy(run)).toBeCloseTo((75 + 40) / 3);
  });

  it('a hold let go early loses a grade, or misses', () => {
    const early = newRun(tinyChart());
    press(early, 6, 3);
    expect(release(early, 6, 3.85)?.judgement).toBe('great');
    const tooEarly = newRun(tinyChart());
    press(tooEarly, 6, 3.02);
    expect(release(tooEarly, 6, 3.3)?.judgement).toBe('miss');
    const nearEnd = newRun(tinyChart());
    press(nearEnd, 6, 3.07);
    expect(release(nearEnd, 6, 4 - HOLD_GRACE / 2)?.judgement).toBe('great');
    // A hold never pressed misses like a tap.
    const never = newRun(tinyChart());
    expect(tick(never, 3.5).some((j) => j.note.id === 3 && j.judgement === 'miss')).toBe(true);
  });

  it('a held pad takes no other note until let go', () => {
    const run = newRun(tinyChart());
    expect(press(run, 6, 3)?.held).toBe(true);
    expect(press(run, 6, 3.05)).toBeNull();
    expect(tick(run, 3.9).some((j) => j.note.id === 3)).toBe(false);
    expect(run.holding.size).toBe(1);
  });

  it('grades the score', () => {
    expect(gradeFor(1_000_000)).toBe('S+');
    expect(gradeFor(960_000)).toBe('S');
    expect(gradeFor(900_000)).toBe('A');
    expect(gradeFor(812_000)).toBe('B');
    expect(gradeFor(700_000)).toBe('C');
    expect(gradeFor(0)).toBe('D');
    expect(GRADES).toHaveLength(6);
  });

  it('plays a whole chart: pressing every note on time gets an all perfect', () => {
    for (const song of SONGS) {
      const chart = chartsFor(song).master;
      const run = newRun(chart);
      for (const n of chart.notes) {
        tick(run, n.time);
        const p = press(run, n.lane, n.time);
        expect(p?.note.id, `${song.id} note ${n.id}`).toBe(n.id);
      }
      tick(run, chart.length + 1);
      expect(resultOf(run)).toMatchObject({ score: 1_000_000, allPerfect: true });
    }
  });

  it('a run with no presses misses everything', () => {
    const chart = chartsFor(SONGS[2]!).hard;
    const run = newRun(chart);
    tick(run, chart.length + 1);
    expect(resultOf(run)).toMatchObject({ score: 0, grade: 'D', fullCombo: false });
    expect(run.counts.miss).toBe(chart.notes.length);
  });
});

describe('Pulse on the page', () => {
  it('finds the pad from where you touch, round the middle', () => {
    expect(laneAt(0.5, 0.1)).toBe(0); // top
    expect(laneAt(0.9, 0.5)).toBe(2); // right
    expect(laneAt(0.5, 0.9)).toBe(4); // bottom
    expect(laneAt(0.1, 0.5)).toBe(6); // left
    expect(laneAt(0.85, 0.15)).toBe(1); // top right
    expect(laneAt(0.15, 0.15)).toBe(7); // top left
    // The very middle is no pad, unless a finger is already on one.
    expect(laneAt(0.5, 0.5)).toBeNull();
    expect(laneAt(0.5, 0.5, 3)).toBe(3);
  });

  it('keeps a sliding finger on its pad until it is well over the next', () => {
    // 25° clockwise of the top: past halfway to pad 1 (22.5°), but not far enough to switch.
    const at = (deg: number) => [0.5 + 0.4 * Math.sin((deg * Math.PI) / 180), 0.5 - 0.4 * Math.cos((deg * Math.PI) / 180)] as const;
    expect(laneAt(...at(25))).toBe(1);
    expect(laneAt(...at(25), 0)).toBe(0);
    expect(laneAt(...at(35), 0)).toBe(1);
    // Across the top, from the last pad to the first.
    expect(laneAt(...at(-25), 0)).toBe(0);
    expect(laneAt(...at(-40), 0)).toBe(7);
  });

  it('reads the timing check by its middle tap', () => {
    expect(median([])).toBe(0);
    expect(median([40, 10, 30])).toBe(30);
    expect(median([10, 20, 30, 400])).toBe(25);
  });

  it('faster speeds bring notes in sooner', () => {
    expect(approachFor(10)).toBeLessThan(approachFor(1));
    expect(approachFor(10)).toBeGreaterThan(0.3);
  });
});

/** The browser's localStorage, in memory. */
class MemoryStorage {
  private items = new Map<string, string>();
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

describe('Pulse on the phone', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new MemoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('keeps settings, and fixes ones that are broken or out of range', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    saveSettings({ speed: 8, offset: 35, hitSounds: false, volume: 0.5 });
    expect(loadSettings()).toEqual({ speed: 8, offset: 35, hitSounds: false, volume: 0.5 });
    localStorage.setItem('games:pulse:v1:settings', JSON.stringify({ speed: 99, offset: -9000, hitSounds: 'yes', volume: 'loud' }));
    expect(loadSettings()).toEqual({ speed: 10, offset: -250, hitSounds: true, volume: DEFAULT_SETTINGS.volume });
    localStorage.setItem('games:pulse:v1:settings', '{not json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps the best play of each chart, and a full combo once got', () => {
    const chart = chartsFor(SONGS[0]!).easy;
    const perfect = newRun(chart);
    for (const n of chart.notes) {
      tick(perfect, n.time);
      press(perfect, n.lane, n.time);
    }
    tick(perfect, chart.length + 1);
    const none = newRun(chart);
    tick(none, chart.length + 1);

    expect(bestOf('lights', 'easy')).toBeNull();
    expect(recordPlay('lights', 'easy', resultOf(none))).toBe(true);
    expect(recordPlay('lights', 'easy', resultOf(perfect))).toBe(true);
    expect(recordPlay('lights', 'easy', resultOf(none))).toBe(false);
    expect(bestOf('lights', 'easy')).toMatchObject({ score: 1_000_000, grade: 'S+', fullCombo: true, allPerfect: true });
    expect(bestOf('lights', 'hard')).toBeNull();
  });

  it('remembers the song and level picked, but not one that doesn’t exist', () => {
    expect(loadPick()).toEqual({ song: SONGS[0]!.id, difficulty: 'easy' });
    localStorage.setItem('games:pulse:v1:pick', JSON.stringify({ song: 'comet', difficulty: 'master' }));
    expect(loadPick()).toEqual({ song: 'comet', difficulty: 'master' });
    localStorage.setItem('games:pulse:v1:pick', JSON.stringify({ song: 'gone', difficulty: 'impossible' }));
    expect(loadPick()).toEqual({ song: SONGS[0]!.id, difficulty: 'easy' });
  });
});
