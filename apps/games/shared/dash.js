/**
 * Dungeon Dash's rules (no React): a turn-based dungeon crawl on a small grid. Step into
 * a monster to hit it; after each of your moves, every monster moves or hits you. Take
 * the stairs down, pick one of three boons, and see how deep you get.
 *
 * Score: gold picked up and taken from monsters, plus 100 for every floor cleared.
 * `reached` on the leaderboards is the deepest floor.
 *
 * Everything random comes from the run's seed, so a seed and the same moves give the
 * same run. State is plain data; `act` and `choose` return a new state.
 */
import { Dice } from './arcade';
export const W = 7;
export const H = 9;
export const STEPS = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
];
export const FLOOR_POINTS = 100;
export const MAX_HEARTS = 8;
export const KINDS = {
    rat: { hp: 1, atk: 1, slow: false, from: 1, weight: 3, gold: 1, name: 'rat' },
    slime: { hp: 2, atk: 1, slow: true, from: 1, weight: 3, gold: 2, name: 'slime' },
    bat: { hp: 1, atk: 1, slow: false, from: 2, weight: 2, gold: 2, name: 'bat' },
    skeleton: { hp: 2, atk: 1, slow: false, from: 3, weight: 3, gold: 3, name: 'skeleton' },
    ogre: { hp: 4, atk: 2, slow: true, from: 5, weight: 2, gold: 6, name: 'ogre' },
    ghost: { hp: 2, atk: 1, slow: true, from: 7, weight: 1, gold: 4, name: 'ghost' },
};
export const BOONS = {
    heal: { name: 'Patch up', text: 'Get all your hearts back.' },
    heart: { name: 'Stout heart', text: 'One more heart, and it’s full.' },
    sword: { name: 'Sharper sword', text: 'Hit for 1 more damage.' },
    thorns: { name: 'Spiked armor', text: 'Anything that hits you takes 1 damage back.' },
    greed: { name: 'Greedy', text: 'Half again as much gold from everything.' },
    leech: { name: 'Bloodthirst', text: 'Heal a heart every few kills. Takes fewer kills each time you pick it.' },
};
export function newRun(seed) {
    const s = {
        seed,
        depth: 1,
        turns: 0,
        walls: [],
        stairs: { x: 0, y: 0 },
        player: { x: 0, y: 0, hp: 5, maxHp: 5, atk: 1 },
        enemies: [],
        items: [],
        gold: 0,
        kills: 0,
        thorns: 0,
        greed: 0,
        leech: 0,
        leechKills: 0,
        phase: 'play',
        offer: [],
        nextId: 1,
        events: [],
    };
    makeFloor(s);
    return s;
}
export function score(s) {
    return s.gold + FLOOR_POINTS * (s.depth - 1);
}
export const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const isWall = (s, x, y) => !inside(x, y) || s.walls[y * W + x];
export const enemyAt = (s, x, y) => s.enemies.find((e) => e.x === x && e.y === y);
/** Take a step (or hit whatever's there), or wait a turn. A step into a wall doesn't use a turn. */
export function act(state, action) {
    if (state.phase !== 'play')
        return state;
    const s = structuredClone(state);
    s.events = [];
    const dice = new Dice(s);
    const p = s.player;
    if (action !== 'wait') {
        const [dx, dy] = STEPS[action];
        const x = p.x + dx;
        const y = p.y + dy;
        if (isWall(s, x, y))
            return { ...state, events: [{ type: 'bump' }] };
        const target = enemyAt(s, x, y);
        if (target) {
            target.hp -= p.atk;
            s.events.push({ type: 'hit', x, y, damage: p.atk });
            if (target.hp <= 0)
                kill(s, target);
        }
        else {
            p.x = x;
            p.y = y;
            for (const item of s.items.filter((i) => i.x === x && i.y === y))
                pickUp(s, item);
            if (x === s.stairs.x && y === s.stairs.y) {
                s.events.push({ type: 'stairs' });
                s.depth += 1;
                s.turns += 1;
                s.phase = 'boon';
                s.offer = offerBoons(s, dice);
                return s;
            }
        }
    }
    monstersTurn(s, dice);
    s.turns += 1;
    return s;
}
/** Take one of the boons on offer, and go down to the next floor. */
export function choose(state, boon) {
    if (state.phase !== 'boon' || !state.offer.includes(boon))
        return state;
    const s = structuredClone(state);
    s.events = [];
    const p = s.player;
    if (boon === 'heal')
        p.hp = p.maxHp;
    if (boon === 'heart') {
        p.maxHp = Math.min(MAX_HEARTS, p.maxHp + 1);
        p.hp = p.maxHp;
    }
    if (boon === 'sword')
        p.atk += 1;
    if (boon === 'thorns')
        s.thorns += 1;
    if (boon === 'greed')
        s.greed += 1;
    if (boon === 'leech')
        s.leech += 1;
    s.offer = [];
    s.phase = 'play';
    makeFloor(s);
    return s;
}
/** How many kills Bloodthirst needs to heal a heart, or null without it. */
export function leechEvery(s) {
    return s.leech > 0 ? Math.max(1, 5 - s.leech) : null;
}
/** Gold after Greedy: half again for each time it was picked. */
export function withGreed(s, gold) {
    return Math.round(gold * (1 + 0.5 * s.greed));
}
function kill(s, e) {
    s.enemies = s.enemies.filter((x) => x !== e);
    s.kills += 1;
    const gold = withGreed(s, KINDS[e.kind].gold + Math.floor(s.depth / 3));
    s.gold += gold;
    s.events.push({ type: 'kill', x: e.x, y: e.y, kind: e.kind, gold });
    const every = leechEvery(s);
    if (every !== null) {
        s.leechKills += 1;
        if (s.leechKills >= every) {
            s.leechKills = 0;
            if (s.player.hp < s.player.maxHp) {
                s.player.hp += 1;
                s.events.push({ type: 'heal' });
            }
        }
    }
}
function pickUp(s, item) {
    s.items = s.items.filter((i) => i !== item);
    if (item.kind === 'gold') {
        const gold = withGreed(s, item.value);
        s.gold += gold;
        s.events.push({ type: 'gold', x: item.x, y: item.y, gold });
    }
    else {
        s.player.hp = Math.min(s.player.maxHp, s.player.hp + 2);
        s.events.push({ type: 'potion', x: item.x, y: item.y });
    }
}
function monstersTurn(s, dice) {
    const p = s.player;
    const dist = distances(s, p.x, p.y);
    for (const e of [...s.enemies]) {
        if (!s.enemies.includes(e))
            continue; // Thorns got it.
        const kind = KINDS[e.kind];
        if (kind.slow && e.resting) {
            e.resting = false;
            continue;
        }
        if (Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1) {
            p.hp -= e.atk;
            s.events.push({ type: 'hurt', damage: e.atk, by: e.kind, from: dirTo(p.x, p.y, e.x, e.y) });
            if (s.thorns > 0) {
                e.hp -= s.thorns;
                s.events.push({ type: 'thorns', x: e.x, y: e.y });
                if (e.hp <= 0)
                    kill(s, e);
            }
            if (p.hp <= 0) {
                p.hp = 0;
                s.phase = 'dead';
                s.killedBy = e.kind;
                return;
            }
        }
        else {
            step(s, e, dist, dice);
        }
        if (kind.slow)
            e.resting = true;
    }
}
/** A monster's move: closer to you if it can (bats flap about half the time). */
function step(s, e, dist, dice) {
    const p = s.player;
    const ghost = e.kind === 'ghost';
    const open = STEPS.map(([dx, dy]) => ({ x: e.x + dx, y: e.y + dy })).filter(({ x, y }) => inside(x, y) && (ghost || !isWall(s, x, y)) && !enemyAt(s, x, y) && !(x === p.x && y === p.y) && !(x === s.stairs.x && y === s.stairs.y));
    if (!open.length)
        return;
    if (e.kind === 'bat' && dice.chance(0.5)) {
        const to = dice.pick(open);
        e.x = to.x;
        e.y = to.y;
        return;
    }
    const away = (x, y) => (ghost ? Math.abs(x - p.x) + Math.abs(y - p.y) : dist[y * W + x]);
    const now = away(e.x, e.y);
    const best = Math.min(...open.map((c) => away(c.x, c.y)));
    if (!(best < now))
        return;
    const to = dice.pick(open.filter((c) => away(c.x, c.y) === best));
    e.x = to.x;
    e.y = to.y;
}
/** Steps from (x, y) to every square, around walls; Infinity where it can't get. */
export function distances(s, x, y) {
    const out = Array(W * H).fill(Infinity);
    out[y * W + x] = 0;
    const queue = [[x, y]];
    for (let i = 0; i < queue.length; i++) {
        const [cx, cy] = queue[i];
        for (const [dx, dy] of STEPS) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (!inside(nx, ny) || s.walls[ny * W + nx] || out[ny * W + nx] !== Infinity)
                continue;
            out[ny * W + nx] = out[cy * W + cx] + 1;
            queue.push([nx, ny]);
        }
    }
    return out;
}
/** The direction from (x, y) to the square next to it at (tx, ty). */
export function dirTo(x, y, tx, ty) {
    if (ty < y)
        return 0;
    if (tx > x)
        return 1;
    if (ty > y)
        return 2;
    return 3;
}
function offerBoons(s, dice) {
    const ids = Object.keys(BOONS).filter((b) => (b === 'heal' ? s.player.hp < s.player.maxHp : b === 'heart' ? s.player.maxHp < MAX_HEARTS : true));
    return dice.sample(ids, 3);
}
/** How many monsters a floor gets. */
export function monsterCount(depth) {
    return Math.min(12, 2 + Math.floor(depth * 0.7));
}
/** A new floor for s.depth: walls, stairs as far as it gets from you, gold, a potion maybe, monsters. */
function makeFloor(s) {
    const dice = new Dice(s);
    const p = s.player;
    for (let tries = 0;; tries++) {
        s.walls = Array.from({ length: W * H }, () => tries < 30 && dice.chance(0.2));
        p.x = dice.int(W);
        p.y = H - 1 - dice.int(2);
        s.walls[p.y * W + p.x] = false;
        const dist = distances(s, p.x, p.y);
        // Anything walled off becomes wall, so every open square can be reached.
        for (let i = 0; i < W * H; i++)
            if (dist[i] === Infinity)
                s.walls[i] = true;
        if (s.walls.filter((w) => !w).length < 34 && tries < 30)
            continue;
        const far = Math.max(...dist.filter((d) => d !== Infinity));
        const stairs = dice.pick(dist.flatMap((d, i) => (d === far ? [i] : [])));
        s.stairs = { x: stairs % W, y: Math.floor(stairs / W) };
        s.enemies = [];
        s.items = [];
        const free = () => {
            const spots = dist.flatMap((d, i) => {
                const x = i % W;
                const y = Math.floor(i / W);
                const taken = (x === p.x && y === p.y) || (x === s.stairs.x && y === s.stairs.y) || s.enemies.some((e) => e.x === x && e.y === y) || s.items.some((it) => it.x === x && it.y === y);
                return d !== Infinity && d >= 3 && !taken ? [i] : [];
            });
            return spots.length ? dice.pick(spots) : null;
        };
        const kinds = Object.keys(KINDS).filter((k) => KINDS[k].from <= s.depth);
        const weights = kinds.map((k) => KINDS[k].weight);
        const total = weights.reduce((a, b) => a + b, 0);
        const tougher = Math.floor((s.depth - 1) / 5);
        for (let n = monsterCount(s.depth); n > 0; n--) {
            const at = free();
            if (at === null)
                break;
            let roll = dice.next() * total;
            let kind = kinds[0];
            for (let i = 0; i < kinds.length; i++) {
                roll -= weights[i];
                if (roll < 0) {
                    kind = kinds[i];
                    break;
                }
            }
            const hp = KINDS[kind].hp + (kind === 'rat' || kind === 'bat' ? 0 : tougher);
            s.enemies.push({ id: s.nextId++, kind, x: at % W, y: Math.floor(at / W), hp, maxHp: hp, atk: KINDS[kind].atk + Math.floor((s.depth - 1) / 10), resting: dice.chance(0.5) });
        }
        for (let n = 1 + dice.int(3); n > 0; n--) {
            const at = free();
            if (at !== null)
                s.items.push({ id: s.nextId++, kind: 'gold', x: at % W, y: Math.floor(at / W), value: 5 + s.depth * 2 + dice.int(6) });
        }
        if (dice.chance(0.35)) {
            const at = free();
            if (at !== null)
                s.items.push({ id: s.nextId++, kind: 'potion', x: at % W, y: Math.floor(at / W), value: 0 });
        }
        return;
    }
}
