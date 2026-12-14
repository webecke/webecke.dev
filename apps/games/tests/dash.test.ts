// Dungeon Dash's rules.
import { describe, expect, it } from 'vitest';
import { BOONS, H, KINDS, W, act, choose, distances, monsterCount, newRun, score, type DashState, type Enemy } from '../shared/dash';

/** A floor with no walls, monsters or items, you in the middle and the stairs in a corner. */
function emptyFloor(seed = 1): DashState {
  const s = newRun(seed);
  s.walls = Array(W * H).fill(false);
  s.enemies = [];
  s.items = [];
  s.player.x = 3;
  s.player.y = 4;
  s.stairs = { x: 0, y: 0 };
  return s;
}

const monster = (kind: Enemy['kind'], x: number, y: number, extra: Partial<Enemy> = {}): Enemy => ({ id: 99, kind, x, y, hp: KINDS[kind].hp, maxHp: KINDS[kind].hp, atk: KINDS[kind].atk, resting: false, ...extra });

describe('floors', () => {
  it('come from the seed', () => {
    expect(newRun(42)).toEqual(newRun(42));
    expect(newRun(42).walls).not.toEqual(newRun(43).walls);
  });

  it('can always be walked: the stairs and everything on the floor are reachable', () => {
    for (let seed = 0; seed < 200; seed++) {
      let s = newRun(seed);
      for (let depth = 1; depth <= 12; depth++) {
        const dist = distances(s, s.player.x, s.player.y);
        expect(dist[s.stairs.y * W + s.stairs.x], `seed ${seed} floor ${depth}`).not.toBe(Infinity);
        for (const thing of [...s.enemies, ...s.items]) {
          expect(s.walls[thing.y * W + thing.x]).toBe(false);
          if (thing.kind !== 'ghost') expect(dist[thing.y * W + thing.x]).toBeGreaterThanOrEqual(3);
        }
        expect(s.walls[s.player.y * W + s.player.x]).toBe(false);
        // Down to the next floor.
        s = { ...s, phase: 'boon', offer: ['sword', 'greed', 'thorns'], depth: s.depth + 1 };
        s = choose(s, 'sword');
      }
    }
  });

  it('get more monsters, and tougher kinds, deeper down', () => {
    expect(monsterCount(1)).toBe(2);
    expect(monsterCount(10)).toBe(9);
    expect(monsterCount(50)).toBe(12);
    expect(newRun(5).enemies.every((e) => KINDS[e.kind].from === 1)).toBe(true);
  });
});

describe('moving', () => {
  it('steps, but a wall or the edge doesn’t use a turn', () => {
    let s = emptyFloor();
    s = act(s, 0);
    expect([s.player.x, s.player.y, s.turns]).toEqual([3, 3, 1]);
    s.walls[3 * W + 4] = true;
    const bumped = act(s, 1);
    expect([bumped.player.x, bumped.turns, bumped.events]).toEqual([3, 1, [{ type: 'bump' }]]);
    s.player.x = 0;
    expect(act(s, 3).turns).toBe(1);
  });

  it('picks up gold and potions', () => {
    let s = emptyFloor();
    s.player.hp = 2;
    s.items = [
      { id: 1, kind: 'gold', x: 3, y: 3, value: 10 },
      { id: 2, kind: 'potion', x: 3, y: 2, value: 0 },
    ];
    s = act(act(s, 0), 0);
    expect([s.gold, s.player.hp, s.items]).toEqual([10, 4, []]);
    s.greed = 1;
    s.items = [{ id: 3, kind: 'gold', x: 3, y: 1, value: 10 }];
    expect(act(s, 0).gold).toBe(25);
  });

  it('takes the stairs down to a pick of three different boons', () => {
    let s = emptyFloor();
    s.stairs = { x: 3, y: 3 };
    s = act(s, 0);
    expect(s.phase).toBe('boon');
    expect(s.depth).toBe(2);
    expect(new Set(s.offer).size).toBe(3);
    expect(score(s)).toBe(100);
    // Full hearts: no point offering to heal them.
    expect(s.offer).not.toContain('heal');
    expect(act(s, 0)).toBe(s);
    const next = choose(s, s.offer[0]!);
    expect(next.phase).toBe('play');
    expect(choose(s, 'nonsense' as never)).toBe(s);
  });
});

describe('fighting', () => {
  it('hits a monster by stepping into it, and kills it for gold', () => {
    let s = emptyFloor();
    s.enemies = [monster('slime', 3, 3, { resting: true })];
    s = act(s, 0);
    expect(s.enemies[0]!.hp).toBe(1);
    expect(s.player.y).toBe(4);
    s = act(s, 0);
    expect(s.enemies).toEqual([]);
    expect([s.kills, s.gold]).toEqual([1, KINDS.slime.gold]);
  });

  it('monsters next to you hit you; slow ones only every other turn', () => {
    let s = emptyFloor();
    s.enemies = [monster('rat', 3, 3, { hp: 9 }), monster('ogre', 4, 4, { id: 98, hp: 9 })];
    s = act(s, 'wait');
    expect(s.player.hp).toBe(5 - 1 - 2);
    s = act(s, 'wait');
    expect(s.player.hp).toBe(1); // The ogre rested.
    s = act(s, 'wait');
    expect(s.phase).toBe('dead');
    expect(s.player.hp).toBe(0);
    expect(act(s, 0)).toBe(s);
  });

  it('monsters come at you around walls', () => {
    let s = emptyFloor();
    s.enemies = [monster('skeleton', 3, 0)];
    s.walls[1 * W + 3] = true;
    s = act(s, 'wait');
    const e = s.enemies[0]!;
    expect(Math.abs(e.x - 3) + e.y).toBe(1);
  });

  it('spiked armor hurts what hits you; bloodthirst heals', () => {
    let s = emptyFloor();
    s.thorns = 1;
    s.enemies = [monster('rat', 3, 3)];
    s = act(s, 'wait');
    expect([s.player.hp, s.enemies.length, s.kills]).toEqual([4, 0, 1]);

    s = emptyFloor();
    s.leech = 4; // Every kill.
    s.player.hp = 3;
    s.enemies = [monster('rat', 3, 3)];
    s = act(s, 0);
    expect(s.player.hp).toBe(4);
  });

  it('every boon does something', () => {
    for (const id of Object.keys(BOONS) as (keyof typeof BOONS)[]) {
      const s: DashState = { ...emptyFloor(), phase: 'boon', offer: [id], depth: 2 };
      s.player.hp = 2;
      const after = choose(s, id);
      const before = { ...s.player, thorns: s.thorns, greed: s.greed, leech: s.leech };
      expect({ ...after.player, thorns: after.thorns, greed: after.greed, leech: after.leech }, id).not.toEqual(before);
    }
  });
});
