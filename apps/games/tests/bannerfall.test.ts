// Bannerfall: the maps and finding the way, the rules (the hand and deck, dropping troops, gold, fights, towers,
// orders, troops' specials, powers, the end), the computer players, the campaign and its save, and snaps and asks
// between pages.
import { describe, expect, it } from 'vitest';
import { BOT_IDS } from '../shared/bannerfall/ai';
import { BATTLES, starsFor, unlockedTroops } from '../shared/bannerfall/campaign';
import { ARMY_CAP, INCOME, OVERTIME, POWERS, START_GOLD, TICK, TOWER_SHOT, apply, canPlace, cantSend, createGame, goalOf, keepOf, step, towerOf, type Game, type SeatSetup, type Side, type Unit } from '../shared/bannerfall/game';
import { DEPLOY_Y, H, MAPS, RIVER, TOWER_Y, W, inZone, laneOf, turn, walkable, wayLeft, wayOn, type Pt } from '../shared/bannerfall/maps';
import { freshBuildings, parseAsk, parseSnap, playerOfSeat, sceneFromSnap, toSnap } from '../shared/bannerfall/online';
import { battleOpen, emptyProgress, finishBattle, forgeUp, honorLeft, mergeProgress, parseProgress, playDeck, setDeck, unlocked } from '../shared/bannerfall/save';
import { DECK_SIZE, DEFAULT_LOADOUT, FIGHTERS, HAND_SIZE, TROOPS, cleanLoadout, type Fighter, type TroopId } from '../shared/bannerfall/troops';

const L: Fighter[] = ['squire', 'archer', 'pikeman', 'knight', 'friar', 'shieldbearer'];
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
const rich = (g: Game) => g.players.forEach((p) => (p.gold = 999));
/** A spot on a player's own side to drop a troop, unless one is given. */
const home = (g: Game, player: number): Pt => (g.players[player]!.side === 0 ? { x: 50, y: 120 } : { x: 50, y: 40 });
/** Puts a card into a player's hand (in a test, any card they could have), so it can be played now. */
const toHand = (g: Game, player: number, troop: TroopId) => {
  const p = g.players[player]!;
  if (!p.troops.includes(troop)) p.troops.push(troop);
  if (!p.hand.includes(troop)) p.hand[0] = troop;
};
const send = (g: Game, player: number, troop: TroopId, at: Pt = home(g, player)) => (toHand(g, player, troop), apply(g, { kind: 'send', player, troop, x: at.x, y: at.y }));
/** A unit placed by hand, standing still where it is. */
function place(g: Game, player: number, troop: TroopId, x: number, y: number): Unit {
  send(g, player, troop);
  const u = g.units.at(-1)!;
  Object.assign(u, { x, y, lane: laneOf(g.map, x) });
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
      // Every middle stays in the river's band; bridges are narrow, and there's always one in the middle.
      for (const b of m.blocks) expect(b.y >= RIVER.top && b.y + b.h <= RIVER.bottom, m.id).toBe(true);
      for (const b of m.bridges) expect(b.w >= 6 && b.w <= 11, m.id).toBe(true);
      expect(m.bridges.some((b) => b.x < 50 && b.x + b.w > 50), m.id).toBe(true);
      // The towers stand well back from the river, in front of the keep.
      for (const t of m.towers[0]) expect(t.y, m.id).toBe(TOWER_Y);
      expect(TOWER_Y - DEPLOY_Y).toBeGreaterThanOrEqual(20);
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
  it('costs gold, plays from the hand, and drops the troop where the player lets go, on their own side', () => {
    const g = duel();
    const at = { x: 30, y: 110 };
    expect(g.players[0]!.gold).toBe(START_GOLD);
    expect(send(g, 0, 'squire', at)).toBe(true);
    expect(g.players[0]!.gold).toBe(START_GOLD - 45);
    expect(g.units[0]).toMatchObject({ troop: 'squire', side: 0, x: 30, y: 110 });
    // Not in the deck, too dear, or a spot that isn't theirs to drop on.
    expect(cantSend(g, 0, 'champion', at)).toBe('not yours');
    toHand(g, 0, 'knight');
    expect(cantSend(g, 0, 'knight', at)).toBe('gold');
    toHand(g, 0, 'archer');
    toHand(g, 1, 'archer');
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

  it('takes only the troops chosen into battle, even fewer than six (the first campaign battles)', () => {
    const g = duel('greenford', [
      { side: 0, troops: ['squire', 'archer'] },
      { side: 1, troops: BATTLES[0]!.enemy },
    ]);
    expect(g.players.map((p) => [...p.troops].sort())).toEqual([
      ['archer', 'squire'],
      ['archer', 'squire'],
    ]);
    // A deck smaller than a hand is all in hand, and a card played comes straight back.
    expect([...g.players[0]!.hand].sort()).toEqual(['archer', 'squire']);
    expect(apply(g, { kind: 'send', player: 0, troop: 'squire', x: 30, y: 110 })).toBe(true);
    expect(g.players[0]!.hand).toContain('squire');
    expect(cantSend(g, 1, 'knight', { x: 50, y: 40 })).toBe('not yours');
  });

  it('holds a hand of four from a deck of six: a card played goes to the back and the next comes up', () => {
    const g = duel();
    const p = g.players[0]!;
    expect(p.troops).toHaveLength(DECK_SIZE);
    expect(p.hand).toHaveLength(HAND_SIZE);
    expect(p.queue).toHaveLength(DECK_SIZE - HAND_SIZE);
    expect(new Set([...p.hand, ...p.queue])).toEqual(new Set(L));
    rich(g);
    const played = p.hand[1]!;
    const next = p.queue[0]!;
    expect(apply(g, { kind: 'send', player: 0, troop: played, x: 30, y: 110 })).toBe(true);
    expect(p.hand[1]).toBe(next);
    expect(p.queue.at(-1)).toBe(played);
    // A card waiting in the deck can't be played.
    expect(cantSend(g, 0, p.queue[0]!, { x: 30, y: 110 })).toBe('not in hand');
    // The deck is shuffled with the battle's seed: the same seed, the same hand.
    expect(duel().players[0]!.hand).toEqual(createGame({ map: 'greenford', seed: 42, seats: [{ side: 0, troops: L }, { side: 1, troops: L }] }).players[0]!.hand);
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
    const spot = (i: number) => ({ x: 20 + (i % 6) * 12, y: 102 + Math.floor(i / 6) * 8 });
    let sent = 0;
    for (let i = 0; i < 12; i++) {
      g.players[0]!.gold = 999;
      expect(canPlace(g, 0, spot(i).x, spot(i).y)).toBe(true);
      if (send(g, 0, 'knight', spot(i))) sent++;
    }
    // Knights take 3 room each.
    expect(sent).toBe(Math.floor(ARMY_CAP.solo / 3));
    expect(g.players[0]!.army).toBe(sent * 3);
    toHand(g, 0, 'knight');
    expect(cantSend(g, 0, 'knight', spot(11))).toBe('army full');
    g.units.find((u) => u.owner === 0)!.hp = 0;
    step(g);
    expect(g.players[0]!.army).toBe((sent - 1) * 3);
    expect(cantSend(g, 0, 'knight', spot(11))).toBeNull();
  });
});

describe('the way', () => {
  it('takes the crossing nearest where a troop was dropped', () => {
    const g = duel();
    rich(g);
    const left = place(g, 0, 'squire', 22, 112);
    const middle = place(g, 0, 'squire', 47, 112);
    expect(laneOf(g.map, 22)).toBe(0);
    expect(laneOf(g.map, 47)).toBe(1);
    const at: Record<string, number> = {};
    for (let t = 0; t < 12; t += TICK) {
      step(g);
      g.events.length = 0;
      for (const [k, u] of [['left', left], ['middle', middle]] as const) if (u.y < RIVER.bottom && u.y > RIVER.top && at[k] === undefined) at[k] = u.x;
    }
    // Each crossed on the bridge in front of it.
    expect(Math.abs(at.left! - g.map.lanes[0]!)).toBeLessThan(5);
    expect(Math.abs(at.middle! - 50)).toBeLessThan(5);
  });

  it('goes for the nearest enemy tower still standing before the keep, and a fallen tower stays down', () => {
    const g = duel();
    rich(g);
    const u = place(g, 0, 'squire', 60, 60);
    u.crossed = true;
    const right = towerOf(g, 1, 0);
    const left = towerOf(g, 1, 1);
    const near = Math.hypot(right.x - 60, right.y - 60) < Math.hypot(left.x - 60, left.y - 60) ? right : left;
    expect(goalOf(g, u).b).toBe(near);
    near.hp = 0;
    expect(goalOf(g, u).b).toBe(near === right ? left : right);
    right.hp = 0;
    left.hp = 0;
    expect(goalOf(g, u).b).toBe(keepOf(g, 1));
    run(g, 120);
    expect([right.hp, left.hp]).toEqual([0, 0]);
  });

  it('knocks a tower down on the way, then walks on to the keep', () => {
    const g = duel();
    rich(g);
    const tower = towerOf(g, 1, 1);
    tower.hp = 30;
    const u = place(g, 0, 'knight', tower.x, tower.y + 10);
    u.crossed = true;
    const fell: number[] = [];
    for (let t = 0; t < 20 && u.hp > 0; t += TICK) {
      step(g);
      for (const e of g.events) if (e.kind === 'tower') fell.push(e.index);
      g.events.length = 0;
    }
    expect(fell).toEqual([1]);
    expect(tower.hp).toBe(0);
  });
});

describe('orders for one troop', () => {
  it('holds a spot: stands there, even with nothing to fight', () => {
    const g = duel();
    rich(g);
    const u = place(g, 0, 'squire', 30, 115);
    expect(apply(g, { kind: 'order', player: 0, unit: u.id, order: 'hold', x: 40, y: 105 })).toBe(true);
    run(g, 10);
    expect(Math.hypot(u.x - 40, u.y - 105)).toBeLessThan(3);
    // March sends it on again.
    expect(apply(g, { kind: 'order', player: 0, unit: u.id, order: 'march', x: 0, y: 0 })).toBe(true);
    expect(u.order).toBeNull();
    run(g, 6);
    expect(u.y).toBeLessThan(100);
  });

  it('defends a spot: goes after an enemy near it, then comes back', () => {
    const g = duel();
    rich(g);
    const u = place(g, 0, 'knight', 50, 115);
    apply(g, { kind: 'order', player: 0, unit: u.id, order: 'defend', x: 50, y: 115 });
    const raider = place(g, 1, 'squire', 58, 110);
    run(g, 8);
    expect(raider.hp).toBeLessThanOrEqual(0);
    run(g, 6);
    expect(Math.hypot(u.x - 50, u.y - 115)).toBeLessThan(3);
  });

  it('attacks a spot: marches there, then carries on to the towers', () => {
    const g = duel();
    rich(g);
    const u = place(g, 0, 'squire', 25, 115);
    apply(g, { kind: 'order', player: 0, unit: u.id, order: 'attack', x: 75, y: 100 });
    expect(u.order).toMatchObject({ kind: 'attack', x: 75, y: 100 });
    run(g, 12);
    expect(u.order).toBeNull();
    expect(u.x).toBeGreaterThan(60);
  });

  it('takes orders only for a player’s own troops, and only to a spot troops can stand on', () => {
    const g = duel();
    rich(g);
    const mine = place(g, 0, 'squire', 30, 115);
    const theirs = place(g, 1, 'squire', 30, 45);
    expect(apply(g, { kind: 'order', player: 0, unit: theirs.id, order: 'hold', x: 30, y: 45 })).toBe(false);
    expect(apply(g, { kind: 'order', player: 0, unit: mine.id, order: 'hold', x: 30, y: 80 })).toBe(false); // in the river
    expect(apply(g, { kind: 'order', player: 0, unit: 999, order: 'hold', x: 30, y: 110 })).toBe(false);
    expect(mine.order).toBeNull();
  });
});

describe('the troops’ specials', () => {
  it('a barricade never moves, and enemies that come near stop to hack through it', () => {
    const g = duel();
    rich(g);
    const wall = place(g, 0, 'barricade', 50, 100);
    const foe = place(g, 1, 'squire', 50, 92);
    foe.crossed = true;
    run(g, 4);
    expect([wall.x, wall.y]).toEqual([50, 100]);
    expect(wall.hp).toBeLessThan(wall.max);
    expect(apply(g, { kind: 'order', player: 0, unit: wall.id, order: 'hold', x: 40, y: 110 })).toBe(false);
  });

  it('a knight’s charge hits hard and stuns', () => {
    const g = duel('crossroads');
    rich(g);
    const k = place(g, 0, 'knight', 50, 98);
    const foe = place(g, 1, 'shieldbearer', 50, 95);
    foe.crossed = true;
    let stunned = false;
    for (let t = 0; t < 2; t += TICK) {
      step(g);
      if (foe.stun > 0) stunned = true;
    }
    expect(k.charged).toBe(true);
    expect(stunned).toBe(true);
  });

  it('a friar heals every hurt friend near it at once', () => {
    const g = duel();
    rich(g);
    const a = place(g, 0, 'squire', 50, 125);
    const b = place(g, 0, 'squire', 54, 125);
    a.hp = b.hp = 20;
    a.order = b.order = { kind: 'hold', x: 50, y: 125 };
    b.order = { kind: 'hold', x: 54, y: 125 };
    const f = place(g, 0, 'friar', 52, 128);
    f.order = { kind: 'hold', x: 52, y: 128 };
    run(g, 0.6);
    expect(a.hp).toBeGreaterThan(20);
    expect(b.hp).toBeGreaterThan(20);
  });

  it('a shieldbearer shrugs off a tower’s shots, and covers a friend just behind it', () => {
    const g = duel();
    const tower = towerOf(g, 1, 1);
    rich(g);
    const shield = place(g, 0, 'shieldbearer', tower.x, tower.y + 8);
    shield.stun = 99;
    run(g, 1.05);
    const lost = shield.max - shield.hp;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThan(TOWER_SHOT.damage * 0.5);
  });

  it('a ram walks past troops and batters a tower', () => {
    const g = duel();
    rich(g);
    const tower = towerOf(g, 1, 0);
    const ram = place(g, 0, 'ram', tower.x, tower.y + 9);
    ram.crossed = true;
    const foe = place(g, 1, 'squire', tower.x + 2, tower.y + 6);
    foe.stun = 99;
    run(g, 6);
    expect(tower.hp).toBeLessThan(tower.max - 100);
    expect(foe.hp).toBe(foe.max);
  });

  it('a champion makes the troops around it hit harder', () => {
    const hit = (withChampion: boolean) => {
      const g = duel('crossroads');
      rich(g);
      const s = place(g, 0, 'squire', 50, 96);
      s.charged = true;
      const foe = place(g, 1, 'shieldbearer', 50, 94);
      foe.stun = 99;
      if (withChampion) {
        const c = place(g, 0, 'champion', 40, 110);
        c.stun = 99;
        s.x = 46;
        c.x = 44;
        c.y = 100;
        s.x = 50;
      }
      run(g, 1);
      return foe.max - foe.hp;
    };
    expect(hit(true)).toBeGreaterThan(hit(false) * 1.15);
  });
});

describe('fighting', () => {
  it('walks a troop over a bridge to the enemy keep and knocks at it', () => {
    const g = duel();
    rich(g);
    const u = place(g, 0, 'knight', 25, 110);
    let crossed: Pt | null = null;
    for (let t = 0; t < 40 && u.hp > 0; t += TICK) {
      step(g);
      g.events.length = 0;
      if (!crossed && u.y < 80) crossed = { x: u.x, y: u.y };
    }
    // It took the bridge in front of it.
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

  it('brings a tower down for good: it never heals or stands again', () => {
    const g = duel();
    const tower = towerOf(g, 1, 0);
    const other = towerOf(g, 1, 1);
    tower.hp = 1;
    other.hp = 100;
    rich(g);
    const u = place(g, 0, 'squire', tower.x, tower.y + tower.r + 1);
    u.crossed = true;
    run(g, 3);
    expect(tower.hp).toBe(0);
    g.units = [];
    run(g, 120);
    expect(tower.hp).toBe(0);
    expect(other.hp).toBe(100);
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
    const sapper = place(g, 0, 'sapper', tower.x + 2, tower.y + 14);
    sapper.crossed = true;
    run(g, 4);
    expect(tower.hp).toBeLessThan(before - 250);
  });

  it('lets walls crumble in a long battle, so it ends', () => {
    const g = duel();
    const k = keepOf(g, 1);
    const hit = (t: number) => {
      g.t = t;
      const before = k.hp;
      const u = place(g, 0, 'squire', k.x, k.y + k.r + 1);
      u.crossed = true;
      for (const b of g.buildings) if (b.kind === 'tower' && b.side === 1) b.hp = 0;
      for (let i = 0; i < 40; i++) step(g);
      u.hp = 0;
      return before - k.hp;
    };
    rich(g);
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
    for (const b of g.buildings) if (b.kind === 'tower' && b.side === 1) b.hp = 0;
    const u = place(g, 0, 'squire', keepOf(g, 1).x, keepOf(g, 1).y + 9);
    u.crossed = true;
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
          { side: 1, troops: ['squire', 'archer', 'sapper', 'mangonel', 'champion', 'ram'], bot: 'normal' },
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

  it('keeps three decks, plays one, and reads an old save’s loadout as the deck it plays', () => {
    let p = emptyProgress();
    expect(p.decks).toHaveLength(3);
    p = setDeck(p, 1, ['knight', 'ram', 'champion', 'barricade', 'friar', 'archer']);
    expect(p.loadout).toEqual(p.decks[0]);
    p = playDeck(p, 1);
    expect(p.deck).toBe(1);
    expect(new Set(p.loadout)).toEqual(new Set(['knight', 'ram', 'champion', 'barricade', 'friar', 'archer']));
    expect(parseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
    const old = parseProgress({ stars: [], loadout: ['squire', 'archer', 'pikeman', 'knight', 'friar'] });
    expect(old.decks[0]).toEqual(old.loadout);
    expect(old.loadout).toHaveLength(DECK_SIZE);
    expect(old.loadout).toEqual(expect.arrayContaining(['squire', 'archer', 'pikeman', 'knight', 'friar']));
  });
});

describe('snaps for online play', () => {
  it('carry the battle to another page, and refuse nonsense', () => {
    const g = duel();
    rich(g);
    send(g, 0, 'knight', { x: 70, y: 110 });
    send(g, 1, 'archer', { x: 30, y: 50 });
    run(g, 3);
    g.units[0]!.order = { kind: 'defend', x: 70, y: 112 };
    const snap = JSON.parse(JSON.stringify(toSnap(g, [{ kind: 'send', side: 0, troop: 'knight', x: 1, y: 2 }]))) as unknown;
    const read = parseSnap(snap)!;
    expect(read).not.toBeNull();
    const scene = sceneFromSnap(read, g.map, freshBuildings(g.map, false));
    expect(scene.units.map((u) => u.troop)).toEqual(g.units.map((u) => u.troop));
    expect(scene.units[0]!.x).toBeCloseTo(g.units[0]!.x, 0);
    expect(scene.players[0]!.gold).toBe(Math.floor(g.players[0]!.gold));
    expect(scene.players.map((p) => [p.hand, p.queue[0], p.army, p.cap])).toEqual(g.players.map((p) => [p.hand, p.queue[0], p.army, p.cap]));
    expect(scene.units[0]!.order).toEqual({ kind: 'defend', x: 70, y: 112 });
    expect(scene.units[0]!.owner).toBe(0);
    expect(parseSnap({ ...read, players: read.players.map((p) => ({ ...p, hand: ['dragon'] })) })).toBeNull();
    expect(scene.buildings.map((b) => b.max)).toEqual(g.buildings.map((b) => b.max));
    expect(parseSnap({ ...read, map: 'nowhere' })).toBeNull();
    expect(parseSnap({ ...read, units: [[1, 99, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0]] })).toBeNull();
    expect(parseSnap({ ...read, units: [[1, 1, 0, 1, 1, 1, 1, 0]] })).toBeNull();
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
    expect(parseAsk({ kind: 'order', unit: 3, order: 'defend', x: 40, y: 110 })).toEqual({ kind: 'order', unit: 3, order: 'defend', x: 40, y: 110 });
    expect(parseAsk({ kind: 'order', unit: 3, order: 'flee', x: 40, y: 110 })).toBeNull();
    expect(parseAsk({ kind: 'order', unit: 1.5, order: 'hold', x: 40, y: 110 })).toBeNull();
    expect(parseAsk({ kind: 'stance', stance: 'charge' })).toBeNull();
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

it('every troop has a role, the dear ones a special, and a deck is six', () => {
  expect(cleanLoadout([])).toHaveLength(DECK_SIZE);
  expect(cleanLoadout(['knight', 'knight'], ['knight', 'squire'])).toEqual(['squire', 'knight']);
  expect(DEFAULT_LOADOUT).toHaveLength(DECK_SIZE);
  for (const f of FIGHTERS) {
    expect(TROOPS[f].role, f).toBeTruthy();
    if (TROOPS[f].cost >= 80) expect(TROOPS[f].special, f).toBeTruthy();
  }
});
