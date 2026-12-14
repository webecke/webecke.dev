import { DEFAULT_SETTINGS, ROLES, SPECIAL_ROLES, MAX_PLAYERS, setupProblem, } from './roles';
/** How long everyone gets to change their mind once all the votes are in. */
export const CLOSING_MS = 10_000;
/** How long a dead Hunter has to take their shot. */
export const HUNTER_MS = 90_000;
const CHAT_KEPT = 80;
const KEY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const isMafia = (r) => r !== null && ROLES[r].team === 'mafia';
const teamOf = (r) => ROLES[r].team;
const alive = (d) => d.players.filter((p) => p.alive);
const byId = (d, id) => (id ? d.players.find((p) => p.id === id) : undefined);
const byKey = (d, key) => d.players.find((p) => p.key === key);
const isHost = (d, who) => !!who && who.id === d.host.id;
function newKey(d, rand) {
    for (;;) {
        let k = '';
        for (let i = 0; i < 6; i++)
            k += KEY_ALPHABET[Math.floor(rand() * KEY_ALPHABET.length)];
        if (!d.players.some((p) => p.key === k))
            return k;
    }
}
const seated = (seat, key) => ({ ...seat, key, role: null, alive: true, died: null, ready: false });
function changed(d, ctx, patch) {
    return { data: { ...d, ...patch, version: d.version + 1, updatedAt: ctx.now.toISOString() } };
}
/** A new game in its lobby, the host seated (they can switch to narrating). */
export function createRoom(input) {
    const stamp = input.ctx.now.toISOString();
    const d = {
        code: input.code,
        host: input.host,
        settings: { ...DEFAULT_SETTINGS, roles: { ...DEFAULT_SETTINGS.roles } },
        phase: 'lobby',
        round: 1,
        day: 0,
        players: [],
        acts: {},
        votes: {},
        mayor: null,
        lastProtected: {},
        fired: {},
        hunter: null,
        notes: {},
        chat: [],
        news: [],
        newsId: 0,
        story: [],
        deadline: null,
        closing: false,
        winner: null,
        version: 1,
        createdAt: stamp,
        updatedAt: stamp,
        unreported: [],
        retryAt: null,
    };
    d.players = [seated(input.host, newKey(d, input.ctx.rand))];
    return d;
}
// ---------- The lobby ----------
export function join(d, who, ctx) {
    if (!who)
        return { error: 'Sign in to play.' };
    if (byId(d, who.id))
        return { data: d };
    if (d.phase !== 'lobby')
        return { error: 'This game has already started. You can watch.' };
    if (isHost(d, who))
        return { error: 'You’re narrating. Switch it off in the setup to play.' };
    if (d.players.length >= MAX_PLAYERS)
        return { error: `This game is full (${MAX_PLAYERS} players).` };
    return changed(d, ctx, { players: [...d.players, seated(who, newKey(d, ctx.rand))] });
}
/** Leaving: from the lobby you're just gone; in a game, you die and your role is revealed as usual. */
export function leave(d, who, ctx) {
    const p = byId(d, who?.id);
    if (!p)
        return { error: 'You’re not in this game.' };
    if (d.phase === 'lobby') {
        if (isHost(d, who))
            return { error: 'You’re the host. End the game instead.' };
        return changed(d, ctx, { players: d.players.filter((q) => q !== p) });
    }
    return removeFromGame(d, p, ctx);
}
/** The host takes someone out of the lobby. */
export function kick(d, who, key, ctx) {
    if (!isHost(d, who))
        return { error: 'Only the host can do that.' };
    if (d.phase !== 'lobby')
        return { error: 'The game has started: remove them instead.' };
    const p = byKey(d, key);
    if (!p)
        return { data: d };
    if (p.id === d.host.id)
        return { error: 'You can’t remove yourself. Switch to narrating instead.' };
    return changed(d, ctx, { players: d.players.filter((q) => q !== p) });
}
/** The host takes someone out of a game in progress (they went home, or their phone died): they die. */
export function remove(d, who, key, ctx) {
    if (!isHost(d, who))
        return { error: 'Only the host can do that.' };
    const p = byKey(d, key);
    if (!p)
        return { data: d };
    return removeFromGame(d, p, ctx);
}
function removeFromGame(d, p, ctx) {
    if (d.phase === 'over' || d.phase === 'cancelled')
        return { error: 'The game is over.' };
    if (d.phase === 'lobby')
        return { error: 'The game hasn’t started.' };
    if (!p.alive)
        return { data: d };
    const time = d.phase === 'night' ? 'night' : 'day';
    let n = kill(d, p, 'left', time);
    const acts = { ...n.acts };
    delete acts[p.key];
    const votes = Object.fromEntries(Object.entries(n.votes).filter(([k, v]) => k !== p.key && v !== p.key));
    n = { ...n, acts, votes, news: [...n.news, deathNews(n, p.key, 'left')], newsId: n.newsId + 1 };
    const won = winnerOf(n);
    if (won)
        return finish(n, won, ctx);
    // Whatever they held up may be done now.
    if (n.phase === 'night' && nightDone(n))
        return resolveNight(n, ctx);
    if (n.phase === 'roles' && n.players.every((q) => q.ready || !q.alive))
        return beginNight(n, ctx, n.news);
    if (n.phase === 'day')
        n = votesIn(n, ctx);
    return changed(n, ctx, {});
}
export function setSettings(d, who, settings, ctx) {
    if (!isHost(d, who))
        return { error: 'Only the host can change the setup.' };
    if (d.phase !== 'lobby')
        return { error: 'The game has started.' };
    let players = d.players;
    const hostSeat = byId(d, d.host.id);
    if (settings.hostPlays && !hostSeat) {
        if (players.length >= MAX_PLAYERS)
            return { error: 'The game is full, so you can’t take a seat.' };
        players = [seated(d.host, newKey(d, ctx.rand)), ...players];
    }
    if (!settings.hostPlays && hostSeat)
        players = players.filter((p) => p !== hostSeat);
    return changed(d, ctx, { settings, players });
}
/** Deals the roles at random and shows everyone their card. */
export function start(d, who, ctx) {
    if (!isHost(d, who))
        return { error: 'Only the host can start the game.' };
    if (d.phase !== 'lobby')
        return { error: 'The game has already started.' };
    const problem = setupProblem(d.settings, d.players.length);
    if (problem)
        return { error: problem };
    const deck = [];
    for (const r of SPECIAL_ROLES)
        for (let i = 0; i < d.settings.roles[r]; i++)
            deck.push(r);
    while (deck.length < d.players.length)
        deck.push('villager');
    // Fisher–Yates.
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rand() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const players = d.players.map((p, i) => ({ ...p, role: deck[i], alive: true, died: null, ready: false }));
    return changed(d, ctx, { phase: 'roles', players, day: 0, news: [], newsId: d.newsId + 1, story: [], notes: {}, chat: [] });
}
/** A player has read their card. Once everyone has, night falls. */
export function ready(d, who, ctx) {
    const p = byId(d, who?.id);
    if (!p)
        return { error: 'You’re not playing in this game.' };
    if (d.phase !== 'roles')
        return { data: d };
    if (p.ready)
        return { data: d };
    const players = d.players.map((q) => (q === p ? { ...q, ready: true } : q));
    const n = { ...d, players };
    if (players.every((q) => q.ready || !q.alive))
        return beginNight(n, ctx, []);
    return changed(n, ctx, {});
}
// ---------- Night ----------
function beginNight(d, ctx, news) {
    const day = d.day + 1;
    const timer = d.settings.nightTimer;
    return changed(d, ctx, {
        phase: 'night',
        day,
        acts: {},
        votes: {},
        hunter: null,
        closing: false,
        deadline: timer ? ctx.now.getTime() + timer * 1000 : null,
        news: [...news, { k: 'dusk', day }],
        newsId: d.newsId + 1,
    });
}
/** What this player can do tonight, if they're alive. */
export function nightAction(d, p) {
    if (!p.alive || !p.role)
        return null;
    const action = ROLES[p.role].night;
    const killing = action === 'mafia' || action === 'kill' || action === 'shoot';
    if (killing && d.day === 1 && !d.settings.firstNightKill)
        return 'hunch';
    if (action === 'shoot' && (d.fired[p.key] ?? 0) >= d.settings.bullets)
        return 'hunch';
    return action;
}
/** Who this player may pick tonight. */
export function nightTargets(d, p) {
    const action = nightAction(d, p);
    if (!action)
        return [];
    return alive(d)
        .filter((q) => {
        if (action === 'protect')
            return (q !== p || d.settings.doctorSelf) && d.lastProtected[p.key] !== q.key;
        if (action === 'mafia')
            return !isMafia(q.role);
        return q !== p;
    })
        .map((q) => q.key);
}
const nightDone = (d) => alive(d).every((p) => p.key in d.acts);
export function act(d, who, target, ctx) {
    const p = byId(d, who?.id);
    if (!p)
        return { error: 'You’re not playing in this game.' };
    if (d.phase !== 'night')
        return { error: 'It isn’t night.' };
    if (!p.alive)
        return { error: 'The dead sleep soundly.' };
    if (target !== null && !nightTargets(d, p).includes(target))
        return { error: 'You can’t pick them tonight.' };
    const n = { ...d, acts: { ...d.acts, [p.key]: target } };
    if (nightDone(n))
        return resolveNight(n, ctx);
    return changed(n, ctx, {});
}
/** Night is over: work out what happened, in order (drinks, protection, investigations, killings). */
function resolveNight(d, ctx) {
    const night = d.day;
    const story = [...d.story];
    const notes = { ...d.notes };
    const note = (key, n) => (notes[key] = [...(notes[key] ?? []), n]);
    const living = alive(d);
    const line = (l) => story.push({ day: night, time: 'night', ...l });
    // The Bartender's drinks come first: whoever drinks does nothing tonight.
    const blocked = new Set();
    for (const p of living) {
        const t = d.acts[p.key];
        if (nightAction(d, p) === 'block' && t) {
            blocked.add(t);
            line({ k: 'block', actor: p.key, target: t });
        }
    }
    for (const k of blocked)
        note(k, { day: night, k: 'blocked' });
    /** A player's move, unless they were served a drink. */
    const move = (p) => (blocked.has(p.key) ? null : (d.acts[p.key] ?? null));
    const protectedBy = new Map();
    const lastProtected = { ...d.lastProtected };
    for (const p of living) {
        if (nightAction(d, p) !== 'protect')
            continue;
        const t = move(p);
        lastProtected[p.key] = t;
        if (!t)
            continue;
        protectedBy.set(t, [...(protectedBy.get(t) ?? []), p.key]);
        line({ k: 'protect', actor: p.key, target: t });
    }
    for (const p of living) {
        const t = move(p);
        if (nightAction(d, p) !== 'investigate' || !t)
            continue;
        const role = byKey(d, t).role;
        const result = role === 'mafioso' ? 'mafia' : role === 'killer' ? 'killer' : 'innocent';
        note(p.key, { day: night, k: 'found', target: t, result });
        line({ k: 'investigate', actor: p.key, target: t, result });
    }
    // The killings.
    const attacks = [];
    const mafiaPick = pickMafiaTarget(d, living, move, ctx.rand);
    if (mafiaPick)
        attacks.push({ target: mafiaPick, k: 'mafia' });
    const fired = { ...d.fired };
    for (const p of living) {
        const action = nightAction(d, p);
        const t = move(p);
        if (!t)
            continue;
        if (action === 'shoot') {
            fired[p.key] = (fired[p.key] ?? 0) + 1;
            attacks.push({ target: t, k: 'shoot', actor: p.key });
        }
        else if (action === 'kill')
            attacks.push({ target: t, k: 'kill', actor: p.key });
    }
    for (const a of attacks)
        line({ k: a.k, actor: a.actor, target: a.target });
    let n = { ...d, notes, lastProtected, fired, story };
    const news = [{ k: 'dawn', day: night }];
    const dead = [];
    let saved = false;
    for (const target of new Set(attacks.map((a) => a.target))) {
        // Someone who left the game tonight is already gone.
        if (!byKey(n, target)?.alive)
            continue;
        const doctors = protectedBy.get(target);
        if (doctors) {
            saved = true;
            for (const doc of doctors)
                note(doc, { day: night, k: 'saved', target });
            note(target, { day: night, k: 'attacked' });
            line({ k: 'saved', target });
            continue;
        }
        dead.push(byKey(n, target));
    }
    for (const p of dead) {
        n = kill(n, p, 'night', 'night');
        news.push(deathNews(n, p.key, 'night'));
    }
    if (dead.length === 0)
        news.push(saved ? { k: 'survived' } : { k: 'quiet' });
    n = { ...n, acts: {} };
    return afterDeaths(n, ctx, dead, news, 'day');
}
/**
 * The Mafia's kill: the Godfather's pick if he made one (and wasn't served a drink),
 * otherwise the pick most members made, a tie broken at random. Members served a drink
 * don't count.
 */
function pickMafiaTarget(d, living, move, rand) {
    const members = living.filter((p) => nightAction(d, p) === 'mafia');
    const boss = members.find((p) => p.role === 'godfather');
    const bossPick = boss ? move(boss) : null;
    if (bossPick)
        return bossPick;
    const counts = new Map();
    for (const p of members) {
        const t = move(p);
        if (t)
            counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    if (counts.size === 0)
        return null;
    const top = Math.max(...counts.values());
    const tied = [...counts.keys()].filter((k) => counts.get(k) === top);
    return tied[Math.floor(rand() * tied.length)];
}
// ---------- Day ----------
function beginDay(d, ctx, news) {
    const timer = d.settings.dayTimer;
    return changed(d, ctx, {
        phase: 'day',
        votes: {},
        hunter: null,
        closing: false,
        deadline: timer ? ctx.now.getTime() + timer * 1000 : null,
        news,
        newsId: d.newsId + 1,
    });
}
export function vote(d, who, target, ctx) {
    const p = byId(d, who?.id);
    if (!p)
        return { error: 'You’re not playing in this game.' };
    if (d.phase !== 'day')
        return { error: 'You can only vote during the day.' };
    if (!p.alive)
        return { error: 'The dead don’t vote.' };
    if (target !== 'skip') {
        const t = byKey(d, target);
        if (!t || !t.alive)
            return { error: 'They’re not alive to vote for.' };
        if (t === p)
            return { error: 'You can’t vote for yourself.' };
    }
    if (d.votes[p.key] === target)
        return { data: d };
    const n = votesIn({ ...d, votes: { ...d.votes, [p.key]: target } }, ctx);
    return changed(n, ctx, {});
}
/** Once every living player has voted, the vote closes in a few seconds (it can still change till then). */
function votesIn(d, ctx) {
    if (d.closing || !alive(d).every((p) => p.key in d.votes))
        return d;
    const close = ctx.now.getTime() + CLOSING_MS;
    return { ...d, closing: true, deadline: d.deadline === null ? close : Math.min(d.deadline, close) };
}
/** The Mayor shows themself: from now on their vote counts twice. */
export function reveal(d, who, ctx) {
    const p = byId(d, who?.id);
    if (!p || p.role !== 'mayor')
        return { error: 'Only the Mayor can do that.' };
    if (d.phase !== 'day')
        return { error: 'Reveal yourself during the day.' };
    if (!p.alive)
        return { error: 'You’re dead.' };
    if (d.mayor)
        return { data: d };
    const story = [...d.story, { day: d.day, time: 'day', k: 'mayor', actor: p.key }];
    return changed(d, ctx, { mayor: p.key, story, news: [...d.news, { k: 'mayor', who: p.key }], newsId: d.newsId + 1 });
}
/** How much someone's vote counts. */
export const voteWeight = (d, key) => (d.mayor === key ? 2 : 1);
/** The town's verdict. */
function resolveDay(d, ctx) {
    const living = alive(d);
    const tally = new Map();
    for (const p of living) {
        const v = d.votes[p.key];
        if (v)
            tally.set(v, (tally.get(v) ?? 0) + voteWeight(d, p.key));
    }
    const total = living.reduce((s, p) => s + voteWeight(d, p.key), 0);
    const skip = tally.get('skip') ?? 0;
    const people = [...tally.entries()].filter(([k]) => k !== 'skip');
    const top = Math.max(0, ...people.map(([, n]) => n));
    const leaders = people.filter(([, n]) => n === top).map(([k]) => k);
    let out = null;
    let why = 'nobody';
    if (top === 0)
        why = skip > 0 ? 'skip' : 'nobody';
    else if (d.settings.vote === 'majority') {
        if (top * 2 > total)
            out = leaders[0];
        else
            why = skip >= top ? 'skip' : leaders.length > 1 ? 'tie' : 'short';
    }
    else if (leaders.length > 1)
        why = 'tie';
    else if (skip >= top)
        why = 'skip';
    else
        out = leaders[0];
    if (!out) {
        const story = [...d.story, { day: d.day, time: 'day', k: 'spared' }];
        return beginNight({ ...d, story }, ctx, [{ k: 'spared', why }]);
    }
    const p = byKey(d, out);
    let n = { ...d, story: [...d.story, { day: d.day, time: 'day', k: 'voted', target: out, votes: top }] };
    n = kill(n, p, 'vote', 'day');
    const news = [deathNews(n, p.key, 'vote')];
    if (p.role === 'jester')
        return finish({ ...n, news, newsId: n.newsId + 1 }, { side: 'jester', keys: [p.key] }, ctx);
    return afterDeaths(n, ctx, [p], news, 'night');
}
// ---------- Deaths, the Hunter, and the end ----------
function kill(d, p, how, time) {
    const players = d.players.map((q) => (q.key === p.key ? { ...q, alive: false, died: { day: d.day, how } } : q));
    const story = [...d.story, { day: d.day, time, k: 'died', target: p.key, how }];
    return { ...d, players, story };
}
function deathNews(d, key, how) {
    const role = byKey(d, key).role;
    return {
        k: 'died',
        who: key,
        how,
        role: d.settings.reveal === 'role' ? role : null,
        team: d.settings.reveal === 'none' ? null : teamOf(role),
    };
}
/** After deaths: a dead Hunter shoots first, then the game ends or goes on. */
function afterDeaths(d, ctx, dead, news, next) {
    const hunter = dead.find((p) => p.role === 'hunter');
    if (hunter && alive(d).length > 0) {
        return changed(d, ctx, {
            phase: 'hunter',
            hunter: { key: hunter.key, next },
            deadline: ctx.now.getTime() + HUNTER_MS,
            closing: false,
            news: [...news, { k: 'aim', who: hunter.key }],
            newsId: d.newsId + 1,
        });
    }
    const won = winnerOf(d);
    if (won)
        return finish({ ...d, news, newsId: d.newsId + 1 }, won, ctx);
    return next === 'day' ? beginDay(d, ctx, news) : beginNight(d, ctx, news);
}
/** The dead Hunter's last shot (null: they hold their fire). */
export function shoot(d, who, target, ctx) {
    const p = byId(d, who?.id);
    if (d.phase !== 'hunter' || !d.hunter || !p || p.key !== d.hunter.key)
        return { error: 'It isn’t your shot.' };
    return hunterShot(d, target, ctx);
}
function hunterShot(d, target, ctx) {
    const hunter = d.hunter;
    const t = target ? byKey(d, target) : null;
    if (target && (!t || !t.alive || t.key === hunter.key))
        return { error: 'You can’t shoot them.' };
    const time = hunter.next === 'day' ? 'night' : 'day';
    let n = d;
    let news = d.news.filter((x) => !(x.k === 'aim' && x.who === hunter.key));
    if (t) {
        n = { ...n, story: [...n.story, { day: d.day, time, k: 'hunter', actor: hunter.key, target: t.key }] };
        n = kill(n, t, 'hunter', time);
        news = [...news, deathNews(n, t.key, 'hunter')];
    }
    else
        news = [...news, { k: 'held', who: hunter.key }];
    return afterHunter({ ...n, news }, ctx);
}
function afterHunter(d, ctx) {
    const next = d.hunter.next;
    const n = { ...d, hunter: null };
    const won = winnerOf(n);
    if (won)
        return finish({ ...n, newsId: n.newsId + 1 }, won, ctx);
    return next === 'day' ? beginDay(n, ctx, n.news) : beginNight(n, ctx, n.news);
}
/**
 * Who has won, or null if the game goes on:
 * - everyone is dead: nobody;
 * - the Serial Killer is alive with at most one other: the killer;
 * - no Mafia and no Serial Killer left: the town;
 * - no Serial Killer, and the Mafia is at least half of those left: the Mafia.
 */
export function winnerOf(d) {
    const living = alive(d);
    const keysOf = (f) => d.players.filter(f).map((p) => p.key);
    if (living.length === 0)
        return { side: 'nobody', keys: [] };
    const killer = living.find((p) => p.role === 'killer');
    const mafia = living.filter((p) => isMafia(p.role)).length;
    if (killer && living.length <= 2)
        return { side: 'killer', keys: [killer.key] };
    if (!killer && mafia === 0)
        return { side: 'town', keys: keysOf((p) => p.role !== null && teamOf(p.role) === 'town') };
    if (!killer && mafia * 2 >= living.length)
        return { side: 'mafia', keys: keysOf((p) => isMafia(p.role)) };
    return null;
}
function finish(d, winner, ctx) {
    const stamp = ctx.now.toISOString();
    const won = new Set(winner.keys);
    const records = d.players
        .filter((p) => p.role)
        .map((p) => ({
        game: `${d.code}:${d.createdAt}:${d.round}`,
        userId: p.id,
        role: p.role,
        team: teamOf(p.role),
        won: won.has(p.key),
        survived: p.alive,
        finishedAt: stamp,
    }));
    return changed(d, ctx, {
        phase: 'over',
        winner,
        hunter: null,
        deadline: null,
        closing: false,
        acts: {},
        unreported: [...d.unreported, ...records],
    });
}
// ---------- The host's buttons, and the clock ----------
/** The host hurries the game on: night falls, the night ends, the vote closes, or the Hunter's time is up. */
export function advance(d, who, ctx) {
    if (!isHost(d, who))
        return { error: 'Only the host can do that.' };
    return step(d, ctx) ?? { error: 'There’s nothing to hurry.' };
}
/** This phase's clock ran out (or null if it hasn't). */
export function timeout(d, ctx) {
    if (d.deadline === null || ctx.now.getTime() < d.deadline)
        return null;
    return step(d, ctx);
}
function step(d, ctx) {
    switch (d.phase) {
        case 'roles':
            return beginNight(d, ctx, []);
        case 'night':
            return resolveNight(d, ctx);
        case 'day':
            return resolveDay(d, ctx);
        case 'hunter':
            return hunterShot(d, null, ctx);
        default:
            return null;
    }
}
export function chat(d, who, text, ctx) {
    const p = byId(d, who?.id);
    if (!p || !isMafia(p.role))
        return { error: 'Only the Mafia can whisper.' };
    if (!p.alive)
        return { error: 'The dead tell no tales.' };
    if (d.phase === 'over' || d.phase === 'cancelled' || d.phase === 'lobby')
        return { error: 'The game isn’t on.' };
    const chatLines = [...d.chat, { from: p.key, text, at: ctx.now.toISOString() }].slice(-CHAT_KEPT);
    return changed(d, ctx, { chat: chatLines });
}
/** After a game: everyone back to the lobby for another, with the same setup. */
export function again(d, who, ctx) {
    if (!isHost(d, who))
        return { error: 'Only the host can start another game.' };
    if (d.phase !== 'over' && d.phase !== 'cancelled')
        return { error: 'This game isn’t over.' };
    const players = d.players.map((p) => ({ ...p, role: null, alive: true, died: null, ready: false }));
    return changed(d, ctx, {
        phase: 'lobby',
        round: d.round + 1,
        day: 0,
        players,
        acts: {},
        votes: {},
        mayor: null,
        lastProtected: {},
        fired: {},
        hunter: null,
        notes: {},
        chat: [],
        news: [],
        newsId: d.newsId + 1,
        story: [],
        deadline: null,
        closing: false,
        winner: null,
    });
}
/** The host ends the game. Nothing is recorded. */
export function cancel(d, who, ctx) {
    if (!isHost(d, who))
        return { error: 'Only the host can end the game.' };
    if (d.phase === 'over' || d.phase === 'cancelled')
        return { data: d };
    return changed(d, ctx, { phase: 'cancelled', deadline: null, closing: false, hunter: null });
}
/** One message from a player's page, applied to the game. */
export function applyMessage(d, who, msg, ctx) {
    switch (msg.t) {
        case 'join':
            return join(d, who, ctx);
        case 'leave':
            return leave(d, who, ctx);
        case 'kick':
            return kick(d, who, msg.key, ctx);
        case 'settings':
            return setSettings(d, who, msg.settings, ctx);
        case 'start':
            return start(d, who, ctx);
        case 'ready':
            return ready(d, who, ctx);
        case 'act':
            return act(d, who, msg.target, ctx);
        case 'chat':
            return chat(d, who, msg.text, ctx);
        case 'vote':
            return vote(d, who, msg.target, ctx);
        case 'reveal':
            return reveal(d, who, ctx);
        case 'shoot':
            return shoot(d, who, msg.target, ctx);
        case 'advance':
            return advance(d, who, ctx);
        case 'remove':
            return remove(d, who, msg.key, ctx);
        case 'again':
            return again(d, who, ctx);
        case 'cancel':
            return cancel(d, who, ctx);
    }
}
// ---------- What each person sees ----------
/**
 * The game as one person sees it: `userId` is who's looking (null when not signed in),
 * `online` the account ids with the game open, `watching` how many connected aren't
 * playing.
 */
export function view(d, userId, online, watching, nowMs) {
    const me = userId ? byId(d, userId) : undefined;
    const narrator = !!userId && userId === d.host.id && !d.settings.hostPlays;
    const over = d.phase === 'over';
    const meMafia = !!me && isMafia(me.role);
    const knows = (p) => {
        if (!p.role)
            return null;
        if (over || narrator || p === me)
            return p.role;
        if (meMafia && isMafia(p.role))
            return p.role;
        if (d.mayor === p.key)
            return p.role;
        if (!p.alive && d.settings.reveal === 'role')
            return p.role;
        return null;
    };
    const players = d.players.map((p) => {
        const role = knows(p);
        return {
            key: p.key,
            name: p.name,
            picture: p.picture,
            alive: p.alive,
            online: online.has(p.id),
            host: p.id === d.host.id,
            role,
            team: role ? teamOf(role) : !p.alive && p.role && d.settings.reveal === 'team' ? teamOf(p.role) : null,
            ready: p.ready,
            vote: d.phase === 'day' ? (d.votes[p.key] ?? null) : null,
            died: p.died,
        };
    });
    const living = alive(d);
    const waiting = d.phase === 'roles'
        ? living.filter((p) => !p.ready).length
        : d.phase === 'night'
            ? living.filter((p) => !(p.key in d.acts)).length
            : d.phase === 'day'
                ? living.filter((p) => !(p.key in d.votes)).length
                : 0;
    const mafiaVotes = d.phase === 'night'
        ? living.filter((p) => nightAction(d, p) === 'mafia').map((p) => ({ voter: p.key, target: d.acts[p.key] ?? null, chosen: p.key in d.acts }))
        : [];
    let you = null;
    if (me) {
        const action = d.phase === 'night' ? nightAction(d, me) : null;
        you = {
            key: me.key,
            role: me.role,
            alive: me.alive,
            night: action ? { action, targets: nightTargets(d, me), chosen: me.key in d.acts, choice: d.acts[me.key] ?? null } : null,
            mafiaVotes: meMafia ? mafiaVotes : null,
            chat: meMafia ? d.chat : null,
            vote: d.votes[me.key] ?? null,
            canReveal: d.phase === 'day' && me.alive && me.role === 'mayor' && !d.mayor,
            bullets: me.role === 'vigilante' ? Math.max(0, d.settings.bullets - (d.fired[me.key] ?? 0)) : null,
            aim: d.phase === 'hunter' && d.hunter?.key === me.key ? living.map((p) => p.key) : null,
            notes: d.notes[me.key] ?? [],
        };
    }
    let secrets = null;
    if (narrator) {
        secrets = {
            moves: d.phase === 'night'
                ? living.map((p) => ({ actor: p.key, action: nightAction(d, p), target: d.acts[p.key] ?? null, chosen: p.key in d.acts }))
                : [],
            chat: d.chat,
        };
    }
    return {
        code: d.code,
        phase: d.phase,
        round: d.round,
        day: d.day,
        host: !!userId && userId === d.host.id,
        narrator,
        hostName: d.host.name,
        settings: d.settings,
        players,
        you,
        news: d.news,
        newsId: d.newsId,
        timeLeft: d.deadline === null ? null : Math.max(0, d.deadline - nowMs),
        mayor: d.mayor,
        closing: d.closing,
        waiting,
        winner: d.winner,
        story: over || narrator ? d.story : null,
        secrets,
        watching,
    };
}
