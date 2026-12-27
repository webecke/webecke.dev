/**
 * Pen Pals: the words and the kind matching of guesses, the hints, whole turns through its
 * API against a real SQLite database (what each person may see and do, races, deleting),
 * its seats and notifications, and the live connection.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it, vi } from 'vitest';
import { LIVE_MAX, clue, isClose, isRight, maxHints, parseLive, plain, saysIt, type BookView, type Page } from '../shared/penpals/game';
import { LEVELS, shown } from '../shared/penpals/levels';
import { WORDS, offer } from '../shared/penpals/words';
import { encodePath, type Sketch } from '../shared/sketch';
import type { Env } from '../worker/env';
import { handlePenPals } from '../worker/penpals/api';
import { LiveBook, type LiveSocket } from '../worker/penpals/live';
import { handleSeats } from '../worker/seats';
import { testDb } from './d1';

const user = (name: string): WebeckeUser => ({ id: `u-${name.toLowerCase()}`, email: `${name}@example.com`, name: `${name} Example`, picture: null }) as unknown as WebeckeUser;
const [ann, ben, cat] = [user('Ann'), user('Ben'), user('Cat')];
const DRAWING: Sketch = [[1, 1, encodePath([10, 10, 400, 400])]];

describe('the words', () => {
  it('are plenty, short, and in one level only', () => {
    const all = LEVELS.flatMap((l) => [...WORDS[l]]);
    for (const l of LEVELS) expect(WORDS[l].length).toBeGreaterThanOrEqual(70);
    expect(all.length).toBeGreaterThanOrEqual(200);
    const names = all.map((w) => plain(shown(w)));
    expect(names.filter((w, i) => names.indexOf(w) !== i)).toEqual([]);
    for (const w of all) expect(shown(w).length, w).toBeLessThanOrEqual(30);
  });
  it('come one of each level, skipping recent ones until there’s nothing else', () => {
    const but = WORDS[1][3]!;
    expect(offer(new Set(WORDS[1].filter((w) => w !== but)), () => 0.99)[0]).toBe(but);
    expect(offer(new Set(WORDS[1]), () => 0)[0]).toBe(WORDS[1][0]);
    expect(offer(new Set(), () => 0)).toEqual(LEVELS.map((l) => WORDS[l][0]));
  });
});

describe('a guess', () => {
  it('counts however it’s typed', () => {
    for (const g of ['Hot Air Balloon', 'a hot-air balloon!', 'hotair balloons', ' THE hot  air balloon ']) expect(isRight('hot air balloon', g), g).toBe(true);
    for (const [w, g] of [['cherry', 'cherries'], ['glasses', 'glasses'], ['glasses', 'glass'], ['sandwich', 'sandwiches'], ['bus', 'bus'], ['donut|doughnut', 'Doughnuts'], ['crème brûlée', 'creme brulee'], ['butterflies in your stomach', 'butterfly in my stomach'], ['knight in shining armor', 'a knight in shining armor']])
      expect(isRight(w!, g!), g).toBe(true);
  });
  it('is wrong when it’s something else, or nothing', () => {
    for (const [w, g] of [['cat', 'dog'], ['snow globe', 'snow'], ['sun', ''], ['sun', '!!'], ['bee', 'be']]) expect(isRight(w!, g!), g).toBe(false);
  });
  it('every word is its own answer', () => {
    for (const w of LEVELS.flatMap((l) => [...WORDS[l]])) for (const a of w.split('|')) expect(isRight(w, a), a).toBe(true);
  });
  it('is close when it’s one slip away', () => {
    for (const g of ['pengiun', 'pengun', 'penguinn', 'penguim']) expect(isClose('penguin', g), g).toBe(true);
    for (const g of ['penguin', 'pelican', 'pen', '']) expect(isClose('penguin', g), g).toBe(false);
    expect(isClose('cat', 'car')).toBe(false);
  });
});

describe('hints', () => {
  it('show how many letters, then a letter at a time, never more than half', () => {
    expect(clue('ice cream|gelato', 0)).toBeNull();
    expect(clue('ice cream|gelato', 1)).toBe('___ _____');
    expect(clue('ice cream|gelato', 2)).toBe('i__ _____');
    expect(clue('ice cream|gelato', 3)).toBe('i_e _____');
    expect(clue('ice cream', 99)).toBe('i_e _r_a_');
    expect(maxHints('ice cream')).toBe(5);
    expect(clue('sun', 9)).toBe('s__');
    expect(clue('Café 24', 1)).toBe('____ __');
  });
});

// ---------- The API ----------

/** Two people's phones and a database. `online` has the book open; `sent` is every notification. */
function world() {
  const { db, raw } = testDb();
  const online = new Set<string>();
  const changed: number[] = [];
  const sent: { to: string[]; title: string; path?: string }[] = [];
  const connected: (string | null)[] = [];
  const stub = {
    changed: async (v: number) => (changed.push(v), [...online]),
    fetch: async (_: string, init: { headers: Record<string, string> }) => (connected.push(init.headers['x-penpals-member'] ?? null), new Response('ok')),
  };
  const env = {
    DB: db,
    PENPALS_LIVE: { idFromName: (n: string) => n, get: () => stub },
    WEBECKE_NOTIFY: { send: async (m: { to: string[]; title: string; path?: string }) => (sent.push(m), { sent: m.to.length }) },
  } as unknown as Env;
  let t = Date.parse('2026-12-20T12:00:00Z');
  const call = async <T = Record<string, unknown>>(who: WebeckeUser | null, method: string, path: string, body?: unknown, headers?: Record<string, string>) => {
    const res = await handlePenPals(new Request(`https://games.webecke.dev/api/penpals/${path}`, { method, headers, ...(body !== undefined && { body: JSON.stringify(body) }) }), env, who, new Date((t += 1000)));
    const text = await res.text();
    let json: unknown = text;
    try {
      json = JSON.parse(text);
    } catch {
      // The socket's answer isn't JSON.
    }
    return { status: res.status, body: json as T, text };
  };
  const look = async (who: WebeckeUser, id: string) => (await call<BookView>(who, 'GET', `books/${id}`)).body;
  /** The word being drawn, as the database has it. */
  const word = (id: string) => {
    const r = raw.prepare('select words, pick from penpals_drawings where book_id = ? order by n desc limit 1').get(id) as { words: string; pick: number };
    return shown((JSON.parse(r.words) as string[])[r.pick]!);
  };
  const start = async (from = ann, to = ben) => (await call<{ id: string }>(from, 'POST', 'books', { invite: [{ id: to.id, name: to.name, picture: null }] })).body.id;
  /** The artist picks a word and sends a drawing. */
  const draw = async (who: WebeckeUser, id: string, n: number, i = 1) => {
    expect((await call(who, 'POST', `books/${id}/pick`, { n, i })).status).toBe(200);
    expect((await call(who, 'POST', `books/${id}/send`, { n, sketch: DRAWING })).status).toBe(200);
  };
  return { db, raw, env, online, changed, sent, connected, call, look, word, start, draw };
}

describe('starting a book', () => {
  it('needs someone signed in', async () => {
    const w = world();
    for (const [m, p] of [['GET', 'books'], ['POST', 'books'], ['GET', 'books/abcdefghjkabcdefghjk']]) expect((await w.call(null, m!, p!, m === 'POST' ? {} : undefined)).status).toBe(401);
  });

  it('with someone: they draw first, and hear about it', async () => {
    const w = world();
    const id = await w.start();
    expect(id).toMatch(/^[a-z2-9]{20}$/);
    expect(await w.look(ben, id)).toMatchObject({ other: ann.id, streak: 0, turn: { n: 1, yours: true, phase: 'pick', words: [expect.any(String), expect.any(String), expect.any(String)] } });
    expect((await w.look(ann, id)).turn).toMatchObject({ yours: false, phase: 'pick', words: null, pick: null });
    expect(w.sent).toMatchObject([{ to: [ben.id], title: 'Ann started a game of Pen Pals with you: your turn', path: `/penpals/${id}` }]);
  });

  it('gives the book two people already have, whoever asks', async () => {
    const w = world();
    const id = await w.start(ann, ben);
    expect(await w.start(ann, ben)).toBe(id);
    expect(await w.start(ben, ann)).toBe(id);
    const both = await Promise.all([w.start(ann, cat), w.start(cat, ann), w.start(ann, cat)]);
    expect(new Set(both).size).toBe(1);
  });

  it('refuses inviting yourself, two people, or nonsense', async () => {
    const w = world();
    for (const invite of [[{ id: ann.id, name: 'Ann', picture: null }], [{ id: 'x', name: 'X', picture: null }, { id: 'y', name: 'Y', picture: null }], 'ben', []]) expect((await w.call(ann, 'POST', 'books', { invite })).status).toBe(400);
  });

  it('by a link: you draw first, one person joins, and nobody after', async () => {
    const w = world();
    const id = (await w.call<{ id: string }>(ann, 'POST', 'books', {})).body.id;
    // One link at a time.
    expect((await w.call<{ id: string }>(ann, 'POST', 'books', {})).body.id).toBe(id);
    await w.draw(ann, id, 1);
    // Someone with the link learns only who sent it.
    expect(await w.call(ben, 'GET', `books/${id}`)).toMatchObject({ status: 200, body: { invite: true, id, from: ann.id } });
    expect((await w.call(ben, 'GET', `books/${id}`)).text).not.toContain(encodePath([10, 10, 400, 400]));
    for (const [m, p] of [['GET', 'drawings'], ['GET', 'socket'], ['POST', 'guess'], ['POST', 'giveup']]) expect((await w.call(ben, m!, `books/${id}/${p}`, m === 'POST' ? { n: 1, text: 'x' } : undefined)).status).toBe(404);
    expect((await w.call(ben, 'POST', `books/${id}/join`, {})).body).toEqual({ id });
    expect((await w.look(ben, id)).turn).toMatchObject({ phase: 'guess', yours: false, sketch: DRAWING });
    expect(w.sent.at(-1)).toMatchObject({ to: [ann.id], title: 'Ben joined your Pen Pals book' });
    // Again is fine; anyone else finds nothing.
    expect((await w.call(ben, 'POST', `books/${id}/join`, {})).status).toBe(200);
    expect((await w.call(cat, 'POST', `books/${id}/join`, {})).status).toBe(404);
    expect((await w.call(cat, 'GET', `books/${id}`)).status).toBe(404);
  });

  it('a link to someone you share a book with leads to that book', async () => {
    const w = world();
    const have = await w.start();
    const link = (await w.call<{ id: string }>(ann, 'POST', 'books', {})).body.id;
    expect(link).not.toBe(have);
    expect((await w.call(ben, 'POST', `books/${link}/join`, {})).body).toEqual({ id: have });
    expect((await w.call(cat, 'POST', `books/${link}/join`, {})).body).toEqual({ id: link });
  });
});

describe('a turn', () => {
  it('goes round: draw, guess, swap; the streak and points are the pair’s', async () => {
    const w = world();
    const id = await w.start();
    await w.draw(ben, id, 1, 2);
    expect((await w.look(ben, id)).turn).toMatchObject({ yours: true, phase: 'guess', pick: 2 });
    const wrong = await w.call<{ right: boolean; book: BookView }>(ann, 'POST', `books/${id}/guess`, { n: 1, text: 'zzz' });
    expect(wrong.body).toMatchObject({ right: false, close: false, book: { turn: { guesses: ['zzz'] } } });
    const right = await w.call<{ right: boolean; book: BookView }>(ann, 'POST', `books/${id}/guess`, { n: 1, text: `The ${w.word(id).toUpperCase()}!` });
    expect(right.body).toMatchObject({ right: true, book: { streak: 1, best: 1, points: 3, turn: { n: 2, yours: true, phase: 'pick' }, last: { n: 1, artist: ben.id, solved: true, guesses: 2, level: 3 } } });
    expect(await w.look(ben, id)).toMatchObject({ streak: 1, turn: { n: 2, yours: false, words: null }, last: { n: 1 } });
    await w.draw(ann, id, 2, 0);
    const gave = await w.call<{ book: BookView }>(ben, 'POST', `books/${id}/giveup`, { n: 2 });
    expect(gave.body.book).toMatchObject({ streak: 0, best: 1, points: 3, turn: { n: 3, yours: true }, last: { n: 2, solved: false, word: expect.any(String) } });
  });

  it('never gives the guesser the word, or the drawing before it’s sent', async () => {
    const w = world();
    const id = await w.start();
    const secrets = () => {
      const r = w.raw.prepare('select words from penpals_drawings where book_id = ? order by n desc limit 1').get(id) as { words: string };
      return (JSON.parse(r.words) as string[]).map((x) => `"${shown(x)}"`);
    };
    const path = encodePath([10, 10, 400, 400]);
    const check = async (drawn: boolean) => {
      for (const p of [`books/${id}`, 'books', `books/${id}/drawings`]) {
        const { text } = await w.call(ann, 'GET', p);
        for (const s of secrets()) expect(text, p).not.toContain(s);
        if (p === `books/${id}`) expect(text.includes(path)).toBe(drawn);
      }
      expect(w.sent.every((m) => secrets().every((s) => !m.title.includes(s.slice(1, -1))))).toBe(true);
    };
    await check(false);
    await w.call(ben, 'POST', `books/${id}/pick`, { n: 1, i: 1 });
    await check(false);
    await w.call(ben, 'POST', `books/${id}/send`, { n: 1, sketch: DRAWING });
    await check(true);
    const { body, text } = await w.call<{ book: BookView }>(ann, 'POST', `books/${id}/hint`, { n: 1 });
    expect(body.book.turn.clue).toMatch(/^[^a-z]+$/);
    for (const s of secrets()) expect(text).not.toContain(s);
    const miss = await w.call(ann, 'POST', `books/${id}/guess`, { n: 1, text: 'qqq' });
    for (const s of secrets()) expect(miss.text).not.toContain(s);
  });

  it('only lets each person do their part, in order', async () => {
    const w = world();
    const id = await w.start();
    const post = async (who: WebeckeUser, what: string, body: object) => (await w.call(who, 'POST', `books/${id}/${what}`, body)).status;
    expect(await post(ben, 'send', { n: 1, sketch: DRAWING })).toBe(409); // no word yet
    expect(await post(ann, 'pick', { n: 1, i: 0 })).toBe(409);
    expect(await post(ben, 'pick', { n: 1, i: 3 })).toBe(409);
    expect(await post(ben, 'pick', { n: 1, i: 0 })).toBe(200);
    expect(await post(ben, 'pick', { n: 1, i: 1 })).toBe(200); // a change of mind
    expect(await post(ann, 'guess', { n: 1, text: 'cat' })).toBe(409); // not sent
    expect(await post(ann, 'hint', { n: 1 })).toBe(409);
    expect(await post(ben, 'send', { n: 1, sketch: [] })).toBe(409);
    expect(await post(ben, 'send', { n: 1, sketch: [[1, 1, '!!']] })).toBe(400);
    expect(await post(ben, 'send', { n: 1, sketch: DRAWING })).toBe(200);
    expect(await post(ben, 'guess', { n: 1, text: w.word(id) })).toBe(409); // their own
    expect(await post(ben, 'giveup', { n: 1 })).toBe(409);
    expect(await post(ben, 'pick', { n: 1, i: 0 })).toBe(409); // too late
    expect(await post(ann, 'guess', { n: 1, text: '  ' })).toBe(409);
    expect(await post(ann, 'guess', { text: 'cat' })).toBe(400);
    expect(await post(ann, 'dance', { n: 1 })).toBe(400);
    for (const what of ['pick', 'send', 'guess', 'hint', 'giveup']) expect(await post(cat, what, { n: 1, i: 0, text: 'x', sketch: DRAWING })).toBe(404);
  });

  it('counts a double tap once', async () => {
    const w = world();
    const id = await w.start();
    await w.call(ben, 'POST', `books/${id}/pick`, { n: 1, i: 0 });
    const sends = await Promise.all([1, 2, 3].map(() => w.call(ben, 'POST', `books/${id}/send`, { n: 1, sketch: DRAWING })));
    expect(sends.map((s) => s.status).sort()).toEqual([200, 409, 409]);
    const text = w.word(id);
    const guesses = await Promise.all([1, 2, 3].map(() => w.call(ann, 'POST', `books/${id}/guess`, { n: 1, text })));
    expect(guesses.map((s) => s.status).sort()).toEqual([200, 409, 409]);
    expect(await w.look(ann, id)).toMatchObject({ streak: 1, points: 1, turn: { n: 2 } });
    // A give-up from a page that's behind can't touch the next drawing.
    expect((await w.call(ann, 'POST', `books/${id}/giveup`, { n: 1 })).status).toBe(409);
    expect((await w.look(ann, id)).streak).toBe(1);
    // Two guesses at once are both kept.
    await w.draw(ann, id, 2);
    await Promise.all([w.call(ben, 'POST', `books/${id}/guess`, { n: 2, text: 'qq' }), w.call(ben, 'POST', `books/${id}/guess`, { n: 2, text: 'ww' })]);
    expect([...(await w.look(ben, id)).turn.guesses].sort()).toEqual(['qq', 'ww']);
  });

  it('gives three guesses: the last wrong one shows the word, ends the streak and swaps', async () => {
    const w = world();
    const id = await w.start();
    const guess = (text: string, n = 1) => w.call<{ right: boolean; book: BookView }>(ann, 'POST', `books/${id}/guess`, { n, text });
    await w.draw(ben, id, 1);
    await guess(w.word(id));
    await w.draw(ann, id, 2);
    await w.call(ben, 'POST', `books/${id}/guess`, { n: 2, text: w.word(id) });
    await w.draw(ben, id, 3);
    const word = w.word(id);
    expect((await w.look(ann, id)).turn.left).toBe(3);
    expect((await guess('qqq', 3)).body.book).toMatchObject({ streak: 2, turn: { n: 3, left: 2 } });
    // The same guess again costs nothing.
    expect((await guess(' QQQ! ', 3)).status).toBe(409);
    expect((await guess('www', 3)).body.book.turn).toMatchObject({ n: 3, left: 1, guesses: ['qqq', 'www'] });
    const last = await guess('eee', 3);
    expect(last.body).toMatchObject({ right: false, book: { streak: 0, best: 2, turn: { n: 4, yours: true }, last: { n: 3, solved: false, guesses: 3, word } } });
    expect(w.sent.at(-1)).toMatchObject({ to: [ben.id], title: 'Ann ran out of guesses in Pen Pals' });
    expect((await guess(word, 3)).status).toBe(409);
  });

  it('can be got on the third guess, and a drawing already past the limit gets one more', async () => {
    const w = world();
    const id = await w.start();
    await w.draw(ben, id, 1);
    w.raw.prepare('update penpals_drawings set guesses = ? where book_id = ?').run(JSON.stringify(['a1', 'b2']), id);
    expect((await w.call<{ book: BookView }>(ann, 'POST', `books/${id}/guess`, { n: 1, text: w.word(id) })).body).toMatchObject({ right: true, book: { streak: 1 } });
    await w.draw(ann, id, 2);
    w.raw.prepare('update penpals_drawings set guesses = ? where book_id = ? and n = 2').run(JSON.stringify(['a1', 'b2', 'c3', 'd4', 'e5']), id);
    expect((await w.look(ben, id)).turn.left).toBe(1);
    expect((await w.call<{ book: BookView }>(ben, 'POST', `books/${id}/guess`, { n: 2, text: 'zzz' })).body.book.turn.n).toBe(3);
  });

  it('can be something the artist writes, which only they see until it’s guessed', async () => {
    const w = world();
    const id = await w.start();
    const post = (who: WebeckeUser, what: string, body: object, n = 1) => w.call<{ right?: boolean; book: BookView }>(who, 'POST', `books/${id}/${what}`, { n, ...body });
    expect((await post(ann, 'pick', { text: 'mine' })).status).toBe(409);
    for (const text of ['', '  ', '!!', '|', '123']) expect((await post(ben, 'pick', { text })).status, text).toBe(409);
    expect((await post(ben, 'pick', { text: 7 })).status).toBe(400);
    expect((await post(ben, 'pick', { text: 'x'.repeat(401) })).status).toBe(400);
    const wrote = await post(ben, 'pick', { text: '  Our trip | to the zqx beach ' });
    expect(wrote.body.book.turn).toMatchObject({ phase: 'draw', pick: 3 });
    expect(wrote.body.book.turn.words![3]).toBe('Our trip to the zqx beach');
    // A change of mind either way, and it never piles up.
    expect((await post(ben, 'pick', { i: 0 })).body.book.turn.pick).toBe(0);
    expect((await post(ben, 'pick', { text: 'The zqx beach' })).body.book.turn.words).toHaveLength(4);
    expect((await post(ben, 'pick', { i: 3 })).status).toBe(409);
    await post(ben, 'send', { sketch: DRAWING });
    const seen = await w.call<BookView>(ann, 'GET', `books/${id}`);
    expect(seen.body.turn).toMatchObject({ own: true, level: 2, words: null });
    expect(seen.text).not.toContain('zqx');
    expect((await post(ann, 'guess', { text: 'beach' })).text).not.toContain('zqx');
    expect((await post(ann, 'guess', { text: 'a beach at zqx' })).body).toMatchObject({ right: true, book: { points: 2, last: { word: 'The zqx beach', level: 2 } } });
    // The next one starts with three words again.
    expect((await w.look(ann, id)).turn.words).toHaveLength(3);
  });

  it('takes a guess at the artist’s own words in any order, but not a list', () => {
    const own = 'A cat riding a skateboard';
    for (const g of ['cat riding skateboard', 'skateboard riding cats', 'the cat is riding on its skateboard']) expect(saysIt(own, g), g).toBe(true);
    for (const g of ['cat', 'dog riding a skateboard', 'cat dog cow riding skateboard', '']) expect(saysIt(own, g), g).toBe(false);
    expect(saysIt('of', 'x')).toBe(false);
  });

  it('stops hints at half the letters', async () => {
    const w = world();
    const id = await w.start();
    await w.draw(ben, id, 1);
    const most = maxHints(w.word(id));
    for (let i = 0; i < most; i++) expect((await w.call(ann, 'POST', `books/${id}/hint`, { n: 1 })).status).toBe(200);
    expect((await w.look(ann, id)).turn.moreHints).toBe(false);
    expect((await w.call(ann, 'POST', `books/${id}/hint`, { n: 1 })).status).toBe(409);
  });
});

describe('the sketchbook', () => {
  it('has every finished drawing, for those two only, a page at a time', async () => {
    const w = world();
    const id = await w.start();
    for (let n = 1; n <= 14; n++) {
      const [artist, other] = n % 2 ? [ben, ann] : [ann, ben];
      await w.draw(artist, id, n);
      await w.call(other, 'POST', `books/${id}/giveup`, { n });
    }
    await w.draw(ben, id, 15);
    const first = (await w.call<Page[]>(ann, 'GET', `books/${id}/drawings`)).body;
    expect(first.map((p) => p.n)).toEqual([14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
    expect(first[0]).toMatchObject({ artist: ann.id, solved: false, sketch: DRAWING });
    expect((await w.call<Page[]>(ben, 'GET', `books/${id}/drawings?before=3`)).body.map((p) => p.n)).toEqual([2, 1]);
    expect((await w.call(cat, 'GET', `books/${id}/drawings`)).status).toBe(404);
    expect((await w.call(ben, 'GET', `books/${id}/drawings?before=x`)).status).toBe(400);
  });

  it('lets either delete a finished drawing, for good, and nothing else', async () => {
    const w = world();
    const id = await w.start();
    await w.draw(ben, id, 1);
    expect((await w.call(ben, 'DELETE', `books/${id}/drawings/1`)).status).toBe(404); // still being guessed
    await w.call(ann, 'POST', `books/${id}/giveup`, { n: 1 });
    expect((await w.call(cat, 'DELETE', `books/${id}/drawings/1`)).status).toBe(404);
    expect((await w.call(ann, 'DELETE', `books/${id}/drawings/1`)).status).toBe(200);
    expect((await w.call(ann, 'DELETE', `books/${id}/drawings/1`)).status).toBe(404);
    expect(w.raw.prepare('select n from penpals_drawings').all()).toEqual([{ n: 2 }]);
    // The game carries on.
    expect(await w.look(ann, id)).toMatchObject({ last: null, turn: { n: 2, yours: true } });
    await w.draw(ann, id, 2);
  });
});

describe('Your games and notifications', () => {
  const seats = async (w: ReturnType<typeof world>, who: WebeckeUser) =>
    (await (await handleSeats(new Request('https://games.webecke.dev/api/seats'), w.env, who, new Date('2026-12-20T13:00:00Z'))).json()) as { yourMove: boolean; phase: string; ref: string }[];

  it('say whose turn it is', async () => {
    const w = world();
    const id = await w.start();
    expect(await seats(w, ben)).toMatchObject([{ game: 'penpals', ref: id, phase: 'playing', yourMove: true, players: 2, others: [ann.id] }]);
    expect(await seats(w, ann)).toMatchObject([{ yourMove: false }]);
    await w.draw(ben, id, 1);
    expect(await seats(w, ann)).toMatchObject([{ yourMove: true }]);
    expect(await seats(w, ben)).toMatchObject([{ yourMove: false }]);
    expect((await w.call(ann, 'GET', 'books')).body).toMatchObject([{ id, other: ben.id, yourTurn: true, todo: 'guess' }]);
    expect((await w.call(cat, 'GET', 'books')).body).toEqual([]);
  });

  it('wait while a link is waiting', async () => {
    const w = world();
    const id = (await w.call<{ id: string }>(ann, 'POST', 'books', {})).body.id;
    expect(await seats(w, ann)).toMatchObject([{ phase: 'waiting', yourMove: true, players: 1 }]);
    await w.draw(ann, id, 1);
    expect(await seats(w, ann)).toMatchObject([{ phase: 'waiting', yourMove: false }]);
    expect(w.sent).toEqual([]);
  });

  it('go to whoever’s turn it is, unless they have the book open', async () => {
    const w = world();
    const id = await w.start();
    w.sent.length = 0;
    await w.draw(ben, id, 1);
    expect(w.sent).toMatchObject([{ to: [ann.id], title: "Ben played, it's your turn in Pen Pals" }]);
    await w.call(ann, 'POST', `books/${id}/guess`, { n: 1, text: 'zzz' });
    expect(w.sent.length).toBe(1);
    await w.call(ann, 'POST', `books/${id}/guess`, { n: 1, text: w.word(id) });
    expect(w.sent.at(-1)).toMatchObject({ to: [ben.id], title: 'Ann guessed your drawing in Pen Pals' });
    w.online.add(ben.id);
    await w.draw(ann, id, 2);
    expect(w.sent.length).toBe(2);
    w.online.clear();
    await w.call(ben, 'POST', `books/${id}/giveup`, { n: 2 });
    expect(w.sent.at(-1)).toMatchObject({ to: [ann.id], title: 'Ben gave up on your drawing in Pen Pals' });
    // Every change tells the open pages.
    expect(w.changed.length).toBeGreaterThanOrEqual(7);
  });

  it('never undo a move when telling people fails', async () => {
    const w = world();
    const id = await w.start();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    (w.env.PENPALS_LIVE as unknown as { get: () => unknown }).get = () => ({ changed: async () => Promise.reject(new Error('down')) });
    await w.draw(ben, id, 1);
    expect((await w.look(ann, id)).turn.phase).toBe('guess');
    quiet.mockRestore();
  });
});

describe('live', () => {
  it('only connects the two in the book, as who they are', async () => {
    const w = world();
    const id = await w.start();
    const up = { upgrade: 'websocket', 'x-penpals-member': ann.id };
    expect((await w.call(cat, 'GET', `books/${id}/socket`, undefined, up)).status).toBe(404);
    expect((await w.call(null, 'GET', `books/${id}/socket`, undefined, up)).status).toBe(401);
    expect((await w.call(ben, 'GET', `books/${id}/socket`)).status).toBe(426);
    expect(w.connected).toEqual([]);
    expect((await w.call(ben, 'GET', `books/${id}/socket`, undefined, up)).status).toBe(200);
    expect(w.connected).toEqual([ben.id]);
  });

  it('passes strokes to the other person’s pages only', () => {
    const got: Record<string, unknown[]> = {};
    const page = (name: string, userId: string): LiveSocket => ({ userId, send: (m) => (got[name] ??= []).push(JSON.parse(m)) });
    const [a, a2, b] = [page('a', 'ann'), page('a2', 'ann'), page('b', 'ben')];
    const all = [a, a2];
    const book = new LiveBook(() => all);
    book.presence();
    expect(got).toEqual({ a: [{ t: 'here', them: false }], a2: [{ t: 'here', them: false }] });
    all.push(b);
    book.presence();
    expect(got.a!.at(-1)).toEqual({ t: 'here', them: true });
    const stroke = { t: 'stroke', n: 1, at: 0, s: DRAWING[0] };
    book.message(a, JSON.stringify(stroke));
    expect(got.b!.at(-1)).toEqual(stroke);
    expect(got.a!.length + got.a2!.length).toBe(4);
    book.message(a, JSON.stringify({ t: 'changed', version: 99 }));
    book.message(a, 'nope');
    expect(got.b!.at(-1)).toEqual(stroke);
    expect(book.changed(7)).toEqual(['ann', 'ben']);
    expect(got.b!.at(-1)).toEqual({ t: 'changed', version: 7 });
  });

  it('drops what isn’t a message, or is too big', () => {
    for (const bad of [null, 3, '', '{', 'null', '{"t":"stroke"}', '{"t":"stroke","n":1,"at":-1}', '{"t":"here","n":1}', JSON.stringify({ t: 'sketch', n: 1, sketch: 'x'.repeat(LIVE_MAX) })]) expect(parseLive(bad)).toBeNull();
    // A page can't slip the word (or anything else) in beside its stroke.
    expect(parseLive('{"t":"ask","word":"cat"}')).toEqual({ t: 'ask' });
  });
});
