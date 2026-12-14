export const RUNE_IDS = ['spark', 'frost', 'storm', 'ward', 'mirror', 'mend', 'focus'];
export const isRune = (v) => RUNE_IDS.includes(v);
export const RUNES = {
    spark: { name: 'Spark', cost: 1, attack: true, text: '3 damage.' },
    frost: { name: 'Frost', cost: 2, attack: true, text: '2 damage. Chills: 2 less mana next round.' },
    storm: { name: 'Storm', cost: 4, attack: true, text: '6 damage. Breaks a Ward. A Mirror throws it back.' },
    ward: { name: 'Ward', cost: 1, attack: false, text: 'Blocks Sparks and Frost this round.' },
    mirror: { name: 'Mirror', cost: 2, attack: false, text: 'Throws Storms back at their caster.' },
    mend: { name: 'Mend', cost: 2, attack: false, text: 'Heal 4.' },
    focus: { name: 'Focus', cost: 0, attack: false, text: '+3 mana next round. Hits on you do 1 more.' },
};
export const MAX_HP = 20;
export const START_MANA = 3;
export const MANA_PER_ROUND = 2;
export const MAX_MANA = 10;
export const FOCUS_MANA = 3;
export const CHILL = 2;
export const MEND = 4;
export const DAMAGE = { spark: 3, frost: 2, storm: 6 };
/** A Storm that breaks a Ward still does this much. */
export const STORM_THROUGH_WARD = 3;
/** The round the arena starts to bite. */
export const DECAY_FROM = 12;
/** Round clocks an online table may pick, in seconds (0: none). */
export const CLOCKS = [0, 20, 45];
export function canCast(w, rune) {
    return w.fell === null && w.mana >= RUNES[rune].cost;
}
export function newGame(seats, options = { clock: 0 }, now = 0) {
    return {
        round: 1,
        wizards: Array.from({ length: seats }, () => ({ hp: MAX_HP, mana: START_MANA, chill: 0, fell: null })),
        picks: Array.from({ length: seats }, () => null),
        log: [],
        deadline: options.clock ? now + options.clock * 1000 : null,
        clock: options.clock,
        places: null,
    };
}
/** Who's still standing. */
export const standing = (s) => s.wizards.flatMap((w, i) => (w.fell === null ? [i] : []));
export function checkPick(s, seat, p) {
    const w = s.wizards[seat];
    if (!w || w.fell !== null)
        return 'You’re out of this one.';
    if (!canCast(w, p.rune))
        return `Not enough mana for ${RUNES[p.rune].name}.`;
    if (RUNES[p.rune].attack) {
        if (p.target === null || p.target === seat)
            return 'Pick someone to aim at.';
        const t = s.wizards[p.target];
        if (!t || t.fell !== null)
            return 'They’re out already.';
    }
    else if (p.target !== null)
        return 'That rune isn’t aimed.';
    return null;
}
/** Takes one wizard's pick; the round goes off once everyone standing has picked. */
export function pick(s, seat, p, now = 0) {
    if (s.places)
        return { error: 'The duel is over.' };
    const err = checkPick(s, seat, p);
    if (err)
        return { error: err };
    if (s.picks[seat])
        return { error: 'You’ve picked this round already.' };
    const picks = s.picks.map((x, i) => (i === seat ? p : x));
    const next = { ...s, picks };
    return standing(next).every((i) => picks[i]) ? resolve(next, now) : next;
}
/** Everyone standing has picked (or the clock ran out): every rune goes off. */
export function resolve(s, now = 0) {
    const n = s.wizards.length;
    const picks = s.picks.map((p) => p ?? { rune: 'focus', target: null });
    const live = (i) => s.wizards[i].fell === null;
    const cast = picks.map((p, i) => (live(i) ? p.rune : null));
    const hp = s.wizards.map((w) => w.hp);
    const hits = [];
    const has = (i, rune) => cast[i] === rune;
    const exposed = (i) => (has(i, 'focus') ? 1 : 0);
    for (let from = 0; from < n; from++) {
        const rune = cast[from];
        if (rune !== 'spark' && rune !== 'frost' && rune !== 'storm')
            continue;
        const to = picks[from].target;
        if (rune === 'storm' && has(to, 'mirror')) {
            // Thrown back at the caster, whatever they're doing.
            hits.push({ from, to, rune, damage: DAMAGE.storm + exposed(from), how: 'reflected' });
        }
        else if (rune === 'storm' && has(to, 'ward')) {
            hits.push({ from, to, rune, damage: STORM_THROUGH_WARD + exposed(to), how: 'broke' });
        }
        else if (rune !== 'storm' && has(to, 'ward')) {
            hits.push({ from, to, rune, damage: 0, how: 'blocked' });
        }
        else {
            hits.push({ from, to, rune, damage: DAMAGE[rune] + exposed(to), how: 'hit' });
        }
    }
    for (const h of hits)
        hp[h.how === 'reflected' ? h.from : h.to] -= h.damage;
    const healed = hp.map((_, i) => (has(i, 'mend') ? Math.min(MEND, MAX_HP - hp[i]) : 0)).map((x) => Math.max(0, x));
    for (let i = 0; i < n; i++)
        hp[i] += healed[i];
    const decay = s.round >= DECAY_FROM ? s.round - DECAY_FROM + 1 : 0;
    for (let i = 0; i < n; i++)
        if (live(i))
            hp[i] -= decay;
    const chill = Array.from({ length: n }, () => 0);
    for (const h of hits)
        if (h.rune === 'frost' && h.how === 'hit')
            chill[h.to] = CHILL;
    const fell = [];
    const wizards = s.wizards.map((w, i) => {
        if (w.fell !== null)
            return w;
        const left = Math.max(0, hp[i]);
        if (left === 0)
            fell.push(i);
        const spent = RUNES[picks[i].rune].cost;
        const gain = MANA_PER_ROUND + (has(i, 'focus') ? FOCUS_MANA : 0) - w.chill;
        return {
            hp: left,
            mana: Math.min(MAX_MANA, Math.max(0, w.mana - spent + gain)),
            chill: chill[i],
            fell: left === 0 ? s.round : null,
        };
    });
    const log = { round: s.round, picks, cast, hits, healed, decay, hp: wizards.map((w) => w.hp), fell };
    const next = {
        ...s,
        round: s.round + 1,
        wizards,
        picks: Array.from({ length: n }, () => null),
        log: [...s.log, log],
        deadline: s.clock ? now + s.clock * 1000 : null,
    };
    return { ...next, places: placesOf(next) };
}
/** Once one wizard (or none) is left: places by when each fell, last to fall best. */
function placesOf(s) {
    const up = standing(s);
    if (up.length > 1)
        return null;
    // Standing wizards fell "never"; rank by that, sharing a place with anyone who fell the same round.
    const when = s.wizards.map((w) => w.fell ?? Infinity);
    return when.map((t) => 1 + when.filter((u) => u > t).length);
}
export function viewFor(s, seat, now) {
    const over = !!s.places;
    return {
        round: s.round,
        wizards: s.wizards.map((w, i) => ({ ...w, picked: !!s.picks[i] })),
        yourPick: seat !== null && !over ? (s.picks[seat] ?? null) : null,
        log: s.log,
        timeLeft: s.deadline !== null && !over ? Math.max(0, s.deadline - now) : null,
        places: s.places,
    };
}
// ---------------------------------------------------------------------------------------
// The computer wizards.
/** Every rune a wizard could cast now, with each target for an attack. */
export function choices(s, seat) {
    const w = s.wizards[seat];
    const foes = standing(s).filter((i) => i !== seat);
    return RUNE_IDS.filter((r) => canCast(w, r)).flatMap((rune) => (RUNES[rune].attack ? foes.map((target) => ({ rune, target })) : [{ rune, target: null }]));
}
/**
 * Easy picks at random. Medium and hard guess what each foe will do from what they can
 * afford and what they've done before, then pick the rune that does best against those
 * guesses (hard looks at every foe's likely runes; medium at the likeliest only, and
 * sometimes just goes with its gut).
 */
export function botPick(s, seat, level, rand) {
    const options = choices(s, seat);
    if (level === 'easy' || options.length === 1)
        return options[Math.floor(rand() * options.length)];
    if (level === 'medium' && rand() < 0.25)
        return options[Math.floor(rand() * options.length)];
    const foes = standing(s).filter((i) => i !== seat);
    // Each foe's guessed runes, with how likely each is.
    const guesses = foes.map((f) => ({ f, odds: guess(s, f, seat, level === 'hard' ? 'all' : 'top') }));
    let best = options[0];
    let bestScore = -Infinity;
    for (const p of options) {
        let score = 0;
        for (const { f, odds } of guesses)
            for (const [rune, chance] of odds)
                score += chance * outcome(s, seat, p, f, rune);
        // A pinch of luck, so a hard wizard can't be read like a book.
        score += rand() * (level === 'hard' ? 0.6 : 1.5);
        if (score > bestScore) {
            bestScore = score;
            best = p;
        }
    }
    return best;
}
/** How likely foe `f` is to cast each rune this round (aimed at `me`, for attacks). */
function guess(s, f, me, mode) {
    const w = s.wizards[f];
    const meW = s.wizards[me];
    const weights = new Map();
    for (const r of RUNE_IDS) {
        if (!canCast(w, r))
            continue;
        let x = 1;
        if (r === 'storm')
            x = 2.2;
        if (r === 'spark')
            x = 1.6;
        if (r === 'mend')
            x = w.hp <= 10 ? 1.6 : 0.3;
        if (r === 'focus')
            x = w.mana <= 2 ? 1.8 : 0.5;
        // A wizard about to die defends.
        if ((r === 'ward' || r === 'mirror') && w.hp <= 8)
            x *= 1.6;
        // Going for the kill.
        if ((r === 'spark' || r === 'storm') && meW.hp <= (r === 'storm' ? 6 : 3))
            x *= 2;
        weights.set(r, x);
    }
    // What they've favored before.
    for (const l of s.log.slice(-4)) {
        const r = l.cast[f];
        if (r && weights.has(r))
            weights.set(r, weights.get(r) + 0.6);
    }
    const total = [...weights.values()].reduce((a, b) => a + b, 0) || 1;
    const odds = [...weights].map(([r, x]) => [r, x / total]);
    if (mode === 'all')
        return odds;
    odds.sort((a, b) => b[1] - a[1]);
    return [[odds[0][0], 1]];
}
/** How good pick `p` is for `me` if foe `f` casts `rune` (at me, if it's an attack): health swing plus a little for mana. */
function outcome(s, me, p, f, rune) {
    const mine = s.wizards[me];
    const theirs = s.wizards[f];
    const exposedMe = p.rune === 'focus' ? 1 : 0;
    const exposedThem = rune === 'focus' ? 1 : 0;
    let dealt = 0;
    let taken = 0;
    if (RUNES[p.rune].attack && p.target === f) {
        if (p.rune === 'storm')
            dealt = rune === 'mirror' ? -(DAMAGE.storm + exposedMe) : rune === 'ward' ? STORM_THROUGH_WARD : DAMAGE.storm + exposedThem;
        else
            dealt = rune === 'ward' ? 0 : DAMAGE[p.rune] + exposedThem;
        if (dealt < 0) {
            taken += -dealt;
            dealt = 0;
        }
        if (p.rune === 'frost' && rune !== 'ward')
            dealt += 1.2;
    }
    else if (RUNES[p.rune].attack) {
        // Aimed at someone else: worth a little less than hitting this foe.
        dealt = 1;
    }
    if (rune === 'spark' || rune === 'frost' || rune === 'storm') {
        if (rune === 'storm')
            taken += p.rune === 'mirror' ? 0 : p.rune === 'ward' ? STORM_THROUGH_WARD + exposedMe : DAMAGE.storm + exposedMe;
        else
            taken += p.rune === 'ward' ? 0 : DAMAGE[rune] + exposedMe;
        if (p.rune === 'mirror' && rune === 'storm')
            dealt += DAMAGE.storm + exposedThem;
    }
    let score = dealt - taken;
    if (p.rune === 'mend')
        score += Math.min(MEND, MAX_HP - mine.hp) * 0.9;
    if (p.rune === 'focus')
        score += mine.mana <= 4 ? 2.2 : 0.6;
    // Spending mana now leaves less for later.
    score -= RUNES[p.rune].cost * 0.25;
    // A killing blow is worth a lot.
    if (dealt >= theirs.hp)
        score += 8;
    if (taken >= mine.hp)
        score -= 12;
    return score;
}
// ---------------------------------------------------------------------------------------
// As a table game (shared/table/).
export function parseOptions(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const clock = raw.clock;
    return CLOCKS.includes(clock) ? { clock: clock } : null;
}
export function parsePick(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const o = raw;
    if (!isRune(o.rune))
        return null;
    if (o.target !== null && !(Number.isInteger(o.target) && o.target >= 0 && o.target < 4))
        return null;
    return { rune: o.rune, target: o.target };
}
export const runeDuel = {
    id: 'runes',
    minSeats: 2,
    maxSeats: 4,
    defaultOptions: { clock: 0 },
    parseOptions,
    parseMove: parsePick,
    start: (seats, options, ctx) => newGame(seats, options, ctx.now),
    move: (s, seat, p, ctx) => pick(s, seat, p, ctx.now),
    view: viewFor,
    toAct: (s) => (s.places ? [] : standing(s).filter((i) => !s.picks[i])),
    result: (s) => s.places,
    deadline: (s) => (s.places ? null : s.deadline),
    timeout: (s, ctx) => (s.places || s.deadline === null || ctx.now < s.deadline ? null : resolve(s, ctx.now)),
    bot: botPick,
    resign: (s, seat, ctx) => {
        // The wizard falls where they stand.
        const wizards = s.wizards.map((w, i) => (i === seat && w.fell === null ? { ...w, hp: 0, fell: s.round } : w));
        const picks = s.picks.map((p, i) => (i === seat ? null : p));
        const next = { ...s, wizards, picks };
        const places = placesOf(next);
        if (places)
            return { ...next, places };
        // Their leaving may have been the last pick the round waited on.
        return standing(next).every((i) => picks[i]) ? resolve(next, ctx.now) : next;
    },
};
