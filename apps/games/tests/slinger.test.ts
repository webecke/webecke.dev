// Spell Slinger's rules, and reading drawn runes.
import { describe, expect, it } from 'vitest';
import { plausible } from '../shared/arcade';
import { DAZE_MS, MAGE, RUNES, cast, choose, canCast, newRun, nova, readRune, step, waveSize, type Creature, type Point, type SlingerState } from '../shared/slinger';

const creature = (s: SlingerState, runes: Creature['runes'], extra: Partial<Creature> = {}): Creature => {
  const c: Creature = { id: s.nextId++, x: 300, y: 100, runes, speed: 40, ...extra };
  s.creatures.push(c);
  return c;
};

/** A field with nothing coming. */
function quiet(seed = 1): SlingerState {
  const s = newRun(seed);
  s.toSpawn = 0;
  return s;
}

/** Plays a perfect mage: casts whatever front rune is most common, whenever it can. Picks the first boon. */
function play(s: SlingerState, ms: number) {
  const end = s.t + ms;
  while (s.t < end && s.phase !== 'dead') {
    if (s.phase === 'boon') choose(s, s.offer[0]!);
    step(s, 16);
    const near = s.creatures.filter((c) => c.y > 200);
    if (near.length && canCast(s)) {
      const counts = RUNES.map((r) => near.filter((c) => c.runes[0] === r).length);
      cast(s, RUNES[counts.indexOf(Math.max(...counts))]!);
    }
  }
}

describe('a run', () => {
  it('comes from the seed', () => {
    const a = newRun(5);
    const b = newRun(5);
    play(a, 60_000);
    play(b, 60_000);
    expect(a).toEqual(b);
  });

  it('ends when creatures get through', () => {
    const s = newRun(2);
    for (let i = 0; i < 10_000 && s.phase !== 'dead'; i++) step(s, 16);
    expect(s.phase).toBe('dead');
    expect(s.wave).toBe(1);
  });

  it('goes wave after wave for a good mage, and the score makes sense', () => {
    const s = newRun(9);
    play(s, 3 * 60_000);
    expect(s.wave).toBeGreaterThan(5);
    expect(s.kills).toBeGreaterThan(40);
    expect(plausible('slinger', s.score, s.wave, Math.round(s.t / 1000))).toBe(true);
  });

  it('sends the whole wave, then stops for a boon, then starts the next', () => {
    const s = newRun(3);
    let spawned = 0;
    const seen = new Set<number>();
    while (s.phase === 'play') {
      step(s, 16);
      for (const c of s.creatures) if (!seen.has(c.id)) (seen.add(c.id), spawned++);
      for (const c of [...s.creatures]) if (c.y > 300) cast(s, c.runes[0]!);
      if (s.t > 120_000) break;
    }
    expect(spawned).toBe(waveSize(1));
    expect(s.phase).toBe('boon');
    expect(new Set(s.offer).size).toBe(3);
    choose(s, s.offer[0]!);
    expect([s.phase, s.wave, s.toSpawn]).toEqual(['play', 2, waveSize(2)]);
  });
});

describe('casting', () => {
  it('strips the rune off every creature showing it, and beats the ones left bare', () => {
    const s = quiet();
    const a = creature(s, ['line', 'circle']);
    const b = creature(s, ['line']);
    const c = creature(s, ['circle', 'line']);
    cast(s, 'line');
    expect(a.runes).toEqual(['circle']);
    expect(s.creatures).not.toContain(b);
    expect(c.runes).toEqual(['circle', 'line']);
    expect(s.kills).toBe(1);
    // Two hit at once: 10 × 2 each, plus 20 for beating one on wave 1.
    expect(s.score).toBe(20 + 20 + 20);
    cast(s, 'circle');
    expect(a.runes).toEqual([]);
    expect(s.kills).toBe(2);
  });

  it('a spell that hits nothing dazes you, unless your mind is calm', () => {
    const s = quiet();
    creature(s, ['vee']);
    cast(s, 'line');
    expect(s.events).toEqual([{ type: 'misfire', rune: 'line' }]);
    expect(canCast(s)).toBe(false);
    cast(s, 'vee');
    expect(s.creatures).toHaveLength(1);
    step(s, DAZE_MS);
    cast(s, 'vee');
    expect(s.creatures).toHaveLength(0);

    const calm = quiet();
    calm.calm = true;
    creature(calm, ['vee']);
    cast(calm, 'line');
    expect(canCast(calm)).toBe(true);
  });

  it('a creature that reaches you costs a heart; a ward blocks one', () => {
    const s = quiet();
    s.ward = 1;
    creature(s, ['line'], { x: MAGE.x, y: MAGE.y - 70, speed: 100 });
    creature(s, ['line'], { x: MAGE.x, y: MAGE.y - 70, speed: 100 });
    for (let i = 0; i < 20; i++) step(s, 16);
    expect([s.hearts, s.ward]).toEqual([2, 0]);
  });

  it('a nova strips everything’s front rune', () => {
    const s = quiet();
    creature(s, ['line', 'vee']);
    creature(s, ['circle']);
    nova(s);
    expect(s.creatures).toHaveLength(2); // Nothing happens without a charge.
    s.novas = 1;
    nova(s);
    expect(s.creatures.map((c) => c.runes)).toEqual([['vee']]);
    expect(s.novas).toBe(0);
  });
});

/** Points along a path through the corners, with a little wobble, as a finger draws. */
function stroke(corners: Point[], wobble = 2, seed = 1): Point[] {
  const out: Point[] = [];
  let r = seed;
  const noise = () => ((r = (r * 9301 + 49297) % 233280) / 233280 - 0.5) * 2 * wobble;
  for (let i = 1; i < corners.length; i++) {
    const a = corners[i - 1]!;
    const b = corners[i]!;
    for (let t = 0; t < 1; t += 0.1) out.push({ x: a.x + (b.x - a.x) * t + noise(), y: a.y + (b.y - a.y) * t + noise() });
  }
  out.push(corners[corners.length - 1]!);
  return out;
}

function circle(cx: number, cy: number, r: number, turns = 1, start = 0): Point[] {
  return Array.from({ length: 40 }, (_, i) => {
    const a = start + (i / 39) * Math.PI * 2 * turns;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.9 };
  });
}

describe('reading runes', () => {
  it('reads lines, any way they go', () => {
    expect(readRune(stroke([{ x: 0, y: 0 }, { x: 200, y: 0 }]))).toBe('line');
    expect(readRune(stroke([{ x: 0, y: 200 }, { x: 0, y: 0 }]))).toBe('line');
    expect(readRune(stroke([{ x: 0, y: 0 }, { x: 150, y: 120 }], 6))).toBe('line');
  });

  it('reads circles, even ones that don’t quite close or go a bit too far', () => {
    expect(readRune(circle(100, 100, 80))).toBe('circle');
    expect(readRune(circle(100, 100, 80, 0.9))).toBe('circle');
    expect(readRune(circle(100, 100, 80, 1.15, 2))).toBe('circle');
    // Drawn by a shaky finger, with points bunched where it slowed down.
    let r = 3;
    const shaky = Array.from({ length: 70 }, (_, i) => {
      const a = (i / 69) ** 1.3 * Math.PI * 2 * 0.95;
      r = (r * 9301 + 49297) % 233280;
      const j = (r / 233280 - 0.5) * 6;
      return { x: 100 + Math.cos(a) * (70 + j), y: 100 + Math.sin(a) * (60 + j) };
    });
    expect(readRune(shaky)).toBe('circle');
  });

  it('reads a V at any angle', () => {
    expect(readRune(stroke([{ x: 0, y: 0 }, { x: 60, y: 140 }, { x: 120, y: 0 }]))).toBe('vee');
    expect(readRune(stroke([{ x: 0, y: 140 }, { x: 60, y: 0 }, { x: 120, y: 140 }]))).toBe('vee');
    expect(readRune(stroke([{ x: 140, y: 0 }, { x: 0, y: 60 }, { x: 140, y: 120 }], 4))).toBe('vee');
  });

  it('reads nothing from a tap or a scribble', () => {
    expect(readRune([{ x: 5, y: 5 }])).toBeNull();
    expect(readRune(stroke([{ x: 0, y: 0 }, { x: 10, y: 3 }]))).toBeNull();
    expect(readRune(stroke([{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }, { x: 100, y: 0 }, { x: 0, y: 50 }]))).toBeNull();
  });
});
