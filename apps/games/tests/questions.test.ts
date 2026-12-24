// 36 Questions: the packs, the question maker and a game's steps (shared/questions/).
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETUP,
  DEPTHS,
  LENGTHS,
  RELATIONS,
  TEMPLATES,
  TOPICS,
  VIBES,
  makeSets,
  parseSetup,
  pickQuestion,
  seeded,
  suits,
  type Setup,
} from '../shared/questions/generate';
import { canSwap, madeDeck, newGame, packDeck, parseGame, questionCount, readerOf, stepsOf, swapQuestion } from '../shared/questions/deck';
import { PACKS, PACK_IDS } from '../shared/questions/packs';

const allText = (sets: { questions: { text: string }[] }[]) => sets.flatMap((s) => s.questions.map((q) => q.text));

describe('the packs', () => {
  it('each has three sets of twelve different questions, short enough for a phone', () => {
    const everywhere = new Set<string>();
    for (const id of PACK_IDS) {
      const pack = PACKS[id];
      expect(pack.sets.map((s) => s.length), id).toEqual([12, 12, 12]);
      const texts = pack.sets.flat();
      expect(new Set(texts).size, id).toBe(36);
      for (const text of texts) {
        expect(text.length, text).toBeLessThanOrEqual(110);
        expect(text, text).toMatch(/[?.!”…]$/);
        expect(text).not.toMatch(/--|—/);
        everywhere.add(text);
      }
      expect(pack.setNames).toHaveLength(3);
      expect(pack.closer.text.length).toBeGreaterThan(10);
    }
    // No pack repeats another's question word for word.
    expect(everywhere.size).toBe(36 * PACK_IDS.length);
  });

  it('deals a short game from each set, in the pack’s order', () => {
    const deck = packDeck('classic', 12, 7);
    expect(deck.sets.map((s) => s.questions.length)).toEqual([4, 4, 4]);
    deck.sets.forEach((set, s) => {
      const where = set.questions.map((q) => PACKS.classic.sets[s]!.indexOf(q.text));
      expect(where.every((i) => i >= 0)).toBe(true);
      expect([...where].sort((a, b) => a - b)).toEqual(where);
    });
    expect(packDeck('classic', 12, 7)).toEqual(deck);
    expect(allText(packDeck('classic', 12, 8).sets)).not.toEqual(allText(deck.sets));
    expect(questionCount(packDeck('fun', 36, 1))).toBe(36);
    expect(allText(packDeck('fun', 36, 1).sets)).toEqual(PACKS.fun.sets.flat());
  });
});

describe('the question maker', () => {
  const setups: Setup[] = [];
  for (const relation of RELATIONS)
    for (const vibe of VIBES)
      for (const depth of DEPTHS)
        for (const length of LENGTHS) setups.push({ relation, vibe, depth, length, topics: [] });

  it('fills every slot, and every template reads well', () => {
    TEMPLATES.forEach((tpl, i) => {
      expect(tpl.text.includes('{x}'), `${i}`).toBe(!!tpl.fill);
      for (const word of tpl.fill ?? []) expect(tpl.text.replace('{x}', word).length).toBeLessThanOrEqual(110);
    });
    expect(new Set(TEMPLATES.map((tpl) => tpl.text)).size).toBe(TEMPLATES.length);
  });

  it('has enough for a full deck for anyone, at every depth, without repeating', () => {
    for (const setup of setups) {
      const made = makeSets(setup, 42);
      const qs = made.sets.flat();
      expect(qs, JSON.stringify(setup)).toHaveLength(setup.length);
      expect(made.sets.map((s) => s.length)).toEqual([setup.length / 3, setup.length / 3, setup.length / 3]);
      expect(new Set(qs.map((q) => q.key.split(':')[0])).size, JSON.stringify(setup)).toBe(qs.length);
      for (const q of qs) {
        expect(q.text).not.toContain('{x}');
        expect(suits(TEMPLATES[Number(q.key.split(':')[0])]!, setup.relation), q.text).toBe(true);
      }
    }
  });

  it('goes deeper set by set, and only as deep as asked', () => {
    for (const setup of setups) {
      const made = makeSets(setup, 3);
      const most = made.sets.map((s) => Math.max(...s.map((q) => q.depth)));
      const least = made.sets.map((s) => Math.min(...s.map((q) => q.depth)));
      expect(least[0]).toBe(1);
      expect(most[0]! <= least[2]! || setup.depth === 'light').toBe(true);
      if (setup.depth === 'light') expect(Math.max(...most)).toBeLessThanOrEqual(2);
      if (setup.depth === 'deep') expect(least[2]).toBe(3);
      // Within a set, easier ones come first.
      for (const set of made.sets) expect([...set.map((q) => q.depth)].sort()).toEqual(set.map((q) => q.depth));
    }
  });

  it('keeps romance for couples and family questions for family', () => {
    const romantic = TEMPLATES.filter((tpl) => tpl.text.includes('spark') || tpl.text.includes('perfect date'));
    expect(romantic.length).toBeGreaterThan(0);
    for (const relation of ['new', 'friends', 'family', 'coworkers'] as const) for (const tpl of romantic) expect(suits(tpl, relation)).toBe(false);
    const firstImpression = TEMPLATES.find((tpl) => tpl.text === 'What was your first impression of me?')!;
    expect(suits(firstImpression, 'family')).toBe(false);
    for (let seed = 0; seed < 20; seed++) {
      const texts = makeSets({ relation: 'coworkers', vibe: 'heartfelt', depth: 'deep', topics: ['us'], length: 36 }, seed).sets.flat().map((q) => q.text);
      expect(texts.some((text) => /loved by me|spark|perfect date|our family|closest to me/.test(text)), texts.join('\n')).toBe(false);
    }
  });

  it('draws from the topics picked while they last', () => {
    const made = makeSets({ ...DEFAULT_SETUP, topics: ['fun', 'places'], depth: 'light', length: 12 }, 5);
    const topics = made.sets.flat().map((q) => TEMPLATES[Number(q.key.split(':')[0])]!.topic);
    expect(topics.every((topic) => topic === 'fun' || topic === 'places')).toBe(true);
    // Too few for 36 on one topic: it tops up from the rest instead of failing.
    const big = makeSets({ ...DEFAULT_SETUP, topics: ['work'], length: 36 }, 5).sets.flat();
    expect(big).toHaveLength(36);
    expect(big.filter((q) => TEMPLATES[Number(q.key.split(':')[0])]!.topic === 'work').length).toBeGreaterThanOrEqual(8);
  });

  it('leans toward the vibe', () => {
    const tone = (vibe: (typeof VIBES)[number]) => {
      let fun = 0;
      for (let seed = 0; seed < 30; seed++)
        for (const q of makeSets({ ...DEFAULT_SETUP, vibe, depth: 'light', length: 12 }, seed).sets.flat()) if (TEMPLATES[Number(q.key.split(':')[0])]!.tone === 'fun') fun++;
      return fun;
    };
    expect(tone('playful')).toBeGreaterThan(tone('balanced'));
    expect(tone('balanced')).toBeGreaterThan(tone('heartfelt'));
  });

  it('deals the same deck from the same seed, and a new one from another', () => {
    expect(makeSets(DEFAULT_SETUP, 99)).toEqual(makeSets(DEFAULT_SETUP, 99));
    expect(makeSets(DEFAULT_SETUP, 99)).not.toEqual(makeSets(DEFAULT_SETUP, 100));
  });

  it('never runs dry, even when every template is used', () => {
    const used = TEMPLATES.map((_, i) => String(i));
    const q = pickQuestion(DEFAULT_SETUP, [2], used, seeded(1));
    expect(q.text).not.toContain('{x}');
    expect(used).not.toContain(q.key);
  });

  it('reads a saved setup back, or nothing', () => {
    expect(parseSetup(DEFAULT_SETUP)).toEqual(DEFAULT_SETUP);
    expect(parseSetup({ ...DEFAULT_SETUP, topics: ['fun', 'nope', 'fun'] })).toEqual({ ...DEFAULT_SETUP, topics: ['fun'] });
    for (const bad of [null, 3, 'x', { ...DEFAULT_SETUP, relation: 'boss' }, { ...DEFAULT_SETUP, length: 30 }, { ...DEFAULT_SETUP, topics: 'fun' }]) expect(parseSetup(bad)).toBeNull();
    expect(TOPICS.length).toBe(8);
  });
});

describe('a game', () => {
  it('opens each set with its card and ends with the closer', () => {
    const steps = stepsOf(packDeck('dates', 12, 1));
    expect(steps).toHaveLength(3 + 12 + 1);
    expect(steps[0]).toEqual({ kind: 'set', set: 0 });
    expect(steps[1]).toEqual({ kind: 'question', set: 0, index: 0, number: 1 });
    expect(steps[5]).toEqual({ kind: 'set', set: 1 });
    expect(steps[6]).toEqual({ kind: 'question', set: 1, index: 0, number: 5 });
    expect(steps.at(-1)).toEqual({ kind: 'end' });
  });

  it('takes turns reading', () => {
    expect([1, 2, 3, 4, 36].map(readerOf)).toEqual([0, 1, 0, 1, 1]);
  });

  it('swaps a dealt question for a new one at the same depth, and never a pack’s', () => {
    const deck = madeDeck({ ...DEFAULT_SETUP, length: 12 }, 4);
    expect(canSwap(deck)).toBe(true);
    const swapped = swapQuestion(deck, 1, 2, 77);
    expect(swapped.sets[1]!.questions[2]).not.toEqual(deck.sets[1]!.questions[2]);
    const keys = swapped.sets.flatMap((s) => s.questions.map((q) => q.key!.split(':')[0]));
    expect(new Set(keys).size).toBe(12);
    expect(allText(swapped.sets).filter((text, i) => text !== allText(deck.sets)[i])).toHaveLength(1);
    const pack = packDeck('family', 36, 1);
    expect(canSwap(pack)).toBe(false);
    expect(swapQuestion(pack, 0, 0, 5)).toBe(pack);
  });

  it('tidies the players’ names', () => {
    expect(newGame(packDeck('fun', 12, 1), ['  Sam  ', '']).names).toEqual(['Sam', 'Player 2']);
    expect(newGame(packDeck('fun', 12, 1), ['A really, really long name indeed']).names[0]).toHaveLength(20);
  });

  it('reads a saved game back, or nothing', () => {
    const game = { ...newGame(madeDeck(DEFAULT_SETUP, 9), ['Ann', 'Bo'], true), at: 7 };
    expect(parseGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
    const pack = newGame(packDeck('partners', 24, 2));
    expect(parseGame(JSON.parse(JSON.stringify(pack)))).toEqual(pack);
    for (const bad of [
      null,
      'game',
      { ...game, at: 99 },
      { ...game, at: -1 },
      { ...game, names: 'Ann' },
      { ...game, deck: { ...game.deck, sets: game.deck.sets.slice(0, 2) } },
      { ...game, deck: { ...game.deck, source: { kind: 'pack', pack: 'nope' } } },
      { ...game, deck: { ...game.deck, closer: null } },
      { ...game, deck: { ...game.deck, sets: [{ name: 'x', questions: [{ text: 5 }] }, ...game.deck.sets.slice(1)] } },
    ])
      expect(parseGame(bad)).toBeNull();
  });
});
