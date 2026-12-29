/**
 * The arcade games as Quest score races (shared/quest/minigames/): each run comes from the
 * race's seed, so everyone gets the same one, it takes no boon picks, and its `maxScore`
 * is above what a strong run reaches in the race's time. The strong runs are bots that
 * play far faster and steadier than a person: a perfect parrier, a caster who never
 * tires, a star slicer who never misses.
 */
import { describe, expect, it } from 'vitest';
import { flap, glide as beeGlide, newRun as newBee, step as beeStep, GROUND_Y, TRUNK_W, BEE_X, type BeeState } from '../shared/buzzybee';
import { STEPS, W, act, distances, enemyAt, isWall, score as dashScore, type DashState, type Dir } from '../shared/dash';
import { parry as parryAt, step as parryStep } from '../shared/parry';
import { questActivity } from '../shared/quest/activity';
import { MINIGAMES } from '../shared/quest/minigames/index';
import { BUZZYBEE_MAX_SCORE, BUZZYBEE_OPTIONS, BUZZYBEE_RUN_MS, buzzybee } from '../shared/quest/minigames/buzzybee';
import { TURKEYTROT_MAX_SCORE, TURKEYTROT_RUN_MS, turkeytrot } from '../shared/quest/minigames/turkeytrot';
import { newRun as newTrot, start as trotStart, step as trotStep, STEP_MS as TROT_STEP } from '../shared/turkeytrot';
import { DASH_MAX_SCORE, DASH_RUN_MS, dash, dashDown, dashFloor, dashRaceRun, dashSeen, packLeft, unpackLeft } from '../shared/quest/minigames/dash';
import { PARRY_MAX_SCORE, PARRY_RUN_MS, parry, parryRaceRun, parrySkipPick } from '../shared/quest/minigames/parry';
import { SLINGER_MAX_SCORE, SLINGER_RUN_MS, slinger, slingerRaceRun, slingerSkipPick } from '../shared/quest/minigames/slinger';
import { STARSLICE_LEVEL, STARSLICE_MAX_SCORE, STARSLICE_OPTIONS, STARSLICE_RUN_MS, starslice } from '../shared/quest/minigames/starslice';
import { RUNES, canCast, cast, step as slingerStep } from '../shared/slinger';
import { FIELD_H, createGame, cut, step as starStep } from '../shared/starslice/game';
import { STALE_MS, paceOf, timeOf } from '../src/games/quest/minigames/pace';
import { MAX_HEARTS, newRun as newTiles, step as tilesStep, tap as tilesTap } from '../shared/tiles';
import { TILES_MAX_SCORE, TILES_RUN_MS, tiles as tilesRace } from '../shared/quest/minigames/tiles';

const SEEDS = Array.from({ length: 60 }, (_, i) => (i + 1) * 104_729);

it('every race is listed, and can be a round’s or a duel’s', () => {
  for (const race of [dash, parry, slinger, buzzybee, turkeytrot, starslice]) {
    expect(MINIGAMES[race.id as keyof typeof MINIGAMES]).toBe(race);
    expect(race.round && race.duel).toBe(true);
  }
});

describe('Dash Race', () => {
  /** Straight for the stairs round the monsters, hitting the weakest one next to you first. */
  function botMove(s: DashState): Dir | 'wait' {
    const p = s.player;
    for (let k = 0; k < 4; k++) if (p.x + STEPS[k]![0] === s.stairs.x && p.y + STEPS[k]![1] === s.stairs.y) return k as Dir;
    let hit: Dir | null = null;
    let hp = Infinity;
    for (let k = 0; k < 4; k++) {
      const e = enemyAt(s, p.x + STEPS[k]![0], p.y + STEPS[k]![1]);
      if (e && e.hp < hp) [hit, hp] = [k as Dir, e.hp];
    }
    if (hit !== null) return hit;
    const walls = s.walls.map((w, i) => w || s.enemies.some((e) => e.y * W + e.x === i));
    const d = distances({ walls }, s.stairs.x, s.stairs.y);
    let best: Dir | 'wait' = 'wait';
    let bd = Infinity;
    for (let k = 0; k < 4; k++) {
      const [x, y] = [p.x + STEPS[k]![0], p.y + STEPS[k]![1]];
      if (!isWall(s, x, y) && d[y * W + x]! < bd) [best, bd] = [k as Dir, d[y * W + x]!];
    }
    return best;
  }
  /** 10 moves a second for the whole race, unless it dies first. */
  function botRun(seed: number) {
    let s = dashRaceRun(seed);
    for (let m = 0; m < (DASH_RUN_MS / 1000) * 10 && s.phase !== 'dead'; m++) {
      s = act(s, botMove(s));
      s = dashDown(s, seed);
    }
    return s;
  }

  it('draws any floor from the seed alone, as a run finds it, so the TV can show it', () => {
    for (const seed of [42, 7, 31337]) {
      let s = dashRaceRun(seed);
      expect(dashFloor(seed, 1).walls).toEqual(s.walls);
      let seen = 1;
      for (let m = 0; m < 600 && s.phase !== 'dead'; m++) {
        s = dashDown(act(s, botMove(s)), seed);
        if (s.phase === 'play' && s.depth > seen) {
          seen = s.depth;
          const floor = dashFloor(seed, s.depth);
          expect(floor.walls).toEqual(s.walls);
          expect(floor.stairs).toEqual(s.stairs);
          expect(floor.depth).toBe(s.depth);
        }
      }
      expect(seen).toBeGreaterThanOrEqual(3);
    }
  });

  it('streams the monsters and gold left on a floor, for the TV to draw, within the stream’s 200 bytes', () => {
    const plain = (s: Pick<DashState, 'enemies' | 'items'>) => ({
      enemies: s.enemies.map((e) => [e.kind, e.x, e.y, e.resting]),
      items: s.items.map((i) => [i.kind, i.x, i.y]),
    });
    let deepest = 1;
    let killed = 0;
    for (const seed of SEEDS) {
      let s = dashRaceRun(seed);
      for (let m = 0; m < 450 && s.phase !== 'dead'; m++) {
        const floor = dashFloor(seed, s.depth);
        const sent = JSON.parse(JSON.stringify(packLeft(s, floor)));
        expect(plain(unpackLeft(sent, floor)!)).toEqual(plain(s));
        if (s.enemies.length < floor.enemies.length) killed++;
        s = dashDown(act(s, botMove(s)), seed);
        deepest = Math.max(deepest, s.depth);
      }
    }
    expect(deepest).toBeGreaterThanOrEqual(4);
    expect(killed).toBeGreaterThan(0);
    // The deepest floors have the most monsters.
    for (const seed of SEEDS) {
      const floor = dashFloor(seed, 20);
      const m = { mg: 'dash', m: [20, 6, 8, 5, 0, packLeft(floor, floor)] };
      expect(questActivity.stream!.player!.parse(m)).not.toBeNull();
    }
  });

  it('turns away what isn’t a floor’s monsters and gold', () => {
    const floor = dashFloor(42, 1);
    for (const bad of [undefined, null, 5, [], [[], 0], [floor.enemies.map(() => 999), 0], [floor.enemies.map(() => 'x'), 0], [floor.enemies.map(() => 0), 'x']]) expect(unpackLeft(bad, floor)).toBeNull();
  });

  it('shows on one floor everyone’s own monsters and gold: once where they agree, and whose where they don’t', () => {
    const { enemies, items } = dashFloor(42, 1);
    const same = dashSeen([{ key: 'ann', enemies, items }, { key: 'ben', enemies, items }]);
    expect(same.enemies.map((e) => e.whose)).toEqual(enemies.map(() => ['ann', 'ben']));
    expect(same.items.map((i) => i.whose)).toEqual(items.map(() => ['ann', 'ben']));
    // Ben has killed the first monster and taken the first item.
    const apart = dashSeen([{ key: 'ann', enemies, items }, { key: 'ben', enemies: enemies.slice(1), items: items.slice(1) }]);
    expect(apart.enemies.find((e) => e.enemy.id === enemies[0]!.id)!.whose).toEqual(['ann']);
    expect(apart.items.find((i) => i.item.id === items[0]!.id)!.whose).toEqual(['ann']);
    expect(dashSeen([{ key: 'ben', enemies: [], items: [] }])).toEqual({ enemies: [], items: [] });
  });

  it('gives everyone the same floors from the seed, however they played the one before', () => {
    expect(botRun(42)).toEqual(botRun(42));
    // Two ways down the first floor: the same second floor.
    const seed = 42;
    const a = dashRaceRun(seed);
    let quick = a;
    while (quick.phase === 'play' && quick.depth === 1) quick = act(quick, botMove(quick));
    let slow = act(act(a, 'wait'), 'wait');
    while (slow.phase === 'play' && slow.depth === 1) slow = act(slow, botMove(slow));
    expect(quick.phase).toBe('boon');
    expect(slow.phase).toBe('boon');
    const [q, w] = [dashDown(quick, seed), dashDown(slow, seed)];
    expect(q.walls).toEqual(w.walls);
    expect(q.stairs).toEqual(w.stairs);
    expect(q.enemies.map((e) => [e.kind, e.x, e.y])).toEqual(w.enemies.map((e) => [e.kind, e.x, e.y]));
  });

  it('takes no pick going down: hearts fill and the next floor starts', () => {
    let s = dashRaceRun(7);
    while (s.phase === 'play') s = act(s, botMove(s));
    s = { ...s, player: { ...s.player, hp: 1 } };
    const down = dashDown(s, 7);
    expect(down.phase).toBe('play');
    expect(down.player.hp).toBe(down.player.maxHp);
    expect([down.player.atk, down.thorns, down.greed, down.leech]).toEqual([1, 0, 0, 0]);
  });

  it('counts gold and floors: the score only goes up, and standing still scores nothing', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      let s = dashRaceRun(seed);
      let still = s;
      for (let m = 0; m < 300 && s.phase !== 'dead'; m++) {
        const next = dashDown(act(s, botMove(s)), seed);
        expect(dashScore(next)).toBeGreaterThanOrEqual(dashScore(s));
        expect(dashScore(next)).toBe(next.gold + 100 * (next.depth - 1));
        s = next;
        still = act(still, 'wait');
      }
      expect(dashScore(s)).toBeGreaterThan(0);
      expect(dashScore(still)).toBe(0);
    }
  });

  it('says the most points wins', () => {
    expect(dash.how).toMatch(/most points wins/);
    expect([dash.how, ...dash.tips!].join(' ')).not.toMatch(/last one standing/);
  });

  it('caps the score above what a strong run reaches', () => {
    const best = Math.max(...SEEDS.map((seed) => dashScore(botRun(seed))));
    expect(best).toBeGreaterThan(300);
    expect(DASH_MAX_SCORE).toBeGreaterThan(best * 2);
  });
});

describe('Parry Race', () => {
  /** Every attacker parried at the very moment it arrives. */
  function perfectRun(seed: number) {
    const s = parryRaceRun(seed);
    while (s.t < PARRY_RUN_MS && s.phase !== 'dead') {
      parrySkipPick(s);
      const next = [...s.strikes].sort((a, b) => a.hitAt - b.hitAt)[0];
      if (!next || next.hitAt > s.t + 50) {
        parryStep(s, Math.min(16, PARRY_RUN_MS - s.t));
        continue;
      }
      if (next.hitAt > s.t) parryStep(s, next.hitAt - s.t);
      if (s.t < PARRY_RUN_MS) parryAt(s, next.dir);
    }
    return s;
  }

  it('sends the same attackers on the same beat from the seed', () => {
    const a = parryRaceRun(5);
    const b = parryRaceRun(5);
    for (let i = 0; i < 300; i++) [a, b].forEach((s) => parryStep(s, 16));
    expect(a).toEqual(b);
    expect(a.strikes.length + (3 - a.hearts)).toBeGreaterThan(0);
  });

  it('takes no pick: every 20 parries, a heart back and on after the breather', () => {
    const s = perfectRun(11);
    expect(s.parries).toBeGreaterThan(20);
    expect(s.phase).toBe('play');
    expect([s.goodBonus, s.perfectBonus, s.slow, s.riposte, s.guard, s.steady, s.maxHearts]).toEqual([0, 0, 0, 0, 0, false, 3]);
  });

  it('caps the score above a perfect run', () => {
    const best = Math.max(...SEEDS.map((seed) => perfectRun(seed).score));
    expect(best).toBeGreaterThan(2000);
    expect(PARRY_MAX_SCORE).toBeGreaterThan(best);
  });
});

describe('Slinger Race', () => {
  /** Casts the rune that hits the most, the moment anything's there, and never misdraws. */
  function tirelessRun(seed: number) {
    const s = slingerRaceRun(seed);
    while (s.t < SLINGER_RUN_MS && s.phase !== 'dead') {
      slingerSkipPick(s);
      slingerStep(s, 50);
      if (!canCast(s) || !s.creatures.length) continue;
      const counts = RUNES.map((r) => s.creatures.filter((c) => c.runes[0] === r).length);
      cast(s, RUNES[counts.indexOf(Math.max(...counts))]!);
    }
    return s;
  }

  it('sends the same creatures from the seed', () => {
    expect(tirelessRun(9)).toEqual(tirelessRun(9));
  });

  it('takes no pick between waves', () => {
    const s = tirelessRun(9);
    expect(s.wave).toBeGreaterThan(2);
    expect([s.slow, s.novas, s.push, s.ward, s.calm, s.scholar, s.maxHearts]).toEqual([0, 0, 0, 0, false, 0, 3]);
  });

  it('caps the score above a tireless run', () => {
    const best = Math.max(...SEEDS.map((seed) => tirelessRun(seed).score));
    expect(best).toBeGreaterThan(1500);
    expect(SLINGER_MAX_SCORE).toBeGreaterThan(best);
  });
});

describe('Buzzy Bee Race', () => {
  /** Flaps whenever she's sinking below the middle of the next gap. */
  function flawless(seed: number) {
    const s: BeeState = newBee(seed, BUZZYBEE_OPTIONS);
    flap(s);
    for (let t = 0; t < BUZZYBEE_RUN_MS && s.phase === 'play'; t += 1000 / 120) {
      const next = s.trunks.find((p) => p.x + TRUNK_W > BEE_X - 20);
      const target = next ? next.gapY + 18 : GROUND_Y / 2;
      if (s.y > target && s.vy > 0) flap(s);
      beeStep(s, 1000 / 120);
    }
    return s;
  }

  it('flies the same meadow from the seed', () => {
    const a = flawless(3);
    expect(a).toEqual(flawless(3));
    // Out at last, once the ramp is at its fastest.
    expect(a.score).toBeGreaterThan(40);
  });

  it('caps the score above a flight that never bumps, ramp and all', () => {
    const best = Math.max(...SEEDS.slice(0, 10).map((seed) => flawless(seed).score));
    expect(best).toBeGreaterThanOrEqual(20);
    // Every trunk the meadow brings by the cap, as a bee that can't bump would pass them.
    const meadow = newBee(3, BUZZYBEE_OPTIONS);
    flap(meadow);
    beeGlide(meadow, BUZZYBEE_RUN_MS);
    expect(BUZZYBEE_MAX_SCORE).toBeGreaterThan(Math.max(best, meadow.score));
    expect(BUZZYBEE_MAX_SCORE).toBeLessThan(meadow.score * 1.2);
  });
});

describe('Turkey Trot Race', () => {
  /** Fred running the whole race and never stopping, whatever he hits: further than any real run. */
  function unstoppable(seed: number) {
    const s = newTrot(seed);
    trotStart(s);
    for (let t = 0; t < TURKEYTROT_RUN_MS; t += TROT_STEP) {
      trotStep(s, TROT_STEP);
      s.phase = 'play';
      s.events.length = 0;
    }
    return s;
  }

  it('runs the same farm from the seed', () => {
    const a = newTrot(3);
    const b = newTrot(3);
    trotStart(a);
    trotStart(b);
    for (let i = 0; i < 2000; i++) [trotStep(a, 16), trotStep(b, 16)];
    expect(a).toEqual(b);
  });

  it('caps the score above the furthest Fred could run in the time', () => {
    const furthest = unstoppable(5).score;
    expect(furthest).toBeGreaterThan(2000);
    expect(TURKEYTROT_MAX_SCORE).toBeGreaterThan(furthest);
    expect(TURKEYTROT_MAX_SCORE).toBeLessThan(furthest * 1.4);
  });
});

describe('Star Slice Race', () => {
  /** Slices every star, comet and moon the moment it's in sight, and never a rock. */
  function sharpRun(seed: number) {
    const game = createGame(STARSLICE_LEVEL, seed, STARSLICE_OPTIONS);
    for (let t = 0; t < STARSLICE_RUN_MS / 1000; t += 1 / 60) {
      starStep(game, 1 / 60);
      for (const b of game.bodies) if (b.slicedAt === null && b.kind !== 'rock' && b.y < FIELD_H) cut(game, { tap: { x: b.x, y: b.y } });
    }
    return game;
  }

  it('keeps going past the level’s target, the same sky for everyone', () => {
    const a = sharpRun(8);
    expect(a).toEqual(sharpRun(8));
    expect(a.phase).toBe('play');
    expect(a.hearts).toBe(1);
  });

  it('is sudden death: one dropped star and you’re out', () => {
    const game = createGame(STARSLICE_LEVEL, 8, STARSLICE_OPTIONS);
    for (let t = 0; t < 30 && game.phase === 'play'; t += 1 / 60) starStep(game, 1 / 60);
    expect(game.phase).toBe('lost');
  });

  it('a slicer who misses now and then goes down within a minute or so', () => {
    // Slices what it sees, but only every so often: the sky's speeding up catches it.
    const lasted = SEEDS.slice(0, 10).map((seed) => {
      const game = createGame(STARSLICE_LEVEL, seed, STARSLICE_OPTIONS);
      let t = 0;
      for (; t < STARSLICE_RUN_MS / 1000 && game.phase === 'play'; t += 1 / 60) {
        starStep(game, 1 / 60);
        if (Math.round(t * 60) % 20 !== 0) continue;
        const next = game.bodies.find((b) => b.slicedAt === null && b.kind !== 'rock' && b.y < FIELD_H);
        if (next) cut(game, { tap: { x: next.x, y: next.y } });
      }
      return t;
    });
    expect(Math.max(...lasted)).toBeLessThan(90);
    expect(Math.min(...lasted)).toBeGreaterThan(5);
  });

  it('caps the score above a run that slices everything', () => {
    const best = Math.max(...SEEDS.map((seed) => sharpRun(seed).sliced));
    expect(best).toBeGreaterThan(30);
    expect(STARSLICE_MAX_SCORE).toBeGreaterThan(best);
  });
});

describe('A streamed race’s pace on the TV (Buzzy Bee, Turkey Trot)', () => {
  // The TV draws the course where the phones are, not by its own clock: a phone that
  // started late or dropped frames is behind the TV's clock, and the course ran ahead.
  it('goes by the TV’s own clock until a phone is heard', () => {
    expect(paceOf([], 1000, 5000)).toBe(5000);
  });

  it('follows the middle of those still going, guessing on a little past their last word', () => {
    const heard = [
      { t: 9000, heard: 1000, out: false },
      { t: 9400, heard: 1000, out: false },
      { t: 30_000, heard: 1000, out: false },
      { t: 2000, heard: 900, out: true },
    ];
    // The TV's clock says 12 seconds; the phones say about 9.4, so the course is there.
    expect(paceOf(heard, 1100, 12_000)).toBe(9500);
    // A word goes stale after a while: no guessing on for ever.
    expect(timeOf(heard[0]!, 1000 + 5000)).toBeLessThan(9000 + 1000);
  });

  it('waits where it is once everyone heard from is out, and falls back if the phones go quiet', () => {
    expect(paceOf([{ t: 4000, heard: 0, out: true }], 100, 9000)).toBeNull();
    expect(paceOf([{ t: 4000, heard: 0, out: false }], STALE_MS + 1, 9000)).toBe(9000);
  });
});

describe('Tiles Race', () => {
  it('plays with Tiles’ own hearts, as its how-to says: a wrong tap costs one, not the run', () => {
    const s = newTiles(5);
    const first = s.rows[0]!.lane;
    tilesTap(s, first);
    expect(s.phase).toBe('play');
    for (let i = 1; i < MAX_HEARTS; i++) {
      tilesTap(s, (s.rows[s.next]!.lane + 1) % 4);
      expect(s.phase).toBe('play');
    }
    tilesTap(s, (s.rows[s.next]!.lane + 1) % 4);
    expect(s.phase).toBe('dead');
    expect(tilesRace.how).toMatch(/heart/);
    expect(tilesRace.how).not.toMatch(/Miss one and you’re out/);
  });

  it('caps the count above tapping every tile the moment it’s dealt', () => {
    const best = Math.max(
      ...SEEDS.slice(0, 10).map((seed) => {
        const s = newTiles(seed);
        for (let t = 0; t < TILES_RUN_MS; t += 4) {
          while (s.next < s.rows.length) tilesTap(s, s.rows[s.next]!.lane);
          tilesStep(s, 4);
        }
        return s.tiles;
      }),
    );
    expect(best).toBeGreaterThan(150);
    expect(TILES_MAX_SCORE).toBeGreaterThan(best);
    expect(TILES_MAX_SCORE).toBeLessThan(best * 1.2);
  });
});
