import { describe, expect, it } from 'vitest';
import { LEVELS } from '../shared/solnox/levels';
import { problems } from './solnox-pair';

// Playing a level through takes a while, so half are here and half in the other file: they run at once.
describe('Sol & Nox’s even levels, played as a pair', () => {
  it.each(LEVELS.map((level, i) => [i + 1, level.name, level] as const).filter(([n]) => n % 2 === 0))(
    'level %i, %s, can be finished with every gem, flag, plate and lever in reach, and nobody can get stuck',
    (_, __, level) => expect(problems(level)).toEqual([]),
    120_000,
  );
});
