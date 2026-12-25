import { describe, expect, it } from 'vitest';
import { readLevel, type LevelDef } from '../shared/solnox/level';
import { problems } from './solnox-pair';

describe('the pair’s search', () => {
  /** A corridor with a gate across it. */
  const def = (things: LevelDef['things'], floor = '##############################'): LevelDef => ({
    name: 'Test corridor',
    blurb: '',
    rows: ['##############################', '#............................#', '#............................#', '#.1.2....................A.B.#', floor, '##############################'],
    things,
  });
  const gate = (by: string[]) => ({ kind: 'gate' as const, x: 15, y: 1, w: 1, h: 3, by });
  const plate = (id: string, x: number) => ({ kind: 'plate' as const, id, x, y: 3 });

  it('needs a plate on each side of a gate, as whoever holds the only one is left behind', () => {
    expect(problems(readLevel(def([plate('a', 6), gate(['a'])])))[0]).toMatch(/can’t be finished/);
    expect(problems(readLevel(def([plate('a', 6), gate(['a', 'b']), plate('b', 23)])))).toEqual([]);
  });

  it('sees when both can drop somewhere they can’t get out of, unless a fall brings them back', () => {
    // The gate below opens from up on the left, or from beyond it: if both jump down first, it stays shut.
    const drop = (left: string, floor: string): LevelDef => ({
      name: 'Test drop',
      blurb: '',
      rows: [
        '########################',
        '#......................#',
        '#......................#',
        '#.1.2..................#',
        '########...............#',
        '########...............#',
        '########...............#',
        `########${left}...........A.B#`,
        floor,
        '########################',
      ],
      things: [plate('a', 6), { kind: 'gate', x: 14, y: 1, w: 1, h: 7, by: ['a', 'b'] }, { ...plate('b', 20), y: 7 }],
    });
    const stuck = problems(readLevel(drop('.', '########################')));
    expect(stuck).toHaveLength(1);
    expect(stuck[0]).toMatch(/get stuck/);
    // Brambles down there send them back to the start.
    expect(problems(readLevel(drop('.', '##########xx############')))).toEqual([]);
  });

  it('knows Sol can’t cross a wide shadow pool, nor Nox a sun pool', () => {
    expect(problems(readLevel(def([], '#########nnnnnnnn#############')))[0]).toMatch(/can’t be finished/);
    expect(problems(readLevel(def([], '#########ssssssss#############')))[0]).toMatch(/can’t be finished/);
    expect(problems(readLevel(def([], '#########sss#####nnn##########')))).toEqual([]);
  });
});
