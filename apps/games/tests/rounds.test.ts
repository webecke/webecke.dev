// Rounds' rules (shared/rounds/rules.ts) and every built-in case: each one checks out, every
// path through it ends, and the best calls see the patient through.
import { describe, expect, it } from 'vitest';
import { CASES } from '../shared/rounds/cases';
import {
  MASTERY,
  VERDICTS,
  bestChoice,
  choose,
  emptyProgress,
  explore,
  firstCard,
  isUnlocked,
  pickShift,
  record,
  score,
  startRun,
  validateCase,
  type CaseRun,
  type RoundsCase,
} from '../shared/rounds/rules';

/** Plays a case taking the better choice every time. */
function playBest(c: RoundsCase): CaseRun {
  let run = startRun(c);
  while (!run.ended) {
    const card = c.cards.find((k) => k.id === run.cardId)!;
    run = choose(c, run, bestChoice(card) === card.left ? 'left' : 'right');
  }
  return run;
}

const tiny: RoundsCase = {
  id: 'tiny',
  title: 'A test',
  diagnosis: 'Testitis',
  start: { stability: 50 },
  cards: [
    {
      id: 'a',
      text: 'First',
      left: { label: 'Good', verdict: 'best', effects: { stability: 5 }, outcome: 'Better.', why: 'Right.' },
      right: { label: 'Bad', verdict: 'dangerous', effects: { stability: -20 }, next: 'crash', why: 'Wrong.' },
    },
    { id: 'crash', branch: true, text: 'Worse', left: { label: 'Rescue', verdict: 'okay', why: 'Late.' }, right: { label: 'Wait', verdict: 'dangerous', effects: { stability: -50 }, why: 'No.' } },
    { id: 'b', text: 'Second', left: { label: 'Fine', verdict: 'best', why: 'Yes.' }, right: { label: 'Meh', verdict: 'wrong', why: 'No need.' } },
  ],
};

describe('Rounds cases', () => {
  it('has the five built-in cases, with different ids and diagnoses', () => {
    expect(CASES.map((c) => c.id)).toEqual(['meningitis-meningococcal', 'chest-pain-nstemi', 'anaphylaxis', 'stroke-lvo', 'dka']);
    expect(new Set(CASES.map((c) => c.diagnosis)).size).toBe(CASES.length);
  });

  for (const c of CASES) {
    describe(c.id, () => {
      it('checks out', () => {
        expect(validateCase(c)).toEqual([]);
      });

      it('ends on every path', () => {
        const paths = explore(c);
        expect(paths.length).toBeGreaterThan(10);
        for (const p of paths) expect(p.end).toBeTruthy();
      });

      it('is seen through by the best calls, safely inside every meter', () => {
        const run = playBest(c);
        expect(run.ended).toBe('complete');
        expect(score(c, run.history)).toBeGreaterThanOrEqual(MASTERY);
        for (const v of Object.values(run.meters)) {
          expect(v).toBeGreaterThan(0);
          expect(v).toBeLessThan(100);
        }
      });

      it('has a best call on every main card (a branch, after a mistake, may not) and explains every choice', () => {
        for (const k of c.cards) {
          if (!k.branch) expect([k.left.verdict, k.right.verdict]).toContain('best');
          expect(k.left.why.length).toBeGreaterThan(20);
          expect(k.right.why.length).toBeGreaterThan(20);
        }
      });

      it('keeps each card short and explains its terms behind the info button', () => {
        for (const k of c.cards) {
          expect(k.text.length, k.id).toBeLessThanOrEqual(310);
          expect(k.info?.length, k.id).toBeGreaterThan(0);
          for (const n of k.info!) expect(n.text.length, `${k.id}: ${n.term}`).toBeGreaterThan(20);
        }
      });
    });
  }

  it('locks the harder tiers until enough diagnoses are mastered', () => {
    const p = emptyProgress();
    const open = CASES.filter((c) => isUnlocked(c, p)).map((c) => c.id);
    expect(open).toEqual(['meningitis-meningococcal', 'chest-pain-nstemi', 'anaphylaxis']);
    p.diagnoses = { a: { attempts: 1, best: 1, mastered: true }, b: { attempts: 1, best: 1, mastered: true } };
    expect(CASES.filter((c) => isUnlocked(c, p)).map((c) => c.id)).toContain('stroke-lvo');
    expect(CASES.filter((c) => isUnlocked(c, p)).map((c) => c.id)).not.toContain('dka');
  });
});

describe('Rounds rules', () => {
  it('skips branch cards unless a choice jumps to them', () => {
    let run = startRun(tiny);
    expect(run.cardId).toBe('a');
    run = choose(tiny, run, 'left');
    expect(run).toMatchObject({ cardId: 'b', outcome: 'Better.', meters: { stability: 55 } });
    run = choose(tiny, run, 'left');
    expect(run.ended).toBe('complete');

    let other = choose(tiny, startRun(tiny), 'right');
    expect(other.cardId).toBe('crash');
    other = choose(tiny, other, 'left');
    expect(other.cardId).toBe('b');
  });

  it('ends a case when a meter runs out, and keeps meters within 0 and 100', () => {
    let run = choose(tiny, startRun(tiny), 'right');
    run = choose(tiny, run, 'right');
    expect(run.ended).toEqual({ meter: 'stability', side: 'low' });
    expect(run.meters.stability).toBe(0);
    expect(choose(tiny, run, 'left')).toBe(run);
  });

  it('scores best calls as 1 and acceptable ones as half', () => {
    expect(VERDICTS.okay.score).toBe(0.5);
    const run = choose(tiny, choose(tiny, choose(tiny, startRun(tiny), 'right'), 'left'), 'left');
    expect(score(tiny, run.history)).toBeCloseTo((0 + 0.5 + 1) / 3);
  });

  it('masters a diagnosis only on a finished case with enough best calls', () => {
    const good = record(emptyProgress(), tiny, choose(tiny, choose(tiny, startRun(tiny), 'left'), 'left'));
    expect(good).toMatchObject({ score: 1, newlyMastered: true });
    expect(good.progress.diagnoses.Testitis!.mastered).toBe(true);
    expect(record(good.progress, tiny, playBest(tiny)).newlyMastered).toBe(false);

    const ended = choose(tiny, choose(tiny, startRun(tiny), 'right'), 'right');
    const bad = record(emptyProgress(), tiny, ended);
    expect(bad.progress.diagnoses.Testitis).toMatchObject({ attempts: 1, mastered: false });
    expect(bad.progress.cases.tiny).toMatchObject({ attempts: 1, completions: 0 });
  });

  it('carries resources into the next patient of a shift, within limits', () => {
    expect(startRun(tiny, 90).meters.resources).toBe(75);
    expect(startRun(tiny, 10).meters.resources).toBe(25);
    expect(startRun(tiny, 40).meters.resources).toBe(40);
  });

  it('picks a shift from open cases, unmastered first', () => {
    const p = emptyProgress();
    p.diagnoses['Anaphylaxis'] = { attempts: 1, best: 1, mastered: true };
    const shift = pickShift(CASES, p, () => 0.5);
    expect(shift).toHaveLength(3);
    expect(shift.at(-1)).toBe('anaphylaxis');
    expect(shift).not.toContain('dka');
  });

  it('explains what is wrong with a broken case', () => {
    expect(validateCase(null)).toEqual(['A case must be a JSON object.']);
    const broken = {
      id: 'x',
      title: 'X',
      diagnosis: 'Y',
      cards: [{ id: 'a', text: 'T', left: { label: 'L', verdict: 'great', why: 'w', effects: { mood: 3 } }, right: { label: 'R', verdict: 'best', why: 'w', next: 'nowhere' } }],
    };
    const errs = validateCase(broken);
    expect(errs.some((e) => e.includes('"verdict" must be one of'))).toBe(true);
    expect(errs.some((e) => e.includes('unknown meter "mood"'))).toBe(true);
    expect(errs.some((e) => e.includes('next "nowhere" matches no card id'))).toBe(true);
    expect(validateCase({ ...tiny, cards: [{ ...tiny.cards[1]! }] })).toContain('At least one card must not be a branch card.');
    expect(firstCard(tiny).id).toBe('a');
  });

  it('checks a card\'s info notes', () => {
    const withInfo = (info: unknown) => ({ ...tiny, cards: [{ ...tiny.cards[0]!, info }, ...tiny.cards.slice(1)] });
    expect(validateCase(withInfo([{ term: 'BP 96/58', text: 'Blood pressure.' }]))).toEqual([]);
    expect(validateCase(withInfo('BP is low')).some((e) => e.includes('"info" must be a list'))).toBe(true);
    expect(validateCase(withInfo([{ term: 'BP' }])).some((e) => e.includes('info 1: needs a "term" and its "text"'))).toBe(true);
    expect(validateCase(withInfo([{ term: ' ', text: 'x' }])).some((e) => e.includes('info 1'))).toBe(true);
  });
});
