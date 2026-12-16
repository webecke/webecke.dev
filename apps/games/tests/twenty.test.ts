// 20 Questions: what the phone knows, its guessing, and the three ways to play (shared/twenty/).
import { describe, expect, it } from 'vitest';
import {
  answerQuestion,
  leftOf,
  makeGuess,
  newFriendsGame,
  nextRound,
  parseFriendsGame,
  rethink,
  startAsking,
  undo,
  winnerOf,
  type FriendsGame,
} from '../shared/twenty/friends';
import { answerOf, ask, guess, newSoloGame, parseSoloGame, secretOf, soloOver, soloWon } from '../shared/twenty/solo';
import { MAX_QUESTIONS, answer, isOver, isWon, judgeGuess, newPhoneGame, nextMove, parsePhoneGame, undoTurn, type PhoneGame, type Reply } from '../shared/twenty/solver';
import {
  CATEGORIES,
  QUESTIONS,
  QUESTION_IDS,
  THINGS,
  TRAIT_ERRORS,
  findThing,
  isRightGuess,
  normalize,
  seeded,
  suggest,
  thingsIn,
  truthOf,
  type Thing,
} from '../shared/twenty/things';

const truthful = (thing: Thing, q: (typeof QUESTION_IDS)[number]): Reply => truthOf(thing, q);

/** Plays the phone's game to the end, answering for `thing`, with `lie` changing some answers. */
function playPhone(thing: Thing, seed: number, lie?: (n: number, reply: Reply) => Reply): PhoneGame {
  let game = newPhoneGame(seed);
  let n = 0;
  for (let move = nextMove(game); move; move = nextMove(game)) {
    if (move.kind === 'ask') {
      const reply = truthful(thing, move.q);
      game = answer(game, move.q, lie ? lie(n++, reply) : reply);
    } else game = judgeGuess(game, move.thing, move.thing.name === thing.name);
  }
  return game;
}

describe('what the phone knows', () => {
  it('has no misspelled traits', () => {
    expect(TRAIT_ERRORS).toEqual([]);
  });

  it('has plenty of things in every category', () => {
    for (const c of CATEGORIES) expect(thingsIn(c).length, c).toBeGreaterThanOrEqual(25);
    expect(THINGS.length).toBeGreaterThanOrEqual(200);
  });

  it('has unique questions', () => {
    expect(new Set(QUESTION_IDS).size).toBe(QUESTIONS.length);
    expect(new Set(QUESTIONS.map((q) => q.text)).size).toBe(QUESTIONS.length);
  });

  it('tells every thing apart by its answers', () => {
    const seen = new Map<string, string>();
    for (const t of THINGS) {
      const key = QUESTION_IDS.map((q) => truthOf(t, q)[0]).join('');
      expect(seen.get(key), `${t.name} answers like ${seen.get(key)}`).toBeUndefined();
      seen.set(key, t.name);
    }
  });

  it('never mixes up two things by name', () => {
    const names = new Map<string, string>();
    for (const t of THINGS)
      for (const n of [t.name, ...t.aliases]) {
        const k = normalize(n);
        expect(names.get(k) ?? t.name, `"${n}"`).toBe(t.name);
        names.set(k, t.name);
      }
  });

  it('matches guesses loosely', () => {
    expect(normalize('A Penguin!')).toBe('penguin');
    expect(normalize('is it the pancakes?')).toBe('pancake');
    expect(normalize('Ice cream')).toBe(normalize('icecream'));
    expect(normalize('glasses')).toBe('glass');
    expect(findThing('penguins')?.name).toBe('a penguin');
    expect(findThing('nothing like this')).toBeNull();
    expect(isRightGuess('', THINGS[0]!)).toBe(false);
  });

  it('suggests something new from the right category', () => {
    const rand = seeded(1);
    const skip: string[] = [];
    for (let i = 0; i < 10; i++) {
      const t = suggest('food', rand, skip);
      expect(t.category).toBe('food');
      expect(skip).not.toContain(t.name);
      skip.push(t.name);
    }
  });
});

describe('stump the phone', () => {
  it('guesses every thing it knows within twenty, when you answer truthfully', () => {
    for (const seed of [1, 2])
      for (const t of THINGS) {
        const game = playPhone(t, seed);
        expect(isWon(game), `${t.name} (seed ${seed})`).toBe(true);
        expect(game.turns.length).toBeLessThanOrEqual(MAX_QUESTIONS);
      }
  }, 60_000);

  it('usually gets it even after one wrong answer', () => {
    let misses = 0;
    THINGS.forEach((t, i) => {
      const wrongAt = 1 + (i % 6);
      const game = playPhone(t, 7 + i, (n, r) => (n === wrongAt ? (r === 'yes' ? 'no' : 'yes') : r));
      if (!isWon(game)) misses++;
    });
    expect(misses / THINGS.length).toBeLessThan(0.05);
  }, 60_000);

  it('never asks the same question twice, and stops at twenty', () => {
    let game = newPhoneGame(3);
    const asked = new Set<string>();
    for (let move = nextMove(game); move; move = nextMove(game)) {
      if (move.kind === 'ask') {
        expect(asked.has(move.q)).toBe(false);
        asked.add(move.q);
        game = answer(game, move.q, 'unsure');
      } else game = judgeGuess(game, move.thing, false);
    }
    expect(game.turns.length).toBe(MAX_QUESTIONS);
    expect(isOver(game)).toBe(true);
    expect(isWon(game)).toBe(false);
  });

  it('undoes and reads back saved games', () => {
    const game = playPhone(THINGS[5]!, 4);
    expect(undoTurn(game).turns.length).toBe(game.turns.length - 1);
    expect(parsePhoneGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
    expect(parsePhoneGame({ turns: [{ kind: 'ask', q: 'nope', reply: 'yes' }], seed: 1 })).toBeNull();
    expect(parsePhoneGame(null)).toBeNull();
  });
});

describe('pass the phone', () => {
  const started = (names = ['Ana', 'Ben', 'Cy']): FriendsGame => startAsking(newFriendsGame(names), 'animal', 'Penguin');

  it('counts questions and guesses toward twenty', () => {
    let g = started();
    g = answerQuestion(g, 'yes', 'Is it alive?');
    g = makeGuess(g, false, 'a cat', 1);
    expect(leftOf(g.round)).toBe(18);
    expect(g.round.phase).toBe('ask');
  });

  it('gives the guesser a point for a right guess', () => {
    let g = started();
    g = answerQuestion(g, 'no');
    g = makeGuess(g, true, 'penguin', 2);
    expect(g.round.phase).toBe('over');
    expect(winnerOf(g.round)).toEqual({ side: 'guessers', by: 2 });
    expect(g.scores).toEqual([0, 0, 1]);
    expect(g.played).toBe(1);
  });

  it('gives the other player the point when two are playing', () => {
    let g = started(['', '']);
    g = makeGuess(g, true);
    expect(g.scores).toEqual([0, 1]);
  });

  it('gives the thinker a point when all twenty go', () => {
    let g = started();
    for (let i = 0; i < MAX_QUESTIONS; i++) g = answerQuestion(g, 'no');
    expect(winnerOf(g.round)).toEqual({ side: 'thinker' });
    expect(g.scores).toEqual([1, 0, 0]);
    expect(answerQuestion(g, 'yes')).toBe(g);
  });

  it('never lets the thinker guess their own thing', () => {
    const g = makeGuess(started(), true, '', 0);
    expect(g.scores).toEqual([0, 0, 0]);
  });

  it('takes the point back on undo', () => {
    let g = started();
    g = makeGuess(g, true, '', 1);
    g = undo(g);
    expect(g.round.phase).toBe('ask');
    expect(g.scores).toEqual([0, 0, 0]);
    expect(g.played).toBe(0);
    expect(g.round.entries).toEqual([]);
  });

  it('passes the thinking round the table', () => {
    let g = started(['a', 'b']);
    g = makeGuess(g, true);
    g = nextRound(g);
    expect(g.round).toMatchObject({ thinker: 1, phase: 'think', entries: [], secret: '' });
    g = nextRound(startAsking(g, null, ''));
    expect(g.round.thinker).toBe(1);
  });

  it('lets the thinker change their mind before any questions', () => {
    const g = rethink(started());
    expect(g.round.phase).toBe('think');
    expect(rethink(answerQuestion(started(), 'yes')).round.phase).toBe('ask');
  });

  it('reads back saved games, and turns away broken ones', () => {
    const g = answerQuestion(started(), 'sometimes', 'Is it big?');
    expect(parseFriendsGame(JSON.parse(JSON.stringify(g)))).toEqual(g);
    expect(parseFriendsGame({ ...g, scores: [0] })).toBeNull();
    expect(parseFriendsGame({ ...g, round: { ...g.round, phase: 'over' } })).toBeNull();
    expect(parseFriendsGame({ ...g, round: { ...g.round, thinker: 9 } })).toBeNull();
    expect(parseFriendsGame('nope')).toBeNull();
  });
});

describe('read the phone’s mind', () => {
  it('answers from what it picked, and knows a right guess', () => {
    let g = newSoloGame('animal', seeded(2));
    const secret = secretOf(g);
    expect(secret.category).toBe('animal');
    g = ask(g, 'alive');
    expect(answerOf(g, 'alive')).toBe('yes');
    expect(ask(g, 'alive')).toBe(g);
    expect(guess(g, '   ')).toBe(g);
    g = guess(g, `the ${secret.name}s`);
    expect(soloWon(g)).toBe(true);
    expect(soloOver(g)).toBe(true);
  });

  it('ends after twenty', () => {
    let g = newSoloGame(null, seeded(3));
    for (const q of QUESTION_IDS.slice(0, MAX_QUESTIONS)) g = ask(g, q);
    expect(soloOver(g)).toBe(true);
    expect(soloWon(g)).toBe(false);
    expect(guess(g, secretOf(g).name)).toBe(g);
  });

  it('reads back saved games and checks guesses again', () => {
    const g = guess(ask(newSoloGame('food', seeded(4)), 'sweet'), 'a rock');
    expect(parseSoloGame(JSON.parse(JSON.stringify(g)))).toEqual(g);
    expect(parseSoloGame({ ...g, secret: 'nothing' })).toBeNull();
    const cheat = { ...g, turns: [{ kind: 'guess', text: 'a rock', right: true }] };
    expect(parseSoloGame(cheat)?.turns[0]).toMatchObject({ right: false });
  });
});
