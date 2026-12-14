// Rune Duel's rules: every rune against every other, mana, the arena's bite, places, and the computer wizards.
import { describe, expect, it } from 'vitest';
import {
  DECAY_FROM,
  MAX_HP,
  START_MANA,
  botPick,
  checkPick,
  choices,
  newGame,
  parsePick,
  pick,
  runeDuel,
  viewFor,
  type Pick,
  type RuneId,
  type State,
} from '../shared/runes';

const P = (rune: RuneId, target: number | null = null): Pick => ({ rune, target });
const at = (rune: RuneId, target: number) => P(rune, target);

/** One round of a duel: wizard 0 casts a, wizard 1 casts b. */
function round(s: State, ...picks: Pick[]): State {
  let out: State = s;
  picks.forEach((p, i) => {
    const r = pick(out, i, p);
    if ('error' in r) throw new Error(r.error);
    out = r;
  });
  return out;
}

/** A duel with plenty of mana, so any rune can be cast. */
function rich(seats = 2): State {
  const s = newGame(seats);
  return { ...s, wizards: s.wizards.map((w) => ({ ...w, mana: 10 })) };
}

/** One round where only these wizards pick (the rest are out). */
function picks(s: State, by: Record<number, Pick>): State {
  let out = s;
  for (const [i, p] of Object.entries(by)) {
    const r = pick(out, Number(i), p);
    if ('error' in r) throw new Error(r.error);
    out = r;
  }
  return out;
}

describe('a round', () => {
  it('waits for every pick, and keeps them secret until it goes off', () => {
    let s = newGame(2);
    s = round(s, P('focus'));
    expect(s.round).toBe(1);
    expect(viewFor(s, 1, 0).wizards[0]!.picked).toBe(true);
    expect(viewFor(s, 1, 0).yourPick).toBeNull();
    expect(viewFor(s, 0, 0).yourPick).toEqual(P('focus'));
    expect(JSON.stringify(viewFor(s, 1, 0))).not.toContain('focus');
    expect(JSON.stringify(viewFor(s, null, 0))).not.toContain('focus');
    const r = pick(s, 0, P('ward'));
    expect(r).toEqual({ error: 'You’ve picked this round already.' });
    const done = pick(s, 1, at('spark', 0));
    expect('error' in done).toBe(false);
    expect((done as State).round).toBe(2);
    expect((done as State).log[0]!.cast).toEqual(['focus', 'spark']);
  });

  it('refuses runes you can’t afford, attacks without a target, and aiming at yourself', () => {
    const s = newGame(2);
    expect(checkPick(s, 0, at('storm', 1))).toMatch(/mana/);
    expect(checkPick(s, 0, P('spark'))).toMatch(/aim/);
    expect(checkPick(s, 0, at('spark', 0))).toMatch(/aim/);
    expect(checkPick(s, 0, at('ward', 1))).toMatch(/isn’t aimed/);
    expect(checkPick(s, 0, at('spark', 1))).toBeNull();
  });

  it('Spark hits for 3, Frost for 2 and chills, Storm for 6', () => {
    let s = round(rich(), at('spark', 1), at('frost', 0));
    expect(s.wizards.map((w) => w.hp)).toEqual([MAX_HP - 2, MAX_HP - 3]);
    expect(s.wizards[0]!.chill).toBe(2);
    // Spent 1 and 2, gained 2 each (both capped at 10).
    expect(s.wizards.map((w) => w.mana)).toEqual([10, 10]);
    s = round(rich(), at('storm', 1), P('focus'));
    // Focus makes every hit 1 worse.
    expect(s.wizards[1]!.hp).toBe(MAX_HP - 7);
  });

  it('a chill costs 2 mana the next round, then wears off', () => {
    let s = newGame(2);
    s = round(s, at('frost', 1), P('focus'));
    // Wizard 1: 3 + 2 + 3 (focus) = 8; the chill bites next round.
    expect(s.wizards[1]!.mana).toBe(8);
    expect(s.wizards[1]!.chill).toBe(2);
    s = round(s, P('focus'), P('focus'));
    expect(s.wizards[1]!.mana).toBe(10); // 8 + 2 + 3 − 2
    expect(s.wizards[1]!.chill).toBe(0);
  });

  it('Ward blocks Sparks and Frost, but a Storm breaks it for 3', () => {
    let s = round(rich(), at('spark', 1), P('ward'));
    expect(s.wizards[1]!.hp).toBe(MAX_HP);
    expect(s.log[0]!.hits[0]!.how).toBe('blocked');
    s = round(rich(), at('frost', 1), P('ward'));
    expect(s.wizards[1]!.chill).toBe(0);
    s = round(rich(), at('storm', 1), P('ward'));
    expect(s.wizards[1]!.hp).toBe(MAX_HP - 3);
    expect(s.log[0]!.hits[0]!.how).toBe('broke');
  });

  it('Mirror throws a Storm back at its caster, but lets Sparks through', () => {
    let s = round(rich(), at('storm', 1), P('mirror'));
    expect(s.wizards.map((w) => w.hp)).toEqual([MAX_HP - 6, MAX_HP]);
    expect(s.log[0]!.hits[0]!.how).toBe('reflected');
    s = round(rich(), at('spark', 1), P('mirror'));
    expect(s.wizards[1]!.hp).toBe(MAX_HP - 3);
  });

  it('Mend heals 4, never above full', () => {
    let s = rich();
    s = { ...s, wizards: s.wizards.map((w, i) => (i === 1 ? { ...w, hp: 10 } : w)) };
    s = round(s, at('spark', 1), P('mend'));
    expect(s.wizards[1]!.hp).toBe(11);
    s = round(rich(), P('mend'), P('mend'));
    expect(s.wizards.map((w) => w.hp)).toEqual([MAX_HP, MAX_HP]);
  });

  it('mana grows by 2 a round up to 10, and Focus adds 3', () => {
    let s = newGame(2);
    expect(s.wizards[0]!.mana).toBe(START_MANA);
    s = round(s, P('focus'), P('ward'));
    expect(s.wizards.map((w) => w.mana)).toEqual([8, 4]);
    s = round(s, P('focus'), P('focus'));
    expect(s.wizards.map((w) => w.mana)).toEqual([10, 9]);
  });
});

describe('the end', () => {
  it('the last wizard standing wins', () => {
    let s = rich();
    s = { ...s, wizards: s.wizards.map((w, i) => (i === 1 ? { ...w, hp: 3 } : w)) };
    s = round(s, at('spark', 1), P('ward'));
    expect(s.places).toBeNull();
    s = round(s, at('storm', 1), P('focus'));
    expect(s.wizards[1]!.fell).toBe(2);
    expect(s.places).toEqual([1, 2]);
    expect(runeDuel.toAct(s)).toEqual([]);
    expect(pick(s, 0, P('focus'))).toEqual({ error: 'The duel is over.' });
  });

  it('two wizards who fall together share the win', () => {
    let s = rich();
    s = { ...s, wizards: s.wizards.map((w) => ({ ...w, hp: 3 })) };
    s = round(s, at('spark', 1), at('spark', 0));
    expect(s.places).toEqual([1, 1]);
  });

  it('in a melee, places go by who fell when', () => {
    let s = rich(4);
    s = { ...s, wizards: s.wizards.map((w, i) => ({ ...w, hp: [20, 3, 3, 6][i]! })) };
    s = round(s, at('spark', 1), at('spark', 2), P('ward'), P('ward'));
    // Wizard 1 fell; 2 warded.
    expect(s.wizards.map((w) => w.fell)).toEqual([null, 1, null, null]);
    expect(runeDuel.toAct(s)).toEqual([0, 2, 3]);
    expect(checkPick(s, 0, at('spark', 1))).toMatch(/out already/);
    s = picks(s, { 0: at('spark', 2), 2: at('storm', 0), 3: at('storm', 2) });
    expect(s.wizards.map((w) => w.fell)).toEqual([null, 1, 2, null]);
    expect(s.places).toBeNull();
    s = picks(s, { 0: at('storm', 3), 3: P('focus') });
    expect(s.places).toEqual([1, 4, 3, 2]);
  });

  it('the arena bites from round 12, harder each round', () => {
    let s = newGame(2);
    s = { ...s, round: DECAY_FROM };
    s = round(s, P('focus'), P('focus'));
    expect(s.wizards.map((w) => w.hp)).toEqual([MAX_HP - 1, MAX_HP - 1]);
    s = round(s, P('focus'), P('focus'));
    expect(s.wizards.map((w) => w.hp)).toEqual([MAX_HP - 3, MAX_HP - 3]);
  });

  it('a clock runs out: everyone who hasn’t picked Focuses', () => {
    let s = newGame(2, { clock: 20 }, 1000);
    expect(s.deadline).toBe(21_000);
    s = round(s, at('spark', 1));
    expect(runeDuel.timeout!(s, { now: 20_000, rand: Math.random })).toBeNull();
    const after = runeDuel.timeout!(s, { now: 21_000, rand: Math.random })!;
    expect(after.log[0]!.cast).toEqual(['spark', 'focus']);
    expect(after.deadline).toBe(41_000);
  });

  it('a wizard who gives up falls, and may finish the round', () => {
    let s = rich(3);
    s = round(s, at('spark', 1), at('spark', 2));
    const r = runeDuel.resign!(s, 2, { now: 0, rand: Math.random });
    expect(r.round).toBe(2);
    expect(r.wizards[2]!.fell).toBe(1);
    const two = runeDuel.resign!(rich(2), 0, { now: 0, rand: Math.random });
    expect(two.places).toEqual([2, 1]);
  });
});

describe('the computer wizards', () => {
  it('always pick something they can cast', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      let s = newGame(4);
      let seed = 7;
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let r = 0; r < 60 && !s.places; r++) {
        for (const i of runeDuel.toAct(s)) {
          const p = botPick(s, i, level, rand);
          expect(checkPick(s, i, p)).toBeNull();
          const next = pick(s, i, p);
          if ('error' in next) throw new Error(next.error);
          s = next;
        }
      }
      expect(s.places, level).not.toBeNull();
    }
  });

  it('every choice is legal', () => {
    const s = rich(3);
    for (const p of choices(s, 0)) expect(checkPick(s, 0, p)).toBeNull();
  });

  it('hard beats easy far more often than not', () => {
    let wins = 0;
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let g = 0; g < 60; g++) {
      let s = newGame(2);
      while (!s.places) {
        const a = botPick(s, 0, 'hard', rand);
        const b = botPick(s, 1, 'easy', rand);
        s = round(s, a, b);
      }
      if (s.places[0] === 1 && s.places[1] === 2) wins++;
    }
    expect(wins).toBeGreaterThan(36);
  });
});

describe('what the page sends', () => {
  it('takes real picks and nothing else', () => {
    expect(parsePick({ rune: 'spark', target: 1 })).toEqual(P('spark', 1));
    expect(parsePick({ rune: 'ward', target: null })).toEqual(P('ward'));
    for (const bad of [null, 'spark', { rune: 'fireball', target: 1 }, { rune: 'spark', target: 9 }, { rune: 'spark', target: 1.5 }, { rune: 'spark' }]) expect(parsePick(bad)).toBeNull();
    expect(runeDuel.parseOptions({ clock: 20 })).toEqual({ clock: 20 });
    expect(runeDuel.parseOptions({ clock: 21 })).toBeNull();
  });
});
