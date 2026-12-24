/**
 * Night Shift's rules: a fox burglar drops onto a tower's roof and works down to the street,
 * riding the elevators, slipping into the lit doors for the blueprints behind them, and
 * dodging the watchbots that step out of the others. With every blueprint, the street
 * door opens and the next, taller tower waits. No React, no DOM: the page
 * (src/games/nightshift/) runs `step` on a fixed clock and draws what it leaves.
 *
 * Shots fly at one of three heights. Standing shoots and is hit "high"; ducking shoots
 * "low" and only low shots hit it; jumping shoots "top" (up at the lamps, and a standing
 * bot's head) and only high shots hit it. So: duck under high shots, jump over low ones.
 * A lamp shot down falls on whatever's under it and puts the tower in the dark for a
 * while, when the bots are slow and miss more.
 *
 * Elevators: a shaft's car stops level with a floor. Level, it's part of the floor: walk
 * in, and hold up or down to ride; walk out at any floor. Not level, the shaft is a drop
 * nobody walks into. Stand by a shaft and its car comes to your floor.
 */
import { SHAFT_HALF, WIDTH, makeRng, type TowerPlan } from './tower';

/** The rules' clock: `step` runs in ticks of this many seconds. */
export const TICK = 1 / 60;
/** Half the fox's width. */
export const FOX_HALF = 0.3;
/** How near the fox's middle comes to a shaft's middle without being in it. */
export const REACH = SHAFT_HALF + FOX_HALF;
export const WALK = 3.4;
export const JUMP_TIME = 0.62;
/** How long it takes to grab a blueprint, inside the door. */
export const DOOR_TIME = 0.9;
/** Floors a second, riding. */
export const CAR_SPEED = 2.6;
/** How near a shaft you stand for its car to come. */
export const CALL_DIST = 2.4;
export const SHOT_SPEED = 13;
export const SHOT_GAP = 0.28;
export const MAX_SHOTS = 2;
/** How long the lights stay out. */
export const DARK_TIME = 7;
/** How long a lamp takes to fall. */
export const LAMP_FALL = 0.35;
export const START_LIVES = 3;
export const MAX_LIVES = 5;
/** Points for an extra life, each time. */
export const LIFE_EVERY = 10_000;
export const POINTS = { bot: 100, lamp: 300, file: 500, tower: 1000 } as const;

export type Height = 'high' | 'low' | 'top';
export type Stance = 'stand' | 'duck' | 'jump';

export interface Input {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  fire: boolean;
}

export const IDLE: Input = { left: false, right: false, up: false, down: false, fire: false };

export interface Car {
  /** Where it is: a floor, part way between two while it moves. */
  pos: number;
  /** The floor it's heading for. */
  target: number;
}

export interface Door {
  floor: number;
  x: number;
  file: boolean;
  /** A blueprint door already emptied. */
  done: boolean;
  /** Seconds left of a bot stepping out (the door's open). */
  opening: number;
}

export interface Lamp {
  floor: number;
  x: number;
  /** 0 hanging, up to 1 as it falls, then gone. */
  fall: number;
  state: 'on' | 'falling' | 'gone';
}

export interface Bot {
  id: number;
  floor: number;
  x: number;
  facing: 1 | -1;
  /** Seconds left stepping out of its door: it can't shoot yet. */
  out: number;
  /** Seconds left ducking. */
  duck: number;
  /** Seconds to its next shot. */
  cool: number;
  /** How close it likes to get. */
  range: number;
  /** Seconds left of falling over, once hit; then it's gone. */
  down: number;
}

export interface Shot {
  from: 'fox' | 'bot';
  floor: number;
  x: number;
  vx: number;
  height: Height;
}

export type GameEvent =
  | { kind: 'shoot'; from: 'fox' | 'bot' }
  | { kind: 'bot-down'; x: number; floor: number; points: number; by: 'shot' | 'lamp' }
  | { kind: 'lamp'; x: number; floor: number }
  | { kind: 'file'; x: number; floor: number; left: number }
  | { kind: 'hurt' }
  | { kind: 'locked'; left: number }
  | { kind: 'life' }
  | { kind: 'cleared'; bonus: number }
  | { kind: 'ding'; floor: number };

export interface Fox {
  x: number;
  /** The floor: part way between two while riding. */
  floor: number;
  facing: 1 | -1;
  stance: Stance;
  /** Seconds left of a jump. */
  air: number;
  /** The shaft whose car the fox is in, if any. */
  car: number | null;
  /** The door the fox is inside, and how long until out. */
  inDoor: { door: number; t: number } | null;
  /** Seconds left of not being hit, after coming back. */
  safe: number;
  cool: number;
}

export interface Game {
  plan: TowerPlan;
  phase: 'play' | 'hurt' | 'cleared' | 'over';
  /** Seconds left of the hurt pause, before coming back (or the end). */
  hurtT: number;
  fox: Fox;
  cars: Car[];
  doors: Door[];
  lamps: Lamp[];
  bots: Bot[];
  shots: Shot[];
  /** Seconds the lights are still out. */
  dark: number;
  score: number;
  /** What getting out of this tower paid, once out. */
  bonus: number;
  lives: number;
  /** The next score that earns a life. */
  nextLife: number;
  /** Seconds on this tower. */
  time: number;
  spawnT: number;
  lockedT: number;
  nextId: number;
  prev: Input;
  rand: () => number;
  events: GameEvent[];
}

export function createGame(plan: TowerPlan, opts: { score?: number; lives?: number; seed?: number } = {}): Game {
  const score = opts.score ?? 0;
  return {
    plan,
    phase: 'play',
    hurtT: 0,
    fox: { x: plan.startX, floor: 0, facing: plan.startX < WIDTH / 2 ? 1 : -1, stance: 'stand', air: 0, car: null, inDoor: null, safe: 0, cool: 0 },
    cars: plan.shafts.map((s) => ({ pos: s.start, target: s.start })),
    doors: plan.doors.map((d) => ({ ...d, done: false, opening: 0 })),
    lamps: plan.lamps.map((l) => ({ ...l, fall: 0, state: 'on' as const })),
    bots: [],
    shots: [],
    dark: 0,
    score,
    bonus: 0,
    lives: opts.lives ?? START_LIVES,
    nextLife: (Math.floor(score / LIFE_EVERY) + 1) * LIFE_EVERY,
    time: 0,
    spawnT: 2.5,
    lockedT: 0,
    nextId: 1,
    prev: IDLE,
    rand: makeRng(opts.seed ?? plan.seed + 1),
    events: [],
  };
}

export const street = (g: Game) => g.plan.floors - 1;
export const filesLeft = (g: Game) => g.doors.filter((d) => d.file && !d.done).length;
/** The floors that still have a blueprint. */
export const fileFloors = (g: Game) => [...new Set(g.doors.filter((d) => d.file && !d.done).map((d) => d.floor))];

/** Whether a car is stopped level with a floor (and which). */
export function carLevel(car: Car): number | null {
  return car.pos === car.target && Number.isInteger(car.pos) ? car.pos : null;
}

/** The shafts running through a floor, by index. */
function shaftsOn(g: Game, floor: number): number[] {
  const out: number[] = [];
  g.plan.shafts.forEach((s, i) => {
    if (s.top <= floor && s.bottom >= floor) out.push(i);
  });
  return out;
}

/** Bot speed, shot speed and how often they come, by tower. */
function pace(g: Game) {
  const t = g.plan.tower;
  const dark = g.dark > 0;
  return {
    walk: Math.min(2.6, 1.4 + 0.12 * (t - 1)) * (dark ? 0.55 : 1),
    shot: Math.min(9, 5.5 + 0.35 * (t - 1)),
    cool: Math.max(0.6, 1 - 0.05 * (t - 1)) * (dark ? 1.9 : 1),
    spawn: Math.max(1.3, 3.4 - 0.22 * (t - 1)) * (dark ? 1.6 : 1),
    most: Math.min(4, 1 + Math.ceil(t / 2)),
  };
}

/** Whether a shot at a height hits someone in a stance. */
export function hits(height: Height, stance: Stance): boolean {
  if (stance === 'duck') return height === 'low';
  if (stance === 'jump') return height === 'high' || height === 'top';
  return true;
}

/** Runs the game one tick on, with the buttons held now. */
export function step(g: Game, input: Input): void {
  const dt = TICK;
  const pressed = (k: keyof Input) => input[k] && !g.prev[k];
  const firePressed = pressed('fire');
  const upPressed = pressed('up');
  g.prev = { ...input };
  if (g.phase === 'cleared' || g.phase === 'over') return;

  if (g.phase === 'hurt') {
    g.hurtT -= dt;
    if (g.hurtT <= 0) comeBack(g);
    return;
  }

  g.time += dt;
  g.dark = Math.max(0, g.dark - dt);
  g.lockedT = Math.max(0, g.lockedT - dt);
  const fox = g.fox;
  fox.safe = Math.max(0, fox.safe - dt);
  fox.cool = Math.max(0, fox.cool - dt);
  for (const d of g.doors) d.opening = Math.max(0, d.opening - dt);

  moveFox(g, input, upPressed);
  if (firePressed) foxShoots(g);
  moveCars(g, input);
  moveShots(g);
  moveBots(g);
  moveLamps(g);
  spawn(g);
  checkExit(g);
  if (g.score >= g.nextLife) {
    g.nextLife += LIFE_EVERY;
    if (g.lives < MAX_LIVES) {
      g.lives++;
      g.events.push({ kind: 'life' });
    }
  }
}

function moveFox(g: Game, input: Input, upPressed: boolean) {
  const fox = g.fox;
  const dt = TICK;

  if (fox.inDoor) {
    fox.inDoor.t -= dt;
    if (fox.inDoor.t <= 0) {
      const door = g.doors[fox.inDoor.door]!;
      fox.inDoor = null;
      if (!door.done) {
        door.done = true;
        g.score += POINTS.file;
        g.events.push({ kind: 'file', x: door.x, floor: door.floor, left: filesLeft(g) });
      }
    }
    return;
  }

  if (fox.air > 0) {
    fox.air -= dt;
    if (fox.air <= 0) {
      fox.air = 0;
      fox.stance = 'stand';
    }
  }

  // In a car: up and down ride it (car moves in moveCars); walk out only when it's level.
  if (fox.car !== null) {
    const s = g.plan.shafts[fox.car]!;
    const car = g.cars[fox.car]!;
    fox.stance = 'stand';
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir) fox.facing = dir as 1 | -1;
    let x = fox.x + dir * WALK * dt;
    const level = carLevel(car);
    if (level === null || input.up || input.down) {
      x = Math.max(s.x - SHAFT_HALF + FOX_HALF, Math.min(s.x + SHAFT_HALF - FOX_HALF, x));
    } else if (Math.abs(x - s.x) >= REACH) {
      // Out onto the floor, clear of the shaft.
      x = s.x + Math.sign(x - s.x) * REACH;
      fox.car = null;
      fox.floor = level;
    }
    fox.x = x;
    return;
  }

  const floor = fox.floor;
  // Up at a lit door goes in; anywhere else it jumps.
  if (upPressed && fox.air === 0) {
    const at = g.doors.findIndex((d) => d.floor === floor && d.file && !d.done && Math.abs(d.x - fox.x) < 0.5);
    if (at >= 0) {
      fox.inDoor = { door: at, t: DOOR_TIME };
      fox.stance = 'stand';
      fox.x = g.doors[at]!.x;
      return;
    }
    fox.air = JUMP_TIME;
    fox.stance = 'jump';
  }
  if (fox.air === 0) fox.stance = input.down ? 'duck' : 'stand';

  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir) fox.facing = dir as 1 | -1;
  if (dir === 0 || fox.stance === 'duck') return;

  let x = fox.x + dir * WALK * TICK;
  x = Math.max(FOX_HALF, Math.min(WIDTH - FOX_HALF, x));
  // The fox's middle stays REACH from a shaft's middle unless it steps into a level car.
  for (const i of shaftsOn(g, floor)) {
    const s = g.plan.shafts[i]!;
    const lo = s.x - REACH;
    const hi = s.x + REACH;
    if (x <= lo || x >= hi) continue;
    if (carLevel(g.cars[i]!) === floor && fox.air === 0) {
      // Level: walking into the shaft is walking into the car.
      fox.car = i;
      fox.x = x;
      return;
    }
    // A drop (or mid-jump): stop at the edge.
    x = fox.x <= s.x ? lo : hi;
  }
  fox.x = x;
}

function foxShoots(g: Game) {
  const fox = g.fox;
  if (fox.inDoor || fox.cool > 0) return;
  if (fox.car !== null && carLevel(g.cars[fox.car]!) === null) return;
  if (g.shots.filter((s) => s.from === 'fox').length >= MAX_SHOTS) return;
  const height: Height = fox.stance === 'jump' ? 'top' : fox.stance === 'duck' ? 'low' : 'high';
  g.shots.push({ from: 'fox', floor: Math.round(fox.floor), x: fox.x + fox.facing * 0.35, vx: fox.facing * SHOT_SPEED, height });
  fox.cool = SHOT_GAP;
  g.events.push({ kind: 'shoot', from: 'fox' });
}

function moveCars(g: Game, input: Input) {
  const fox = g.fox;
  g.plan.shafts.forEach((s, i) => {
    const car = g.cars[i]!;
    const riding = fox.car === i;
    if (car.pos === car.target) {
      if (riding) {
        // Holding up or down keeps it going, a floor at a time.
        if (input.down && !input.up && car.pos < s.bottom) car.target = car.pos + 1;
        else if (input.up && !input.down && car.pos > s.top) car.target = car.pos - 1;
      } else if (!fox.inDoor && fox.car === null && Number.isInteger(fox.floor) && fox.floor >= s.top && fox.floor <= s.bottom && fox.floor !== car.pos && Math.abs(fox.x - s.x) < CALL_DIST) {
        // Called: it comes to the fox's floor.
        car.target = car.pos + Math.sign(fox.floor - car.pos);
      }
    }
    if (car.pos !== car.target) {
      const d = car.target - car.pos;
      const move = CAR_SPEED * TICK;
      car.pos = Math.abs(d) <= move ? car.target : car.pos + Math.sign(d) * move;
      if (car.pos === car.target) {
        // Called cars keep coming until they reach the fox.
        const called = !riding && Number.isInteger(fox.floor) && fox.car === null && fox.floor >= s.top && fox.floor <= s.bottom && Math.abs(fox.x - s.x) < CALL_DIST;
        if (called && fox.floor !== car.pos) car.target = car.pos + Math.sign(fox.floor - car.pos);
        else if (!riding || (!input.up && !input.down)) g.events.push({ kind: 'ding', floor: car.pos });
      }
    }
    if (riding) fox.floor = car.pos;
  });
}

function moveShots(g: Game) {
  const fox = g.fox;
  const keep: Shot[] = [];
  for (const shot of g.shots) {
    const from = shot.x;
    shot.x += shot.vx * TICK;
    const lo = Math.min(from, shot.x) - 0.15;
    const hi = Math.max(from, shot.x) + 0.15;
    let spent = shot.x < 0 || shot.x > WIDTH;
    if (!spent && shot.from === 'fox') {
      // Lamps, from a jump.
      if (shot.height === 'top') {
        const lamp = g.lamps.find((l) => l.state === 'on' && l.floor === shot.floor && l.x >= lo && l.x <= hi);
        if (lamp) {
          lamp.state = 'falling';
          g.score += 50;
          g.dark = DARK_TIME;
          g.events.push({ kind: 'lamp', x: lamp.x, floor: lamp.floor });
          spent = true;
        }
      }
      if (!spent) {
        const bot = g.bots.find((b) => b.down === 0 && b.floor === shot.floor && b.x + 0.32 >= lo && b.x - 0.32 <= hi && hits(shot.height, b.duck > 0 ? 'duck' : 'stand'));
        if (bot) {
          knockDown(g, bot, 'shot');
          spent = true;
        }
      }
    } else if (!spent && Math.abs(fox.floor - shot.floor) < 0.25) {
      if (!fox.inDoor && fox.safe === 0 && fox.x + FOX_HALF >= lo && fox.x - FOX_HALF <= hi && hits(shot.height, fox.stance)) {
        hurt(g);
        return;
      }
    }
    if (!spent) keep.push(shot);
  }
  g.shots = keep;
}

function knockDown(g: Game, bot: Bot, by: 'shot' | 'lamp') {
  bot.down = 0.5;
  const points = by === 'lamp' ? POINTS.lamp : POINTS.bot;
  g.score += points;
  g.events.push({ kind: 'bot-down', x: bot.x, floor: bot.floor, points, by });
}

/** Whether a bot at x on a floor would be walking into a shaft. */
function inShaft(g: Game, floor: number, x: number) {
  return shaftsOn(g, floor).some((i) => Math.abs(g.plan.shafts[i]!.x - x) < REACH);
}

function moveBots(g: Game) {
  const fox = g.fox;
  const p = pace(g);
  const foxFloor = fox.car === null ? fox.floor : carLevel(g.cars[fox.car]!);
  for (const bot of g.bots) {
    if (bot.down > 0) {
      bot.down = Math.max(0, bot.down - TICK);
      if (bot.down === 0) bot.down = -1;
      continue;
    }
    if (bot.out > 0) {
      bot.out = Math.max(0, bot.out - TICK);
      continue;
    }
    bot.duck = Math.max(0, bot.duck - TICK);
    const sees = foxFloor === bot.floor && !fox.inDoor;
    if (!sees) continue;
    const dx = fox.x - bot.x;
    bot.facing = dx >= 0 ? 1 : -1;
    // Close enough to grab: that's a hit.
    if (Math.abs(dx) < FOX_HALF + 0.25 && fox.safe === 0 && fox.stance !== 'jump') {
      hurt(g);
      return;
    }
    if (bot.duck === 0 && Math.abs(dx) > bot.range) {
      const nx = bot.x + bot.facing * p.walk * TICK;
      if (!inShaft(g, bot.floor, nx) && nx > 0.3 && nx < WIDTH - 0.3) bot.x = nx;
    }
    bot.cool -= TICK;
    if (bot.cool <= 0 && bot.duck === 0) {
      const height: Height = g.rand() < 0.55 ? 'high' : 'low';
      g.shots.push({ from: 'bot', floor: bot.floor, x: bot.x + bot.facing * 0.35, vx: bot.facing * p.shot, height });
      g.events.push({ kind: 'shoot', from: 'bot' });
      bot.cool = (1.1 + g.rand() * 0.9) * p.cool;
      if (g.rand() < 0.3) bot.duck = 0.8;
    }
  }
  g.bots = g.bots.filter((b) => b.down !== -1 && (foxFloor === null || Math.abs(b.floor - foxFloor) <= 1));
}

function moveLamps(g: Game) {
  for (const lamp of g.lamps) {
    if (lamp.state !== 'falling') continue;
    lamp.fall += TICK / LAMP_FALL;
    if (lamp.fall >= 1) {
      lamp.state = 'gone';
      for (const bot of g.bots) if (bot.down === 0 && bot.floor === lamp.floor && Math.abs(bot.x - lamp.x) < 0.75) knockDown(g, bot, 'lamp');
    }
  }
}

function spawn(g: Game) {
  const fox = g.fox;
  if (fox.car !== null || fox.inDoor) return;
  g.spawnT -= TICK;
  if (g.spawnT > 0) return;
  const p = pace(g);
  g.spawnT = p.spawn * (0.8 + g.rand() * 0.4);
  const floor = fox.floor;
  // The roof is a quiet place to land: nobody comes out up there.
  if (floor === 0) return;
  if (g.bots.filter((b) => b.floor === floor && b.down === 0).length >= p.most) return;
  const doors = g.doors
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => d.floor === floor && (!d.file || d.done) && Math.abs(d.x - fox.x) >= 2.5 && !g.bots.some((b) => b.floor === floor && Math.abs(b.x - d.x) < 1));
  if (!doors.length) return;
  const { d } = doors[Math.floor(g.rand() * doors.length)]!;
  d.opening = 0.6;
  g.bots.push({ id: g.nextId++, floor, x: d.x, facing: fox.x >= d.x ? 1 : -1, out: 0.6, duck: 0, cool: 0.5 + g.rand() * 0.6, range: 2.5 + g.rand() * 3, down: 0 });
}

function checkExit(g: Game) {
  const fox = g.fox;
  if (fox.car !== null || fox.floor !== street(g) || Math.abs(fox.x - g.plan.exitX) > 0.65) return;
  const left = filesLeft(g);
  if (left > 0) {
    if (g.lockedT === 0) g.events.push({ kind: 'locked', left });
    g.lockedT = 2;
    return;
  }
  const bonus = clearBonus(g);
  g.bonus = bonus;
  g.score += bonus;
  g.phase = 'cleared';
  g.events.push({ kind: 'cleared', bonus });
}

/** What getting out is worth: the tower's purse, and more the quicker it was. */
export function clearBonus(g: Game): number {
  const par = 7 * g.plan.floors + 8 * g.plan.doors.filter((d) => d.file).length;
  return POINTS.tower + Math.max(0, Math.round((par - g.time) * 20 / 10) * 10);
}

function hurt(g: Game) {
  g.lives--;
  g.phase = 'hurt';
  g.hurtT = 1.4;
  g.shots = [];
  g.events.push({ kind: 'hurt' });
}

function comeBack(g: Game) {
  if (g.lives <= 0) {
    g.phase = 'over';
    return;
  }
  const fox = g.fox;
  g.phase = 'play';
  fox.safe = 2;
  fox.air = 0;
  fox.stance = 'stand';
  // Bots close by go back where they came from.
  g.bots = g.bots.filter((b) => b.floor !== Math.round(fox.floor) || Math.abs(b.x - fox.x) > 4);
  g.spawnT = Math.max(g.spawnT, 2);
}
