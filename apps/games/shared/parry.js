/**
 * Parry's rules (no React): you stand in the middle, and attackers rush in along four
 * lanes. Parry each one, in its direction, just as it reaches you. Spot on is a perfect
 * parry; a little early or late is still good. Miss one and you lose a heart. Parry where
 * nothing's coming and you stagger for a moment, so mashing doesn't work. It gets faster
 * the longer you last; every 20 parries, the attackers back off and you pick a boon.
 *
 * Score: 10 for a good parry, 25 for a perfect one, times your combo multiplier (one more
 * for every 10 parries in a row, up to ×5). `reached` on the leaderboards is parries made.
 *
 * Time is in milliseconds of play (paused time doesn't count). Unlike Dungeon Dash's,
 * these functions change the state they're given, as they run every frame; `events` holds
 * what happened in the last call, for the page to show.
 */
import { Dice } from './arcade';
export const PERFECT_MS = 55;
export const GOOD_MS = 130;
export const STAGGER_MS = 350;
export const BOON_EVERY = 20;
export const MAX_HEARTS = 6;
export const MAX_MULTIPLIER = 5;
/** After a boon, a breather before the next attacker arrives. */
export const BREATHER_MS = 1200;
/** What Glory, the boon that's always there, is worth. */
export const GLORY_POINTS = 500;
export const BOONS = {
    mend: { name: 'Second wind', text: 'Get a heart back.' },
    vigor: { name: 'Tough', text: 'One more heart, and it’s full.' },
    wide: { name: 'Quick hands', text: 'Good parries get a little more time.' },
    focus: { name: 'Keen eye', text: 'Perfect parries get a little more time.' },
    slow: { name: 'Heavy air', text: 'Attackers come in a little slower.' },
    riposte: { name: 'Riposte', text: 'Perfect parries score half again as much.' },
    guard: { name: 'Shield', text: 'Blocks the next attack that gets through.' },
    steady: { name: 'Steady feet', text: 'Parrying at nothing doesn’t stagger you.' },
    glory: { name: 'Glory', text: `${GLORY_POINTS} points, right now.` },
};
export function newRun(seed) {
    return {
        seed,
        t: 0,
        hearts: 3,
        maxHearts: 3,
        score: 0,
        combo: 0,
        bestCombo: 0,
        parries: 0,
        perfects: 0,
        strikes: [],
        nextId: 1,
        nextHitAt: 1800,
        staggeredUntil: 0,
        goodBonus: 0,
        perfectBonus: 0,
        slow: 0,
        riposte: 0,
        guard: 0,
        steady: false,
        phase: 'play',
        offer: [],
        facing: 0,
        events: [],
    };
}
/** How long an attacker takes to cross its lane, at a time in the run. */
export function approachMs(s, t) {
    return Math.max(620, 1500 - 11 * (t / 1000)) * (1 + 0.12 * s.slow);
}
/** The usual time between one attacker reaching you and the next, at a time in the run. */
export function gapMs(t) {
    return Math.max(330, 950 - 8 * (t / 1000));
}
export function multiplier(combo) {
    return Math.min(MAX_MULTIPLIER, 1 + Math.floor(combo / 10));
}
/** Where an attacker is along its lane at time t: 1 at the edge, 0 when it reaches you. */
export function distance(strike, t) {
    const p = (t - strike.startAt) / (strike.hitAt - strike.startAt);
    return strike.from * (1 - Math.min(1, Math.max(0, p)));
}
/** Moves time on by `ms`: attackers set off and arrive. */
export function step(s, ms) {
    s.events = [];
    if (s.phase !== 'play')
        return;
    s.t += ms;
    const dice = new Dice(s);
    // Attackers that got through.
    for (const strike of [...s.strikes]) {
        if (s.t <= strike.hitAt + GOOD_MS + s.goodBonus)
            continue;
        s.strikes = s.strikes.filter((x) => x !== strike);
        if (s.guard > 0) {
            s.guard -= 1;
            s.events.push({ type: 'blocked', dir: strike.dir });
            continue;
        }
        s.hearts -= 1;
        s.combo = 0;
        s.events.push({ type: 'hurt', dir: strike.dir });
        if (s.hearts <= 0) {
            s.hearts = 0;
            s.phase = 'dead';
            return;
        }
    }
    // New attackers set off early enough to reach you on time.
    while (s.t >= s.nextHitAt - approachMs(s, s.t))
        spawn(s, dice);
}
function spawn(s, dice) {
    const seconds = s.t / 1000;
    const hitAt = s.nextHitAt;
    // Never two in one lane too close together to parry both.
    const busy = new Set(s.strikes.filter((x) => Math.abs(x.hitAt - hitAt) < 2 * (GOOD_MS + s.goodBonus) + 60).map((x) => x.dir));
    const lanes = [0, 1, 2, 3].filter((d) => !busy.has(d));
    const dir = lanes.length ? dice.pick(lanes) : dice.pick([0, 1, 2, 3]);
    const roll = dice.next();
    const kind = seconds > 40 && roll < 0.15 ? 'brute' : seconds > 15 && roll < 0.4 ? 'dart' : 'grunt';
    // Darts set off later and cover the lane faster; they still arrive on the beat.
    const approach = approachMs(s, s.t) * (kind === 'dart' ? 0.6 : 1);
    s.strikes.push({ id: s.nextId++, dir, kind, startAt: Math.max(s.t, hitAt - approach), from: 1, hitAt, hp: kind === 'brute' ? 2 : 1 });
    // The beat: mostly steady, sometimes a quick one right after.
    const gap = gapMs(s.t);
    const quick = seconds > 8 && dice.chance(Math.min(0.35, 0.1 + seconds / 300));
    s.nextHitAt = hitAt + (quick ? Math.max(200, gap * 0.45) : gap * (0.85 + dice.next() * 0.4));
}
/** You parry in a direction, now. */
export function parry(s, dir) {
    s.events = [];
    if (s.phase !== 'play')
        return;
    s.facing = dir;
    if (s.t < s.staggeredUntil)
        return;
    const good = GOOD_MS + s.goodBonus;
    const target = s.strikes.filter((x) => x.dir === dir && Math.abs(s.t - x.hitAt) <= good).sort((a, b) => Math.abs(s.t - a.hitAt) - Math.abs(s.t - b.hitAt))[0];
    if (!target) {
        if (!s.steady)
            s.staggeredUntil = s.t + STAGGER_MS;
        s.events.push({ type: 'whiff', dir });
        return;
    }
    const perfect = Math.abs(s.t - target.hitAt) <= PERFECT_MS + s.perfectBonus;
    s.combo += 1;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    s.parries += 1;
    if (perfect)
        s.perfects += 1;
    const points = Math.round((perfect ? 25 * (1 + 0.5 * s.riposte) : 10) * multiplier(s.combo));
    s.score += points;
    target.hp -= 1;
    const knockedBack = target.hp > 0;
    if (knockedBack) {
        // Knocked back down its lane; it comes again.
        target.startAt = s.t;
        target.from = 0.45;
        target.hitAt = s.t + 520;
    }
    else
        s.strikes = s.strikes.filter((x) => x !== target);
    s.events.push({ type: 'parry', dir, perfect, points, combo: s.combo, knockedBack });
    if (s.parries % BOON_EVERY === 0) {
        s.phase = 'boon';
        s.strikes = [];
        s.offer = new Dice(s).sample(availableBoons(s), 3);
        s.events.push({ type: 'boon' });
    }
}
function availableBoons(s) {
    return Object.keys(BOONS).filter((b) => {
        if (b === 'mend')
            return s.hearts < s.maxHearts;
        if (b === 'vigor')
            return s.maxHearts < MAX_HEARTS;
        if (b === 'steady')
            return !s.steady;
        if (b === 'riposte')
            return s.riposte < 4;
        if (b === 'guard')
            return s.guard < 3;
        if (b === 'wide')
            return s.goodBonus < 75;
        if (b === 'focus')
            return s.perfectBonus < 45;
        if (b === 'slow')
            return s.slow < 4;
        return true; // Glory, so there's always something to pick.
    });
}
/** Take a boon, and get back to it after a breather. */
export function choose(s, boon) {
    s.events = [];
    if (s.phase !== 'boon' || !s.offer.includes(boon))
        return;
    if (boon === 'mend')
        s.hearts = Math.min(s.maxHearts, s.hearts + 1);
    if (boon === 'vigor') {
        s.maxHearts += 1;
        s.hearts = s.maxHearts;
    }
    if (boon === 'wide')
        s.goodBonus += 25;
    if (boon === 'focus')
        s.perfectBonus += 15;
    if (boon === 'slow')
        s.slow += 1;
    if (boon === 'riposte')
        s.riposte += 1;
    if (boon === 'guard')
        s.guard += 1;
    if (boon === 'steady')
        s.steady = true;
    if (boon === 'glory')
        s.score += GLORY_POINTS;
    s.offer = [];
    s.phase = 'play';
    s.staggeredUntil = 0;
    s.nextHitAt = s.t + BREATHER_MS;
}
