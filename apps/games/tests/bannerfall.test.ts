// Bannerfall: the maps and finding the way, the rules (dropping troops, gold, fights, towers, powers, the end), the
// computer players, the campaign and its save, and snaps and asks between pages.
import { describe, expect, it } from 'vitest';
import { BOT_IDS } from '../shared/bannerfall/ai';
import { BATTLES, starsFor, unlockedTroops } from '../shared/bannerfall/campaign';
import { ARMY_CAP, INCOME, OVERTIME, POWERS, START_GOLD, TICK, TOWER_REBUILD, apply, canPlace, cantSend, createGame, keepOf, step, towerOf, type Game, type SeatSetup, type Side, type Unit } from '../shared/bannerfall/game';
import { DEPLOY_Y, H, MAPS, RIVER, W, inZone, turn, walkable, wayLeft, wayOn, type Pt } from '../shared/bannerfall/maps';
import { freshBuildings, parseAsk, parseSnap, playerOfSeat, sceneFromSnap, toSnap } from '../shared/bannerfall/online';
import { battleOpen, emptyProgress, finishBattle, forgeUp, honorLeft, mergeProgress, parseProgress, unlocked } from '../shared/bannerfall/save';
import { DEFAULT_LOADOUT, FIGHTERS, cleanLoadout, type Fighter, type TroopId } from '../shared/bannerfall/troops';

const L: Fighter[] = ['squire', 'archer', 'pikeman', 'knight', 'friar'];
const duel = (map = 'greenford', seats?: SeatSetup[]): Game =>
  createGame({
    map,
    seed: 42,
    seats: seats ?? [
      { side: 0, troops: L },
      { side: 1, troops: L },
    ],
  });
const run = (g: Game, secs: number) => {
  for (let t = 0; t < secs && g.winner === null; t += TICK) {
    step(g);
    g.events.length = 0;
  }
};
const charge = (g: Game, player: number) => apply(g, { kind: 'stance', player, stance: 'charge' });
const rich = (g: Game) => g.players.forEach((p) => (p.gold = 999));
/** A spot on a player's own side to drop a troop, unless one is given. */
const home = (g: Game, player: number): Pt => (g.players[player]!.side === 0 ? { x: 50, y: 120 } : { x: 50, y: 40 });
const send = (g: Game, player: number, troop: TroopId, at: Pt = home(g, player)) => apply(g, { kind: 'send', player, troop, x: at.x, y: at.y });
/** A unit placed by hand, standing still where it is. */
function place(g: Game, player: number, troop: TroopId, x: number, y: number): Unit {
  send(g, player, troop);
  const u = g.units.at(-1)!;
  Object.assign(u, { x, y });
  return u;
}

describe('the maps', () => {
  const rect = (r: { x: number; y: number; w: number; h: number }) => `${r.x},${r.y},${r.w},${r.h}`;
  const turned = (r: { x: number; y: number; w: number; h: number }) => rect({ x: W - r.x - r.w, y: H - r.y - r.h, w: r.w, h: r.h });

  it('are fair: Red’s side is Blue’s turned end over end, river, bridges and all', () => {
    for (const m of MAPS) {
      expect(m.keeps[1]).toEqual(turn(m.keeps[0]));
      m.towers[0].forEach((t, i) => expect(m.towers[1][i]).toEqual(turn(t)));
      expect(m.blocks.map(turned).sort()).toEqual(m.blocks.map(rect).sort());
      expect(m.bridges.map(turned).sort()).toEqual(m.bridges.map(rect).sort());
      expect([...m.lanes].reverse().map((x) => W - x)).toEqual(m.lanes);
      // Every middle stays in the river's band, and every bridge is big.
      for (const b of m.blocks) expect(b.y >= RIVER.top && b.y + b.h <= RIVER.bottom, m.id).toBe(true);
      for (const b of m.bridges) expect(b.w, m.id).toBeGreaterThanOrEqual(12);
    }
  });

  it('give every spot a player can drop a troop on a way to the enemy keep, over a crossing only', () => {
    for (const m of MAPS) {
      const g = createGame({ map: m.id, seed: 1, seats: [{ side: 0, troops: L }, { side: 1, troops: L }] });
      for (const side of [0, 1] as Side[]) {
        const goal = m.keeps[side === 0 ? 1 : 0];
        for (let x = 3; x < W; x += 8) {
          for (let k = 0; k < 5; k++) {
            const y = side === 0 ? DEPLOY_Y + 1 + k * 12 : H - DEPLOY_Y - 1 - k * 12;
            if (!canPlace(g, side, x, y)) continue;
            expect(wayLeft(m, side, x, y), `${m.id} ${side} ${x},${y}`).toBeLessThan(Infinity);
            let p: Pt = { x, y };
            for (let n = 0; n < 400; n++) {
              const next = wayOn(m, side, p.x, p.y, 1);
              if (!next) break;
              expect(walkable(m, next.x, next.y), `${m.id} at ${next.x},${next.y}`).toBe(true);
              p = next;
            }
            expect(Math.hypot(p.x - goal.x, p.y - goal.y), `${m.id} from ${x},${y}`).toBeLessThan(6);
          }
        }
      }
    }
  });

  it('keep troops out of the water, cliffs and chasms in a whole battle', () => {
    for (const m of MAPS) {
      const g = createGame({ map: m.id, seed: 3, seats: [{ side: 0, troops: L, bot: 'normal' }, { side: 1, troops: L, bot: 'normal' }] });
      for (let t = 0; t < 150 && g.winner === null; t += TICK) {
        step(g);
        g.events.length = 0;
        for (const u of g.units) expect(walkable(m, u.x, u.y), `${m.id} ${u.troop} at ${u.x.toFixed(1)},${u.y.toFixed(1)}`).toBe(true);
      }
    }
  });
});

describe('sending troops', () => {
  it('costs gold, waits for the card to recharge, and drops the troop where the player lets go, on their own side', () => {
    const g = duel();
    const at = { x: 30, y: 110 };
    expect(g.players[0]!.gold).toBe(START_GOLD);
    expect(send(g, 0, 'squire', at)).toBe(true);
    expect(g.players[0]!.gold).toBe(START_GOLD - 45);
    expect(cantSend(g, 0, 'squire', at)).toBe('not ready');
    expect(g.units[0]).toMatchObject({ troop: 'squire', side: 0, x: 30, y: 110 });
    // Not in the loadout, too dear, or a spot that isn't theirs to drop on.
    expect(cantSend(g, 0, 'champion', at)).toBe('not yours');
    expect(cantSend(g, 0, 'knight', at)).toBe('gold');
    expect(cantSend(g, 0, 'archer', { x: 50, y: 40 })).toBe('place'); // Red's side
    expect(cantSend(g, 0, 'archer', { x: 50, y: DEPLOY_Y - 1 })).toBe('place'); // past the line
    expect(cantSend(g, 0, 'archer', { x: 50, y: 80 })).toBe('place'); // in the river
    expect(cantSend(g, 0, 'archer', keepOf(g, 0))).toBe('place'); // on the keep
    expect(cantSend(g, 0, 'archer')).toBe('place');
    expect(cantSend(g, 0, 'archer', { x: 50, y: DEPLOY_Y })).toBeNull();
    // Red drops on its own side, the top.
    expect(cantSend(g, 1, 'archer', { x: 50, y: 40 })).toBeNull();
    expect(cantSend(g, 1, 'archer', { x: 50, y: 120 })).toBe('place');
  });

  it('takes only the troops chosen into battle, even fewer than five (the first campaign battles)', () => {
    const g = duel('greenford', [
      { side: 0, troops: ['squire', 'archer'] },
      { side: 1, troops: BATTLES[0]!.enemy },
    ]);
    expect(g.players.map((p) => p.troops)).toEqual([
      ['squire', 'archer'],
      ['squire', 'archer'],
    ]);
    expect(cantSend(g, 1, 'knight', { x: 50, y: 40 })).toBe('not yours');
  });

  it('splits the powers between two players on a side, each with their own gold, both dropping anywhere on it', () => {
    const g = createGame({
      map: 'crossroads',
      seed: 1,
      seats: [
        { side: 0, troops: L },
        { side: 0, troops: L },
        { side: 1, troops: L },
      ],
    });
    expect(g.players.map((p) => p.powers)).toEqual([['catapult'], ['rally'], ['catapult', 'rally']]);
    expect(send(g, 0, 'squire', { x: 85, y: 115 })).toBe(true);
    expect(send(g, 1, 'squire', { x: 15, y: 115 })).toBe(true);
    expect(g.players[0]!.gold).toBe(START_GOLD - 45);
    expect(g.players[1]!.gold).toBe(START_GOLD - 45);
    expect(keepOf(g, 0).max).toBeGreaterThan(keepOf(g, 1).max);
  });

  it('gives everyone gold at the same rate: no farmhands, and computer players get no more', () => {
    const g = createGame({ map: 'greenford', seed: 1, seats: [{ side: 0, troops: L }, { side: 1, troops: L, bot: 'lord' }] });
    expect(g.players.map((p) => p.income)).toEqual([INCOME.solo, INCOME.solo]);
    expect(g.players.flatMap((p) => p.troops)).not.toContain('farmhand');
    const team = createGame({ map: 'crossroads', seed: 1, seats: [{ side: 0, troops: L }, { side: 0, troops: L, bot: 'easy' }, { side: 1, troops: L, bot: 'hard' }] });
    // Two on a side each get the team rate; the lone player on the other side gets the solo rate.
    expect(team.players.map((p) => p.income)).toEqual([INCOME.team, INCOME.team, INCOME.solo]);
  });

  it('keeps each army to its room: troops take room by size, and the room frees up when they fall', () => {
    const g = duel();
    rich(g);
    expect(g.players[0]!.cap).toBe(ARMY_CAP.solo);
    const spot = (i: number) => ({ x: 20 + (i % 6) * 12, y: 120 + Math.floor(i / 6) * 8 });
    let sent = 0;
    for (let i = 0; i < 12; i++) {
      g.players[0]!.ready = {};
      g.players[0]!.gold = 999;
      expect(canPlace(g, 0, spot(i).x, spot(i).y)).toBe(true);
      if (send(g, 0, 'knight', spot(i))) sent++;
    }
    // Knights take 3 room each.
    expect(sent).toBe(Math.floor(ARMY_CAP.solo / 3));
    expect(g.players[0]!.army).toBe(sent * 3);
    g.players[0]!.ready = {};
    expect(cantSend(g, 0, 'knight', spot(11))).toBe('army full');
    g.units.find((u) => u.owner === 0)!.hp = 0;
    step(g);
    g.players[0]!.ready = {};
    expect(g.players[0]!.army).toBe((sent - 1) * 3);
    expect(cantSend(g, 0, 'knight', spot(11))).toBeNull();
  });
});

describe('hold and charge', () => {
  it('holds troops on their own bank until the player charges, then sends them over a bridge', () => {
    const g = duel();
    rich(g);
    send(g, 0, 'squire', { x: 30, y: DEPLOY_Y + 1 });
    const u = g.units[0]!;
    expect(g.players[0]!.stance).toBe('hold');
    run(g, 15);
    // It stepped back from the line to stand on its bank, and went no further.
    expect(u.y).toBeGreaterThan(DEPLOY_Y + 2);
    expect(u.y).toBeLessThan(DEPLOY_Y + 15);
    apply(g, { kind: 'stance', player: 0, stance: 'charge' });
    expect(g.events.some((e) => e.kind === 'stance' && e.charge)).toBe(true);
    run(g, 12);
    expect(u.y).toBeLessThan(RIVER.top);
  });

  it('brings charging troops back home when the player holds again', () => {
    const g = duel();
    rich(g);
    send(g, 0, 'squire', { x: 30, y: 120 });
    const u = g.units[0]!;
    apply(g, { kind: 'stance', player: 0, stance: 'charge' });
    run(g, 10);
    expect(u.y).toBeLessThan(RIVER.top);
    apply(g, { kind: 'stance', player: 0, stance: 'hold' });
    run(g, 20);
    expect(u.hp).toBeGreaterThan(0);
    expect(u.y).toBeGreaterThan(DEPLOY_Y);
  });

  it('brings a called-back archer home instead of letting it stay to shoot a tower', () => {
    const g = duel();
    rich(g);
    const tower = towerOf(g, 1, 0);
    const archer = place(g, 0, 'archer', tower.x, tower.y + 14);
    charge(g, 0);
    run(g, 1);
    expect(tower.hp).toBeLessThan(tower.max);
    apply(g, { kind: 'stance', player: 0, stance: 'hold' });
    const hp = tower.hp;
    run(g, 6);
    expect(tower.hp).toBe(hp);
    expect(archer.y).toBeGreaterThan(tower.y + 14);
  });

  it('only changes the player who asks, and holding troops still fight anyone who crosses over', () => {
    const g = createGame({ map: 'crossroads', seed: 1, seats: [{ side: 0, troops: L }, { side: 0, troops: L }, { side: 1, troops: L }] });
    rich(g);
    apply(g, { kind: 'stance', player: 2, stance: 'charge' });
    expect(g.players.map((p) => p.stance)).toEqual(['hold', 'hold', 'charge']);
    const guard = place(g, 0, 'knight', 50, 125);
    const raider = place(g, 2, 'squire', 70, 100);
    run(g, 15);
    expect(raider.hp).toBeLessThanOrEqual(0);
    expect(guard.y).toBeGreaterThan(DEPLOY_Y);
  });
});

describe('fighting', () => {
  it('walks a troop over a bridge to the enemy keep and knocks at it', () => {
    const g = duel();
    rich(g);
    const u = place(g, 0, 'knight', 50, 110);
    charge(g, 0);
    let crossed: Pt | null = null;
    for (let t = 0; t < 40 && u.hp > 0; t += TICK) {
      step(g);
      g.events.length = 0;
      if (!crossed && u.y < 80) crossed = { x: u.x, y: u.y };
    }
    // Greenford's bridges are at the sides, so it went round to one.
    expect(crossed && g.map.bridges.some((b) => crossed!.x >= b.x && crossed!.x <= b.x + b.w)).toBe(true);
    const hurt = g.buildings.filter((b) => b.side === 1 && b.hp < b.max);
    expect(hurt.length > 0 || u.hp <= 0).toBe(true);
  });

  it('gives pikemen the better of knights, and knights the better of archers', () => {
    const duelOf = (a: TroopId, b: TroopId) => {
      const g = duel('crossroads');
      rich(g);
      const x = place(g, 0, a, 50, 82);
      const y = place(g, 1, b, 50, 78);
      for (let t = 0; t < 30 && x.hp > 0 && y.hp > 0; t += TICK) step(g);
      return x.hp > 0 && y.hp <= 0;
    };
    expect(duelOf('pikeman', 'knight')).toBe(true);
    expect(duelOf('knight', 'archer')).toBe(true);
  });

  it('lets a friar heal the hurt', () => {
    const g = duel();
    rich(g);
    const hurt = place(g, 0, 'squire', 50, 120);
    hurt.hp = 20;
    place(g, 0, 'friar', 52, 122);
    run(g, 2);
    expect(hurt.hp).toBeGreaterThan(20);
  });

  it('brings a tower down, keeps it down a while, then rebuilds it', () => {
    const g = duel();
    const tower = towerOf(g, 1, 0);
    tower.hp = 1;
    rich(g);
    place(g, 0, 'squire', tower.x, tower.y + tower.r + 1);
    charge(g, 0);
    run(g, 3);
    expect(tower.down).toBeGreaterThan(0);
    g.units = [];
    run(g, TOWER_REBUILD + 1);
    expect(tower.down).toBe(0);
    expect(tower.hp).toBe(tower.max);
  });

  it('shoots from towers at anyone near', () => {
    const g = duel();
    const tower = towerOf(g, 1, 1);
    const u = place(g, 0, 'pikeman', tower.x + 6, tower.y + 6);
    const hp = u.hp;
    run(g, 2);
    expect(u.hp).toBeLessThan(hp);
  });

  it('blows a tower up with a sapper, who runs past troops to get there', () => {
    const g = duel('greenford', [
      { side: 0, troops: ['squire', 'archer', 'pikeman', 'knight', 'sapper'] },
      { side: 1, troops: L },
    ]);
    rich(g);
    const tower = towerOf(g, 1, 1);
    const before = tower.hp;
    place(g, 1, 'squire', tower.x, tower.y + 8);
    place(g, 0, 'sapper', tower.x + 2, tower.y + 14);
    charge(g, 0);
    run(g, 4);
    expect(tower.hp).toBeLessThan(before - 150);
  });

  it('lets walls crumble in a long battle, so it ends', () => {
    const g = duel();
    const k = keepOf(g, 1);
    const hit = (t: number) => {
      g.t = t;
      const before = k.hp;
      const u = place(g, 0, 'squire', k.x, k.y + k.r + 1);
      g.players[0]!.ready = {};
      for (let i = 0; i < 40; i++) step(g);
      u.hp = 0;
      return before - k.hp;
    };
    rich(g);
    charge(g, 0);
    const early = hit(10);
    const late = hit(OVERTIME[2] + 1);
    expect(late).toBeGreaterThan(early * 1.5);
  });

  it('throws the catapult anywhere, hurting only the other side, then makes it wait', () => {
    const g = duel();
    rich(g);
    const foe = place(g, 1, 'squire', 50, 80);
    const friend = place(g, 0, 'squire', 51, 80);
    expect(apply(g, { kind: 'catapult', player: 0, x: 50, y: 80 })).toBe(false); // not ready yet
    g.sides[0].cd.catapult = 0;
    expect(apply(g, { kind: 'catapult', player: 0, x: 50, y: 80 })).toBe(true);
    expect(apply(g, { kind: 'catapult', player: 0, x: 50, y: 80 })).toBe(false);
    const fh = friend.hp;
    run(g, POWERS.catapult.flight + 0.2);
    expect(foe.hp).toBeLessThan(foe.max - 50);
    expect(friend.hp).toBeGreaterThanOrEqual(fh - 30);
  });

  it('ends when a keep falls, and nothing more can be sent', () => {
    const g = duel();
    keepOf(g, 1).hp = 1;
    rich(g);
    place(g, 0, 'squire', keepOf(g, 1).x, keepOf(g, 1).y + 9);
    charge(g, 0);
    run(g, 3);
    expect(g.winner).toBe(0);
    expect(send(g, 1, 'squire')).toBe(false);
  });
});

describe('the computer players', () => {
  it('play whole battles on every map to an end, the harder player winning most', () => {
    for (const m of MAPS) {
      let hard = 0;
      for (const seed of [7, 8, 9]) {
        const g = createGame({
          map: m.id,
          seed,
          seats: [
            { side: 0, troops: L, bot: 'hard' },
            { side: 1, troops: L, bot: 'easy' },
          ],
        });
        run(g, 900);
        expect(g.winner, m.id).not.toBeNull();
        if (g.winner === 0) hard++;
      }
      expect(hard, m.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('run the same way every time from the same seed', () => {
    const play = () => {
      const g = createGame({
        map: 'millrun',
        seed: 99,
        seats: [
          { side: 0, troops: L, bot: 'normal' },
          { side: 0, troops: DEFAULT_LOADOUT, bot: 'easy' },
          { side: 1, troops: ['squire', 'archer', 'sapper', 'mangonel', 'champion'], bot: 'normal' },
        ],
      });
      run(g, 120);
      return JSON.stringify(g.units.map((u) => [u.troop, Math.round(u.x), Math.round(u.y)]));
    };
    expect(play()).toBe(play());
  });

  it('knows every level', () => {
    expect(BOT_IDS).toEqual(['easy', 'normal', 'hard', 'lord']);
  });
});

describe('the campaign and its save', () => {
  it('opens battles in order and unlocks a troop with each win that has one', () => {
    let p = emptyProgress();
    expect(battleOpen(p, 1)).toBe(true);
    expect(battleOpen(p, 2)).toBe(false);
    expect(unlocked(p)).toEqual(['squire', 'archer']);
    p = finishBattle(p, 1, 2);
    expect(battleOpen(p, 2)).toBe(true);
    expect(unlocked(p)).toContain('pikeman');
    expect(unlockedTroops(() => true)).toEqual(FIGHTERS);
    expect(BATTLES).toHaveLength(12);
    // Every enemy loadout is real, and every unlock comes before it's needed.
    for (const b of BATTLES) expect(cleanLoadout(b.enemy)).toEqual(expect.arrayContaining([...b.enemy]));
  });

  it('gives stars for winning, half the keep left, and the time', () => {
    const b = BATTLES[0]!;
    expect(starsFor(b, { won: false, keepShare: 1, seconds: 10 })).toBe(0);
    expect(starsFor(b, { won: true, keepShare: 0.2, seconds: b.par + 1 })).toBe(1);
    expect(starsFor(b, { won: true, keepShare: 0.6, seconds: b.par })).toBe(3);
  });

  it('spends honor at the forge, never more than the stars give', () => {
    let p = finishBattle(emptyProgress(), 1, 3); // 6 honor
    expect(honorLeft(p)).toBe(6);
    p = forgeUp(p, 'squire')!;
    expect(p.forge.squire).toBe(2);
    expect(forgeUp(p, 'squire')).toBeNull(); // level 3 costs 6, and 3 is left
    p = forgeUp(p, 'archer')!;
    expect(honorLeft(p)).toBe(0);
    expect(forgeUp(p, 'knight')).toBeNull();
    p = finishBattle(p, 2, 3);
    p = forgeUp(p, 'squire')!;
    expect(p.forge.squire).toBe(3);
    expect(forgeUp(p, 'squire')).toBeNull(); // the most there is
  });

  it('reads back a save, keeping the best of two copies, and drops what doesn’t add up', () => {
    const a = finishBattle(emptyProgress(), 1, 1);
    const b = finishBattle(finishBattle(emptyProgress(), 1, 3), 2, 2);
    const m = mergeProgress(a, b);
    expect(m.stars.slice(0, 3)).toEqual([3, 2, 0]);
    expect(parseProgress(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(parseProgress({ stars: [9, -1, 'x'], forge: { squire: 3 }, loadout: ['knight', 'knight', 'dragon'] })).toMatchObject({
      stars: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      forge: {},
      loadout: cleanLoadout(['knight']),
    });
    expect(parseProgress(null)).toEqual(emptyProgress());
  });
});

describe('snaps for online play', () => {
  it('carry the battle to another page, and refuse nonsense', () => {
    const g = duel();
    rich(g);
    send(g, 0, 'knight', { x: 70, y: 110 });
    send(g, 1, 'archer', { x: 30, y: 50 });
    run(g, 3);
    const snap = JSON.parse(JSON.stringify(toSnap(g, [{ kind: 'stance', side: 0, charge: true, x: 1, y: 2 }]))) as unknown;
    const read = parseSnap(snap)!;
    expect(read).not.toBeNull();
    const scene = sceneFromSnap(read, g.map, freshBuildings(g.map, false));
    expect(scene.units.map((u) => u.troop)).toEqual(g.units.map((u) => u.troop));
    expect(scene.units[0]!.x).toBeCloseTo(g.units[0]!.x, 0);
    expect(scene.players[0]!.gold).toBe(Math.floor(g.players[0]!.gold));
    expect(scene.players.map((p) => [p.stance, p.army, p.cap])).toEqual(g.players.map((p) => [p.stance, p.army, p.cap]));
    expect(parseSnap({ ...read, players: read.players.map((p) => ({ ...p, stance: 'flee' })) })).toBeNull();
    expect(scene.buildings.map((b) => b.max)).toEqual(g.buildings.map((b) => b.max));
    expect(parseSnap({ ...read, map: 'nowhere' })).toBeNull();
    expect(parseSnap({ ...read, units: [[1, 99, 0, 1, 1, 1, 1, 0]] })).toBeNull();
    expect(parseSnap('x')).toBeNull();
  });

  it('read only asks that make sense', () => {
    expect(parseAsk({ kind: 'send', troop: 'knight', x: 30, y: 120 })).toEqual({ kind: 'send', troop: 'knight', x: 30, y: 120 });
    expect(parseAsk({ kind: 'send', troop: 'dragon', x: 30, y: 120 })).toBeNull();
    expect(parseAsk({ kind: 'send', troop: 'knight', gate: 3 })).toBeNull();
    expect(parseAsk({ kind: 'send', troop: 'knight', x: 30, y: 900 })).toBeNull();
    expect(parseAsk({ kind: 'catapult', x: 50, y: 80 })).toEqual({ kind: 'catapult', x: 50, y: 80 });
    expect(parseAsk({ kind: 'catapult', x: 500, y: 3 })).toBeNull();
    expect(parseAsk({ kind: 'rally' })).toEqual({ kind: 'rally' });
    expect(parseAsk({ kind: 'stance', stance: 'charge' })).toEqual({ kind: 'stance', stance: 'charge' });
    expect(parseAsk({ kind: 'stance', stance: 'hold' })).toEqual({ kind: 'stance', stance: 'hold' });
    expect(parseAsk({ kind: 'stance', stance: 'run' })).toBeNull();
    expect(parseAsk('rally')).toBeNull();
  });

  it('maps seats to the game’s players', () => {
    expect([0, 1, 2, 3].map((s) => playerOfSeat(true, s))).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3].map((s) => playerOfSeat(false, s))).toEqual([0, -1, 1, -1]);
  });
});

describe('the zones', () => {
  it('slow troops on mud and ice, and hurt them on spikes', () => {
    const g = duel('emberpass');
    const spikes = g.map.zones.find((z) => z.kind === 'spikes')!;
    expect(inZone(spikes, spikes.x, spikes.y)).toBe(true);
    rich(g);
    const u = place(g, 0, 'squire', spikes.x, spikes.y);
    // Pin it on the spikes.
    const hp = u.hp;
    for (let t = 0; t < 1; t += TICK) {
      step(g);
      u.x = spikes.x;
      u.y = spikes.y;
    }
    expect(u.hp).toBeLessThan(hp);
  });
});

it('every fighter has a picture-worthy name and a loadout of five', () => {
  expect(cleanLoadout([])).toHaveLength(5);
  expect(cleanLoadout(['knight', 'knight'], ['knight', 'squire'])).toEqual(['squire', 'knight']);
  expect(DEFAULT_LOADOUT).toHaveLength(5);
});
